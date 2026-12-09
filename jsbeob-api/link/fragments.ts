// 자료 연결 엔진(가칭) 연결부 — jsbeob 글 블록 → 엔진에 보낼 모양(설계 2.7, 3.7).
// 엔진은 jsbeob DB 를 읽지 않으므로(2.4) 글자 조각·서재 장 본문·편집진 연결을 이 모양으로 만들어 보낸다.

import { refsOf } from "../blocks";
import { WIKI_RE, stripWiki, verseParts, wikiShown, wikiTarget } from "../wiki";

/** 서재 책(도서 글 제목) → 엔진 작품·판본(설계 2.3). 여기 없는 책은 엔진에 보내지 않는다.
 *  공용 작품은 엔진 키에 shared 권한이 있어야 들어간다(2.6). 증산법종교 60년사는 jsbeob 전용 작품(열린 질문 O6) */
export const LIBRARY_WORKS = {
  "대순전경": ["daesoon", "6"],
  "대순전경 초판": ["daesoon", "1"],
  "화은당실기": ["hwaeundang", "-"],
  "천지개벽경": ["cheonji", "-"],
  "동곡비서": ["donggok", "-"],
  "용화전경": ["yonghwa", "-"],
  "고부인 신정기": ["gobuin", "-"],
  "증산천사공사기": ["gongsagi", "-"],
  "상제님 유서": ["yuseo", "-"],
  "증산법종교 60년사": ["bjg60", "-"]
};

const INLINE_LINK_RE = /\[([^\[\]\n]+)\]\((\/(?!\/)[^\s()<>"]*)\)/g;
const splitParas = (t) => t.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((p) => p.replace(/^\n+|\n+$/g, "")).filter((p) => p.trim());

/** 출처 자료 글 조각(`PUT /v1/sources/{key}` 의 fragments) — 블록 순서대로 heading / text / quote+source.
 *  글 문단은 저장된 글자 그대로(사이트 링크 `[문구](/경로)`·주석 `[n]` 포함) — 엔진이 준 글자 위치가 화면 그릴 때의 글자와 같게 */
export function sourceFragments(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.type === "heading" && b.text?.trim()) out.push({ block: b.id, field: "heading", text: b.text });
    else if (b.type === "text" && b.text?.trim()) out.push({ block: b.id, field: "text", text: b.text });
    else if (b.type === "quote") {
      if (b.text?.trim()) out.push({ block: b.id, field: "quote", text: b.text });
      if (b.source?.trim()) {
        const f: any = { block: b.id, field: "source", text: b.source };
        // 편집진이 건 인용 상자 출처(source_ref) — 엔진은 새로 잇지 않고 검증만 한다(3.7)
        if (b.source_ref) f.editor = { kind: b.source_ref.kind, id: b.source_ref.id, anchor: b.source_ref.anchor ?? null };
        out.push(f);
      }
    } else if (b.type === "verse") {
      // 원문 줄과 풀이(h) 줄을 화면 순서대로(줄마다 원문 → 풀이). 풀이 줄은 위키 표시만 쓴다(wikiEditorLinks) —
      // 표시 없는 이름의 자동 찾기(자동·연결 대기)에서는 빼도록 그 자리를 skip 으로 보낸다(오너 결정 2026-12-09)
      let t = "";
      const skip: [number, number][] = [];
      for (const p of verseParts(b.lines)) {
        if (t) t += "\n";
        const s = stripWiki(p.raw);
        if (p.part === "h") skip.push([t.length, t.length + s.length]);
        t += s;
      }
      if (t) out.push({ block: b.id, field: "text", text: t, ...(skip.length ? { skip } : {}) });
    }
  }
  return out;
}

/** 서재 장 본문(`PUT /v1/works/…/chapters/{ref}` 의 blocks) — 절 블록은 라벨·문장 위치·글자(위키 표시는 별칭 글자로) */
export function chapterBlocks(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.type === "verse") {
      out.push({ id: b.id, kind: "verse", label: b.label ?? "", sents: (b.lines ?? []).map((l) => [l.a ?? "", stripWiki(l.t ?? "").trim()]) });
    } else if (b.type === "text" && b.text?.trim()) {
      out.push({ id: b.id, kind: "text", label: "", sents: splitParas(b.text).map((p) => ["", p.replace(INLINE_LINK_RE, "$1").trim()]) });
    }
  }
  return out;
}

