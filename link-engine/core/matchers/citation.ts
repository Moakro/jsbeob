// 찾기 플러그인: 경전 인용(설계 4.1 출처 표기 파싱).
//  - 인용 상자 출처 줄: 『대순전경』 제1장 7절, 정영규, 『천지개벽경』 1장 10절, 『화은당실기』 서문, 『용화전경』 제6장 정씨사모
//  - 글 문단 속 표기: (화은당실기 6장 5~6절), (7장 6절)(앞 문맥 책 잇기), 천지개벽경 7편 3장 10절, 화은당실기(7장 18절)
//  - 범위 5~6절은 언급 하나, 나열 2·5·6절은 번호마다 언급 하나
//  - 주석 문단([n] …) = note, 출처 목록 문단(인용으로 시작하는 문단) = list (오너 결정 2)

import { readNumber } from "../normalize.ts";
import type { BookRef, CarryKind, CiteRef, Fragment, Mention, SrcField } from "../types.ts";
import { splitTarget, type AliasDef, type WorkDict } from "../works.ts";

export const CITATION_MATCHER = { id: "cite", version: "1" } as const;

const N = "(?:\\d+|[一二三四五六七八九十百]+)";
const DASH = "[~～∼\\-–]";
const ITEM = `${N}(?:\\s*${DASH}\\s*${N})?`;
const NLIST = `${ITEM}(?:\\s*[·ㆍ,]\\s*${ITEM})*`;
// 장 뒤에 붙으면 낱말(장군·장사…)이 되는 글자는 빼고
const JANG = "(?:장(?![군사례소면터녀남님인부])|章)";
const JE = "(?:제|第)";
const PYEON = "[편篇]";
const JEOL = "[절節]";
const LOCATOR = new RegExp(
  `(?<![\\d一二三四五六七八九十百])(?:${JE}\\s*)?(${N})\\s*${PYEON}\\s*(?:${JE}\\s*)?(${N})\\s*${JANG}(?:\\s*(?:${JE}\\s*)?(${NLIST})\\s*${JEOL})?` +
    `|(?<![\\d一二三四五六七八九十百])(?:${JE}\\s*)?(${N})\\s*${JANG}(?:\\s*(?:${JE}\\s*)?(${NLIST})\\s*${JEOL})?`,
  "g",
);
const OPEN = "[『「《〈]";
const CLOSE = "[』」》〉]";

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s*");
}

interface BookHit {
  alias: AliasDef | null;
  surface: string;
  start: number;
  end: number;
  qualifier: string | null;
  bracketed: boolean;
  unknownTitle: string | null;
}

interface SeenBook {
  hit: BookHit;
  ref: Omit<BookRef, "carried" | "carriedFrom">;
  block: string;
  para: number;
  pos: number;
}

export class CitationMatcher {
  readonly id = CITATION_MATCHER.id;
  readonly version = CITATION_MATCHER.version;
  private dict: WorkDict;
  private aliases: AliasDef[];
  private attachedRe: RegExp;
  private unknownRe: RegExp;
  private proseRe: RegExp;

  constructor(dict: WorkDict) {
    this.dict = dict;
    this.aliases = [...dict.aliases].sort((a, b) => b.alias.length - a.alias.length);
    const alt = this.aliases.map((a) => escapeRe(a.alias)).join("|");
    // 번호 표기 바로 앞에 붙은 책: [가르는 말, ]『책』 (  /  책 (
    this.attachedRe = new RegExp(`(?:([가-힣]{2,5})\\s*(?:,|의)\\s*)?(${OPEN})?\\s*(${alt})\\s*(${CLOSE})?\\s*[(（]?\\s*$`, "d");
    this.unknownRe = new RegExp(`(?:([가-힣]{2,5})\\s*(?:,|의)\\s*)?(${OPEN})([^』」》〉]{1,30})(${CLOSE})\\s*[(（]?\\s*$`, "d");
    const long = this.aliases.filter((a) => !a.short && a.weight > 0).map((a) => escapeRe(a.alias));
    this.proseRe = new RegExp(`(${long.join("|")})`, "g");
  }

