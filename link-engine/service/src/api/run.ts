// 엔진 API v1 '관리 — 수동 실행'(설계 2.7 POST /v1/run?dry=1, 5.4 바뀐 점 쓰기).
// P2: 사용처 하나의 출처를 core 로 돌린다. dry=1 이면 쓰지 않고 결과만 돌려준다.
// 심야 cron·예산·잠금·재시도·알림은 P4.

import { ENGINE_VERSION } from "../../../core/config.ts";
import { analyzeSource, planWrites } from "../../../core/runner.ts";
import type { SourceResult } from "../../../core/types.ts";
import { requireScope, type Auth } from "../auth.ts";
import { batchAll, type D1PreparedStatement } from "../d1.ts";
import { need, readJson } from "../http.ts";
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
  if (body.keys) {
    need(Array.isArray(body.keys) && body.keys.length <= MAX, `keys 는 ${MAX}개까지`);
    keys = body.keys.map(String);
  } else if (body.all) {
    const { results } = await s.db
      .prepare(`SELECT src_key FROM link_sources WHERE tenant = ? ORDER BY src_key LIMIT ? OFFSET ?`)
      .bind(a.tenant, limit, Math.max(0, body.offset ?? 0))
      .all<{ src_key: string }>();
    keys = results.map((r) => r.src_key);
  } else keys = await s.dirty(limit);

  const t0 = Date.now();
  const cfg = judgeConfig(a);
  const runLog = dry ? null : new D1RunLog(s.db, a.tenant);
  const runId = runLog ? await runLog.start("manual", ENGINE_VERSION) : null;
  const stats = { sources_scanned: 0, mentions_found: 0, links_auto: 0, links_pending: 0, links_unresolved: 0, links_stale: 0, links_removed: 0, errors: 0 };
  const out: unknown[] = [];
  const missing: string[] = [];
  let created = 0;

  for (const key of keys) {
    const doc = await s.get(key);
    if (!doc) {
      missing.push(key);
      if (!dry) await s.db.prepare(`DELETE FROM link_dirty WHERE tenant = ? AND src_key = ?`).bind(a.tenant, key).run();
      continue;
    }
    meter.add("chars_scanned", doc.fragments.reduce((n, f) => n + f.text.length, 0));
    let r: SourceResult;
    try {
      const rejected = await s.rejectedFingerprints(key);
      r = await analyzeSource(doc, { loci: s, config: cfg, rejected });
    } catch (e) {
      stats.errors++;
      if (!dry)
        await s.db
          .prepare(
            `INSERT INTO link_state (tenant, src_key, blocks_hash, engine_ver, scanned_at, fail_count, last_error) VALUES (?, ?, '', ?, datetime('now'), 1, ?)
             ON CONFLICT (tenant, src_key) DO UPDATE SET fail_count = fail_count + 1, last_error = excluded.last_error, scanned_at = excluded.scanned_at`,
          )
          .bind(a.tenant, key, ENGINE_VERSION, String(e).slice(0, 500))
          .run();
      out.push({ src_key: key, error: String(e).slice(0, 200) });
      continue;
    }
    const existing = await s.forSource(key);
    const plan = planWrites(existing, r.links);
    stats.sources_scanned++;
    stats.mentions_found += r.mentions.length;
    for (const l of r.links) {
      if (l.status === "auto") stats.links_auto++;
      else if (l.status === "pending") stats.links_pending++;
      else stats.links_unresolved++;
    }
    stats.links_removed += plan.remove.length;
    if (!dry) {
      const stmts: D1PreparedStatement[] = [
        ...plan.insert.map((d) => s.insertLink(d, runId)),
        ...plan.update.map((u) => s.updateLink(u.id, u.draft, runId)),
        ...plan.remove.map((id) => s.removeLink(id)),
        s.db
          .prepare(
            `INSERT INTO link_state (tenant, src_key, blocks_hash, engine_ver, scanned_at, fail_count, last_error)
             SELECT tenant, src_key, blocks_hash, ?, datetime('now'), 0, NULL FROM link_sources WHERE tenant = ? AND src_key = ?
             ON CONFLICT (tenant, src_key) DO UPDATE SET blocks_hash = excluded.blocks_hash, engine_ver = excluded.engine_ver, scanned_at = excluded.scanned_at, fail_count = 0, last_error = NULL`,
          )
          .bind(ENGINE_VERSION, a.tenant, key),
        s.db.prepare(`DELETE FROM link_dirty WHERE tenant = ? AND src_key = ?`).bind(a.tenant, key),
      ];
      await batchAll(s.db, stmts);
      created += plan.insert.length;
    }
    out.push({
      src_key: key,
      mentions: r.mentions.length,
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
