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
import { parseEntityKey, type EntityDict } from "./entities.ts";
import { findEntityMentions, judgeEntities, type EntityMention, type EntityVerdict, type Spans } from "./matchers/entity.ts";

export interface RunDeps {
  loci: LociStore;
  config?: JudgeConfig;
  /** 거절 지문 — 이 지문의 후보는 만들지 않는다 */
  rejected?: Set<string>;
  /** 장소·인물·용어 사전(P6). 없으면 경전 인용만 */
  entities?: EntityDict | null;
  /** 사용처 설정 first_mention_only(글마다 첫 언급만, 4.7) — 기본 켬 */
  firstMentionOnly?: boolean;
  /** 이 출처의 기존 연결(편집진 표시 자리·이미 이어진 대상·위키 다시 풀기) */
  existing?: ExistingLink[];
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

// ── 장소·인물·용어(P6) ────────────────────────────────────

/** 장소·인물·용어 언급 키 — 후보가 여러 종류여도 한 언급(대기 묶음·거절)이 같게 'entity' 로 */
export function entityMentionKey(srcKey: string, m: Pick<EntityMention, "block" | "field" | "surface" | "occurrence">): string {
  return hash64(["entity", srcKey, m.block, m.field, m.surface, m.occurrence].join("|"));
}

/**
 * 거절 기억(글 단위): 같은 글·같은 대상 — 한 글에서 그 대상 연결을 거절하면 그 글의 다른 이름 언급('상제님' 거절 뒤 '강증산')도
 * 다시 안 붙는다(리뷰 #117-3). 전에 만든 (글·글자·대상) 지문의 거절 행은 analyzeEntities 가 거절 행의 대상으로 함께 막는다
 */
export function entityFingerprint(srcKey: string, target: string): string {
  return hash64(["entity", srcKey, target].join("|"));
}

/** 블록 글자에서 surface 의 자리(start 가 맞으면 그것, 아니면 occurrence 번째) */
function locateSpan(text: string, surface: string, occurrence: number, start: number | null | undefined): number {
  if (start != null && start >= 0 && text.slice(start, start + surface.length) === surface) return start;
  let at = -1;
  for (let n = 0; n < Math.max(1, occurrence); n++) {
    at = text.indexOf(surface, at + 1);
    if (at < 0) return -1;
  }
  return at;
}

function entityDraft(srcKey: string, v: EntityVerdict, target: string): LinkDraft {
  const m = v.mention;
  const kind = (parseEntityKey(target)?.kind ?? "term") as LinkDraft["matcher"];
  return {
    matcher: kind === "place" || kind === "person" || kind === "term" ? kind : "term",
    srcKey,
    srcBlock: m.block,
    srcField: "text",
    surface: m.surface,
    occurrence: m.occurrence,
    startAt: m.start,
    endAt: m.end,
    tgtType: "entity",
    tgtId: target,
    tgtChapter: null,
    tgtAnchor: "",
    tgtAnchorEnd: "",
    score: v.status === "auto" ? 1 : v.status === "pending" ? 0.5 : null,
    evidence: {
      matcher: "entity",
      alias: m.surface,
      mode: m.targets.find((t) => t.key === target)?.mode ?? "auto",
      targets: m.targets.map((t) => t.key),
      ...(v.reason ? { reason: v.reason } : {}),
      engine: ENGINE_VERSION,
    },
    ambiguity: v.ambiguity,
    origin: "engine",
    status: v.status,
    mentionKey: entityMentionKey(srcKey, m),
    fingerprint: entityFingerprint(srcKey, target),
    engineVer: ENGINE_VERSION,
  };
}

/**
 * 장소·인물·용어 찾기 + 판정(4.7). 편집진 표시 자리(위키 표시 등)는 건드리지 않고, 이미 이 글에 이어진 대상(편집진·사람 승인)은
 * 첫 언급으로 친다. 편집진 위키 연결은 지금 사전으로 다시 풀어(editorUpdates) 대상이 바뀌었으면 고친다.
 */
export function analyzeEntities(src: SourceDoc, dict: EntityDict, o: { firstMentionOnly: boolean; rejected?: Set<string>; existing?: ExistingLink[] }) {
  const existing = o.existing ?? [];
  const spans: Spans = new Map();
  const covered = new Set<string>();
  const editorUpdates: SourceResult["editorUpdates"] = [];
  const textOf = new Map<string, string>();
  for (const f of src.fragments) if (f.field === "text" && !textOf.has(f.block)) textOf.set(f.block, f.text);
  for (const e of existing) {
    if (e.origin === "editor" && e.block != null && e.surface && (e.field ?? "text") === "text") {
      const t = textOf.get(e.block);
      const at = t != null ? locateSpan(t, e.surface, e.occurrence ?? 1, e.startAt) : -1;
      if (at >= 0) spans.set(e.block, [...(spans.get(e.block) ?? []), [at, at + e.surface.length]]);
    }
    let tgtId = e.tgtId;
    let status = e.status;
    if (e.origin === "editor" && e.matcher === "wiki" && e.wiki) {
      // 위키 표시 다시 풀기(사전·합치기가 바뀌었을 때)
      const k = dict.resolveWiki(e.wiki, e.surface);
      const next = k ?? `wiki:${e.wiki}`;
      const st = k && dict.hasPage(k) ? "approved" : "unresolved";
      // 같은 언급·같은 대상의 다른 행이 이미 있으면 고칠 수 없다(UNIQUE) — 그대로 둔다(매번 '바뀜'으로 세지 않게, 리뷰 #117-5)
      const clash = next !== e.tgtId && existing.some((o) => o.id !== e.id && o.mentionKey === e.mentionKey && o.tgtType === e.tgtType && o.tgtId === next);
      if (!clash && (next !== e.tgtId || st !== e.status)) editorUpdates.push({ id: e.id, tgtId: next, status: st });
      tgtId = next;
      status = st;
    }
    if (e.tgtType === "entity" && (status === "approved" || (e.origin === "editor" && status !== "unresolved"))) covered.add(tgtId);
  }
  // 이 글에서 거절한 대상(지문 모양과 관계없이 거절 행의 대상 — 옛 (글·글자·대상) 지문 행 호환)
  const rejectedTargets = new Set(existing.filter((e) => e.status === "rejected" && e.tgtType === "entity").map((e) => e.tgtId));
  const mentions = findEntityMentions(src.fragments, dict, spans);
  const docText = src.fragments.map((f) => f.text).join("\n");
  const verdicts = judgeEntities(mentions, dict, {
    srcKey: src.key,
    firstMentionOnly: o.firstMentionOnly,
    covered,
    docText,
    rejected: (_m, t) => rejectedTargets.has(t) || !!o.rejected?.has(entityFingerprint(src.key, t)),
  });
  // 화면 없는 대상(못 찾음)은 연결 행으로 두지 않는다 — 대상 화면이 생기면 사전 지문이 바뀌어 출처를 다시 보므로(5.2-4) 그때 잇는다.
  // (편집진 위키 표시는 표시마다 행을 두고 unresolved 로 남긴다 — putEditorLinks)
  const links: LinkDraft[] = [];
  for (const v of verdicts) if (v.status !== "unresolved") for (const t of v.targets) links.push(entityDraft(src.key, v, t));
  return { verdicts, links, editorUpdates };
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

  // 장소·인물·용어(P6) — 경전 인용이 감싼 자리(인용 표기 글자)와 겹치는 이름은 인용이 이긴다
  let entities: SourceResult["entities"] = [];
  let editorUpdates: SourceResult["editorUpdates"] = [];
  if (deps.entities) {
    const cited = new Map<string, [number, number][]>();
    for (const r of results) if (r.mention.field === "text" || r.mention.field === "note" || r.mention.field === "list") cited.set(r.mention.block, [...(cited.get(r.mention.block) ?? []), [r.mention.start, r.mention.end]]);
    const er = analyzeEntities(src, deps.entities, { firstMentionOnly: deps.firstMentionOnly ?? true, rejected: deps.rejected, existing: deps.existing });
    const keep = er.links.filter((d) => !(cited.get(d.srcBlock) ?? []).some(([a, b]) => d.startAt < b && a < d.endAt));
    links.push(...keep);
    entities = er.verdicts.map((v) => ({ surface: v.mention.surface, block: v.mention.block, status: v.status, ambiguity: v.ambiguity, targets: v.targets }));
    editorUpdates = er.editorUpdates;
  }
  return { srcKey: src.key, mentions: results, entities, editorChecks, links, editorUpdates };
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