  private aliasOf(surface: string): AliasDef | null {
    const s = surface.replace(/\s+/g, "");
    return this.aliases.find((a) => a.alias.replace(/\s+/g, "") === s) ?? null;
  }

  private bookRef(hit: BookHit, docWorks: Set<string>): Omit<BookRef, "carried" | "carriedFrom"> {
    if (!hit.alias) {
      return { surface: hit.surface, work: null, edition: null, qualifier: hit.qualifier, forbidden: null, unknown: true };
    }
    if (hit.alias.weight < 0 || !hit.alias.target) {
      return { surface: hit.surface, work: null, edition: null, qualifier: hit.qualifier, forbidden: hit.alias.note ?? "금지 별칭", unknown: false };
    }
    if (hit.alias.requiresPrior && !docWorks.has(hit.alias.requiresPrior)) {
      return { surface: hit.surface, work: null, edition: null, qualifier: hit.qualifier, forbidden: null, unknown: true };
    }
    const [work, edition] = splitTarget(hit.alias.target);
    return { surface: hit.surface, work, edition, qualifier: hit.qualifier, forbidden: null, unknown: false };
  }

  /** 번호 표기 앞에 바로 붙은 책 */
  private attachedBook(text: string, locStart: number): BookHit | null {
    const from = Math.max(0, locStart - 48);
    const win = text.slice(from, locStart);
    const m = this.attachedRe.exec(win);
    if (m?.indices) {
      const [as, ae] = m.indices[3]!;
      const open = m.indices[2];
      const close = m.indices[4];
      const before = win[as - 1] ?? "";
      // 앞 글자가 한글이면 다른 낱말의 일부('미륵전경'의 '전경' 등) — 『』 로 묶였으면 책
      if (open || !/[가-힣]/.test(before)) {
        const qualifier = m[1] && open && !this.aliasOf(m[1]) ? m[1] : null;
        return {
          alias: this.aliasOf(m[3]),
          surface: m[3],
          start: from + (open ? open[0] : as),
          end: from + (close ? close[1] : ae),
          qualifier,
          bracketed: !!open,
          unknownTitle: null,
        };
      }
    }
    const u = this.unknownRe.exec(win);
    if (u?.indices) {
      const title = u[3].trim();
      return {
        alias: this.aliasOf(title),
        surface: title,
        start: from + u.indices[2]![0],
        end: from + u.indices[4]![1],
        qualifier: u[1] && !this.aliasOf(u[1]) ? u[1] : null,
        bracketed: true,
        unknownTitle: title,
      };
    }
    return null;
  }

  /** 글 조각들(한 출처 자료, 블록 순서) → 언급 목록 */
  find(fragments: Fragment[]): Mention[] {
    const out: Mention[] = [];
    const docWorks = new Set<string>();
    let section: SeenBook | null = null; // 소제목 아래 앞 블록에서 본 마지막 책
    const quoteOf = new Map<string, string>();
    for (const f of fragments) if (f.field === "quote") quoteOf.set(f.block, f.text);

    for (const f of fragments) {
      if (f.field === "heading" || f.field === "quote") {
        section = null; // 소제목·인용 상자 경계는 넘지 않는다
        continue;
      }
      if (f.field === "source") {
        section = null;
        const ms = this.scanParagraph(f, f.text, 0, 0, "source", docWorks, null, null);
        for (const m of ms) m.quote = quoteOf.get(f.block) ?? null;
        out.push(...ms);
        continue;
      }
      // 글 문단: 빈 줄로 나눈 문단마다
      let blockBook: SeenBook | null = null;
      let offset = 0;
      const paras = f.text.split(/(\n\s*\n)/);
      let pi = 0;
      for (let i = 0; i < paras.length; i += 2) {
        const p = paras[i];
        const field = this.paraField(p);
        const ms = this.scanParagraph(f, p, offset, pi, field, docWorks, blockBook, section);
        out.push(...ms);
        const last = this.lastBookIn(f, p, offset, pi, docWorks, ms);
        if (last) blockBook = last;
        offset += p.length + (paras[i + 1]?.length ?? 0);
        pi++;
      }
      if (blockBook) section = blockBook;
    }
    // 같은 블록 글자 안에서 같은 글자의 몇 번째인지
    const textOf = new Map<string, string>();
    for (const f of fragments) textOf.set(`${f.block}\u0000${f.field}`, f.text);
    for (const m of out) {
      const t = textOf.get(`${m.block}\u0000${m.field === "source" ? "source" : "text"}`) ?? "";
      let n = 0;
      let at = t.indexOf(m.surface);
      while (at >= 0 && at < m.start) {
        n++;
        at = t.indexOf(m.surface, at + 1);
      }
      m.occurrence = n + 1;
    }
    return out;
  }

