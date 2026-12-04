#!/usr/bin/env node
// 자료 연결 엔진(가칭) P3 — jsbeob 연결부 시험(설계 docs/design/link-engine.md 8장 P3 시험 칸).
//
//   pnpm dev                       # API + 사이트 + 엔진 Worker (엔진 D1 준비: pnpm link:setup:local)
//   pnpm test:link-site            # 엔진 켬: 연결·서랍·범위 강조·역링크·content_refs = 엔진 editor 연결
//   LINK_ENGINE=0 pnpm dev 로 다시 띄운 뒤(API 화면 캐시 jsbeob-api/.wrangler/state/v3/cache 를 비우고)
//   pnpm test:link-site -- --engine-off   # 엔진 끔: 연결 없이 정상 화면
//
// 하는 일
//   1. 로컬 D1 에 1단계 출처 글 두 편(증산법종교 본부·금산사)이 없으면 link-engine 1단계 fixtures 의 글 조각으로 만든다
//      (운영과 같은 id·블록 id — 1단계 사람 대조 SQL 이 그대로 맞는다). 끝나면 만든 것만 지운다.
//   2. 관리자 '전체 보내기'(POST /api/admin/link-engine/push)로 글·장소·게시글·서재 장을 로컬 엔진에 보낸다.
//   3. 1단계 사람 대조분(link-engine/service/sql/stage1-human.sql)을 로컬 엔진 D1 에 넣는다.
//   4. API·헤드리스 Chrome(PC 1200 · 휴대폰 360)으로 확인하고 스크린샷을 ~/.cache/link-p3/shots/ 에 남긴다.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { devEnv, repoRoot as root } from "./dev-ports.mjs";

const ENGINE_OFF = process.argv.includes("--engine-off");
const SHOTS = process.env.SHOTS_DIR ?? path.join(os.homedir(), ".cache/link-p3/shots");
const { ports, env } = devEnv(root);
const API = `http://localhost:${ports.api}`;
const SITE = `http://localhost:${ports.site}`;
const ENGINE = `http://localhost:${ports.api + 2000}`;
const LOCAL_KEY = "le_local_jsbeob_dev_only_not_a_secret";
const wrangler = path.join(root, "node_modules/.bin/wrangler");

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

// ── 1단계 출처 글 두 편(fixtures) ──
const FIX = path.join(root, "link-engine/core/fixtures/stage1");
const sources = JSON.parse(fs.readFileSync(path.join(FIX, "sources.json"), "utf8"));
const BONBU = "b9ec67b0-5afd-45f1-8344-5cb2028e5339";
const GEUMSANSA = "a0989c7b-78f0-4937-985c-3f298bf236f3";
function blocksFromFragments(frags) {
  const out = [];
  for (const f of frags) {
    if (f.field === "heading") out.push({ id: f.block, type: "heading", text: f.text });
    else if (f.field === "text") out.push({ id: f.block, type: "text", text: f.text });
    else if (f.field === "quote") out.push({ id: f.block, type: "quote", text: f.text });
    else if (f.field === "source") {
      const qb = out.find((b) => b.id === f.block) ?? (out.push({ id: f.block, type: "quote", text: "" }), out[out.length - 1]);
      qb.source = f.text;
      if (f.editor) qb.source_ref = { kind: f.editor.kind, id: f.editor.id, ...(f.editor.anchor ? { anchor: f.editor.anchor } : {}) };
    }
  }
  return out;
}
const created = [];
function ensureFixtures() {
  const art = sources.find((s) => s.key === `article:${BONBU}`);
  const pl = sources.find((s) => s.key === `place:${GEUMSANSA}`);
  if (!d1(`SELECT id FROM articles WHERE id=${q(BONBU)}`).length) {
    d1(`INSERT INTO articles (id, section, kind, slug, title, status, published_at, body_blocks) VALUES (${q(BONBU)}, 'about', 'overview', 'bonbu', ${q(art.title)}, 'published', datetime('now'), ${q(JSON.stringify(blocksFromFragments(art.fragments)))})`);
    created.push(["articles", BONBU]);
  }
  if (!d1(`SELECT id FROM places WHERE id=${q(GEUMSANSA)}`).length) {
    d1(`INSERT INTO places (id, slug, kind, name, status, body_blocks) VALUES (${q(GEUMSANSA)}, 'geumsansa', 'landmark', ${q(pl.title)}, 'published', ${q(JSON.stringify(blocksFromFragments(pl.fragments)))})`);
    created.push(["places", GEUMSANSA]);
  }
}
function cleanupFixtures() {
  if (process.env.KEEP === "1") return; // 손으로 화면을 볼 때: KEEP=1 이면 만든 글을 남긴다
  for (const [t, id] of created) d1(`DELETE FROM ${t} WHERE id=${q(id)}`);
  if (created.length) {
    // 엔진에서도 이 출처를 지운다(로컬 엔진 D1)
    for (const [t, id] of created) d1(`DELETE FROM links WHERE tenant='jsbeob' AND src_key=${q(`${t === "articles" ? "article" : "place"}:${id}`)}`, { engine: true });
    for (const [t, id] of created) d1(`DELETE FROM link_sources WHERE tenant='jsbeob' AND src_key=${q(`${t === "articles" ? "article" : "place"}:${id}`)}`, { engine: true });
  }
}

