// 엔진 API v1 '읽기'(설계 2.7): 화면 그리기용 연결, 역링크, 장 주석, 저장 없는 풀이(resolve).

import { DEFAULT_CONFIG, type JudgeConfig } from "../../../core/config.ts";
import { hash64 } from "../../../core/normalize.ts";
import { analyzeSource } from "../../../core/runner.ts";
import type { SourceDoc } from "../../../core/types.ts";
import { requireScope, type Auth } from "../auth.ts";
import { HttpError, need, readJson } from "../http.ts";
import { D1Stores, SHARED } from "../store/d1.ts";
import type { UsageMeter } from "../usage.ts";

const SHOWN = `('auto','approved')`;

export function judgeConfig(a: Pick<Auth, "config">): JudgeConfig {
  const j = a.config.judge ?? {};
  const out: JudgeConfig = { ...DEFAULT_CONFIG };
  for (const k of Object.keys(DEFAULT_CONFIG) as (keyof JudgeConfig)[]) if (typeof j[k] === "number") out[k] = j[k];
  return out;
}

/** 장 id 들의 제목·주소(이 사용처 + 공용 색인에서) */
async function chapterInfo(s: D1Stores, refs: string[]): Promise<Map<string, { title: string; url: string | null }>> {
  const out = new Map<string, { title: string; url: string | null }>();
  const uniq = [...new Set(refs.filter(Boolean))];
  for (let i = 0; i < uniq.length; i += 80) {
    const part = uniq.slice(i, i + 80);
    const { results } = await s.db
      .prepare(`SELECT chapter_ref, chapter_title, chapter_url FROM link_loci WHERE tenant IN (?, ?) AND chapter_ref IN (${part.map(() => "?").join(",")}) GROUP BY chapter_ref`)
      .bind(s.tenant, SHARED, ...part)
      .all<{ chapter_ref: string; chapter_title: string; chapter_url: string | null }>();
    for (const r of results) out.set(r.chapter_ref, { title: r.chapter_title, url: r.chapter_url });
  }
  return out;
}

/** 장소·인물·용어 대상 key 들의 제목·주소·종류(이 사용처 + 공용) */
export async function entityInfo(s: D1Stores, keys: string[]): Promise<Map<string, { tenant: string; kind: string; id: string; title: string; url: string | null }>> {
  const out = new Map<string, { tenant: string; kind: string; id: string; title: string; url: string | null }>();
  const uniq = [...new Set(keys.filter(Boolean))];
  if (!uniq.length) return out;
  const { results } = await s.db
    .prepare(
      `SELECT tenant, kind, id, title, url FROM link_entities WHERE tenant IN (?, ?) AND (tenant || ':' || kind || '/' || id) IN (SELECT value FROM json_each(?))`,
    )
    .bind(s.tenant, SHARED, JSON.stringify(uniq))
    .all<{ tenant: string; kind: string; id: string; title: string; url: string | null }>();
  for (const r of results) out.set(`${r.tenant}:${r.kind}/${r.id}`, r);
  return out;
}

interface LinkRow {
  id: string; matcher: string; src_key: string; src_block: string; src_field: string; surface: string; occurrence: number; start_at: number | null; end_at: number | null;
  tgt_type: string; tgt_id: string; tgt_chapter: string | null; tgt_anchor: string; tgt_anchor_end: string; origin: string; status: string;
}