  private paraField(p: string): SrcField {
    if (/^\s*\[\d{1,3}\]/.test(p)) return "note";
    const head = /^\s*(?:(?:출처|참고|참고\s*문헌|근거)\s*[:：]\s*)?/.exec(p)![0].length;
    const rest = p.slice(head);
    for (const a of this.aliases) {
      if (a.weight <= 0) continue;
      const m = new RegExp(`^${OPEN}?\\s*${escapeRe(a.alias)}\\s*${CLOSE}?\\s*[(（]?\\s*(?:${JE}\\s*)?${N}\\s*(?:${PYEON}|${JANG})`).exec(rest);
      if (m) return "list";
    }
    return "text";
  }

  /** 문단 안 마지막 책(인용 표기의 책 + 글 속 책 이름) */
  private lastBookIn(f: Fragment, p: string, offset: number, pi: number, docWorks: Set<string>, ms: Mention[]): SeenBook | null {
    let best: SeenBook | null = null;
    for (const m of ms) {
      if (m.book.work && (!best || m.start - offset > best.pos)) {
        best = { hit: { alias: null, surface: m.book.surface, start: 0, end: 0, qualifier: m.book.qualifier, bracketed: false, unknownTitle: null }, ref: { ...m.book }, block: f.block, para: pi, pos: m.start - offset };
      }
    }
    for (const hit of this.proseBooks(p)) {
      const ref = this.bookRef(hit, docWorks);
      if (ref.work && (!best || hit.start > best.pos)) best = { hit, ref, block: f.block, para: pi, pos: hit.start };
    }
    return best;
  }

  /** 글 속 책 이름(짧은 별칭 제외) */
  private proseBooks(p: string): BookHit[] {
    const hits: BookHit[] = [];
    for (const m of p.matchAll(this.proseRe)) {
      const before = p[m.index! - 1] ?? "";
      if (/[가-힣]/.test(before)) continue;
      hits.push({ alias: this.aliasOf(m[1]), surface: m[1], start: m.index!, end: m.index! + m[1].length, qualifier: null, bracketed: false, unknownTitle: null });
    }
    return hits;
  }

