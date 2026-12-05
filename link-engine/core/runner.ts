// 한 출처 자료 처리(설계 2.1 runner.ts): matchers → resolvers → judge → 연결 초안, 그리고 바뀐 점(diff).
// DB 를 모른다. 저장은 P2 서비스가 diff 결과를 batch 로 쓴다(5.4-3).

import { DEFAULT_CONFIG, ENGINE_VERSION, type JudgeConfig } from "./config.ts";
import { judge } from "./judge.ts";
import type { EditionIndex } from "./loci.ts";
import { CitationMatcher } from "./matchers/citation.ts";
import { hash64, normalize } from "./normalize.ts";
import type { ExistingLink, LociStore } from "./ports.ts";
import { resolveCitation, sameTarget } from "./resolvers/scripture.ts";
import type { Candidate, EditorCheck, EditorRef, LinkDraft, Mention, MentionResult, SourceDoc, SourceResult, Verdict } from "./types.ts";
import { findWork } from "./works.ts";

export interface RunDeps {
  loci: LociStore;
  config?: JudgeConfig;
  /** 거절 지문 — 이 지문의 후보는 만들지 않는다 */
  rejected?: Set<string>;
}

function keyText(m: Mention): string {
  return normalize(m.surface, "hangul") + "|" + m.surface.replace(/\s+/g, "");
}

export function mentionKey(srcKey: string, m: Mention): string {
  return hash64(["cite", srcKey, m.block, m.field, keyText(m), m.occurrence].join("|"));
}

/** 거절 기억 키: occurrence 를 빼서 글자 앞뒤가 바뀌어도 유지(3.2) */
export function fingerprint(srcKey: string, m: Mention, tgtType: string, tgtId: string): string {
  return hash64(["cite", srcKey, m.block, m.field, keyText(m), `${tgtType}:${tgtId}`].join("|"));
}

/** 편집진 연결과 엔진 후보가 같은 곳인가(3.7 '검증만'): 같은 장 글이고, 편집 연결의 문장 위치가 후보 절 안에 있으면 같다 */
export function agreesWithEditor(c: Candidate, ed: EditorRef): boolean {
  if (c.tgtChapter !== ed.id) return false;
  if (!ed.anchor) return true;
  return c.tgtAnchor === ed.anchor || c.tgtAnchorEnd === ed.anchor || c.span.includes(ed.anchor);
}

function draft(srcKey: string, m: Mention, v: Verdict, c: Candidate | null): LinkDraft {
  const tgtType = c?.tgtType ?? "locus";
  const tgtId = c?.tgtId ?? unresolvedTarget(m, v);
  return {
    matcher: "cite",
    srcKey,
    srcBlock: m.block,
    srcField: m.field,
    surface: m.surface,
    occurrence: m.occurrence,
    startAt: m.start,
    endAt: m.end,
    tgtType,
    tgtId,
    tgtChapter: c?.tgtChapter ?? null,
    tgtAnchor: c?.tgtAnchor ?? "",
    tgtAnchorEnd: c?.tgtAnchorEnd ?? "",
    score: c ? Math.round(c.score * 1000) / 1000 : null,
    evidence: v.evidence,
    ambiguity: v.ambiguity,
    origin: "engine",
    status: v.status,
    mentionKey: mentionKey(srcKey, m),
    fingerprint: fingerprint(srcKey, m, tgtType, tgtId),
    engineVer: ENGINE_VERSION,
  };
}

/** 못 찾음도 대상 칸이 비지 않게: 읽은 번호를 그대로('cheonji@?:1.10', '?:7.18') — 책이 들어오면 재시도(5.3) */
function unresolvedTarget(m: Mention, v: Verdict): string {
  const r = m.ref;
  const loc = r.special ?? [r.pyeon, r.jang, r.jeol].filter((x) => x != null).join(".") + (r.jeolEnd ? `-${r.jeolEnd}` : "");
  return `${v.evidence.parsed.work ?? "?"}@?:${loc}`;
}

