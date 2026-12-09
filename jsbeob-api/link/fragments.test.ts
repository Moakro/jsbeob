// jsbeob 연결부 — 경전 절 블록의 풀이(h) 줄 위키 표시·세 겹 괄호 `[[[시천주]]]` (pnpm test:link 가 함께 돌림, 서버 없음).
//  - 보내기(fragments.ts): 절 글자 = 줄마다 원문 → 풀이(화면 순서), 풀이 줄 위키 표시도 편집진 연결로, 자리(start·end·occurrence)가 그 글자와 맞음
//  - 엔진 판정(link-engine core): 풀이 줄은 위키 표시만 — 표시 없는 이름은 자동·연결 대기 후보가 안 됨(오너 결정 2026-12-09), 원문 줄은 지금 규칙(첫 언급만)
//  - 화면(blocks.ts renderBlocks + render.ts markVerse): 풀이 줄 연결도 원문 줄과 같은 서랍 링크, `[[[시천주]]]` 는 `[` 시천주 `]` (괄호는 원문 글자)
import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeEntities, EntityDict, overrideAliases, seedEntities, SHARED_ENTITIES, type EntityAliasDef, type EntityDef } from "../../link-engine/core/index.ts";
import { renderBlocks, stripWiki } from "../blocks.ts";
import { wikiEditorLinks, sourceFragments, chapterBlocks } from "./fragments.ts";

const VERSE = {
  id: "v1",
  type: "verse",
  label: "1절",
  lines: [
    { a: "1-1-1", t: "[[금산사]]에 가시어 [[[시천주]]]를 읽게 하시니", h: "금산사(金山寺)에 가시어 천하전에서 [[시천주]]를 읽게 하시니라." },
    { a: "1-1-2", t: "上帝曰 태평전", h: "[[강증산|상제]]께서 [[금산사]]를 말씀하시니라." },
    { a: "1-1-3", t: "", h: "[[[천지대신문]](天地大神門)]을 여시니라." },
  ],
};
const TEXT = [
  "금산사에 가시어 [시천주]를 읽게 하시니",
  "금산사(金山寺)에 가시어 천하전에서 시천주를 읽게 하시니라.",
  "上帝曰 태평전",
  "상제께서 금산사를 말씀하시니라.",
  "[천지대신문(天地大神門)]을 여시니라.",
].join("\n");

test("세 겹 괄호: `[[[시천주]]]` 는 원문 대괄호 안의 표시 — 화면 글자는 그대로 `[시천주]`, 대상 이름에 '[' 가 안 들어감", () => {
  assert.equal(stripWiki("[[[시천주]]]를"), "[시천주]를");
  assert.equal(stripWiki("[[[천지대신문]](天地大神門)]을"), "[천지대신문(天地大神門)]을");
  assert.equal(stripWiki("[[강증산|상제]]와 [[금산사]]"), "상제와 금산사");
  const html = renderBlocks([VERSE], { refs: new Map(), imgrefs: new Map() });
  assert.ok(html.includes(`[<span class="wikiref">시천주</span>]를`), html);
  assert.ok(html.includes(`[<span class="wikiref">천지대신문</span>(天地大神門)]을`), html);
  assert.ok(!html.includes("[["), "위키 표시 글자가 화면에 남지 않음");
});

/** 풀이 줄 자리(TEXT 안) — 자동 찾기에서 뺄 곳 */
const GLOSS = [1, 3, 4].map((n) => {
  const rows = TEXT.split("\n");
  const s = rows.slice(0, n).reduce((a, x) => a + x.length + 1, 0);
  return [s, s + rows[n].length];
});

test("보내기: 절 글자 = 줄마다 원문 → 풀이, 풀이 자리는 skip(자동 찾기에서 뺌), 서재 위치 색인(chapterBlocks)은 원문만 그대로", () => {
  assert.deepEqual(sourceFragments([VERSE]), [{ block: "v1", field: "text", text: TEXT, skip: GLOSS }]);
  assert.deepEqual(GLOSS.map(([s, e]) => TEXT.slice(s, e).slice(0, 4)), ["금산사(", "상제께서", "[천지대"]);
  assert.deepEqual(chapterBlocks([VERSE])[0].sents, [
    ["1-1-1", "금산사에 가시어 [시천주]를 읽게 하시니"],
    ["1-1-2", "上帝曰 태평전"],
    ["1-1-3", ""],
  ]);
});