/** GET /v1/sources/{key}/links — 화면 그리기용(auto·approved·editor) */
export async function sourceLinks(a: Auth, s: D1Stores, key: string) {
  requireScope(a, "read");
  const { results } = await s.db
    .prepare(
      `SELECT id, matcher, src_key, src_block, src_field, surface, occurrence, start_at, end_at, tgt_type, tgt_id, tgt_chapter, tgt_anchor, tgt_anchor_end, origin, status
         FROM links WHERE tenant = ? AND src_key = ? AND status IN ${SHOWN} ORDER BY src_block, start_at, occurrence`,
    )
    .bind(a.tenant, key)
    .all<LinkRow>();
  const info = await chapterInfo(s, results.map((r) => r.tgt_chapter ?? ""));
  // 장소·인물·용어(P6): 대상 화면(사용처 대상)의 종류·id·제목·주소 — 사용처 화면이 서랍 카드로 연다
  const ents = await entityInfo(s, results.filter((r) => r.tgt_type === "entity").map((r) => r.tgt_id));
  return {
    src_key: key,
    links: results.map((r) => {
      const ci = r.tgt_chapter ? info.get(r.tgt_chapter) : undefined;
      const en = r.tgt_type === "entity" ? ents.get(r.tgt_id) : undefined;
      if (en) {
        return {
          id: r.id, matcher: r.matcher, block: r.src_block, field: r.src_field, surface: r.surface, occurrence: r.occurrence, start: r.start_at, end: r.end_at,
          target: { type: r.tgt_type, id: r.tgt_id, chapter: null, title: en.title, url: en.url, anchor: "", anchor_end: "", entity: { tenant: en.tenant, kind: en.kind, id: en.id } },
          origin: r.origin,
        };
      }
      return {
        id: r.id,
        matcher: r.matcher,
        block: r.src_block,
        field: r.src_field,
        surface: r.surface,
        occurrence: r.occurrence,
        start: r.start_at,
        end: r.end_at,
        target: { type: r.tgt_type, id: r.tgt_id, chapter: r.tgt_chapter, title: ci?.title ?? null, url: ci?.url ?? null, anchor: r.tgt_anchor, anchor_end: r.tgt_anchor_end },
        origin: r.origin,
      };
    }),
  };
}

interface BacklinkRow {
  tenant: string; src_key: string; title: string | null; url: string | null; visibility: string | null;
  src_block: string; surface: string; tgt_id: string; tgt_anchor: string; tgt_anchor_end: string; origin: string; matcher: string;
}

const backlinkCols = `l.tenant, l.src_key, s.title, s.url, s.visibility, l.src_block, l.surface, l.tgt_id, l.tgt_anchor, l.tgt_anchor_end, l.origin, l.matcher`;

function shapeBacklinks(rows: BacklinkRow[], own: string) {
  return rows.map((r) => ({
    ...(r.tenant === own ? {} : { tenant: r.tenant }),
    src_key: r.src_key,
    title: r.title,
    url: r.url,
    visibility: r.visibility ?? "public",
    block: r.src_block,
    surface: r.surface,
    target: r.tgt_id,
    anchor: r.tgt_anchor,
    anchor_end: r.tgt_anchor_end,
    origin: r.origin,
    matcher: r.matcher,
  }));
}

/**
 * GET /v1/targets/{type}/{id}/backlinks — 이 대상(장 글·장소·사용처 글)을 가리키는 이 사용처의 출처.
 * 비공개 출처는 ?private=1 일 때만(사이트가 권한을 보고 거른다).
 */
export async function targetBacklinks(a: Auth, s: D1Stores, type: string, id: string, url: URL) {
  requireScope(a, "read");
  need(["locus", "chapter", "entity", "page"].includes(type), "type 은 locus|chapter|entity|page");
  const priv = url.searchParams.get("private") === "1";
  // 장소·인물·용어 언급(P6): 사용처 대상 id 가 그 화면의 키('place:<id>', 'article:<id>')인 것 — 대상 화면의 역링크에 함께
  const pageKey = type === "chapter" ? `article:${id}` : type === "page" ? id : null;
  const ent = pageKey ? ["place", "person", "term"].map((k) => `${a.tenant}:${k}/${pageKey}`) : [];
  const entCond = ent.length ? ` OR (l.tgt_type = 'entity' AND l.tgt_id IN (?, ?, ?))` : "";
  const where =
    type === "chapter" ? `(l.tgt_chapter = ? OR (l.tgt_type = 'chapter' AND l.tgt_id = ?)${entCond})` : `((l.tgt_type = ? AND l.tgt_id = ?)${entCond})`;
  const binds = type === "chapter" ? [id, id, ...ent] : [type, id, ...ent];
  const { results } = await s.db
    .prepare(
      `SELECT ${backlinkCols} FROM links l LEFT JOIN link_sources s ON s.tenant = l.tenant AND s.src_key = l.src_key
        WHERE l.tenant = ? AND ${where} AND l.status IN ${SHOWN} ${priv ? "" : "AND COALESCE(s.visibility, 'public') = 'public'"}
        ORDER BY l.src_key, l.src_block LIMIT 500`,
    )
    .bind(a.tenant, ...binds)
    .all<BacklinkRow>();
  return { target: { type, id }, backlinks: shapeBacklinks(results, a.tenant) };
}

