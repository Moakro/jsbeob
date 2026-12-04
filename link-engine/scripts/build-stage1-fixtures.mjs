// 1단계 인용 조사(2026-12-04) 자료 → link-engine 회귀 시험 fixtures.
//
// 한 번 만들어 저장소에 넣어 둔 파일을 다시 만들 때만 쓴다(시험은 이 스크립트를 부르지 않는다).
// 입력은 공개 API 로 받은 글 원본(docs.json: [{type, id, slug, title, parent, html}…])과 1단계 candidates.json.
//
//   node link-engine/scripts/build-stage1-fixtures.mjs --docs <docs.json> --candidates <candidates.json> [--out link-engine/core/fixtures/stage1]
//
// 만드는 것
//   candidates.json  1단계 89건 그대로(기대값)
//   sources.json     후보가 나온 글들의 글 조각(블록 순서대로: heading / text / quote+source) — 사용처가 보낼 모양
//   library.json     인용된 책(서재)의 장 글: 장 id·제목·주소·절 블록(라벨·문장 위치·글자)
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, v, i, a) => (v.startsWith("--") ? [...acc, [v.slice(2), a[i + 1]]] : acc), []),
);
if (!args.docs || !args.candidates) {
  console.error("사용법: --docs <docs.json> --candidates <candidates.json> [--out <폴더>]");
  process.exit(2);
}
const OUT = args.out ?? path.join(path.dirname(new URL(import.meta.url).pathname), "../core/fixtures/stage1");
const docs = JSON.parse(fs.readFileSync(args.docs, "utf8"));
const cands = JSON.parse(fs.readFileSync(args.candidates, "utf8"));

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };
const unesc = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m,
  );
const txt = (s) => unesc(s.replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, ""));
// 사이트 링크는 본문 원문 모양([문구](/경로))으로 되돌린다 — 사용처가 보낼 글자와 같게.
const mdLinks = (s) => s.replace(/<a href="(\/[^"]*)">(.*?)<\/a>/g, "[$2]($1)");

function blocksOf(html) {
  const out = [];
  const re = /<(h3|section|figure|aside|p) class="blk blk-(\w+)[^"]*" id="b-([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g;
  for (const m of html.matchAll(re)) {
    const [, , typ, id, body] = m;
    if (typ === "heading") out.push({ block: id, field: "heading", text: txt(body).trim() });
    else if (typ === "text") {
      const paras = [...body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((p) => txt(mdLinks(p[1])));
      out.push({ block: id, field: "text", text: paras.join("\n\n") });
    } else if (typ === "quote") {
      const bq = /<blockquote>([\s\S]*?)<\/blockquote>/.exec(body)?.[1] ?? "";
      const cap = /<figcaption>([\s\S]*?)<\/figcaption>/.exec(body)?.[1];
      const q = [...bq.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((p) => txt(p[1])).join("\n\n");
      out.push({ block: id, field: "quote", text: q });
      if (cap) {
        const f = { block: id, field: "source", text: txt(cap).replace(/^[—\s]+/, "").trim() };
        const a = /data-drawer-kind="(\w+)" data-drawer-id="([^"]+)"(?: data-drawer-anchor="([^"]+)")?/.exec(cap);
        if (a) f.editor = { kind: a[1], id: a[2], anchor: a[3] ?? null };
        out.push(f);
      }
    }
  }
  return out;
}

// 출처 글
const docIds = new Set(cands.map((c) => c.doc));
const sources = docs
  .filter((d) => docIds.has(d.id))
  .map((d) => ({
    key: `${d.type}:${d.id}`,
    title: d.title,
    path: cands.find((c) => c.doc === d.id)?.doc_path ?? null,
    fragments: blocksOf(d.html ?? ""),
  }));

// 서재 책 — 인용된 책 전부(같은 책 전체 최근접을 재야 하므로 장 전부)
const BOOKS = ["대순전경", "화은당실기", "천지개벽경", "용화전경", "증산법종교 60년사"];
const books = new Map();
for (const d of docs) {
  if (!d.parent || !BOOKS.includes(d.parent.title)) continue;
  const b = books.get(d.parent.id) ?? { title: d.parent.title, ref: d.parent.id, slug: d.parent.slug, chapters: [] };
  books.set(d.parent.id, b);
  const prefix = d.parent.slug + "-";
  const seg = d.slug.startsWith(prefix) ? d.slug.slice(prefix.length) : d.slug;
  const blocks = [];
  for (const m of d.html.matchAll(/<section class="blk blk-(verse|text)" id="b-([^"]+)">([\s\S]*?)<\/section>/g)) {
    const [, kind, id, body] = m;
    const label = /<h3 class="vlabel">([\s\S]*?)<\/h3>/.exec(body)?.[1];
    let sents;
    if (kind === "verse") {
      sents = [...body.matchAll(/<(?:p|div) class="vs[^"]*" id="([^"]+)">([\s\S]*?)<\/(?:p|div)>(?=<p class="vs|<div class="vs|$)/g)].map(
        ([, a, t]) => [a, txt(t.replace(/<p class="vs-h">[\s\S]*?<\/p>/g, "")).trim()],
      );
    } else sents = [...body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(([, t]) => ["", txt(t).trim()]);
    blocks.push({ id, kind, label: label ? txt(label).trim() : "", sents });
  }
  b.chapters.push({ ref: d.id, slug: d.slug, title: d.title, url: `/archive/book/${d.parent.slug}/${seg}/`, blocks });
}
const library = { note: "jsbeob 서재 공개 API 사본(2026-12-04) — link-engine 회귀 시험용", books: [...books.values()] };

fs.mkdirSync(OUT, { recursive: true });
fs.copyFileSync(args.candidates, path.join(OUT, "candidates.json"));
fs.writeFileSync(path.join(OUT, "sources.json"), JSON.stringify(sources, null, 1) + "\n");
// 장 하나 = 한 줄(크기를 줄이면서 diff 는 장 단위로 보이게)
const libText =
  '{"note":' + JSON.stringify(library.note) + ',"books":[\n' +
  library.books
    .map((b) => {
      const { chapters, ...head } = b;
      return JSON.stringify(head).slice(0, -1) + ',"chapters":[\n' + chapters.map((c) => JSON.stringify(c)).join(",\n") + "\n]}";
    })
    .join(",\n") +
  "\n]}\n";
fs.writeFileSync(path.join(OUT, "library.json"), libText);
console.log(`sources ${sources.length}, books ${library.books.length}, chapters ${library.books.reduce((n, b) => n + b.chapters.length, 0)}`);