test("보내기: 원문·풀이 줄 위키 표시 모두 편집진 연결 — 자리가 보낸 글자와 맞고, 같은 글자는 occurrence 로 가른다", () => {
  const links = wikiEditorLinks([VERSE]);
  assert.deepEqual(
    links.map((l) => [l.surface, l.tgt_id, l.occurrence]),
    [
      ["금산사", "wiki:금산사", 1],
      ["시천주", "wiki:시천주", 1],
      ["시천주", "wiki:시천주", 2],
      ["상제", "wiki:강증산", 1],
      ["금산사", "wiki:금산사", 3],
      ["천지대신문", "wiki:천지대신문", 1],
    ],
  );
  for (const l of links) {
    assert.equal(TEXT.slice(l.start, l.end), l.surface, `${l.surface}@${l.start}`);
    let n = 0;
    for (let at = TEXT.indexOf(l.surface); at >= 0 && at <= l.start; at = TEXT.indexOf(l.surface, at + 1)) n++;
    assert.equal(n, l.occurrence, `${l.surface} occurrence`);
  }
  // 풀이가 없는 절은 예전과 같은 글자·자리(바뀜 없음, skip 없음)
  const plain = { ...VERSE, lines: [{ a: "x", t: "[[금산사]]에 [[[시천주]]]" }] };
  assert.deepEqual(sourceFragments([plain]), [{ block: "v1", field: "text", text: "금산사에 [시천주]" }]);
  assert.deepEqual(wikiEditorLinks([plain]).map((l) => [l.surface, l.start]), [["금산사", 0], ["시천주", 6]]);
});

// jsbeob 사전(공용 220종 + jsbeob 덮어쓰기 + 화면 있는 대상 셋)
function dict() {
  const shared = seedEntities(SHARED_ENTITIES);
  const ents: EntityDef[] = [];
  const als: EntityAliasDef[] = [];
  const add = (kind: EntityDef["kind"], id: string, title: string, sameAs: string[] | null = null) => {
    const key = `jsbeob:${kind}/${id}`;
    ents.push({ key, tenant: "jsbeob", kind, id, title, url: `/x/${id}`, context: null, selfKeys: [], sameAs });
    als.push({ alias: title, target: key, mode: "auto", weight: 1 });
  };
  add("place", "place:gs", "금산사");
  add("place", "place:ch", "천하전");
  add("place", "place:tp", "태평전");
  add("person", "article:js", "증산상제님", ["person/강증산"]);
  return new EntityDict("jsbeob", [...shared.entities, ...ents], [...shared.aliases, ...overrideAliases("jsbeob"), ...als]);
}

/** 엔진이 편집진 위키 연결을 받아 둔 모양(POST /v1/links/editor 의 풀이와 같게: 화면 있으면 approved, 없으면 unresolved) */
function editorExisting(d: EntityDict) {
  return wikiEditorLinks([VERSE]).map((l, i) => {
    const name = l.tgt_id.slice(5);
    const k = d.resolveWiki(name, l.surface);
    return {
      id: `w${i}`,
      mentionKey: `m${i}`,
      fingerprint: `f${i}`,
      tgtType: "entity",
      tgtId: k ?? l.tgt_id,
      origin: "editor" as const,
      status: (k && d.hasPage(k) ? "approved" : "unresolved") as "approved" | "unresolved",
      matcher: "wiki",
      block: l.block,
      field: "text",
      surface: l.surface,
      occurrence: l.occurrence,
      startAt: l.start,
      wiki: name,
    };
  });
}

