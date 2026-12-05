// 자료 연결 엔진(모악아카이브) → jsbeob 알림 받기(설계 docs/design/link-engine.md 5.6, 8장 P4).
//   POST /api/link-engine/changed  {tenant, run_id, sources: ['article:<id>', …]}
// 엔진 심야 실행에서 화면 연결(auto·approved)이 바뀐 출처 목록이 한 번 온다(service binding JSBEOB_API).
// 서명 X-Link-Engine-Signature: t=<초>,v1=<HMAC-SHA256(열쇠, "<t>.<본문>")> — 열쇠 = SHA-256(LINK_ENGINE_KEY) hex(엔진이 가진 키 해시).
// 받으면: 그 출처의 연결 캐시(Cache API, 이 POP)를 지우고 비회원 페이지 캐시 버전(KV page-cache:version)을 한 번 올린다.
// 키·서명이 없거나 틀리면 404/401 — 바깥에서 불러도 아무 일도 안 한다.

import { forgetSource } from "./client";

const PATH = "/api/link-engine/changed";
const MAX_AGE_S = 600;
const MAX_SOURCES = 5000;
const VERSION_KEY = "page-cache:version"; // src/lib/page-cache.ts 와 같은 이름

const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function sha256Hex(s) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
}
function sameHex(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** 서명 확인 — 맞으면 true */
export async function verifyEngineSignature(env, header, body, now = Date.now()) {
  if (!env.LINK_ENGINE_KEY || !header) return false;
  const t = /(?:^|,)t=(\d+)/.exec(header)?.[1];
  if (!t || Math.abs(now / 1000 - Number(t)) > MAX_AGE_S) return false;
  const want = await hmacHex(await sha256Hex(env.LINK_ENGINE_KEY), `${t}.${body}`);
  return [...header.matchAll(/v1=([0-9a-f]{64})/g)].some((m) => sameHex(m[1], want));
}

/** 비회원 페이지 캐시 버전 올리기 — 사이트(src/lib/page-cache.ts bumpContentVersion)와 같은 KV·같은 값 모양 */
export async function bumpPageCache(env) {
  const kv = env.PAGE_CACHE;
  if (!kv || typeof kv.put !== "function") return false;
  try {
    await kv.put(VERSION_KEY, Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    return true;
  } catch {
    return false;
  }
}

export async function handleLinkEngineHook(req, env, path) {
  if (path !== PATH) return null;
  if (!env.LINK_ENGINE_KEY) return json({ error: "not found" }, 404);
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  const body = await req.text();
  if (body.length > 1_000_000) return json({ error: "too large" }, 413);
  if (!(await verifyEngineSignature(env, req.headers.get("X-Link-Engine-Signature"), body))) return json({ error: "bad signature" }, 401);
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return json({ error: "bad json" }, 400);
  }
  const sources = Array.isArray(data?.sources) ? data.sources.filter((k) => typeof k === "string" && /^(article|place|post):[\w-]+$/.test(k)).slice(0, MAX_SOURCES) : [];
  for (const k of sources) await forgetSource(k);
  const bumped = sources.length ? await bumpPageCache(env) : false;
  console.log(`link-engine changed: run ${data?.run_id ?? "-"} 출처 ${sources.length} 페이지 캐시 ${bumped ? "올림" : "못 올림"}`);
  return json({ ok: true, forgotten: sources.length, page_cache_bumped: bumped });
}
