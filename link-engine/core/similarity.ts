// 유사도(설계 4.3): 덮음 비율(인용 상자)과 핵심어 겹침(본문 표기).
// 입력은 normalize() 를 거친 글자다.

import { normalize, stripMarkup, toHalfWidth } from "./normalize.ts";

export function grams(t: string, k = 3): Set<string> {
  const s = new Set<string>();
  for (let i = 0; i + k <= t.length; i++) s.add(t.slice(i, i + k));
  return s;
}

/** 인용문 q 의 글자 중 대상 t 와 k글자 이상 연속으로 겹치는 글자 자리(불리언 배열) */
export function coveredMask(q: string, t: string | Set<string>, k = 3): boolean[] {
  const mask = new Array<boolean>(q.length).fill(false);
  if (q.length < k) {
    if (typeof t === "string" && q && t.includes(q)) mask.fill(true);
    return mask;
  }
  const g = typeof t === "string" ? grams(t, k) : t;
  for (let i = 0; i + k <= q.length; i++) {
    if (g.has(q.slice(i, i + k))) for (let j = i; j < i + k; j++) mask[j] = true;
  }
  return mask;
}

/** 덮음 비율(coverage) = 인용문 글자 중 대상과 k(기본 3)글자 이상 연속으로 겹치는 글자의 비율. t 에 미리 만든 n-gram 집합을 줄 수 있다 */
export function coverage(q: string, t: string | Set<string>, k = 3): number {
  if (!q) return 0;
  const m = coveredMask(q, t, k);
  let n = 0;
  for (const b of m) if (b) n++;
  return n / q.length;
}

/**
 * 인용문이 걸친 문장 고르기(4.3 '절 안 문장 고르기'): 가장 많이 겹치는 문장 = 시작,
 * 인용문의 의미 있는 몫(25%, 6~15글자)을 덮는 이웃 문장이 이어지면 끝 문장까지.
 */
export function pickSentences(qNorm: string, sentences: (string | Set<string>)[], k = 3): { first: number; last: number } {
  if (!sentences.length) return { first: -1, last: -1 };
  const shares = sentences.map((s) => {
    const m = coveredMask(qNorm, s, k);
    let n = 0;
    for (const b of m) if (b) n++;
    return n;
  });
  let best = 0;
  for (let i = 1; i < shares.length; i++) if (shares[i] > shares[best]) best = i;
  const sig = (i: number) => shares[i] >= Math.min(15, Math.max(6, qNorm.length * 0.25));
  let first = best;
  let last = best;
  while (first > 0 && sig(first - 1)) first--;
  while (last < shares.length - 1 && sig(last + 1)) last++;
  return { first, last };
}

// ---- 본문 표기: 핵심어 겹침(kw_overlap) ----

const SUFFIXES = [
  "이었다고", "였다고", "하셨다", "하였다", "했다고", "이라고", "에서는", "으로는", "이었다", "에게서", "께서는", "께서",
  "에서", "에게", "으로", "까지", "부터", "처럼", "보다", "라고", "이라", "에는", "로는", "하고", "하는", "하던", "했다",
  "했고", "하여", "해서", "하며", "한다", "된다", "됐다", "였다", "이다", "에도", "과도", "와도",
  "은", "는", "이", "가", "을", "를", "의", "에", "와", "과", "도", "만", "로", "고", "다", "며", "서", "께",
];
const STOP = new Set([
  "하셨다", "말씀", "말씀하셨다", "있다", "없다", "이다", "그것", "이것", "당신", "동안", "때에", "때에는", "그해", "이후",
  "다시", "모두", "함께", "같은", "무렵", "그날", "이날", "적고", "적는다", "전한다", "한다고", "했다고", "있었다", "되었다",
  "가운데", "차례로", "위한", "위해", "것이었다고", "것이", "것을", "들어", "보면", "앞으로", "그러나", "그리고",
]);

function stem(w: string): string {
  for (const s of SUFFIXES) if (w.length - s.length >= 2 && w.endsWith(s)) return w.slice(0, -s.length);
  return w;
}

/** 본문 표기 앞 문맥에서 핵심어 뽑기(2글자 이상, 조사·어미 떼기, 수는 한글 독음으로) */
export function keywords(context: string): string[] {
  const raw = toHalfWidth(stripMarkup(context))
    .replace(/(\d+)\s*~\s*\d+/g, "$1")
    .split(/[\s·,.!?;:'"“”‘’「」『』《》〈〉()\[\]—–\-~…/]+/);
  const out: string[] = [];
  for (const tok of raw) {
    if (!tok) continue;
    if (/^\d{4}년?$/.test(tok)) continue; // 서기 연도는 원문(간지)과 안 맞는다
    const n = normalize(tok, "hangul");
    if (n.length < 2 || STOP.has(n)) continue;
    const s = stem(n);
    if (s.length < 2 || STOP.has(s)) continue;
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

export interface KwScore {
  score: number;
  matched: string[];
}

/**
 * 핵심어마다 대상 글자에 들어 있는 가장 긴 앞부분(최소 2글자, 원래 길이-2 이상)을 찾고
 * 그 글자의 희소도(idf, 같은 책 안 절들 기준)×길이를 더한다.
 * texts: 같은 책(판본)의 절 글자들(정규화) — idf 계산용. targets: 점수를 잴 대상 번호들.
 */
export class KeywordScorer {
  private df = new Map<string, number>();
  private texts: string[];
  constructor(texts: string[]) {
    this.texts = texts;
  }

  private docFreq(p: string): number {
    let v = this.df.get(p);
    if (v === undefined) {
      v = 0;
      for (const t of this.texts) if (t.includes(p)) v++;
      this.df.set(p, v);
    }
    return v;
  }

  idf(p: string): number {
    const n = this.texts.length;
    return Math.log((n + 1) / (this.docFreq(p) + 1));
  }

  score(kws: string[], text: string): KwScore {
    let score = 0;
    const matched: string[] = [];
    for (const k of kws) {
      const min = Math.max(2, k.length - 2);
      for (let L = k.length; L >= min; L--) {
        const p = k.slice(0, L);
        if (text.includes(p)) {
          const w = L * this.idf(p);
          if (w > 0) {
            score += w;
            matched.push(p);
          }
          break;
        }
      }
    }
    return { score, matched };
  }
}