test("엔진 판정: 풀이 줄은 위키 표시만 — 풀이에만 나온 표시 없는 이름은 후보가 안 되고, 원문 줄은 지금 규칙(첫 언급만)", () => {
  const d = dict();
  const existing = editorExisting(d);
  assert.deepEqual(
    existing.map((e) => [e.surface, e.tgtId, e.status]),
    [
      ["금산사", "jsbeob:place/place:gs", "approved"],
      ["시천주", "shared:term/시천주", "unresolved"],
      ["시천주", "shared:term/시천주", "unresolved"],
      ["상제", "jsbeob:person/article:js", "approved"],
      ["금산사", "jsbeob:place/place:gs", "approved"],
      ["천지대신문", "shared:term/천지대신문", "unresolved"],
    ],
    "풀이 줄 위키 표시(상제·금산사·시천주)도 편집진 연결 — 화면 있으면 approved, [[[시천주]]] 도 대상 이름 '시천주'",
  );
  const src = { key: "article:ch", fragments: sourceFragments([VERSE]) };
  const r = analyzeEntities(src, d, { firstMentionOnly: true, existing });
  // 풀이 1줄 '천하전'(풀이에만 나온 표시 없는 이름)은 자동·대기 후보 아님. 원문 2줄 '태평전'은 첫 언급 → 자동
  assert.deepEqual(
    r.links.map((l) => [l.surface, l.tgtId, l.status, TEXT.slice(l.startAt!, l.endAt!)]),
    [["태평전", "jsbeob:place/place:tp", "auto", "태평전"]],
  );
  assert.ok(!r.verdicts.some((v) => v.mention.surface === "천하전"), "풀이 줄 이름은 후보로도 안 나옴(대기·못 찾음 없음)");
  assert.deepEqual(r.editorUpdates, [], "편집진 위키 연결은 그대로");
  // 견줌: 같은 글자를 skip 없이 보내면(예전) 풀이 '천하전'이 자동 후보가 된다
  const noSkip = analyzeEntities({ key: "article:ch", fragments: src.fragments.map(({ skip, ...f }) => f) }, d, { firstMentionOnly: true, existing });
  assert.ok(noSkip.links.some((l) => l.surface === "천하전"));
});

test("화면: 풀이 줄 위키 표시 연결도 원문 줄과 같은 서랍 링크, 세 겹 괄호는 바깥 괄호를 남기고 이름만 감쌈", () => {
  const d = dict();
  const page = (id: string) => ({ tenant: "jsbeob", kind: id.startsWith("article") ? "person" : "place", id });
  // 엔진 GET /v1/sources/{key}/links 모양 — 화면에 나오는 것(approved·auto)만
  const shown = [
    ...editorExisting(d)
      .filter((e) => e.status === "approved")
      .map((e) => ({ matcher: "wiki", origin: "editor", block: e.block, field: "text", surface: e.surface, occurrence: e.occurrence, start: e.startAt, target: { type: "entity", entity: page(e.tgtId.split("/").slice(1).join("/")) } })),
    { matcher: "place", origin: "engine", block: "v1", field: "text", surface: "태평전", occurrence: 1, start: TEXT.indexOf("태평전"), target: { type: "entity", entity: page("place:tp") } },
  ];
  const refs = new Map([
    ["place:gs", { title: "금산사", href: "/archive/places/gs/", kindLabel: "장소", visible: true }],
    ["place:tp", { title: "태평전", href: "/archive/places/tp/", kindLabel: "장소", visible: true }],
    ["article:js", { title: "증산상제님", href: "/about/js/", kindLabel: "인물", visible: true }],
  ]);
  const html = renderBlocks([VERSE], { refs, imgrefs: new Map(), links: new Map([["v1", shown]]) });
  const a = (id: string, kind: string, text: string) => new RegExp(`<a class="ref-drawer" [^>]*data-drawer-kind="${kind}" data-drawer-id="${id}"[^>]*>${text}</a>`);
  const lines = [...html.matchAll(/<p class="vs-(o|h)">([\s\S]*?)<\/p>/g)].map((m) => [m[1], m[2]]);
  assert.equal(lines.length, 6);
  // 1-1-1 원문: 금산사 링크, [시천주] 는 화면 없는 대상이라 초록 글자 그대로(바깥 괄호 밖)
  assert.match(lines[0][1], a("gs", "place", "금산사"));
  assert.ok(lines[0][1].includes(`[<span class="wikiref">시천주</span>]를`), lines[0][1]);
  // 1-1-1 풀이: 표시 없는 이름(금산사·천하전)은 링크 아님, 위키 표시 시천주는 화면 없는 대상이라 초록 글자
  assert.ok(!lines[1][1].includes("ref-drawer"), lines[1][1]);
  // 1-1-2 원문: 엔진 자동(원문 줄 첫 언급) 태평전
  assert.match(lines[2][1], a("tp", "place", "태평전"));
  // 1-1-2 풀이: 위키 표시 상제·금산사 → 서랍 링크(span.wikiref 대신)
  assert.match(lines[3][1], a("js", "article", "상제"));
  assert.match(lines[3][1], a("gs", "place", "금산사"));
  assert.ok(!lines[3][1].includes("wikiref"), lines[3][1]);
  // 1-1-3 풀이: 세 겹 괄호(화면 없는 대상)
  assert.ok(lines[5][1].includes(`[<span class="wikiref">천지대신문</span>(天地大神門)]을`), lines[5][1]);
});