/** 'daesoon@6:7.22-26' 같은 범위 대상이 절 위치 loc 를 덮는가 */
export function rangeCovers(tgtId: string, locus: string): boolean {
  const i = tgtId.lastIndexOf(":");
  const j = locus.lastIndexOf(":");
  if (i < 0 || j < 0 || tgtId.slice(0, i) !== locus.slice(0, j)) return false;
  const m = /^(.*\.)?(\d+)-(\d+)$/.exec(tgtId.slice(i + 1));
  const n = /^(.*\.)?(\d+)$/.exec(locus.slice(j + 1));
  if (!m || !n || (m[1] ?? "") !== (n[1] ?? "")) return false;
  const v = +n[2];
  return v >= +m[2] && v <= +m[3];
}

/**
 * GET /v1/loci/{locus}/backlinks — 이 구절을 인용한 자료(범위 인용 포함).
 * ?shared=1 이면 다른 사용처가 허락한(config.share_backlinks) public 출처의 연결도 함께(2.6 공용 역링크).
 */
export async function locusBacklinks(a: Auth, s: D1Stores, locus: string, url: URL) {
  requireScope(a, "read");
  const c = locus.lastIndexOf(":");
  need(c > 0 && locus.includes("@"), "locus 는 '<작품>@<판본>:<위치>'");
  const work = locus.slice(0, locus.indexOf("@"));
  if (!(await s.owner(work))) throw new HttpError(404, "no_work", `작품 '${work}' 이 이 사용처에 보이지 않습니다`);
  const prefix = locus.slice(0, locus.lastIndexOf(".") + 1 || c + 1); // 'daesoon@6:7.' — 같은 장의 범위 대상 후보
  const shared = url.searchParams.get("shared") === "1";
  const priv = url.searchParams.get("private") === "1";
  const sel = (tenantCond: string) =>
    `SELECT ${backlinkCols} FROM links l LEFT JOIN link_sources s ON s.tenant = l.tenant AND s.src_key = l.src_key
      WHERE ${tenantCond} AND l.tgt_type = 'locus' AND l.status IN ${SHOWN}
        AND (l.tgt_id = ? OR (substr(l.tgt_id, 1, ?) = ? AND instr(substr(l.tgt_id, ?), '-') > 0))`;
  const pb = [locus, prefix.length, prefix, prefix.length + 1];
  const own = await s.db
    .prepare(`${sel("l.tenant = ?")} ${priv ? "" : "AND COALESCE(s.visibility, 'public') = 'public'"} ORDER BY l.src_key LIMIT 500`)
    .bind(a.tenant, ...pb)
    .all<BacklinkRow>();
  let rows = own.results;
  if (shared) {
    const other = await s.db
      .prepare(
        `${sel("l.tenant <> ? AND l.tenant IN (SELECT tenant FROM link_tenants WHERE status = 'active' AND json_extract(config, '$.share_backlinks') = 1)")}
           AND s.visibility = 'public' ORDER BY l.tenant, l.src_key LIMIT 500`,
      )
      .bind(a.tenant, ...pb)
      .all<BacklinkRow>();
    rows = rows.concat(other.results);
  }
  rows = rows.filter((r) => r.tgt_id === locus || rangeCovers(r.tgt_id, locus));
  return { locus, backlinks: shapeBacklinks(rows, a.tenant) };
}

