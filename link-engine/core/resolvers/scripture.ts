// 맞추기: 경전 인용 언급 → 위치 후보와 점수(설계 4.1~4.3).
// 번호로 찾은 위치(numbered)와 같은 책 전체 최근접(nearest·second)을 함께 잰다. 판정은 judge.ts.

import type { EditionIndex } from "../loci.ts";
import { hanjaRatio, normalize } from "../normalize.ts";
import { coverage, keywords, pickSentences } from "../similarity.ts";
import type { Candidate, Locus, Mention } from "../types.ts";
import { findWork, type WorkDict } from "../works.ts";

export type ResolveKind =
  | "ok"
  | "no-book" // 책을 못 정함(이을 책 없음)
  | "forbidden" // 금지 별칭
  | "unknown-book" // 사전에 없는 책
  | "other-work" // 가르는 말로 서재 밖 다른 책
  | "qualifier-mismatch" // 가르는 말이 서재 판본과 다름(모름)
  | "not-in-library"; // 작품은 알지만 서재 색인이 없음

export interface Scored {
  cand: Candidate;
  score: number;
}

export interface Resolution {
  kind: ResolveKind;
  work: string | null;
  edition: string | null;
  measure: "coverage" | "keywords" | "none";
  /** 번호 위치(범위면 범위 전체). 장 단위 인용이면 장 후보들 */
  numbered: Scored[];
  /** 번호에 편이 빠져 후보가 여럿(천지개벽경 '5장 42절') */
  pyeonMissing: boolean;
  /** 범위가 책 밖 등으로 번호 일부만 찾음 */
  partial: boolean;
  /** 같은 책 전체에서 점수 1·2위(번호 위치 포함) */
  ranking: Scored[];
  keywords: string[];
  matched: string[];
  /** 장 단위 인용인가 */
  chapterLevel: boolean;
  /** 작품 번호 체계('장' = 절 없는 책) */
  numbering: string | null;
}

function verseCandidate(loci: Locus[], anchor: string, anchorEnd: string, score: number, via: Candidate["via"]): Candidate {
  const first = loci[0];
  const last = loci[loci.length - 1];
  // 범위는 첫 절 id 에 끝 절 번호를 붙인다: 'hwaeundang@-:7.22-26'
  const tgtId = loci.length > 1 ? `${first.id}-${last.loc.split(".").pop()}` : first.id;
  return {
    tgtType: "locus",
    tgtId,
    tgtChapter: first.chapterRef,
    tgtUrl: first.chapterUrl,
    tgtAnchor: anchor,
    tgtAnchorEnd: anchorEnd === anchor ? "" : anchorEnd,
    loci: loci.map((l) => l.id),
    span: loci.flatMap((l) => l.sentences.map((x) => x.anchor).filter(Boolean)),
    score,
    via,
  };
}

function chapterCandidate(l: Locus, score: number, via: Candidate["via"]): Candidate {
  return { tgtType: "chapter", tgtId: l.chapterRef, tgtChapter: l.chapterRef, tgtUrl: l.chapterUrl, tgtAnchor: "", tgtAnchorEnd: "", loci: [l.id], span: [], score, via };
}

/** 문장 위치: 인용 상자는 인용문이 걸친 문장, 본문 표기는 절의 첫 문장(범위면 끝 절의 끝 문장까지) */
function anchors(idx: EditionIndex, loci: Locus[], qNorm: string | null): [string, string] {
  const sents = loci.flatMap((l) => l.sentences.map((s, i) => ({ anchor: s.anchor, norm: idx.sentenceTexts(l)[i] })));
  const withAnchor = sents.filter((s) => s.anchor);
  if (!withAnchor.length) return ["", ""];
  if (qNorm) {
    const { first, last } = pickSentences(qNorm, withAnchor.map((s) => s.norm));
    return [withAnchor[first].anchor, withAnchor[last].anchor];
  }
  return [withAnchor[0].anchor, loci.length > 1 ? withAnchor[withAnchor.length - 1].anchor : ""];
}

