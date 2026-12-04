// 자료 연결 엔진(가칭) 연결부 — 엔진 부르기(설계 docs/design/link-engine.md 2.4, 2.7, 8장 P3).
// jsbeob-api → 엔진은 service binding LINK_ENGINE 으로만 부른다(인터넷을 안 거침). 사용처 키는 비밀값 LINK_ENGINE_KEY.
// 엔진이 없거나(바인딩·키 없음) 느리거나 실패하면 null 을 돌려주고, 부르는 쪽은 연결 없이 지금처럼 동작한다(2.4 '엔진이 멈춰도').

/** 엔진을 쓸 수 있는가(바인딩과 키가 다 있을 때만) */
export function engineOn(env) {
  return !!(env.LINK_ENGINE && typeof env.LINK_ENGINE.fetch === "function" && env.LINK_ENGINE_KEY);
}

/**
 * 엔진 API 한 번 부르기. 실패(엔진 없음·시간 초과·오류 응답)는 null.
 * @param {number} timeoutMs 화면 그리기용은 짧게(300ms), 보내기는 길게
 */
export async function callEngine(env, method, path, body = undefined, timeoutMs = 5000) {
  if (!engineOn(env)) return null;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await env.LINK_ENGINE.fetch(`https://link-engine${path}`, {
      method,
      headers: { Authorization: `Bearer ${env.LINK_ENGINE_KEY}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ac.signal
    });
    if (!res.ok) {
      console.log(`link-engine ${method} ${path} → ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
      return null;
    }
    return await res.json();
  } catch (e) {
    console.log(`link-engine ${method} ${path} 실패: ${String(e).slice(0, 200)}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const enc = encodeURIComponent;
/** 출처 키(2.7): article:<id> / place:<id> / post:<id> */
export const srcKey = (type, id) => `${type}:${id}`;

// ── 화면 그리기용 읽기 — Cache API 5분(2.4) ──
const CACHE_TTL = 300;
const cacheReq = (path) => new Request(`https://link-engine.cache${path}`);

async function cachedGet(env, path, timeoutMs) {
  if (!engineOn(env)) return null;
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache) {
    const hit = await cache.match(cacheReq(path)).catch(() => null);
    if (hit) return hit.json().catch(() => null);
  }
  const data = await callEngine(env, "GET", path, undefined, timeoutMs);
  if (data && cache) {
    const res = new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${CACHE_TTL}` } });
    await cache.put(cacheReq(path), res).catch(() => {});
  }
  return data;
}

/** 이 출처의 화면 연결(auto·approved·editor). 실패하면 null → 연결 없이 그린다 */
export async function sourceLinks(env, key) {
  const d = await cachedGet(env, `/v1/sources/${enc(key)}/links`, 300);
  return Array.isArray(d?.links) ? d.links : null;
}

/** 이 대상(장 글·글·장소)을 가리키는 출처 목록. 실패하면 null → content_refs 로 */
export async function targetBacklinks(env, type, id) {
  const d = await cachedGet(env, `/v1/targets/${enc(type)}/${enc(id)}/backlinks`, 300);
  return Array.isArray(d?.backlinks) ? d.backlinks : null;
}

/** 보낸 뒤 그 출처의 화면 연결 캐시를 지운다(이 POP 만 — 나머지는 5분 뒤) */
export async function forgetSource(key) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache) await cache.delete(cacheReq(`/v1/sources/${enc(key)}/links`)).catch(() => {});
}

// ── 보내기 ──
export const putSource = (env, key, body) => callEngine(env, "PUT", `/v1/sources/${enc(key)}`, body, 10000);
export const deleteSource = (env, key) => callEngine(env, "DELETE", `/v1/sources/${enc(key)}`, undefined, 10000);
export const putEditorLinks = (env, key, links) => callEngine(env, "POST", "/v1/links/editor", { src_key: key, links }, 10000);
export const putChapter = (env, work, edition, ref, body) =>
  callEngine(env, "PUT", `/v1/works/${enc(work)}/editions/${enc(edition)}/chapters/${enc(ref)}`, body, 20000);
