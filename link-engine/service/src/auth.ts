// API 키·권한·사용처 확인(설계 2.5). tenant 는 키에서만 정한다(요청 값으로 받지 않음).

import type { D1Database } from "./d1.ts";
import { HttpError } from "./http.ts";

export const SCOPES = ["ingest", "read", "review", "export", "admin", "shared"] as const;
export type Scope = (typeof SCOPES)[number];

export interface Tenant {
  tenant: string;
  name: string;
  plan: string;
  config: TenantConfig;
}

export interface TenantConfig {
  /** 판정 기준값 덮어쓰기(core JudgeConfig 일부) */
  judge?: Record<string, number>;
  /** public 조각의 auto·approved 연결을 다른 사용처의 공용 역링크에 내준다(2.6) */
  share_backlinks?: boolean;
  /** 장소·인물·용어는 글마다 첫 언급만(4.7, 오너 결정 7). 기본 켬 — 모악로 도서 탭은 Zio·오너가 정한다 */
  first_mention_only?: boolean;
}

export interface Auth extends Tenant {
  scopes: Set<Scope>;
  keyHash: string;
}

export async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function authenticate(req: Request, db: D1Database): Promise<Auth> {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  if (!m) throw new HttpError(401, "unauthorized", "Authorization: Bearer <사용처 키> 가 필요합니다");
  const keyHash = await sha256Hex(m[1]);
  const row = await db
    .prepare(
      `SELECT k.tenant, k.scopes, t.name, t.plan, t.status, t.config
         FROM link_api_keys k JOIN link_tenants t ON t.tenant = k.tenant
        WHERE k.key_hash = ? AND k.revoked_at IS NULL`,
    )
    .bind(keyHash)
    .first<{ tenant: string; scopes: string; name: string; plan: string; status: string; config: string }>();
  if (!row) throw new HttpError(401, "unauthorized", "키가 없거나 폐기됐습니다");
  if (row.tenant === "shared") throw new HttpError(403, "forbidden", "공용(shared)은 키를 가질 수 없습니다");
  if (row.status !== "active") throw new HttpError(403, "tenant_inactive", `사용처 상태: ${row.status}`);
  let config: TenantConfig = {};
  try {
    config = JSON.parse(row.config || "{}");
  } catch {
    /* 설정이 깨졌으면 기본값 */
  }
  const scopes = new Set(row.scopes.split(",").map((s) => s.trim()).filter((s): s is Scope => (SCOPES as readonly string[]).includes(s)));
  return { tenant: row.tenant, name: row.name, plan: row.plan, config, scopes, keyHash };
}

export function requireScope(a: Auth, ...need: Scope[]): void {
  for (const s of need) if (!a.scopes.has(s)) throw new HttpError(403, "forbidden", `권한 '${s}' 이 필요합니다`);
}
