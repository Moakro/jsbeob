// 엔진 API v1 '관리 — 수동 실행'(설계 2.7 POST /v1/run?dry=1, 5.4 바뀐 점 쓰기).
// P2: 사용처 하나의 출처를 core 로 돌린다. dry=1 이면 쓰지 않고 결과만 돌려준다.
// 심야 실행(예산·잠금·라운드 로빈·알림)은 runner.ts(P4). 수동 실행은 잠금·예산 없이 한 사용처만 — 출처 하나 처리는 같다(process.ts).

import { ENGINE_VERSION } from "../../../core/config.ts";
import { requireScope, type Auth } from "../auth.ts";
import { need, readJson } from "../http.ts";
import { addStats, emptyStats, processSource } from "../process.ts";
import { D1RunLog, D1Stores } from "../store/d1.ts";
import type { UsageMeter } from "../usage.ts";
import { judgeConfig } from "./read.ts";

const MAX = 100;

interface RunBody {
  /** 이 출처들만 */
  keys?: string[];
  /** 받아 둔 출처 전부(대기열 무시) */
  all?: boolean;
  limit?: number;
  offset?: number;
}

export async function run(req: Request, a: Auth, s: D1Stores, url: URL, meter: UsageMeter) {
  requireScope(a, "admin");
  const dry = url.searchParams.get("dry") === "1";
  const body = req.headers.get("content-length") === "0" ? {} : await readJson<RunBody>(req).catch(() => ({}) as RunBody);
  const limit = Math.min(Math.max(1, body.limit ?? 40), MAX);
  let keys: string[];
  const reasons = new Map<string, { reason: string; queuedAt: string }>();
  if (body.keys) {
    need(Array.isArray(body.keys) && body.keys.length <= MAX, `keys 는 ${MAX}개까지`);
    keys = body.keys.map(String);
  } else if (body.all) {
    const { results } = await s.db
      .prepare(`SELECT src_key FROM link_sources WHERE tenant = ? ORDER BY src_key LIMIT ? OFFSET ?`)
      .bind(a.tenant, limit, Math.max(0, body.offset ?? 0))
      .all<{ src_key: string }>();
    keys = results.map((r) => r.src_key);
  } else {
    const q = await s.queue(limit);
    keys = q.map((x) => x.key);
    for (const x of q) reasons.set(x.key, x);
  }

  const t0 = Date.now();
  const cfg = judgeConfig(a);
  const runLog = dry ? null : new D1RunLog(s.db, a.tenant);
  const runId = runLog ? await runLog.start("manual", ENGINE_VERSION) : null;
  const stats = emptyStats();
  const out: unknown[] = [];
  const missing: string[] = [];
  let created = 0;

  await s.prefetch(keys);
  for (const key of keys) {
    const o = await processSource(s, key, { cfg, firstMentionOnly: a.config.first_mention_only !== false, runId, dry, reason: reasons.get(key)?.reason, queuedAt: reasons.get(key)?.queuedAt });
    addStats(stats, o);
    meter.add("chars_scanned", o.chars);
    if (o.missing) {
      missing.push(key);
      continue;
    }
    if (o.error || !o.result || !o.plan) {
      out.push({ src_key: key, error: (o.error ?? "").slice(0, 200), fail_count: o.failCount ?? null, dropped: !!o.dropped });
      continue;
    }
    const { result: r, plan } = o;
    if (!dry) created += plan.insert.length;
    out.push({
      src_key: key,
      mentions: r.mentions.length,
      entities: r.entities,
      links: r.links,
      editor_checks: r.editorChecks.map((c) => ({ block: c.block, result: c.result, editor: c.editor })),
      plan: { insert: plan.insert.length, update: plan.update.length, remove: plan.remove.length, keep: plan.keep.length },
    });
  }
  const cpu = Date.now() - t0;
  meter.add("cpu_ms", cpu);
  meter.add("links_created", created);
  if (runLog && runId != null) await runLog.finish(runId, { ...stats, cpu_ms: cpu, queries: s.queries });
  return { dry, run_id: runId, engine: ENGINE_VERSION, stats, missing, sources: out };
}