function loginCookie() {
  const out = execFileSync("node", [path.join(root, "scripts/dev-login.mjs")], { cwd: root, env, encoding: "utf8" });
  const m = /jb_session=[^;\s"']+/.exec(out);
  if (!m) throw new Error("dev:login 쿠키를 못 받음:\n" + out);
  return m[0];
}

async function api(p, opts = {}) {
  const r = await fetch(`${API}${p}`, opts);
  const t = await r.text();
  try {
    return { status: r.status, body: JSON.parse(t) };
  } catch {
    return { status: r.status, body: t };
  }
}
async function engine(p) {
  const r = await fetch(`${ENGINE}${p}`, { headers: { Authorization: `Bearer ${LOCAL_KEY}` } });
  return r.ok ? r.json() : null;
}

// ── 헤드리스 Chrome(CDP) ──
async function chrome() {
  const dir = fs.mkdtempSync(path.join(os.homedir(), ".cache/link-p3/chr-"));
  const port = 9300 + (ports.api % 100);
  const p = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    try {
      const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
      if (v.webSocketDebuggerUrl) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const wait = new Map();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) (wait.get(m.id)(m), wait.delete(m.id));
  });
  const send = (method, params = {}) =>
    new Promise((res) => {
      const i = ++id;
      wait.set(i, res);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const evaluate = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    return r.result?.result?.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  return {
    async open(url, width) {
      const mobile = width < 600;
      await send("Emulation.setDeviceMetricsOverride", { width, height: mobile ? 780 : 900, deviceScaleFactor: 1, mobile });
      await send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
      await send("Page.navigate", { url });
      for (let i = 0; i < 100; i++) {
        await new Promise((r) => setTimeout(r, 200));
        if ((await evaluate("document.readyState").catch(() => "")) === "complete") break;
      }
      await new Promise((r) => setTimeout(r, 1500)); // svelte 섬 깨어나기
    },
    evaluate,
    async shot(name) {
      const r = await send("Page.captureScreenshot", { format: "png" });
      fs.mkdirSync(SHOTS, { recursive: true });
      fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.result.data, "base64"));
    },
    async close() {
      ws.close();
      p.kill("SIGTERM");
      await new Promise((r) => setTimeout(r, 500));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

/** 본문에서 글자가 surface 인 엔진 연결을 눌러 서랍을 열고, 강조된 문장 id 목록을 돌려준다 */
const clickAndCited = (surface) => `(async () => {
  const a = [...document.querySelectorAll('.prose a.ref-drawer[data-drawer-anchor]')].find((x) => x.textContent === ${JSON.stringify(surface)} && !x.closest('.sheet, .sd-content'));
  if (!a) return { found: false };
  a.scrollIntoView({ block: 'center' });
  a.click();
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 150));
    const c = [...document.querySelectorAll('.sd-body.sd-slide .sd-content .is-cited')].map((x) => x.id);
    if (c.length) {
      await new Promise((r) => setTimeout(r, 1500));
      const el = document.querySelector('.sd-body.sd-slide .sd-content .is-cited');
      const body = document.querySelector('.sd-body.sd-slide');
      const top = el.getBoundingClientRect().top, bt = body.getBoundingClientRect();
      return { found: true, anchor: a.dataset.drawerAnchor, end: a.dataset.drawerAnchorEnd ?? null, cited: c, visible: top >= bt.top && top <= bt.bottom,
               dbg: [Math.round(top), Math.round(bt.top), Math.round(bt.bottom), body.scrollTop, body.scrollHeight],
               focused: document.activeElement && ['INPUT','TEXTAREA'].includes(document.activeElement.tagName) };
    }
  }
  return { found: true, anchor: a.dataset.drawerAnchor, cited: [] };
})()`;

async function main() {
  const up = await fetch(`${API}/api/content/articles?section=about`).then((r) => r.ok).catch(() => false);
  if (!up) {
    console.error(`API(${API})가 떠 있지 않습니다 — pnpm dev 를 먼저`);
    process.exit(2);
  }
  ensureFixtures();
  try {
    if (!ENGINE_OFF) await engineOn();
    else await engineOff();
  } finally {
    cleanupFixtures();
  }
  console.log(failed ? `\n실패 ${failed}건` : "\n모두 통과");
  process.exit(failed ? 1 : 0);
}

async function engineOn() {
  const ping = await fetch(`${ENGINE}/v1/ping`).then((r) => r.json()).catch(() => null);
  if (!ping) {
    console.error(`엔진(${ENGINE})이 떠 있지 않습니다 — pnpm link:setup:local 뒤 pnpm dev`);
    process.exit(2);
  }
  const cookie = loginCookie();
  // 1) 전체 보내기
  let offset = 0;
  let total = 0;
  let fails = 0;
  for (;;) {
    const r = await api("/api/admin/link-engine/push", { method: "POST", headers: { Cookie: cookie, "Content-Type": "application/json", Origin: SITE }, body: JSON.stringify({ offset, limit: 40 }) });
    if (r.status !== 200) throw new Error(`push 실패 ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
    total = r.body.total;
    fails += r.body.failed;
    if (r.body.next == null) break;
    offset = r.body.next;
  }
  ok(fails === 0, `전체 보내기 ${total}건, 실패 ${fails}`);
  // 2) 1단계 사람 대조분
  d1(null, { engine: true, file: "link-engine/service/sql/stage1-human.sql" });
  const human = d1("SELECT COUNT(*) AS n FROM links WHERE tenant='jsbeob' AND origin='human' AND status='approved'", { engine: true })[0].n;
  ok(human === 39, `1단계 사람 대조 human/approved ${human}행(기대 39)`);
  // 서재 장 색인(공용)
  const loci = d1("SELECT COUNT(DISTINCT chapter_ref) AS n FROM link_loci WHERE tenant='shared'", { engine: true })[0].n;
  ok(loci > 0, `공용 서재 장 색인 ${loci}장`);

  // 3) content_refs = 엔진 editor 연결(위키 표시 제외) — (출처, 대상) 집합
  const refs = d1("SELECT from_type || ':' || from_id AS s, to_type || ':' || to_id AS t FROM content_refs");
  const want = new Set(refs.map((r) => `${r.s} → ${r.t}`));
  const got = new Set(d1("SELECT src_key AS s, tgt_id AS t FROM links WHERE tenant='jsbeob' AND origin='editor' AND matcher='cite'", { engine: true }).map((r) => `${r.s} → ${r.t}`));
  const miss = [...want].filter((x) => !got.has(x));
  const extra = [...got].filter((x) => !want.has(x));
  ok(miss.length === 0 && extra.length === 0, `content_refs ${want.size}쌍 = 엔진 editor 연결 ${got.size}쌍${miss.length ? ` (엔진에 없음: ${miss.slice(0, 3).join(", ")})` : ""}${extra.length ? ` (엔진에만: ${extra.slice(0, 3).join(", ")})` : ""}`);
  const wiki = d1("SELECT COUNT(*) AS n FROM links WHERE tenant='jsbeob' AND origin='editor' AND matcher='wiki'", { engine: true })[0].n;
  console.log(`  (위키 표시 → 사이트 대상으로 풀린 편집진 연결 ${wiki}개)`);

  // 4) API 화면: 본부 글 본문의 엔진 연결
  const bonbu = await api("/api/content/articles/about/bonbu");
  const html = bonbu.body?.article?.body_html ?? "";
  const links = [...html.matchAll(/<a class="ref-drawer"[^>]*data-drawer-anchor="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => m[2]);
  ok(links.includes("7장 6절"), `본부 글: '7장 6절' 이 서랍 링크(엔진 연결 ${links.length}개)`);
  ok(/data-drawer-anchor-end="[^"]+"[^>]*>7장 22~26절</.test(html), "본부 글: '7장 22~26절' 에 범위 끝(data-drawer-anchor-end)");
  ok(!/|/.test(html), "감싸기 표시 글자가 화면에 남지 않음");
  const place = await api("/api/content/places/geumsansa");
  const phtml = place.body?.place?.body_html ?? "";
  ok(/>화은당실기 4장 14절<\/a>/.test(phtml), "금산사: '화은당실기 4장 14절' 서랍 링크");
  // 역링크 — 화은당실기 7장(본부 글이 인용)
  const ch7 = d1("SELECT tgt_chapter AS c FROM links WHERE tenant='jsbeob' AND surface='7장 6절' AND src_key='article:" + BONBU + "' LIMIT 1", { engine: true })[0]?.c;
  const bl = await api(`/api/content/backlinks?kind=article&id=${ch7}`);
  ok((bl.body.items ?? []).some((x) => x.id === BONBU), `역링크(화은당실기 7장)에 본부 글 (${(bl.body.items ?? []).map((x) => x.title).join(", ")})`);

  // 5) 헤드리스 Chrome — PC 1200 · 휴대폰 360
  const c = await chrome();
  try {
    for (const w of [1200, 360]) {
      await c.open(`${SITE}/about/bonbu/`, w);
      await c.shot(`bonbu-${w}-page.png`);
      const one = await c.evaluate(clickAndCited("7장 6절"));
      ok(one.found && one.cited.length >= 1 && one.cited[0] === one.anchor && one.visible, `[${w}] '7장 6절' → 서랍 열림·절 강조 ${JSON.stringify(one)}`);
      ok(!one.focused, `[${w}] 서랍을 열 때 입력칸 focus 없음`);
      await c.shot(`bonbu-${w}-7-6.png`);
      await c.open(`${SITE}/about/bonbu/`, w);
      const rg = await c.evaluate(clickAndCited("7장 22~26절"));
      ok(rg.found && rg.cited.length > 1 && rg.cited[0] === rg.anchor && rg.cited.at(-1) === rg.end, `[${w}] '7장 22~26절' → 범위 전체 강조 ${rg.cited.length}문장 (${rg.cited[0]}~${rg.cited.at(-1)})`);
      await c.shot(`bonbu-${w}-7-22-26.png`);
      const occ = await c.evaluate(`[...document.querySelectorAll('.sd-occ button')].map((b) => b.textContent.trim())`);
      ok(occ.length > 0 && occ.every((t) => t.endsWith("인용")), `[${w}] '이 페이지에서 등장' 이름 = 인용 (${occ.join(" / ")})`);
      await c.open(`${SITE}/archive/places/geumsansa/`, w);
      const gs = await c.evaluate(clickAndCited("화은당실기 4장 14절"));
      ok(gs.found && gs.cited[0] === gs.anchor, `[${w}] 금산사 '화은당실기 4장 14절' → 절 강조 ${JSON.stringify(gs.cited)}`);
      await c.shot(`geumsansa-${w}-hwaeundang-4-14.png`);
      // 화은당실기 7장 서랍 카드의 역링크에 본부 글
      await c.open(`${SITE}/archive/places/geumsansa/`, w);
      const blk = await c.evaluate(`(async () => {
        const a = [...document.querySelectorAll('.prose a.ref-drawer')].find((x) => x.textContent === '7장 10절');
        if (!a) return null;
        a.click();
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => setTimeout(r, 150));
          const t = [...document.querySelectorAll('.sd-body.sd-slide .sd-back-links button')].map((x) => x.textContent.trim());
          if (t.some((x) => x.includes('본부'))) return t.filter((x) => x.includes('본부'));
        }
        return [];
      })()`);
      ok(Array.isArray(blk) && blk.length > 0, `[${w}] 서랍 '이 자료를 인용한 곳'에 본부 글 ${JSON.stringify(blk)}`);
      await c.shot(`geumsansa-${w}-backlinks.png`);
    }
  } finally {
    await c.close();
  }
}

async function engineOff() {
  const ping = await fetch(`${ENGINE}/v1/ping`).then((r) => r.ok).catch(() => false);
  ok(!ping, "엔진 Worker 가 꺼져 있음");
  const bonbu = await api("/api/content/articles/about/bonbu");
  const html = bonbu.body?.article?.body_html ?? "";
  ok(bonbu.status === 200 && html.includes("7장 6절"), "본부 글 API 200, 본문 글자 그대로");
  ok(!/data-drawer-anchor-end|>7장 6절<\/a>/.test(html), "엔진 연결 없음(본문 표기는 글자만)");
  const bl = await api(`/api/content/backlinks?kind=place&id=${GEUMSANSA}`);
  ok(bl.status === 200 && Array.isArray(bl.body.items), "역링크 API 200(content_refs)");
  const c = await chrome();
  try {
    for (const w of [1200, 360]) {
      await c.open(`${SITE}/about/bonbu/`, w);
      const r = await c.evaluate(`({ h1: document.querySelector('h1')?.textContent?.trim(), text: document.querySelector('.prose')?.textContent.includes('7장 6절'), links: document.querySelectorAll('.prose a.ref-drawer[data-drawer-anchor-end]').length })`);
      ok(r.h1 && r.text && r.links === 0, `[${w}] 엔진 끔: 본부 글 정상 화면, 엔진 연결 0 (${r.h1})`);
      await c.shot(`bonbu-${w}-engine-off.png`);
    }
  } finally {
    await c.close();
  }
}

main().catch((e) => {
  console.error(e);
  try {
    cleanupFixtures();
  } catch {}
  process.exit(1);
});
