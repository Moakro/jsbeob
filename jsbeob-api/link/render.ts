// 자료 연결 엔진(가칭) 연결부 — 화면 감싸기(설계 6.2).
// 엔진 연결(자동·승인)을 인용 상자 출처와 똑같은 <a class="ref-drawer" …> 로 감싼다. 본문은 고치지 않는다.
// 엔진이 실패하면 연결 없이 그린다(지금 화면과 같음).

import { sourceLinks } from "./client";

/** 화면에 감쌀 수 있는 연결: 엔진·사람 승인 연결(편집진 연결은 블록이 스스로 그린다), 서랍으로 열 장 글이 있는 것 */
const DRAWABLE_FIELDS = new Set(["text", "list", "note", "source"]);

/**
 * 출처 key 의 엔진 연결을 읽어 rctx.links(블록 id → 연결 목록)에 둔다.
 * loadRefs(ids) 는 장 글 id → ctx.refs 에 제목·주소·공개 여부를 채운다(인용 상자 출처와 같은 값).
 */
export async function attachEngineLinks(env, rctx, key, loadRefs) {
  const links = await sourceLinks(env, key);
  if (!links?.length) return rctx;
  const use = links.filter((l) => l.origin !== "editor" && l.matcher === "cite" && l.target?.chapter && DRAWABLE_FIELDS.has(l.field));
  if (!use.length) return rctx;
  const need = [...new Set(use.map((l) => l.target.chapter))].filter((id) => !rctx.refs.has(`article:${id}`));
  if (need.length) await loadRefs(need);
  const byBlock = new Map();
  for (const l of use) {
    const r = rctx.refs.get(`article:${l.target.chapter}`);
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
    const r = ctx.refs.get(`article:${l.target.chapter}`);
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
