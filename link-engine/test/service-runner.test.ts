// P4 심야 실행기 시험(설계 8장 P4): 로컬 wrangler dev --test-scheduled(출처 예산 4)로
//  - 잠금 중 두 번째 실행은 바로 끝남
//  - 예산(출처 4)에서 멈추고 다음 깨어남에서 이어 감, 사용처 둘(jsbeob·p4test)이 번갈아
//  - 다 돌면 연결 = P1 결과(메모리 store), 사용량(chars_scanned·links_created·cpu_ms)이 더해짐
//  - 화면 연결이 바뀐 사용처에 서명한 알림 한 번
//  - 같은 입력 두 번 = 변화 없음
//  - 사람 결정(human·editor·approved·rejected) 보존, 승인된 언급은 다시 판정 안 함
//  - 3번 실패하면 대기열에서 빠지고 link_runs.errors 에 남음, 다시 저장하면 0으로
//  - 장 본문이 바뀌면 그 위치를 가리키던 출처만 재검사(auto → 대기, 승인은 근거만 표시), 같은 장을 다시 보내면 대기열이 늘지 않음
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import { editionOfBook, SEED } from "../core/index.ts";
import { stage1, stage1Results } from "./helpers.ts";
import { newKey, serviceSkipReason, startService, type Service } from "./service-harness.ts";

const skip = serviceSkipReason();
let svc: Service;
const JS = newKey(); // jsbeob: 전부
const T = newKey(); // p4test: ingest,read,admin
const enc = encodeURIComponent;
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
/** 시험용 사용처에 보낼 출처: 1단계 출처 중 연결이 생기는 것 3편을 다른 키로 */
const P4_KEYS = 3;

interface Hook {
  path: string;
  headers: http.IncomingHttpHeaders;
  body: string;
}
const hooks: Hook[] = [];
let hookServer: http.Server;
let hookBase = "";

