// 위치 색인(설계 2.3 '위치 색인 link_loci', 3.3). 서재 장 글 → locus 목록.
// 책마다 다른 위치 표시 규칙(라벨 'N절' / 문장 위치 '편-장-절' / 장 단위)을 여기서 한 번 풀어,
// 맞추기(resolver)는 locus 만 본다.

import { normalize } from "./normalize.ts";
import { grams, KeywordScorer } from "./similarity.ts";
import type { Locus } from "./types.ts";
import type { EditionDef, WorkDef } from "./works.ts";

/** 사용처가 보내는 서재 장 하나(2.7 `PUT /v1/works/…/chapters/{ref}` 의 본문) */
export interface ChapterInput {
  ref: string;
  title: string;
  url?: string | null;
  blocks: { id: string; kind: "verse" | "text"; label: string; sents: [string, string][] }[];
}

export type ChapterNo = { n: number } | { special: "pre" | "post" | "app" } | null;

/** 장 제목에서 장 번호: '제 1 장 …', '제7장 …', '3장', '서문', '서(序)', '부록' */
export function chapterNumber(title: string): ChapterNo {
  const t = title.trim();
  const m = /^제?\s*(\d+)\s*장/.exec(t);
  if (m) return { n: parseInt(m[1], 10) };
  if (/^(서\s*문|서\s*\(|序)/.test(t)) return { special: "pre" };
  if (/^(발\s*문|跋)/.test(t)) return { special: "post" };
  if (/^부\s*록/.test(t)) return { special: "app" };
  return null;
}

/** 절 블록 라벨에서 절 번호: '7절', '제7절', '7.' */
export function verseNumber(label: string): number | null {
  const m = /^(?:제\s*)?(\d+)\s*(?:절|\.)\s*$/.exec(label.trim());
  return m ? parseInt(m[1], 10) : null;
}

export function locusId(work: string, edition: string, loc: string): string {
  return `${work}@${edition}:${loc}`;
}

export function indexChapter(work: WorkDef, ed: EditionDef, ch: ChapterInput, orderBase = 0): Locus[] {
  const out: Locus[] = [];
  const base = {
    work: work.work,
    edition: ed.edition,
    chapterRef: ch.ref,
    chapterUrl: ch.url ?? null,
    chapterTitle: ch.title,
  };
  const all = ch.blocks.flatMap((b) => b.sents.map(([anchor, text]) => ({ anchor, text })));
  const no = chapterNumber(ch.title);
  let order = orderBase;
  const push = (loc: string, level: Locus["level"], blockId: string | null, sentences: Locus["sentences"]) =>
    out.push({ ...base, id: locusId(work.work, ed.edition, loc), loc, level, blockId, sentences, order: order++ });

  if (ed.numberingSource === "anchor") {
    // 문장 위치가 곧 편-장-절(천지개벽경 '7-3-10')
    const chapterLocs = new Set<string>();
    let pre: Locus["sentences"] = [];
    for (const b of ch.blocks)
      for (const [anchor, text] of b.sents) {
        const m = /^(\d+)-(\d+)-(\d+)$/.exec(anchor);
        if (m) {
          chapterLocs.add(`${+m[1]}.${+m[2]}`);
          push(`${+m[1]}.${+m[2]}.${+m[3]}`, "verse", b.id, [{ anchor, text }]);
        } else if (/^preface-/.test(anchor)) pre.push({ anchor, text });
      }
    if (pre.length) push("pre", "verse", ch.blocks[0]?.id ?? null, pre);
    for (const loc of chapterLocs) push(loc, "chapter", null, all);
    return out;
  }

  if (!no) return out; // 장 번호 없는 글(간행사, 안내 등)은 색인하지 않는다
  if ("special" in no) {
    push(no.special, "verse", ch.blocks[0]?.id ?? null, all);
    return out;
  }
  if (ed.numberingSource === "label") {
    for (const b of ch.blocks) {
      const v = verseNumber(b.label);
      if (v == null || b.kind !== "verse") continue;
      push(`${no.n}.${v}`, "verse", b.id, b.sents.map(([anchor, text]) => ({ anchor, text })));
    }
  }
  // 장 단위(절 없는 인용, 절 없는 책). 한 장이 여러 글로 나뉜 책(60년사)은 같은 loc 에 글이 여럿
  push(String(no.n), "chapter", null, all);
  return out;
}

/** 한 판본의 색인 + 대조용 정규화 글자(한 번 깨어날 때 책마다 한 번 만들어 메모리에 둔다, 5.4-4) */
export class EditionIndex {
  readonly work: WorkDef;
  readonly edition: EditionDef;
  readonly verses: Locus[];
  readonly chapters: Locus[];
  private byLoc = new Map<string, Locus>();
  private chapterByLoc = new Map<string, Locus[]>();
  private normCache = new Map<Locus, string>();
  private hanjaCache = new Map<Locus, string>();
  private sentCache = new Map<Locus, string[]>();
  private gramCache = new Map<Locus, Set<string>>();
  private hanjaGramCache = new Map<Locus, Set<string>>();
  private sentGramCache = new Map<Locus, Set<string>[]>();
  private scorer: KeywordScorer | null = null;

  constructor(work: WorkDef, edition: EditionDef, loci: Locus[]) {
    this.work = work;
    this.edition = edition;
    this.verses = loci.filter((l) => l.level === "verse").sort((a, b) => a.order - b.order);
    this.chapters = loci.filter((l) => l.level === "chapter").sort((a, b) => a.order - b.order);
    for (const l of this.verses) if (!this.byLoc.has(l.loc)) this.byLoc.set(l.loc, l);
    for (const l of this.chapters) {
      const a = this.chapterByLoc.get(l.loc) ?? [];
      a.push(l);
      this.chapterByLoc.set(l.loc, a);
    }
  }

  static fromChapters(work: WorkDef, edition: EditionDef, chapters: ChapterInput[]): EditionIndex {
    const loci: Locus[] = [];
    for (const ch of chapters) loci.push(...indexChapter(work, edition, ch, loci.length));
    return new EditionIndex(work, edition, loci);
  }

  verse(loc: string): Locus | undefined {
    return this.byLoc.get(loc);
  }

  chapter(loc: string): Locus[] {
    return this.chapterByLoc.get(loc) ?? [];
  }

  text(l: Locus): string {
    let v = this.normCache.get(l);
    if (v === undefined) {
      v = normalize(l.sentences.map((s) => s.text).join(" "), "hangul");
      this.normCache.set(l, v);
    }
    return v;
  }

  hanja(l: Locus): string {
    let v = this.hanjaCache.get(l);
    if (v === undefined) {
      v = normalize(l.sentences.map((s) => s.text).join(" "), "hanja");
      this.hanjaCache.set(l, v);
    }
    return v;
  }

  sentenceTexts(l: Locus): string[] {
    let v = this.sentCache.get(l);
    if (v === undefined) {
      v = l.sentences.map((s) => normalize(s.text, "hangul"));
      this.sentCache.set(l, v);
    }
    return v;
  }

  /** 절 글자의 3글자 조각 집합 — 덮음 비율을 잴 때마다 만들지 않게(같은 책을 인용한 출처가 많아도 한 번, P6 성능) */
  grams(l: Locus): Set<string> {
    let v = this.gramCache.get(l);
    if (v === undefined) {
      v = grams(this.text(l));
      this.gramCache.set(l, v);
    }
    return v;
  }

  hanjaGrams(l: Locus): Set<string> {
    let v = this.hanjaGramCache.get(l);
    if (v === undefined) {
      v = grams(this.hanja(l));
      this.hanjaGramCache.set(l, v);
    }
    return v;
  }

  sentenceGrams(l: Locus): Set<string>[] {
    let v = this.sentGramCache.get(l);
    if (v === undefined) {
      v = this.sentenceTexts(l).map((t) => grams(t));
      this.sentGramCache.set(l, v);
    }
    return v;
  }

  keywordScorer(): KeywordScorer {
    if (!this.scorer) this.scorer = new KeywordScorer(this.verses.map((l) => this.text(l)));
    return this.scorer;
  }
}
