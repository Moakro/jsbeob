// 심야 실행기(설계 5.1·5.4·5.5·5.6·5.7, 8장 P4) — 엔진 Worker 의 cron(02:00~04:40 KST, 20분마다)이 부른다.
//
// 한 번 깨어남:
//  1. 잠금(link_lock 'cron', 만료 10분) — 이미 돌고 있으면 바로 끝.
//  2. 대기열이 있는 사용처를 고른다(status='active'). 할 일이 없으면 여기서 끝(쿼리 2개).
//  3. 사용처를 라운드 로빈으로: 가장 오래 처리 안 된 사용처부터, 출처 하나씩 번갈아. 사용처마다 책 색인 재검사(loci)를 먼저,
//     그다음 오래된 순. 사용처별 밤 예산(요금제 plan)을 넘은 사용처는 다음 밤으로.
//  4. 자체 예산(CPU 20초 / 쿼리 300 / 출처 40 중 먼저 닿는 것)에서 멈춘다 → 남은 대기열은 다음 깨어남.
//  5. 사용처마다 link_runs 한 행, link_usage_daily(chars_scanned·links_created·cpu_ms) 더하기, 화면 연결이 바뀌었으면 알림 한 번.
//
// CPU 시간: Workers 안에서 Date.now() 는 I/O 사이에만 움직이므로 '걸린 시간(I/O 포함)'을 CPU 의 넉넉한 상한으로 쓴다.

import { ENGINE_VERSION } from "../../core/config.ts";
import type { EditionIndex } from "../../core/loci.ts";
import { judgeConfig } from "./api/read.ts";
import type { TenantConfig } from "./auth.ts";
import type { D1Database, Env } from "./d1.ts";
import { notifyChanged, type NotifyResult } from "./notify.ts";
import { addStats, emptyStats, processSource, type ProcessOutcome, type RunStats } from "./process.ts";
import { D1RunLog, D1Stores } from "./store/d1.ts";
import { UsageMeter } from "./usage.ts";

/** 5.4 자체 예산 — Cloudflare 한도(cron CPU 30초, D1 호출당 쿼리 1,000)보다 훨씬 낮게 */
export const DEFAULT_BUDGET = { cpuMs: 20_000, queries: 300, sources: 40 };
/** 잠금 만료(분) — 실행이 중간에 끊겨도 이 시간 뒤 다음 깨어남이 잠금을 다시 잡는다(5.5) */
export const LOCK_MINUTES = 10;
/** 요금제별 밤 예산(출처 자료 수, 한 밤 = 지난 12시간의 cron 실행). 지금은 기본값 — 임대 요금제는 P12 */
export const PLAN_NIGHT_SOURCES: Record<string, number> = { internal: 2000 };
export const DEFAULT_NIGHT_SOURCES = 300;

export type Budget = typeof DEFAULT_BUDGET;

export function budgetFrom(env: Env): Budget {
  const n = (v: unknown, d: number) => {
    const x = Number(v);
    return Number.isFinite(x) && x > 0 ? x : d;
  };
  return { cpuMs: n(env.RUN_MAX_CPU_MS, DEFAULT_BUDGET.cpuMs), queries: n(env.RUN_MAX_QUERIES, DEFAULT_BUDGET.queries), sources: n(env.RUN_MAX_SOURCES, DEFAULT_BUDGET.sources) };
}

interface TenantRow {
  tenant: string;
  plan: string;
  config: string;
  webhook: string | null;
  waiting: number;
  last_run: string | null;
  night: number;
}

interface Lane {
  t: TenantRow;
  s: D1Stores;
  cfg: ReturnType<typeof judgeConfig>;
  queue: { key: string; reason: string; queuedAt: string }[];
  /** 이번 밤에 더 처리할 수 있는 출처 수 */
  allowance: number;
  runLog: D1RunLog;
  runId: number | null;
  stats: RunStats;
  meter: UsageMeter;
  cpuMs: number;
  created: number;
  changed: string[];
  failed: string[];
}

