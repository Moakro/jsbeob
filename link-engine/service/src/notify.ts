// 사용처 알림(설계 5.6): 한 번 깨어남에서 화면에 보이는 연결(auto·approved)이 바뀐 출처 목록을 사용처마다 한 번 보낸다.
// 알림 주소 link_tenants.webhook:
//   'binding:<바인딩 이름>/<경로>'  같은 계정 사용처 — service binding(jsbeob: 'binding:JSBEOB_API/api/link-engine/changed')
//   'https://…'                      바깥 사용처(로컬 시험은 http://127.0.0.1·localhost 도 받음)
// 서명: X-Link-Engine-Signature: t=<유닉스 초>,v1=<HMAC-SHA256(열쇠, "<t>.<본문>") hex>[,v1=…]
//   열쇠 = 그 사용처의 살아 있는 ingest 키 해시(hex 글자). 사용처는 자기 키 원문의 SHA-256 으로 같은 열쇠를 만들어 확인한다.
//   살아 있는 ingest 키마다 v1 을 하나씩 붙인다(교체 중이어도 어느 키든 맞음). 엔진에 새 비밀값이 필요 없다.
// 알림 실패는 실행을 멈추지 않는다(사용처 페이지 캐시는 5분 뒤 저절로 새로워진다).

import type { D1Database, Env, Fetcher } from "./d1.ts";

export const SIGNATURE_HEADER = "X-Link-Engine-Signature";

async function hmacHex(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signature(keyHashes: string[], body: string, t = Math.floor(Date.now() / 1000)): Promise<string> {
  const parts = [`t=${t}`];
  for (const h of keyHashes) parts.push(`v1=${await hmacHex(h, `${t}.${body}`)}`);
  return parts.join(",");
}

function target(env: Env, webhook: string): { fetcher: Fetcher | null; url: string } | null {
  const b = /^binding:([A-Za-z_][A-Za-z0-9_]*)(\/.*)?$/.exec(webhook);
  if (b) {
    const f = env[b[1]] as Fetcher | undefined;
    if (!f || typeof f.fetch !== "function") return null;
    return { fetcher: f, url: `https://${b[1].toLowerCase()}${b[2] ?? "/"}` };
  }
  if (/^https:\/\//.test(webhook) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(webhook)) return { fetcher: null, url: webhook };
  return null;
}

export interface NotifyResult {
  tenant: string;
  sent: boolean;
  status?: number;
  error?: string;
}

/** 바뀐 출처 목록을 한 번 보낸다. 쿼리 1개(키 해시) + 요청 1개 */
export async function notifyChanged(env: Env, db: D1Database, tenant: string, webhook: string | null, runId: number | null, sources: string[]): Promise<NotifyResult> {
  if (!webhook || !sources.length) return { tenant, sent: false };
  const to = target(env, webhook);
  if (!to) return { tenant, sent: false, error: `알림 주소를 쓸 수 없음: ${webhook}` };
  const { results } = await db
    .prepare(`SELECT key_hash FROM link_api_keys WHERE tenant = ? AND revoked_at IS NULL AND (',' || replace(scopes, ' ', '') || ',') LIKE '%,ingest,%' ORDER BY created_at DESC`)
    .bind(tenant)
    .all<{ key_hash: string }>();
  if (!results.length) return { tenant, sent: false, error: "서명할 키 없음" };
  const body = JSON.stringify({ tenant, run_id: runId, sources: [...new Set(sources)].sort() });
  const init: RequestInit = {
    method: "POST",
    headers: { "content-type": "application/json", [SIGNATURE_HEADER]: await signature(results.map((r) => r.key_hash), body) },
    body,
  };
  try {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 10_000);
    const res = await (to.fetcher ? to.fetcher.fetch(to.url, { ...init, signal: ac.signal }) : fetch(to.url, { ...init, signal: ac.signal })).finally(() => clearTimeout(timer));
    if (!res.ok) return { tenant, sent: false, status: res.status, error: (await res.text().catch(() => "")).slice(0, 200) };
    return { tenant, sent: true, status: res.status };
  } catch (e) {
    return { tenant, sent: false, error: String(e).slice(0, 200) };
  }
}
