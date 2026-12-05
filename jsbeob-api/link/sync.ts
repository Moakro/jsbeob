// 자료 연결 엔진(가칭) 연결부 — 보내기(설계 5.2: 저장 때 바로 + 한국 01:40 다시 보내기, 3.7 편집진 연결·위키 표시, 2.6 공용 서재).
// 엔진은 글자 해시가 같으면 무시하므로 같은 글을 여러 번 보내도 된다.

import { PRIVATE_BOARDS_SQL } from "../boards";
import { parseStoredBlocks, refHref } from "../blocks";
import { deleteSource, engineOn, forgetSource, putChapter, putEditorLinks, putSource, srcKey } from "./client";
import { LIBRARY_WORKS, blockEditorLinks, chapterBlocks, hasWiki, sourceFragments, wikiEditorLinks } from "./fragments";

/** 위키 표시 대상 이름 → 사이트 대상 후보들(공개된 것만). 우선순위: 장소 자료 > 지도 장소 > 소개 글.
 *  후보를 다 두고, 잇는 쪽(fragments.ts wikiEditorLinks)이 대상 분류(wiki-kinds.ts)에 맞는 첫 후보를 고른다 */
async function wikiNames(env) {
  const names = new Map();
  const put = (name, v) => {
    const k = (name ?? "").trim();
    if (!k) return;
    const list = names.get(k) ?? [];
    if (!list.some((x) => x.kind === v.kind)) list.push(v);
    names.set(k, list);
  };
  const pl = await env.DB.prepare("SELECT id, name FROM places WHERE status='published' ORDER BY created_at").all();
  for (const r of pl.results ?? []) put(r.name, { kind: "place", id: r.id });
  const pt = await env.DB.prepare("SELECT id, name FROM map_points WHERE status='published' ORDER BY created_at").all();
  for (const r of pt.results ?? []) put(r.name, { kind: "point", id: r.id });
  const ar = await env.DB.prepare("SELECT id, title FROM articles WHERE status='published' AND section='about' ORDER BY created_at").all();
  for (const r of ar.results ?? []) put(r.title, { kind: "article", id: r.id });
  return names;
}

async function loadSource(env, type, id) {
  if (type === "article") {
    const r = await env.DB.prepare(
      `SELECT a.id, a.section, a.kind, a.slug, a.title, a.status, a.parent_id, a.updated_at, a.body_blocks,
              b.slug AS book_slug, b.title AS book_title, b.status AS book_status
         FROM articles a LEFT JOIN articles b ON b.id = a.parent_id WHERE a.id=?`
    ).bind(id).first();
    if (!r) return null;
    const pub = r.status === "published" && (!r.parent_id || r.book_status === "published");
    return { row: r, title: r.book_title ? `${r.book_title} ${r.title}` : r.title, url: refHref("article", r), public: pub, blocks: parseStoredBlocks(r.body_blocks) ?? [] };
  }
  if (type === "place") {
    const r = await env.DB.prepare("SELECT id, kind, slug, name, status, updated_at, body_blocks FROM places WHERE id=?").bind(id).first();
    if (!r) return null;
    return { row: r, title: r.name, url: refHref("place", r), public: r.status === "published", blocks: parseStoredBlocks(r.body_blocks) ?? [] };
  }
  if (type === "post") {
    const r = await env.DB.prepare(
      `SELECT p.id, p.board, p.category, p.title, p.status, p.is_private, p.updated_at, p.body_blocks,
              (p.board IN (${PRIVATE_BOARDS_SQL})) AS private_board
         FROM posts p WHERE p.id=?`
    ).bind(id).first();
    // 지운 글·비공개 게시판 글은 엔진에 두지 않는다
    if (!r || r.status === "deleted" || r.private_board) return null;
    return { row: r, title: r.title, url: refHref("post", r), public: r.status === "published" && !r.is_private, blocks: parseStoredBlocks(r.body_blocks) ?? [] };
  }
  return null;
}

