// 공개 API 사본(fetch-public-snapshot.mjs) → 엔진 입력: 서재 장(ChapterInput)·출처 자료(SourceDoc)·위키 표시 줄.
// jsbeob 연결부(jsbeob-api/link/fragments.ts)가 보내는 모양을 화면 HTML 에서 되살린다(측정·시험 자료 만들기용).

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };
export const unesc = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m));
const txt = (s) => unesc(s.replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, ""));
const mdLinks = (s) => s.replace(/<a href="(\/[^"]*)">(.*?)<\/a>/g, "[$2]($1)");

const LINE_RE = /<p class="vs"(?: id="([^"]*)")?>([\s\S]*?)<\/p>|<div class="vs has-h"(?: id="([^"]*)")?><p class="vs-o">([\s\S]*?)<\/p><p class="vs-h">([\s\S]*?)<\/p><\/div>/g;
const WIKI_SPAN = /<span class="wikiref">([\s\S]*?)<\/span>/g;

/** 위키 표시 span → 표시 글자(engine 이 받는 글자) 또는 [[대상|화면 이름]](원문 모양, toTarget 이 주어지면) */
function lineText(html, toTarget) {
  if (!toTarget) return txt(html);
  return txt(html.replace(WIKI_SPAN, (_, a) => {
    const alias = txt(a).trim();
    const t = toTarget(alias);
    return t && t !== alias ? `[[${t}|${alias}]]` : `[[${alias}]]`;
  }));
}

/** 본문 HTML → 블록 목록 [{id, type, text|lines|label|source}] */
export function htmlBlocks(html, toTarget = null) {
  const out = [];
  const re = /<(h3|section|figure|aside|p) class="blk blk-(\w+)[^"]*" id="b-([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g;
  for (const m of html.matchAll(re)) {
    const [, , typ, id, body] = m;
    if (typ === "heading") out.push({ id, type: "heading", text: txt(body).trim() });
    else if (typ === "text") {
      const paras = [...body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((p) => txt(mdLinks(p[1])));
      out.push({ id, type: "text", text: paras.join("\n\n") });
    } else if (typ === "verse") {
      const label = /<h3 class="vlabel">([\s\S]*?)<\/h3>/.exec(body)?.[1] ?? "";
      const lines = [];
      for (const l of body.matchAll(LINE_RE)) {
        if (l[2] != null) lines.push({ a: l[1] ?? "", t: lineText(l[2], toTarget) });
        else lines.push({ a: l[3] ?? "", t: lineText(l[4], toTarget), h: lineText(l[5], toTarget) });
      }
      out.push({ id, type: "verse", label: txt(label).trim(), lines });
    } else if (typ === "quote") {
      const bq = /<blockquote>([\s\S]*?)<\/blockquote>/.exec(body)?.[1] ?? "";
      const cap = /<figcaption>([\s\S]*?)<\/figcaption>/.exec(body)?.[1];
      out.push({ id, type: "quote", text: [...bq.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((p) => txt(p[1])).join("\n\n"), source: cap ? txt(cap).replace(/^[—\s]+/, "").trim() : "" });
    }
  }
  return out;
}

// jsbeob-api/wiki.ts 와 같은 규칙(표시 안쪽에 '[' ']' 없음 — `[[[시천주]]]` = 원문 대괄호 안의 표시)
const stripWiki = (t) => (t ?? "").replace(/\[\[([^\[\]]+)\]\]/g, (_, inner) => (inner.includes("|") ? inner.split("|").pop() : inner).trim());
/** 절 글자(줄마다 원문 → 풀이)와 풀이 자리(skip — 자동 찾기에서 뺌) */
function verseFragment(lines) {
  let text = "";
  const skip = [];
  for (const l of lines ?? [])
    for (const part of ["t", "h"]) {
      const s = stripWiki(l[part] ?? "");
      if (!s.trim()) continue;
      if (text) text += "\n";
      if (part === "h") skip.push([text.length, text.length + s.length]);
      text += s;
    }
  return { text, skip };
}
const splitParas = (t) => t.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((p) => p.replace(/^\n+|\n+$/g, "")).filter((p) => p.trim());

/** jsbeob-api/link/fragments.ts sourceFragments 와 같은 규칙 */
export function sourceFragments(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.type === "heading" && b.text?.trim()) out.push({ block: b.id, field: "heading", text: b.text });
    else if (b.type === "text" && b.text?.trim()) out.push({ block: b.id, field: "text", text: b.text });
    else if (b.type === "quote") {
      if (b.text?.trim()) out.push({ block: b.id, field: "quote", text: b.text });
      if (b.source?.trim()) out.push({ block: b.id, field: "source", text: b.source });
    } else if (b.type === "verse") {
      const { text: t, skip } = verseFragment(b.lines);
      if (t) out.push({ block: b.id, field: "text", text: t, ...(skip.length ? { skip } : {}) });
    }
  }
  return out;
}

/** jsbeob-api/link/fragments.ts chapterBlocks 와 같은 규칙 */
export function chapterBlocks(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.type === "verse") out.push({ id: b.id, kind: "verse", label: b.label ?? "", sents: (b.lines ?? []).map((l) => [l.a ?? "", stripWiki(l.t ?? "").trim()]) });
    else if (b.type === "text" && b.text?.trim()) out.push({ id: b.id, kind: "text", label: "", sents: splitParas(b.text).map((p) => ["", p.replace(/\[([^\[\]\n]+)\]\((\/[^\s()<>"]*)\)/g, "$1").trim()]) });
  }
  return out;
}

/** 사본 → { library: LibraryBook[], sources: SourceDoc[] } */
export function snapshotInputs(snap) {
  const library = snap.library.map((b) => ({
    title: b.title,
    chapters: b.chapters.map((c) => ({ ref: c.id, title: c.title, url: `/x/${c.slug}/`, blocks: chapterBlocks(htmlBlocks(c.html)) })),
  }));
  const sources = [];
  for (const b of snap.library) for (const c of b.chapters) sources.push({ key: `article:${c.id}`, title: `${b.title} ${c.title}`, kind: "chapter", fragments: sourceFragments(htmlBlocks(c.html)) });
  for (const a of snap.articles ?? []) sources.push({ key: `article:${a.id}`, title: a.title, kind: "article", fragments: sourceFragments(htmlBlocks(a.html)) });
  for (const a of snap.about) sources.push({ key: `article:${a.id}`, title: a.title, kind: "about", fragments: sourceFragments(htmlBlocks(a.html)) });
  for (const p of snap.places) sources.push({ key: `place:${p.id}`, title: p.name, kind: "place", fragments: sourceFragments(htmlBlocks(p.html)) });
  return { library, sources };
}

/** 사본 → jsbeob 이 보낼 사용처 대상(jsbeob-api/link/entities.ts 와 같은 규칙 — 시험·측정용) */
export function snapshotEntities(snap, personSameAs = {}) {
  const out = [];
  const pointOf = new Map();
  for (const p of snap.places) {
    const self = [`place:${p.id}`];
    if (p.point_id) self.push(`point:${p.point_id}`), pointOf.set(p.point_id, p.id);
    out.push({ kind: "place", id: `place:${p.id}`, title: p.name, aliases: [p.name, p.name_hanja].filter(Boolean), meta: { self_keys: self } });
  }
  const pts = Array.isArray(snap.points) ? snap.points : snap.points?.points ?? [];
  for (const x of pts) {
    if (pointOf.has(x.id) || x.id.startsWith("mp-")) continue;
    out.push({ kind: "place", id: `point:${x.id}`, title: x.name, aliases: [x.name], meta: {} });
  }
  for (const a of snap.about.filter((x) => x.kind === "person")) {
    const meta = {};
    if (personSameAs[a.slug]) meta.same_as = [personSameAs[a.slug]];
    out.push({ kind: "person", id: `article:${a.id}`, title: a.title, aliases: [a.title, a.title_hanja, ...(a.meta?.aliases ?? [])].filter(Boolean), meta });
  }
  return out;
}
