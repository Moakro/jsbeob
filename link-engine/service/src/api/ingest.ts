// 엔진 API v1 '보내기'(설계 2.7): 출처 자료·서재 장·사전 대상·편집진 연결.

import type { ChapterInput } from "../../../core/loci.ts";
import { ENGINE_VERSION } from "../../../core/config.ts";
import { hash64 } from "../../../core/normalize.ts";
import { fingerprint, mentionKey } from "../../../core/runner.ts";
import type { Fragment, Mention } from "../../../core/types.ts";
import { requireScope, type Auth } from "../auth.ts";
import { batchAll } from "../d1.ts";
import { HttpError, need, readJson } from "../http.ts";
import { D1Stores, newId, SHARED } from "../store/d1.ts";
import type { UsageMeter } from "../usage.ts";

const FIELDS = new Set(["text", "heading", "quote", "source"]);
const MAX_FRAGMENTS = 2000;
const MAX_SKIP = 5000;

interface SourceBody {
  title?: string;
  url?: string;
  visibility?: "public" | "private";
  updated_at?: string;
  fragments: Fragment[];
}

function cleanFragments(raw: unknown): Fragment[] {
  need(Array.isArray(raw), "fragments 는 배열이어야 합니다");
  need(raw.length <= MAX_FRAGMENTS, `fragments 는 ${MAX_FRAGMENTS}개까지`);
  return raw.map((f, i) => {
    need(f && typeof f === "object", `fragments[${i}] 모양이 틀림`);
    const { block, field, text, editor, skip } = f as Record<string, unknown>;
    need(typeof block === "string", `fragments[${i}].block 은 문자열`);
    need(typeof field === "string" && FIELDS.has(field), `fragments[${i}].field 는 text|heading|quote|source`);
    need(typeof text === "string", `fragments[${i}].text 는 문자열`);
    const out: Fragment = { block, field: field as Fragment["field"], text };
    if (editor && typeof editor === "object") {
      const e = editor as Record<string, unknown>;
      need(typeof e.kind === "string" && typeof e.id === "string", `fragments[${i}].editor 는 {kind, id, anchor?}`);
      out.editor = { kind: e.kind, id: e.id, anchor: typeof e.anchor === "string" ? e.anchor : null };
    }
    if (skip != null) {
      // 자동 찾기에서 뺄 자리(경전 풀이 줄 등) — [시작, 끝) 정수 쌍, 글자 안
      need(Array.isArray(skip) && skip.length <= MAX_SKIP, `fragments[${i}].skip 은 [시작, 끝] 배열(${MAX_SKIP}개까지)`);
      const ok = (r: unknown): r is [number, number] =>
        Array.isArray(r) && r.length === 2 && Number.isInteger(r[0]) && Number.isInteger(r[1]) && r[0] >= 0 && r[0] < r[1] && r[1] <= text.length;
      need(skip.every(ok), `fragments[${i}].skip 은 0 ≤ 시작 < 끝 ≤ 글자 길이`);
      if (skip.length) out.skip = skip.map(([s, e]) => [s, e]);
    }
    return out;
  });
}

