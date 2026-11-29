// 비회원 문의 (2026-11-29 오너 결정) — 비밀번호 해시, Turnstile 검사, 하루 횟수 제한.
// 비회원 글은 글쓴이가 공용 계정 GUEST_AUTHOR 이고 이름·비밀번호 해시는 posts.guest_name·guest_pw_hash 에 둔다.

/** 비회원 글의 글쓴이(users.id) — 로그인 수단이 없는 공용 계정 (migrations/2026-11-29-guest-posts.sql) */
export const GUEST_AUTHOR = "guest";
/** Turnstile 위젯 action — 화면(PostEditor)과 같은 값 */
export const GUEST_POST_ACTION = "guest_post";
/** 한 IP 가 하루(한국 날짜)에 쓸 수 있는 비회원 글 / 모든 비회원 합계 */
export const GUEST_POSTS_PER_IP = 3;
export const GUEST_POSTS_PER_DAY = 30;
/** 한 IP 가 하루에 틀릴 수 있는 비밀번호 횟수 */
export const GUEST_PW_FAILS_PER_IP = 10;

const enc = new TextEncoder();
const PBKDF2_ITER = 100000; // Workers 의 PBKDF2 최대 반복 수

function b64u(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64u(s: string) {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function pbkdf2(pw: string, salt: Uint8Array, iter: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
  return new Uint8Array(bits);
}
/** 저장 형식: pbkdf2$<반복>$<salt>$<hash> */
export async function hashGuestPassword(pw: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${PBKDF2_ITER}$${b64u(salt)}$${b64u(await pbkdf2(pw, salt, PBKDF2_ITER))}`;
}
export async function verifyGuestPassword(pw: string, stored: string | null | undefined) {
  const [alg, iter, salt, hash] = (stored ?? "").split("$");
  if (alg !== "pbkdf2" || !iter || !salt || !hash) return false;
  const got = b64u(await pbkdf2(pw, unb64u(salt), Number(iter)));
  if (got.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

export function clientIp(req: Request) {
  return req.headers.get("CF-Connecting-IP") ?? req.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ?? "";
}
/** IP 는 저장하지 않고 AUTH_SECRET 을 섞은 해시로만 센다 */
export async function ipKey(secret: string, ip: string) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(`${secret}|ip|${ip}`));
  return b64u(new Uint8Array(d)).slice(0, 22);
}

const kstDay = (ms = Date.now()) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
export async function rateCount(db: D1Database, key: string) {
  const r = await db.prepare("SELECT n FROM rate_limits WHERE key=? AND day=?").bind(key, kstDay()).first<{ n: number }>();
  return r?.n ?? 0;
}
export async function rateBump(db: D1Database, key: string) {
  await db
    .prepare("INSERT INTO rate_limits (key, day, n) VALUES (?, ?, 1) ON CONFLICT(key, day) DO UPDATE SET n = n + 1")
    .bind(key, kstDay())
    .run();
  // 지난 날짜 기록은 가끔 지운다
  if (Math.random() < 0.05) await db.prepare("DELETE FROM rate_limits WHERE day < ?").bind(kstDay(Date.now() - 2 * 86400e3)).run();
}

/**
 * Turnstile Siteverify — 실패·오류·설정 없음은 모두 거절(fail closed).
 * action 은 GUEST_POST_ACTION, TURNSTILE_HOSTNAMES(쉼표 구분)가 있으면 hostname 도 맞아야 한다.
 * Cloudflare 테스트 키(로컬 시험)는 action·hostname 을 돌려주지 않아 그 두 검사만 건너뛴다.
 */
export async function verifyTurnstile(env: any, token: unknown, ip: string) {
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!secret || typeof token !== "string" || !token || token.length > 2048) return false;
  let r: any;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
    });
    if (!res.ok) return false;
    r = await res.json();
  } catch {
    return false;
  }
  if (r?.success !== true) return false;
  if (r.metadata?.result_with_testing_key) return true;
  if (r.action !== GUEST_POST_ACTION) return false;
  const hosts = String(env.TURNSTILE_HOSTNAMES ?? "")
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean);
  return !hosts.length || hosts.includes(r.hostname);
}
