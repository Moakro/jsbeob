#!/usr/bin/env node
// 비회원 문의·문의 게시판 권한 API 시험 — 로컬 전용. `pnpm dev`(또는 dev:api)를 띄운 뒤 `pnpm test:guest-help`.
// 대상(2026-11-29 배포, PR #35~#39):
//  - 비회원 문의 쓰기(이름+비밀번호, 늘 비공개, Turnstile, 하루 횟수 제한)
//  - 비회원 글 본인 확인 /api/posts/:id/guest (이름+비밀번호, 같은 403 문구, 틀림 한도, 30분 수정·삭제)
//  - 운영진(80) 이상의 문의 게시판 비공개 글 보기·답글·검색, 그 밖의 권한은 그대로
//  - /api/me help_new(운영진 이상에게만, 운영진 답글 없는 문의 글 수)
//  - (2026-11-30 보안 보강) 비공개 글 목록 가리기 허용 칸만(lead_heading 없음), 글별 is_private 로 링크 고르기·카드·역링크·최근 댓글 제외,
//    비회원 글 한도의 원자적 증가(동시 요청)·네트워크 한도(gnet:)·전체 한도 100
// 로컬 D1 에 시험 계정(local-dev-l20·l80·admin)을 만들고, 시험으로 만든 글·댓글은 끝에 지운다.
// 오늘 날짜의 비회원 횟수 기록(rate_limits gpost:·gnet:·gpw:)은 시험 동안 비웠다가 끝에 원래 값으로 되돌린다.
// 운영(--remote)은 건드리지 않는다. Turnstile 은 Cloudflare 공식 '항상 통과' 테스트 비밀 키일 때만 돈다(실제 키면 멈춤).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadDevPorts } from "./dev-ports.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = `http://localhost:${loadDevPorts(root).api}`;
const SITE = `http://localhost:${loadDevPorts(root).site}`;

// ── 미리 확인: Turnstile 비밀 키가 Cloudflare 테스트 키인가(실제 Turnstile 을 부르지 않게)
const vars = readFileSync(path.join(root, "jsbeob-api/.dev.vars"), "utf8");
const varOf = (k) => new RegExp(`^${k}="?([^"\\n]*)"?`, "m").exec(vars)?.[1] ?? "";
const TEST_SECRET = "1x0000000000000000000000000000000AA"; // Cloudflare 공식: 늘 통과
if (varOf("TURNSTILE_SECRET_KEY") !== TEST_SECRET) {
  console.error(
    `jsbeob-api/.dev.vars 의 TURNSTILE_SECRET_KEY 가 Cloudflare 테스트 키(${TEST_SECRET})가 아닙니다.\n` +
      "실제 Turnstile 을 부르지 않도록 시험을 멈춥니다. .dev.vars.example 처럼 테스트 키를 넣고 dev 서버를 다시 띄우세요.",
  );
  process.exit(2);
}
const AUTH_SECRET = varOf("AUTH_SECRET");
const TOKEN = "XXXX.DUMMY.TOKEN.XXXX"; // 테스트 사이트 키가 돌려주는 가짜 토큰

