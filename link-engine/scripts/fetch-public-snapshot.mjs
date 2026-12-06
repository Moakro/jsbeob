// jsbeob 공개 API 사본 받기(읽기 전용) — P6 재현율 정답(위키 표시)·출처당 CPU 측정용 입력.
// 저장소에는 넣지 않는다(수 MB). 재현율 시험 자료는 build-wiki-fixture.mjs 가 여기서 필요한 줄만 뽑아 넣는다.
//   node link-engine/scripts/fetch-public-snapshot.mjs --out <사본.json> [--base https://jsbeob.com]
import fs from "node:fs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, a) => (v.startsWith("--") ? [...acc, [v.slice(2), a[i + 1]]] : acc), []));
if (!args.out) {
  console.error("사용법: --out <파일> [--base https://jsbeob.com]");
  process.exit(2);
}
const B = args.base ?? "https://jsbeob.com";
const get = async (p) => {
  const r = await fetch(B + p);
  if (!r.ok) throw new Error(`${p} ${r.status}`);
  return r.json();
};
const enc = encodeURIComponent;
const out = { fetched: new Date().toISOString(), base: B, library: [], articles: [], about: [], places: [], points: null };
for (const b of (await get("/api/content/articles?section=library")).articles) {
  const book = (await get(`/api/content/articles/library/${enc(b.slug)}`)).article;
  if (!b.chapter_count) {
    out.articles.push({ id: book.id, section: "library", kind: book.kind, slug: book.slug, title: book.title, html: book.body_html });
    continue;
  }
  const chs = [];
  for (const c of book.chapters ?? []) {
    const a = (await get(`/api/content/articles/library/${enc(c.slug)}`)).article;
    chs.push({ id: a.id, slug: a.slug, title: a.title, sort_order: c.sort_order, html: a.body_html });
  }
  out.library.push({ id: book.id, title: book.title, slug: book.slug, chapters: chs });
  console.log(book.title, chs.length);
}
for (const a of (await get("/api/content/articles?section=about")).articles) {
  const x = (await get(`/api/content/articles/about/${enc(a.slug)}`)).article;
  out.about.push({ id: x.id, kind: x.kind, slug: x.slug, title: x.title, title_hanja: x.title_hanja, meta: x.meta, html: x.body_html });
}
const pl = await get("/api/content/places");
for (const p of pl.places ?? pl) {
  const x = await get(`/api/content/places/${enc(p.slug ?? p.id)}`);
  const y = x.place ?? x;
  out.places.push({ id: y.id, kind: y.kind, slug: y.slug, name: y.name, name_hanja: y.name_hanja, point_id: y.point_id ?? null, html: y.body_html });
}
out.points = await get("/api/content/map-points");
fs.writeFileSync(args.out, JSON.stringify(out));
console.log(`library ${out.library.length} · articles ${out.articles.length} · about ${out.about.length} · places ${out.places.length} → ${args.out}`);
