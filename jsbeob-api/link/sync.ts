// 자료 연결 엔진(가칭) 연결부 — 보내기(설계 5.2: 저장 때 바로 + 한국 01:40 다시 보내기, 3.7 편집진 연결·위키 표시, 2.6 공용 서재).
// 엔진은 글자 해시가 같으면 무시하므로 같은 글을 여러 번 보내도 된다.

import { PRIVATE_BOARDS_SQL } from "../boards";
import { parseStoredBlocks, refHref } from "../blocks";
import { deleteSource, engineOn, forgetSource, putChapter, putEditorLinks, putSource, srcKey } from "./client";
import { LIBRARY_WORKS, blockEditorLinks, chapterBlocks, hasWiki, sourceFragments, wikiEditorLinks } from "./fragments";

/** 위키 표시 대상 이름 → 사이트 대상(공개된 것만). 우선순위: 장소 자료 > 지도 장소 > 소개 글 */
async function wikiNames(env) {
  const names = new Map();
  const put = (name, v) => {
    const k = (name ?? "").trim();
    if (k && !names.has(k)) names.set(k, v);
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
