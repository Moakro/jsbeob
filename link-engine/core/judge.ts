// 판정(설계 4.4 '확실함', 4.5 '애매함', 오너 결정 1·3·4).
//  - 인용 상자: 덮음 ≥ 0.90 + 같은 책 최근접 = 번호 위치(다른 절과 차이 ≥ 0.20) → 자동
//  - 절 없는 책 인용 상자: 장(나뉜 글 중 하나)에 덮음 ≥ 0.95 → 장 단위 자동
//  - 본문 표기(번호만): 핵심어 대조가 맞고(최근접 = 번호 위치) **같은 문단에서** 책이 이어진 경우만 자동,
//    문단을 넘어 이은 것 A5, 핵심어가 약한 것 A8
//  - 못 찾음: 서재에 없는 책·금지 별칭·가르는 말로 다른 책·번호 위치도 글자도 없음 → 대기에 안 올림(결정 4)

import { DEFAULT_CONFIG, ENGINE_VERSION, type JudgeConfig } from "./config.ts";
import { bestOther, type Resolution } from "./resolvers/scripture.ts";
import type { Ambiguity, Candidate, Evidence, Mention, Verdict } from "./types.ts";

function evidence(m: Mention, res: Resolution, extra: Partial<Evidence> = {}): Evidence {
  const top = res.numbered[0];
  const other = top ? bestOther(res, top.cand) : res.ranking[0] ?? null;
  const ev: Evidence = {
    parsed: { work: res.work, edition: res.edition, pyeon: m.ref.pyeon, jang: m.ref.jang, jeol: m.ref.jeol, jeolEnd: m.ref.jeolEnd, special: m.ref.special },
    carried: m.book.carried,
    carriedFrom: m.book.carriedFrom,
    measure: res.measure,
    numbered: top ? round(top.score) : null,
    nearest: res.ranking[0] ? { locus: label(res.ranking[0].cand), score: round(res.ranking[0].score) } : null,
    second: other ? { locus: label(other.cand), score: round(other.score) } : null,
    engine: ENGINE_VERSION,
    ...extra,
  };
  if (res.measure === "keywords") {
    ev.keywords = res.keywords;
  }
  return ev;
}

const round = (x: number) => Math.round(x * 1000) / 1000;
const label = (c: Candidate) => (c.tgtType === "chapter" ? `chapter:${c.tgtChapter}` : c.tgtId);

function verdict(status: Verdict["status"], ambiguity: Ambiguity | null, candidates: Candidate[], ev: Evidence): Verdict {
  return { status, ambiguity, candidates: status === "unresolved" ? [] : candidates, evidence: ev };
}

const UNRESOLVED_REASON: Record<string, string> = {
  "no-book": "이을 책 없음",
  forbidden: "금지 별칭",
  "unknown-book": "사전에 없는 책",
  "other-work": "가르는 말 — 서재 밖 다른 책",
  "not-in-library": "서재 색인 없음",
};

export function judge(m: Mention, res: Resolution, cfg: JudgeConfig = DEFAULT_CONFIG): Verdict {
  if (res.kind !== "ok" && res.kind !== "qualifier-mismatch") {
    return verdict("unresolved", null, [], evidence(m, res, { reason: UNRESOLVED_REASON[res.kind] ?? res.kind }));
  }
  const top = res.numbered[0] ?? null;
  const other = top ? bestOther(res, top.cand) : res.ranking[0] ?? null;
  const ev = evidence(m, res);

  // 번호 위치 없음
  if (!top) {
    if (res.measure === "coverage" && other && other.score >= cfg.quoteAuto) {
      return verdict("pending", "A2", [other.cand], { ...ev, reason: "번호 위치 없음 — 글자는 다른 절" });
    }
    return verdict("unresolved", null, [], { ...ev, reason: "번호 위치 없음" });
  }
  const cands = (extra: (Candidate | undefined)[] = []) => [top.cand, ...extra.filter((c): c is Candidate => !!c)];

  if (res.kind === "qualifier-mismatch") return verdict("pending", "A4", cands(), { ...ev, reason: "가르는 말이 서재 판본과 다름" });
  if (res.pyeonMissing) return verdict("pending", "A6", res.numbered.map((s) => s.cand), { ...ev, reason: "편 없음" });
  if (res.partial) return verdict("pending", "A6", cands(), { ...ev, reason: "범위 일부가 책 밖" });

  // 인용 상자(인용문 있음): 덮음 비율
  if (res.measure === "coverage") {
    if (res.chapterLevel) {
      if (res.numbering === "장") {
        if (top.score >= cfg.chapterAuto) return verdict("auto", null, cands(), ev);
        return verdict("pending", "A1", res.numbered.map((s) => s.cand), { ...ev, reason: "장 안 글자 약함" });
      }
      // 절이 있는 책을 장만으로 인용(장 이름만) → 대기. 장 안 가장 맞는 절도 후보로
      const inChapter = res.ranking.find((s) => s.cand.tgtChapter === top.cand.tgtChapter && s.score >= cfg.quoteAuto);
      return verdict("pending", "A6", cands([inChapter?.cand]), { ...ev, reason: "절 없음(장만)" });
    }
    const margin = top.score - (other?.score ?? 0);
    if (top.score >= cfg.quoteAuto && margin >= cfg.quoteMargin) {
      if (m.book.carried === "prev-block") return verdict("pending", "A5", cands(), { ...ev, reason: "책을 블록 밖에서 이음" });
      return verdict("auto", null, cands(), ev);
    }
    if (other && other.score > top.score && other.score >= cfg.quoteWeak) {
      return verdict("pending", "A2", cands([other.cand]), { ...ev, reason: "번호와 글자가 다른 곳" });
    }
    if (top.score >= cfg.quoteAuto) return verdict("pending", "A2", cands([other?.cand]), { ...ev, reason: "같은 글자가 다른 절에도" });
    return verdict("pending", "A1", cands(), { ...ev, reason: "번호 맞음·글자 약함" });
  }

  // 본문 표기(번호만): 핵심어(오너 결정 1)
  if (res.chapterLevel) return verdict("pending", "A6", cands(), { ...ev, reason: "절 없음(장만)" });
  if (res.measure === "none") return verdict("pending", "A8", cands(), { ...ev, reason: "대조할 문장 없음(출처 목록)" });
  const kwOk = top.score >= cfg.kwMin && res.matched.length >= cfg.kwMinMatched && top.score >= (other?.score ?? 0) * (1 + cfg.kwMargin);
  const samePara = m.book.carried === "none" || m.book.carried === "same-para";
  if (kwOk && samePara) return verdict("auto", null, cands(), { ...ev, keywords: res.matched });
  if (!samePara) return verdict("pending", "A5", cands(), { ...ev, keywords: res.matched, reason: "책을 다른 문단에서 이음" });
  const wrong = other && other.score > top.score * (1 + cfg.kwMargin) ? other.cand : undefined;
  return verdict("pending", wrong ? "A2" : "A8", cands([wrong]), { ...ev, keywords: res.matched, reason: wrong ? "핵심어가 다른 절에 더 맞음" : "핵심어 약함" });
}