export async function putSource(req: Request, a: Auth, s: D1Stores, key: string, meter: UsageMeter) {
  requireScope(a, "ingest");
  const body = await readJson<SourceBody>(req);
  const fragments = cleanFragments(body.fragments);
  const visibility = body.visibility ?? "public";
  need(visibility === "public" || visibility === "private", "visibility 는 public|private");
  const blocksHash = hash64(JSON.stringify(fragments));
  const prev = await s.db
    .prepare(`SELECT blocks_hash, title, url, visibility FROM link_sources WHERE tenant = ? AND src_key = ?`)
    .bind(a.tenant, key)
    .first<{ blocks_hash: string; title: string | null; url: string | null; visibility: string }>();
  const title = body.title ?? null;
  const url = body.url ?? null;
  if (prev && prev.blocks_hash === blocksHash && prev.title === title && prev.url === url && prev.visibility === visibility) {
    return { src_key: key, changed: false, queued: false };
  }
  const textChanged = !prev || prev.blocks_hash !== blocksHash;
  const stmts = [
    s.db
      .prepare(
        `INSERT INTO link_sources (tenant, src_key, title, url, visibility, fragments, blocks_hash, src_updated_at, received_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT (tenant, src_key) DO UPDATE SET title = excluded.title, url = excluded.url, visibility = excluded.visibility,
           fragments = excluded.fragments, blocks_hash = excluded.blocks_hash, src_updated_at = excluded.src_updated_at, received_at = excluded.received_at`,
      )
      .bind(a.tenant, key, title, url, visibility, JSON.stringify(fragments), blocksHash, body.updated_at ?? null),
  ];
  if (textChanged)
    stmts.push(
      s.db
        .prepare(`INSERT INTO link_dirty (tenant, src_key, reason) VALUES (?, ?, 'saved') ON CONFLICT (tenant, src_key) DO UPDATE SET reason = 'saved', queued_at = strftime('%Y-%m-%d %H:%M:%f', 'now')`)
        .bind(a.tenant, key),
      // 글이 다시 저장되면 실패 수를 0으로(5.5) — 3번 실패로 빠졌던 글도 다시 대기열에
      s.db.prepare(`UPDATE link_state SET fail_count = 0, last_error = NULL WHERE tenant = ? AND src_key = ?`).bind(a.tenant, key),
    );
  await s.db.batch(stmts);
  meter.add("sources_ingested");
  return { src_key: key, changed: true, queued: textChanged };
}

export async function deleteSource(a: Auth, s: D1Stores, key: string) {
  requireScope(a, "ingest");
  const t = a.tenant;
  const r = await s.db.batch([
    s.db.prepare(`DELETE FROM links WHERE tenant = ? AND src_key = ?`).bind(t, key),
    s.db.prepare(`DELETE FROM link_sources WHERE tenant = ? AND src_key = ?`).bind(t, key),
    s.db.prepare(`DELETE FROM link_state WHERE tenant = ? AND src_key = ?`).bind(t, key),
    s.db.prepare(`DELETE FROM link_dirty WHERE tenant = ? AND src_key = ?`).bind(t, key),
  ]);
  return { src_key: key, deleted: (r[1].meta.changes ?? 0) > 0, links_removed: r[0].meta.changes ?? 0 };
}

interface ChapterBody {
  title: string;
  url?: string | null;
  /** 책 안 장 순서(0부터). 위치 색인의 순서(범위·이웃 계산)가 이것을 따른다 */
  seq: number;
  blocks: ChapterInput["blocks"];
}

