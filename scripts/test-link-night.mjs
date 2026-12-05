#!/usr/bin/env node
// 자료 연결 엔진(모악아카이브) P4 — jsbeob 쪽 심야 시험(설계 docs/design/link-engine.md 8장 P4).
//
//   pnpm link:setup:local && pnpm db:local:migrate   # 엔진 D1(알림 주소 0003 포함)·jsbeob D1(link_engine_push) 준비
//   pnpm dev                                          # API(--test-scheduled) + 사이트 + 엔진
//   pnpm test:link-night
//
// 하는 일
//   1. 첫 전체 보내기: 로컬 jsbeob D1 의 완료 표시(link_engine_push 'full')를 지우고 01:40·01:48·01:56 cron 을 차례로 불러
//      여러 번 깨어남에 나눠 전부 보내는지, 끝나면 완료 표시, 그 뒤 cron 은 다시 안 보내는지
//   2. 엔진에 모든 대상(서재 장·장 아닌 글·장소·게시글)이 들어갔는지
//   3. 위키 표시: 인물 '화은당'은 같은 이름의 장소(건물)로 이어지지 않고, 장소 대상은 그대로 이어지는지
//   4. 엔진 알림 받기(POST /api/link-engine/changed): 맞는 서명만 받는지
// 시험용으로 만든 글·장소는 끝에 지운다(jsbeob D1·엔진 D1). 완료 표시는 시험이 끝난 상태(완료)로 남는다.
import { execFileSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { devEnv, repoRoot as root } from "./dev-ports.mjs";

const { ports, env } = devEnv(root);
const API = `http://localhost:${ports.api}`;
const ENGINE = `http://localhost:${ports.api + 2000}`;
const wrangler = path.join(root, "node_modules/.bin/wrangler");
const PER_WAKE = 120; // link/sync.ts FULL_PER_WAKE
const CRONS = ["40 16 * * *", "48 16 * * *", "56 16 * * *"];

let failed = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) failed++;
};
function d1(sql, { engine = false, file = null } = {}) {
  const args = engine
    ? ["d1", "execute", "link-engine-db", "-c", "link-engine/service/wrangler.toml", "--local", "--json"]
    : ["d1", "execute", "jsbeob-db", "-c", "jsbeob-api/wrangler.toml", "--local", "--json"];
  if (file) args.push("--file", file);
  else args.push("--command", sql);
  const out = execFileSync(wrangler, args, { cwd: root, env: { ...env, CI: "1" }, encoding: "utf8", maxBuffer: 64 << 20 });
  const i = out.indexOf("[");
  return i >= 0 ? JSON.parse(out.slice(i))[0]?.results ?? [] : [];
}
const q = (v) => (v == null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
/** wrangler dev 가 쉬던 연결(keep-alive)을 닫았으면 한 번 더 */
const req = (u, o) => fetch(u, o).catch((e) => (e?.cause?.code === "UND_ERR_SOCKET" ? fetch(u, o) : Promise.reject(e)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = () => d1("SELECT * FROM link_engine_push WHERE name='full'")[0] ?? null;

function devVar(name) {
  const f = path.join(root, "jsbeob-api/.dev.vars");
  const m = new RegExp(`^${name}\\s*=\\s*"?([^"\\n]*)"?`, "m").exec(fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "");
  return m?.[1] ?? null;
}

/** cron 한 번 부르고 상태 행의 wakes 가 늘 때까지 기다린다(waitUntil 로 돌아서) */
async function wake(cron, prevWakes) {
  const r = await req(`${API}/__scheduled?cron=${encodeURIComponent(cron)}`);
  if (!r.ok) throw new Error(`/__scheduled ${r.status} — API 가 --test-scheduled 로 떠 있어야 합니다(pnpm dev)`);
  for (let i = 0; i < 240; i++) {
    const st = state();
    if (st && st.wakes > prevWakes) return st;
    await sleep(500);
  }
  throw new Error(`cron ${cron} 뒤 진행 상태가 안 바뀜`);
}

// 시험용 대상
const T = { place: "p4-test-place-0001", building: "p4-test-hwaeundang-0001", article: "p4-test-wiki-article-0001" };
const created = [];
function fixtures() {
  const hasBuilding = d1("SELECT id FROM places WHERE name='화은당' AND status='published'").length > 0;
  if (!hasBuilding) {
    d1(`INSERT INTO places (id, slug, kind, name, status, body_blocks) VALUES (${q(T.building)}, 'p4-test-hwaeundang', 'landmark', '화은당', 'published', '[]')`);
    created.push(["places", T.building]);
  }
  d1(`INSERT INTO places (id, slug, kind, name, status, body_blocks) VALUES (${q(T.place)}, 'p4-test-place', 'landmark', 'P4시험장소', 'published', '[]')`);
  created.push(["places", T.place]);
  const blocks = [
    { id: "v1", type: "verse", label: "1절", lines: [{ a: "1-1", t: "[[화은당|화은당선사님]]께서 [[P4시험장소]]에 이르시니 [[강순임]]이라 하였다." }] }
  ];
  d1(`INSERT INTO articles (id, section, kind, slug, title, status, published_at, body_blocks) VALUES (${q(T.article)}, 'about', 'overview', 'p4-test-wiki', 'P4 위키 시험', 'published', datetime('now'), ${q(JSON.stringify(blocks))})`);
  created.push(["articles", T.article]);
}
function cleanup() {
  for (const [t, id] of created) d1(`DELETE FROM ${t} WHERE id=${q(id)}`);
  for (const [t, id] of created) {
    const k = `${t === "articles" ? "article" : "place"}:${id}`;
    for (const tb of ["links", "link_sources", "link_state", "link_dirty"]) d1(`DELETE FROM ${tb} WHERE tenant='jsbeob' AND src_key=${q(k)}`, { engine: true });
  }
}

/** changedItems(since=null) 와 같은 목록(link/sync.ts) */
function expectedKeys() {
  const priv = "SELECT key FROM boards WHERE read_scope='own' OR read_level >= 0 OR status <> 'active' OR json_extract(options, '$.private_posts') = 1";
  return d1(
    `SELECT 'article:' || id AS k FROM articles UNION ALL SELECT 'place:' || id FROM places
     UNION ALL SELECT 'post:' || id FROM posts WHERE status <> 'deleted' AND body_blocks IS NOT NULL AND board NOT IN (${priv})`
  ).map((r) => r.k);
}

async function main() {
  const up = await req(`${API}/api/content/articles?section=about`).then((r) => r.ok).catch(() => false);
  const eng = await req(`${ENGINE}/v1/ping`).then((r) => r.ok).catch(() => false);
  if (!up || !eng) {
    console.error(`API(${API})·엔진(${ENGINE})이 떠 있어야 합니다 — pnpm link:setup:local 뒤 pnpm dev`);
    process.exit(2);
  }
  d1(null, { file: "jsbeob-api/migrations/2026-12-05-link-engine-push.sql" });
  fixtures();
  try {
    await fullPush();
    wiki();
    await hook();
  } finally {
    cleanup();
  }
  console.log(failed ? `\n실패 ${failed}건` : "\n모두 통과");
  process.exit(failed ? 1 : 0);
}

async function fullPush() {
  d1("DELETE FROM link_engine_push WHERE name='full'");
  const want = expectedKeys();
  let st = { wakes: 0 };
  const per = [];
  for (let i = 0; i < 12; i++) {
    const prev = st.sent ?? 0;
    st = await wake(CRONS[i % CRONS.length], st.wakes);
    per.push(st.sent - prev);
    if (st.done_at) break;
  }
  ok(!!st.done_at, `첫 전체 보내기 완료 표시 (깨어남 ${st.wakes}번, 깨어남마다 ${per.join("·")}개, 전체 ${st.total})`);
  ok(st.total === want.length, `전체 = changedItems(since=null) ${want.length}개 (${st.total})`);
  ok(st.sent + st.failed === st.total && st.failed === 0, `보냄 ${st.sent} 실패 ${st.failed}`);
  ok(st.total <= PER_WAKE || st.wakes >= 2, `한 번 깨어남 ${PER_WAKE}개씩 나눠 보냄(${st.total}개 → ${st.wakes}번)`);
  ok(per.every((n) => n <= PER_WAKE), `깨어남마다 ${PER_WAKE}개 이하`);
  // 엔진에 모든 대상이 들어갔나
  const inEngine = new Set(d1("SELECT src_key AS k FROM link_sources WHERE tenant='jsbeob'", { engine: true }).map((r) => r.k));
  const miss = want.filter((k) => !inEngine.has(k));
  ok(miss.length === 0, `엔진 link_sources 에 모든 대상 ${want.length}개${miss.length ? ` (없음 ${miss.length}: ${miss.slice(0, 3).join(", ")})` : ""}`);
  // 끝난 뒤 cron 은 다시 안 보낸다(01:48·01:56 — 01:40 은 48시간 다시 보내기만)
  const before = state();
  await req(`${API}/__scheduled?cron=${encodeURIComponent(CRONS[1])}`);
  await req(`${API}/__scheduled?cron=${encodeURIComponent(CRONS[2])}`);
  await sleep(4000);
  const after = state();
  ok(after.wakes === before.wakes && after.sent === before.sent && after.updated_at === before.updated_at, `완료 뒤 01:48·01:56 은 다시 안 보냄 (wakes ${before.wakes} → ${after.wakes})`);
}

function wiki() {
  const links = d1(`SELECT surface, tgt_id FROM links WHERE tenant='jsbeob' AND matcher='wiki' AND src_key=${q(`article:${T.article}`)}`, { engine: true });
  const hw = links.filter((l) => l.surface.includes("화은당"));
  ok(hw.length === 0, `위키 '화은당선사님'(인물)이 건물 '화은당'으로 이어지지 않음 ${JSON.stringify(hw)}`);
  ok(links.some((l) => l.surface === "P4시험장소" && l.tgt_id === `place:${T.place}`), `장소 대상 'P4시험장소' 는 장소로 이어짐 ${JSON.stringify(links)}`);
}

async function hook() {
  const key = devVar("LINK_ENGINE_KEY");
  if (!key) {
    ok(false, "jsbeob-api/.dev.vars 에 LINK_ENGINE_KEY 가 없음");
    return;
  }
  const secret = createHash("sha256").update(key).digest("hex");
  const body = JSON.stringify({ tenant: "jsbeob", run_id: 1, sources: [`article:${T.article}`] });
  const send = (t, k = secret, b = body) =>
    req(`${API}/api/link-engine/changed`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Link-Engine-Signature": `t=${t},v1=${createHmac("sha256", k).update(`${t}.${b}`).digest("hex")}` },
      body
    });
  const now = Math.floor(Date.now() / 1000);
  const good = await send(now);
  const gj = await good.json().catch(() => null);
  ok(good.status === 200 && gj?.forgotten === 1, `알림 받기: 맞는 서명 → 200 ${JSON.stringify(gj)}`);
  ok((await send(now, "0".repeat(64))).status === 401, "틀린 열쇠 → 401");
  ok((await send(now - 3600)).status === 401, "1시간 지난 서명 → 401");
  ok((await req(`${API}/api/link-engine/changed`, { method: "POST", body })).status === 401, "서명 없음 → 401");
}

main().catch((e) => {
  console.error(e);
  try {
    cleanup();
  } catch {
    /* 이미 */
  }
  process.exit(1);
});