export async function analyzeSource(src: SourceDoc, deps: RunDeps): Promise<SourceResult> {
  const cfg = deps.config ?? DEFAULT_CONFIG;
  const dict = await deps.loci.dictionary();
  const matcher = new CitationMatcher(dict);
  const mentions = matcher.find(src.fragments);
  const editions = new Map<string, EditionIndex | null>();
  const editorOf = new Map<string, EditorRef>();
  for (const f of src.fragments) if (f.field === "source" && f.editor) editorOf.set(f.block, f.editor);

  const results: MentionResult[] = [];
  const editorChecks: EditorCheck[] = [];
  const links: LinkDraft[] = [];
  const checked = new Set<string>();

  for (const m of mentions) {
    let idx: EditionIndex | null = null;
    if (m.book.work) {
      const w = findWork(dict, m.book.work);
      const ed = m.book.edition ?? w?.defaultEdition ?? "-";
      const k = `${m.book.work}@${ed}`;
      if (!editions.has(k)) editions.set(k, w ? await deps.loci.edition(m.book.work, ed) : null);
      idx = editions.get(k) ?? null;
    }
    const res = resolveCitation(m, dict, idx);
    let v = judge(m, res, cfg);

    // 편집진 연결이 있는 인용 상자 → 검증만(어긋나면 A7)
    const ed = m.field === "source" ? editorOf.get(m.block) : undefined;
    let check: EditorCheck | null = null;
    if (ed) {
      checked.add(m.block);
      const pool = [...v.candidates, ...res.numbered.map((s) => s.cand)];
      const agree = pool.some((c) => agreesWithEditor(c, ed));
      check = { block: m.block, editor: ed, result: agree || v.status === "unresolved" ? "agree" : "conflict", mention: m, verdict: v };
      if (v.status === "unresolved") check.result = "no-citation";
      editorChecks.push(check);
      if (check.result === "conflict") {
        v = { ...v, status: "pending", ambiguity: "A7", evidence: { ...v.evidence, reason: "편집 연결과 다름" } };
      }
    }

    const ml: LinkDraft[] = [];
    if (!check || check.result === "conflict") {
      if (v.status === "unresolved") ml.push(draft(src.key, m, v, null));
      else {
        const seen: Candidate[] = [];
        for (const c of v.status === "auto" ? v.candidates.slice(0, 1) : v.candidates) {
          if (seen.some((s) => sameTarget(s, c))) continue;
          seen.push(c);
          const d = draft(src.key, m, v, c);
          if (deps.rejected?.has(d.fingerprint)) continue;
          ml.push(d);
        }
      }
    }
    links.push(...ml);
    results.push({ mention: m, verdict: v, editor: check, links: ml });
  }

  // 출처 줄에 인용 표기가 없는 편집진 연결(주문 글 링크 등)
  for (const [block, ed] of editorOf) {
    if (checked.has(block)) continue;
    editorChecks.push({ block, editor: ed, result: "no-citation", mention: null, verdict: null });
  }
  return { srcKey: src.key, mentions: results, editorChecks, links };
}

export interface WritePlan {
  insert: LinkDraft[];
  update: { id: string; draft: LinkDraft }[];
  remove: string[];
  keep: string[];
  /** 엔진 몫으로 남는 결과(insert·update·keep 의 초안) — 실행 기록에 셀 것 */
  counted: LinkDraft[];
}

/**
 * 바뀐 점(5.4 '바뀐 점 쓰기 규칙'): origin='engine' 이고 auto·pending·unresolved·stale 인 행만 새 결과로 바꾼다.
 * human·editor·approved·rejected 는 건드리지 않고, 승인된 언급은 다시 판정하지 않으며, 거절 지문은 다시 만들지 않는다.
 */
export function planWrites(existing: ExistingLink[], fresh: LinkDraft[]): WritePlan {
  const plan: WritePlan = { insert: [], update: [], remove: [], keep: [], counted: [] };
  const mutable = (e: ExistingLink) => e.origin === "engine" && ["auto", "pending", "unresolved", "stale"].includes(e.status);
  const settled = new Set(existing.filter((e) => e.origin !== "engine" || e.status === "approved").map((e) => e.mentionKey));
  const rejected = new Set(existing.filter((e) => e.status === "rejected").map((e) => e.fingerprint));
  const byKey = new Map(existing.filter(mutable).map((e) => [`${e.mentionKey}|${e.tgtType}|${e.tgtId}`, e]));
  // 같은 언급·같은 대상의 바꿀 수 없는 행(되돌림 reverted 등)이 있으면 새로 만들지 않는다(실행 되돌리기를 엔진이 다시 뒤집지 않게)
  const fixed = new Set(existing.filter((e) => !mutable(e)).map((e) => `${e.mentionKey}|${e.tgtType}|${e.tgtId}`));
  const used = new Set<string>();
  for (const d of fresh) {
    if (settled.has(d.mentionKey) || rejected.has(d.fingerprint) || fixed.has(`${d.mentionKey}|${d.tgtType}|${d.tgtId}`)) continue;
    plan.counted.push(d);
    const e = byKey.get(`${d.mentionKey}|${d.tgtType}|${d.tgtId}`);
    if (!e) {
      plan.insert.push(d);
      continue;
    }
    used.add(e.id);
    const same = e.status === d.status && (e.ambiguity ?? null) === d.ambiguity && (e.score ?? null) === d.score && (e.tgtAnchor ?? "") === d.tgtAnchor && (e.tgtAnchorEnd ?? "") === d.tgtAnchorEnd;
    if (same) plan.keep.push(e.id);
    else plan.update.push({ id: e.id, draft: d });
  }
  for (const e of existing) if (mutable(e) && !used.has(e.id)) plan.remove.push(e.id);
  return plan;
}