/** GET /v1/chapters/{work}/{ref}/annotations — 장 하나의 구절별 표시·역링크 수(2.8). 표시(marks)는 P6 장소 matcher 부터 */
export async function chapterAnnotations(a: Auth, s: D1Stores, work: string, ref: string) {
  requireScope(a, "read");
  const own = await s.owner(work);
  if (!own) throw new HttpError(404, "no_work", `작품 '${work}' 이 이 사용처에 보이지 않습니다`);
  const { results: loci } = await s.db
    .prepare(`SELECT sentences FROM link_loci WHERE tenant = ? AND work = ? AND chapter_ref = ? AND level = 'verse' ORDER BY ord`)
    .bind(own.tenant, work, ref)
    .all<{ sentences: string }>();
  if (!loci.length) throw new HttpError(404, "no_chapter", `장 '${ref}' 의 색인이 없습니다`);
  const sents: { a: string; t: string }[] = [];
  const seen = new Set<string>();
  for (const r of loci) for (const x of JSON.parse(r.sentences) as { a: string; t: string }[]) if (!seen.has(x.a)) (seen.add(x.a), sents.push(x));
  const pos = new Map(sents.map((x, i) => [x.a, i]));
  const { results: links } = await s.db
    .prepare(`SELECT src_key, tgt_anchor, tgt_anchor_end FROM links WHERE tenant = ? AND tgt_chapter = ? AND status IN ${SHOWN}`)
    .bind(a.tenant, ref)
    .all<{ src_key: string; tgt_anchor: string; tgt_anchor_end: string }>();
  const cited = new Map<string, Set<string>>();
  for (const l of links) {
    const i = pos.get(l.tgt_anchor);
    if (i == null) continue;
    const j = pos.get(l.tgt_anchor_end || l.tgt_anchor) ?? i;
    for (let k = i; k <= j; k++) {
      const set = cited.get(sents[k].a) ?? new Set<string>();
      set.add(l.src_key);
      cited.set(sents[k].a, set);
    }
  }
  const lines: Record<string, { text_hash: string; marks: unknown[]; cited_by: number }> = {};
  for (const x of sents) lines[x.a] = { text_hash: hash64(x.t), marks: [], cited_by: cited.get(x.a)?.size ?? 0 };
  return { work, ref, text_hash: hash64(sents.map((x) => x.t).join("\n")), lines };
}

/** POST /v1/resolve — 저장 없이 글자 → 언급·후보(편집기 미리보기·시험용, 사용량에 셈) */
export async function resolve(req: Request, a: Auth, s: D1Stores, meter: UsageMeter) {
  requireScope(a, "read");
  const body = await readJson<{ key?: string; fragments: SourceDoc["fragments"] }>(req);
  need(Array.isArray(body.fragments), "fragments 가 필요합니다");
  const doc: SourceDoc = { key: body.key ?? "resolve:preview", fragments: body.fragments };
  meter.add("chars_scanned", doc.fragments.reduce((n, f) => n + (f.text?.length ?? 0), 0));
  const r = await analyzeSource(doc, { loci: s, config: judgeConfig(a) });
  return {
    mentions: r.mentions.map((m) => ({
      block: m.mention.block,
      field: m.mention.field,
      surface: m.mention.surface,
      occurrence: m.mention.occurrence,
      start: m.mention.start,
      end: m.mention.end,
      status: m.verdict.status,
      ambiguity: m.verdict.ambiguity,
      candidates: m.verdict.candidates.map((c) => ({ type: c.tgtType, id: c.tgtId, chapter: c.tgtChapter, anchor: c.tgtAnchor, anchor_end: c.tgtAnchorEnd, score: c.score, via: c.via })),
      editor: m.editor ? m.editor.result : null,
    })),
  };
}
