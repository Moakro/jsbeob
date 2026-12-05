// 자료 연결 엔진(모악아카이브) 연결부 — 관리 화면 '연결 대기' 탭 중계(설계 docs/design/link-engine.md 6.3, 8장 P5). 운영자만.
//   GET  /api/admin/links?status=pending|auto&limit=50   → 엔진 GET /v1/review
//   POST /api/admin/links/:id/approve                     → 엔진 POST /v1/links/:id/approve   {by: 운영자 id}
//   POST /api/admin/links/:mention_key/reject             → 엔진 POST /v1/mentions/:key/reject {by: 운영자 id}
//   GET  /api/admin/links/count                           → 엔진 GET /v1/review/count (탭 배지)
//   GET  /api/admin/links/stats                           → 엔진 GET /v1/stats
// 엔진이 없거나 실패하면 목록·수·통계는 빈 값(관리 화면은 빈 목록처럼 그린다). 승인·거절 실패만 오류로 돌려준다.
// 화면 연결이 바뀌면(승인, 자동 연결 거절) 그 출처의 연결 캐시를 지우고 비회원 페이지 캐시 버전을 올린다(P4 알림과 같은 함수).

import { callEngine, engineOn, forgetSource } from "./client";
import { bumpPageCache } from "./hook";

const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });
const enc = encodeURIComponent;
const PREFIX = "/api/admin/links";

export async function handleLinkReview(req, env, path, ctx) {
  if (path !== PREFIX && !path.startsWith(`${PREFIX}/`)) return null;
  const admin = await ctx.adminUser(req);
  if (!admin) return json({ error: "운영자만 사용할 수 있습니다" }, 403);
  const url = new URL(req.url);

  if (path === PREFIX && req.method === "GET") {
    const status = url.searchParams.get("status") === "auto" ? "auto" : "pending";
    const limit = Math.min(Math.max(1, Number(url.searchParams.get("limit")) || 50), 200);
    const [d, c] = await Promise.all([
      callEngine(env, "GET", `/v1/review?status=${status}&limit=${limit}`, undefined, 8000),
      callEngine(env, "GET", "/v1/review/count", undefined, 3000)
    ]);
    return json({ status, sources: Array.isArray(d?.sources) ? d.sources : [], pending: Number(c?.pending ?? 0) });
  }
  if (path === `${PREFIX}/count` && req.method === "GET") {
    const d = await callEngine(env, "GET", "/v1/review/count", undefined, 3000);
    return json({ pending: Number(d?.pending ?? 0) });
  }
  if (path === `${PREFIX}/stats` && req.method === "GET") {
    const qs = new URLSearchParams();
    for (const k of ["from", "to"]) {
      const v = url.searchParams.get(k);
      if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) qs.set(k, v);
    }
    const d = await callEngine(env, "GET", `/v1/stats${qs.size ? `?${qs}` : ""}`, undefined, 5000);
    return json({ days: Array.isArray(d?.days) ? d.days : [] });
  }
  const m = /^\/api\/admin\/links\/([^/]+)\/(approve|reject)$/.exec(path);
  if (m && req.method === "POST") {
    if (!engineOn(env)) return json({ error: "엔진 연결이 없습니다" }, 503);
    const id = decodeURIComponent(m[1]);
    const enginePath = m[2] === "approve" ? `/v1/links/${enc(id)}/approve` : `/v1/mentions/${enc(id)}/reject`;
    const r = await callEngine(env, "POST", enginePath, { by: String(admin.id) }, 8000);
    if (!r?.ok) return json({ error: "처리하지 못했습니다" }, 502);
    if (r.changed && typeof r.src_key === "string") {
      await forgetSource(r.src_key);
      await bumpPageCache(env);
    }
    return json({ ok: true, pending: Number(r.pending ?? 0) });
  }
  return json({ error: "not found" }, 404);
}
