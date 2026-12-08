// P6 장소·인물·용어 matcher(설계 4.7, 8장 P6 시험) — 서버 없이 돈다.
//  - 재현율: 서재 위키 표시가 있는 t 줄(1,220개)에서 표시를 지우고 돌려 같은 대상을 찾는지
//  - 화은당 인물 → 건물 0, 일반 칭호 자동 0, 첫 언급만, 자기 페이지 제외, 동명·짧은 이름 대기, 지도 장소·장소 이름
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import {
  analyzeEntities,
  analyzeSource,
  EntityDict,
  entityFingerprint,
  findEntityMentions,
  judgeEntities,
  overrideAliases,
  seedEntities,
  SHARED_ENTITIES,
  stripMarkup,
  type EntityAliasDef,
  type EntityDef,
  type SourceDoc,
} from "../core/index.ts";
import { stage1Store } from "./helpers.ts";

const shared = seedEntities(SHARED_ENTITIES);

/** jsbeob 사용처 대상(운영 장소 15·지도 장소(지부) 14·인물 소개 글 4 — 2026-12-06 공개 API 이름) */
const PLACES: [string, string | null][] = [
  ["금산사", null], ["영대", "靈臺"], ["금산교회", null], ["삼청전", "三淸殿"], ["수류성당", null], ["천하전", "天廈殿"], ["태평전", "太平殿"],
  ["대령전", "大靈殿"], ["만고종각", "萬古鐘閣"], ["숭도묘", "崇道廟"], ["성신사", "誠信祠"], ["경춘대", "景春臺"], ["구룡사", "龜龍祠"], ["호국사", "護國祠"], ["화은당", "華恩堂"],
];
const BRANCHES = ["중부 지부", "서울 지부", "대구 지부", "밀양 지부", "태백 지부", "의성 지부", "단양 지부", "화천 지부", "영주 지부", "서산 지부", "창녕 지부", "대전 분원", "춘천 분원", "울산 분원"];
const PERSONS: [string, string, string | null][] = [
  ["증산상제님", "甑山上帝", "person/강증산"],
  ["정씨대모님", "鄭氏大母", null],
  ["화은당 선사님", "華恩堂", "person/강순임"],
  ["구암 정사님", "鳩岩", "person/김병철"],
];

function jsbeobDict(extra: { ents?: EntityDef[]; aliases?: EntityAliasDef[]; noOverrides?: boolean } = {}) {
  const ents: EntityDef[] = [];
  const als: EntityAliasDef[] = [];
  const add = (kind: EntityDef["kind"], id: string, title: string, names: (string | null)[], o: Partial<EntityDef> = {}) => {
    const key = `jsbeob:${kind}/${id}`;
    ents.push({ key, tenant: "jsbeob", kind, id, title, url: `/x/${id}`, context: null, selfKeys: [], sameAs: null, ...o });
    for (const n of new Set(names.filter((x): x is string => !!x))) als.push({ alias: n, target: key, mode: "auto", weight: 1 });
  };
  PLACES.forEach(([n, h], i) => add("place", `place:p${i}`, n, [n, h], { selfKeys: [`point:mp-p${i}`] }));
  BRANCHES.forEach((n, i) => add("place", `point:b${i}`, n, [n]));
  PERSONS.forEach(([n, h, same], i) => add("person", `article:a${i}`, n, [n, h], same ? { sameAs: [same] } : {}));
  const ov = extra.noOverrides ? [] : overrideAliases("jsbeob");
  return new EntityDict("jsbeob", [...shared.entities, ...ents, ...(extra.ents ?? [])], [...shared.aliases, ...ov, ...als, ...(extra.aliases ?? [])]);
}
const D = jsbeobDict();
const key = (kind: string, id: string) => `jsbeob:${kind}/${id}`;
const placeKey = (name: string) => key("place", `place:p${PLACES.findIndex(([n]) => n === name)}`);
const personKey = (name: string) => key("person", `article:a${PERSONS.findIndex(([n]) => n === name)}`);

function run(text: string | string[], o: { src?: string; first?: boolean; dict?: EntityDict; existing?: Parameters<typeof analyzeEntities>[2]["existing"]; rejected?: Set<string> } = {}) {
  const texts = Array.isArray(text) ? text : [text];
  const src: SourceDoc = { key: o.src ?? "article:doc", fragments: texts.map((t, i) => ({ block: `b${i}`, field: "text", text: t })) };
  return analyzeEntities(src, o.dict ?? D, { firstMentionOnly: o.first ?? true, existing: o.existing, rejected: o.rejected });
}

