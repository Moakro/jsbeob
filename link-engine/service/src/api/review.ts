// 엔진 API v1 '검토'·'기록'(설계 2.7, 6.3, 5.7, 8장 P5): 연결 대기·자동 연결 보기, 승인·거절, 대기 수, 날짜별 통계.
//   GET  /v1/review?status=pending|auto&limit=50   언급별로 묶은 목록(출처 글자·후보 절 본문 포함 — 사용처 화면이 그대로 그린다)
//   POST /v1/links/{id}/approve      {by}           대기 후보 하나 승인 → origin='human', status='approved'. 같은 언급의 나머지 후보는 거절(지문 기억)
//   POST /v1/mentions/{key}/reject   {by}           언급 하나의 대기·자동 연결을 모두 거절(지문 기억 — 다음 실행에서 다시 안 나옴)
//   GET  /v1/review/count                           대기 언급 수(배지)
//   GET  /v1/stats?from=&to=                        날짜(한국)별 자동·승인·대기·못 찾음·오류 수
// 승인·거절한 사람은 사용처 사용자 id(by)로 남긴다(엔진은 이름을 모름). 못 찾음(unresolved)은 목록에 내지 않는다(오너 결정 4).

import { normalize } from "../../../core/normalize.ts";
import { coveredMask } from "../../../core/similarity.ts";
import type { WorkDef } from "../../../core/works.ts";
import { requireScope, type Auth } from "../auth.ts";
import { HttpError, need, readJson } from "../http.ts";
import { D1Stores, SHARED } from "../store/d1.ts";
import type { UsageMeter } from "../usage.ts";
import { entityInfo, rangeCovers } from "./read.ts";

/** 후보 절 본문을 이 글자 수 안으로(인용과 겹치는 문장 중심) */
export const VERSE_MAX = 240;
/** 출처 문단은 언급 문장 앞뒤 한 문장씩, 그래도 길면 이 글자 수 안으로 */
export const CONTEXT_MAX = 360;

interface Row {
  id: string; src_key: string; src_block: string; src_field: string; surface: string; occurrence: number; start_at: number | null; end_at: number | null;
  tgt_type: string; tgt_id: string; tgt_chapter: string | null; tgt_anchor: string; tgt_anchor_end: string; score: number | null;
  evidence: string | null; ambiguity: string | null; status: string; mention_key: string; created_at: string; updated_at: string; matcher: string;
}

interface Frag { block: string; field: string; text: string }

const parse = <T>(s: string | null | undefined, d: T): T => {
  if (!s) return d;
  try {
    return JSON.parse(s) as T;
  } catch {
    return d;
  }
};

// ── 글자 자르기 ──────────────────────────────────────────────