async function call(key: { key: string }, method: string, path: string, body?: unknown) {
  const once = () =>
    fetch(svc.base + path, {
      method,
      headers: { authorization: `Bearer ${key.key}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  // wrangler dev 가 쉬던 연결(keep-alive)을 닫았으면 한 번 더(보내기는 여러 번 해도 같은 결과)
  const r = await once().catch((e) => (e?.cause?.code === "UND_ERR_SOCKET" ? once() : Promise.reject(e)));
  const json = await r.json().catch(() => null);
  assert.equal(r.status, 200, `${method} ${path} → ${r.status} ${JSON.stringify(json)}`);
  return json;
}
const n = (sql: string) => Number(Object.values(svc.query(sql)[0] ?? { n: 0 })[0]);
const dirty = (tenant: string) => n(`SELECT COUNT(*) AS n FROM link_dirty WHERE tenant = '${tenant}'`);
const snapshot = (tenant: string) =>
  svc.query(`SELECT id, src_key, mention_key, tgt_type, tgt_id, tgt_anchor, tgt_anchor_end, origin, status, score, ambiguity FROM links WHERE tenant = '${tenant}' ORDER BY id`);

/** 대기열이 빌 때까지 깨운다(최대 max 번) — 깨어남 수 */
async function drain(max = 20): Promise<number> {
  for (let i = 1; i <= max; i++) {
    await svc.cron();
    if (dirty("jsbeob") + dirty("p4test") === 0) return i;
  }
  throw new Error("대기열이 안 빔");
}

function verify(h: Hook, keyHash: string): boolean {
  const sig = String(h.headers["x-link-engine-signature"] ?? "");
  const t = /(?:^|,)t=(\d+)/.exec(sig)?.[1];
  const v1 = [...sig.matchAll(/v1=([0-9a-f]{64})/g)].map((m) => m[1]);
  if (!t) return false;
  const want = createHmac("sha256", keyHash).update(`${t}.${h.body}`).digest("hex");
  return v1.includes(want);
}

describe("심야 실행기(로컬 wrangler dev --test-scheduled)", { skip: skip ?? false }, () => {
  before(async () => {
    hookServer = http.createServer((req, res) => {
      let body = "";
      req.on("data", (d) => (body += d));
      req.on("end", () => {
        hooks.push({ path: req.url ?? "", headers: req.headers, body });
        res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}');
      });
    });
    await new Promise<void>((r) => hookServer.listen(0, "127.0.0.1", () => r()));
    hookBase = `http://127.0.0.1:${(hookServer.address() as AddressInfo).port}`;

    svc = await startService({ name: "test-state-runner", args: ["--test-scheduled", "--var", "RUN_MAX_SOURCES:4"] });
    svc.sql(
      [
        `INSERT INTO link_tenants (tenant, name, config, webhook) VALUES ('p4test', '시험용 사용처', '{}', ${q(`${hookBase}/p4test`)});`,
        `UPDATE link_tenants SET webhook = ${q(`${hookBase}/jsbeob`)} WHERE tenant = 'jsbeob';`,
        `INSERT INTO link_api_keys (key_hash, tenant, scopes, label) VALUES (${q(JS.hash)}, 'jsbeob', 'ingest,read,review,export,admin,shared', 't');`,
        `INSERT INTO link_api_keys (key_hash, tenant, scopes, label) VALUES (${q(T.hash)}, 'p4test', 'ingest,read,admin', 't');`,
        // 리뷰 6: jsbeob 에 더 새 ingest 키가 4개 있어도 오래된 키(JS)로 서명을 확인할 수 있어야 한다
        ...[1, 2, 3, 4].map((i) => `INSERT INTO link_api_keys (key_hash, tenant, scopes, label, created_at) VALUES (${q(newKey().hash)}, 'jsbeob', 'ingest', 'newer${i}', '2099-01-0${i} 00:00:00');`),
      ].join("\n"),
    );
    // 공용 서재(1단계 책)
    for (const b of stage1().library) {
      const [w, e] = editionOfBook(SEED, b.title)!;
      for (const [seq, ch] of b.chapters.entries())
        await call(JS, "PUT", `/v1/works/${w.work}/editions/${enc(e.edition)}/chapters/${enc(ch.ref)}`, { title: ch.title, url: ch.url, seq, blocks: ch.blocks });
    }
  });
  after(async () => {
    await svc?.stop();
    hookServer?.close();
  });

  test("잠금 중이면 두 번째 실행은 바로 끝난다", async () => {
    const { sources } = stage1();
    for (const s of sources) await call(JS, "PUT", `/v1/sources/${enc(s.key)}`, { title: s.title, fragments: s.fragments });
    const mem = await stage1Results();
    const linked = sources.filter((s) => (mem.get(s.key.slice(s.key.indexOf(":") + 1))?.links.length ?? 0) > 0).slice(0, P4_KEYS);
    for (const s of linked) await call(T, "PUT", `/v1/sources/${enc(`note:${s.key}`)}`, { title: s.title, fragments: s.fragments });
    assert.equal(dirty("jsbeob"), sources.length);
    assert.equal(dirty("p4test"), P4_KEYS);

    svc.sql(`INSERT INTO link_lock (name, run_id, expires_at) VALUES ('cron', 7, datetime('now', '+5 minutes'));`);
    await svc.cron();
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_runs`), 0, "잠겨 있으면 실행 기록 없음");
    assert.equal(dirty("jsbeob"), sources.length);
    assert.equal(n(`SELECT run_id AS n FROM link_lock WHERE name = 'cron'`), 7, "남의 잠금을 풀지 않는다");
    // 만료된 잠금은 다음 깨어남이 가져간다
    svc.sql(`UPDATE link_lock SET expires_at = datetime('now', '-1 minutes') WHERE name = 'cron';`);
  });

  test("예산(출처 4)에서 멈추고 다음 깨어남에서 이어 간다 — 사용처 둘이 번갈아", async () => {
    const before = dirty("jsbeob") + dirty("p4test");
    await svc.cron();
    const runs = svc.query(`SELECT tenant, trigger, sources_scanned, errors, cpu_ms, queries, finished_at FROM link_runs ORDER BY id`);
    assert.deepEqual(runs.map((r) => [r.tenant, r.sources_scanned]).sort(), [["jsbeob", 2], ["p4test", 2]], JSON.stringify(runs));
    assert.ok(runs.every((r) => r.trigger === "cron" && r.finished_at && r.queries > 0));
    assert.equal(dirty("jsbeob") + dirty("p4test"), before - 4);
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_lock`), 0, "끝나면 잠금을 푼다");
    // 두 번째 깨어남: p4test 는 1편 남음 → jsbeob 3편
    await svc.cron();
    const r2 = svc.query(`SELECT tenant, sources_scanned FROM link_runs WHERE id > (SELECT MAX(id) - 2 FROM link_runs) ORDER BY tenant`);
    assert.deepEqual(r2.map((r) => [r.tenant, r.sources_scanned]), [["jsbeob", 3], ["p4test", 1]]);
    assert.equal(dirty("p4test"), 0);
    const wakes = await drain();
    assert.equal(wakes, Math.ceil((stage1().sources.length - 5) / 4));
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_lock`), 0);
  });

  test("다 돈 뒤 연결 = P1 결과, 사용량이 더해짐, 화면 연결이 바뀐 사용처에 서명한 알림", async () => {
    const mem = await stage1Results();
    const memLinks = [...mem.values()].reduce((s, x) => s + x.links.length, 0);
    assert.equal(n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND origin = 'engine'`), memLinks);
    const autos = [...mem.values()].reduce((s, x) => s + x.links.filter((l) => l.status === "auto").length, 0);
    assert.equal(n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND origin = 'engine' AND status = 'auto'`), autos);
    assert.equal(n(`SELECT SUM(links_auto + links_pending + links_unresolved) AS n FROM link_runs WHERE tenant = 'jsbeob'`), memLinks);
    assert.equal(n(`SELECT SUM(sources_scanned) AS n FROM link_runs WHERE tenant = 'jsbeob'`), stage1().sources.length);
    const u = svc.query(`SELECT SUM(chars_scanned) AS chars, SUM(links_created) AS links, SUM(cpu_ms) AS cpu, SUM(api_calls) AS calls FROM link_usage_daily WHERE tenant = 'jsbeob'`)[0];
    assert.equal(u.links, memLinks, "links_created = 만든 연결 수");
    assert.ok(u.chars > 1000, `chars_scanned ${u.chars}`);
    assert.ok(u.cpu > 0, `cpu_ms ${u.cpu}`);

    const js = hooks.filter((h) => h.path === "/jsbeob");
    const p4 = hooks.filter((h) => h.path === "/p4test");
    assert.ok(js.length >= 1 && p4.length >= 1, `알림 jsbeob ${js.length} p4test ${p4.length}`);
    assert.ok(js.every((h) => verify(h, JS.hash)), "jsbeob 알림 서명 = jsbeob 키 해시(더 새 키가 4개 있어도 — 리뷰 6)");
    assert.ok(js.every((h) => [...String(h.headers["x-link-engine-signature"]).matchAll(/v1=/g)].length === 5), "살아 있는 ingest 키마다 서명");
    assert.ok(p4.every((h) => verify(h, T.hash)) && !p4.some((h) => verify(h, JS.hash)), "p4test 알림은 p4test 키로만");
    const sent = new Set(js.flatMap((h) => JSON.parse(h.body).sources));
    const withAuto = [...mem.entries()].filter(([, r]) => r.links.some((l) => l.status === "auto")).map(([, r]) => r.srcKey);
    assert.deepEqual([...sent].sort(), [...withAuto].sort(), "자동 연결이 생긴 출처만 알림");
    assert.ok(js.every((h) => JSON.parse(h.body).tenant === "jsbeob"));
    assert.equal(js.length, n(`SELECT COUNT(DISTINCT run_id) AS n FROM links WHERE tenant = 'jsbeob' AND status = 'auto'`), "깨어남마다 한 번");
  });

  test("같은 입력 두 번 = 변화 없음(대기열에 다시 넣어 돌려도)", async () => {
    const before = snapshot("jsbeob");
    const hooksBefore = hooks.length;
    for (const s of stage1().sources) {
      const r = await call(JS, "PUT", `/v1/sources/${enc(s.key)}`, { title: s.title, fragments: s.fragments });
      assert.equal(r.queued, false);
    }
    assert.equal(dirty("jsbeob"), 0, "같은 글자는 대기열에 안 들어감");
    svc.sql(`INSERT INTO link_dirty (tenant, src_key, reason) SELECT tenant, src_key, 'manual' FROM link_sources WHERE tenant = 'jsbeob';`);
    await drain();
    assert.deepEqual(snapshot("jsbeob"), before);
    assert.equal(hooks.length, hooksBefore, "화면 연결이 안 바뀌면 알림 없음");
    assert.equal(n(`SELECT SUM(links_removed) AS n FROM link_runs WHERE tenant = 'jsbeob'`), 0);
  });

  test("사람 결정(human·editor·approved·rejected)을 보존하고, 승인된 언급은 다시 판정하지 않는다", async () => {
    // 출처 하나에서: 자동 하나 → 사람 승인, 대기 하나 → 거절. 편집진 연결 하나
    const auto = svc.query(`SELECT id, src_key, mention_key, fingerprint FROM links WHERE tenant = 'jsbeob' AND origin = 'engine' AND status = 'auto' ORDER BY id LIMIT 1`)[0];
    const pend = svc.query(`SELECT id, src_key, mention_key, fingerprint FROM links WHERE tenant = 'jsbeob' AND origin = 'engine' AND status = 'pending' ORDER BY id LIMIT 1`)[0];
    assert.ok(auto && pend, "자동·대기 연결이 있어야 함");
    svc.sql(
      [
        `UPDATE links SET origin = 'human', status = 'approved', reviewed_by = 'tester', updated_at = '2000-01-01 00:00:00' WHERE tenant = 'jsbeob' AND id = ${q(auto.id)};`,
        `UPDATE links SET origin = 'human', status = 'rejected', reviewed_by = 'tester', updated_at = '2000-01-01 00:00:00' WHERE tenant = 'jsbeob' AND id = ${q(pend.id)};`,
      ].join("\n"),
    );
    await call(JS, "POST", "/v1/links/editor", { src_key: auto.src_key, links: [{ block: "zz-editor", surface: "사람", tgt_type: "page", tgt_id: "article:x" }] });
    const keep = svc.query(`SELECT id, origin, status, updated_at, tgt_id FROM links WHERE tenant = 'jsbeob' AND origin <> 'engine' ORDER BY id`);
    svc.sql(`INSERT OR IGNORE INTO link_dirty (tenant, src_key, reason) VALUES ('jsbeob', ${q(auto.src_key)}, 'manual'), ('jsbeob', ${q(pend.src_key)}, 'manual');`);
    await drain();
    assert.deepEqual(svc.query(`SELECT id, origin, status, updated_at, tgt_id FROM links WHERE tenant = 'jsbeob' AND origin <> 'engine' ORDER BY id`), keep, "사람·편집진 행 그대로");
    assert.equal(n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND mention_key = ${q(auto.mention_key)} AND origin = 'engine'`), 0, "승인된 언급에 엔진 연결을 다시 안 만든다");
    assert.equal(n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND fingerprint = ${q(pend.fingerprint)} AND status <> 'rejected'`), 0, "거절 지문은 다시 안 나온다");
  });

  test("3번 실패하면 대기열에서 빠지고 link_runs.errors 에 남는다 — 다시 저장하면 0으로", async () => {
    const key = "note:broken";
    await call(T, "PUT", `/v1/sources/${enc(key)}`, { title: "깨진 글", fragments: [{ block: "b1", field: "text", text: "대순전경 1장 1절" }] });
    // 받아 둔 조각을 깨뜨린다(글자 대신 null) → 판정 중 오류
    svc.sql(`UPDATE link_sources SET fragments = '[{"block":"b1","field":"text","text":null}]' WHERE tenant = 'p4test' AND src_key = ${q(key)};`);
    const errs0 = n(`SELECT COALESCE(SUM(errors), 0) AS n FROM link_runs WHERE tenant = 'p4test'`);
    for (let i = 1; i <= 3; i++) {
      await svc.cron();
      assert.equal(n(`SELECT fail_count AS n FROM link_state WHERE tenant = 'p4test' AND src_key = ${q(key)}`), i);
      assert.equal(dirty("p4test"), i < 3 ? 1 : 0, `${i}번째 실패 뒤 대기열`);
    }
    assert.equal(n(`SELECT COALESCE(SUM(errors), 0) AS n FROM link_runs WHERE tenant = 'p4test'`) - errs0, 3);
    const note = svc.query(`SELECT note FROM link_runs WHERE tenant = 'p4test' AND errors > 0 ORDER BY id DESC LIMIT 1`)[0].note;
    assert.match(note, /note:broken/);
    assert.match(note, /3회 실패/);
    const runs = n(`SELECT COUNT(*) AS n FROM link_runs`);
    await svc.cron();
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_runs`), runs, "빠진 뒤엔 더 안 돈다(할 일 없음)");
    // 다시 저장(글자 바뀜) → 0으로, 대기열에
    const r = await call(T, "PUT", `/v1/sources/${enc(key)}`, { title: "깨진 글", fragments: [{ block: "b1", field: "text", text: "고친 글" }] });
    assert.equal(r.queued, true);
    assert.equal(n(`SELECT fail_count AS n FROM link_state WHERE tenant = 'p4test' AND src_key = ${q(key)}`), 0);
    await drain();
    assert.equal(n(`SELECT fail_count AS n FROM link_state WHERE tenant = 'p4test' AND src_key = ${q(key)}`), 0);
  });

  test("장 본문이 바뀌면 그 위치를 가리키던 출처만 재검사 — auto 는 대기로, 승인은 근거만 표시", async () => {
    // 같은 장을 그대로 다시 보내면 대기열이 늘지 않는다
    const lib = stage1().library;
    const putCh = async (bookTitle: string, ch: (typeof lib)[number]["chapters"][number], seq: number) => {
      const [w, e] = editionOfBook(SEED, bookTitle)!;
      return call(JS, "PUT", `/v1/works/${w.work}/editions/${enc(e.edition)}/chapters/${enc(ch.ref)}`, { title: ch.title, url: ch.url, seq, blocks: ch.blocks });
    };
    // 인용 상자(글자 대조)로 자동 연결된 단일 위치 하나
    const a = svc.query(
      `SELECT id, src_key, tgt_id, tgt_chapter, mention_key FROM links WHERE tenant = 'jsbeob' AND origin = 'engine' AND status = 'auto' AND tgt_type = 'locus'
         AND src_field = 'source' AND tgt_id NOT LIKE '%-%' ORDER BY id LIMIT 1`,
    )[0];
    assert.ok(a, "인용 상자 자동 연결");
    const book = lib.find((b) => b.chapters.some((c) => c.ref === a.tgt_chapter))!;
    const seq = book.chapters.findIndex((c) => c.ref === a.tgt_chapter);
    const ch = book.chapters[seq];
    assert.equal((await putCh(book.title, ch, seq)).changed, 0);
    assert.equal(dirty("jsbeob"), 0, "같은 장 → 재검사 없음");

    // 같은 절을 가리키는 사람 승인 연결(다른 출처) 하나 — 근거에만 표시되고 그대로여야 한다
    svc.sql(
      `INSERT INTO links (tenant, id, matcher, src_key, src_block, src_field, surface, tgt_type, tgt_id, tgt_chapter, origin, status, mention_key, fingerprint, engine_ver, evidence)
       VALUES ('jsbeob', 'human-ok-1', 'cite', 'article:human-x', 'b1', 'text', '사람', 'locus', ${q(a.tgt_id)}, ${q(a.tgt_chapter)}, 'human', 'approved', 'mk-human-x', 'fp-human-x', 'human', '{"note":"사람"}');`,
    );
    // 가리키던 절의 글자를 완전히 바꾼다
    const loc = svc.query(`SELECT block_id FROM link_loci WHERE tenant = 'shared' AND locus = ${q(a.tgt_id)}`)[0];
    const blocks = ch.blocks.map((b) =>
      b.id === loc.block_id ? { ...b, sents: b.sents.map(([an]: [string, string], i: number) => [an, i === 0 ? "전혀 다른 문장으로 고쳐 쓴 본문이다." : "다른 글자."]) } : b,
    );
    const r = await putCh(book.title, { ...ch, blocks }, seq);
    assert.ok(r.changed >= 1);
    const q1 = svc.query(`SELECT src_key, reason FROM link_dirty WHERE tenant = 'jsbeob'`);
    assert.ok(q1.some((x) => x.src_key === a.src_key && x.reason === "loci"), JSON.stringify(q1));
    const ev = svc.query(`SELECT evidence, status, origin FROM links WHERE tenant = 'jsbeob' AND id = 'human-ok-1'`)[0];
    assert.deepEqual([ev.status, ev.origin], ["approved", "human"]);
    assert.ok(JSON.parse(ev.evidence).loci_changed, `승인 연결 근거에 표시 ${ev.evidence}`);
    assert.equal(JSON.parse(ev.evidence).note, "사람", "근거의 다른 칸은 그대로");
    await drain();
    const now = svc.query(`SELECT status, ambiguity, evidence FROM links WHERE tenant = 'jsbeob' AND mention_key = ${q(a.mention_key)} AND origin = 'engine'`);
    assert.ok(now.length >= 1 && now.every((x) => x.status !== "auto"), `바뀐 절의 자동 연결은 자동으로 안 남음 ${JSON.stringify(now.map((x) => x.status))}`);
    const pend = now.filter((x) => x.status === "pending");
    assert.ok(pend.every((x) => JSON.parse(x.evidence).reason.includes("도서 본문이 바뀜")), JSON.stringify(pend.map((x) => JSON.parse(x.evidence).reason)));
    assert.equal(n(`SELECT COUNT(*) AS n FROM links WHERE id = 'human-ok-1' AND status = 'approved' AND origin = 'human'`), 1, "승인은 그대로");
    // 되돌려 둔다
    await putCh(book.title, ch, seq);
    await drain();
  });

  test("리뷰 2: 쓰기(batch)에서 난 오류도 실패 수에 들어가고, 같은 깨어남의 다른 출처·기록·사용량은 계속", async () => {
    const bad = "note:writefail";
    const good = "note:after-writefail";
    svc.sql(`CREATE TRIGGER t_writefail BEFORE INSERT ON links WHEN NEW.src_key = '${bad}' BEGIN SELECT RAISE(ABORT, 'boom'); END;`);
    await call(T, "PUT", `/v1/sources/${enc(bad)}`, { title: "쓰기 실패", fragments: [{ block: "b1", field: "text", text: "어떤 글(화은당실기 7장 2절)." }] });
    await call(T, "PUT", `/v1/sources/${enc(good)}`, { title: "뒤 글", fragments: [{ block: "b1", field: "text", text: "보통 글" }] });
    const runs0 = n(`SELECT COUNT(*) AS n FROM link_runs WHERE tenant = 'p4test'`);
    await svc.cron();
    assert.equal(n(`SELECT fail_count AS n FROM link_state WHERE tenant = 'p4test' AND src_key = '${bad}'`), 1);
    assert.match(svc.query(`SELECT last_error FROM link_state WHERE tenant = 'p4test' AND src_key = '${bad}'`)[0].last_error, /boom/);
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_dirty WHERE tenant = 'p4test' AND src_key = '${good}'`), 0, "뒤 출처도 처리됨");
    const run = svc.query(`SELECT errors, sources_scanned, finished_at FROM link_runs WHERE tenant = 'p4test' ORDER BY id DESC LIMIT 1`)[0];
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_runs WHERE tenant = 'p4test'`), runs0 + 1);
    assert.deepEqual([run.errors, run.sources_scanned, !!run.finished_at], [1, 1, true], "실행 기록 마무리됨");
    await svc.cron();
    await svc.cron();
    assert.equal(n(`SELECT fail_count AS n FROM link_state WHERE tenant = 'p4test' AND src_key = '${bad}'`), 3);
    assert.equal(dirty("p4test"), 0, "3번이면 대기열에서 빠짐");
    svc.sql(`DROP TRIGGER t_writefail;`);
  });

  test("리뷰 3: 처리하는 동안 다시 저장되면 그 대기는 남고, link_state 에는 처리한(읽은) 글자 해시", async () => {
    const key = "note:race";
    await call(T, "PUT", `/v1/sources/${enc(key)}`, { title: "경쟁", fragments: [{ block: "b1", field: "text", text: "처음 글자" }] });
    const oldHash = svc.query(`SELECT blocks_hash FROM link_sources WHERE tenant = 'p4test' AND src_key = '${key}'`)[0].blocks_hash;
    // 실행기가 link_state 를 쓰는 순간(= 같은 batch 의 대기열 지우기 직전)에 '다시 저장'이 끼어든 것처럼
    svc.sql(
      `CREATE TRIGGER t_race AFTER INSERT ON link_state WHEN NEW.src_key = '${key}' BEGIN
         UPDATE link_sources SET blocks_hash = 'new-hash', fragments = '[{"block":"b1","field":"text","text":"새 글자"}]' WHERE tenant = 'p4test' AND src_key = '${key}';
         UPDATE link_dirty SET reason = 'saved', queued_at = strftime('%Y-%m-%d %H:%M:%f', 'now', '+1 second') WHERE tenant = 'p4test' AND src_key = '${key}';
       END;`,
    );
    await svc.cron();
    svc.sql(`DROP TRIGGER t_race;`);
    assert.equal(svc.query(`SELECT blocks_hash FROM link_state WHERE tenant = 'p4test' AND src_key = '${key}'`)[0].blocks_hash, oldHash, "처리한 것은 옛 글자");
    assert.equal(n(`SELECT COUNT(*) AS n FROM link_dirty WHERE tenant = 'p4test' AND src_key = '${key}'`), 1, "새 저장의 대기는 남음");
    await drain();
    assert.equal(svc.query(`SELECT blocks_hash FROM link_state WHERE tenant = 'p4test' AND src_key = '${key}'`)[0].blocks_hash, "new-hash", "다음 깨어남에 새 글자 처리");
  });

  test("리뷰 5: 되돌린(reverted) 연결은 다시 만들지 않고, 알림·links_created·자동 수에 안 들어간다", async () => {
    const a = svc.query(`SELECT id, src_key, mention_key FROM links WHERE tenant = 'jsbeob' AND origin = 'engine' AND status = 'auto' ORDER BY id LIMIT 1`)[0];
    assert.ok(a);
    const others = n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND src_key = ${q(a.src_key)} AND origin = 'engine' AND status = 'auto' AND id <> ${q(a.id)}`);
    svc.sql(`UPDATE links SET status = 'reverted' WHERE tenant = 'jsbeob' AND id = ${q(a.id)};
             INSERT OR IGNORE INTO link_dirty (tenant, src_key, reason) VALUES ('jsbeob', ${q(a.src_key)}, 'manual');`);
    const hooks0 = hooks.length;
    const created0 = n(`SELECT COALESCE(SUM(links_created), 0) AS n FROM link_usage_daily WHERE tenant = 'jsbeob'`);
    await drain();
    assert.equal(n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND mention_key = ${q(a.mention_key)}`), 1, "되돌린 행만 남음");
    assert.equal(n(`SELECT status = 'reverted' AS n FROM links WHERE id = ${q(a.id)}`), 1);
    assert.equal(hooks.length, hooks0, "알림 없음");
    assert.equal(n(`SELECT COALESCE(SUM(links_created), 0) AS n FROM link_usage_daily WHERE tenant = 'jsbeob'`), created0);
    assert.equal(n(`SELECT links_auto AS n FROM link_runs WHERE tenant = 'jsbeob' ORDER BY id DESC LIMIT 1`), others, "자동 수 = 되돌린 것 빼고");
  });
});