test("공용 사전 시드: 위키 220종 화면 이름 모두, 오너 결정(화은당=강순임, 강증산 합침, 일반 칭호 editor, 權氏 none)", () => {
  const names = SHARED_ENTITIES.flatMap((e) => e.aliases.map(([a]) => a));
  assert.equal(new Set(names).size, 218, "220줄 중 '[시천주'·'[천지대신문'(표시 오류)은 시천주·천지대신문과 합쳐짐 → 화면 이름 218");
  assert.equal(SHARED_ENTITIES.reduce((n, e) => n + (e.marks ?? 0), 0), 2409, "표시 2,409개 모두");
  const g = (id: string) => SHARED_ENTITIES.find((e) => e.id === id)!;
  assert.deepEqual(g("강순임").aliases.map(([a]) => a).sort(), ["강순임", "화은당", "화은당 선사", "화은당선사", "화은당선사님"].sort());
  const jeungsan = Object.fromEntries(g("강증산").aliases);
  for (const t of ["상제", "옥황상제", "미륵불", "미륵존불", "彌勒尊佛"]) assert.equal(jeungsan[t], "editor", t);
  for (const t of ["강증산", "姜甑山"]) assert.equal(jeungsan[t], "auto", t);
  for (const t of ["대선생", "상제님"]) assert.equal(jeungsan[t], "editor", `${t}: 공용은 위키 표시에서만(jsbeob 은 덮어쓰기로 자동, 리뷰 #117-2)`);
  assert.equal(Object.fromEntries(g("권씨-모친").aliases)["權氏"], "none");
  for (const p of ["오선위기", "군신봉조", "선녀직금", "호승예불"]) assert.equal(g(p).kind, "place", p);
  assert.equal(g("남조선").kind, "term");
  for (const p of ["대흥리", "백암리", "와룡리", "원평"]) assert.ok(g(p).context?.includes("고부"), `${p} 지역 조건`);
  for (const t of ["상생", "상극", "일심", "선도", "해인"]) assert.equal(Object.fromEntries(g(t).aliases)[t], "caution", t);
  assert.equal(Object.fromEntries(g("김병철").aliases)["구암"], "caution");
  assert.ok(SHARED_ENTITIES.filter((e) => e.year).every((e) => e.aliases.every(([, m]) => m === "caution")), "간지 연도는 늘 대기");
  assert.equal(SHARED_ENTITIES.filter((e) => e.moakro && e.kind === "place").length, 14, "모악로 지명 사전 겹침 14곳(메모)");
});

test("재현율: 위키 표시 t 줄 1,220개에서 표시를 지우고 돌리면 같은 대상을 찾는다", () => {
  const fx = JSON.parse(fs.readFileSync(new URL("../core/fixtures/wiki/t-lines.json", import.meta.url), "utf8")) as { marks: number; lines: { t: string }[] };
  assert.equal(fx.marks, 1220);
  // 공용 사전 + jsbeob 덮어쓰기('상제님'·'대선생' 자동) — jsbeob 이 실제로 쓰는 사전
  const sharedOnly = new EntityDict("jsbeob", shared.entities, [...shared.aliases, ...overrideAliases("jsbeob")]);
  let total = 0;
  let found = 0;
  let byDesign = 0;
  const missed = new Map<string, number>();
  for (const line of fx.lines) {
    // 표시 지우기 + 표시 자리 기억
    const marks: { s: number; e: number; target: string; alias: string }[] = [];
    let plain = "";
    let last = 0;
    for (const m of line.t.matchAll(/\[\[([^\[\]]+)\]\]/g)) {
      plain += line.t.slice(last, m.index);
      const parts = m[1].split("|");
      const alias = parts[parts.length - 1].trim();
      marks.push({ s: plain.length, e: plain.length + alias.length, target: parts[0].trim(), alias });
      plain += alias;
      last = m.index! + m[0].length;
    }
    plain += line.t.slice(last);
    const found1 = findEntityMentions([{ block: "v", field: "text", text: plain }], sharedOnly);
    for (const mk of marks) {
      total++;
      const want = sharedOnly.resolveWiki(mk.target, mk.alias);
      assert.ok(want, `위키 대상 풀이: ${mk.target}`);
      const ok = found1.some((f) => f.start <= mk.s && f.end >= mk.e && f.targets.some((t) => t.key === want));
      if (ok) found++;
      else if (sharedOnly.targets(mk.alias).length === 0) byDesign++; // 일반 칭호(editor)·權氏(none) — 자동 찾기에서 일부러 뺌
      else missed.set(mk.alias, (missed.get(mk.alias) ?? 0) + 1);
    }
  }
  const recall = found / total;
  const recallMatchable = found / (total - byDesign);
  console.log(`  재현율(t 줄 ${total}개): 찾음 ${found} (${(recall * 100).toFixed(1)}%), 일부러 뺀 이름(일반 칭호·權氏) ${byDesign}, 그 밖 놓침 ${total - found - byDesign} → 찾을 수 있는 것 중 ${(recallMatchable * 100).toFixed(1)}%`);
  if (missed.size) console.log(`  놓친 화면 이름: ${[...missed].sort((a, b) => b[1] - a[1]).map(([a, n]) => `${a}×${n}`).join(", ")}`);
  assert.equal(total, 1220);
  assert.ok(recallMatchable >= 0.97, `찾을 수 있는 표시 중 97% 이상(지금 ${(recallMatchable * 100).toFixed(1)}%)`);
});