/** 서재 장 본문 → 위치 색인. 공용 작품은 'shared' 권한이 있어야 한다(2.6 공용 관리) */
export async function putChapter(req: Request, a: Auth, s: D1Stores, work: string, edition: string, ref: string) {
  requireScope(a, "ingest");
  const own = await s.owner(work);
  if (!own) throw new HttpError(404, "no_work", `작품 '${work}' 이 없거나 이 사용처에 보이지 않습니다`);
  if (own.tenant === SHARED) requireScope(a, "shared");
  const ed = own.work.editions.find((e) => e.edition === edition);
  if (!ed) throw new HttpError(404, "no_edition", `판본 '${work}@${edition}' 이 없습니다`);
  const body = await readJson<ChapterBody>(req, 4_000_000);
  need(typeof body.title === "string", "title 이 필요합니다");
  need(Number.isInteger(body.seq) && body.seq >= 0, "seq(책 안 장 순서, 0 이상 정수)가 필요합니다");
  need(Array.isArray(body.blocks), "blocks 는 배열");
  for (const b of body.blocks) {
    need(b && typeof b.id === "string" && (b.kind === "verse" || b.kind === "text") && typeof b.label === "string" && Array.isArray(b.sents), "blocks[] = {id, kind:'verse'|'text', label, sents:[[anchor, text]]}");
    for (const x of b.sents) need(Array.isArray(x) && typeof x[0] === "string" && typeof x[1] === "string", "sents 는 [anchor, text] 쌍");
  }
  const ch: ChapterInput = { ref, title: body.title, url: body.url ?? null, blocks: body.blocks };
  // 지금 색인의 위치별 글자 해시 — 바뀐 위치만 재검사(5.3). 같은 장을 다시 보내도(밤마다 다시 보내기) 대기열이 늘지 않는다
  const { results: before } = await s
    .q(`SELECT locus, text_hash FROM link_loci WHERE tenant = ? AND chapter_ref = ?`, own.tenant, ref)
    .all<{ locus: string; text_hash: string }>();
  const { stmts, loci, hashes } = s.chapterStatements(own.tenant, own.work, ed, ch, body.seq);
  const old = new Map(before.map((r) => [r.locus, r.text_hash]));
  const changed = [...old.keys()].filter((id) => hashes.get(id) !== old.get(id)); // 글자가 바뀌었거나 없어진 위치
  const allNow = [...hashes.keys()];
  if (changed.length) {
    // 이 장을 가리키는 연결 중: 바뀐 위치를 가리키는 것 + 이 장의 한 위치로 딱 떨어지지 않는 것(범위·장 단위)
    const cond = `tgt_chapter = ? AND (tgt_id IN (SELECT value FROM json_each(?)) OR tgt_id NOT IN (SELECT value FROM json_each(?)))`;
    const binds = [ref, JSON.stringify(changed), JSON.stringify(allNow)];
    const scope = own.tenant === SHARED ? "" : "AND tenant = ?"; // 공용 장이면 모든 사용처(5.3)
    const scopeBind = own.tenant === SHARED ? [] : [own.tenant];
    stmts.push(
      // 다시 볼 출처: 자동·대기·승인 연결의 출처(사람 결정은 다시 판정하지 않지만, 같은 출처의 다른 언급을 위해 함께 본다)
      s.q(
        `INSERT INTO link_dirty (tenant, src_key, reason) SELECT DISTINCT tenant, src_key, 'loci' FROM links
          WHERE ${cond} AND status IN ('auto','pending','approved') ${scope}
         ON CONFLICT (tenant, src_key) DO UPDATE SET reason = 'loci', queued_at = strftime('%Y-%m-%d %H:%M:%f', 'now')`,
        ...binds, ...scopeBind,
      ),
      // 승인된 연결(사람·편집진)은 그대로 두고 근거에만 표시(사람 결정을 엔진이 뒤집지 않는다)
      s.q(
        `UPDATE links SET evidence = json_set(CASE WHEN json_valid(evidence) THEN evidence ELSE '{}' END, '$.loci_changed', datetime('now')), updated_at = datetime('now')
          WHERE ${cond} AND status = 'approved' ${scope}`,
        ...binds, ...scopeBind,
      ),
    );
  }
  await batchAll(s.db, stmts);
  return { work, edition, ref, owner: own.tenant === SHARED ? SHARED : "tenant", loci: loci.length, verses: loci.filter((l) => l.level === "verse").length, changed: changed.length };
}

// ── 장소·인물·용어 대상(P6, 설계 2.5·2.7·4.7) ───────────────────────────
// 사용처 대상 = 그 사용처 화면이 있는 것(jsbeob: 장소·지도 장소·인물 소개 글). id 는 사용처가 정하고(jsbeob 은 출처 키 모양 'place:<id>'),
// 공용 사전(위키 220종) 대상과 같은 것이면 meta.same_as(['person/강증산']) 로 '대신'한다 — 없으면 같은 종류·같은 이름이면 자동으로.
// meta.self_keys = 이 대상 자신의 출처 키(자기 페이지 안 언급은 잇지 않음), meta.context = 같은 글에 있어야 확실한 지역 이름.
// 별칭은 글자 또는 {alias, mode: auto|caution|editor|none, weight}. weight<0 이면 그 글자로 공용 대상을 찾지 않게 끈다.
// 대상이 바뀌면 사전 지문이 바뀌어 이 사용처 출처를 밤마다 조금씩 다시 본다(runner 의 재검사, 5.2-4).