const cookie = (level) =>
  /jb_session=[^;"]+/.exec(execFileSync("node", [path.join(root, "scripts/dev-login.mjs"), "--level", String(level)], { encoding: "utf8" }))[0];
// wrangler 가 안내 글을 앞에 찍을 수 있어 첫 '[' 부터 JSON 으로 읽는다
const d1 = (sql) => {
  const out = execFileSync(path.join(root, "node_modules/.bin/wrangler"), ["d1", "execute", "jsbeob-db", "--local", "-c", "wrangler.toml", "--json", "--command", sql], {
    cwd: path.join(root, "jsbeob-api"),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  return JSON.parse(out.slice(out.indexOf("[")));
};
const rows = (sql) => d1(sql)[0].results;
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

// ── 미리 확인: 마이그레이션(2026-11-29-guest-posts.sql)이 로컬 D1 에 있는가
const help = rows("SELECT options FROM boards WHERE key='help'")[0];
const hasTable = rows("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='rate_limits'").length > 0;
if (!hasTable || !JSON.parse(help?.options ?? "{}").guest_posts) {
  console.error(
    "로컬 D1 에 비회원 문의 마이그레이션이 없습니다. 먼저 적용하세요(게시판 설정은 30초 캐시라 적용 뒤 잠깐 기다리거나 dev 서버 재시작):\n" +
      "  cd jsbeob-api && npx wrangler d1 execute jsbeob-db -c wrangler.toml --local --file=migrations/2026-11-29-guest-posts.sql",
  );
  process.exit(2);
}

let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || !extra ? "" : `  — ${extra}`}`);
}
const IP = "203.0.113.77"; // 문서용 주소(TEST-NET-3) — 로컬에서 CF-Connecting-IP 를 받아 주면 이 값으로 센다
async function call(p, { c, method = "GET", json, headers = {} } = {}) {
  const go = () =>
    fetch(API + p, {
      method,
      body: json === undefined ? undefined : JSON.stringify(json),
      headers: {
        ...(c ? { Cookie: c } : {}),
        ...(json === undefined ? {} : { "Content-Type": "application/json" }),
        Origin: SITE,
        "CF-Connecting-IP": IP,
        "User-Agent": "Mozilla/5.0 (jsbeob test-guest-help)",
        ...headers,
      },
    });
  // wrangler d1 명령(수 초)을 사이에 여러 번 부르면 쉬던 연결이 서버 쪽에서 닫혀 있을 수 있다 — GET 만 한 번 다시
  const res = await go().catch((e) => (method === "GET" ? go() : Promise.reject(e)));
  const ct = res.headers.get("Content-Type") ?? "";
  const data = ct.includes("json") ? await res.json() : await res.text();
  return { res, data, status: res.status };
}
const gpassOf = (res) => /jb_gpass=([^;]*)/.exec(res.headers.get("Set-Cookie") ?? "")?.[1] ?? "";
const b64url = (s) => Buffer.from(s).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** 서버와 같은 방식(HS256)으로 jb_gpass 를 만든다 — 만료 시험용 */
const forgeGpass = (payload) => {
  const data = `${b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${b64url(JSON.stringify(payload))}`;
  return `${data}.${createHmac("sha256", AUTH_SECRET).update(data).digest("base64url")}`;
};
const meOf = async (c) => (await call("/api/me", { c })).data.user;

const stamp = `gh${Date.now().toString(36)}`;
const made = { posts: [] };
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const RL_WHERE = `day=${q(today)} AND (key LIKE 'gpost:%' OR key LIKE 'gnet:%' OR key LIKE 'gpw:%')`;
const savedRL = rows(`SELECT key, day, n FROM rate_limits WHERE ${RL_WHERE}`);
d1(`DELETE FROM rate_limits WHERE ${RL_WHERE}`);

const c20 = cookie(20);
const c80 = cookie(80);
const c100 = cookie(100);

try {
  // ── 비회원 글쓰기
  const guest = (o = {}) => ({
    board: "help",
    title: `비회원 문의 ${stamp}`,
    body: `본문 ${stamp} 비밀 내용`,
    guest_name: "홍길동",
    guest_password: "pw-1234",
    turnstile_token: TOKEN,
    ...o,
  });
  check("다른 출처(Origin) → 403", (await call("/api/posts", { method: "POST", json: guest(), headers: { Origin: "https://evil.example" } })).status === 403);
  check("문의가 아닌 게시판(news)에 비회원 글 → 401", (await call("/api/posts", { method: "POST", json: guest({ board: "news" }) })).status === 401);
  check("이름 없음 → 400", (await call("/api/posts", { method: "POST", json: guest({ guest_name: "  " }) })).status === 400);
  check("이름 21자 → 400", (await call("/api/posts", { method: "POST", json: guest({ guest_name: "가".repeat(21) }) })).status === 400);
  check("비밀번호 3자 → 400", (await call("/api/posts", { method: "POST", json: guest({ guest_password: "abc" }) })).status === 400);
  check("비밀번호 65자 → 400", (await call("/api/posts", { method: "POST", json: guest({ guest_password: "a".repeat(65) }) })).status === 400);
  check("제목 없음 → 400", (await call("/api/posts", { method: "POST", json: guest({ title: "" }) })).status === 400);
  check("본문 없음 → 400", (await call("/api/posts", { method: "POST", json: guest({ body: " " }) })).status === 400);
  const noTok = await call("/api/posts", { method: "POST", json: guest({ turnstile_token: undefined }) });
  check("Turnstile 토큰 없음 → 403 turnstile", noTok.status === 403 && noTok.data.code === "turnstile", JSON.stringify(noTok.data));
  check("거절된 글쓰기는 횟수에 안 들어감", rows(`SELECT COUNT(*) AS n FROM rate_limits WHERE ${RL_WHERE}`)[0].n === 0);

  // is_private:false 를 보내도 늘 비공개
  const g1 = await call("/api/posts", { method: "POST", json: guest({ is_private: false }) });
  const g1id = g1.data.id;
  if (g1id) made.posts.push(g1id);
  const g1pass = gpassOf(g1.res);
  check("비회원 글쓰기 → 200 + id", g1.status === 200 && !!g1id, JSON.stringify(g1.data));
  check("글쓴 직후 그 글 확인 쿠키(jb_gpass, 30분)", !!g1pass && /Max-Age=1800/.test(g1.res.headers.get("Set-Cookie") ?? ""));
  const g1row = rows(`SELECT author_id, is_private, guest_name, guest_pw_hash, status FROM posts WHERE id=${q(g1id)}`)[0];
  check("DB: 글쓴이 guest · 비공개 · 이름 저장", g1row?.author_id === "guest" && g1row?.is_private === 1 && g1row?.guest_name === "홍길동");
  check("DB: 비밀번호는 PBKDF2 해시(평문 없음)", /^pbkdf2\$\d+\$/.test(g1row?.guest_pw_hash ?? "") && !g1row.guest_pw_hash.includes("pw-1234"));
  check("비회원 글쓰기 → 횟수 기록 2줄(IP·전체)", rows(`SELECT COUNT(*) AS n FROM rate_limits WHERE day=${q(today)} AND key LIKE 'gpost:%'`)[0].n === 2);
  check("비회원 글쓰기 → 네트워크 기록 1줄(gnet:, IP 원문 없음)", (() => {
    const r = rows(`SELECT key, n FROM rate_limits WHERE day=${q(today)} AND key LIKE 'gnet:%'`);
    return r.length === 1 && r[0].n === 1 && !r[0].key.includes("203.0.113");
  })());

  // ── 비회원 글 보기: 쿠키 있음/없음
  const own = await call(`/api/posts/${g1id}`, { c: `jb_gpass=${g1pass}` });
  check("확인 쿠키로 글 보기 → 200 + guest_access + 이름", own.status === 200 && own.data.post?.guest_access === true && own.data.post?.author?.display_name === "홍길동", JSON.stringify(own.data).slice(0, 200));
  const anon = await call(`/api/posts/${g1id}`);
  check(
    "쿠키 없이 글 보기 → 403 잠김(제목·본문·이름 없음)",
    anon.status === 403 && anon.data.post?.locked === true && !JSON.stringify(anon.data).includes(stamp) && !JSON.stringify(anon.data).includes("홍길동"),
  );
  const anonList = await call(`/api/posts?board=help&limit=50`);
  const inList = anonList.data.posts?.find((p) => p.id === g1id);
  check("비로그인 목록: 비공개 표시만(제목·이름 없음)", !!inList && inList.locked === true && inList.title === "" && !JSON.stringify(inList).includes("홍길동"));
  check("비로그인 댓글 보기 → 403", (await call(`/api/comments?target=post:${g1id}`)).status === 403);
  check("확인 쿠키로 댓글 보기 → 200", (await call(`/api/comments?target=post:${g1id}`, { c: `jb_gpass=${g1pass}` })).status === 200);
  check("비회원은 댓글 못 씀 → 401", (await call("/api/comments", { method: "POST", json: { target: `post:${g1id}`, body: "x" }, c: `jb_gpass=${g1pass}` })).status === 401);

  // ── 본인 확인 /guest
  const unlock = (id, name, password, o = {}) => call(`/api/posts/${id}/guest`, { method: "POST", json: { name, password }, ...o });
  const wrongPw = await unlock(g1id, "홍길동", "nope-0000");
  const wrongName = await unlock(g1id, "김철수", "pw-1234");
  const both = await unlock(g1id, "김철수", "nope-0000");
  check("비밀번호 틀림 → 403", wrongPw.status === 403);
  check("이름 틀림 → 403", wrongName.status === 403);
  check(
    "틀린 쪽을 구분하지 않음(같은 상태·같은 응답)",
    JSON.stringify(wrongPw.data) === JSON.stringify(wrongName.data) && JSON.stringify(wrongPw.data) === JSON.stringify(both.data),
    `${JSON.stringify(wrongPw.data)} / ${JSON.stringify(wrongName.data)}`,
  );
  check("틀림에는 쿠키 없음", !gpassOf(wrongPw.res) && !gpassOf(wrongName.res));
  check("이름만 보냄(비밀번호 없음) → 403", (await unlock(g1id, "홍길동", "")).status === 403);
  check("다른 출처(Origin) 본인 확인 → 403", (await unlock(g1id, "홍길동", "pw-1234", { headers: { Origin: "https://evil.example" } })).status === 403);
  const ok = await unlock(g1id, " 홍길동 ", "pw-1234");
  const okPass = gpassOf(ok.res);
  check("이름(앞뒤 공백 무시)+비밀번호 맞음 → 200 + 30분 쿠키", ok.status === 200 && !!okPass && /Max-Age=1800/.test(ok.res.headers.get("Set-Cookie") ?? ""));
  check("본인 확인 쿠키로 글 보기 → 200", (await call(`/api/posts/${g1id}`, { c: `jb_gpass=${okPass}` })).data.post?.guest_access === true);
  check("없는 글 본인 확인 → 404", (await unlock("00000000-0000-0000-0000-000000000000", "홍길동", "pw-1234")).status === 404);

  // 두 번째 비회원 글 — 한 글의 쿠키로 다른 글은 안 열림
  const g2 = await call("/api/posts", { method: "POST", json: guest({ title: `두번째 ${stamp}`, guest_name: "이몽룡", guest_password: "pw-5678" }) });
  const g2id = g2.data.id;
  if (g2id) made.posts.push(g2id);
  check("두 번째 비회원 글 → 200", g2.status === 200 && !!g2id);
  check("글 A 쿠키로 글 B 보기 → 403", (await call(`/api/posts/${g2id}`, { c: `jb_gpass=${okPass}` })).status === 403);
  check("글 B 비밀번호로 글 A 본인 확인 → 403", (await unlock(g1id, "이몽룡", "pw-5678")).status === 403);
  check("글 A 쿠키로 글 B 수정 → 401", (await call(`/api/posts/${g2id}`, { method: "PATCH", json: { title: "x", body: "x" }, c: `jb_gpass=${okPass}` })).status === 401);

  // 30분 지난 쿠키·위조 쿠키
  const expired = forgeGpass({ gp: g1id, exp: Math.floor(Date.now() / 1e3) - 1 });
  check("만료된 확인 쿠키로 글 보기 → 403", (await call(`/api/posts/${g1id}`, { c: `jb_gpass=${expired}` })).status === 403);
  check("만료된 확인 쿠키로 수정 → 401", (await call(`/api/posts/${g1id}`, { method: "PATCH", json: { title: "x", body: "x" }, c: `jb_gpass=${expired}` })).status === 401);
  const forged = expired.replace(/\.[^.]+$/, ".AAAA");
  check("서명이 틀린 쿠키로 글 보기 → 403", (await call(`/api/posts/${g1id}`, { c: `jb_gpass=${forged}` })).status === 403);
  const live = forgeGpass({ gp: g1id, exp: Math.floor(Date.now() / 1e3) + 1790 });
  check("30분 안 쿠키로 글 보기 → 200", (await call(`/api/posts/${g1id}`, { c: `jb_gpass=${live}` })).status === 200);

  // 수정·삭제
  check("쿠키 없이 수정 → 401", (await call(`/api/posts/${g1id}`, { method: "PATCH", json: { title: "x", body: "x" } })).status === 401);
  check("쿠키 없이 삭제 → 401", (await call(`/api/posts/${g1id}`, { method: "DELETE" })).status === 401);
  check("수정: 빈 제목 → 400", (await call(`/api/posts/${g1id}`, { method: "PATCH", json: { title: "", body: "x" }, c: `jb_gpass=${okPass}` })).status === 400);
  const upd = await call(`/api/posts/${g1id}`, { method: "PATCH", json: { title: `고친 문의 ${stamp}`, body: `고친 본문 ${stamp}`, is_private: false }, c: `jb_gpass=${okPass}` });
  check("확인 쿠키로 수정 → 200", upd.status === 200, JSON.stringify(upd.data));
  const afterUpd = rows(`SELECT title, is_private FROM posts WHERE id=${q(g1id)}`)[0];
  check("수정 반영 + 여전히 비공개", afterUpd?.title === `고친 문의 ${stamp}` && afterUpd?.is_private === 1);

  // ── 운영진(80)·일반(20)·관리자 보기 권한 (문의 게시판 비공개)
  const memberPost = await call("/api/posts", { c: c20, method: "POST", json: { board: "help", title: `회원 비공개 문의 ${stamp}`, body: `회원 본문 ${stamp}`, is_private: true } });
  const m1id = memberPost.data.id ?? memberPost.data.post?.id;
  if (m1id) made.posts.push(m1id);
  check("일반(20) 회원 비공개 문의 쓰기 → 200", memberPost.status === 200 && !!m1id, JSON.stringify(memberPost.data));

  const c20b = c20; // 같은 일반 계정이지만 글 g1·g2 의 글쓴이는 아님
  for (const [label, id] of [["비회원 문의", g1id], ["회원 비공개 문의", m1id]]) {
    const v80 = await call(`/api/posts/${id}`, { c: c80 });
    check(`운영진(80) ${label} 본문 → 200`, v80.status === 200 && (v80.data.post?.body_html ?? "").includes(stamp), JSON.stringify(v80.data).slice(0, 160));
    check(`운영진(80) ${label} 댓글 보기 → 200`, (await call(`/api/comments?target=post:${id}`, { c: c80 })).status === 200);
    check(`관리자 ${label} 본문 → 200`, (await call(`/api/posts/${id}`, { c: c100 })).status === 200);
  }
  check("비회원 글을 운영진이 봐도 이름이 보임", (await call(`/api/posts/${g1id}`, { c: c80 })).data.post?.author?.display_name === "홍길동");
  const v20 = await call(`/api/posts/${g1id}`, { c: c20b });
  check("일반(20) 남의 비회원 문의 → 403 잠김", v20.status === 403 && v20.data.post?.locked === true && !JSON.stringify(v20.data).includes(stamp));
  check("일반(20) 남의 비회원 문의 댓글 보기 → 403", (await call(`/api/comments?target=post:${g1id}`, { c: c20b })).status === 403);
  check("일반(20) 남의 비회원 문의에 댓글 → 403", (await call("/api/comments", { c: c20b, method: "POST", json: { target: `post:${g1id}`, body: "x" } })).status === 403);
  check("일반(20) 본인 비공개 문의 → 200", (await call(`/api/posts/${m1id}`, { c: c20 })).status === 200);
  check("비로그인 회원 비공개 문의 → 403", (await call(`/api/posts/${m1id}`)).status === 403);

  const l80 = await call(`/api/posts?board=help&limit=50`, { c: c80 });
  const l80g = l80.data.posts?.find((p) => p.id === g1id);
  check("운영진(80) 목록: 비회원 문의 제목·이름이 보임", !!l80g && !l80g.locked && l80g.title === `고친 문의 ${stamp}` && l80g.author?.display_name === "홍길동", JSON.stringify(l80g));
  const l20 = await call(`/api/posts?board=help&limit=50`, { c: c20 });
  const l20g = l20.data.posts?.find((p) => p.id === g1id);
  check("일반(20) 목록: 남의 비공개 문의는 잠김", !!l20g && l20g.locked === true && l20g.title === "");
  check("일반(20) 목록: 본인 비공개 문의는 보임", l20.data.posts?.find((p) => p.id === m1id)?.title === `회원 비공개 문의 ${stamp}`);

  // 검색(q) — 운영진은 문의 비공개 글도 찾고, 일반·비회원은 못 찾는다
  const s = (c) => call(`/api/posts?board=help&q=${encodeURIComponent(stamp)}&limit=50`, { c });
  const s80 = (await s(c80)).data.posts ?? [];
  check("운영진(80) 검색: 비회원 문의·회원 비공개 문의 모두 찾음", s80.some((p) => p.id === g1id) && s80.some((p) => p.id === m1id));
  const s20 = (await s(c20)).data.posts ?? [];
  check("일반(20) 검색: 남의 비공개 문의 못 찾음(본인 것만)", !s20.some((p) => p.id === g1id || p.id === g2id) && s20.some((p) => p.id === m1id));
  check("비로그인 검색: 비공개 문의 못 찾음", !((await s(null)).data.posts ?? []).length);
  const sAll80 = (await call(`/api/posts?q=${encodeURIComponent(stamp)}&limit=50`, { c: c80 })).data.posts ?? [];
  check("운영진(80) 전체 검색에서도 문의 비공개 글을 찾음", sAll80.some((p) => p.id === g1id));

  // ── help_new: 운영진 이상에게만, 운영진 답글 없는 문의 글 수
  const me80 = await meOf(c80);
  const me20 = await meOf(c20);
  const me100 = await meOf(c100);
  check("운영진(80) /api/me 에 help_new 숫자", typeof me80?.help_new === "number");
  check("관리자 /api/me 에 help_new 숫자", typeof me100?.help_new === "number");
  check("일반(20) /api/me 에 help_new 칸 없음", !!me20 && !("help_new" in me20));
  const meAnon = (await call("/api/me")).data;
  check("비로그인 /api/me 에 help_new 없음", meAnon.user === null && !JSON.stringify(meAnon).includes("help_new"));
  const meGuest = (await call("/api/me", { c: `jb_gpass=${okPass}` })).data;
  check("비회원(확인 쿠키) /api/me 에 help_new 없음", meGuest.user === null && !JSON.stringify(meGuest).includes("help_new"));
  const n0 = me80.help_new;
  const dbCount = rows(
    `SELECT COUNT(*) AS n FROM posts p WHERE p.board='help' AND p.status='published' AND NOT EXISTS (SELECT 1 FROM comments c JOIN users cu ON cu.id=c.user_id WHERE c.target_type='post' AND c.target_id=p.id AND c.status='published' AND cu.level>=80)`,
  )[0].n;
  check("help_new = 운영진 답글 없는 문의 글 수(DB 와 같음)", n0 === dbCount, `${n0} vs ${dbCount}`);

  // 일반 회원 댓글로는 줄지 않음
  const ownCmt = await call("/api/comments", { c: c20, method: "POST", json: { target: `post:${m1id}`, body: `글쓴이 덧붙임 ${stamp}` } });
  check("일반(20) 본인 문의에 댓글 → 200", ownCmt.status === 200, JSON.stringify(ownCmt.data));
  check("일반 회원 댓글로는 help_new 안 줄어듦", (await meOf(c80)).help_new === n0);
  // 운영진 답글 → 줄어듦
  const reply = await call("/api/comments", { c: c80, method: "POST", json: { target: `post:${g1id}`, body: `운영진 답변 ${stamp}` } });
  check("운영진(80) 비회원 문의에 답글 → 200", reply.status === 200, JSON.stringify(reply.data));
  check("운영진 답글 → help_new 1 줄어듦", (await meOf(c80)).help_new === n0 - 1);
  const reply2 = await call("/api/comments", { c: c80, method: "POST", json: { target: `post:${m1id}`, body: `운영진 답변2 ${stamp}` } });
  check("운영진(80) 회원 비공개 문의에 답글 → 200", reply2.status === 200);
  check("두 번째 답글 → help_new 2 줄어듦", (await meOf(c80)).help_new === n0 - 2);
  const gCmts = await call(`/api/comments?target=post:${g1id}`, { c: `jb_gpass=${okPass}` });
  check("비회원(확인 쿠키)은 운영진 답글을 봄", gCmts.status === 200 && JSON.stringify(gCmts.data).includes(`운영진 답변 ${stamp}`));
  // 운영진 답글을 지우면 다시 셈
  const delReply = await call(`/api/comments/${reply2.data.id}`, { c: c80, method: "DELETE" });
  check("운영진 답글 지움 → help_new 다시 늘어남", delReply.status === 200 && (await meOf(c80)).help_new === n0 - 1, JSON.stringify(delReply.data));

  // 숨김(관리자) → 세지 않음, 운영진(80)도 숨긴 문의는 못 봄
  check("운영진(80) 숨김 전환 → 403", (await call(`/api/posts/${g2id}/status`, { c: c80, method: "POST", json: { status: "hidden" } })).status === 403);
  const hide = await call(`/api/posts/${g2id}/status`, { c: c100, method: "POST", json: { status: "hidden" } });
  check("관리자 숨김 전환 → 200", hide.status === 200);
  check("숨긴 문의는 help_new 에서 빠짐", (await meOf(c80)).help_new === n0 - 2);
  check("운영진(80) 숨긴 문의 보기 → 404", (await call(`/api/posts/${g2id}`, { c: c80 })).status === 404);
  check("운영진(80) 숨긴 문의 댓글 보기 → 404", (await call(`/api/comments?target=post:${g2id}`, { c: c80 })).status === 404);
  check("관리자 숨긴 문의 보기 → 200", (await call(`/api/posts/${g2id}`, { c: c100 })).status === 200);
  // 대기(pending)도 운영진에게는 안 보임
  d1(`UPDATE posts SET status='pending' WHERE id=${q(g2id)}`);
  check("운영진(80) 대기 문의 보기 → 404", (await call(`/api/posts/${g2id}`, { c: c80 })).status === 404);
  check("대기 문의는 help_new 에서 빠짐", (await meOf(c80)).help_new === n0 - 2);
  d1(`UPDATE posts SET status='published' WHERE id=${q(g2id)}`);
  check("다시 공개 → help_new 되돌아옴", (await meOf(c80)).help_new === n0 - 1);

  // 운영진(80)의 그 밖의 권한은 그대로(수정·삭제·공개 전환·고정 불가)
  check("운영진(80) 비회원 문의 수정 → 403", (await call(`/api/posts/${g1id}`, { c: c80, method: "PATCH", json: { title: "x", body: "x" } })).status === 403);
  check("운영진(80) 회원 문의 수정 → 403", (await call(`/api/posts/${m1id}`, { c: c80, method: "PATCH", json: { title: "x", body: "x" } })).status === 403);
  check("운영진(80) 비회원 문의 삭제 → 403", (await call(`/api/posts/${g1id}`, { c: c80, method: "DELETE" })).status === 403);
  check("운영진(80) 공개 전환(private:false) → 403", (await call(`/api/posts/${m1id}/private`, { c: c80, method: "POST", json: { private: false } })).status === 403);
  check("운영진(80) 고정 → 403", (await call(`/api/posts/${g1id}/pin`, { c: c80, method: "POST" })).status === 403);
  check("일반(20) 남의 문의 숨김 → 403", (await call(`/api/posts/${g1id}/status`, { c: c20, method: "POST", json: { status: "hidden" } })).status === 403);
  check("관리자도 남의 문의를 공개로는 못 바꿈 → 403", (await call(`/api/posts/${m1id}/private`, { c: c100, method: "POST", json: { private: false } })).status === 403);
  check("비공개 상태 그대로", rows(`SELECT is_private FROM posts WHERE id IN (${q(g1id)},${q(m1id)})`).every((r) => r.is_private === 1));

  // 다른 게시판(오리알터)의 비공개 글은 운영진(80)에게도 403
  const op = await call("/api/posts", { c: c100, method: "POST", json: { board: "orialter", title: `오리알터 비공개 ${stamp}`, body: `오리알터 본문 ${stamp}` } });
  const o1id = op.data.id ?? op.data.post?.id;
  if (o1id) made.posts.push(o1id);
  check("관리자 오리알터 글 → 200", op.status === 200 && !!o1id, JSON.stringify(op.data));
  d1(`UPDATE posts SET is_private=1 WHERE id=${q(o1id)}`); // 오리알터는 비공개 고르기가 없어 DB 로 만든다
  const o80 = await call(`/api/posts/${o1id}`, { c: c80 });
  check("운영진(80) 다른 게시판 비공개 글 → 403", o80.status === 403 && !JSON.stringify(o80.data).includes(stamp));
  check("운영진(80) 다른 게시판 비공개 글 댓글 보기 → 403", (await call(`/api/comments?target=post:${o1id}`, { c: c80 })).status === 403);
  check("운영진(80) 다른 게시판 비공개 글에 댓글 → 403", (await call("/api/comments", { c: c80, method: "POST", json: { target: `post:${o1id}`, body: "x" } })).status === 403);
  check("운영진(80) 검색: 다른 게시판 비공개 글 못 찾음", !((await call(`/api/posts?q=${encodeURIComponent(stamp)}&limit=50`, { c: c80 })).data.posts ?? []).some((p) => p.id === o1id));
  const ol80 = (await call(`/api/posts?board=orialter&limit=50`, { c: c80 })).data.posts?.find((p) => p.id === o1id);
  check("운영진(80) 다른 게시판 목록: 비공개 글은 잠김", !ol80 || (ol80.locked === true && ol80.title === ""));
  check("관리자 다른 게시판 비공개 글 → 200", (await call(`/api/posts/${o1id}`, { c: c100 })).status === 200);

  // ── 비회원 글 삭제 — 먼저 g1 의 운영진 답글을 지워 '답 없는 글'로 되돌린 뒤(help_new = n0) 글을 지운다
  check("g1 운영진 답글 지움 → help_new = 처음 값", (await call(`/api/comments/${reply.data.id}`, { c: c80, method: "DELETE" })).status === 200 && (await meOf(c80)).help_new === n0);
  const del = await call(`/api/posts/${g1id}`, { method: "DELETE", c: `jb_gpass=${okPass}` });
  check("확인 쿠키로 삭제 → 200 + 쿠키 지움", del.status === 200 && /jb_gpass=;.*Max-Age=0/.test(del.res.headers.get("Set-Cookie") ?? ""));
  check("지운 글 보기 → 404", (await call(`/api/posts/${g1id}`, { c: c100 })).status === 404);
  check("지운 글 본인 확인 → 404", (await unlock(g1id, "홍길동", "pw-1234")).status === 404);
  check("지운 글은 help_new 에서 빠짐", (await meOf(c80)).help_new === n0 - 1);

  // ── 횟수 제한 (Turnstile 검사보다 먼저 거른다)
  // 비밀번호 틀림: 지금까지의 틀림이 IP 한 줄에 쌓여 있다 → 10 으로 올리면 맞는 값도 429
  const gpw = rows(`SELECT key, n FROM rate_limits WHERE day=${q(today)} AND key LIKE 'gpw:%'`);
  check("비밀번호 틀림 기록: IP 해시 한 줄(IP 원문 없음)", gpw.length === 1 && gpw[0].n >= 4 && !gpw[0].key.includes(IP), JSON.stringify(gpw));
  d1(`UPDATE rate_limits SET n=10 WHERE day=${q(today)} AND key=${q(gpw[0]?.key)}`);
  const lim = await unlock(g2id, "이몽룡", "pw-5678");
  check("틀림 10번 뒤 → 맞는 이름·비밀번호도 429", lim.status === 429 && lim.data.code === "daily_limit" && !gpassOf(lim.res));
  d1(`UPDATE rate_limits SET n=9 WHERE day=${q(today)} AND key=${q(gpw[0]?.key)}`);
  check("틀림 9번이면 맞는 값으로 열림", (await unlock(g2id, "이몽룡", "pw-5678")).status === 200);

  // 비회원 글쓰기: IP 하루 3건, 네트워크 하루 5건, 전체 하루 100건 (2026-11-30)
  const gp = rows(`SELECT key, n FROM rate_limits WHERE day=${q(today)} AND key LIKE 'gpost:%'`);
  const ipRow = gp.find((r) => r.key !== "gpost:all");
  const netKey = rows(`SELECT key FROM rate_limits WHERE day=${q(today)} AND key LIKE 'gnet:%'`)[0]?.key;
  check("글쓰기 기록: IP 2건·전체 2건", ipRow?.n === 2 && gp.find((r) => r.key === "gpost:all")?.n === 2, JSON.stringify(gp));
  d1(`UPDATE rate_limits SET n=3 WHERE day=${q(today)} AND key=${q(ipRow?.key)}`);
  const lim3 = await call("/api/posts", { method: "POST", json: guest() });
  check("IP 하루 3건 뒤 → 429 daily_limit", lim3.status === 429 && lim3.data.code === "daily_limit");
  // 동시 요청 경쟁: IP 2건 상태에서 3개를 한꺼번에 보내면 정확히 1개만 저장
  d1(`UPDATE rate_limits SET n=2 WHERE day=${q(today)} AND key=${q(ipRow?.key)}; UPDATE rate_limits SET n=0 WHERE day=${q(today)} AND key=${q(netKey)}`);
  const race = await Promise.all([1, 2, 3].map((i) => call("/api/posts", { method: "POST", json: guest({ title: `동시 ${i} ${stamp}` }) })));
  for (const r of race) if (r.data?.id) made.posts.push(r.data.id);
  const raceOk = race.filter((r) => r.status === 200).length;
  const ipAfter = rows(`SELECT n FROM rate_limits WHERE day=${q(today)} AND key=${q(ipRow?.key)}`)[0]?.n;
  check("동시 3건(IP 남은 1건) → 정확히 1건 저장, 나머지 429", raceOk === 1 && race.filter((r) => r.status === 429).length === 2, race.map((r) => r.status).join(","));
  check("동시 요청 뒤 IP 기록은 한도(3) 그대로", ipAfter === 3, String(ipAfter));
  check("동시 요청으로 생긴 글 1건", rows(`SELECT COUNT(*) AS n FROM posts WHERE author_id='guest' AND title LIKE ${q(`동시 % ${stamp}`)}`)[0].n === 1);
  // 네트워크 한도 5
  d1(`UPDATE rate_limits SET n=0 WHERE day=${q(today)} AND key=${q(ipRow?.key)}; UPDATE rate_limits SET n=5 WHERE day=${q(today)} AND key=${q(netKey)}`);
  const lim5 = await call("/api/posts", { method: "POST", json: guest() });
  check("같은 네트워크 하루 5건 뒤 → 429 daily_limit", lim5.status === 429 && lim5.data.code === "daily_limit");
  // 전체 한도 100 (99 면 통과, 100 이면 거절)
  d1(`UPDATE rate_limits SET n=0 WHERE day=${q(today)} AND key=${q(netKey)}; UPDATE rate_limits SET n=99 WHERE day=${q(today)} AND key='gpost:all'`);
  const ok99 = await call("/api/posts", { method: "POST", json: guest({ title: `전체99 ${stamp}` }) });
  if (ok99.data?.id) made.posts.push(ok99.data.id);
  check("전체 99건이면 → 200", ok99.status === 200, JSON.stringify(ok99.data));
  d1(`UPDATE rate_limits SET n=0 WHERE day=${q(today)} AND key=${q(ipRow?.key)}; UPDATE rate_limits SET n=0 WHERE day=${q(today)} AND key=${q(netKey)}`);
  const lim100 = await call("/api/posts", { method: "POST", json: guest() });
  check("전체 하루 100건 뒤 → 429 daily_limit", lim100.status === 429 && lim100.data.code === "daily_limit");
  check("거절된 요청은 기록을 올리지 않음(전체 100 그대로)", rows(`SELECT n FROM rate_limits WHERE day=${q(today)} AND key='gpost:all'`)[0]?.n === 100);
  check("한도 거절 때 글이 안 생김", rows(`SELECT COUNT(*) AS n FROM posts WHERE author_id='guest' AND title=${q(`비회원 문의 ${stamp}`)} AND status='published'`)[0].n === 0);
  // ── 글별 비공개(is_private) — 게시판 설정(private_posts)이 없는 게시판에 놓인 비공개 글도 밖으로 안 샌다 (2026-11-30)
  {
    const pid = `${stamp}-priv`;
    const pubId = `${stamp}-pub`;
    const art = rows("SELECT id FROM articles WHERE status='published' LIMIT 1")[0]?.id;
    const blocks = JSON.stringify([{ id: "h1", type: "heading", text: `첫소제목 ${stamp}` }, { id: "t1", type: "text", text: `비공개 본문 ${stamp}` }]);
    const pubBlocks = JSON.stringify([{ id: "l1", type: "link", ref: { kind: "post", id: pid } }]);
    made.posts.push(pid, pubId);
    d1(
      `INSERT INTO posts (id, board, title, body_md, body_html, body_blocks, author_id, is_private, status) VALUES ` +
        `(${q(pid)}, 'orialter', ${q(`비공개제목 ${stamp}`)}, ${q(`비공개 본문 ${stamp}`)}, '', ${q(blocks)}, 'local-dev-l20', 1, 'published'), ` +
        `(${q(pubId)}, 'orialter', ${q(`공개 ${stamp}-x`)}, '', '', ${q(pubBlocks)}, 'local-dev-l20', 0, 'published'); ` +
        `INSERT INTO comments (id, target_type, target_id, user_id, body, body_html, type, status) VALUES (${q(`${stamp}-c`)}, 'post', ${q(pid)}, 'local-dev-l20', ${q(`비공개댓글 ${stamp}`)}, ${q(`비공개댓글 ${stamp}`)}, 'memo', 'published')` +
        (art ? `; INSERT INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('post', ${q(pid)}, 't1', 'article', ${q(art)})` : ""),
    );
    const leak = (d) => JSON.stringify(d).includes(`비공개제목 ${stamp}`) || JSON.stringify(d).includes(`첫소제목 ${stamp}`) || JSON.stringify(d).includes(`비공개 본문 ${stamp}`);
    const lst = await call("/api/posts?board=orialter&limit=50");
    const item = (lst.data.posts ?? []).find((p) => p.id === pid);
    check("목록(비회원): 비공개 글은 잠김 + lead_heading·excerpt 없음", !!item && item.locked === true && !("lead_heading" in item) && !("excerpt" in item) && !leak(lst.data), JSON.stringify(item));
    const lstOwn = await call("/api/posts?board=orialter&limit=50", { c: c20 });
    check("목록(글쓴이): 본인은 첫 소제목까지 그대로", (lstOwn.data.posts ?? []).find((p) => p.id === pid)?.lead_heading === `첫소제목 ${stamp}`);
    const sr = await call(`/api/content/search?q=${encodeURIComponent(`비공개제목 ${stamp}`)}&kinds=post`);
    check("링크 고르기 검색: 비공개 글 제외", sr.status === 200 && !(sr.data.items ?? []).some((i) => i.id === pid), JSON.stringify(sr.data));
    const cd = await call(`/api/content/card?kind=post&id=${encodeURIComponent(pid)}`);
    check("카드: 비공개 글 → 404", cd.status === 404 && !leak(cd.data), String(cd.status));
    if (art) {
      const bl = await call(`/api/content/backlinks?kind=article&id=${encodeURIComponent(art)}`);
      check("역링크: 비공개 글 제외", bl.status === 200 && !JSON.stringify(bl.data).includes(pid), JSON.stringify(bl.data).slice(0, 200));
    }
    const rc = await call("/api/comments/recent?limit=100");
    check("최근 댓글: 비공개 글의 댓글 제외", rc.status === 200 && !JSON.stringify(rc.data).includes(`비공개댓글 ${stamp}`));
    const pv = await call(`/api/posts/${pubId}`);
    check("공개 글의 링크 블록: 비공개 글 제목 대신 '공개되지 않은 자료'", pv.status === 200 && !leak(pv.data) && JSON.stringify(pv.data).includes("공개되지 않은 자료"), JSON.stringify(pv.data).slice(0, 300));
  }
  check("회원 글쓰기는 비회원 한도와 무관", (await (async () => {
    const r = await call("/api/posts", { c: c20, method: "POST", json: { board: "help", title: `한도 뒤 회원 ${stamp}`, body: "x", is_private: true } });
    const id = r.data.id ?? r.data.post?.id;
    if (id) made.posts.push(id);
    return r.status;
  })()) === 200);
} finally {
  // ── 정리(시험 데이터) — 글·댓글·조회 기록 지우고 오늘 횟수 기록 되돌림
  const ids = made.posts.filter(Boolean).map(q).join(",") || "''";
  d1(
    `DELETE FROM comments WHERE target_type='post' AND target_id IN (${ids}); DELETE FROM content_refs WHERE from_type='post' AND from_id IN (${ids}); DELETE FROM post_views WHERE post_id IN (${ids}); ` +
      `DELETE FROM events WHERE source_post_id IN (${ids}); DELETE FROM posts WHERE id IN (${ids}); DELETE FROM rate_limits WHERE ${RL_WHERE}` +
      savedRL.map((r) => `; INSERT INTO rate_limits (key, day, n) VALUES (${q(r.key)}, ${q(r.day)}, ${Number(r.n)})`).join(""),
  );
}

console.log(`\n${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