/** 블록 하나에서 화면에 보이는 그 블록의 글자(편집진 연결의 surface) */
function blockSurface(b, kind) {
  if (b.type === "quote") return (b.source ?? "").trim() || "인용";
  if (b.type === "link") return (b.label ?? "").trim() || "링크";
  if (b.type === "imageref") return (b.caption ?? "").trim() || "사진";
  if (b.type === "map") return (b.caption ?? "").trim() || "지도";
  return kind;
}

/** 편집진 연결 대상(3.7): content_refs 와 같은 (종류, id) — 글(article)은 서랍 카드로 열 수 있게 tgt_chapter 에 그 글 id */
export function editorTarget(kind, id, anchor) {
  return {
    tgt_type: "page",
    tgt_id: `${kind}:${id}`,
    tgt_chapter: kind === "article" ? id : null,
    ...(anchor ? { tgt_anchor: anchor } : {})
  };
}

/** 블록 표시(인용 상자 source_ref·참조 블록·지도 장소) → 편집진 연결. content_refs(refIndexStmts)와 같은 목록에서 만든다 */
export function blockEditorLinks(blocks) {
  const byId = new Map<string, any>(blocks.map((b) => [b.id, b]));
  return refsOf(blocks).map((r) => {
    const b = byId.get(r.block_id);
    const anchor = b?.type === "quote" ? b.source_ref?.anchor : void 0;
    return {
      matcher: "cite",
      block: r.block_id,
      field: b?.type === "quote" ? "source" : "text",
      surface: b ? blockSurface(b, r.kind) : r.kind,
      occurrence: 1,
      ...editorTarget(r.kind, r.id, anchor)
    };
  });
}

/**
 * 경전 본문 위키 표시 `[[대상]]`·`[[대상|화면 이름]]` → 편집진 연결(matcher 'wiki', 설계 3.7, P6).
 * 표시마다 하나씩, 대상은 이름 그대로('wiki:<대상>') 보내고 엔진이 사전으로 푼다 — 화면 있는 대상(장소·인물 소개 글)이면 approved,
 * 없으면 unresolved(화면에 안 나옴). 위키 대상 이름은 공용 분류(220종)의 이름이라 엔진이 같은 종류 대상으로만 잇는다(인물 화은당 ≠ 건물 화은당).
 * 원문 줄과 풀이(h) 줄의 표시를 모두 읽는다(편집진 위키 표시는 첫 언급만이 아니라 모두 잇는다 — 설계 4.7).
 * surface = 화면 글자, start·end·occurrence = 그 절 블록 글자(sourceFragments 와 같은 글자 — verseParts 순서로 표시를 걷어 낸 줄을 '\n' 으로 이음)에서의 자리.
 * `[[[시천주]]]` 는 원문 대괄호 안의 표시 `[[시천주]]` 로 읽는다(wiki.ts).
 */
export function wikiEditorLinks(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.type !== "verse") continue;
    let joined = "";
    const marks = [];
    for (const { raw } of verseParts(b.lines)) {
      if (joined) joined += "\n";
      let last = 0;
      for (const m of raw.matchAll(WIKI_RE)) {
        joined += raw.slice(last, m.index);
        const surface = wikiShown(m[1]);
        const target = wikiTarget(m[1]);
        if (surface && target) marks.push({ surface, target, start: joined.length });
        joined += surface;
        last = m.index + m[0].length;
      }
      joined += raw.slice(last);
    }
    for (const mk of marks) {
      let n = 0;
      for (let at = joined.indexOf(mk.surface); at >= 0 && at <= mk.start; at = joined.indexOf(mk.surface, at + 1)) n++;
      out.push({
        matcher: "wiki",
        block: b.id,
        field: "text",
        surface: mk.surface,
        occurrence: Math.max(1, n),
        start: mk.start,
        end: mk.start + mk.surface.length,
        tgt_type: "entity",
        tgt_id: `wiki:${mk.target}`
      });
    }
  }
  return out;
}

/** 블록 글자에 위키 표시가 있나(이름 표를 읽을지 정할 때) */
export const hasWiki = (blocks) => blocks.some((b) => b.type === "verse" && (b.lines ?? []).some((l) => (l.t ?? "").includes("[[") || (l.h ?? "").includes("[[")));