const KINDS = ["place", "person", "term"];
const MODES = ["auto", "caution", "editor", "none"];
const MAX_ENTITIES = 2000;

interface EntityIn {
  kind?: string;
  id?: string;
  title: string;
  url?: string | null;
  meta?: Record<string, unknown> | null;
  aliases?: (string | { alias: string; mode?: string; weight?: number })[];
}

function entityStatements(s: D1Stores, tenant: string, kind: string, id: string, body: EntityIn) {
  need(KINDS.includes(kind), "kind 는 place|person|term");
  need(typeof id === "string" && id.length > 0 && id.length <= 200 && !id.includes("/"), "id 는 '/' 없는 200자 이하 문자열");
  need(typeof body.title === "string" && body.title.trim(), "title 이 필요합니다");
  const meta = body.meta && typeof body.meta === "object" ? { ...body.meta } : {};
  for (const k of ["same_as", "self_keys", "context"]) if (k in meta) need(Array.isArray(meta[k]) && (meta[k] as unknown[]).every((x) => typeof x === "string"), `meta.${k} 는 문자열 배열`);
  const al = new Map<string, { mode: string; weight: number }>();
  for (const x of [body.title, ...(body.aliases ?? [])]) {
    const o = typeof x === "string" ? { alias: x } : x;
    need(o && typeof o.alias === "string", "aliases[] 는 글자 또는 {alias, mode?, weight?}");
    const a = o.alias.trim();
    if (!a) continue;
    const mode = o.mode ?? "auto";
    need(MODES.includes(mode), "alias mode 는 auto|caution|editor|none");
    al.set(a, { mode, weight: typeof o.weight === "number" ? o.weight : 1 });
  }
  const target = `${tenant}:${kind}/${id}`;
  return {
    target,
    aliases: [...al.keys()],
    stmts: [
      s.db
        .prepare(
          `INSERT INTO link_entities (tenant, kind, id, title, url, meta, updated_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT (tenant, kind, id) DO UPDATE SET title = excluded.title, url = excluded.url, meta = excluded.meta, updated_at = excluded.updated_at
           WHERE link_entities.title IS NOT excluded.title OR link_entities.url IS NOT excluded.url OR link_entities.meta IS NOT excluded.meta`,
        )
        .bind(tenant, kind, id, body.title.trim(), body.url ?? null, Object.keys(meta).length ? JSON.stringify(meta) : null),
      s.db.prepare(`DELETE FROM link_aliases WHERE tenant = ? AND kind = ? AND target = ?`).bind(tenant, kind, target),
      ...[...al].map(([a, v], i) =>
        s.db
          .prepare(`INSERT OR REPLACE INTO link_aliases (tenant, alias, kind, target, weight, meta, ord) VALUES (?, ?, ?, ?, ?, ?, ?)`)
          .bind(tenant, a, kind, target, v.weight, v.mode === "auto" ? null : JSON.stringify({ mode: v.mode }), i),
      ),
    ],
  };
}

/** PUT /v1/entities/{kind}/{id} — 사용처 대상 하나 */
export async function putEntity(req: Request, a: Auth, s: D1Stores, kind: string, id: string) {
  requireScope(a, "ingest");
  const body = await readJson<EntityIn>(req);
  const r = entityStatements(s, a.tenant, kind, id, body);
  await s.db.batch(r.stmts);
  return { target: r.target, aliases: r.aliases };
}