test("화은당: 인물 표시·인물 이름은 건물로 잇지 않는다(인물→건물 0), 같은 이름만 나오면 대기", () => {
  // 위키 표시 '화은당'(대상 화은당·강순임) → 인물 소개 글, 건물 아님
  assert.equal(D.resolveWiki("화은당", "화은당"), personKey("화은당 선사님"));
  assert.equal(D.resolveWiki("강순임", "화은당선사님"), personKey("화은당 선사님"));
  assert.equal(D.resolveWiki("화은당", "화은당 선사"), personKey("화은당 선사님"));
  const building = placeKey("화은당");
  // 인물 이름(별칭)으로 찾은 것은 건물로 가지 않는다
  for (const t of ["화은당선사님께서 오셨다.", "화은당 선사는 말씀하셨다.", "강순임이 태어났다."]) {
    const r = run(t);
    assert.equal(r.links.filter((l) => l.tgtId === building).length, 0, t);
    assert.deepEqual(r.links.map((l) => [l.status, l.tgtId]), [["auto", personKey("화은당 선사님")]], t);
  }
  // '화은당'만 나오면 건물·인물 둘 다 후보 → 대기(P1), 자동 0
  const r = run("본부의 화은당에 들렀다.");
  assert.deepEqual(r.links.map((l) => l.status), ["pending", "pending"]);
  assert.equal(r.links[0].ambiguity, "P1");
  assert.deepEqual(new Set(r.links.map((l) => l.tgtId)), new Set([building, personKey("화은당 선사님")]));
  // 건물·인물을 각각 대신하는 것은 같은 종류끼리만
  assert.equal(D.canonical("shared:person/강순임"), personKey("화은당 선사님"));
});

test("일반 칭호(상제·옥황상제·미륵불·미륵존불·彌勒尊佛)는 표시 없는 글에서 자동 0 — 위키 표시로는 강증산", () => {
  const r = run(["옥황상제께서 하늘에 계시고 상제가 내려오셨다. 미륵불과 미륵존불, 彌勒尊佛을 모신다.", "상제를 부르며 옥황상제라 하였다."]);
  assert.equal(r.links.length, 0);
  assert.equal(r.verdicts.length, 0);
  for (const s of ["상제", "옥황상제", "미륵불", "미륵존불", "彌勒尊佛"]) assert.equal(D.resolveWiki("강증산", s), personKey("증산상제님"));
  assert.equal(D.resolveWiki("대선생"), personKey("증산상제님"));
  assert.equal(D.resolveWiki("미륵존불", "彌勒尊佛"), personKey("증산상제님"));
  // 높임 '상제님'·'대선생'·'강증산'은 찾는다
  assert.deepEqual(run("대선생께서 이르시니라.").links.map((l) => [l.status, l.tgtId]), [["auto", personKey("증산상제님")]]);
});

test("글마다 첫 언급만(first_mention_only) — 끄면 모두", () => {
  const t = ["금산사에 가서 금산사 미륵전을 보았다.", "다시 금산사로 돌아왔다. 천하전과 천하전."];
  const on = run(t);
  assert.deepEqual(on.links.map((l) => [l.surface, l.srcBlock, l.status]), [["금산사", "b0", "auto"], ["천하전", "b1", "auto"]]);
  const off = run(t, { first: false });
  assert.equal(off.links.filter((l) => l.surface === "금산사").length, 3);
  assert.equal(off.links.filter((l) => l.surface === "천하전").length, 2);
  // 같은 글에 이미 이어진 대상(편집진·사람 승인)은 첫 언급으로 친다
  const r = run(t, { existing: [{ id: "x", mentionKey: "m", fingerprint: "f", tgtType: "entity", tgtId: placeKey("금산사"), origin: "human", status: "approved" }] });
  assert.equal(r.links.filter((l) => l.surface === "금산사").length, 0);
});

