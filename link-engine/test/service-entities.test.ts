// P6 장소·인물·용어 — 엔진 서비스 시험(로컬 wrangler dev --test-scheduled):
//  - PUT /v1/entities(목록 통째로 바꾸기: 없는 대상은 지움), 공용 사전(0005) 합치기
//  - 위키 표시 편집진 연결: 'wiki:<이름>' 을 사전으로 풂(화면 있으면 approved, 없으면 unresolved), 인물 화은당 ≠ 건물 화은당
//  - 심야 실행: 장소·인물 첫 언급 자동·대기, 화면 연결(sources/links 의 entity), 대상 화면 역링크, 대기 목록 꼬리표(matcher·ambiguity)
//  - 사전이 바뀌면(새 대상) 처리한 출처를 다시 대기열에(사전 지문) — 위키 표시도 다시 풀림. 바뀐 것 없으면 다시 안 봄
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { newKey, serviceSkipReason, startService, type Service } from "./service-harness.ts";

const skip = serviceSkipReason();
let svc: Service;
const JS = newKey();
const enc = encodeURIComponent;
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

async function call(method: string, path: string, body?: unknown, want = 200) {
  const once = () =>
    fetch(svc.base + path, {
      method,
      headers: { authorization: `Bearer ${JS.key}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const r = await once().catch((e) => (e?.cause?.code === "UND_ERR_SOCKET" ? once() : Promise.reject(e)));
  const json = await r.json().catch(() => null);
  assert.equal(r.status, want, `${method} ${path} → ${r.status} ${JSON.stringify(json)}`);
  return json;
}
const n = (sql: string) => Number(Object.values(svc.query(sql)[0] ?? { n: 0 })[0]);
const dirty = () => n(`SELECT COUNT(*) AS n FROM link_dirty WHERE tenant = 'jsbeob'`);
async function drain(max = 20) {
  for (let i = 0; i < max; i++) {
    await svc.cron();
    if (dirty() === 0) return;
  }
  throw new Error("대기열이 안 빔");
}

const BUILDING = "place:hd";
const PERSON = "article:hw";
const GEUMSAN = "place:gs";
const ENTITIES = [
  { kind: "place", id: GEUMSAN, title: "금산사", url: "/archive/places/geumsansa/", aliases: ["금산사"], meta: { self_keys: [GEUMSAN, "point:mp-gs"] } },
  { kind: "place", id: BUILDING, title: "화은당", url: "/jeongak/hwaeundang/", aliases: ["화은당", "華恩堂"], meta: { self_keys: [BUILDING] } },
  { kind: "person", id: PERSON, title: "화은당 선사님", url: "/about/hwaeundang/", aliases: ["화은당 선사님", "華恩堂"], meta: { same_as: ["person/강순임"] } },
  { kind: "place", id: "point:old", title: "지울 장소", aliases: [] },
];
const key = (kind: string, id: string) => `jsbeob:${kind}/${id}`;

describe("장소·인물·용어(P6, 로컬 wrangler dev --test-scheduled)", { skip: skip ?? false }, () => {
  before(async () => {
    svc = await startService({ name: "test-state-entities", args: ["--test-scheduled"] });
    svc.sql(
      [
        `INSERT INTO link_api_keys (key_hash, tenant, scopes, label) VALUES (${q(JS.hash)}, 'jsbeob', 'ingest,read,review,admin', 't');`,
        `UPDATE link_tenants SET webhook = NULL;`,
      ].join("\n"),
    );
  });
  after(async () => {
    await svc?.stop();
  });

  test("공용 사전 시드(0005)와 jsbeob first_mention_only", () => {
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_entities WHERE tenant = 'shared'`), 133);
    assert.equal(n(`SELECT json_extract(config, '$.first_mention_only') AS n FROM link_tenants WHERE tenant = 'jsbeob'`), 1);
  });

  test("PUT /v1/entities: 목록 통째로 — 목록에 없는 대상은 지움", async () => {
    await call("PUT", "/v1/entities", { entities: ENTITIES });
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_entities WHERE tenant = 'jsbeob'`), 4);
    const r = await call("PUT", "/v1/entities", { entities: ENTITIES.slice(0, 3) });
    assert.equal(r.entities, 3);
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_entities WHERE tenant = 'jsbeob'`), 3);
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_aliases WHERE tenant = 'jsbeob' AND target LIKE '%point:old'`), 0);
    await call("PUT", "/v1/entities", { entities: [{ kind: "nope", id: "x", title: "x" }] }, 400);
  });

  test("위키 표시: 사전으로 풀고(인물 화은당 → 소개 글, 건물 아님), 화면 없는 대상은 unresolved", async () => {
    const text = "화은당선사님께서 금산사에 가시고 일본을 말씀하셨다.";
    await call("PUT", `/v1/sources/${enc("article:ch1")}`, { title: "장", fragments: [{ block: "v1", field: "text", text }] });
    const r = await call("POST", "/v1/links/editor", {
      src_key: "article:ch1",
      links: [
        { matcher: "wiki", block: "v1", field: "text", surface: "화은당선사님", occurrence: 1, start: 0, end: 6, tgt_type: "entity", tgt_id: "wiki:화은당" },
        { matcher: "wiki", block: "v1", field: "text", surface: "일본", occurrence: 1, start: 18, end: 20, tgt_type: "entity", tgt_id: "wiki:일본" },
      ],
    });
    assert.equal(r.wiki_resolved, 1);
    const rows = svc.query(`SELECT surface, tgt_id, status FROM links WHERE tenant = 'jsbeob' AND src_key = 'article:ch1' AND matcher = 'wiki' ORDER BY surface`);
    assert.deepEqual(rows, [
      { surface: "일본", tgt_id: "shared:place/일본", status: "unresolved" },
      { surface: "화은당선사님", tgt_id: key("person", PERSON), status: "approved" },
    ]);
  });

  test("심야 실행: 첫 언급 자동·같은 이름 대기·자기 페이지 제외, 화면 연결·역링크·대기 꼬리표", async () => {
    await call("PUT", `/v1/sources/${enc("article:a1")}`, {
      title: "글",
      fragments: [
        { block: "b1", field: "text", text: "금산사에 가서 다시 금산사를 보았다. 본부 화은당에 들렀다." },
        { block: "b2", field: "text", text: "화은당 선사님은 금산사를 말씀하셨다." },
      ],
    });
    await call("PUT", `/v1/sources/${enc(GEUMSAN)}`, { title: "금산사", fragments: [{ block: "g", field: "text", text: "금산사는 모악산에 있다." }] });
    await drain();
    const rows = svc.query(`SELECT surface, src_block, tgt_id, status, ambiguity, matcher FROM links WHERE tenant = 'jsbeob' AND src_key = 'article:a1' ORDER BY src_block, start_at, tgt_id`);
    assert.deepEqual(rows, [
      { surface: "금산사", src_block: "b1", tgt_id: key("place", GEUMSAN), status: "auto", ambiguity: null, matcher: "place" },
      { surface: "화은당", src_block: "b1", tgt_id: key("person", PERSON), status: "pending", ambiguity: "P1", matcher: "person" },
      { surface: "화은당", src_block: "b1", tgt_id: key("place", BUILDING), status: "pending", ambiguity: "P1", matcher: "place" },
      // '화은당 선사님'(b2)은 같은 대상의 P1 대기가 먼저 있어 첫 언급이 아님(리뷰 #117-4)
    ]);
    assert.equal(n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND src_key = ${q(GEUMSAN)}`), 0, "자기 페이지");
    // 위키 표시 자리는 건드리지 않음(장 글)
    assert.equal(n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND src_key = 'article:ch1' AND origin = 'engine' AND surface = '화은당선사님'`), 0);
    const sl = await call("GET", `/v1/sources/${enc("article:a1")}/links`);
    const g = sl.links.find((l: { surface: string }) => l.surface === "금산사");
    assert.deepEqual(g.target.entity, { tenant: "jsbeob", kind: "place", id: GEUMSAN });
    assert.equal(g.target.title, "금산사");
    const bl = await call("GET", `/v1/targets/page/${enc(GEUMSAN)}/backlinks`);
    assert.deepEqual(bl.backlinks.map((b: { src_key: string }) => b.src_key).sort(), ["article:a1", "article:ch1"], "금산사를 언급한 글(첫 언급)");
    const rv = await call("GET", "/v1/review?status=pending");
    const m = rv.sources.flatMap((s: { mentions: unknown[] }) => s.mentions).find((x: { surface: string }) => x.surface === "화은당");
    assert.equal(m.ambiguity, "P1");
    assert.equal(m.matcher, null, "후보 종류가 섞이면 종류 없이");
    assert.deepEqual(m.candidates.map((c: { name: string }) => c.name).sort(), ["화은당", "화은당 선사님"]);
  });

  test("리뷰 #117-1·2: PUT /v1/entities 는 덮어쓰기 행(jsbeob '상제님'·'대선생' → 공용 강증산)을 지우지 않고, 덮어쓰기로 자동", async () => {
    await call("PUT", "/v1/entities", { entities: [...ENTITIES.slice(0, 3), { kind: "person", id: "article:js", title: "증산상제님", aliases: ["증산상제님"], meta: { same_as: ["person/강증산"] } }] });
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_aliases WHERE tenant = 'jsbeob' AND target = 'shared:person/강증산'`), 2);
    await call("PUT", `/v1/sources/${enc("article:a2")}`, { title: "글2", fragments: [{ block: "c", field: "text", text: "상제님께서 이르시니 대선생이라." }] });
    await drain();
    assert.deepEqual(svc.query(`SELECT surface, tgt_id, status FROM links WHERE tenant = 'jsbeob' AND src_key = 'article:a2'`), [
      { surface: "상제님", tgt_id: key("person", "article:js"), status: "auto" },
    ]);
    // 거절은 (글, 대상): 거절 뒤 다시 돌려도 '대선생'으로 다시 안 붙음(리뷰 #117-3)
    const mk = svc.query(`SELECT mention_key FROM links WHERE tenant = 'jsbeob' AND src_key = 'article:a2'`)[0].mention_key as string;
    await call("POST", `/v1/mentions/${enc(mk)}/reject`, { by: "t" });
    svc.sql(`INSERT OR IGNORE INTO link_dirty (tenant, src_key, reason) VALUES ('jsbeob', 'article:a2', 'manual');`);
    await drain();
    assert.equal(n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND src_key = 'article:a2' AND status IN ('auto','pending')`), 0);
  });

  test("같은 입력으로 다시 깨우면 다시 보지 않음, 사전이 바뀌면 처리한 출처를 다시 대기열에(위키 표시도 다시 풀림)", async () => {
    await svc.cron();
    assert.equal(dirty(), 0, "사전 그대로 → 재검사 없음");
    // 일본 대상 화면이 생김(같은 종류·같은 이름 → 공용 '일본'을 대신)
    await call("PUT", "/v1/entities", { entities: [...ENTITIES.slice(0, 3), { kind: "place", id: "place:jp", title: "일본", aliases: ["일본"] }] });
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_aliases WHERE tenant = 'jsbeob' AND target LIKE 'shared:%'`), 2, "덮어쓰기 행은 그대로");
    await drain();
    const w = svc.query(`SELECT tgt_id, status FROM links WHERE tenant = 'jsbeob' AND src_key = 'article:ch1' AND surface = '일본'`);
    assert.deepEqual(w, [{ tgt_id: key("place", "place:jp"), status: "approved" }]);
    const eng = svc.query(`SELECT COUNT(DISTINCT src_key) AS n FROM link_state WHERE tenant = 'jsbeob' AND engine_ver LIKE 'cite@1+entity@1#%'`);
    assert.equal(Number(eng[0].n), 4, "모든 출처가 새 사전 지문으로 처리됨");
  });

  test("경전 풀이 줄(fragment.skip): 위키 표시는 연결, 풀이에만 나온 표시 없는 이름은 자동·대기 후보 아님 — 원문 줄은 그대로(오너 결정 2026-12-09)", async () => {
    // 원문 '금산사에 가시니' / 풀이 '[[금산사]]에 가시어 화은당 선사님을 뵈니라' — 풀이 줄 자리만 skip
    const t = "금산사에 가시니";
    const h = "금산사에 가시어 화은당 선사님을 뵈니라";
    const text = `${t}\n${h}`;
    const skip = [[t.length + 1, text.length]];
    await call("PUT", `/v1/sources/${enc("article:gl")}`, { title: "풀이 장", fragments: [{ block: "v", field: "text", text, skip: [[0, 999]] }] }, 400);
    await call("PUT", `/v1/sources/${enc("article:gl")}`, { title: "풀이 장", fragments: [{ block: "v", field: "text", text, skip }] });
    assert.deepEqual(JSON.parse(String(svc.query(`SELECT fragments FROM link_sources WHERE tenant = 'jsbeob' AND src_key = 'article:gl'`)[0].fragments))[0].skip, skip, "skip 저장");
    const at = t.length + 1;
    await call("POST", "/v1/links/editor", {
      src_key: "article:gl",
      links: [{ matcher: "wiki", block: "v", field: "text", surface: "금산사", occurrence: 2, start: at, end: at + 3, tgt_type: "entity", tgt_id: "wiki:금산사" }],
    });
    await drain();
    const rows = svc.query(`SELECT surface, origin, status, start_at, tgt_id FROM links WHERE tenant = 'jsbeob' AND src_key = 'article:gl' ORDER BY start_at`);
    assert.deepEqual(rows, [
      // 풀이 줄 위키 표시 [[금산사]] → 편집진 연결(approved). 원문 줄 '금산사'는 지금 규칙대로 — 이 글에 이미 이어진 대상이라 자동 안 붙음
      { surface: "금산사", origin: "editor", status: "approved", start_at: at, tgt_id: key("place", GEUMSAN) },
      // 풀이 줄 '화은당 선사님'(표시 없음)은 후보 아님(대기 행도 없음)
    ]);
    // 견줌: skip 없이 같은 글자면 풀이의 '화은당 선사님'이 후보가 된다
    await call("PUT", `/v1/sources/${enc("article:gl")}`, { title: "풀이 장", fragments: [{ block: "v", field: "text", text }] });
    await drain();
    assert.ok(n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND src_key = 'article:gl' AND origin = 'engine' AND surface LIKE '화은당%'`) > 0);
  });
});
