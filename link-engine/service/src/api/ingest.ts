// 엔진 API v1 '보내기'(설계 2.7): 출처 자료·서재 장·사전 대상·편집진 연결.

import type { ChapterInput } from "../../../core/loci.ts";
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
    const { block, field, text, editor } = f as Record<string, unknown>;
    need(typeof block === "string", `fragments[${i}].block 은 문자열`);
    need(typeof field === "string" && FIELDS.has(field), `fragments[${i}].field 는 text|heading|quote|source`);
    need(typeof text === "string", `fragments[${i}].text 는 문자열`);
    const out: Fragment = { block, field: field as Fragment["field"], text };
    if (editor && typeof editor === "object") {
      const e = editor as Record<string, unknown>;
      need(typeof e.kind === "string" && typeof e.id === "string", `fragments[${i}].editor 는 {kind, id, anchor?}`);
      out.editor = { kind: e.kind, id: e.id, anchor: typeof e.anchor === "string" ? e.anchor : null };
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

/** 사용처 전용 장소·인물·용어 대상(2단계 matcher 의 사전, P6 에서 씀) */
export async function putEntity(req: Request, a: Auth, s: D1Stores, kind: string, id: string) {
  requireScope(a, "ingest");
  need(["place", "person", "term"].includes(kind), "kind 는 place|person|term");
  const body = await readJson<{ title: string; url?: string; meta?: unknown; aliases?: string[] }>(req);
  need(typeof body.title === "string" && body.title.trim(), "title 이 필요합니다");
  const aliases = [...new Set([body.title, ...(body.aliases ?? [])].map((x) => String(x).trim()).filter(Boolean))];
  const target = `${a.tenant}:${kind}/${id}`;
  const stmts = [
    s.db
      .prepare(
        `INSERT INTO link_entities (tenant, kind, id, title, url, meta, updated_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT (tenant, kind, id) DO UPDATE SET title = excluded.title, url = excluded.url, meta = excluded.meta, updated_at = excluded.updated_at`,
      )
      .bind(a.tenant, kind, id, body.title, body.url ?? null, body.meta == null ? null : JSON.stringify(body.meta)),
    s.db.prepare(`DELETE FROM link_aliases WHERE tenant = ? AND kind = ? AND target = ?`).bind(a.tenant, kind, target),
    ...aliases.map((al) => s.db.prepare(`INSERT OR REPLACE INTO link_aliases (tenant, alias, kind, target, weight) VALUES (?, ?, ?, ?, 1)`).bind(a.tenant, al, kind, target)),
  ];
  await s.db.batch(stmts);
  return { target, aliases };
}

interface EditorLinkIn {
  matcher?: "cite" | "wiki" | "place" | "person" | "term";
  block: string;
  field?: "text" | "source" | "quote" | "note" | "list";
  surface: string;
  occurrence?: number;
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
  for (const [i, l] of body.links.entries()) {
    need(typeof l.block === "string" && typeof l.surface === "string" && l.surface, `links[${i}] 에 block·surface 가 필요합니다`);
    need(["locus", "chapter", "entity", "page"].includes(l.tgt_type) && typeof l.tgt_id === "string", `links[${i}].tgt_type·tgt_id`);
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
          `INSERT INTO links (tenant, id, matcher, src_key, src_block, src_field, surface, occurrence, tgt_type, tgt_id, tgt_chapter, tgt_anchor, tgt_anchor_end,
                              score, origin, status, mention_key, fingerprint, engine_ver)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'editor', 'approved', ?, ?, 'editor')
           ON CONFLICT (tenant, mention_key, tgt_type, tgt_id) DO UPDATE SET origin = 'editor', status = 'approved', tgt_chapter = excluded.tgt_chapter,
             tgt_anchor = excluded.tgt_anchor, tgt_anchor_end = excluded.tgt_anchor_end, updated_at = datetime('now')`,
        )
        .bind(a.tenant, newId(), matcher, src, l.block, field, l.surface, m.occurrence, l.tgt_type, l.tgt_id, l.tgt_chapter ?? null, l.tgt_anchor ?? "", l.tgt_anchor_end ?? "", mk, fp),
    );
  }
  await batchAll(s.db, stmts);
  return { src_key: src, editor_links: body.links.length };
}