  private scanParagraph(
    f: Fragment,
    p: string,
    offset: number,
    pi: number,
    field: SrcField,
    docWorks: Set<string>,
    blockBook: SeenBook | null,
    section: SeenBook | null,
  ): Mention[] {
    const out: Mention[] = [];
    const prose = this.proseBooks(p);
    let lastCite: { book: Omit<BookRef, "carried" | "carriedFrom">; end: number } | null = null;
    let prevExprEnd = 0;
    const exprs: { start: number; end: number; locStart: number; m: RegExpExecArray | null; special: string | null; book: BookHit | null }[] = [];

    // 서문·발문(책 바로 뒤)
    for (const a of this.aliases) {
      if (a.weight <= 0) continue;
      const re = new RegExp(`${OPEN}?\\s*${escapeRe(a.alias)}\\s*${CLOSE}?\\s*[(（]?\\s*(서\\s*문|발\\s*문|부\\s*록)`, "g");
      for (const m of p.matchAll(re)) {
        const locStart = m.index! + m[0].length - m[1].length;
        const book = this.attachedBook(p, locStart);
        if (book) exprs.push({ start: book.start, end: m.index! + m[0].length, locStart, m: null, special: m[1].replace(/\s+/g, ""), book });
      }
    }
    for (const m of p.matchAll(LOCATOR)) {
      const book = this.attachedBook(p, m.index!);
      exprs.push({ start: book ? book.start : m.index!, end: m.index! + m[0].length, locStart: m.index!, m, special: null, book });
    }
    // 겹치는 표기는 먼저·길게 잡힌 것 하나만(별칭 '화은당실기'·'실기' 가 같은 '서문'을 두 번 잡는 일 등)
    exprs.sort((a, b) => a.start - b.start || b.end - a.end);
    for (let i = exprs.length - 1; i > 0; i--) {
      const prev = exprs.slice(0, i).find((x) => x.start < exprs[i].end && exprs[i].start < x.end);
      if (prev) exprs.splice(i, 1);
    }

    for (const e of exprs) {
      for (const pb of prose) if (pb.start < e.start) {
        const r = this.bookRef(pb, docWorks);
        if (r.work) docWorks.add(r.work);
      }
      let book: BookRef;
      if (e.book) {
        const r = this.bookRef(e.book, docWorks);
        book = { ...r, carried: "none", carriedFrom: null };
      } else {
        // 앞 문맥 책 잇기(4.1-3): 같은 문단 → 같은 블록 앞 문단 → 같은 소제목 아래 앞 블록
        const inPara = [
          ...(lastCite ? [{ ref: lastCite.book, pos: lastCite.end }] : []),
          ...prose.filter((h) => h.end <= e.start).map((h) => ({ ref: this.bookRef(h, docWorks), pos: h.end })),
        ]
          .filter((x) => x.ref.work)
          .sort((a, b) => b.pos - a.pos);
        // 같은 문단 앞 표기의 책이 그 자체로 다른 문단에서 이어 온 것이면, 이 표기도 그만큼 멀다(오너 결정 1: 책 이름이 그 문단에 있어야)
        const inherited = inPara[0] && "carried" in inPara[0].ref ? (inPara[0].ref as BookRef) : null;
        const far = inherited && (inherited.carried === "same-block" || inherited.carried === "prev-block") ? inherited : null;
        const carried: [CarryKind, SeenBook | { ref: Omit<BookRef, "carried" | "carriedFrom"> } | null] = inPara.length
          ? far
            ? [far.carried, { ref: inPara[0].ref, block: far.carriedFrom ?? f.block } as unknown as SeenBook]
            : ["same-para", inPara[0]]
          : blockBook
            ? ["same-block", blockBook]
            : section
              ? ["prev-block", section]
              : ["none", null];
        if (!carried[1]) {
          book = { surface: "", work: null, edition: null, qualifier: null, forbidden: null, unknown: true, carried: "none", carriedFrom: null };
        } else {
          const from = "block" in carried[1] ? (carried[1] as SeenBook).block : f.block;
          book = { ...carried[1].ref, carried: carried[0], carriedFrom: from };
        }
        // 책을 이어 온 표기는 절 번호가 있어야 인용으로 본다(장만 있는 '3장'은 다른 뜻이 많음)
        if (!e.special && e.m && !(e.m[3] || e.m[5])) continue;
      }
      if (book.work) docWorks.add(book.work);

      // '화은당실기(7장 18절)' 처럼 책 뒤 괄호 안 번호면 닫는 괄호까지 한 덩어리
      if (e.book && /[(（]\s*$/.test(p.slice(e.book.end, e.locStart)) && /^\s*[)）]/.test(p.slice(e.end))) {
        e.end += /^\s*[)）]/.exec(p.slice(e.end))![0].length;
      }
      const units = this.units(p, e);
      const ctx = field === "source" || field === "list" ? null : this.context(p, prevExprEnd, e.start, e.end, field);
      const named = field === "source" ? this.named(p, e.end) : null;
      for (const u of units) {
        out.push({
          matcher: "cite",
          block: f.block,
          field,
          para: pi,
          surface: p.slice(u.start, u.end),
          occurrence: 1,
          start: offset + u.start,
          end: offset + u.end,
          book,
          ref: { ...u.ref, named },
          quote: null,
          context: ctx,
        });
      }
      if (book.work) lastCite = { book, end: e.end };
      prevExprEnd = e.end;
    }
    return out;
  }

  /** 표기 하나 → 언급 단위(범위는 하나, 나열은 번호마다) */
  private units(p: string, e: { start: number; end: number; m: RegExpExecArray | null; special: string | null }): { start: number; end: number; ref: Omit<CiteRef, "named"> }[] {
    const base = { pyeon: null as number | null, jang: null as number | null, special: null as CiteRef["special"], jeol: null as number | null, jeolEnd: null as number | null };
    if (e.special) {
      const sp = e.special.startsWith("서") ? "pre" : e.special.startsWith("발") ? "post" : "app";
      return [{ start: e.start, end: e.end, ref: { ...base, special: sp } }];
    }
    const m = e.m!;
    const pyeon = m[1] ? readNumber(m[1]) : null;
    const jang = readNumber(m[2] ?? m[4]);
    const list = m[3] ?? m[5];
    if (!list) return [{ start: e.start, end: e.end, ref: { ...base, pyeon, jang } }];
    const listAt = m.index! + m[0].lastIndexOf(list);
    const items = [...list.matchAll(new RegExp(`(${N})(?:\\s*${DASH}\\s*(${N}))?`, "g"))];
    if (items.length === 1) {
      const a = readNumber(items[0][1]);
      const b = items[0][2] ? readNumber(items[0][2]) : null;
      return [{ start: e.start, end: e.end, ref: { ...base, pyeon, jang, jeol: a, jeolEnd: b && a != null && b > a ? b : null } }];
    }
    return items.map((it, i) => {
      const a = readNumber(it[1]);
      const b = it[2] ? readNumber(it[2]) : null;
      const s = i === 0 ? e.start : listAt + it.index!;
      const en = i === items.length - 1 ? e.end : listAt + it.index! + it[0].length;
      return { start: s, end: en, ref: { ...base, pyeon, jang, jeol: a, jeolEnd: b && a != null && b > a ? b : null } };
    });
  }

  /** 본문 표기가 붙은 문장(앞 문장 1개 포함, 앞 인용 표기를 넘지 않음). 주석은 뒤 문장까지 */
  private context(p: string, prevEnd: number, start: number, end: number, field: SrcField): string {
    let before = p.slice(prevEnd, start).replace(/[(（]\s*$/, "");
    before = before.replace(/^[\s)）.,·]+/, "");
    const sents = before.split(/(?<=[.!?。])\s+|\n/).filter((s) => s.trim());
    let ctx = sents.slice(-2).join(" ");
    const hangul = (ctx.match(/[가-힣]/g) ?? []).length;
    if (field === "note" || hangul < 8) {
      const after = p.slice(end).replace(/^[\s)）]+/, "");
      const m = /^[^.!?。\n]*[.!?。]?/.exec(after);
      ctx = `${ctx} ${m ? m[0] : ""}`;
    }
    return ctx.replace(/^\s*\[\d{1,3}\]\s*/, "").trim();
  }

  /** 출처 줄에서 번호 뒤 이름: '제6장 정씨사모', '— 선사님 마지막 말씀' */
  private named(p: string, end: number): string | null {
    const rest = p.slice(end).replace(/^[\s—–\-:：,]+/, "").trim();
    return rest ? rest.slice(0, 60) : null;
  }
}
