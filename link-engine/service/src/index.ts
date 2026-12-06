// 모악아카이브(자동화 아카이브 엔진) 서비스 Worker — 엔진 API v1(설계 2.7)의 보내기·읽기·수동 실행(P2), 검토·통계(P5).
// 사용처는 키로만 정해진다(2.5). jsbeob 등 같은 계정 사용처는 service binding 으로, 바깥은 HTTPS 로 부른다(2.4).
// 심야 cron(scheduled, 02:00~04:40 KST 20분마다) = 실행기 runner.ts(P4, 설계 5.1·5.4).

import { ENGINE_VERSION } from "../../core/config.ts";
import { deleteEntity, deleteSource, putChapter, putEditorLinks, putEntities, putEntity, putSource } from "./api/ingest.ts";
import { chapterAnnotations, locusBacklinks, resolve, sourceLinks, targetBacklinks } from "./api/read.ts";
import { approve, reject, reviewCount, reviewList, stats } from "./api/review.ts";
import { run } from "./api/run.ts";
import { runNight } from "./runner.ts";
import { authenticate, requireScope, type Auth } from "./auth.ts";
import type { Env } from "./d1.ts";
import { errorResponse, HttpError, json, need } from "./http.ts";
import { D1Stores } from "./store/d1.ts";
import { UsageMeter, usageMonth } from "./usage.ts";

interface Ctx {
  req: Request;
  url: URL;
  /** 경로의 {…} 값(디코드됨) */
  p: string[];
  auth: Auth;
  s: D1Stores;
  meter: UsageMeter;
}

type Route = [method: string, pattern: RegExp, handler: (c: Ctx) => Promise<unknown>];

const SEG = "([^/]+)";
const ROUTES: Route[] = [
  // 보내기
  ["PUT", new RegExp(`^/v1/sources/${SEG}$`), (c) => putSource(c.req, c.auth, c.s, c.p[0], c.meter)],
  ["DELETE", new RegExp(`^/v1/sources/${SEG}$`), (c) => deleteSource(c.auth, c.s, c.p[0])],
  ["PUT", new RegExp(`^/v1/works/${SEG}/editions/${SEG}/chapters/${SEG}$`), (c) => putChapter(c.req, c.auth, c.s, c.p[0], c.p[1], c.p[2])],
  ["PUT", new RegExp(`^/v1/entities/${SEG}/${SEG}$`), (c) => putEntity(c.req, c.auth, c.s, c.p[0], c.p[1])],
  ["DELETE", new RegExp(`^/v1/entities/${SEG}/${SEG}$`), (c) => deleteEntity(c.auth, c.s, c.p[0], c.p[1])],
  ["PUT", /^\/v1\/entities$/, (c) => putEntities(c.req, c.auth, c.s)],
  ["POST", /^\/v1\/links\/editor$/, (c) => putEditorLinks(c.req, c.auth, c.s)],
  // 읽기
  ["GET", new RegExp(`^/v1/sources/${SEG}/links$`), (c) => sourceLinks(c.auth, c.s, c.p[0])],
  ["GET", new RegExp(`^/v1/targets/${SEG}/${SEG}/backlinks$`), (c) => targetBacklinks(c.auth, c.s, c.p[0], c.p[1], c.url)],
  ["GET", new RegExp(`^/v1/loci/${SEG}/backlinks$`), (c) => locusBacklinks(c.auth, c.s, c.p[0], c.url)],
  ["GET", new RegExp(`^/v1/chapters/${SEG}/${SEG}/annotations$`), (c) => chapterAnnotations(c.auth, c.s, c.p[0], c.p[1])],
  ["POST", /^\/v1\/resolve$/, (c) => resolve(c.req, c.auth, c.s, c.meter)],
  // 검토(P5, 6.3)
  ["GET", /^\/v1\/review$/, (c) => reviewList(c.auth, c.s, c.url)],
  ["GET", /^\/v1\/review\/count$/, (c) => reviewCount(c.auth, c.s)],
  ["POST", new RegExp(`^/v1/links/${SEG}/approve$`), (c) => approve(c.req, c.auth, c.s, c.p[0], c.meter)],
  ["POST", new RegExp(`^/v1/mentions/${SEG}/reject$`), (c) => reject(c.req, c.auth, c.s, c.p[0], c.meter)],
  // 기록
  ["GET", /^\/v1\/stats$/, (c) => stats(c.auth, c.s, c.url)],
  [
    "GET",
    /^\/v1\/usage$/,
    async (c) => {
      requireScope(c.auth, "read");
      const month = c.url.searchParams.get("month") ?? new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 7);
      need(/^\d{4}-\d{2}$/.test(month), "month 는 YYYY-MM");
      return { tenant: c.auth.tenant, ...(await usageMonth(c.s.db, c.auth.tenant, month)) };
    },
  ],
  ["GET", /^\/v1\/whoami$/, async (c) => ({ tenant: c.auth.tenant, name: c.auth.name, plan: c.auth.plan, scopes: [...c.auth.scopes].sort() })],
  // 관리
  ["POST", /^\/v1\/run$/, (c) => run(c.req, c.auth, c.s, c.url, c.meter)],
];

function match(method: string, path: string): { h: Route[2]; p: string[] } | null {
  let pathHit = false;
  for (const [m, re, h] of ROUTES) {
    const x = re.exec(path);
    if (!x) continue;
    pathHit = true;
    if (m !== method) continue;
    return { h, p: x.slice(1).map((v) => decodeURIComponent(v)) };
  }
  if (pathHit) throw new HttpError(405, "method_not_allowed", `${method} ${path}`);
  return null;
}

export default {
  /** 심야 실행 — 잠금·예산·라운드 로빈·알림은 runner.ts. 결과 요약은 Workers 로그(Observability)에 */
  async scheduled(_event: unknown, env: Env): Promise<void> {
    const r = await runNight(env, { trigger: "cron" });
    console.log(
      `link-engine cron: ${JSON.stringify({ skipped: r.skipped, idle: r.idle, stopped: r.stopped, sources: r.sources, queries: r.queries, ms: r.ms, tenants: r.tenants.map((t) => ({ tenant: t.tenant, run_id: t.run_id, ...t.stats, changed: t.changed, notified: t.notify?.sent })) })}`,
    );
  },
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/v1/ping") return json({ ok: true, engine: ENGINE_VERSION });
    try {
      const auth = await authenticate(req, env.LINK_DB);
      const s = new D1Stores(env.LINK_DB, auth.tenant);
      const meter = new UsageMeter();
      try {
        const route = match(req.method, url.pathname);
        if (!route) throw new HttpError(404, "not_found", `${req.method} ${url.pathname}`);
        return json(await route.h({ req, url, p: route.p, auth, s, meter }));
      } finally {
        // 인증된 요청은 실패해도 사용량(api_calls)에 센다
        await env.LINK_DB.batch([
          meter.statement(env.LINK_DB, auth.tenant),
          env.LINK_DB.prepare(`UPDATE link_api_keys SET last_used_at = datetime('now') WHERE key_hash = ?`).bind(auth.keyHash),
        ]);
      }
    } catch (e) {
      return errorResponse(e);
    }
  },
};
