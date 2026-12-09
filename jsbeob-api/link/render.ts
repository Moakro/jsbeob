// 자료 연결 엔진(가칭) 연결부 — 화면 감싸기(설계 6.2).
// 엔진 연결(자동·승인)을 인용 상자 출처와 똑같은 <a class="ref-drawer" …> 로 감싼다. 본문은 고치지 않는다.
// 엔진이 실패하면 연결 없이 그린다(지금 화면과 같음).

import { sourceLinks } from "./client";
import { WIKI_RE, stripWiki, verseParts, wikiShown } from "../wiki";

/** 화면에 감쌀 수 있는 연결: 엔진·사람 승인 연결(편집진 연결은 블록이 스스로 그린다), 서랍으로 열 장 글이 있는 것 */
const DRAWABLE_FIELDS = new Set(["text", "list", "note", "source"]);

/** 장소·인물·용어 연결(P6)의 대상 화면 키('place:<id>'·'point:<id>'·'article:<id>' — jsbeob 이 보낸 대상 id) */
const entityPage = (l) => {
  const e = l.target?.entity;
  if (!e || e.tenant === "shared" || typeof e.id !== "string") return null;
  const i = e.id.indexOf(":");
  return i > 0 && ["place", "point", "article"].includes(e.id.slice(0, i)) ? e.id : null;
};

/** 이 연결이 여는 화면의 ctx.refs 키 */
export const refKeyOf = (l) => (l.target?.type === "entity" ? entityPage(l) : `article:${l.target?.chapter}`);

function drawable(l) {
  if (l.target?.type === "entity") {
    // 장소·인물·용어: 엔진·사람 연결(글 문단·절) + 편집진 위키 표시(절) — 화면 있는 jsbeob 대상만
    return l.field === "text" && !!entityPage(l) && (l.origin !== "editor" || l.matcher === "wiki");
  }
  return l.origin !== "editor" && l.matcher === "cite" && !!l.target?.chapter && DRAWABLE_FIELDS.has(l.field);
}

/**
 * 출처 key 의 엔진 연결을 읽어 rctx.links(블록 id → 연결 목록)에 둔다.
 * loadRefs(kind, ids) 는 대상 화면(장 글·소개 글·장소·지도 장소) → ctx.refs 에 제목·주소·공개 여부를 채운다(인용 상자 출처와 같은 값).
 */
