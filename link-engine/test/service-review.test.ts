// P5 검토 API 시험(설계 6.3, 8장 P5): 로컬 wrangler dev --test-scheduled 로
//  - 대기·자동 연결 목록(출처별 묶음, 문단 글자 + mark, 후보 위치 이름·절 본문), 대기 수
//  - 승인: 그 후보만 human/approved, 같은 언급의 다른 후보는 거절. 다음 실행이 바꾸지 않음(사람 결정 보존)
//  - 거절(대기·자동): 거절한 지문이 다음 실행에서 다시 안 나옴
//  - 권한(review 없으면 403), 대기 아닌 연결 승인은 409, 사용량 links_reviewed, 날짜별 통계
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { editionOfBook, SEED } from "../core/index.ts";
import { contextAround, locusName, sentenceSpans, verseExcerpt } from "../service/src/api/review.ts";
import { stage1 } from "./helpers.ts";
import { newKey, serviceSkipReason, startService, type Service } from "./service-harness.ts";

describe("검토 화면용 글자 자르기", () => {
  test("문장 경계·언급 앞뒤 한 문장", () => {
    const t = "첫 문장이다. 둘째 문장이다. 셋째에 대순전경 1장 7절이 있다. 넷째 문장. 다섯째.";
    assert.equal(sentenceSpans(t).length, 5);
    const at = t.indexOf("대순전경 1장 7절");
    const c = contextAround(t, at, at + "대순전경 1장 7절".length);
    assert.equal(c.text, "… 둘째 문장이다. 셋째에 대순전경 1장 7절이 있다. 넷째 문장. …");
    assert.equal(c.text.slice(c.mark[0], c.mark[1]), "대순전경 1장 7절");
    const s = contextAround("대순전경 2장 3절", 0, 4);
    assert.deepEqual([s.text, s.mark], ["대순전경 2장 3절", [0, 4]]);
  });
  test("긴 절은 인용과 겹치는 문장 중심으로 자른다", () => {
    const sents = Array.from({ length: 12 }, (_, i) => `${i + 1}번째 문장은 아무 상관 없는 이야기를 길게 늘어놓는다.`);
    sents[7] = "상제께서 천지공사를 행하시니라.";
    const x = verseExcerpt(sents, "상제께서 천지공사를 행하시니라", 120);
    assert.ok(x.includes("상제께서 천지공사를 행하시니라."), x);
    assert.ok(x.startsWith("… ") && x.endsWith(" …"), x);
    assert.ok(x.length <= 126, String(x.length));
    assert.equal(verseExcerpt(["짧은 절."], "x"), "짧은 절.");
  });
  test("위치 이름", () => {
    const daesoon = SEED.works.find((w) => w.work === "daesoon")!;
    const cheonji = SEED.works.find((w) => w.work === "cheonji")!;
    assert.equal(locusName("daesoon@6:1.7", daesoon, null), "대순전경 1장 7절");
    assert.equal(locusName("daesoon@6:7.22-26", daesoon, null), "대순전경 7장 22~26절");
    assert.equal(locusName("daesoon@1:3.4", daesoon, null), "대순전경 초판(1929) 3장 4절");
    assert.equal(locusName("cheonji@-:2.3.10", cheonji, null), "천지개벽경 2편 3장 10절");
  });
});

const skip = serviceSkipReason();
let svc: Service;
const JS = newKey(); // jsbeob: ingest,read,review,admin,shared
const NR = newKey(); // jsbeob: review 없음
const enc = encodeURIComponent;
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