test("자기 페이지 안의 이름은 잇지 않는다(금산사 글 안 '금산사', 지도 장소 키 포함)", () => {
  const i = PLACES.findIndex(([n]) => n === "금산사");
  assert.equal(run("금산사는 모악산에 있다.", { src: `place:p${i}` }).links.length, 0);
  assert.equal(run("금산사는 모악산에 있다.", { src: `point:mp-p${i}` }).links.length, 0, "장소와 이어진 지도 장소 키도 자기 자신");
  assert.equal(run("화은당 선사님은 …", { src: `article:a2` }).links.length, 0);
  assert.equal(run("금산사는 모악산에 있다.", { src: "article:other" }).links.length, 1);
});

test("동명·짧은 이름은 대기: 2글자 이하(P2), 동명 주의·일반어(P3), 같은 이름 다른 마을은 지역 이름이 함께 나올 때만", () => {
  assert.deepEqual(run("영대에 올라 절하였다.").links.map((l) => [l.status, l.ambiguity]), [["pending", "P2"]]);
  // 대흥리: 화면 있는 대상으로 만들어(사용처가 대신) 지역 조건을 본다
  const daeheung: EntityDef = { key: "jsbeob:place/place:dh", tenant: "jsbeob", kind: "place", id: "place:dh", title: "대흥리", url: "/x", context: null, selfKeys: [], sameAs: null };
  const d2 = jsbeobDict({ ents: [daeheung], aliases: [{ alias: "대흥리", target: daeheung.key, mode: "auto", weight: 1 }] });
  assert.equal(d2.canonical("shared:place/대흥리"), daeheung.key, "같은 종류·같은 이름이면 자동으로 대신");
  assert.deepEqual(run("대흥리에 머무르셨다.", { dict: d2 }).links.map((l) => [l.status, l.ambiguity]), [["pending", "P3"]]);
  assert.deepEqual(run(["정읍 입암면", "대흥리에 머무르셨다."], { dict: d2 }).links.map((l) => l.status), ["auto"]);
  // 구암(호)·상생 같은 caution 별칭: 화면 있는 대상이어도 늘 대기
  assert.deepEqual(run("구암께서 말씀하셨다.").links.map((l) => [l.status, l.ambiguity, l.tgtId]), [["pending", "P3", personKey("구암 정사님")]]);
  assert.deepEqual(run("구암 김병철이 함께하였다.").links.map((l) => [l.status, l.tgtId]), [["auto", personKey("구암 정사님")]], "긴 이름은 확실");
});

test("화면 없는 대상(공용 사전만)은 연결 행을 만들지 않는다(못 찾음, 화면에 안 나옴)", () => {
  const r = run("일본과 금강산, 고부와 원평을 지나 선천 후천을 말씀하셨다.");
  assert.equal(r.links.length, 0);
  assert.ok(r.verdicts.length >= 5 && r.verdicts.every((v) => v.status === "unresolved"));
});

test("글자 경계: 낱말 일부는 버리고 조사는 허용, 사이트 링크·주석·편집진 표시 자리는 건드리지 않는다", () => {
  const hits = (t: string) => findEntityMentions([{ block: "b", field: "text", text: t }], D).map((m) => m.surface);
  assert.deepEqual(hits("금산사에서 대금산사와 금산사람, 금산사의 금산사."), ["금산사", "금산사", "금산사"]);
  assert.deepEqual(hits("[금산사](/archive/places/geumsansa/)에 갔다 [1]"), []);
  assert.deepEqual(hits("開天地大神門하시고"), ["天地大神門"], "한문 안 한자 이름");
  assert.deepEqual(hits("천하전과 천하전에"), ["천하전", "천하전"]);
  // 편집진 위키 표시 자리(위키 연결)는 건드리지 않고, 그 대상은 첫 언급으로 친다
  const r = run("금산사에 가니 금산사 스님이", {
    existing: [{ id: "w", mentionKey: "m", fingerprint: "f", tgtType: "entity", tgtId: placeKey("금산사"), origin: "editor", status: "approved", matcher: "wiki", block: "b0", field: "text", surface: "금산사", occurrence: 1, startAt: 0, wiki: "금산사" }],
  });
  assert.equal(r.links.length, 0);
});