export async function attachEngineLinks(env, rctx, key, loadRefs) {
  const links = await sourceLinks(env, key);
  if (!links?.length) return rctx;
  const use = links.filter(drawable);
  if (!use.length) return rctx;
  const need = new Map();
  for (const l of use) {
    const k = refKeyOf(l);
    if (!k || rctx.refs.has(k)) continue;
    const i = k.indexOf(":");
    const kind = k.slice(0, i);
    need.set(kind, [...new Set([...(need.get(kind) ?? []), k.slice(i + 1)])]);
  }
  for (const [kind, ids] of need) await loadRefs(kind, ids);
  const byBlock = new Map();
  for (const l of use) {
    const r = rctx.refs.get(refKeyOf(l));
    if (!r || !r.visible) continue;
    const list = byBlock.get(l.block) ?? [];
    list.push(l);
    byBlock.set(l.block, list);
  }
  rctx.links = byBlock;
  return rctx;
}

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** 인용 상자 출처 링크와 같은 모양(blocks.ts renderBlocks quote 와 같은 속성) + 범위 끝 문장(data-drawer-anchor-end) */
function openTag(l, r) {
  if (l.target?.type === "entity") {
    // 장소·인물·용어(P6): 대상 화면 카드 — 인용 상자 출처·참조 블록과 같은 서랍 링크
    const k = refKeyOf(l);
    const i = k.indexOf(":");
    return `<a class="ref-drawer" href="${esc(r.href)}" data-drawer-kind="${esc(k.slice(0, i))}" data-drawer-id="${esc(k.slice(i + 1))}" data-ref-title="${esc(r.title)}" data-ref-label="${esc(r.kindLabel)}">`;
  }
  const an = l.target.anchor || "";
  const end = l.target.anchor_end && l.target.anchor_end !== an ? l.target.anchor_end : "";
  return `<a class="ref-drawer" href="${esc(r.href)}${an ? `#${esc(encodeURIComponent(an))}` : ""}" data-drawer-kind="article" data-drawer-id="${esc(l.target.chapter)}"${
    an ? ` data-drawer-anchor="${esc(an)}"` : ""
  }${end ? ` data-drawer-anchor-end="${esc(end)}"` : ""} data-ref-title="${esc(r.title)}" data-ref-label="${esc(r.kindLabel)}">`;
}

// 감쌀 자리 표시 — 이스케이프·링크 바꾸기에 건드리지 않는 사용자 영역 글자
const OPEN = "";
const CLOSE = "";
const IDX = 0xe100;

/** text 안에서 surface 의 위치: 엔진이 준 start 가 맞으면 그것, 아니면 occurrence 번째 */
function locate(text, l) {
  if (Number.isInteger(l.start) && text.slice(l.start, l.start + l.surface.length) === l.surface) return l.start;
  let at = -1;
  for (let n = 0; n < Math.max(1, l.occurrence ?? 1); n++) {
    at = text.indexOf(l.surface, at + 1);
    if (at < 0) return -1;
  }
  return at;
}

/**
 * 원문 글자에 감쌀 자리를 표시한다(이스케이프 전). 이미 있는 사이트 링크 `[문구](/경로)`·주석 표시 `[n]` 와 겹치면 감싸지 않는다(편집진 링크가 이긴다, 6.2-2).
 * 돌려준 text 를 평소처럼 그린 뒤 restoreMarks(html, tags) 로 <a> 를 넣는다. 글자를 못 찾은 연결은 그리지 않는다(6.2-3).
 */
export function markLinks(text, links, fields, ctx, blocked = []) {
  if (!text || !links?.length) return { text, tags: [] };
  const spans = [];
  for (const l of links) {
    if (!fields.has(l.field) || !l.surface) continue;
    const s = locate(text, l);
    if (s < 0) continue;
    const e = s + l.surface.length;
    if (blocked.some(([a, b]) => s < b && a < e)) continue;
    if (spans.some((x) => s < x.e && x.s < e)) continue;
    const r = ctx.refs.get(refKeyOf(l));
    if (!r || !r.visible) continue;
    spans.push({ s, e, tag: openTag(l, r) });
  }
  if (!spans.length) return { text, tags: [] };
  spans.sort((a, b) => b.s - a.s);
  let out = text;
  const tags = [];
  for (const x of spans) {
    const i = tags.push(x.tag) - 1;
    out = out.slice(0, x.s) + OPEN + String.fromCharCode(IDX + i) + out.slice(x.s, x.e) + CLOSE + out.slice(x.e);
  }
  return { text: out, tags };
}

/** 사이트 링크·주석 표시 자리(감싸지 않을 곳) */
export function blockedRanges(text, linkRe) {
  const out = [];
  for (const m of text.matchAll(new RegExp(linkRe.source, "g"))) out.push([m.index, m.index + m[0].length]);
  for (const m of text.matchAll(/\[\d{1,3}\]/g)) out.push([m.index, m.index + m[0].length]);
  return out;
}

export function restoreMarks(html, tags) {
  if (!tags.length) return html;
  return html.replace(/([-])/g, (_, c) => tags[c.charCodeAt(0) - IDX] ?? "").replace(//g, "</a>");
}

/** 감쌀 자리 표시를 뺀 글자(문단 모양 판정용) */
export const unmarked = (t) => t.replace(/[-]|/g, "");

// ── 경전 절 블록(P6) ──

/**
 * 절 블록 줄들에 연결 자리를 표시한다(이스케이프 전). 엔진이 받은 글자(fragments.ts sourceFragments: wiki.ts verseParts 순서 —
 * 줄마다 원문(t)·풀이(h) — 로 위키 표시를 걷어 낸 글자를 '\n' 으로 이음)에서 연결 글자를 찾아 줄(원문/풀이)·줄 안 자리로 옮긴다.
 * 위키 표시 자리에 걸린 연결(편집진 위키 연결 등)은 그 표시를 통째로 서랍 링크로 바꾸고
 * (span.wikiref 대신, 설계 3.7), 표시 밖 글자는 그 자리만 감싼다. 위키 표시와 일부만 겹치면 감싸지 않는다.
 * 돌려준 줄마다 t·h 를 평소처럼(wikiText) 그린 뒤 restoreMarks(html, tags)·restoreMarks(html, htags).
 */
export function markVerse(lines, links, ctx) {
  const out = (lines ?? []).map((l) => ({ t: l.t ?? "", tags: [], h: l.h ?? "", htags: [] }));
  if (!links?.length) return out;
  const info = [];
  let joined = "";
  for (const { i, part, raw } of verseParts(lines)) {
    const strip = stripWiki(raw);
    if (joined) joined += "\n";
    const marks = [];
    let s = 0;
    let last = 0;
    for (const m of raw.matchAll(WIKI_RE)) {
      s += m.index - last;
      const shown = wikiShown(m[1]);
      marks.push({ s, e: s + shown.length, rs: m.index, re: m.index + m[0].length, shown });
      s += shown.length;
      last = m.index + m[0].length;
    }
    info.push({ i, part, base: joined.length, len: strip.length, marks, raw });
    joined += strip;
  }
  const edits = new Map();
  for (const l of links) {
    if (l.field !== "text" || !l.surface) continue;
    const r = ctx.refs.get(refKeyOf(l));
    if (!r || !r.visible) continue;
    const at = locate(joined, l);
    if (at < 0) continue;
    const end = at + l.surface.length;
    const li = info.find((x) => at >= x.base && end <= x.base + x.len);
    if (!li) continue;
    const s = at - li.base;
    const e = end - li.base;
    const wm = li.marks.find((m) => s < m.e && m.s < e);
    let rs;
    let re;
    let inner;
    if (wm) {
      if (s < wm.s || e > wm.e) continue;
      rs = wm.rs;
      re = wm.re;
      inner = wm.shown;
    } else {
      const shift = li.marks.filter((m) => m.e <= s).reduce((n, m) => n + (m.re - m.rs) - (m.e - m.s), 0);
      rs = s + shift;
      re = e + shift;
      inner = li.raw.slice(rs, re);
    }
    const ek = `${li.i}:${li.part}`;
    const list = edits.get(ek) ?? [];
    if (list.some((x) => rs < x.re && x.rs < re)) continue;
    list.push({ rs, re, inner, tag: openTag(l, r) });
    edits.set(ek, list);
  }
  for (const [ek, list] of edits) {
    const [i, part] = ek.split(":");
    list.sort((a, b) => b.rs - a.rs);
    let t = out[i][part];
    const tags = [];
    for (const x of list) {
      const k = tags.push(x.tag) - 1;
      t = t.slice(0, x.rs) + OPEN + String.fromCharCode(IDX + k) + x.inner + CLOSE + t.slice(x.re);
    }
    out[i][part] = t;
    out[i][part === "t" ? "tags" : "htags"] = tags;
  }
  return out;
}