export interface NightResult {
  skipped?: "locked";
  idle?: boolean;
  stopped?: "cpu" | "queries" | "sources" | "error" | null;
  sources: number;
  queries: number;
  ms: number;
  tenants: { tenant: string; run_id: number | null; order: number; stats: RunStats; changed: number; notify?: NotifyResult }[];
  /** 처리 순서(시험용: 사용처가 번갈아 처리됐는지) */
  order: string[];
}

async function acquireLock(db: D1Database, token: number): Promise<boolean> {
  const r = await db
    .prepare(
      `INSERT INTO link_lock (name, run_id, expires_at) VALUES ('cron', ?, datetime('now', '+${LOCK_MINUTES} minutes'))
       ON CONFLICT (name) DO UPDATE SET run_id = excluded.run_id, expires_at = excluded.expires_at WHERE link_lock.expires_at <= datetime('now')
       RETURNING run_id`,
    )
    .bind(token)
    .first<{ run_id: number }>();
  return r?.run_id === token;
}

async function releaseLock(db: D1Database, token: number): Promise<void> {
  await db.prepare(`DELETE FROM link_lock WHERE name = 'cron' AND run_id = ?`).bind(token).run();
}

export async function runNight(env: Env, opts: { trigger?: "cron" | "manual"; budget?: Budget } = {}): Promise<NightResult> {
  const db = env.LINK_DB;
  const budget = opts.budget ?? budgetFrom(env);
  const t0 = Date.now();
  let queries = 0;
  const res: NightResult = { sources: 0, queries: 0, ms: 0, tenants: [], order: [], stopped: null };
  const token = 1 + Math.floor(Math.random() * 2_000_000_000);
  const lanes: Lane[] = [];
  const used = () => queries + lanes.reduce((n, l) => n + l.s.queries, 0);

  queries++;
  if (!(await acquireLock(db, token))) {
    res.skipped = "locked";
    res.queries = queries;
    return res;
  }
  try {
    // 대기열이 있는 사용처 + 마지막 cron 처리 시각(라운드 로빈) + 이번 밤 처리량(밤 예산)
    queries++;
    const { results: rows } = await db
      .prepare(
        `SELECT t.tenant, t.plan, t.config, t.webhook, d.waiting,
                (SELECT MAX(started_at) FROM link_runs r WHERE r.tenant = t.tenant AND r.trigger = 'cron') AS last_run,
                (SELECT COALESCE(SUM(sources_scanned + errors), 0) FROM link_runs r WHERE r.tenant = t.tenant AND r.trigger = 'cron'
                    AND r.started_at >= datetime('now', '-12 hours')) AS night
           FROM (SELECT tenant, COUNT(*) AS waiting FROM link_dirty GROUP BY tenant) d
           JOIN link_tenants t ON t.tenant = d.tenant
          WHERE t.status = 'active' AND t.tenant <> 'shared'
          ORDER BY last_run IS NOT NULL, last_run, t.tenant`,
      )
      .all<TenantRow>();
    if (!rows.length) {
      res.idle = true;
      return res;
    }

    const sharedEditions = new Map<string, EditionIndex | null>();
    for (const t of rows) {
      const nightMax = PLAN_NIGHT_SOURCES[t.plan] ?? DEFAULT_NIGHT_SOURCES;
      const allowance = Math.max(0, nightMax - Number(t.night ?? 0));
      if (allowance <= 0) continue; // 밤 예산을 다 씀 → 다음 밤(거절하지 않음, 2.5)
      let config: TenantConfig = {};
      try {
        config = JSON.parse(t.config || "{}");
      } catch {
        /* 기본값 */
      }
      const s = new D1Stores(db, t.tenant, { sharedEditions });
      lanes.push({
        t, s, cfg: judgeConfig({ config }), queue: [], allowance,
        runLog: new D1RunLog(db, t.tenant), runId: null, stats: emptyStats(), meter: new UsageMeter(0),
        cpuMs: 0, created: 0, changed: [], failed: [],
      });
    }
    try {
    // 대기열은 사용처마다 이번 깨어남에 쓸 만큼만 읽는다
    for (const l of lanes) l.queue = await l.s.queue(Math.min(budget.sources, l.allowance));

    const stopReason = (): NightResult["stopped"] => {
      if (res.sources >= budget.sources) return "sources";
      if (used() >= budget.queries) return "queries";
      if (Date.now() - t0 >= budget.cpuMs) return "cpu";
      return null;
    };

    // 라운드 로빈: 사용처마다 하나씩 번갈아
    let progressed = true;
    outer: while (progressed) {
      progressed = false;
      for (const l of lanes) {
        if (!l.queue.length || l.allowance <= 0) continue;
        const why = stopReason();
        if (why) {
          res.stopped = why;
          break outer;
        }
        const item = l.queue.shift()!;
        if (l.runId == null) {
          l.runId = await l.runLog.start(opts.trigger ?? "cron", ENGINE_VERSION);
          queries++;
        }
        const s0 = Date.now();
        // 한 출처의 오류가 깨어남 전체를 멈추지 않게(processSource 가 실패 수를 올리고, 여기서는 남은 오류만 잡는다)
        const o = await processSource(l.s, item.key, { cfg: l.cfg, runId: l.runId, dry: false, reason: item.reason, queuedAt: item.queuedAt }).catch(
          (e): ProcessOutcome => ({ key: item.key, error: String(e).slice(0, 500), visibleChanged: false, chars: 0 }),
        );
        l.cpuMs += Date.now() - s0;
        addStats(l.stats, o);
        l.meter.add("chars_scanned", o.chars);
        if (o.plan) l.created += o.plan.insert.length;
        if (o.visibleChanged) l.changed.push(item.key);
        if (o.error) l.failed.push(`${item.key}${o.dropped ? "(3회 실패 — 대기열에서 뺌)" : ` (${o.failCount}회)`}: ${o.error.slice(0, 120)}`);
        l.allowance--;
        res.sources++;
        res.order.push(l.t.tenant);
        progressed = true;
      }
    }

    } catch (e) {
      // 깨어남 중 예상 못한 오류 — 아래 기록·사용량·알림은 그래도 한다
      console.error(`link-engine 실행 중단: ${String(e).slice(0, 300)}`);
      res.stopped = res.stopped ?? "error";
    }

    // 사용처별 기록·사용량·알림 — 사용처 하나가 실패해도 나머지는 한다
    for (const l of lanes) {
      if (l.runId == null) continue;
      try {
        l.meter.add("links_created", l.created);
        l.meter.add("cpu_ms", l.cpuMs);
        const note = l.failed.length ? JSON.stringify({ errors: l.failed.slice(0, 20) }).slice(0, 2000) : null;
        await l.runLog.finish(l.runId, { ...l.stats, cpu_ms: l.cpuMs, queries: l.s.queries }, note);
        await l.meter.statement(db, l.t.tenant).run();
        queries += 2;
        if (l.failed.length) console.error(`link-engine 실행 ${l.runId} ${l.t.tenant} 오류 ${l.failed.length}: ${l.failed.join(" | ").slice(0, 500)}`);
        let notify: NotifyResult | undefined;
        if (l.changed.length && l.t.webhook) {
          notify = await notifyChanged(env, db, l.t.tenant, l.t.webhook, l.runId, l.changed);
          queries++;
          if (!notify.sent) console.error(`link-engine 알림 실패 ${l.t.tenant}: ${notify.status ?? ""} ${notify.error ?? ""}`);
        }
        res.tenants.push({ tenant: l.t.tenant, run_id: l.runId, order: res.tenants.length, stats: l.stats, changed: l.changed.length, ...(notify ? { notify } : {}) });
      } catch (e) {
        console.error(`link-engine 실행 ${l.runId} ${l.t.tenant} 마무리 실패: ${String(e).slice(0, 300)}`);
      }
    }
    return res;
  } finally {
    await releaseLock(db, token).catch(() => {});
    res.queries = used() + 1; // + 잠금 풀기
    res.ms = Date.now() - t0;
  }
}