/** DELETE /v1/entities/{kind}/{id} — 그 대상으로 간 엔진 연결은 다음 실행(사전 지문 바뀜)에서 사라진다 */
export async function deleteEntity(a: Auth, s: D1Stores, kind: string, id: string) {
  requireScope(a, "ingest");
  const target = `${a.tenant}:${kind}/${id}`;
  const r = await s.db.batch([
    s.db.prepare(`DELETE FROM link_entities WHERE tenant = ? AND kind = ? AND id = ?`).bind(a.tenant, kind, id),
    s.db.prepare(`DELETE FROM link_aliases WHERE tenant = ? AND kind = ? AND target = ?`).bind(a.tenant, kind, target),
  ]);
  return { target, deleted: (r[0].meta.changes ?? 0) > 0 };
}

/**
 * PUT /v1/entities — 사용처 대상 전부를 한 번에(목록에 없는 이 사용처 대상은 지운다). jsbeob 은 밤마다·대상 저장 때 이것 하나로 보낸다.
 * 바뀐 것이 없으면 대상 행은 그대로(updated_at 안 바뀜).
 */
export async function putEntities(req: Request, a: Auth, s: D1Stores) {
  requireScope(a, "ingest");
  const body = await readJson<{ entities: EntityIn[] }>(req, 4_000_000);
  need(Array.isArray(body.entities) && body.entities.length <= MAX_ENTITIES, `entities 는 ${MAX_ENTITIES}개까지의 배열`);
  const stmts = [];
  const keep: string[] = [];
  for (const [i, e] of body.entities.entries()) {
    need(e && typeof e.kind === "string" && typeof e.id === "string", `entities[${i}] 에 kind·id 가 필요합니다`);
    const r = entityStatements(s, a.tenant, e.kind!, e.id!, e);
    keep.push(`${e.kind}/${e.id}`);
    stmts.push(...r.stmts);
  }
  const ks = JSON.stringify(keep);
  stmts.push(
    // 이 사용처 대상의 별칭만(공용 대상 덮어쓰기 행 'shared:…' 은 그대로)
    s.db
      .prepare(`DELETE FROM link_aliases WHERE tenant = ? AND kind <> 'work' AND substr(target, 1, length(?) + 1) = ? || ':' AND substr(target, length(?) + 2) NOT IN (SELECT value FROM json_each(?))`)
      .bind(a.tenant, a.tenant, a.tenant, a.tenant, ks),
    s.db.prepare(`DELETE FROM link_entities WHERE tenant = ? AND (kind || '/' || id) NOT IN (SELECT value FROM json_each(?))`).bind(a.tenant, ks),
  );
  // 한 batch(트랜잭션) — 나눠 쓰면 중간에 실패·겹침 때 대상 별칭이 빈 채로 남을 수 있다(리뷰 #117-1). jsbeob 대상 약 30개 ≈ 150문장
  await s.db.batch(stmts);
  return { entities: keep.length };
}

interface EditorLinkIn {
  matcher?: "cite" | "wiki" | "place" | "person" | "term";
  block: string;
  field?: "text" | "source" | "quote" | "note" | "list";
  surface: string;
  occurrence?: number;
  start?: number;
  end?: number;
  tgt_type: "locus" | "chapter" | "entity" | "page";
  tgt_id: string;
  tgt_chapter?: string | null;
  tgt_anchor?: string;
  tgt_anchor_end?: string;
}