/** 문장 경계(마침표류·줄바꿈) — [시작, 끝) 목록 */
export function sentenceSpans(t: string): [number, number][] {
  const out: [number, number][] = [];
  const re = /[^.!?。\n]*(?:[.!?。]+["'」』”’)\]]*|\n|$)/g;
  for (const m of t.matchAll(re)) {
    if (!m[0]) {
      if (m.index! >= t.length) break;
      continue;
    }
    out.push([m.index!, m.index! + m[0].length]);
  }
  return out.length ? out : [[0, t.length]];
}

/** 문단 글자에서 언급 문장과 앞뒤 한 문장 — mark 는 잘라 낸 글자 안 위치 */
export function contextAround(text: string, start: number, end: number, max = CONTEXT_MAX): { text: string; mark: [number, number] } {
  const spans = sentenceSpans(text);
  let i = spans.findIndex(([a, b]) => start >= a && start < b);
  if (i < 0) i = spans.length - 1;
  let j = spans.findIndex(([a, b]) => end > a && end <= b);
  if (j < i) j = i;
  let a = spans[Math.max(0, i - 1)][0];
  let b = spans[Math.min(spans.length - 1, j + 1)][1];
  // 너무 길면 언급 둘레만
  if (b - a > max) {
    const half = Math.max(0, Math.floor((max - (end - start)) / 2));
    a = Math.max(a, start - half);
    b = Math.min(b, end + half);
  }
  let out = text.slice(a, b);
  const lead = out.length - out.trimStart().length;
  out = out.trim();
  const pre = a > 0 ? "… " : "";
  const post = b < text.length && text.slice(b).trim() ? " …" : "";
  const ms = pre.length + start - a - lead;
  return { text: pre + out + post, mark: [ms, ms + (end - start)] };
}

/** 절 문장들 → 화면용 본문. 길면 비교 글자(인용·문단)와 가장 많이 겹치는 문장을 가운데 두고 잘라 낸다 */
export function verseExcerpt(sents: string[], ref: string, max = VERSE_MAX): string {
  const all = sents.map((s) => s.trim()).filter(Boolean);
  if (!all.length) return "";
  if (all.join(" ").length <= max) return all.join(" ");
  const r = normalize(ref);
  let best = 0;
  let bestN = -1;
  all.forEach((s, i) => {
    const n = r ? coveredMask(normalize(s), r).filter(Boolean).length : 0;
    if (n > bestN) (best = i), (bestN = n);
  });
  let first = best;
  let last = best;
  let len = all[best].length;
  for (;;) {
    const next = last + 1 < all.length ? all[last + 1].length + 1 : Infinity;
    const prev = first > 0 ? all[first - 1].length + 1 : Infinity;
    const pick = next <= prev ? "next" : "prev";
    const add = Math.min(next, prev);
    if (!Number.isFinite(add) || len + add > max) break;
    if (pick === "next") last++;
    else first--;
    len += add;
  }
  let body = all.slice(first, last + 1).join(" ");
  const cut = body.length > max;
  if (cut) body = body.slice(0, max);
  return `${first > 0 ? "… " : ""}${body}${cut || last < all.length - 1 ? " …" : ""}`;
}

/** 'daesoon@6:1.7' → '대순전경 1장 7절', 범위 '7.22-26' → '7장 22~26절' */
export function locusName(tgtId: string, work: WorkDef | undefined, chapterTitle: string | null): string {
  const at = tgtId.indexOf("@");
  const c = tgtId.lastIndexOf(":");
  if (at < 0 || c < 0) return chapterTitle ?? tgtId;
  const edition = tgtId.slice(at + 1, c);
  const loc = tgtId.slice(c + 1);
  const title = work?.title ?? tgtId.slice(0, at);
  const ed = work && edition !== work.defaultEdition ? work.editions.find((e) => e.edition === edition) : undefined;
  const book = ed?.label ? `${title} ${ed.label}` : title;
  const units = work?.numbering === "편.장.절" ? ["편", "장", "절"] : work?.numbering === "장" ? ["장"] : ["장", "절"];
  const parts = loc.split(".");
  if (!parts.every((p) => /^\d+(-\d+)?$/.test(p)) || parts.length > units.length) return chapterTitle ? `${book} ${chapterTitle}` : `${book} ${loc}`;
  const off = units.length - parts.length;
  return `${book} ${parts.map((p, i) => `${p.replace("-", "~")}${units[i + off]}`).join(" ")}`;
}

/** 장소·인물·용어 후보의 종류 이름(대기 목록 후보 줄) */
const ENTITY_KIND: Record<string, string> = { place: "장소", person: "인물", term: "용어" };

/** 링크의 src_field → 받아 둔 조각의 field(문단 종류 note·list 는 text 조각 안) */
const fragField = (f: string) => (f === "quote" || f === "source" ? f : "text");

function findFragment(frags: Frag[], r: Row): Frag | null {
  const same = frags.filter((f) => f.block === r.src_block && f.field === fragField(r.src_field));
  if (r.start_at != null) {
    const hit = same.find((f) => f.text.slice(r.start_at!, r.end_at ?? r.start_at! + r.surface.length) === r.surface);
    if (hit) return hit;
  }
  return same.find((f) => f.text.includes(r.surface)) ?? null;
}

// ── 목록 ───────────────────────────────────────────────────

/** GET /v1/review?status=pending|auto&limit=50 */
export async function reviewList(a: Auth, s: D1Stores, url: URL) {
  requireScope(a, "review");
  const status = url.searchParams.get("status") ?? "pending";
  need(status === "pending" || status === "auto", "status 는 pending|auto");
  const limit = Math.min(Math.max(1, Number(url.searchParams.get("limit")) || 50), 200);
  const t = a.tenant;

  // 언급 limit 개(최근 것부터) → 그 언급의 행 전부
  let rows: Row[];
  const cols = `id, matcher, src_key, src_block, src_field, surface, occurrence, start_at, end_at, tgt_type, tgt_id, tgt_chapter, tgt_anchor, tgt_anchor_end, score, evidence, ambiguity, status, mention_key, created_at, updated_at`;
  if (status === "pending") {
    ({ results: rows } = await s.db
      .prepare(
        `SELECT ${cols} FROM links WHERE tenant = ? AND status = 'pending' AND mention_key IN (
           SELECT mention_key FROM links WHERE tenant = ? AND status = 'pending' GROUP BY mention_key ORDER BY MAX(created_at) DESC, mention_key LIMIT ?)
         ORDER BY score DESC, tgt_id`,
      )
      .bind(t, t, limit)
      .all<Row>());
  } else {
    ({ results: rows } = await s.db
      .prepare(`SELECT ${cols} FROM links WHERE tenant = ? AND status = 'auto' AND origin = 'engine' ORDER BY updated_at DESC, id LIMIT ?`)
      .bind(t, limit)
      .all<Row>());
  }
  if (!rows.length) return { status, mentions: 0, sources: [] };

  // 출처 조각·제목
  const keys = [...new Set(rows.map((r) => r.src_key))];
  const srcs = new Map<string, { title: string | null; url: string | null; frags: Frag[] }>();
  for (let i = 0; i < keys.length; i += 80) {
    const part = keys.slice(i, i + 80);
    const { results } = await s.db
      .prepare(`SELECT src_key, title, url, fragments FROM link_sources WHERE tenant = ? AND src_key IN (${part.map(() => "?").join(",")})`)
      .bind(t, ...part)
      .all<{ src_key: string; title: string | null; url: string | null; fragments: string }>();
    for (const r of results) srcs.set(r.src_key, { title: r.title, url: r.url, frags: parse<Frag[]>(r.fragments, []) });
  }

  // 후보 장의 위치 색인(이 사용처 + 공용)
  const chapters = [...new Set(rows.map((r) => r.tgt_chapter || (r.tgt_type === "chapter" ? r.tgt_id : "")).filter(Boolean))];
  const loci = new Map<string, { locus: string; title: string; sents: { a: string; t: string }[] }[]>();
  for (let i = 0; i < chapters.length; i += 80) {
    const part = chapters.slice(i, i + 80);
    const { results } = await s.db
      .prepare(
        `SELECT chapter_ref, locus, chapter_title, sentences FROM link_loci WHERE tenant IN (?, ?) AND chapter_ref IN (${part.map(() => "?").join(",")}) ORDER BY ord`,
      )
      .bind(t, SHARED, ...part)
      .all<{ chapter_ref: string; locus: string; chapter_title: string; sentences: string }>();
    for (const r of results) {
      const list = loci.get(r.chapter_ref) ?? [];
      list.push({ locus: r.locus, title: r.chapter_title, sents: parse(r.sentences, []) });
      loci.set(r.chapter_ref, list);
    }
  }
  const dict = await s.dictionary();
  const works = new Map(dict.works.map((w) => [w.work, w]));
  // 장소·인물·용어 후보(P6) — 대상 이름과 종류
  const ents = await entityInfo(s, rows.filter((r) => r.tgt_type === "entity").map((r) => r.tgt_id));

  // 언급별로 묶기
  const byMention = new Map<string, Row[]>();
  for (const r of rows) byMention.set(r.mention_key, [...(byMention.get(r.mention_key) ?? []), r]);

  type Mention = ReturnType<typeof shapeMention>;
  function shapeMention(rs: Row[]) {
    const r0 = rs[0];
    const src = srcs.get(r0.src_key);
    const frags = src?.frags ?? [];
    const frag = findFragment(frags, r0);
    const at = frag ? (r0.start_at != null && frag.text.slice(r0.start_at, r0.end_at ?? undefined) === r0.surface ? r0.start_at : frag.text.indexOf(r0.surface)) : -1;
    const context = frag && at >= 0 ? contextAround(frag.text, at, at + r0.surface.length) : { text: r0.surface, mark: [0, r0.surface.length] as [number, number] };
    // 인용 상자 출처 줄의 언급이면 인용문을 함께(판단 근거)
    const quote = r0.src_field === "source" ? (frags.find((f) => f.block === r0.src_block && f.field === "quote")?.text.trim() ?? null) : null;
    const compare = quote ?? context.text;
    const candidates = rs.map((r) => {
      if (r.tgt_type === "entity") {
        const en = ents.get(r.tgt_id);
        return { id: r.id, type: r.tgt_type, target: r.tgt_id, name: en?.title ?? r.tgt_id, text: ENTITY_KIND[en?.kind ?? r.matcher] ?? "", score: r.score };
      }
      const ev = parse<{ parsed?: { work?: string | null } }>(r.evidence, {});
      const chap = r.tgt_chapter || (r.tgt_type === "chapter" ? r.tgt_id : "");
      const list = loci.get(chap) ?? [];
      let sents: string[] = [];
      const chapterTitle: string | null = list[0]?.title ?? null;
      if (r.tgt_type === "locus") {
        const hit = list.filter((l) => l.locus === r.tgt_id || rangeCovers(r.tgt_id, l.locus));
        sents = hit.flatMap((l) => l.sents.map((x) => x.t));
        if (!sents.length && r.tgt_anchor) {
          // 색인 id 가 다르면 문장 위치(앵커)로
          const flat = list.flatMap((l) => l.sents);
          const i = flat.findIndex((x) => x.a === r.tgt_anchor);
          const j = r.tgt_anchor_end ? flat.findIndex((x) => x.a === r.tgt_anchor_end) : i;
          if (i >= 0) sents = flat.slice(i, Math.max(i, j) + 1).map((x) => x.t);
        }
      } else {
        const seen = new Set<string>();
        for (const l of list) for (const x of l.sents) if (!seen.has(x.a)) (seen.add(x.a), sents.push(x.t));
      }
      const workKey = r.tgt_type === "locus" ? r.tgt_id.slice(0, r.tgt_id.indexOf("@")) : (ev.parsed?.work ?? "");
      const work = works.get(workKey);
      const name =
        r.tgt_type === "locus"
          ? locusName(r.tgt_id, work, chapterTitle)
          : chapterTitle && work && !chapterTitle.includes(work.title)
            ? `${work.title} ${chapterTitle}`
            : (chapterTitle ?? work?.title ?? r.tgt_id);
      return { id: r.id, type: r.tgt_type, target: r.tgt_id, name, text: verseExcerpt(sents, compare), score: r.score };
    });
    return {
      mention_key: r0.mention_key,
      // 후보 종류가 섞이면(인물 화은당·건물 화은당) 종류 없이
      matcher: rs.every((r) => r.matcher === r0.matcher) ? r0.matcher : null,
      src_key: r0.src_key,
      block: r0.src_block,
      field: r0.src_field,
      surface: r0.surface,
      quote,
      context: context.text,
      mark: context.mark,
      ambiguity: r0.ambiguity,
      at: status === "auto" ? r0.updated_at : r0.created_at,
      candidates,
      /** 문단 안 순서(묶음 안 정렬) */
      _order: frag ? frags.indexOf(frag) * 1e6 + Math.max(0, at) : 1e12,
    };
  }

  const groups = new Map<string, { src_key: string; title: string | null; url: string | null; mentions: Mention[] }>();
  for (const rs of byMention.values()) {
    const m = shapeMention(rs);
    const g = groups.get(m.src_key) ?? { src_key: m.src_key, title: srcs.get(m.src_key)?.title ?? null, url: srcs.get(m.src_key)?.url ?? null, mentions: [] };
    g.mentions.push(m);
    groups.set(m.src_key, g);
  }
  const sources = [...groups.values()].map((g) => ({
    ...g,
    mentions: g.mentions.sort((x, y) => x._order - y._order).map(({ _order, ...m }) => m),
  }));
  return { status, mentions: byMention.size, sources };
}

// ── 승인·거절 ───────────────────────────────────────────────

async function pendingCount(s: D1Stores): Promise<number> {
  const r = await s.db.prepare(`SELECT COUNT(DISTINCT mention_key) AS n FROM links WHERE tenant = ? AND status = 'pending'`).bind(s.tenant).first<{ n: number }>();
  return Number(r?.n ?? 0);
}

async function reviewer(req: Request): Promise<string> {
  const body = await readJson<{ by?: unknown }>(req).catch(() => ({}) as { by?: unknown });
  const by = typeof body.by === "string" ? body.by.trim() : typeof body.by === "number" ? String(body.by) : "";
  need(by && by.length <= 100, "by(승인·거절한 사용자 id)가 필요합니다");
  return by;
}

/** POST /v1/links/{id}/approve — 대기 후보 하나 승인. 같은 언급의 다른 대기 후보는 거절 */
export async function approve(req: Request, a: Auth, s: D1Stores, id: string, meter: UsageMeter) {
  requireScope(a, "review");
  const by = await reviewer(req);
  const t = a.tenant;
  const link = await s.db.prepare(`SELECT id, src_key, mention_key, status FROM links WHERE tenant = ? AND id = ?`).bind(t, id).first<{ id: string; src_key: string; mention_key: string; status: string }>();
  if (!link) throw new HttpError(404, "no_link", "연결이 없습니다");
  if (link.status !== "pending") throw new HttpError(409, "not_pending", `대기 연결이 아닙니다(${link.status})`);
  const [, others] = await s.db.batch([
    s.db
      .prepare(`UPDATE links SET status = 'approved', origin = 'human', reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now') WHERE tenant = ? AND id = ? AND status = 'pending'`)
      .bind(by, t, id),
    s.db
      .prepare(
        `UPDATE links SET status = 'rejected', reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
          WHERE tenant = ? AND mention_key = ? AND id <> ? AND status IN ('pending','auto') AND origin = 'engine'`,
      )
      .bind(by, t, link.mention_key, id),
  ]);
  meter.add("links_reviewed", 1 + Number(others.meta.changes ?? 0));
  return { ok: true, src_key: link.src_key, changed: true, pending: await pendingCount(s) };
}

/** POST /v1/mentions/{key}/reject — 언급 하나의 대기·자동 연결을 모두 거절(지문 기억) */
export async function reject(req: Request, a: Auth, s: D1Stores, mentionKey: string, meter: UsageMeter) {
  requireScope(a, "review");
  const by = await reviewer(req);
  const t = a.tenant;
  const { results } = await s.db
    .prepare(`SELECT id, src_key, status FROM links WHERE tenant = ? AND mention_key = ? AND status IN ('pending','auto') AND origin = 'engine'`)
    .bind(t, mentionKey)
    .all<{ id: string; src_key: string; status: string }>();
  if (!results.length) throw new HttpError(404, "no_mention", "거절할 대기·자동 연결이 없습니다");
  await s.db
    .prepare(
      `UPDATE links SET status = 'rejected', reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
        WHERE tenant = ? AND mention_key = ? AND status IN ('pending','auto') AND origin = 'engine'`,
    )
    .bind(by, t, mentionKey)
    .run();
  meter.add("links_reviewed", results.length);
  return { ok: true, src_key: results[0].src_key, rejected: results.length, changed: results.some((r) => r.status === "auto"), pending: await pendingCount(s) };
}

/** GET /v1/review/count — 대기 언급 수 */
export async function reviewCount(a: Auth, s: D1Stores) {
  requireScope(a, "review");
  return { pending: await pendingCount(s) };
}

// ── 통계(5.7) ──────────────────────────────────────────────

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const kst = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);

/** GET /v1/stats?from=&to= — 날짜(한국)별. 자동·대기·못 찾음·오류 = 실행 기록 합계, 승인 = 그날 사람이 승인한 연결 수 */
export async function stats(a: Auth, s: D1Stores, url: URL) {
  requireScope(a, "read");
  const to = url.searchParams.get("to") ?? kst(Date.now());
  const from = url.searchParams.get("from") ?? kst(Date.parse(`${to}T00:00:00Z`) - 30 * 86400_000);
  need(DAY.test(from) && DAY.test(to), "from·to 는 YYYY-MM-DD");
  const [runs, ok] = await s.db.batch([
    s.db
      .prepare(
        `SELECT date(started_at, '+9 hours') AS day, SUM(links_auto) AS auto, SUM(links_pending) AS pending, SUM(links_unresolved) AS unresolved, SUM(errors) AS errors
           FROM link_runs WHERE tenant = ? AND date(started_at, '+9 hours') BETWEEN ? AND ? GROUP BY 1`,
      )
      .bind(a.tenant, from, to),
    s.db
      .prepare(
        `SELECT date(reviewed_at, '+9 hours') AS day, COUNT(*) AS approved FROM links
          WHERE tenant = ? AND status = 'approved' AND origin = 'human' AND reviewed_at IS NOT NULL AND date(reviewed_at, '+9 hours') BETWEEN ? AND ? GROUP BY 1`,
      )
      .bind(a.tenant, from, to),
  ]);
  const days = new Map<string, { day: string; auto: number; approved: number; pending: number; unresolved: number; errors: number }>();
  const row = (d: string) => days.get(d) ?? { day: d, auto: 0, approved: 0, pending: 0, unresolved: 0, errors: 0 };
  for (const r of runs.results as Record<string, number | string>[]) {
    const x = row(String(r.day));
    Object.assign(x, { auto: Number(r.auto ?? 0), pending: Number(r.pending ?? 0), unresolved: Number(r.unresolved ?? 0), errors: Number(r.errors ?? 0) });
    days.set(x.day, x);
  }
  for (const r of ok.results as Record<string, number | string>[]) {
    const x = row(String(r.day));
    x.approved = Number(r.approved ?? 0);
    days.set(x.day, x);
  }
  return { from, to, days: [...days.values()].sort((x, y) => y.day.localeCompare(x.day)) };
}