/** 책 안 장 순서(0부터) — 목차와 같은 순서(sort_order, title) */
async function chapterSeq(env, row) {
  const r = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM articles WHERE parent_id=? AND (sort_order < (SELECT sort_order FROM articles WHERE id=?)
        OR (sort_order = (SELECT sort_order FROM articles WHERE id=?) AND title < ?))`
  ).bind(row.parent_id, row.id, row.id, row.title).first();
  return r?.n ?? 0;
}

/**
 * 글 하나를 엔진에 보낸다: 출처 조각 + 편집진 연결(블록 표시·위키 표시) + (공개된 서재 장이면) 장 본문.
 * 엔진이 꺼져 있으면 아무것도 안 한다. 돌려주는 값은 시험·관리용 요약.
 */
export async function syncItem(env, type, id, opts: { names?: Map<string, any> } = {}) {
  if (!engineOn(env)) return { key: srcKey(type, id), skipped: "engine-off" };
  const key = srcKey(type, id);
  const s = await loadSource(env, type, id);
  if (!s) {
    await deleteSource(env, key);
    await forgetSource(key);
    return { key, deleted: true };
  }
  const out: any = { key, visibility: s.public ? "public" : "private" };
  const src = await putSource(env, key, {
    title: s.title,
    url: s.url,
    visibility: out.visibility,
    updated_at: s.row.updated_at ?? null,
    fragments: sourceFragments(s.blocks)
  });
  out.source = src ? (src.changed ? "changed" : "same") : "failed";
  const names = hasWiki(s.blocks) ? opts.names ?? (await wikiNames(env)) : new Map();
  const editor = [...blockEditorLinks(s.blocks), ...wikiEditorLinks(s.blocks, names)];
  const ed = await putEditorLinks(env, key, editor);
  out.editor = ed ? ed.editor_links : "failed";
  // 공용 서재(2.6): 공개된 책의 공개된 장만
  const work = type === "article" && s.row.parent_id && s.public ? LIBRARY_WORKS[s.row.book_title] : null;
  if (work) {
    const ch = await putChapter(env, work[0], work[1], id, {
      title: s.row.title,
      url: s.url,
      seq: await chapterSeq(env, s.row),
      blocks: chapterBlocks(s.blocks)
    });
    out.chapter = ch ? ch.loci : "failed";
  }
  await forgetSource(key);
  return out;
}

/** 저장 뒤 호출 — 응답을 기다리지 않는다(5.2-1) */
export function syncAfterSave(env, type, id) {
  if (!engineOn(env)) return;
  const p = syncItem(env, type, id).catch((e) => console.log(`link-engine 보내기 실패 ${type}:${id}: ${String(e).slice(0, 200)}`));
  if (typeof env.__waitUntil === "function") env.__waitUntil(p);
}

/** 다시 보낼 글 목록: since(UTC 'YYYY-MM-DD HH:MM:SS') 이후 바뀐 글, 없으면 전부. 공개·비공개 모두(엔진이 visibility 로 가린다) */
async function changedItems(env, since) {
  const cond = since ? "updated_at > ?" : "1=1";
  const binds = since ? [since] : [];
  const q = async (sql) => ((await env.DB.prepare(sql).bind(...binds).all()).results ?? []);
  // 장 글을 먼저(위치 색인이 최신이어야 맞추기가 맞다 — 5.4-2), 그다음 책이 아닌 글·장소·게시글
  const chapters = await q(`SELECT 'article' AS type, id FROM articles WHERE parent_id IS NOT NULL AND ${cond} ORDER BY parent_id, sort_order, title`);
  const articles = await q(`SELECT 'article' AS type, id FROM articles WHERE parent_id IS NULL AND ${cond} ORDER BY id`);
  const places = await q(`SELECT 'place' AS type, id FROM places WHERE ${cond} ORDER BY id`);
  const posts = await q(`SELECT 'post' AS type, id FROM posts WHERE status <> 'deleted' AND body_blocks IS NOT NULL AND board NOT IN (${PRIVATE_BOARDS_SQL}) AND ${cond} ORDER BY id`);
  return [...chapters, ...articles, ...places, ...posts];
}

/**
 * 여러 글 보내기 — 01:40 다시 보내기(since = 이틀 전)와 관리자 '전체 보내기'(since 없음, offset·limit 로 나눠).
 * 한 번에 limit 개까지(엔진 부르기가 글마다 2~3번 → Workers 하위 요청 한도 아래로)
 */
export async function resend(env, { since = null, offset = 0, limit = 60 } = {}) {
  if (!engineOn(env)) return { skipped: "engine-off" };
  const all = await changedItems(env, since);
  const part = all.slice(offset, offset + limit);
  const names = await wikiNames(env);
  const results = [];
  for (const it of part) results.push(await syncItem(env, it.type, it.id, { names }));
  const failed = results.filter((r) => r.source === "failed" || r.editor === "failed" || r.chapter === "failed").length;
  return { total: all.length, offset, sent: part.length, next: offset + part.length < all.length ? offset + part.length : null, failed, results };
}

/** 한국 01:40 cron(`40 16 * * *`) — 지난 이틀 사이 바뀐 글을 다시 보낸다(저장 때 보내기 실패·D1 직접 수정 안전망, 5.2-2) */
export async function nightlyResend(env) {
  if (!engineOn(env)) return { skipped: "engine-off" };
  const since = new Date(Date.now() - 48 * 3600_000).toISOString().replace("T", " ").slice(0, 19);
  let offset = 0;
  let sent = 0;
  let failed = 0;
  // 한 번 깨어남에 200개까지(나머지는 다음 날 — 엔진은 같은 해시면 무시)
  while (offset < 200) {
    const r = await resend(env, { since, offset, limit: 50 });
    sent += r.sent ?? 0;
    failed += r.failed ?? 0;
    if (r.next == null) break;
    offset = r.next;
  }
  return { since, sent, failed };
}

// ── 첫 전체 보내기 자동(오너 결정 2026-12-05, 설계 8장 P4) ──
// 엔진 맞추기(02:00~)가 시작되기 전에 jsbeob 의 모든 대상(changedItems(since=null): 서재 장 → 장 아닌 글 → 장소 → 게시글)을
// 엔진에 한 번 넣는다. 진행 위치는 jsbeob D1 link_engine_push('full') 에 두고, 한 번 깨어남에 FULL_PER_WAKE 개씩
// 한국 01:32·01:40·01:48·01:56 cron 에서 이어 간다. 실패한 대상은 건너뛰고 failed_keys 에 적어 다음 깨어남에 먼저 다시 보낸다
// (FULL_MAX_TRIES 번이면 포기하고 last_error 에 남김) — 한 곳에서 막혀 영원히 못 끝나는 일이 없다.
// 진행 위치가 끝에 닿고 다시 보낼 실패가 없으면 done_at. 01:40 의 48시간 다시 보내기(5.2-2)는 전체 보내기와 관계없이 늘 돈다.
// 엔진은 글자 해시가 같으면 무시하므로 다시 보내도 안전하다(다시 전체: DELETE FROM link_engine_push WHERE name='full').

/** 이어 보내기 cron(wrangler.toml [triggers] 와 같게). RESEND_CRON 에는 48시간 다시 보내기도 */
export const LINK_PUSH_CRONS = ["32 16 * * *", "40 16 * * *", "48 16 * * *", "56 16 * * *"];
export const RESEND_CRON = "40 16 * * *";
/** 한 번 깨어남에 보낼 대상 수 — 대상 하나 = 엔진 부르기 2~3번 + D1 1~2번 → 120개면 하위 요청 약 360·D1 약 250(한도 1,000 아래).
 *  01:40 은 48시간 다시 보내기로 보낸 수만큼 줄인다 */
const FULL_PER_WAKE = 120;
/** 엔진이 연달아 이만큼 실패하면(엔진 멈춤) 이번 깨어남은 멈춘다 — 실패한 것은 failed_keys 로 다음에 */
const FULL_STOP_AFTER_FAILS = 5;
/** 한 대상을 이만큼 깨어남에서 실패하면 포기(last_error 에 남김, 다시 저장되면 저장 때 보내기·48시간 다시 보내기가 잡는다) */
export const FULL_MAX_TRIES = 6;

const itemKey = (it) => `${it.type}:${it.id}`;
const parseFailed = (t) => {
  try {
    const o = JSON.parse(t || "{}");
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch {
    return {};
  }
};

export async function fullPushStep(env, perWake = FULL_PER_WAKE) {
  // 표가 없으면(마이그레이션 전) 여기서 오류 → 부르는 쪽은 48시간 다시 보내기만
  let st = await env.DB.prepare("SELECT * FROM link_engine_push WHERE name='full'").first();
  if (st?.done_at) return { state: "done", done_at: st.done_at };
  if (!st) {
    await env.DB.prepare("INSERT OR IGNORE INTO link_engine_push (name) VALUES ('full')").run();
    st = { cursor_key: null, cursor_pos: 0 };
  }
  if (perWake <= 0) {
    // 01:40 에 48시간 다시 보내기가 몫을 다 씀 — 깨어남만 센다
    await env.DB.prepare("UPDATE link_engine_push SET wakes=wakes+1, updated_at=datetime('now') WHERE name='full'").run();
    return { state: "partial", sent: 0, skipped: "no-budget" };
  }
  const failedPrev = parseFailed(st.failed_keys); // { 'article:<id>': 실패한 깨어남 수 }
  const all = await changedItems(env, null);
  const byKey = new Map(all.map((it) => [itemKey(it), it]));
  let start = 0;
  if (st.cursor_key) {
    const i = all.findIndex((it) => itemKey(it) === st.cursor_key);
    start = i >= 0 ? i + 1 : Math.min(st.cursor_pos ?? 0, all.length);
  }
  // 지난번 실패한 것 먼저(지워진 대상은 목록에서 빠짐), 그다음 진행 위치부터
  const retry = Object.keys(failedPrev).filter((k) => byKey.has(k)).map((k) => ({ it: byKey.get(k), retry: true }));
  const fresh = all.slice(start).map((it) => ({ it, retry: false }));
  const work = [...retry, ...fresh].slice(0, perWake);
  const names = work.length ? await wikiNames(env) : new Map();
  const failedNow = {};
  let pos = start;
  let cursor = st.cursor_key;
  let sent = 0;
  let run = 0;
  let lastError = null;
  let stopped = false;
  const gaveUp = [];
  const done = new Set();
  for (const { it, retry: isRetry } of work) {
    const k = itemKey(it);
    let r;
    try {
      r = await syncItem(env, it.type, it.id, { names });
    } catch (e) {
      r = { error: String(e).slice(0, 200) };
    }
    done.add(k);
    const bad = r.error || r.source === "failed" || r.editor === "failed" || r.chapter === "failed";
    if (bad) {
      run++;
      const tries = (failedPrev[k] ?? 0) + 1;
      lastError = `${k}: ${r.error ?? JSON.stringify(r).slice(0, 150)}`;
      if (tries >= FULL_MAX_TRIES) gaveUp.push(k);
      else failedNow[k] = tries;
    } else {
      run = 0;
      sent++;
    }
    if (!isRetry) {
      pos = all.indexOf(it) + 1;
      cursor = k;
    }
    if (run >= FULL_STOP_AFTER_FAILS) {
      stopped = true; // 엔진이 멈춘 듯 — 남은 것은 다음 깨어남에
      break;
    }
  }
  // 이번에 손대지 못한 지난 실패는 그대로 둔다
  for (const [k, n] of Object.entries(failedPrev)) if (!done.has(k) && byKey.has(k)) failedNow[k] = n;
  if (gaveUp.length) lastError = `포기(${FULL_MAX_TRIES}번 실패): ${gaveUp.slice(0, 5).join(", ")}${gaveUp.length > 5 ? " …" : ""} · ${lastError ?? ""}`.slice(0, 500);
  const finished = pos >= all.length && Object.keys(failedNow).length === 0;
  const failed = Object.keys(failedNow).length;
  await env.DB.prepare(
    `UPDATE link_engine_push SET cursor_key=?, cursor_pos=?, total=?, sent=sent+?, failed=?, failed_keys=?, wakes=wakes+1, last_error=COALESCE(?, last_error),
        updated_at=datetime('now'), done_at=CASE WHEN ? THEN datetime('now') ELSE NULL END WHERE name='full'`
  )
    .bind(cursor, pos, all.length, sent, failed, JSON.stringify(failedNow), lastError, finished ? 1 : 0)
    .run();
  return { state: finished ? "finished" : "partial", total: all.length, from: start, to: pos, retried: retry.length, sent, failed, gave_up: gaveUp.length, stopped, last_error: lastError };
}

/**
 * 한국 01:32·01:40·01:48·01:56 cron(LINK_PUSH_CRONS).
 * 01:40 에는 늘 48시간 다시 보내기(전체 보내기 상태와 관계없이 — 안전망이 꺼지지 않게), 그 뒤 남은 몫으로 전체 보내기를 이어 간다.
 * 표가 아직 없으면(마이그레이션 전) 다시 보내기만.
 */
export async function linkEngineNightly(env, cron) {
  if (!engineOn(env)) return { skipped: "engine-off" };
  const per = Math.max(1, Number(env.LINK_FULL_PUSH_PER_WAKE) || FULL_PER_WAKE);
  let resend = null;
  if (cron === RESEND_CRON) {
    try {
      resend = await nightlyResend(env);
    } catch (e) {
      resend = { error: String(e).slice(0, 200) };
    }
  }
  let full;
  try {
    full = await fullPushStep(env, Math.max(0, per - (resend?.sent ?? 0)));
  } catch (e) {
    full = { state: "error", error: String(e).slice(0, 200) };
  }
  return resend ? { resend, full } : { full };
}
