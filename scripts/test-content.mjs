#!/usr/bin/env node
// 소식·일정·서재·지도 API 시험 — 로컬 전용. `pnpm dev`(또는 dev:api)를 띄운 뒤 `pnpm test:content`.
// 대상:
//  1) 소식(news 게시판)·공지·일정: 글 쓰기/수정/삭제 권한(관리자·편집진 60·일반 20·비회원), 공지 고정은 관리자만,
//     일정 블록 → 달력 일정(events) 생성·수정·삭제 반영, 달력 일정 API(/api/events) 권한
//  2) 글 상태 노출: 공개/대기(pending)/비공개(hidden) — 목록엔 공개·대기만(대기는 관리자·글쓴이만, with_hidden=1),
//     hidden 은 주소로만(관리자·글쓴이), 대기 글 수 배지(/api/posts?pending_count=1), 대기·숨김 글의 일정은 달력에서 빠짐
//  3) 서재(articles): 도서 목록 순서(법종교 도서 먼저, 나머지 가나다 — 화면 공용 규칙 libraryOrder 로 정렬해 확인),
//     공개/비공개(draft) 노출, 책·장 본문 조회, 장은 책 상태를 따름
//  4) 지도: map-points·태그(테마)·카드 API — 태그의 장소 순서·구분선(sep_before)·테마 글(theme_post), 4대성지 같은 기존 태그 응답 모양,
//     테마 묶음 카드(kind=theme: 테마 소개 + 장소 페이지들을 테마 순서대로, 테마 연결 덮어쓰기(이름·페이지) > 연결된 장소 자료, 주석 번호는 페이지마다),
//     테마 연결 덮어쓰기(tag_links.label·ref_kind/ref_id)의 map-points names·pages 와 태그 저장 때 유지,
//     테마 틀(자료실 장소 탭 아래 소개·장소 화면 — 시험 테마 두 개가 같은 틀, 옆 목록 = 테마 장소 번호 줄, 제목 앞 테마 칩, 기타 자료 목록 제외, 예전 주소 넘김),
//     장소 단독 페이지 옆 목록(테마 칩 줄 + 장소 최근 등록순)·자료실 전체 탭 장소 상자 위치·테마 줄 규칙,
//     지도 테마 지도 블록(map + tag: 테마 장소 번호 마커·/map/?tag= 링크)·문단 속 사이트 링크([문구](/경로))
//  5) 비회원 페이지 캐시: 쓰기 요청 뒤 콘텐츠 버전을 올리는 규칙(src/lib/page-cache.ts changesContent·isCacheable)
//     — astro dev 에서는 페이지 캐시가 꺼져 있어 실제 HIT/MISS 는 여기서 보지 않는다(jsbeob-local-prod-verify 로 확인)
// 로컬 D1 에 시험 계정(local-dev-l20·l60·admin)을 만들고, 시험으로 만든 글·일정·책·지도 장소·태그는 끝에 지운다.
// 운영(--remote)·외부 서비스는 부르지 않는다. 대기(pending) 상태는 API 로 만드는 길이 없어 로컬 D1 로 바꾼다.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadDevPorts } from "./dev-ports.mjs";
import { libraryOrder } from "../src/lib/content-types.ts";
import { changesContent, isCacheable } from "../src/lib/page-cache.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = `http://localhost:${loadDevPorts(root).api}`;
const SITE = `http://localhost:${loadDevPorts(root).site}`;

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

// API 가 떠 있는가
try {
  await fetch(`${API}/api/me`);
} catch {
  console.error(`API(${API})에 닿지 않습니다. 먼저 pnpm dev(또는 pnpm dev:api)를 띄우세요.`);
  process.exit(2);
}

