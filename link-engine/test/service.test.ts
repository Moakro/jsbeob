// P2 엔진 서비스 시험(설계 8장 P2): 로컬 wrangler dev 로
//  - 사용처 둘(jsbeob·p2test)이 서로의 연결·사전을 못 보는지
//  - 키 권한별 거절
//  - 사용량이 더해지는지
//  - dry-run 결과 = P1 회귀(메모리 store 로 돌린 core 결과와 같음)
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { editionOfBook, SEED, type SourceResult } from "../core/index.ts";
import { stage1, stage1Results } from "./helpers.ts";
import { newKey, serviceSkipReason, startService, type Service } from "./service-harness.ts";

const skip = serviceSkipReason();
let svc: Service;

const K = {
  jsAll: newKey(), // jsbeob: ingest,read,review,export,admin,shared
  jsRead: newKey(), // jsbeob: read
  jsIngest: newKey(), // jsbeob: ingest
  revoked: newKey(), // jsbeob: 폐기됨
  tAll: newKey(), // p2test: ingest,read,admin (shared 없음)
};

async function call(key: { key: string } | null, method: string, path: string, body?: unknown) {
  const r = await fetch(svc.base + path, {
    method,
    headers: { ...(key ? { authorization: `Bearer ${key.key}` } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: r.status, body: json };
}
const ok = async (key: { key: string }, method: string, path: string, body?: unknown) => {
  const r = await call(key, method, path, body);
  assert.equal(r.status, 200, `${method} ${path} → ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
};
const enc = encodeURIComponent;

/** 메모리 store 로 돌린 P1 결과와 비교할 모양(JSON 왕복) */
const shape = (r: SourceResult) => JSON.parse(JSON.stringify({ links: r.links, editor: r.editorChecks.map((c) => ({ block: c.block, result: c.result })) }));

describe("엔진 서비스(로컬 wrangler dev)", { skip: skip ?? false }, () => {
  before(async () => {
    svc = await startService();
    const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
    svc.sql(
      [
        // 시험용 사용처 — 시드에 없음. 공용 역링크를 허락하고, 자기 전용 작품 '시험경' 을 가진다
        `INSERT INTO link_tenants (tenant, name, config) VALUES ('p2test', '시험용 사용처', '{"share_backlinks":true}');`,
        `INSERT INTO link_works (tenant, work, title, default_edition, numbering, ord) VALUES ('p2test', 'p2book', '시험경', '-', '장.절', 500);`,
        `INSERT INTO link_editions (tenant, work, edition, label, book_title, numbering_source) VALUES ('p2test', 'p2book', '-', '', '시험경', 'label');`,
        `INSERT INTO link_aliases (tenant, alias, kind, target, weight, ord) VALUES ('p2test', '시험경', 'work', 'p2book', 1, 500);`,
        `INSERT INTO link_api_keys (key_hash, tenant, scopes, label) VALUES (${q(K.jsAll.hash)}, 'jsbeob', 'ingest,read,review,export,admin,shared', 't');`,
        `INSERT INTO link_api_keys (key_hash, tenant, scopes, label) VALUES (${q(K.jsRead.hash)}, 'jsbeob', 'read', 't');`,
        `INSERT INTO link_api_keys (key_hash, tenant, scopes, label) VALUES (${q(K.jsIngest.hash)}, 'jsbeob', 'ingest', 't');`,
        `INSERT INTO link_api_keys (key_hash, tenant, scopes, label, revoked_at) VALUES (${q(K.revoked.hash)}, 'jsbeob', 'read', 't', datetime('now'));`,
        `INSERT INTO link_api_keys (key_hash, tenant, scopes, label) VALUES (${q(K.tAll.hash)}, 'p2test', 'ingest,read,admin', 't');`,
      ].join("\n"),
    );
  });
  after(async () => {
    await svc?.stop();
  });

  test("키 없음·틀린 키·폐기된 키 → 401, 사용처는 키에서만 정해진다", async () => {
    assert.equal((await call(null, "GET", "/v1/whoami")).status, 401);
    assert.equal((await call({ key: "le_nope" }, "GET", "/v1/whoami")).status, 401);
    assert.equal((await call(K.revoked, "GET", "/v1/whoami")).status, 401);
    assert.equal((await ok(K.jsRead, "GET", "/v1/whoami?tenant=p2test")).tenant, "jsbeob");
    assert.equal((await ok(K.tAll, "GET", "/v1/whoami")).tenant, "p2test");
    assert.equal((await call(K.jsRead, "GET", "/v1/nothing")).status, 404);
  });

  test("서재 보내기: 공용 장은 'shared' 권한만, 사용처 전용 작품은 그 사용처만", async () => {
    const { library } = stage1();
    let n = 0;
    for (const b of library) {
      const hit = editionOfBook(SEED, b.title)!;
      assert.ok(hit, b.title);
      const [w, e] = hit;
      for (const [seq, ch] of b.chapters.entries()) {
        const path = `/v1/works/${w.work}/editions/${enc(e.edition)}/chapters/${enc(ch.ref)}`;
        if (n === 0) {
          // 권한별 거절: read 키, shared 없는 ingest 키(공용 장), 다른 사용처(shared 없음)
          assert.equal((await call(K.jsRead, "PUT", path, { ...ch, seq })).status, 403);
          assert.equal((await call(K.jsIngest, "PUT", path, { ...ch, seq })).status, 403);
          assert.equal((await call(K.tAll, "PUT", path, { ...ch, seq })).status, 403);
        }
        if (w.work === "bjg60" && seq === 0) {
          // jsbeob 전용 작품은 다른 사용처에 아예 안 보인다
          const r = await call(K.tAll, "PUT", path, { ...ch, seq });
          assert.equal(r.status, 404);
          assert.equal(r.body.error, "no_work");
          // jsbeob 전용 작품은 shared 권한 없이 ingest 로 된다
          await ok(K.jsIngest, "PUT", path, { ...ch, seq });
        }
        const r = await ok(K.jsAll, "PUT", path, { title: ch.title, url: ch.url, seq, blocks: ch.blocks });
        assert.equal(r.owner, w.scope === "shared" ? "shared" : "tenant");
        n++;
      }
    }
    assert.equal(n, library.reduce((s, b) => s + b.chapters.length, 0));
    // 시험용 사용처의 전용 작품(시험경 1장 1~2절)
    await ok(K.tAll, "PUT", `/v1/works/p2book/editions/-/chapters/p2-ch1`, {
      title: "제1장 시험",
      seq: 0,
      blocks: [
        { id: "v1", kind: "verse", label: "1절", sents: [["1-1", "하늘과 땅이 처음 열리던 때에 시험 문장이 있었다."]] },
        { id: "v2", kind: "verse", label: "2절", sents: [["1-2", "두 번째 절은 다른 이야기를 한다."]] },
      ],
    });
    assert.equal((await call(K.jsAll, "PUT", `/v1/works/p2book/editions/-/chapters/x`, { title: "제1장", seq: 0, blocks: [] })).status, 404);
  });

  test("출처 보내기: 권한, 같은 내용은 무시, 1단계 출처 14편", async () => {
    const { sources } = stage1();
    assert.equal((await call(K.jsRead, "PUT", `/v1/sources/${enc(sources[0].key)}`, { fragments: sources[0].fragments })).status, 403);
    assert.equal((await call(K.jsIngest, "PUT", `/v1/sources/x`, { fragments: [{ block: "b", field: "nope", text: "" }] })).status, 400);
    for (const s of sources) {
      const r = await ok(K.jsIngest, "PUT", `/v1/sources/${enc(s.key)}`, { title: s.title, fragments: s.fragments });
      assert.deepEqual([r.changed, r.queued], [true, true]);
    }
    const again = await ok(K.jsIngest, "PUT", `/v1/sources/${enc(sources[0].key)}`, { title: sources[0].title, fragments: sources[0].fragments });
    assert.deepEqual([again.changed, again.queued], [false, false]);
  });

  test("dry-run 결과 = P1 회귀(메모리 store 의 core 결과와 같음), 쓰지 않는다", async () => {
    assert.equal((await call(K.jsRead, "POST", "/v1/run?dry=1", { all: true })).status, 403);
    assert.equal((await call(K.jsIngest, "POST", "/v1/run?dry=1", { all: true })).status, 403);
    const r = await ok(K.jsAll, "POST", "/v1/run?dry=1", { all: true, limit: 100 });
    assert.equal(r.dry, true);
    assert.equal(r.run_id, null);
    const mem = await stage1Results();
    const { sources } = stage1();
    assert.equal(r.sources.length, sources.length);
    let links = 0;
    for (const got of r.sources) {
      const want = mem.get(got.src_key.slice(got.src_key.indexOf(":") + 1))!;
      assert.ok(want, got.src_key);
      assert.deepEqual({ links: got.links, editor: got.editor_checks.map((c: any) => ({ block: c.block, result: c.result })) }, shape(want), got.src_key);
      assert.equal(got.plan.insert, got.links.length, "dry 이전 연결 없음");
      links += got.links.length;
    }
    assert.equal(links, [...mem.values()].reduce((n, x) => n + x.links.length, 0));
    assert.ok(links > 0);
    // 쓰지 않았다
    for (const s of sources) assert.deepEqual((await ok(K.jsRead, "GET", `/v1/sources/${enc(s.key)}/links`)).links, []);
  });

  test("수동 실행(쓰기) → 연결 생성, 같은 입력 두 번 = 변화 없음", async () => {
    const r1 = await ok(K.jsAll, "POST", "/v1/run", { limit: 100 });
    assert.equal(r1.stats.sources_scanned, 14);
    assert.ok(r1.run_id > 0);
    const created = r1.sources.reduce((n: number, s: any) => n + s.plan.insert, 0);
    const memLinks = [...(await stage1Results()).values()].reduce((n, x) => n + x.links.length, 0);
    assert.equal(created, memLinks);
    assert.equal(r1.stats.links_auto + r1.stats.links_pending + r1.stats.links_unresolved, memLinks);
    const r2 = await ok(K.jsAll, "POST", "/v1/run", { all: true, limit: 100 });
    for (const s of r2.sources) assert.deepEqual([s.plan.insert, s.plan.update, s.plan.remove], [0, 0, 0], s.src_key);
    // 대기열은 비었다
    assert.equal((await ok(K.jsAll, "POST", "/v1/run?dry=1", {})).sources.length, 0);
  });

  test("읽기: 화면용 연결·장 주석·구절 역링크", async () => {
    const mem = await stage1Results();
    const [id, want] = [...mem.entries()].find(([, r]) => r.links.some((l) => l.status === "auto"))!;
    const key = stage1().sources.find((s) => s.key.endsWith(id))!.key;
    const got = await ok(K.jsRead, "GET", `/v1/sources/${enc(key)}/links`);
    const autos = want.links.filter((l) => l.status === "auto");
    assert.equal(got.links.length, autos.length);
    const l0 = got.links.find((l: any) => l.target.id === autos[0].tgtId);
    assert.ok(l0, "자동 연결이 보임");
    assert.ok(l0.target.title, "장 제목");
    // 장 주석: 그 문장에 인용 수
    const work = autos[0].tgtId.split("@")[0];
    const ann = await ok(K.jsRead, "GET", `/v1/chapters/${work}/${enc(autos[0].tgtChapter!)}/annotations`);
    assert.ok(ann.lines[autos[0].tgtAnchor].cited_by >= 1);
    // 구절 역링크(범위가 아닌 것)
    const single = autos.find((l) => l.tgtType === "locus" && !/-\d+$/.test(l.tgtId))!;
    const bl = await ok(K.jsRead, "GET", `/v1/loci/${enc(single.tgtId)}/backlinks`);
    assert.ok(bl.backlinks.some((b: any) => b.src_key === key));
    const tb = await ok(K.jsRead, "GET", `/v1/targets/chapter/${enc(single.tgtChapter!)}/backlinks`);
    assert.ok(tb.backlinks.some((b: any) => b.src_key === key));
  });

  test("사용처 분리: 서로의 연결·출처·사전이 안 보인다", async () => {
    const mem = await stage1Results();
    const auto = [...mem.values()].flatMap((r) => r.links).find((l) => l.status === "auto" && l.tgtType === "locus" && !/-\d+$/.test(l.tgtId))!;
    // p2test 는 jsbeob 출처의 연결을 못 본다(같은 키라도 자기 공간)
    assert.deepEqual((await ok(K.tAll, "GET", `/v1/sources/${enc(auto.srcKey)}/links`)).links, []);
    // 공용 구절이라도 jsbeob 은 share_backlinks=false → p2test 의 ?shared=1 에도 안 나옴
    assert.deepEqual((await ok(K.tAll, "GET", `/v1/loci/${enc(auto.tgtId)}/backlinks?shared=1`)).backlinks, []);
    assert.deepEqual((await ok(K.tAll, "GET", `/v1/targets/chapter/${enc(auto.tgtChapter!)}/backlinks`)).backlinks, []);
    assert.equal((await ok(K.tAll, "POST", "/v1/run?dry=1", { keys: [auto.srcKey] })).missing[0], auto.srcKey);

    // 사전: jsbeob 전용 『60년사』 는 p2test 에서 못 찾음, p2test 전용 『시험경』 은 jsbeob 에서 못 찾음
    const sixty = { fragments: [{ block: "b1", field: "text", text: "『증산법종교 60년사』 제2장에 이렇게 적혀 있다." }] };
    const test1 = { fragments: [{ block: "b1", field: "source", text: "『시험경』 1장 1절" }, { block: "b1", field: "quote", text: "하늘과 땅이 처음 열리던 때에 시험 문장이 있었다." }] };
    const js60 = (await ok(K.jsRead, "POST", "/v1/resolve", sixty)).mentions;
    const t60 = (await ok(K.tAll, "POST", "/v1/resolve", sixty)).mentions;
    assert.ok(js60.length >= 1 && js60[0].status !== "unresolved", JSON.stringify(js60));
    assert.ok(t60.every((m: any) => m.status === "unresolved"), JSON.stringify(t60));
    const tT = (await ok(K.tAll, "POST", "/v1/resolve", test1)).mentions;
    const jsT = (await ok(K.jsRead, "POST", "/v1/resolve", test1)).mentions;
    assert.equal(tT[0]?.status, "auto", JSON.stringify(tT));
    assert.equal(tT[0].candidates[0].id, "p2book@-:1.1");
    assert.ok(jsT.every((m: any) => m.status === "unresolved"), JSON.stringify(jsT));
    // jsbeob 은 p2test 전용 작품의 장 주석·역링크도 못 본다
    assert.equal((await call(K.jsRead, "GET", `/v1/chapters/p2book/p2-ch1/annotations`)).status, 404);
    assert.equal((await call(K.jsRead, "GET", `/v1/loci/${enc("p2book@-:1.1")}/backlinks`)).status, 404);

    // 대상 사전: 자기 사용처 접두로만 만들어진다
    assert.equal((await ok(K.tAll, "PUT", `/v1/entities/place/jm-test`, { title: "시험터", aliases: ["시험 마을"] })).target, "p2test:place/jm-test");
    assert.equal((await call(K.jsRead, "PUT", `/v1/entities/place/x`, { title: "x" })).status, 403);
  });

  test("공용 역링크: 허락한 사용처(p2test)의 public 출처만 ?shared=1 로 다른 사용처에 보인다", async () => {
    const mem = await stage1Results();
    const auto = [...mem.values()].flatMap((r) => r.links).find((l) => l.status === "auto" && l.tgtType === "locus" && !/-\d+$/.test(l.tgtId))!;
    const src = (vis: string, k: string, text: string) => ok(K.tAll, "PUT", `/v1/sources/${enc(k)}`, { title: k, visibility: vis, fragments: [{ block: "b1", field: "text", text }] });
    await src("public", "note:pub", "공용 역링크 시험 글");
    await src("private", "note:priv", "비공개 시험 글");
    for (const k of ["note:pub", "note:priv"])
      await ok(K.tAll, "POST", "/v1/links/editor", { src_key: k, links: [{ block: "b1", surface: "공용", tgt_type: "locus", tgt_id: auto.tgtId, tgt_chapter: auto.tgtChapter, tgt_anchor: auto.tgtAnchor }] });
    const plain = (await ok(K.jsRead, "GET", `/v1/loci/${enc(auto.tgtId)}/backlinks`)).backlinks;
    assert.ok(plain.every((b: any) => !b.tenant), "기본은 자기 사용처만");
    const shared = (await ok(K.jsRead, "GET", `/v1/loci/${enc(auto.tgtId)}/backlinks?shared=1`)).backlinks.filter((b: any) => b.tenant);
    assert.deepEqual(shared.map((b: any) => [b.tenant, b.src_key]), [["p2test", "note:pub"]]);
    // p2test 자신은 비공개도 ?private=1 로 본다
    const own = (await ok(K.tAll, "GET", `/v1/loci/${enc(auto.tgtId)}/backlinks?private=1`)).backlinks.map((b: any) => b.src_key).sort();
    assert.deepEqual(own, ["note:priv", "note:pub"]);
  });

  test("사용량: 요청마다 api_calls, 보내기·실행량이 사용처별로 더해진다", async () => {
    const u1 = (await ok(K.jsRead, "GET", "/v1/usage")).total;
    const t1 = (await ok(K.tAll, "GET", "/v1/usage")).total;
    await ok(K.jsRead, "GET", "/v1/whoami");
    await call(K.jsRead, "PUT", "/v1/sources/x", { fragments: [] }); // 거절(403)도 호출로 센다
    await ok(K.jsRead, "POST", "/v1/resolve", { fragments: [{ block: "b", field: "text", text: "가나다라마" }] });
    const u2 = (await ok(K.jsRead, "GET", "/v1/usage")).total;
    assert.equal(u2.api_calls - u1.api_calls, 4); // u1 자신 + 3
    assert.equal(u2.chars_scanned - u1.chars_scanned, 5);
    assert.ok(u1.sources_ingested >= 14, `sources_ingested ${u1.sources_ingested}`);
    const memLinks = [...(await stage1Results()).values()].reduce((n, x) => n + x.links.length, 0);
    assert.equal(u1.links_created, memLinks, "쓰기 실행 한 번에 만든 연결 수(dry-run 은 세지 않음)");
    assert.ok(u1.chars_scanned > 1000);
    const t2 = (await ok(K.tAll, "GET", "/v1/usage")).total;
    assert.equal(t2.api_calls - t1.api_calls, 1, "다른 사용처 호출은 안 섞인다");
    assert.equal((await call(K.jsRead, "GET", "/v1/usage?month=2026-1")).status, 400);
  });

  test("출처 삭제 → 그 연결도 삭제, 다른 사용처 것은 그대로", async () => {
    const key = stage1().sources[0].key;
    assert.equal((await call(K.jsRead, "DELETE", `/v1/sources/${enc(key)}`)).status, 403);
    const before = (await ok(K.jsRead, "GET", `/v1/sources/${enc(key)}/links`)).links.length;
    const r = await ok(K.jsIngest, "DELETE", `/v1/sources/${enc(key)}`);
    assert.equal(r.deleted, true);
    assert.ok(r.links_removed >= before);
    assert.deepEqual((await ok(K.jsRead, "GET", `/v1/sources/${enc(key)}/links`)).links, []);
    assert.equal((await ok(K.tAll, "GET", `/v1/sources/${enc("note:pub")}/links`)).links.length, 1);
  });
});
