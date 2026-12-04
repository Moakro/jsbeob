// 자료 연결 엔진(가칭) 연결부 — 관리 경로(운영자만). 설계 docs/design/link-engine.md 8장 P3.
//   POST /api/admin/link-engine/push   {offset?, limit?, since?}  글 전체(또는 since 이후 바뀐 글)를 엔진에 보낸다.
//     처음 운영 반영 때 한 번(기존 content_refs·블록 표시·위키 표시·서재 장을 엔진으로 옮김, 3.7) — next 가 null 이 될 때까지 offset 을 이어 부른다.
//   GET  /api/admin/link-engine/status  엔진 연결 상태(키의 사용처·권한)

import { callEngine, engineOn } from "./client";
import { resend } from "./sync";

const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

export async function handleLinkAdmin(req, env, path, ctx) {
  if (!path.startsWith("/api/admin/link-engine/")) return null;
  const admin = await ctx.adminUser(req);
  if (!admin) return json({ error: "운영자만 사용할 수 있습니다" }, 403);
  if (path === "/api/admin/link-engine/status" && req.method === "GET") {
    if (!engineOn(env)) return json({ on: false });
    const who = await callEngine(env, "GET", "/v1/whoami", undefined, 3000);
    return json({ on: !!who, whoami: who });
  }
  if (path === "/api/admin/link-engine/push" && req.method === "POST") {
    if (!engineOn(env)) return json({ error: "엔진 연결(LINK_ENGINE·LINK_ENGINE_KEY)이 없습니다" }, 503);
    const body = await req.json().catch(() => ({}));
    const offset = Math.max(0, Number(body.offset) || 0);
    const limit = Math.min(Math.max(1, Number(body.limit) || 40), 80);
    const since = typeof body.since === "string" && /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/.test(body.since) ? body.since : null;
    return json(await resend(env, { since, offset, limit }));
  }
  return json({ error: "not found" }, 404);
}
