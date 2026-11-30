// 비회원 문의 (2026-11-29 오너 결정) — 비밀번호 해시, Turnstile 검사, 하루 횟수 제한.
// 비회원 글은 글쓴이가 공용 계정 GUEST_AUTHOR 이고 이름·비밀번호 해시는 posts.guest_name·guest_pw_hash 에 둔다.

/** 비회원 글의 글쓴이(users.id) — 로그인 수단이 없는 공용 계정 (migrations/2026-11-29-guest-posts.sql) */
export const GUEST_AUTHOR = "guest";
/** Turnstile 위젯 action — 화면(PostEditor)과 같은 값 */
export const GUEST_POST_ACTION = "guest_post";
/**
 * 비회원 글 하루(한국 날짜) 한도 — IP 하나 / 같은 네트워크(IPv4 /24, IPv6 /48) / 모든 비회원 합계 (2026-11-30 조정).
 * 합계 한도는 IP 몇 개로 다 써 버리면 그날 진짜 문의가 막히므로 30 → 100 으로 올리고, 대신 네트워크 단위 한도(5)를 더했다.
 * 100 을 채우려면 서로 다른 네트워크 20곳 이상에서 글마다 Turnstile 을 통과해야 한다.
 */
export const GUEST_POSTS_PER_IP = 3;
export const GUEST_POSTS_PER_NET = 5;
export const GUEST_POSTS_PER_DAY = 100;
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

/** IP 가 속한 네트워크 — IPv4 는 앞 세 자리(/24), IPv6 는 앞 48비트(/48). 모르면 IP 그대로 */
export function ipNet(ip: string) {
  const v = ip.trim();
  const m4 = v.match(/^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/i);
  if (m4) return `${m4[1]}.${m4[2]}.${m4[3]}.0/24`;
  if (v.includes(":")) {
    const [head, tail = ""] = v.toLowerCase().split("::");
    const h = head ? head.split(":") : [];
    const t = v.includes("::") ? (tail ? tail.split(":") : []) : [];
    const groups = v.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
    return `${groups.slice(0, 3).map((g) => (g || "0").replace(/^0+(?=.)/, "")).join(":")}::/48`;
  }
  return v;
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
 * 여러 한도를 한 번에 원자적으로 올린다(확인과 저장 사이 경쟁 없음, 2026-11-30).
 * 모두 올린 뒤(RETURNING n) 하나라도 한도를 넘으면 올린 것을 모두 되돌리고 false.
 * 동시에 들어온 요청은 각자 다른 n 을 받으므로 한도를 넘겨 저장되는 일이 없다.
 */
export async function rateTake(db: D1Database, limits: [string, number][]) {
  const day = kstDay();
  const up = db.prepare("INSERT INTO rate_limits (key, day, n) VALUES (?, ?, 1) ON CONFLICT(key, day) DO UPDATE SET n = n + 1 RETURNING n");
  const res = await db.batch<{ n: number }>(limits.map(([k]) => up.bind(k, day)));
  const over = limits.some(([, max], i) => Number(res[i]?.results?.[0]?.n ?? Infinity) > max);
  if (over) {
    const down = db.prepare("UPDATE rate_limits SET n = MAX(n - 1, 0) WHERE key=? AND day=?");
    await db.batch(limits.map(([k]) => down.bind(k, day)));
    return false;
  }
  if (Math.random() < 0.05) await db.prepare("DELETE FROM rate_limits WHERE day < ?").bind(kstDay(Date.now() - 2 * 86400e3)).run();
  return true;
}
/** rateTake 로 올린 것을 되돌린다(저장 실패 때) */
export async function rateGiveBack(db: D1Database, keys: string[]) {
  const day = kstDay();
  const down = db.prepare("UPDATE rate_limits SET n = MAX(n - 1, 0) WHERE key=? AND day=?");
  await db.batch(keys.map((k) => down.bind(k, day)));
}

/**
 * 로컬·시험 환경인가 — SITE_ORIGIN 이 http:// (localhost·Tailscale 주소 등)이면 로컬로 본다.
 * 운영(https://jsbeob.com)이거나 SITE_ORIGIN 이 없으면 운영으로 보고 엄격하게 검사한다(fail closed).
 */
export function isLocalSite(env: any) {
  return /^http:\/\//i.test(String(env.SITE_ORIGIN ?? "").trim());
}
/**
 * Turnstile 이 돌려준 hostname 허용 목록 — TURNSTILE_HOSTNAMES(쉼표 구분)가 있으면 그것,
 * 없으면 이미 있는 설정 SITE_ORIGIN·ALLOWED_ORIGINS 의 호스트(+ www. 붙인 것)를 기본으로 쓴다 (2026-11-30).
 */
export function turnstileHosts(env: any) {
  const set = (xs: string[]) => [...new Set(xs.map((h) => h.trim().toLowerCase()).filter(Boolean))];
  const explicit = set(String(env.TURNSTILE_HOSTNAMES ?? "").split(","));
  if (explicit.length) return explicit;
  const hosts: string[] = [];
  for (const o of [env.SITE_ORIGIN, ...String(env.ALLOWED_ORIGINS ?? "").split(",")]) {
    try {
      const h = new URL(String(o ?? "").trim()).hostname;
      if (!h) continue;
      hosts.push(h);
      if (!h.startsWith("www.") && h.includes(".") && !/^[\d.]+$/.test(h)) hosts.push(`www.${h}`);
    } catch {}
  }
  return set(hosts);
}

/**
 * Turnstile Siteverify — 실패·오류·설정 없음은 모두 거절(fail closed).
 * action 은 GUEST_POST_ACTION, hostname 은 turnstileHosts 목록에 있어야 한다.
 * 운영: 허용 목록이 비면 거절, Cloudflare 테스트 키 결과(metadata.result_with_testing_key)도 거절.
 * 로컬(isLocalSite): 테스트 키는 action·hostname 을 돌려주지 않아 그 두 검사를 건너뛰고, 허용 목록 검사도 TURNSTILE_HOSTNAMES 가 있을 때만 한다(예전과 같음).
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
  const local = isLocalSite(env);
  if (r.metadata?.result_with_testing_key) return local;
  if (r.action !== GUEST_POST_ACTION) return false;
  if (local && !String(env.TURNSTILE_HOSTNAMES ?? "").trim()) return true;
  const hosts = turnstileHosts(env);
  return hosts.length > 0 && hosts.includes(String(r.hostname ?? "").toLowerCase());
}