export function resolveCitation(m: Mention, dict: WorkDict, idx: EditionIndex | null): Resolution {
  const res: Resolution = {
    kind: "ok",
    work: m.book.work,
    edition: m.book.edition,
    measure: m.quote ? "coverage" : m.context ? "keywords" : "none",
    numbered: [],
    pyeonMissing: false,
    partial: false,
    ranking: [],
    keywords: [],
    matched: [],
    chapterLevel: m.ref.jeol == null && m.ref.special == null,
    numbering: null,
  };
  if (m.book.forbidden) return { ...res, kind: "forbidden" };
  if (m.book.unknown) return { ...res, kind: "unknown-book" };
  if (!m.book.work) return { ...res, kind: "no-book" };
  const work = findWork(dict, m.book.work);
  if (!work) return { ...res, kind: "unknown-book" };
  res.edition = m.book.edition ?? work.defaultEdition;
  res.numbering = work.numbering;
  if (m.book.qualifier) {
    const q = dict.qualifiers.find((x) => x.work === work.work && x.qualifier === m.book.qualifier);
    if (q && !q.target) return { ...res, kind: "other-work" };
    if (!q && !(work.authors ?? []).includes(m.book.qualifier)) res.kind = "qualifier-mismatch";
  }
  if (!idx) return { ...res, kind: res.kind === "ok" ? "not-in-library" : res.kind };

  // 1) 번호로 위치 찾기
  const r = m.ref;
  const prefixes: string[] = [];
  if (work.numbering === "편.장.절") {
    if (r.pyeon != null) prefixes.push(`${r.pyeon}.`);
    else {
      res.pyeonMissing = true;
      for (let p = 1; p <= 20; p++) prefixes.push(`${p}.`);
    }
  } else prefixes.push("");

  const qNorm = m.quote ? normalize(m.quote, "hangul") : null;
  const qHanja = m.quote && hanjaRatio(m.quote) > 0.3 ? normalize(m.quote, "hanja") : null;
  const kws = !m.quote && m.context ? keywords(m.context) : [];
  res.keywords = kws;
  const scorer = kws.length ? idx.keywordScorer() : null;
  const score = (loci: Locus[]): { s: number; matched: string[] } => {
    if (qNorm != null) {
      const t = loci.map((l) => idx.text(l)).join("");
      let s = coverage(qNorm, t);
      if (qHanja) s = Math.max(s, coverage(qHanja, loci.map((l) => idx.hanja(l)).join("")));
      return { s, matched: [] };
    }
    if (scorer) {
      const k = scorer.score(kws, loci.map((l) => idx.text(l)).join(""));
      return { s: k.score, matched: k.matched };
    }
    return { s: 0, matched: [] };
  };

  if (r.special) {
    const l = idx.verse(r.special);
    if (l) {
      const sc = score([l]);
      const [a, e] = anchors(idx, [l], qNorm);
      res.numbered.push({ cand: verseCandidate([l], a, e, sc.s, "number"), score: sc.s });
      res.matched = sc.matched;
    }
  } else if (r.jeol == null) {
    // 장 단위
    for (const pre of prefixes) {
      for (const l of idx.chapter(`${pre}${r.jang}`)) {
        const sc = score([l]);
        res.numbered.push({ cand: chapterCandidate(l, sc.s, "number"), score: sc.s });
      }
    }
    res.numbered.sort((a, b) => b.score - a.score);
  } else {
    for (const pre of prefixes) {
      const end = r.jeolEnd ?? r.jeol;
      const loci: Locus[] = [];
      for (let v = r.jeol; v <= end; v++) {
        const l = idx.verse(`${pre}${r.jang}.${v}`);
        if (l) loci.push(l);
      }
      if (!loci.length) continue;
      if (loci.length < end - r.jeol + 1) res.partial = true;
      const sc = score(loci);
      const [a, e] = anchors(idx, loci, qNorm);
      res.numbered.push({ cand: verseCandidate(loci, a, e, sc.s, "number"), score: sc.s });
      if (prefixes.length === 1) res.matched = sc.matched;
    }
  }

  // 2) 같은 책 전체 최근접(4.3). 장 단위 책(절 없음)은 장끼리
  if (res.measure !== "none") {
    const pool = res.chapterLevel && work.numbering === "장" ? idx.chapters : idx.verses;
    const scored: Scored[] = [];
    for (const l of pool) {
      const sc = score([l]);
      if (sc.s <= 0) continue;
      const cand =
        l.level === "chapter" ? chapterCandidate(l, sc.s, "nearest") : verseCandidate([l], ...anchors(idx, [l], qNorm), sc.s, "nearest");
      scored.push({ cand, score: sc.s });
    }
    scored.sort((a, b) => b.score - a.score);
    res.ranking = scored.slice(0, 5);
  }
  return res;
}

/** 번호 위치 후보가 덮는 locus 인가 */
export function sameTarget(a: Candidate, b: Candidate): boolean {
  if (a.tgtType === "chapter" || b.tgtType === "chapter") return a.tgtChapter === b.tgtChapter && a.tgtType === b.tgtType;
  return a.loci.length === b.loci.length && a.loci.every((x, i) => x === b.loci[i]);
}

/** 번호 위치를 뺀 같은 책 최고점(범위면 범위 안 절도 뺀다) */
export function bestOther(res: Resolution, numbered: Candidate): Scored | null {
  for (const s of res.ranking) {
    if (s.cand.tgtType === "chapter" && numbered.tgtType === "chapter" && s.cand.tgtChapter === numbered.tgtChapter) continue;
    if (s.cand.tgtType === "locus" && s.cand.loci.every((x) => numbered.loci.includes(x))) continue;
    return s;
  }
  return null;
}