test("거절 지문은 다시 만들지 않는다(같은 글·같은 글자·같은 대상 — 다른 자리의 같은 이름도)", () => {
  const first = run(["금산사에 갔다.", "금산사"]);
  const fp = first.links[0].fingerprint;
  assert.equal(fp, entityFingerprint("article:doc", placeKey("금산사")));
  const again = run(["금산사에 갔다.", "금산사"], { rejected: new Set([fp]) });
  assert.equal(again.links.length, 0);
});

test("지도 장소·장소 이름: 운영 장소 15 · 지도 장소(지부·분원) 14 이름을 찾는다(3글자 이상 자동, 2글자 대기)", () => {
  for (const [n] of PLACES) {
    if (n === "화은당") continue; // 인물과 같은 이름 — 위에서 따로
    const r = run(`오늘 ${n}에 다녀왔다.`);
    assert.equal(r.links.length, 1, n);
    assert.equal(r.links[0].tgtId, placeKey(n), n);
    assert.equal(r.links[0].status, n.length <= 2 ? "pending" : "auto", n);
  }
  for (const [i, n] of BRANCHES.entries()) {
    const r = run(`${n}에서 모였다.`);
    assert.deepEqual(r.links.map((l) => [l.status, l.tgtId]), [["auto", key("place", `point:b${i}`)]], n);
  }
  // 한자 이름
  assert.deepEqual(run("天廈殿을 지었다.").links.map((l) => l.tgtId), [placeKey("천하전")]);
});

test("세 겹 괄호 `[[[시천주]]]`(원문 대괄호 `[시천주]` 안의 위키 표시): 걷어 내면 원문 괄호가 남고, 대상 이름은 '시천주'", () => {
  // 사이트 표시 걷어 내기 — 안쪽에 '[' ']' 가 없는 것만 표시(jsbeob-api/wiki.ts 와 같은 규칙)
  assert.equal(stripMarkup("[[[시천주]]]를 읽게"), "[시천주]를 읽게");
  assert.equal(stripMarkup("[[[천지대신문]](天地大神門)]을"), "[천지대신문(天地大神門)]을");
  assert.equal(stripMarkup("[[강증산|상제]]께서 [[[시천주|侍天主]]]"), "상제께서 [侍天主]");
  // 걷어 내지 않은 글자가 와도 표시 자리(`[[시천주]]`)만 건드리지 않고, 바깥 괄호 뒤 이름은 그대로 찾는다
  const hits = (t: string) => findEntityMentions([{ block: "b", field: "text", text: t }], D).map((m) => m.surface);
  assert.deepEqual(hits("[[[시천주]]]를 읽고 시천주를 외우니"), ["시천주"]);
  // 예전 규칙으로 저장된 대상 이름('[시천주')도 풀린다(엔진 D1 에 남은 행 — 다음 보내기 때 '시천주' 로 바뀜)
  assert.equal(D.resolveWiki("[시천주", "[시천주"), "shared:term/시천주");
  assert.equal(D.resolveWiki("[천지대신문"), "shared:term/천지대신문");
});

test("편집진 위키 연결은 지금 사전으로 다시 푼다(대상 화면이 생기면 unresolved → approved)", () => {
  const ex = [{ id: "w1", mentionKey: "m", fingerprint: "f", tgtType: "entity", tgtId: "shared:person/김병철", origin: "editor" as const, status: "unresolved" as const, matcher: "wiki", block: "b0", field: "text", surface: "구암", occurrence: 1, startAt: 0, wiki: "김병철" }];
  const r = run("구암이 오셨다.", { existing: ex });
  assert.deepEqual(r.editorUpdates, [{ id: "w1", tgtId: personKey("구암 정사님"), status: "approved" }]);
  assert.equal(r.links.length, 0, "편집진 표시 자리는 엔진이 다시 찾지 않는다");
});

test("경전 인용과 겹치면 인용이 이긴다 + 인용 결과는 그대로(1단계 출처)", async () => {
  const src: SourceDoc = { key: "article:x", fragments: [{ block: "b", field: "text", text: "『화은당실기』 제7장 5절에 금산사가 나온다." }] };
  const r = await analyzeSource(src, { loci: stage1Store(), entities: D });
  assert.ok(r.links.some((l) => l.matcher === "cite"));
  assert.deepEqual(r.links.filter((l) => l.tgtType === "entity").map((l) => l.surface), ["금산사"]);
  const noEnt = await analyzeSource(src, { loci: stage1Store() });
  assert.deepEqual(noEnt.links.map((l) => l.tgtId), r.links.filter((l) => l.matcher === "cite").map((l) => l.tgtId));
});