let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || !extra ? "" : `  — ${extra}`}`);
}
const section = (t) => console.log(`\n── ${t}`);
async function call(p, { c, method = "GET", json } = {}) {
  const go = () =>
    fetch(API + p, {
      method,
      body: json === undefined ? undefined : JSON.stringify(json),
      headers: {
        ...(c ? { Cookie: c } : {}),
        ...(json === undefined ? {} : { "Content-Type": "application/json" }),
        Origin: SITE,
        "User-Agent": "Mozilla/5.0 (jsbeob test-content)",
      },
    });
  // wrangler d1 명령(수 초)을 사이에 부르면 쉬던 연결이 닫혀 있을 수 있다 — GET 만 한 번 다시
  const res = await go().catch((e) => (method === "GET" ? go() : Promise.reject(e)));
  const ct = res.headers.get("Content-Type") ?? "";
  const data = ct.includes("json") ? await res.json() : await res.text();
  return { res, data, status: res.status };
}
const idOf = (r) => r.data?.id ?? r.data?.post?.id ?? r.data?.item?.id ?? null;

const stamp = `ct${Date.now().toString(36)}`;
const made = { posts: [], events: [], articles: [], points: [], tags: [], places: [] };
const c20 = cookie(20);
const c60 = cookie(60);
const c100 = cookie(100);
const U60 = "local-dev-l60";

// 일정 블록 날짜는 먼 미래(다른 일정과 안 겹치게)
const D = (n) => `2099-0${Math.floor(n / 28) + 1}-${String((n % 28) + 1).padStart(2, "0")}`;
const sch = (id, start, end, label) => ({ id, type: "schedule", start, ...(end ? { end } : {}), ...(label ? { label } : {}) });
const txt = (id, text) => ({ id, type: "text", text });
const newsPost = (c, o = {}) =>
  call("/api/posts", { c, method: "POST", json: { board: "news", title: `시험 소식 ${stamp}`, blocks: [txt("txt_a1", `본문 ${stamp}`)], ...o } });
const eventsOf = (pid) => rows(`SELECT title, start_date, end_date, category, is_public, source_block_id FROM events WHERE source_post_id=${q(pid)} ORDER BY start_date`);
const listIds = async (qs, c) => ((await call(`/api/posts?${qs}`, { c })).data.posts ?? []).map((p) => p.id);
const evRange = `/api/events?from=${D(0)}&to=2099-12-31`;
const evTitles = async (c) => ((await call(evRange, { c })).data.events ?? []).map((e) => e.title);

try {
  // ════════════════════════════════════════════════════════════
  section("1. 소식 글쓰기 권한·공지·일정 블록");
  check("비회원 소식 글쓰기 → 401", (await newsPost(null)).status === 401);
  check("일반(20) 소식 글쓰기 → 403", (await newsPost(c20)).status === 403);

  // 편집진(60): 일정 블록 두 개(하나는 이름 없음 → 글 제목), 공지 고정 요청은 무시
  const e1 = await newsPost(c60, {
    title: `편집진 소식 ${stamp}`,
    notice: true,
    blocks: [txt("txt_a1", `편집진 본문 ${stamp}`), sch("sch_a1", D(1), D(3), `행사 ${stamp}`), sch("sch_a2", D(10))],
  });
  const p60 = idOf(e1);
  if (p60) made.posts.push(p60);
  check("편집진(60) 소식 글쓰기(일정 블록 2개) → 200", e1.status === 200 && !!p60, JSON.stringify(e1.data));
  check("편집진(60)의 공지 고정(notice) 요청은 무시", rows(`SELECT is_pinned FROM posts WHERE id=${q(p60)}`)[0]?.is_pinned === 0);
  let ev = eventsOf(p60);
  check(
    "일정 블록 → events 2개(이름·기간·공개·'일정' 분류·블록 id)",
    ev.length === 2 &&
      ev[0].title === `행사 ${stamp}` && ev[0].start_date === D(1) && ev[0].end_date === D(3) && ev[0].source_block_id === "sch_a1" &&
      ev[1].title === `편집진 소식 ${stamp}` && ev[1].start_date === D(10) && ev[1].end_date === null &&
      ev.every((e) => e.is_public === 1 && e.category === "일정"),
    JSON.stringify(ev),
  );
  const g60 = await call(`/api/posts/${p60}`);
  check("글 보기: period = 일정 기간(첫 시작~마지막 끝)", g60.data.post?.period?.start === D(1) && g60.data.post?.period?.end === D(10), JSON.stringify(g60.data.post?.period));
  check("공식 게시판: 비회원에게 글쓴이는 공식 이름·실제 등록자 숨김", g60.data.post?.author?.display_name && g60.data.post?.author_id === null && !("registered_by" in g60.data.post));
  check("공식 게시판: 관리자에게는 registered_by(실제 등록자)", !!(await call(`/api/posts/${p60}`, { c: c100 })).data.post?.registered_by);
  check("비회원 달력(/api/events)에 일정이 보임", (await evTitles(null)).includes(`행사 ${stamp}`));
  check("일반(20) 일정 블록 소식 → 403", (await newsPost(c20, { blocks: [sch("sch_z1", D(1))] })).status === 403);
  const badSch = await newsPost(c60, { blocks: [sch("sch_b1", D(5), D(2))] });
  check("일정 끝나는 날이 시작일보다 앞 → 400", badSch.status === 400, JSON.stringify(badSch.data));
  if (idOf(badSch)) made.posts.push(idOf(badSch));

  // 관리자: 공지 고정
  const e2 = await newsPost(c100, { title: `관리자 공지 ${stamp}`, notice: true, blocks: [txt("txt_b1", `공지 본문 ${stamp}`), sch("sch_b2", D(20))] });
  const pAdm = idOf(e2);
  if (pAdm) made.posts.push(pAdm);
  check("관리자 소식 글쓰기 + 공지(notice) → 고정됨", e2.status === 200 && rows(`SELECT is_pinned FROM posts WHERE id=${q(pAdm)}`)[0]?.is_pinned === 1);
  const newsList = (await call("/api/posts?board=news&limit=50")).data.posts ?? [];
  check("목록: 고정 글이 맨 앞쪽(고정 글끼리 묶음)", newsList.findIndex((p) => p.id === pAdm) < newsList.findIndex((p) => p.id === p60) && newsList.find((p) => p.id === pAdm)?.is_pinned === true);
  check("목록: 일정 기간(period)이 실림", newsList.find((p) => p.id === p60)?.period?.start === D(1));
  check(
    "목록: 일정 블록별 기간(period.ranges, D데이 배지용)",
    JSON.stringify(newsList.find((p) => p.id === p60)?.period?.ranges) === JSON.stringify([{ start: D(1), end: D(3) }, { start: D(10), end: null }]),
    JSON.stringify(newsList.find((p) => p.id === p60)?.period),
  );
  // 알림 목록 탭(kind) — 일정 = 일정 블록이 든 글, 소식 = 나머지. 공지(고정)는 제 탭에서도 맨 앞, 쪽 수도 탭 기준 (2026-12-02)
  const e4 = await newsPost(c60, { title: `탭 소식 ${stamp}` });
  const pPlain = idOf(e4);
  if (pPlain) made.posts.push(pPlain);
  const kindList = async (k) => (await call(`/api/posts?board=news&limit=50&page=1${k ? `&kind=${k}` : ""}`)).data;
  const kAll = await kindList(null), kSch = await kindList("schedule"), kNews = await kindList("news");
  const tabIds = (d) => (d.posts ?? []).map((p) => p.id);
  check(
    "탭: 일정(kind=schedule)은 일정 글만, 공지 일정 글이 맨 앞",
    tabIds(kSch).includes(p60) && tabIds(kSch).includes(pAdm) && !tabIds(kSch).includes(pPlain) && kSch.posts.every((p) => !!p.period) && kSch.posts[0]?.is_pinned === true,
    JSON.stringify(tabIds(kSch)),
  );
  check("탭: 소식(kind=news)은 일정 없는 글만", tabIds(kNews).includes(pPlain) && !tabIds(kNews).includes(p60) && kNews.posts.every((p) => !p.period), JSON.stringify(tabIds(kNews)));
  check("탭: 전체 = 일정 + 소식(쪽 수·글 수도 탭 기준)", kAll.total === kSch.total + kNews.total && kSch.total < kAll.total, `${kAll.total} ${kSch.total} ${kNews.total}`);
  check("탭: 소식 탭 순서는 전체 목록 순서 그대로", JSON.stringify(tabIds(kAll).filter((x) => tabIds(kNews).includes(x))) === JSON.stringify(tabIds(kNews)));
  // 일정 탭: 공지 먼저, 그 안팎에서 D데이 임박순(진행 중 → 가까운 시작일), 끝난 일정은 뒤에 최근에 끝난 것부터
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const schKey = (p) => {
    const rs = p.period?.ranges ?? [p.period];
    const open = rs.filter((r) => (r.end ?? r.start) >= today).map((r) => (r.start <= today ? today : r.start)).sort();
    const lastEnd = rs.map((r) => r.end ?? r.start).sort().pop();
    return [p.is_pinned ? 0 : 1, open.length ? 0 : 1, open[0] ?? "", open.length ? "" : lastEnd];
  };
  const cmpKey = (a, b) => {
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return a[3] === b[3] ? 0 : a[3] > b[3] ? -1 : 1; // 끝난 일정: 최근에 끝난 것부터
  };
  const sk = (kSch.posts ?? []).map(schKey);
  check("탭: 일정 탭은 공지 먼저, D데이 임박순, 끝난 일정은 뒤(최근 끝난 것부터)", sk.every((k, i) => i === 0 || cmpKey(sk[i - 1], k) <= 0), JSON.stringify(sk));
  const pPast = idOf(await newsPost(c60, { title: `탭 지난 일정 ${stamp}`, blocks: [txt("txt_p1", "x"), sch("sch_p1", "2020-01-01", "2020-01-03")] }));
  const pSoon = idOf(await newsPost(c60, { title: `탭 곧 일정 ${stamp}`, blocks: [txt("txt_p2", "x"), sch("sch_p2", today)] }));
  made.posts.push(...[pPast, pSoon].filter(Boolean));
  const sch2 = tabIds(await kindList("schedule"));
  check("탭: 오늘 일정(D-DAY)이 다가올 일정(2099년)보다 앞, 끝난 일정은 그 뒤", sch2.indexOf(pSoon) < sch2.indexOf(p60) && sch2.indexOf(p60) < sch2.indexOf(pPast), JSON.stringify(sch2));

  // 수정 권한
  const upd60 = await call(`/api/posts/${p60}`, {
    c: c60,
    method: "PATCH",
    json: { title: `편집진 소식 고침 ${stamp}`, blocks: [txt("txt_a1", `고친 본문 ${stamp}`), sch("sch_a1", D(4), null, `행사 고침 ${stamp}`)] },
  });
  check("편집진(60) 본인 소식 수정(edit_own) → 200", upd60.status === 200, JSON.stringify(upd60.data));
  ev = eventsOf(p60);
  check("수정: 일정 블록대로 events 다시 만듦(1개, 새 날짜·이름)", ev.length === 1 && ev[0].start_date === D(4) && ev[0].end_date === null && ev[0].title === `행사 고침 ${stamp}`, JSON.stringify(ev));
  const evPublic = await evTitles(null);
  check("달력: 예전 일정은 사라지고 새 일정이 보임", evPublic.includes(`행사 고침 ${stamp}`) && !evPublic.includes(`행사 ${stamp}`));
  check("편집진(60) 남(관리자)의 소식 수정 → 403", (await call(`/api/posts/${pAdm}`, { c: c60, method: "PATCH", json: { title: "x", blocks: [txt("txt_x1", "x")] } })).status === 403);
  check("일반(20) 소식 수정 → 403", (await call(`/api/posts/${p60}`, { c: c20, method: "PATCH", json: { title: "x", blocks: [txt("txt_x1", "x")] } })).status === 403);
  check("비회원 소식 수정 → 401", (await call(`/api/posts/${p60}`, { method: "PATCH", json: { title: "x", blocks: [txt("txt_x1", "x")] } })).status === 401);
  const updAdm = await call(`/api/posts/${p60}`, { c: c100, method: "PATCH", json: { title: `편집진 소식 고침 ${stamp}`, blocks: [txt("txt_a1", `고친 본문 ${stamp}`)] } });
  check("관리자 남의 소식 수정 → 200", updAdm.status === 200);
  check("일정 블록을 모두 빼면 events 0개", eventsOf(p60).length === 0);
  // 일정 다시 넣기(아래 상태 시험에서 씀)
  await call(`/api/posts/${p60}`, { c: c60, method: "PATCH", json: { title: `편집진 소식 고침 ${stamp}`, blocks: [txt("txt_a1", `고친 본문 ${stamp}`), sch("sch_a1", D(5), null, `대기 일정 ${stamp}`)] } });
  check("편집진(60) 다시 일정 블록 → events 1개", eventsOf(p60).length === 1);
  const pin60 = await call(`/api/posts/${pAdm}`, { c: c60, method: "PATCH", json: { title: "x", notice: false, blocks: [txt("txt_x1", "x")] } });
  check("편집진(60)은 공지 해제도 못 함(남의 글 403, 고정 그대로)", pin60.status === 403 && rows(`SELECT is_pinned FROM posts WHERE id=${q(pAdm)}`)[0]?.is_pinned === 1);

  // 삭제 권한 — 소식은 delete_own=0: 편집진도 본인 글을 못 지운다
  check("편집진(60) 본인 소식 삭제 → 403(delete_own 꺼짐)", (await call(`/api/posts/${p60}`, { c: c60, method: "DELETE" })).status === 403);
  check("일반(20) 소식 삭제 → 403", (await call(`/api/posts/${pAdm}`, { c: c20, method: "DELETE" })).status === 403);
  check("비회원 소식 삭제 → 401", (await call(`/api/posts/${pAdm}`, { method: "DELETE" })).status === 401);
  const e3 = await newsPost(c60, { title: `지울 소식 ${stamp}`, blocks: [txt("txt_c1", "x"), sch("sch_c1", D(30), null, `지울 일정 ${stamp}`)] });
  const pDel = idOf(e3);
  if (pDel) made.posts.push(pDel);
  check("관리자 소식 삭제 → 200", (await call(`/api/posts/${pDel}`, { c: c100, method: "DELETE" })).status === 200);
  check("삭제: 글 상태 deleted + 일정 함께 지움", rows(`SELECT status FROM posts WHERE id=${q(pDel)}`)[0]?.status === "deleted" && eventsOf(pDel).length === 0);
  check("지운 글 보기 → 404(관리자도)", (await call(`/api/posts/${pDel}`, { c: c100 })).status === 404);
  check("지운 글 수정 → 404", (await call(`/api/posts/${pDel}`, { c: c100, method: "PATCH", json: { title: "x", blocks: [txt("txt_x1", "x")] } })).status === 404);

  // 달력 일정 API 직접
  check("비회원 일정 추가 → 401", (await call("/api/events", { method: "POST", json: { title: "x", start_date: D(40) } })).status === 401);
  check("일반(20) 일정 추가 → 403", (await call("/api/events", { c: c20, method: "POST", json: { title: "x", start_date: D(40) } })).status === 403);
  check("일정: 끝나는 날이 앞 → 400", (await call("/api/events", { c: c60, method: "POST", json: { title: "x", start_date: D(40), end_date: D(39) } })).status === 400);
  const ev1 = await call("/api/events", { c: c60, method: "POST", json: { title: `직접 일정 ${stamp}`, start_date: D(40), category: "일정", is_public: true } });
  const evId = ev1.data.event?.id;
  if (evId) made.events.push(evId);
  check("편집진(60) 일정 추가 → 201", ev1.status === 201 && !!evId, JSON.stringify(ev1.data));
  const ev2 = await call("/api/events", { c: c60, method: "POST", json: { title: `비공개 일정 ${stamp}`, start_date: D(41), category: "일정" } });
  if (ev2.data.event?.id) made.events.push(ev2.data.event.id);
  const t0 = await evTitles(null);
  check("비회원 달력: 공개 일정만(is_public=0 은 안 보임)", t0.includes(`직접 일정 ${stamp}`) && !t0.includes(`비공개 일정 ${stamp}`));
  const evEd = await call(evRange, { c: c60 });
  check("편집진(60) 달력: 비공개 일정도 보임 + can_edit", evEd.data.can_edit === true && evEd.data.events.some((e) => e.title === `비공개 일정 ${stamp}`));
  check("일반(20) 달력: can_edit=false", (await call(evRange, { c: c20 })).data.can_edit === false);
  check("일반(20) 일정 수정 → 403", (await call(`/api/events/${evId}`, { c: c20, method: "PUT", json: { title: "x" } })).status === 403);
  const evU = await call(`/api/events/${evId}`, { c: c60, method: "PUT", json: { title: `직접 일정 고침 ${stamp}`, end_date: D(42) } });
  check("편집진(60) 일정 수정 → 반영", evU.status === 200 && evU.data.event?.title === `직접 일정 고침 ${stamp}` && evU.data.event?.end_date === D(42));
  check("일정 연례 옵션은 '일정' 분류에 못 씀 → 400", (await call(`/api/events/${evId}`, { c: c60, method: "PUT", json: { is_annual: true, category: "일정" } })).status === 400);
  check("일반(20) 일정 삭제 → 403", (await call(`/api/events/${evId}`, { c: c20, method: "DELETE" })).status === 403);
  check("편집진(60) 일정 삭제 → 200, 다시 삭제 → 404", (await call(`/api/events/${evId}`, { c: c60, method: "DELETE" })).status === 200 && (await call(`/api/events/${evId}`, { c: c60, method: "DELETE" })).status === 404);

  // ════════════════════════════════════════════════════════════
  section("2. 글 상태 노출 — 공개 / 대기(pending) / 비공개(hidden)");
  const badge = async (c) => (await call("/api/posts?pending_count=1", { c })).data.pending;
  const b60before = await badge(c60);
  const b100before = await badge(c100);
  d1(`UPDATE posts SET status='pending' WHERE id=${q(p60)}`); // 대기는 API 로 만드는 길이 없어 DB 로
  const dbPendAll = rows("SELECT COUNT(*) AS n FROM posts WHERE status='pending'")[0].n;
  const dbPend60 = rows(`SELECT COUNT(*) AS n FROM posts WHERE status='pending' AND author_id=${q(U60)}`)[0].n;
  check("배지: 비회원 → 0", (await badge(null)) === 0);
  check("배지: 일반(20) → 본인 대기 글 수(DB 와 같음)", (await badge(c20)) === rows("SELECT COUNT(*) AS n FROM posts WHERE status='pending' AND author_id='local-dev-l20'")[0].n);
  check("배지: 글쓴이(60) → 본인 대기 글 수 +1", (await badge(c60)) === dbPend60 && dbPend60 === b60before + 1, `${b60before} → ${await badge(c60)} (DB ${dbPend60})`);
  check("배지: 관리자 → 전체 대기 글 수 +1", (await badge(c100)) === dbPendAll && dbPendAll === b100before + 1, `${b100before} → ${await badge(c100)} (DB ${dbPendAll})`);
  check("배지: board=news 로 좁혀도 셈", (await call("/api/posts?board=news&pending_count=1", { c: c100 })).data.pending >= 1);

  const L = "board=news&limit=50";
  const LH = `${L}&with_hidden=1`;
  check("목록(비회원, with_hidden): 대기 글 없음", !(await listIds(LH, null)).includes(p60));
  check("목록(일반 20, with_hidden): 남의 대기 글 없음", !(await listIds(LH, c20)).includes(p60));
  const own = ((await call(`/api/posts?${LH}`, { c: c60 })).data.posts ?? []).find((p) => p.id === p60);
  check("목록(글쓴이 60, with_hidden): 대기 글 보임 + is_pending·is_hidden", !!own && own.is_pending === true && own.is_hidden === true, JSON.stringify(own));
  check("목록(글쓴이 60, with_hidden 없음 = 첫 화면 소식 상자): 대기 글 없음", !(await listIds(L, c60)).includes(p60));
  check("목록(관리자, with_hidden): 대기 글 보임", (await listIds(LH, c100)).includes(p60));
  check("목록(관리자, with_hidden 없음): 대기 글 없음", !(await listIds(L, c100)).includes(p60));
  check("글 보기: 비회원 → 404", (await call(`/api/posts/${p60}`)).status === 404);
  check("글 보기: 일반(20) → 404", (await call(`/api/posts/${p60}`, { c: c20 })).status === 404);
  check("글 보기: 글쓴이(60) → 200 + is_pending", (await call(`/api/posts/${p60}`, { c: c60 })).data.post?.is_pending === true);
  check("글 보기: 관리자 → 200", (await call(`/api/posts/${p60}`, { c: c100 })).status === 200);
  check("대기 글 댓글 보기: 비회원 → 404", (await call(`/api/comments?target=post:${p60}`)).status === 404);
  check("대기 글 일정: 비회원 달력에서 빠짐", !(await evTitles(null)).includes(`대기 일정 ${stamp}`));
  check("대기 글 일정: 편집진 달력(관리)에는 보임", (await evTitles(c60)).includes(`대기 일정 ${stamp}`));
  check("일반(20) 남의 대기 글 공개 → 403", (await call(`/api/posts/${p60}/status`, { c: c20, method: "POST", json: { status: "published" } })).status === 403);
  check("상태 값 'pending' 으로 바꾸기 → 400(공개·비공개만)", (await call(`/api/posts/${p60}/status`, { c: c100, method: "POST", json: { status: "pending" } })).status === 400);
  const pub = await call(`/api/posts/${p60}/status`, { c: c100, method: "POST", json: { status: "published" } });
  check("관리자 대기 글 공개 → 200", pub.status === 200 && pub.data.status === "published");
  check("공개 뒤: 비회원 목록·달력에 보임", (await listIds(L, null)).includes(p60) && (await evTitles(null)).includes(`대기 일정 ${stamp}`));
  check("공개 뒤: 배지 되돌아옴", (await badge(c60)) === b60before && (await badge(c100)) === b100before);

  // 비공개(hidden) — 글쓴이가 스스로 숨김
  const hide = await call(`/api/posts/${p60}/status`, { c: c60, method: "POST", json: { status: "hidden" } });
  check("글쓴이(60) 본인 글 비공개(hidden) → 200", hide.status === 200);
  check("비공개: 목록(비회원·관리자·글쓴이, with_hidden 포함)에 안 나옴", !(await listIds(LH, null)).includes(p60) && !(await listIds(LH, c100)).includes(p60) && !(await listIds(LH, c60)).includes(p60));
  check("비공개: 주소로 글쓴이 → 200 + is_hidden(is_pending 없음)", await (async () => {
    const p = (await call(`/api/posts/${p60}`, { c: c60 })).data.post;
    return p?.is_hidden === true && !p.is_pending;
  })());
  check("비공개: 주소로 관리자 → 200", (await call(`/api/posts/${p60}`, { c: c100 })).status === 200);
  check("비공개: 주소로 비회원·일반(20) → 404", (await call(`/api/posts/${p60}`)).status === 404 && (await call(`/api/posts/${p60}`, { c: c20 })).status === 404);
  check("비공개: 배지에 안 셈", (await badge(c60)) === b60before);
  check("비공개 글 일정: 비회원 달력에서 빠짐", !(await evTitles(null)).includes(`대기 일정 ${stamp}`));
  check("비공개 글: 카드(content/card) → 404", (await call(`/api/content/card?kind=post&id=${p60}`)).status === 404);
  check("일반(20) 남의 글 비공개 → 403", (await call(`/api/posts/${pAdm}/status`, { c: c20, method: "POST", json: { status: "hidden" } })).status === 403);
  check("글쓴이(60) 다시 공개 → 200, 목록에 보임", (await call(`/api/posts/${p60}/status`, { c: c60, method: "POST", json: { status: "published" } })).status === 200 && (await listIds(L, null)).includes(p60));
  check("없는 글 상태 바꾸기 → 404", (await call(`/api/posts/00000000-0000-0000-0000-000000000000/status`, { c: c100, method: "POST", json: { status: "hidden" } })).status === 404);

  // ════════════════════════════════════════════════════════════
  section("3. 서재(articles) — 도서 순서·공개/비공개·장 본문");
  const order = (list) =>
    list
      .filter((a) => a.kind === "book")
      .map((a) => ({ bjg: !!a.bjg, pinned: !!a.pinned, order: a.sort_order ?? 0, title: a.title }))
      .sort(libraryOrder)
      .map((a) => a.title);
  const adminLib = (await call("/api/content/articles?section=library", { c: c100 })).data.articles ?? [];
  const BJG = ["화은당실기", "증산법종교 60년사", "상제님 유서"];
  const bjgBooks = adminLib.filter((a) => a.kind === "book" && a.bjg).map((a) => a.title);
  if (BJG.every((t) => bjgBooks.includes(t))) {
    const o = order(adminLib);
    check("도서 순서: 법종교 도서 3권이 맨 앞(화은당실기 → 60년사 → 상제님 유서)", JSON.stringify(o.slice(0, 3)) === JSON.stringify(BJG), o.join(", "));
    const rest = o.slice(bjgBooks.length);
    const ko = new Intl.Collator("ko");
    check("도서 순서: 나머지는 가나다순", rest.every((t, i) => i === 0 || ko.compare(rest[i - 1], t) <= 0), rest.join(", "));
  } else {
    console.log(`- 로컬 D1 에 법종교 도서 3권(bjg)이 없어 순서 시험 건너뜀 (있는 것: ${bjgBooks.join(", ") || "없음"})`);
  }
  check("도서 목록(관리자): 비공개(draft) 책도 실림", adminLib.some((a) => a.status === "draft") || !rows("SELECT 1 FROM articles WHERE section='library' AND parent_id IS NULL AND status='draft' LIMIT 1").length);
  const pubLib = (await call("/api/content/articles?section=library")).data.articles ?? [];
  check("도서 목록(비회원): 공개 책만", pubLib.length > 0 && pubLib.every((a) => a.status === "published"));
  check("도서 목록: 장(parent_id 있음)은 안 나옴", pubLib.every((a) => !a.parent_id) && adminLib.every((a) => !a.parent_id));
  check("도서 목록: 잘못된 section → 400", (await call("/api/content/articles?section=nope")).status === 400);

  // 시험 책 — 가나다순 맨 앞에 오도록 '가가' 로 시작(법종교 아님)
  const bookSlug = `시험책-${stamp}`;
  const mkArt = (c, o) => call("/api/admin/content/articles", { c, method: "POST", json: { section: "library", kind: "book", status: "draft", blocks: [], ...o } });
  check("편집진(60) 서재 글 만들기 → 401/403", [401, 403].includes((await mkArt(c60, { slug: `x-${stamp}`, title: "x" })).status));
  const bk = await mkArt(c100, { slug: bookSlug, title: `가가 시험책 ${stamp}`, blocks: [txt("txt_k1", `책 소개 ${stamp}`)] });
  const bookId = idOf(bk);
  if (bookId) made.articles.push(bookId);
  check("관리자 비공개 책 만들기 → 201", bk.status === 201 && !!bookId, JSON.stringify(bk.data));
  const chIds = [];
  for (const [i, so] of [[1, 2], [2, 1]]) {
    const ch = await mkArt(c100, { slug: `${bookSlug}-${i}장`, title: `제${i}장 ${stamp}`, parent_id: bookId, sort_order: so, status: "published", blocks: [txt(`txt_ch${i}`, `장${i} 본문 ${stamp}`)] });
    if (idOf(ch)) {
      chIds.push(idOf(ch));
      made.articles.unshift(idOf(ch));
    }
    check(`장 ${i} 만들기 → 201`, ch.status === 201);
  }
  check("장을 공개(published)로 보내도 비공개 책을 따라 draft", chIds.length === 2 && rows(`SELECT status FROM articles WHERE parent_id=${q(bookId)}`).every((r) => r.status === "draft"));
  const art = (slug, c) => call(`/api/content/articles/library/${encodeURIComponent(slug)}`, { c });
  check("비공개 책: 비회원 목록에 없음", !((await call("/api/content/articles?section=library")).data.articles ?? []).some((a) => a.id === bookId));
  check("비공개 책: 비회원 보기 → 404", (await art(bookSlug)).status === 404);
  check("비공개 책의 장: 비회원 보기 → 404", (await art(`${bookSlug}-1장`)).status === 404);
  check("비공개 책: 일반(20) 보기 → 404", (await art(bookSlug, c20)).status === 404);
  check("비공개 책: 카드 → 404", (await call(`/api/content/card?kind=article&id=${bookId}`)).status === 404);
  const admBook = ((await call("/api/content/articles?section=library", { c: c100 })).data.articles ?? []).find((a) => a.id === bookId);
  check("비공개 책: 관리자 목록에 draft·장 2개", admBook?.status === "draft" && admBook?.chapter_count === 2, JSON.stringify(admBook));
  check("비공개 책: 관리자 보기 → 200", (await art(bookSlug, c100)).status === 200);

  const toPub = await call(`/api/admin/content/articles/${bookId}/status`, { c: c100, method: "PUT", json: { status: "published" } });
  check("책 공개하기 → 200", toPub.status === 200, JSON.stringify(toPub.data));
  check("책을 공개하면 장도 공개", rows(`SELECT status FROM articles WHERE parent_id=${q(bookId)}`).every((r) => r.status === "published"));
  check("장은 따로 공개 상태를 못 바꿈 → 409", (await call(`/api/admin/content/articles/${chIds[0]}/status`, { c: c100, method: "PUT", json: { status: "draft" } })).status === 409);
  const pubLib2 = (await call("/api/content/articles?section=library")).data.articles ?? [];
  const pb = pubLib2.find((a) => a.id === bookId);
  check("공개 책: 비회원 목록에 장 수 2", pb?.chapter_count === 2 && pb?.bjg === false);
  const o2 = order(pubLib2);
  const nb = pubLib2.filter((a) => a.kind === "book" && a.bjg).length;
  check("공개 책: 법종교 묶음 바로 다음(가나다 맨 앞)에 놓임", o2[nb] === `가가 시험책 ${stamp}`, o2.join(", "));
  const gb = await art(bookSlug);
  check(
    "책 보기: 본문 + 장 목록(sort_order 순: 2장 → 1장)",
    gb.status === 200 && (gb.data.article?.body_html ?? "").includes(`책 소개 ${stamp}`) && JSON.stringify(gb.data.article?.chapters?.map((c) => c.title)) === JSON.stringify([`제2장 ${stamp}`, `제1장 ${stamp}`]) && gb.data.article?.book === null,
    JSON.stringify(gb.data).slice(0, 300),
  );
  const gc = await art(`${bookSlug}-1장`);
  check(
    "장 보기: 장 본문 + 책 정보 + 같은 책 장 목록",
    gc.status === 200 && (gc.data.article?.body_html ?? "").includes(`장1 본문 ${stamp}`) && gc.data.article?.book?.slug === bookSlug && gc.data.article?.chapters?.length === 2 && gc.data.article?.parent_id === bookId,
    JSON.stringify(gc.data).slice(0, 300),
  );
  const cc = await call(`/api/content/card?kind=article&id=${chIds[0]}`);
  check("장 카드: 꼬리표 = 책 제목", cc.status === 200 && cc.data.card?.label === `가가 시험책 ${stamp}`, JSON.stringify(cc.data.card ?? cc.data).slice(0, 200));
  check("없는 장 → 404", (await art(`${bookSlug}-9장`)).status === 404);
  check("책 비공개로 → 장도 비공개, 비회원 404", (await call(`/api/admin/content/articles/${bookId}/status`, { c: c100, method: "PUT", json: { status: "draft" } })).status === 200 && (await art(`${bookSlug}-2장`)).status === 404 && (await art(bookSlug)).status === 404);
  check("장이 있는 책 삭제 → 409", (await call(`/api/admin/content/articles/${bookId}`, { c: c100, method: "DELETE" })).status === 409);

  // ════════════════════════════════════════════════════════════
  section("4. 지도 — map-points·태그(테마)·카드");
  const pt = async (o) => {
    const r = await call("/api/admin/points", { c: c100, method: "POST", json: { kind: "sacred", lat: 35.7, lng: 127.0, status: "published", ...o } });
    if (idOf(r)) made.points.push(idOf(r));
    return r;
  };
  check("편집진(60) 지도 장소 만들기 → 401/403", [401, 403].includes((await call("/api/admin/points", { c: c60, method: "POST", json: { kind: "sacred", name: "x", lat: 35, lng: 127 } })).status));
  const pA = idOf(await pt({ name: `시험장소A ${stamp}` }));
  const pB = idOf(await pt({ name: `시험장소B ${stamp}` }));
  const pC = idOf(await pt({ name: `시험장소C ${stamp}`, status: "draft" }));
  const pD = idOf(await pt({ name: `시험장소D ${stamp}` }));
  check("관리자 지도 장소 4개 만들기", !!(pA && pB && pC && pD));
  // 테마 글 — 관리자 소식 글(pAdm)을 테마 자료 글로
  const tagBody = (o) => ({ name: `시험테마 ${stamp}`, slug: `시험테마-${stamp}`, color: "#AA3344", icon: "star", on_map: true, sep_before: true, theme_post_id: pAdm, points: [pB, pA, pC], description: `설명 ${stamp}`, ...o });
  check("편집진(60) 태그 만들기 → 401/403", [401, 403].includes((await call("/api/admin/tags", { c: c60, method: "POST", json: tagBody({}) })).status));
  check("없는 테마 글로 태그 → 400", (await call("/api/admin/tags", { c: c100, method: "POST", json: tagBody({ name: `x${stamp}`, slug: `x${stamp}`, theme_post_id: "no-such-post" }) })).status === 400);
  const tg = await call("/api/admin/tags", { c: c100, method: "POST", json: tagBody({}) });
  const tagId = idOf(tg);
  if (tagId) made.tags.push(tagId);
  check("관리자 테마 태그(구분선·테마 글·장소 B,A,C) → 201", tg.status === 201 && !!tagId, JSON.stringify(tg.data).slice(0, 200));
  const tg2 = await call("/api/admin/tags", { c: c100, method: "POST", json: { name: `지도밖태그 ${stamp}`, slug: `지도밖-${stamp}`, on_map: false, points: [pD] } });
  if (idOf(tg2)) made.tags.push(idOf(tg2));
  check("지도 표시 안 하는 태그(장소 D) → 201", tg2.status === 201);

  const mp = async () => (await call("/api/content/map-points")).data;
  let m = await mp();
  const ids = (m.points ?? []).map((p) => p.id);
  check("map-points: 공개 + 지도 태그 붙은 장소 A·B 보임", ids.includes(pA) && ids.includes(pB));
  check("map-points: 비공개(draft) 장소 C 안 보임", !ids.includes(pC));
  check("map-points: 지도 밖 태그만 붙은 장소 D 안 보임", !ids.includes(pD));
  const A = m.points.find((p) => p.id === pA);
  check("map-points 장소 모양: 이름·좌표·tags·색·아이콘(태그 색)", A?.name === `시험장소A ${stamp}` && A.lat === 35.7 && A.lng === 127 && A.tags?.includes(tagId) && A.color === "#AA3344" && A.icon === "star", JSON.stringify(A));
  let T = (m.tags ?? []).find((t) => t.id === tagId);
  check("태그: sep_before=true, theme_post=테마 글 id", T?.sep_before === true && T?.theme_post === pAdm, JSON.stringify(T));
  check("태그: members 는 태그에 넣은 순서(B → A), 비공개 C 빠짐", JSON.stringify(T?.members) === JSON.stringify([pB, pA]), JSON.stringify(T?.members));
  check("태그: 이름·slug·색·아이콘·설명", T?.name === `시험테마 ${stamp}` && T?.slug === `시험테마-${stamp}` && T?.color === "#AA3344" && T?.icon === "star" && T?.description === `설명 ${stamp}`);
  check("지도 밖 태그는 tags 에 없음", !(m.tags ?? []).some((t) => t.id === idOf(tg2)));
  // 모든 태그 응답 모양(4대성지 등 기존 태그 포함)
  check(
    "모든 지도 태그 모양: sep_before 참거짓, theme_post 문자열|null, members 는 보이는 장소 id",
    (m.tags ?? []).every((t) => typeof t.sep_before === "boolean" && (t.theme_post === null || typeof t.theme_post === "string") && Array.isArray(t.members) && t.members.length > 0 && t.members.every((x) => ids.includes(x))),
  );
  const four = (m.tags ?? []).find((t) => t.name === "4대성지");
  if (four) check(`기존 4대성지 태그: 장소 ${four.members.length}곳, 구분선 ${four.sep_before}, 테마 글 ${four.theme_post ?? "없음"}`, four.members.length > 0);
  else {
    // 태그는 있어도 붙은 공개 장소가 없으면 지도 칩에서 빠지는 것이 맞다
    const n = rows("SELECT COUNT(*) AS n FROM tags t JOIN tag_links tl ON tl.tag_id=t.id AND tl.owner_type='point' JOIN map_points mp ON mp.id=tl.owner_id AND mp.status='published' WHERE t.name='4대성지' AND t.on_map=1 AND t.status='active'")[0].n;
    if (n) check("기존 4대성지 태그: 공개 장소가 있는데 tags 에 없음", false, `공개 장소 ${n}곳`);
    else console.log("- 로컬 D1 의 4대성지 태그에 공개 장소가 없어(또는 태그 없음) 지도 칩에서 빠짐 — 모양 시험 건너뜀");
  }

  // 테마 글 숨기면 theme_post 가 빠짐
  await call(`/api/posts/${pAdm}/status`, { c: c100, method: "POST", json: { status: "hidden" } });
  T = ((await mp()).tags ?? []).find((t) => t.id === tagId);
  check("테마 글을 비공개로 → theme_post=null(태그는 그대로)", !!T && T.theme_post === null, JSON.stringify(T));
  await call(`/api/posts/${pAdm}/status`, { c: c100, method: "POST", json: { status: "published" } });
  check("테마 글 다시 공개 → theme_post 돌아옴", ((await mp()).tags ?? []).find((t) => t.id === tagId)?.theme_post === pAdm);
  const tu = await call(`/api/admin/tags/${tagId}`, { c: c100, method: "PUT", json: tagBody({ sep_before: false, theme_post_id: null, points: [pA, pB] }) });
  T = ((await mp()).tags ?? []).find((t) => t.id === tagId);
  check("태그 수정: 구분선 끔·테마 글 뺌·순서 A → B", tu.status === 200 && T?.sep_before === false && T?.theme_post === null && JSON.stringify(T?.members) === JSON.stringify([pA, pB]), JSON.stringify(T));
  // 카드
  const cA = await call(`/api/content/card?kind=point&id=${pA}`);
  check("카드(point): 공개 장소 → 200 + 이름", cA.status === 200 && cA.data.card?.title === `시험장소A ${stamp}` && cA.data.card?.kind === "point");
  check("카드(point): 비공개 장소 → 404", (await call(`/api/content/card?kind=point&id=${pC}`)).status === 404);
  const cP = await call(`/api/content/card?kind=post&id=${pAdm}`);
  check("카드(post): 공개 소식 글 → 200", cP.status === 200 && (cP.data.card?.body_html ?? "").includes(`공지 본문 ${stamp}`), JSON.stringify(cP.data).slice(0, 200));
  check("카드: 잘못된 id → 400", (await call(`/api/content/card?kind=point&id=`)).status === 400);
  // 테마 묶음 카드(2026-12-02) — 소개 글 + 장소 페이지(테마 순서). A 자리 = A 에 연결한 장소 자료, B 자리 = 테마 연결 덮어쓰기(이름·소개 글)
  await call(`/api/admin/tags/${tagId}`, { c: c100, method: "PUT", json: tagBody({ theme_post_id: pAdm, points: [pB, pA, pC] }) });
  const plR = await call("/api/admin/content/places", { c: c100, method: "POST", json: { kind: "landmark", slug: `시험장소자료-${stamp}`, name: `장소자료A ${stamp}`, summary: `장소요약 ${stamp}`, status: "published", blocks: [{ type: "text", text: `장소본문 ${stamp}[1]` }, { type: "text", text: `[1] 장소주석 ${stamp}` }] } });
  const plA = idOf(plR);
  if (plA) made.places.push(plA);
  const ptA = (await call(`/api/admin/points/${pA}`, { c: c100 })).data;
  const ptAItem = ptA.item ?? ptA.point ?? ptA;
  const linkA = await call(`/api/admin/points/${pA}`, { c: c100, method: "PUT", json: { ...ptAItem, kind: "sacred", lat: 35.7, lng: 127.0, status: "published", place_id: plA, tags: [tagId] } });
  check("지도 장소 A 에 장소 자료 연결 → 200", !!plA && linkA.status === 200, JSON.stringify(linkA.data).slice(0, 200));
  const arR = await call("/api/admin/content/articles", { c: c100, method: "POST", json: { section: "about", kind: "anthem", slug: `시험본부-${stamp}`, title: `시험본부 ${stamp}`, status: "published", blocks: [{ type: "text", text: `본부본문 ${stamp}[1]` }, { type: "text", text: `[1] 본부주석 ${stamp}` }] } });
  const arB = idOf(arR);
  if (arB) made.articles.push(arB);
  check("B 자리에 띄울 소개 글 → 201", arR.status === 201 && !!arB, JSON.stringify(arR.data).slice(0, 200));
  // 테마 연결 덮어쓰기(관리 화면 UI 없음 — DB 로): 이 테마 안에서 B = 이름 '시험본부자리', 페이지 = 소개 글
  const ovB = `tag_id=${q(tagId)} AND owner_type='point' AND owner_id=${q(pB)}`;
  d1(`UPDATE tag_links SET label=${q(`시험본부자리 ${stamp}`)}, ref_kind='article', ref_id=${q(arB)} WHERE ${ovB}`);
  T = ((await mp()).tags ?? []).find((t) => t.id === tagId);
  check("map-points 태그: names·pages = 덮어쓴 장소만(B)", T?.names?.[pB] === `시험본부자리 ${stamp}` && T?.pages?.[pB]?.kind === "article" && T?.pages?.[pB]?.id === arB && !(pA in (T?.names ?? {})) && !(pA in (T?.pages ?? {})), JSON.stringify(T));
  check("map-points 장소: B 원래 이름 그대로", (await mp()).points.find((p) => p.id === pB)?.name === `시험장소B ${stamp}`);
  check(
    "모든 지도 태그 모양: names·pages 는 members 안 장소만, pages = {kind,id}",
    ((await mp()).tags ?? []).every((t) => t.names && t.pages && Object.keys(t.names).every((x) => t.members.includes(x)) && Object.entries(t.pages).every(([x, v]) => t.members.includes(x) && ["article", "place", "post"].includes(v.kind) && typeof v.id === "string")),
  );
  const cT = await call(`/api/content/card?kind=theme&id=${pAdm}`);
  const th = cT.data.card?.body_html ?? "";
  const partIds = [...th.matchAll(/data-theme-point="([^"]+)"/g)].map((x) => x[1]);
  check("카드(theme): 200, kind=theme, 소개 글 본문이 맨 앞", cT.status === 200 && cT.data.card?.kind === "theme" && th.indexOf(`공지 본문 ${stamp}`) >= 0 && th.indexOf(`공지 본문 ${stamp}`) < th.indexOf("data-theme-point"), th.slice(0, 200));
  check("카드(theme): 장소 자리 = 테마 순서(B → A), 비공개 C 빠짐", JSON.stringify(partIds) === JSON.stringify([pB, pA]), JSON.stringify(partIds));
  const partOf = (id) => th.slice(th.indexOf(`data-theme-point="${id}"`)).split('<section class="theme-part"')[0];
  check("카드(theme): B 자리 = 덮어쓴 이름(제목 줄) + 덮어쓴 페이지(소개 글 본문)", partOf(pB).includes(`시험본부자리 ${stamp}</h3>`) && partOf(pB).includes(`본부본문 ${stamp}`), partOf(pB).slice(0, 300));
  check("카드(theme): A 자리 = 연결한 장소 자료(이름·요약·본문)", partOf(pA).includes(`장소자료A ${stamp}`) && partOf(pA).includes(`장소요약 ${stamp}`) && partOf(pA).includes(`장소본문 ${stamp}`));
  check("카드(theme): 주석은 페이지마다 [1] 부터(각 자리에 fn-1)", partOf(pA).includes('id="fn-1"') && partOf(pB).includes('id="fn-1"') && partOf(pA).includes('data-note="1"'));
  const cPB = await call(`/api/content/card?kind=point&id=${pB}`);
  check("카드(point): 테마 밖(장소 카드)은 덮어쓰기 안 따름 — B 원래 이름", cPB.data.card?.title === `시험장소B ${stamp}` && !(cPB.data.card?.body_html ?? "").includes(`본부본문 ${stamp}`));
  // 이름만 덮어쓰기 → 페이지는 원래대로(연결 자료 없으면 지도 장소 설명만), 페이지만 → 제목은 그 페이지 제목
  d1(`UPDATE tag_links SET ref_kind=NULL, ref_id=NULL WHERE ${ovB}`);
  let thx = (await call(`/api/content/card?kind=theme&id=${pAdm}`)).data.card?.body_html ?? "";
  const partX = (id) => thx.slice(thx.indexOf(`data-theme-point="${id}"`)).split('<section class="theme-part"')[0];
  check("카드(theme): 이름만 덮어쓰기 → 제목 = 덮어쓴 이름, 본문은 원래(소개 글 없음)", partX(pB).includes(`시험본부자리 ${stamp}</h3>`) && !partX(pB).includes(`본부본문 ${stamp}`));
  d1(`UPDATE tag_links SET label=NULL, ref_kind='article', ref_id=${q(arB)} WHERE ${ovB}`);
  thx = (await call(`/api/content/card?kind=theme&id=${pAdm}`)).data.card?.body_html ?? "";
  check("카드(theme): 페이지만 덮어쓰기 → 제목 = 그 페이지 제목", partX(pB).includes(`시험본부 ${stamp}</h3>`) && partX(pB).includes(`본부본문 ${stamp}`));
  d1(`UPDATE tag_links SET ref_kind='post', ref_id=${q(pAdm)} WHERE ${ovB}`);
  thx = (await call(`/api/content/card?kind=theme&id=${pAdm}`)).data.card?.body_html ?? "";
  check("카드(theme): 페이지 = 글(post) 도 됨", partX(pB).includes(`공지 본문 ${stamp}`));
  d1(`UPDATE tag_links SET ref_kind='bogus', ref_id=${q(arB)} WHERE ${ovB}`);
  thx = (await call(`/api/content/card?kind=theme&id=${pAdm}`)).data.card?.body_html ?? "";
  check("카드(theme)·map-points: 잘못된 자료 종류는 무시(원래 페이지)", !partX(pB).includes(`본부본문 ${stamp}`) && !(pB in ((((await mp()).tags ?? []).find((t) => t.id === tagId))?.pages ?? {})));
  d1(`UPDATE tag_links SET label=${q(`시험본부자리 ${stamp}`)}, ref_kind='article', ref_id=${q(arB)} WHERE ${ovB}`);
  // 태그 저장(장소 순서 바꿈·장소 빼고 넣기)에도 남은 장소의 덮어쓰기는 유지
  await call(`/api/admin/tags/${tagId}`, { c: c100, method: "PUT", json: tagBody({ theme_post_id: pAdm, points: [pA, pB, pC] }) });
  const ovRow = () => rows(`SELECT label, ref_kind, ref_id, sort_order FROM tag_links WHERE ${ovB}`)[0];
  check("태그 저장(순서 A → B): B 덮어쓰기 유지, 순서만 바뀜", ovRow()?.label === `시험본부자리 ${stamp}` && ovRow()?.ref_id === arB && ovRow()?.sort_order === 1, JSON.stringify(ovRow()));
  await call(`/api/admin/tags/${tagId}`, { c: c100, method: "PUT", json: tagBody({ theme_post_id: pAdm, points: [pA, pC] }) });
  check("태그 저장(B 뺌): B 연결 지워짐", !ovRow());
  await call(`/api/admin/tags/${tagId}`, { c: c100, method: "PUT", json: tagBody({ theme_post_id: pAdm, points: [pB, pA, pC] }) });
  check("태그 저장(B 다시 넣음): 덮어쓰기 없이 새로", ovRow() && ovRow().label === null && ovRow().ref_id === null);
  const cPA = await call(`/api/content/card?kind=point&id=${pA}`);
  check("카드(point): 장소 자료가 연결된 장소는 그 장소 페이지 본문", (cPA.data.card?.body_html ?? "").includes(`장소본문 ${stamp}`) && cPA.data.card?.href === `/archive/places/${encodeURIComponent(`시험장소자료-${stamp}`)}/`, JSON.stringify(cPA.data.card ?? cPA.data).slice(0, 200));
  // 테마 틀(2026-12-02) — 소개 글이 지정된 모든 지도 테마에 같은 틀: 자료실 '장소' 탭 아래 /archive/places/<태그 slug>/(소개)·/<지도 장소 id>/(장소 화면).
  // 시험 테마 1(소개 글 = 소식 글 pAdm)과 시험 테마 2(소개 글 = 기타 자료 글, 가짜)가 같은 틀로 나오는지 본다.
  d1(`UPDATE tag_links SET ref_kind='article', ref_id=${q(arB)} WHERE ${ovB}`);
  const etcR = await call("/api/posts", { c: c100, method: "POST", json: { board: "etc", category: "etc", title: `시험테마글2 ${stamp}`, blocks: [txt("txt_t2", `테마2 소개 ${stamp}`)] } });
  const pEtc = idOf(etcR);
  if (pEtc) made.posts.push(pEtc);
  const tg3 = await call("/api/admin/tags", { c: c100, method: "POST", json: tagBody({ name: `시험테마2 ${stamp}`, slug: `시험테마2-${stamp}`, theme_post_id: pEtc, points: [pA, pB] }) });
  if (idOf(tg3)) made.tags.push(idOf(tg3));
  check("시험 테마 2(소개 글 = 기타 자료 글) 만들기", !!pEtc && !!idOf(tg3), JSON.stringify(etcR.data).slice(0, 200));
  const themes = (await call("/api/content/themes")).data.themes ?? [];
  const site = async (p) => {
    const r = await fetch(SITE + p, { redirect: "manual" });
    return { status: r.status, loc: r.headers.get("location"), html: r.status === 200 ? await r.text() : "" };
  };
  // 옆 목록 모델(SideList data-page-model JSON, 2026-12-04 PR-2) — 옆 목록·모바일 목록 시트가 같은 모델로 그린다
  const modelOf = (h) => {
    const m = h.match(/data-page-model="([^"]*)"/);
    if (!m) return null;
    try {
      return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
    } catch {
      return null;
    }
  };
  // 지금 줄: 옆 목록 모델의 on 줄(없으면 화면의 aria-current 링크)
  const cur = (h) => modelOf(h)?.items?.find((i) => i.on)?.title ?? (h.match(/<a [^>]*aria-current="page"[^>]*data-title="([^"]*)"/) ?? [])[1] ?? null;
  // 덮어쓰기는 테마마다 — 테마 1 의 B 만 소개 글로 덮어썼다(테마 2 의 B 는 연결 자료가 없어 페이지 없음)
  for (const [label, slug, post, order, bPage] of [
    ["테마 1", `시험테마-${stamp}`, pAdm, [pB, pA], true],
    ["테마 2", `시험테마2-${stamp}`, pEtc, [pA, pB], false],
  ]) {
    const th = themes.find((t) => t.key === slug);
    const href = `/archive/places/${encodeURIComponent(slug)}/`;
    check(`${label}: /api/content/themes 에 있음(소개 글·주소)`, th?.post?.id === post && th?.href === href, JSON.stringify(th));
    const tp = (await call(`/api/content/theme-points?post=${post}`)).data.points ?? [];
    check(`${label}: theme-points = 테마 순서, 비공개 빠짐`, JSON.stringify(tp.map((p) => p.id)) === JSON.stringify(order), JSON.stringify(tp.map((p) => p.id)));
    check(`${label}: 장소 페이지 = A 연결 장소 자료, B ${bPage ? "덮어쓴 소개 글" : "없음"}`, tp.find((p) => p.id === pA)?.href?.startsWith("/archive/places/") && tp.find((p) => p.id === pB)?.href === (bPage ? `/about/${encodeURIComponent(`시험본부-${stamp}`)}/` : null));
    const intro = await site(href);
    // 2026-12-02 오너 결정: 테마 안 옆 목록 = 맨 위 테마 줄(지도 테마 칩 + 소개 글 제목, 누르면 소개 화면) + 그 테마 장소 번호 줄(ThemeRows). 제목 앞 지도 테마 칩(ThemeChip)
    const sideOf = (h) => h.slice(h.indexOf("data-page-list"), h.indexOf("</aside>", h.indexOf("data-page-list")));
    const chipOf = (h) => (h.match(/class="th-chip is-btn[^"]*" href="([^"]*)"[^>]*>(?:<!--[^>]*-->)?<span class="dot[^"]*"[^>]*><\/span>(?:<!--[^>]*-->)?([^<]*)</) ?? []).slice(1);
    const themeSide = (h) => {
      const m = modelOf(sideOf(h));
      return !!m?.theme && sideOf(h).includes("th-rows") && m.theme.head?.href === href && m.theme.head?.title === th?.post?.title && m.theme.head?.theme?.label === th?.name;
    };
    check(
      `${label}: 소개 화면 200 · 장소 탭 켜짐 · 옆 목록 = 테마 줄(지도 테마 칩 + 소개 글 제목, 지금 줄) + 테마 장소 번호 줄 · 제목 앞 테마 칩(글 화면 props)`,
      intro.status === 200 && /class="[^"]*\bon\b[^"]*"[^>]*href="\/archive\/places\/"|href="\/archive\/places\/"[^>]*aria-current="page"/.test(intro.html) && themeSide(intro.html) && cur(sideOf(intro.html)) === th?.post?.title && intro.html.includes(`data-title="시험장소A ${stamp}"`) && intro.html.includes(`href="${href}${pA}/"`) && intro.html.includes("themeChip"),
      `${intro.status} side=${themeSide(intro.html)}`,
    );
    const a = await site(`${href}${pA}/`);
    check(`${label}: 장소 화면 A = 장소 자료 본문 · 제목 '장소 — 소개 글' · 옆 목록(번호 줄)·번호 목록에서 A 강조`, a.status === 200 && a.html.includes(`장소본문 ${stamp}`) && a.html.includes(`<title>시험장소A ${stamp} — ${th?.post?.title}`) && cur(a.html) === `시험장소A ${stamp}` && themeSide(a.html) && /<a [^>]*(?:class="[^"]*\bon\b[^"]*"[^>]*aria-current="page"|aria-current="page"[^>]*class="[^"]*\bon\b[^"]*")[^>]*>[^<]*<span[^]*?시험장소A/.test(sideOf(a.html)), `${a.status} cur=${cur(a.html)}`);
    const [chipHref, chipLabel] = chipOf(a.html);
    check(`${label}: 장소 화면 제목 앞 테마 칩 = 지도 테마 이름(태그)·누르면 테마 소개`, chipHref === href && chipLabel === th?.name, `${chipHref} ${chipLabel}`);
    const b = await site(`${href}${pB}/`);
    if (bPage) check(`${label}: 장소 화면 B = 덮어쓴 소개 글 본문`, b.status === 200 && b.html.includes(`본부본문 ${stamp}`) && cur(b.html) === `시험장소B ${stamp}`, `${b.status}`);
    else check(`${label}: 페이지 없는 장소 B → 장소 화면 404, 옆 목록에 없음`, b.status === 404 && !intro.html.includes(`data-title="시험장소B ${stamp}"`), `${b.status}`);
    check(`${label}: 테마에 없는 장소 키 → 404`, (await site(`${href}${pD}/`)).status === 404);
  }
  // 장소 단독 페이지도 자료실 틀(ArchiveFrame) — 탭 줄 '장소' 켜짐, 옆 목록 = 테마 줄(지도 테마 칩) → 구분선 → 장소 최근 등록순(번호 없음), 지금 장소 강조, 제목 앞 테마 칩 없음
  const plHref = `/archive/places/${encodeURIComponent(`시험장소자료-${stamp}`)}/`;
  const solo = await site(plHref);
  const tabOn = (h) => /<a href="\/archive\/places\/"[^>]*aria-current="page"/.test(h.replace(/ data-astro[^ >]*/g, ""));
  const t1 = themes.find((t) => t.key === `시험테마-${stamp}`);
  check(
    "장소 단독 페이지: 자료실 탭 줄('장소' 켜짐) · 옆 목록 = 테마 줄(지도 테마 칩 data-theme-label) + 구분선 + 장소 · 지금 장소 강조 · 이전/다음 · 번호 줄·제목 앞 테마 칩 없음",
    solo.status === 200 && tabOn(solo.html) && cur(solo.html) === `장소자료A ${stamp}` && !!modelOf(solo.html)?.items?.some((i) => i.title === t1?.post?.title && i.theme?.label === t1?.name) && !!modelOf(solo.html)?.items?.some((i) => i.sep) && solo.html.includes("data-doc-pager") && !modelOf(solo.html)?.theme && !solo.html.includes("th-chip is-btn"),
    `${solo.status} tab=${tabOn(solo.html)} cur=${cur(solo.html)}`,
  );
  {
    const ixAll = (await call("/api/content/place-index")).data.items ?? [];
    const want = [...ixAll].sort((x, y) => String(y.created_at ?? "").localeCompare(String(x.created_at ?? ""))).map((x) => x.name);
    const side = solo.html.slice(solo.html.indexOf("data-page-list"), solo.html.indexOf("</aside>", solo.html.indexOf("data-page-list")));
    const got = (modelOf(side)?.items ?? []).filter((i) => i.marker).map((i) => i.title);
    check("장소 단독 페이지 옆 목록: 장소 = 최근 등록순(자료실 '전체' 탭 장소 상자와 같은 규칙), 장소 줄에 지도 마커 표시", got.length > 0 && JSON.stringify(got) === JSON.stringify(want), `${JSON.stringify(got)} vs ${JSON.stringify(want)}`);
  }
  const inTheme = await site(`/archive/places/${encodeURIComponent(`시험테마-${stamp}`)}/${pA}/`);
  check("같은 장소라도 테마 안에서는 옆 목록 = 테마 장소 번호 줄(장소 탭 목록 아님)", tabOn(inTheme.html) && cur(inTheme.html) === `시험장소A ${stamp}` && !modelOf(inTheme.html)?.items?.some((i) => i.sep) && !!modelOf(inTheme.html)?.theme);
  {
    // 자료실 '전체' 탭 — 장소 상자는 오른쪽 열 '기타 자료' 위, 테마 줄은 제목 앞 지도 테마 칩(집 아이콘 아님)
    const arc = (await site("/archive/")).html;
    const sideCol = arc.slice(arc.indexOf('class="lib-side'));
    const mainCol = arc.slice(arc.indexOf('class="lib-main'), arc.indexOf('class="lib-side'));
    const pi = sideCol.indexOf('id="sec-places"');
    check("자료실 '전체' 탭: 장소 상자 = 오른쪽 열 맨 위(기타 자료 위), 왼쪽 열에 없음", pi >= 0 && !mainCol.includes('id="sec-places"') && sideCol.indexOf("lib-guide") > pi, `${pi}`);
    const tRow = sideCol.slice(sideCol.indexOf(`href="${t1?.href}"`), sideCol.indexOf("</a>", sideCol.indexOf(`href="${t1?.href}"`)));
    check("자료실 '전체' 탭: 테마 줄 = 지도 테마 칩(이름) + 소개 글 제목, 마커 아이콘 없음", tRow.includes("th-chip") && tRow.includes(t1?.name) && tRow.includes(t1?.post?.title) && !tRow.includes('class="mk'), tRow.slice(0, 200));
    const tab = (await site("/archive/places/")).html;
    const tabRow = tab.slice(tab.indexOf(`href="${t1?.href}"`), tab.indexOf("</a>", tab.indexOf(`href="${t1?.href}"`)));
    check("장소 탭: 테마 줄 = 같은 지도 테마 칩(목록마다 같은 줄 규칙)", tabRow.includes("th-chip") && tabRow.includes(t1?.name) && !tabRow.includes('class="mk'), tabRow.slice(0, 200));
  }
  check("기타 자료 목록에서 테마 소개 글 빠짐", !(((await call("/api/library/posts?category=etc&limit=50")).data.items ?? []).some((p) => p.id === pEtc)));
  const old = await site(`/archive/etc/${pEtc}/`);
  check("예전 주소 /archive/etc/<글>/ → 301 테마 주소", old.status === 301 && (old.loc ?? "").endsWith(`/archive/places/${encodeURIComponent(`시험테마2-${stamp}`)}/`), `${old.status} ${old.loc}`);
  check("카드(post) 주소도 테마 주소", (await call(`/api/content/card?kind=post&id=${pEtc}`)).data.card?.href === `/archive/places/${encodeURIComponent(`시험테마2-${stamp}`)}/`);
  {
    // 소개 글 없는 테마(2026-12-04 일반화) — 모든 지도 테마가 같은 틀: 테마 목록, 소개 화면(제목 = 테마 이름 + 테마 칩 + 번호 목록, 본문만 없음),
    // 테마 안 장소 화면, 장소 탭·'전체' 탭 테마 줄, 사이트맵. 소개 글 유무는 본문 있음/없음 차이뿐
    const slug3 = `시험테마3-${stamp}`;
    const name3 = `시험테마3 ${stamp}`;
    const tg4 = await call("/api/admin/tags", { c: c100, method: "POST", json: tagBody({ name: name3, slug: slug3, theme_post_id: null, points: [pA, pB, pC] }) });
    if (idOf(tg4)) made.tags.push(idOf(tg4));
    const href3 = `/archive/places/${encodeURIComponent(slug3)}/`;
    const th3 = ((await call("/api/content/themes")).data.themes ?? []).find((t) => t.key === slug3);
    check("소개 글 없는 테마: /api/content/themes 에 있음(post=null, 주소)", !!idOf(tg4) && th3?.post === null && th3?.href === href3 && th3?.name === name3, JSON.stringify(th3));
    const tp3 = (await call(`/api/content/theme-points?tag=${encodeURIComponent(slug3)}`)).data.points ?? [];
    check("소개 글 없는 테마: theme-points?tag= = 테마 순서, 비공개 C 빠짐", JSON.stringify(tp3.map((p) => p.id)) === JSON.stringify([pA, pB]), JSON.stringify(tp3.map((p) => p.id)));
    check("theme-points?tag= 없는 태그 → 빈 목록", ((await call(`/api/content/theme-points?tag=no-such-${stamp}`)).data.points ?? []).length === 0);
    const intro3 = await site(href3);
    const side3 = intro3.html.slice(intro3.html.indexOf("data-page-list"), intro3.html.indexOf("</aside>", intro3.html.indexOf("data-page-list")));
    const chip3 = (h) => (h.match(/class="th-chip is-btn[^"]*" href="([^"]*)"[^>]*>(?:<!--[^>]*-->)?<span class="dot[^"]*"[^>]*><\/span>(?:<!--[^>]*-->)?([^<]*)</) ?? []).slice(1);
    check(
      "소개 글 없는 테마: 소개 화면 200 · 제목 = 테마 이름 · 제목 앞 테마 칩(누르면 이 화면) · 옆 목록 = 테마 줄(지금 줄) + 번호 줄 · 본문 번호 목록",
      intro3.status === 200 && intro3.html.includes(`<title>${name3}`) && JSON.stringify(chip3(intro3.html)) === JSON.stringify([href3, name3]) &&
        modelOf(side3)?.theme?.head?.href === href3 && modelOf(side3)?.theme?.head?.title === name3 && modelOf(side3)?.theme?.head?.theme?.label === name3 && cur(side3) === name3 && intro3.html.includes(`href="${href3}${pA}/"`) && (intro3.html.match(/class="th-rows/g) ?? []).length >= 2,
      `${intro3.status} chip=${chip3(intro3.html)} cur=${cur(side3)}`,
    );
    const a3 = await site(`${href3}${pA}/`);
    check("소개 글 없는 테마: 장소 화면 A = 장소 자료 본문 · 제목 '장소 — 테마 이름' · 제목 앞 테마 칩", a3.status === 200 && a3.html.includes(`장소본문 ${stamp}`) && a3.html.includes(`<title>시험장소A ${stamp} — ${name3}`) && JSON.stringify(chip3(a3.html)) === JSON.stringify([href3, name3]), `${a3.status}`);
    const tab3 = (await site("/archive/places/")).html;
    const row3 = tab3.slice(tab3.indexOf(`href="${href3}"`), tab3.indexOf("</a>", tab3.indexOf(`href="${href3}"`)));
    check("소개 글 없는 테마: 장소 탭 테마 줄 = 지도 테마 칩 + 테마 이름", tab3.includes(`href="${href3}"`) && row3.includes("th-chip") && row3.includes(name3), row3.slice(0, 200));
    const sm = await (await fetch(SITE + "/sitemap-content.xml")).text();
    check("소개 글 없는 테마: 사이트맵에 테마 주소", sm.includes(encodeURI(decodeURI(href3))));
    // 아래 '태그 숨김' 시험이 A·B 를 이 테마로 보이지 않게 — 테마 2 처럼 여기서 지운다
    await call(`/api/admin/tags/${idOf(tg4)}`, { c: c100, method: "DELETE" });
  }
  await call(`/api/admin/tags/${idOf(tg3)}`, { c: c100, method: "DELETE" });
  d1(`UPDATE tag_links SET ref_kind=NULL, ref_id=NULL WHERE ${ovB}`);
  // 지도 테마 지도 블록(map + tag, 2026-12-02) — 테마 장소 전부(공개만, 테마 순서·이름 덮어쓰기) 번호 마커 + '지도에서 보기 →'(/map/?tag=)
  // 문단 속 사이트 링크 [문구](/경로) — 사이트 안 경로만 링크, 검색용 글자(body_md)는 문구만
  const tagSlug = `시험테마-${stamp}`;
  const tmBlocks = (tag, extra = []) => [
    txt("txt_tm", `순례 [가 곳](/archive/places/${tagSlug}/${pA}/) → [밖](https://example.com/) → [나 곳](//evil.example/)[1]`),
    { id: "map_tm", type: "map", tag },
    txt("txt_tn", "[1] 주석"),
    ...extra,
  ];
  const tmSave = (blocks) => call(`/api/posts/${pEtc}`, { c: c100, method: "PATCH", json: { title: `시험테마글2 ${stamp}`, category: "etc", blocks } });
  d1(`UPDATE tag_links SET label=${q(`시험본부자리 ${stamp}`)} WHERE ${ovB}`);
  const tmS = await tmSave(tmBlocks(tagId));
  const tmGet = async () => (await call(`/api/posts/${pEtc}?count=0`, { c: c100 })).data.post ?? {};
  let tmP = await tmGet();
  const tmHtml = tmP.body_html ?? "";
  const tmFig = tmHtml.slice(tmHtml.indexOf('id="b-map_tm"'), tmHtml.indexOf("</figure>", tmHtml.indexOf('id="b-map_tm"')));
  const tmPts = (() => {
    try {
      return JSON.parse((tmFig.match(/data-points="([^"]*)"/)?.[1] ?? "[]").replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
    } catch {
      return [];
    }
  })();
  check("지도 테마 블록 저장 → 200, 블록 = {type:map, tag}", tmS.status === 200 && (tmP.blocks ?? []).some((b) => b.id === "map_tm" && b.tag === tagId && !b.point && b.view_kind === "지도 테마"), JSON.stringify(tmS.data).slice(0, 200));
  check("지도 테마 블록: 테마 장소 = 테마 순서(B → A), 비공개 C 빠짐, 번호 1·2, 테마 안 이름 덮어쓰기, 좌표·태그 색", JSON.stringify(tmPts.map((x) => [x.n, x.name])) === JSON.stringify([[1, `시험본부자리 ${stamp}`], [2, `시험장소A ${stamp}`]]) && tmPts.every((x) => x.lat === 35.7 && x.lng === 127 && x.color === "#AA3344"), JSON.stringify(tmPts));
  check("지도 테마 블록: data-map-tag + 링크 '지도에서 보기 →' = /map/?tag=<태그 slug>, 장소 지도(data-map-point) 아님", tmFig.includes(`data-map-tag="${tagId}"`) && !tmFig.includes("data-map-point") && tmFig.includes(`href="/map/?tag=${encodeURIComponent(tagSlug)}"`) && tmFig.includes("지도에서 보기 →"), tmFig.slice(0, 300));
  const tmTxt = tmHtml.slice(tmHtml.indexOf('id="b-txt_tm"'), tmHtml.indexOf("</section>", tmHtml.indexOf('id="b-txt_tm"')));
  check("문단 속 사이트 링크: [문구](/경로) → <a href>, 바깥 주소·// 주소는 글자 그대로, 주석 [1] 은 그대로", tmTxt.includes(`<a href="/archive/places/${tagSlug}/${pA}/">가 곳</a>`) && tmTxt.includes("[밖](https://example.com/)") && tmTxt.includes("[나 곳](//evil.example/)") && tmTxt.includes('data-note="1"'), tmTxt);
  check("검색용 글자(body_md): 링크 표기는 문구만, 지도 테마 블록은 테마 이름", (tmP.body_md ?? "").includes("순례 가 곳 → [밖]") && !(tmP.body_md ?? "").includes(`(/archive/places/`) && (tmP.body_md ?? "").includes(`시험테마 ${stamp}`), tmP.body_md);
  check("지도 테마 블록: 없는 태그 → 400", (await tmSave(tmBlocks("tag-no-such"))).status === 400);
  check("지도 테마 블록: 지도에 안 보이는 태그 → 400", (await tmSave(tmBlocks(idOf(tg2)))).status === 400);
  await tmSave(tmBlocks(tagId, [{ id: "map_tp", type: "map", point: pA, tag: tagId }]));
  check("지도 블록에 장소·테마 둘 다 → 장소 지도(point)만 남음", ((await tmGet()).blocks ?? []).some((b) => b.id === "map_tp" && b.point === pA && !b.tag));
  await tmSave(tmBlocks(tagId)); // 장소 지도 블록을 빼 둔다(자료 속 지도 블록이 있으면 태그 없이도 지도에 보여 아래 '태그 숨김' 시험이 달라진다)
  // 자료실 '장소' 탭(place-index, 2026-12-02) — 법종교 밖 장소만(연결된 지도 장소 kind sacred·general), 지도 테마 순서 묶음, 마커 색·아이콘(장소별 덮어쓰기 포함), 비공개는 관리자만
  const plDraftR = await call("/api/admin/content/places", { c: c100, method: "POST", json: { kind: "landmark", slug: `시험장소비공개-${stamp}`, name: `장소자료비공개 ${stamp}`, status: "draft", blocks: [] } });
  const plD = idOf(plDraftR);
  if (plD) made.places.push(plD);
  await pt({ name: `시험장소비공개점 ${stamp}`, kind: "general", place_id: plD });
  const plJ = idOf(await call("/api/admin/content/places", { c: c100, method: "POST", json: { kind: "jeongak", slug: `시험전각-${stamp}`, name: `시험전각 ${stamp}`, status: "published", blocks: [] } }));
  if (plJ) made.places.push(plJ);
  const pJ = idOf(await pt({ name: `시험전각점 ${stamp}`, kind: "jeongak", place_id: plJ, tags: [tagId] }));
  const plN = idOf(await call("/api/admin/content/places", { c: c100, method: "POST", json: { kind: "landmark", slug: `시험장소미연결-${stamp}`, name: `시험장소미연결 ${stamp}`, status: "published", blocks: [] } }));
  if (plN) made.places.push(plN);
  check("장소 탭 시험 준비: 법종교(전각) 장소·미연결 장소 만들기", !!(plJ && pJ && plN) && rows(`SELECT place_id FROM map_points WHERE id=${q(pJ)}`)[0]?.place_id === plJ);
  {
    // 법종교 테마(2026-12-04 오너 결정) — 테마 안 공개 지도 장소가 모두 법종교 kind 면 장소 탭 테마 줄에서만 빠짐(장소 줄과 같은 기준).
    // 한 곳이라도 밖(sacred·general)이면 들어감. 테마 틀·사이트맵은 그대로
    const slugJ = `시험법종교테마-${stamp}`;
    const hrefJ = `/archive/places/${encodeURIComponent(slugJ)}/`;
    const tgJ = await call("/api/admin/tags", { c: c100, method: "POST", json: tagBody({ name: `시험법종교테마 ${stamp}`, slug: slugJ, theme_post_id: null, points: [pJ] }) });
    if (idOf(tgJ)) made.tags.push(idOf(tgJ));
    const ths = (await call("/api/content/themes")).data.themes ?? [];
    const thJ = ths.find((t) => t.key === slugJ);
    const thMix = ths.find((t) => t.key === tagSlug);
    check("법종교 테마: /api/content/themes 에 있음(inside=true), 법종교+밖 섞인 테마는 inside=false", thJ?.inside === true && thMix?.inside === false, JSON.stringify([thJ, thMix?.inside]));
    const tabJ = (await site("/archive/places/")).html;
    check("장소 탭: 법종교 테마 줄 빠짐, 섞인 테마 줄은 있음", !tabJ.includes(`href="${hrefJ}"`) && tabJ.includes(`href="${thMix?.href}"`));
    const arcJ = (await site("/archive/")).html;
    check("자료실 '전체' 탭 장소 상자: 법종교 테마 줄 빠짐(같은 규칙)", !arcJ.includes(`href="${hrefJ}"`));
    const introJ = await site(hrefJ);
    check("법종교 테마: 테마 화면은 그대로 열림(200, 번호 목록에 전각)", introJ.status === 200 && introJ.html.includes(`href="${hrefJ}${pJ}/"`), `${introJ.status}`);
    const smJ = await (await fetch(SITE + "/sitemap-content.xml")).text();
    check("법종교 테마: 사이트맵에 테마 주소 그대로", smJ.includes(encodeURI(decodeURI(hrefJ))));
    await call(`/api/admin/tags/${idOf(tgJ)}`, { c: c100, method: "DELETE" });
  }
  const pidx = async (c) => (await call("/api/content/place-index", { c })).data.items ?? [];
  let ix = await pidx(null);
  const ixA = ix.find((x) => x.id === plA);
  check("장소 탭: 공개 장소 자료 A — 주소·태그 색·아이콘·묶음(태그)", ixA?.href === `/archive/places/${encodeURIComponent(`시험장소자료-${stamp}`)}/` && ixA.color === "#AA3344" && ixA.icon === "star" && ixA.group === tagId, JSON.stringify(ixA));
  check("장소 탭: 등록 시각(created_at) — 자료실 '전체' 탭 장소 상자의 최근 등록순 기준", !!ixA?.created_at && ixA.created_at === rows(`SELECT created_at FROM places WHERE id=${q(plA)}`)[0]?.created_at, JSON.stringify(ixA?.created_at));
  check("장소 탭: 비회원에게 비공개 장소 안 보임", !ix.some((x) => x.id === plD));
  check("장소 탭: 법종교 장소(전각 kind 지도 장소에 연결)는 빠짐(관리자도)", !ix.some((x) => x.id === plJ) && !(await pidx(c100)).some((x) => x.id === plJ));
  check("장소 탭: 지도 장소가 연결되지 않은 장소 페이지는 빠짐", !ix.some((x) => x.id === plN));
  check("장소 탭: 외부 장소만(연결된 지도 장소 kind = sacred·general)", ix.every((x) => rows(`SELECT 1 FROM map_points WHERE place_id=${q(x.id)} AND kind IN ('sacred','general')`).length > 0), JSON.stringify(ix.map((x) => x.name)));
  const ixAdm = (await pidx(c100)).find((x) => x.id === plD);
  check("장소 탭: 관리자에게 비공개 장소 보임(status=draft, 묶음 없음 = 끝)", ixAdm?.status === "draft" && ixAdm.group === null, JSON.stringify(ixAdm));
  const runs = ix.map((x) => x.group ?? "").filter((g, i, a) => i === 0 || g !== a[i - 1]);
  check("장소 탭: 한 장소 한 번, 묶음은 이어서(같은 태그가 떨어져 나오지 않음), 태그 없는 장소는 끝", new Set(ix.map((x) => x.id)).size === ix.length && new Set(runs).size === runs.length && (!runs.includes("") || runs.at(-1) === ""), JSON.stringify(runs));
  d1(`UPDATE map_points SET icon='home' WHERE id=${q(pA)}`);
  ix = await pidx(null);
  check("장소 탭: 지도 장소 아이콘 덮어쓰기(map_points.icon)를 따름, 색은 태그 색", ix.find((x) => x.id === plA)?.icon === "home" && ix.find((x) => x.id === plA)?.color === "#AA3344");
  d1(`UPDATE map_points SET icon=NULL WHERE id=${q(pA)}`);
  // 아래 '태그 숨김' 시험을 위해 연결을 되돌린다(연결된 장소 자료·자료 속 지도 블록이 있으면 태그 없이도 지도에 보인다)
  await call(`/api/admin/content/articles/${arB}`, { c: c100, method: "DELETE" });
  await call(`/api/admin/points/${pA}`, { c: c100, method: "PUT", json: { ...ptAItem, kind: "sacred", lat: 35.7, lng: 127.0, status: "published", place_id: null, tags: [tagId] } });
  // 태그 숨기면 그 태그만으로 보이던 장소도 빠짐
  await call(`/api/admin/tags/${tagId}`, { c: c100, method: "PUT", json: tagBody({ status: "hidden", points: [pA, pB] }) });
  m = await mp();
  check("태그 숨김 → tags 에서 빠지고 A·B 도 안 보임", !(m.tags ?? []).some((t) => t.id === tagId) && !(m.points ?? []).some((p) => p.id === pA || p.id === pB));
  tmP = await tmGet();
  check("태그 숨김 → 지도 테마 블록은 '공개되지 않은 지도 테마' 표시(장소 정보 없음)", (tmP.body_html ?? "").includes('blk-map is-missing" id="b-map_tm"') && !(tmP.body_html ?? "").includes("data-map-tag"), (tmP.body_html ?? "").slice(0, 300));

  // ════════════════════════════════════════════════════════════
  section("5. 비회원 페이지 캐시 — 쓰기 뒤 콘텐츠 버전 올림 규칙");
  const R = (method, p, status = 200) => [new Request(SITE + p, { method }), new Response(null, { status })];
  const bump = (method, p, status) => changesContent(...R(method, p, status));
  check("소식 글쓰기(POST /api/posts 200) → 버전 올림", bump("POST", "/api/posts", 200));
  check("글 수정(PATCH) → 버전 올림", bump("PATCH", `/api/posts/${p60}`, 200));
  check("글 삭제(DELETE) → 버전 올림", bump("DELETE", `/api/posts/${p60}`, 200));
  check("공개·비공개 전환(/status) → 버전 올림", bump("POST", `/api/posts/${p60}/status`, 200));
  check("달력 일정 추가·수정 → 버전 올림", bump("POST", "/api/events", 201) && bump("PUT", "/api/events/x", 200));
  check("서재 공개하기(/api/admin/content/.../status) → 버전 올림", bump("PUT", `/api/admin/content/articles/${bookId}/status`, 200));
  check("지도 장소·태그 저장 → 버전 올림", bump("POST", "/api/admin/points", 201) && bump("PUT", "/api/admin/tags/x", 200));
  check("실패한 쓰기(403) → 안 올림", !bump("POST", "/api/posts", 403));
  check("읽기(GET) → 안 올림", !bump("GET", "/api/posts", 200));
  check("댓글·방문·로그인·비회원 비밀번호 확인 → 안 올림", !bump("POST", "/api/comments", 200) && !bump("POST", "/api/visits/touch", 200) && !bump("POST", "/api/auth/logout", 200) && !bump("POST", `/api/posts/${p60}/guest`, 200));
  const gq = (p, h = {}) => isCacheable(new Request(SITE + p, { headers: h }), new URL(SITE + p));
  check("캐시 대상: 비회원 소식 목록·글·서재·지도 페이지", gq("/news/") && gq(`/news/${p60}/`) && gq(`/library/book/${bookSlug}/`) && gq("/map/"));
  check("캐시 제외: 로그인(jb_session)·API·글쓰기/수정·미리보기·관리", !gq("/news/", { cookie: "jb_session=x" }) && !gq("/api/posts") && !gq("/news/write/") && !gq(`/news/${p60}/edit/`) && !gq("/news/?preview=1") && !gq("/admin/"));
  console.log("- 실제 HIT/MISS·버전 값 변화는 astro dev 에서 캐시가 꺼져 있어 여기서 보지 않음(빌드 + wrangler dev: jsbeob-local-prod-verify)");
} finally {
  // ── 정리 — 지도 태그·장소(관리 API, 안 되면 DB), 책·장, 글·일정·조회 기록
  for (const id of made.tags) await call(`/api/admin/tags/${id}`, { c: c100, method: "DELETE" }).catch(() => {});
  for (const id of made.points) await call(`/api/admin/points/${id}`, { c: c100, method: "DELETE" }).catch(() => {});
  for (const id of made.articles) await call(`/api/admin/content/articles/${id}`, { c: c100, method: "DELETE" }).catch(() => {});
  for (const id of made.places) await call(`/api/admin/content/places/${id}`, { c: c100, method: "DELETE" }).catch(() => {});
  const list = (a) => a.filter(Boolean).map(q).join(",") || "''";
  const P = list(made.posts);
  const A = list(made.articles);
  const M = list(made.points);
  const T = list(made.tags);
  d1(
    `DELETE FROM tag_links WHERE tag_id IN (${T}) OR (owner_type='point' AND owner_id IN (${M})) OR (owner_type='article' AND owner_id IN (${A})); DELETE FROM tags WHERE id IN (${T}); DELETE FROM map_points WHERE id IN (${M}); ` +
      `DELETE FROM articles WHERE parent_id IN (${A}); DELETE FROM articles WHERE id IN (${A}); DELETE FROM content_revisions WHERE owner_id IN (${A},${M},${T}); ` +
      `DELETE FROM comments WHERE target_type='post' AND target_id IN (${P}); DELETE FROM content_refs WHERE (from_type='post' AND from_id IN (${P})) OR (from_type='article' AND from_id IN (${A})); ` +
      `DELETE FROM post_views WHERE post_id IN (${P}); DELETE FROM events WHERE source_post_id IN (${P}) OR id IN (${list(made.events)}) OR title LIKE ${q(`%${stamp}%`)}; DELETE FROM posts WHERE id IN (${P})`,
  );
  const left = rows(
    `SELECT (SELECT COUNT(*) FROM posts WHERE id IN (${P})) + (SELECT COUNT(*) FROM events WHERE title LIKE ${q(`%${stamp}%`)}) + (SELECT COUNT(*) FROM articles WHERE id IN (${A})) + (SELECT COUNT(*) FROM map_points WHERE id IN (${M})) + (SELECT COUNT(*) FROM tags WHERE id IN (${T})) AS n`,
  )[0].n;
  console.log(left === 0 ? "\n정리: 시험 데이터 모두 지움" : `\n정리: 남은 시험 데이터 ${left}건 — 확인 필요`);
}

console.log(`\n${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