/** 편집진 연결(사람이 만든 연결, 3.7) — 한 출처 몫을 통째로 바꾼다 */
export async function putEditorLinks(req: Request, a: Auth, s: D1Stores) {
  requireScope(a, "ingest");
  const body = await readJson<{ src_key: string; links: EditorLinkIn[] }>(req);
  need(typeof body.src_key === "string" && body.src_key, "src_key 가 필요합니다");
  need(Array.isArray(body.links) && body.links.length <= 1000, "links 는 1000개까지의 배열");
  const src = body.src_key;
  const stmts = [s.db.prepare(`DELETE FROM links WHERE tenant = ? AND src_key = ? AND origin = 'editor'`).bind(a.tenant, src)];
  // 위키 표시(P6): tgt_id 'wiki:<대상 이름>' 은 엔진 사전으로 푼다 — 화면 있는 대상이면 approved, 없으면 unresolved(화면에 안 나옴).
  // 위키 대상 이름은 공용 분류의 이름이라 공용 사전에서 찾고 같은 종류 사용처 대상으로만 간다(인물 화은당 ≠ 건물 화은당)
  const dict = body.links.some((l) => l.matcher === "wiki" && typeof l.tgt_id === "string" && l.tgt_id.startsWith("wiki:")) ? await s.entityDict() : null;
  let resolved = 0;
  for (const [i, l] of body.links.entries()) {
    need(typeof l.block === "string" && typeof l.surface === "string" && l.surface, `links[${i}] 에 block·surface 가 필요합니다`);
    need(["locus", "chapter", "entity", "page"].includes(l.tgt_type) && typeof l.tgt_id === "string", `links[${i}].tgt_type·tgt_id`);
    let status = "approved";
    let tgtId = l.tgt_id;
    let evidence: string | null = null;
    if (dict && l.matcher === "wiki" && l.tgt_id.startsWith("wiki:")) {
      need(l.tgt_type === "entity", `links[${i}]: 위키 표시는 tgt_type 'entity'`);
      const name = l.tgt_id.slice(5);
      const k = dict.resolveWiki(name, l.surface);
      tgtId = k ?? l.tgt_id;
      status = k && dict.hasPage(k) ? "approved" : "unresolved";
      if (status === "approved") resolved++;
      evidence = JSON.stringify({ wiki: name, engine: ENGINE_VERSION });
    }
    const matcher = l.matcher ?? "cite";
    need(["cite", "wiki", "place", "person", "term"].includes(matcher), `links[${i}].matcher`);
    const field = l.field ?? "text";
    need(["text", "source", "quote", "note", "list"].includes(field), `links[${i}].field`);
    // 같은 언급의 엔진 키와 맞춘다 → 엔진은 이 언급을 '정해진 것'으로 보고 새로 잇지 않는다(3.7 원칙 2)
    const m = { block: l.block, field, surface: l.surface, occurrence: l.occurrence ?? 1 } as Mention;
    const mk = matcher === "cite" ? mentionKey(src, m) : hash64([matcher, src, l.block, field, l.surface, m.occurrence].join("|"));
    const fp = matcher === "cite" ? fingerprint(src, m, l.tgt_type, l.tgt_id) : hash64([matcher, src, l.block, field, l.surface, `${l.tgt_type}:${l.tgt_id}`].join("|"));
    stmts.push(
      s.db
        .prepare(
          `INSERT INTO links (tenant, id, matcher, src_key, src_block, src_field, surface, occurrence, start_at, end_at, tgt_type, tgt_id, tgt_chapter, tgt_anchor, tgt_anchor_end,
                              score, evidence, origin, status, mention_key, fingerprint, engine_ver)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'editor', ?, ?, ?, 'editor')
           ON CONFLICT (tenant, mention_key, tgt_type, tgt_id) DO UPDATE SET origin = 'editor', status = excluded.status, tgt_chapter = excluded.tgt_chapter,
             tgt_anchor = excluded.tgt_anchor, tgt_anchor_end = excluded.tgt_anchor_end, evidence = excluded.evidence, start_at = excluded.start_at, end_at = excluded.end_at,
             updated_at = datetime('now')`,
        )
        .bind(
          a.tenant, newId(), matcher, src, l.block, field, l.surface, m.occurrence, Number.isInteger(l.start) ? l.start : null, Number.isInteger(l.end) ? l.end : null,
          l.tgt_type, tgtId, l.tgt_chapter ?? null, l.tgt_anchor ?? "", l.tgt_anchor_end ?? "", evidence, status, mk, fp,
        ),
    );
  }
  await batchAll(s.db, stmts);
  return { src_key: src, editor_links: body.links.length, ...(dict ? { wiki_resolved: resolved } : {}) };
}