async function call(key: { key: string }, method: string, path: string, body?: unknown, want = 200) {
  const once = () =>
    fetch(svc.base + path, {
      method,
      headers: { authorization: `Bearer ${key.key}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const r = await once().catch((e) => (e?.cause?.code === "UND_ERR_SOCKET" ? once() : Promise.reject(e)));
  const json = await r.json().catch(() => null);
  assert.equal(r.status, want, `${method} ${path} → ${r.status} ${JSON.stringify(json)}`);
  return json;
}
const n = (sql: string) => Number(Object.values(svc.query(sql)[0] ?? { n: 0 })[0]);
const dirty = () => n(`SELECT COUNT(*) AS n FROM link_dirty WHERE tenant = 'jsbeob'`);
async function drain(max = 30) {
  for (let i = 0; i < max; i++) {
    await svc.cron();
    if (dirty() === 0) return;
  }
  throw new Error("대기열이 안 빔");
}
/** 출처를 다시 대기열에 넣고 심야 실행 */
async function rerun(...keys: string[]) {
  svc.sql(keys.map((k) => `INSERT OR IGNORE INTO link_dirty (tenant, src_key, reason) VALUES ('jsbeob', ${q(k)}, 'manual');`).join("\n"));
  await drain();
}

describe("검토 API(로컬 wrangler dev --test-scheduled)", { skip: skip ?? false }, () => {
  before(async () => {
    svc = await startService({ name: "test-state-review", args: ["--test-scheduled"] });
    svc.sql(
      [
        `INSERT INTO link_api_keys (key_hash, tenant, scopes, label) VALUES (${q(JS.hash)}, 'jsbeob', 'ingest,read,review,admin,shared', 't');`,
        `INSERT INTO link_api_keys (key_hash, tenant, scopes, label) VALUES (${q(NR.hash)}, 'jsbeob', 'ingest,read', 'no-review');`,
        `UPDATE link_tenants SET webhook = NULL;`,
      ].join("\n"),
    );
    for (const b of stage1().library) {
      const [w, e] = editionOfBook(SEED, b.title)!;
      for (const [seq, ch] of b.chapters.entries())
        await call(JS, "PUT", `/v1/works/${w.work}/editions/${enc(e.edition)}/chapters/${enc(ch.ref)}`, { title: ch.title, url: ch.url, seq, blocks: ch.blocks });
    }
    for (const s of stage1().sources) await call(JS, "PUT", `/v1/sources/${enc(s.key)}`, { title: s.title, fragments: s.fragments });
    await drain();
  });
  after(async () => {
    await svc?.stop();
  });

  test("권한: review 없는 키는 403", async () => {
    await call(NR, "GET", "/v1/review", undefined, 403);
    await call(NR, "GET", "/v1/review/count", undefined, 403);
  });

  test("대기 목록: 출처별 묶음, mark = 언급 글자, 후보마다 위치 이름·절 본문, 대기 수 = 언급 수", async () => {
    const r = await call(JS, "GET", "/v1/review?status=pending&limit=200");
    const want = n(`SELECT COUNT(DISTINCT mention_key) AS n FROM links WHERE tenant = 'jsbeob' AND status = 'pending'`);
    assert.ok(want > 0, "1단계 자료에 대기가 있어야 함");
    assert.equal(r.mentions, want);
    assert.equal((await call(JS, "GET", "/v1/review/count")).pending, want);
    const ms = r.sources.flatMap((g: any) => g.mentions);
    assert.equal(ms.length, want);
    assert.equal(new Set(r.sources.map((g: any) => g.src_key)).size, r.sources.length, "출처마다 한 묶음");
    for (const g of r.sources) assert.ok(g.title, `제목 ${g.src_key}`);
    for (const m of ms) {
      assert.equal(m.context.slice(m.mark[0], m.mark[1]), m.surface, `mark ${JSON.stringify(m)}`);
      assert.match(m.ambiguity, /^A[1-8]$/);
      assert.ok(m.candidates.length >= 1);
      for (const c of m.candidates) {
        assert.ok(c.name && !c.name.includes("@"), `위치 이름 ${c.name}`);
        assert.ok(c.text.length > 0 && c.text.length <= 260, `절 본문 ${c.name}: ${c.text}`);
      }
      if (m.field === "source") assert.ok(m.quote, "인용 상자 출처 줄이면 인용문도");
    }
    assert.ok(ms.some((m: any) => /장 \d+(~\d+)?절$/.test(m.candidates[0].name)), ms.map((m: any) => m.candidates[0].name).join(","));
  });

  test("자동 연결 목록: 최근 것, 후보 하나·꼬리표 없음", async () => {
    const r = await call(JS, "GET", "/v1/review?status=auto&limit=5");
    const ms = r.sources.flatMap((g: any) => g.mentions);
    assert.ok(ms.length >= 1 && ms.length <= 5);
    for (const m of ms) {
      assert.equal(m.ambiguity, null);
      assert.equal(m.candidates.length, 1);
      assert.ok(m.candidates[0].text);
    }
  });

  test("승인: 그 후보만 human/approved, 같은 언급 다른 후보는 거절 — 다음 실행이 안 바꿈", async () => {
    // 후보가 둘 이상인 언급이 있으면 그것을, 없으면 시험용으로 후보 하나를 복제해 둘로 만든다
    let mk = svc.query(`SELECT mention_key FROM links WHERE tenant = 'jsbeob' AND status = 'pending' GROUP BY mention_key HAVING COUNT(*) >= 2 LIMIT 1`)[0]?.mention_key;
    if (!mk) {
      const p = svc.query(`SELECT * FROM links WHERE tenant = 'jsbeob' AND status = 'pending' AND tgt_type = 'locus' ORDER BY id LIMIT 1`)[0];
      mk = p.mention_key;
      svc.sql(
        `INSERT INTO links (tenant, id, matcher, src_key, src_block, src_field, surface, occurrence, start_at, end_at, tgt_type, tgt_id, tgt_chapter, tgt_anchor, tgt_anchor_end,
           score, evidence, ambiguity, origin, status, mention_key, fingerprint, engine_ver)
         SELECT tenant, 'second-cand', matcher, src_key, src_block, src_field, surface, occurrence, start_at, end_at, tgt_type,
           (SELECT locus FROM link_loci WHERE tenant = 'shared' AND locus <> ${q(p.tgt_id)} AND level = 'verse' AND chapter_ref = ${q(p.tgt_chapter)} LIMIT 1),
           tgt_chapter, tgt_anchor, tgt_anchor_end, score, evidence, ambiguity, origin, status, mention_key, 'fp-second', engine_ver
           FROM links WHERE tenant = 'jsbeob' AND id = ${q(p.id)};`,
      );
    }
    const cands = svc.query(`SELECT id, src_key FROM links WHERE tenant = 'jsbeob' AND mention_key = ${q(mk)} AND status = 'pending' ORDER BY id`);
    assert.ok(cands.length >= 2);
    const list = await call(JS, "GET", "/v1/review?status=pending&limit=200");
    const m = list.sources.flatMap((g: any) => g.mentions).find((x: any) => x.mention_key === mk);
    assert.equal(m.candidates.length, cands.length, "후보 둘이 한 언급에");
    const before = (await call(JS, "GET", "/v1/review/count")).pending;

    const r = await call(JS, "POST", `/v1/links/${enc(cands[0].id)}/approve`, { by: "u-admin-1" });
    assert.deepEqual([r.ok, r.changed, r.src_key, r.pending], [true, true, cands[0].src_key, before - 1]);
    const rows = svc.query(`SELECT id, origin, status, reviewed_by FROM links WHERE tenant = 'jsbeob' AND mention_key = ${q(mk)} ORDER BY id`);
    for (const x of rows) {
      if (x.id === cands[0].id) assert.deepEqual([x.origin, x.status, x.reviewed_by], ["human", "approved", "u-admin-1"]);
      else assert.deepEqual([x.status, x.reviewed_by], ["rejected", "u-admin-1"]);
    }
    await call(JS, "POST", `/v1/links/${enc(cands[0].id)}/approve`, { by: "u-admin-1" }, 409);
    await call(JS, "POST", `/v1/links/${enc(cands[1].id)}/approve`, { by: "u-admin-1" }, 409);
    await call(JS, "POST", `/v1/links/nope/approve`, { by: "u" }, 404);
    await call(JS, "POST", `/v1/links/${enc(cands[0].id)}/approve`, {}, 400);

    await rerun(cands[0].src_key);
    assert.deepEqual(svc.query(`SELECT id, origin, status, reviewed_by FROM links WHERE tenant = 'jsbeob' AND mention_key = ${q(mk)} ORDER BY id`), rows, "사람 결정 보존");
    assert.equal((await call(JS, "GET", "/v1/review/count")).pending, before - 1);
  });

  test("거절(대기): 언급의 후보 모두 거절 — 다음 실행에서 다시 안 나옴", async () => {
    const p = svc.query(`SELECT mention_key, src_key FROM links WHERE tenant = 'jsbeob' AND status = 'pending' ORDER BY id LIMIT 1`)[0];
    const fps = svc.query(`SELECT fingerprint FROM links WHERE tenant = 'jsbeob' AND mention_key = ${q(p.mention_key)}`).map((x) => x.fingerprint);
    const before = (await call(JS, "GET", "/v1/review/count")).pending;
    const r = await call(JS, "POST", `/v1/mentions/${enc(p.mention_key)}/reject`, { by: "u-admin-2" });
    assert.deepEqual([r.ok, r.changed, r.pending], [true, false, before - 1]);
    assert.equal(r.rejected, fps.length);
    await call(JS, "POST", `/v1/mentions/${enc(p.mention_key)}/reject`, { by: "u-admin-2" }, 404);
    await rerun(p.src_key);
    assert.equal(n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND fingerprint IN (${fps.map(q).join(",")}) AND status <> 'rejected'`), 0, "거절 지문은 다시 안 나온다");
    const list = await call(JS, "GET", "/v1/review?status=pending&limit=200");
    assert.ok(!list.sources.flatMap((g: any) => g.mentions).some((m: any) => m.mention_key === p.mention_key));
    assert.equal((await call(JS, "GET", "/v1/review/count")).pending, before - 1);
  });

  test("거절(자동 연결 되돌리기): 화면 연결에서 빠지고 다음 실행에서 다시 안 나옴", async () => {
    const a = svc.query(`SELECT mention_key, src_key, fingerprint FROM links WHERE tenant = 'jsbeob' AND status = 'auto' ORDER BY id LIMIT 1`)[0];
    const shown = async () => (await call(JS, "GET", `/v1/sources/${enc(a.src_key)}/links`)).links.length;
    const before = await shown();
    const r = await call(JS, "POST", `/v1/mentions/${enc(a.mention_key)}/reject`, { by: "u-admin-3" });
    assert.equal(r.changed, true, "화면 연결이 바뀜 → jsbeob 이 캐시를 지운다");
    assert.equal(await shown(), before - 1);
    await rerun(a.src_key);
    assert.equal(n(`SELECT COUNT(*) AS n FROM links WHERE tenant = 'jsbeob' AND fingerprint = ${q(a.fingerprint)} AND status <> 'rejected'`), 0);
    assert.equal(await shown(), before - 1);
  });

  test("사용량 links_reviewed, 날짜별 통계(자동·승인·대기·못 찾음·오류)", async () => {
    assert.ok(n(`SELECT SUM(links_reviewed) AS n FROM link_usage_daily WHERE tenant = 'jsbeob'`) >= 3);
    const st = await call(JS, "GET", "/v1/stats");
    assert.ok(st.days.length >= 1);
    const today = st.days[0];
    assert.deepEqual(Object.keys(today).sort(), ["approved", "auto", "day", "errors", "pending", "unresolved"]);
    assert.ok(today.auto > 0 && today.pending > 0, JSON.stringify(today));
    assert.equal(today.approved, 1);
    assert.equal(
      today.auto,
      n(`SELECT SUM(links_auto) AS n FROM link_runs WHERE tenant = 'jsbeob' AND date(started_at, '+9 hours') = ${q(today.day)}`),
    );
    await call(JS, "GET", "/v1/stats?from=2026-1-1", undefined, 400);
    assert.deepEqual((await call(JS, "GET", "/v1/stats?from=2000-01-01&to=2000-01-31")).days, []);
  });
});
