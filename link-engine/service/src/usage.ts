// 사용량 기록(설계 2.5 link_usage_daily) — 요청·실행마다 더한다. 날짜는 한국 날짜.

import type { D1Database, D1PreparedStatement } from "./d1.ts";

export type UsageField = "api_calls" | "sources_ingested" | "chars_scanned" | "links_created" | "links_reviewed" | "exports" | "cpu_ms";
const FIELDS: UsageField[] = ["api_calls", "sources_ingested", "chars_scanned", "links_created", "links_reviewed", "exports", "cpu_ms"];

export function kstDay(now = Date.now()): string {
  return new Date(now + 9 * 3600_000).toISOString().slice(0, 10);
}

/** 한 요청 동안 모았다가 끝에 한 문장으로 더한다 */
export class UsageMeter {
  private acc: Partial<Record<UsageField, number>>;
  /** apiCalls: 요청 하나 = 1, 심야 실행기 = 0 */
  constructor(apiCalls = 1) {
    this.acc = { api_calls: apiCalls };
  }
  add(f: UsageField, n = 1): void {
    this.acc[f] = (this.acc[f] ?? 0) + n;
  }
  statement(db: D1Database, tenant: string, day = kstDay()): D1PreparedStatement {
    const vals = FIELDS.map((f) => Math.round(this.acc[f] ?? 0));
    return db
      .prepare(
        `INSERT INTO link_usage_daily (tenant, day, ${FIELDS.join(", ")}) VALUES (?, ?, ${FIELDS.map(() => "?").join(", ")})
         ON CONFLICT (tenant, day) DO UPDATE SET ${FIELDS.map((f) => `${f} = ${f} + excluded.${f}`).join(", ")}`,
      )
      .bind(tenant, day, ...vals);
  }
}

export async function usageMonth(db: D1Database, tenant: string, month: string) {
  const { results } = await db
    .prepare(`SELECT day, ${FIELDS.join(", ")} FROM link_usage_daily WHERE tenant = ? AND day LIKE ? ORDER BY day`)
    .bind(tenant, `${month}-%`)
    .all<Record<string, number | string>>();
  const total: Record<string, number> = Object.fromEntries(FIELDS.map((f) => [f, 0]));
  for (const r of results) for (const f of FIELDS) total[f] += Number(r[f] ?? 0);
  return { month, days: results, total };
}