test("판정 함수 단독: 같은 이름 대상 여럿이면 첫 묶음만", () => {
  const ms = findEntityMentions([{ block: "b", field: "text", text: "화은당에 가고 화은당에 또 갔다." }], D);
  const v = judgeEntities(ms, D, { srcKey: "article:z", firstMentionOnly: true, docText: "" });
  assert.equal(v.length, 1);
});

test("리뷰 #117-2: '상제님'·'대선생'은 공용 editor — jsbeob 덮어쓰기로만 자동, 덮어쓰기를 빼면 자동 0", () => {
  assert.deepEqual(run("상제님께서 이르시니라.").links.map((l) => [l.status, l.tgtId]), [["auto", personKey("증산상제님")]]);
  const off = jsbeobDict({ noOverrides: true });
  assert.equal(run(["상제님께서 이르시니라.", "대선생께서"], { dict: off }).links.length, 0);
  assert.equal(off.resolveWiki("강증산", "상제님"), personKey("증산상제님"), "위키 표시로는 그대로 이어짐");
  // 다른 사용처는 공용만 → 자동 0
  const other = new EntityDict("othertenant", shared.entities, [...shared.aliases, ...overrideAliases("jsbeob")]);
  assert.equal(other.targets("상제님").length, 0);
  // 소개 글 meta.aliases 에 일반 칭호를 넣어도 자동 찾기는 안 켜진다(덮어쓰기 행으로만)
  const withAlias = jsbeobDict({ noOverrides: true, aliases: [{ alias: "상제", target: personKey("증산상제님"), mode: "auto", weight: 1 }, { alias: "상제님", target: personKey("증산상제님"), mode: "auto", weight: 1 }] });
  assert.equal(run("상제께서 상제님과", { dict: withAlias }).links.length, 0);
});

test("리뷰 #117-3: 거절은 (글, 대상) — 한 이름을 거절하면 같은 글의 다른 이름도 다시 안 붙음, 옛 (글·글자·대상) 지문 행도 막음", () => {
  const first = run(["상제님께서 이르셨다.", "강증산이라 하였다."]);
  assert.deepEqual(first.links.map((l) => l.surface), ["상제님"]);
  const again = run(["상제님께서 이르셨다.", "강증산이라 하였다."], { rejected: new Set([first.links[0].fingerprint]) });
  assert.equal(again.links.length, 0);
  // 옛 지문(다른 공식)의 거절 행 — 거절 행의 대상으로 막는다
  const old = run(["상제님께서 이르셨다.", "강증산이라 하였다."], {
    existing: [{ id: "r", mentionKey: "m", fingerprint: "old-format", tgtType: "entity", tgtId: personKey("증산상제님"), origin: "engine", status: "rejected" }],
  });
  assert.equal(old.links.length, 0);
  // 다른 글에는 영향 없음
  assert.equal(run(["강증산이라 하였다."], { src: "article:other", rejected: new Set([first.links[0].fingerprint]) }).links.length, 1);
});

test("리뷰 #117-4: 같은 이름 여럿(P1) 대기도 첫 언급 — 같은 글에 같은 대상의 대기+자동이 함께 안 생김", () => {
  const r = run(["본부 화은당에 들렀다.", "화은당 선사님께서 말씀하셨다.", "금산사에 갔다."]);
  assert.deepEqual(r.links.map((l) => [l.surface, l.status]), [["화은당", "pending"], ["화은당", "pending"], ["금산사", "auto"]]);
});

test("리뷰 #117-5: 위키 다시 풀기는 같은 언급·같은 대상 행이 이미 있으면 바꾸지 않음(바뀜으로 안 셈)", () => {
  const base = { mentionKey: "m", fingerprint: "f", tgtType: "entity", origin: "editor" as const, matcher: "wiki", block: "b0", field: "text", surface: "구암", occurrence: 1, startAt: 0, wiki: "김병철" };
  const r = run("구암이 오셨다.", {
    existing: [
      { ...base, id: "w1", tgtId: "shared:person/김병철", status: "unresolved" as const },
      { ...base, id: "w2", tgtId: personKey("구암 정사님"), status: "approved" as const },
    ],
  });
  assert.deepEqual(r.editorUpdates, []);
});
