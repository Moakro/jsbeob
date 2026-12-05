// 엔진 서비스 시험 틀: 로컬 wrangler dev(엔진 Worker + 로컬 엔진 D1)를 이 시험만의 폴더·포트로 띄운다.
// 상태 폴더: link-engine/service/.wrangler/test-state(git 제외) — 시작 때 비우고 끝나면 지운다.
// LINK_SERVICE_TEST=0 이면 건너뛴다.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SERVICE = path.resolve(HERE, "../service");
const REPO = path.resolve(HERE, "../..");
const WRANGLER = path.join(REPO, "node_modules/.bin/wrangler");
const CONFIG = path.join(SERVICE, "wrangler.toml");

export function serviceSkipReason(): string | null {
  if (process.env.LINK_SERVICE_TEST === "0") return "LINK_SERVICE_TEST=0";
  if (!fs.existsSync(WRANGLER)) return "wrangler 없음(pnpm install)";
  return null;
}

async function freePort(): Promise<number> {
  return new Promise((res, rej) => {
    const s = net.createServer();
    s.once("error", rej);
    s.listen(0, "127.0.0.1", () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => res(p));
    });
  });
}

export function newKey(): { key: string; hash: string } {
  const key = "le_test_" + randomBytes(18).toString("base64url");
  return { key, hash: createHash("sha256").update(key).digest("hex") };
}

export interface Service {
  base: string;
  state: string;
  sql(sql: string): void;
  /** 읽기(SELECT) — 결과 행 */
  query<T = Record<string, any>>(sql: string): T[];
  /** cron 한 번(wrangler dev --test-scheduled 일 때만) */
  cron(expr?: string): Promise<string>;
  stop(): Promise<void>;
}

function wrangler(args: string[], state: string) {
  const r = spawnSync(WRANGLER, [...args, "-c", CONFIG, "--persist-to", state], {
    cwd: REPO,
    env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
    encoding: "utf8",
  });
  if (r.status !== 0) throw new Error(`wrangler ${args.join(" ")} 실패:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

export async function startService(opts: { name?: string; args?: string[] } = {}): Promise<Service> {
  const state = process.env.LINK_SERVICE_STATE ?? path.join(SERVICE, ".wrangler", opts.name ?? "test-state");
  fs.rmSync(state, { recursive: true, force: true });
  fs.mkdirSync(state, { recursive: true });
  wrangler(["d1", "migrations", "apply", "link-engine-db", "--local"], state);
  const sql = (text: string) => {
    const f = path.join(state, `q-${Date.now()}-${Math.random().toString(36).slice(2)}.sql`);
    fs.writeFileSync(f, text);
    try {
      wrangler(["d1", "execute", "link-engine-db", "--local", "--file", f], state);
    } finally {
      fs.rmSync(f, { force: true });
    }
  };
  const query = (text: string) => {
    const out = wrangler(["d1", "execute", "link-engine-db", "--local", "--json", "--command", text], state);
    const i = out.indexOf("[");
    return i >= 0 ? (JSON.parse(out.slice(i))[0]?.results ?? []) : [];
  };
  // wrangler dev 번들 임시 폴더(service/.wrangler/tmp/<dev-…>)는 시험 파일끼리 함께 쓰는 곳이라 이 인스턴스가 만든 것만 지운다(동시에 시작하면 구분이 안 되므로 test:link 는 파일을 차례로 돈다)
  const TMP = path.join(SERVICE, ".wrangler", "tmp");
  const tmpBefore = new Set(fs.existsSync(TMP) ? fs.readdirSync(TMP) : []);
  const port = await freePort();
  const inspector = await freePort();
  const child: ChildProcess = spawn(
    WRANGLER,
    ["dev", "-c", CONFIG, "--persist-to", state, "--ip", "127.0.0.1", "--port", String(port), "--inspector-port", String(inspector), "--show-interactive-dev-session=false", ...(opts.args ?? [])],
    {
      cwd: REPO,
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false", WRANGLER_REGISTRY_PATH: path.join(state, "registry") },
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let log = "";
  child.stdout!.on("data", (d) => (log += d));
  child.stderr!.on("data", (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;
  const until = Date.now() + 90_000;
  for (;;) {
    if (child.exitCode != null) throw new Error(`wrangler dev 가 끝남:\n${log}`);
    try {
      const r = await fetch(`${base}/v1/ping`);
      if (r.ok) break;
    } catch {
      /* 아직 */
    }
    if (Date.now() > until) {
      process.kill(-child.pid!, "SIGKILL");
      throw new Error(`wrangler dev 가 90초 안에 안 뜸:\n${log}`);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return {
    base,
    state,
    sql,
    query,
    async cron(expr = "*/20 17-19 * * *") {
      // wrangler dev 가 쉬던 연결(keep-alive)을 닫았으면 한 번 더 — 요청이 닿기 전에 끊긴 것이라 두 번 돌지 않는다
      const once = () => fetch(`${base}/__scheduled?cron=${encodeURIComponent(expr)}`);
      const r = await once().catch((e) => (e?.cause?.code === "UND_ERR_SOCKET" ? once() : Promise.reject(e)));
      return r.text();
    },
    async stop() {
      if (child.exitCode == null) {
        const done = new Promise((r) => child.once("exit", r));
        try {
          process.kill(-child.pid!, "SIGINT");
        } catch {
          /* 이미 끝 */
        }
        await Promise.race([done, new Promise((r) => setTimeout(r, 5000))]);
        if (child.exitCode == null) {
          try {
            process.kill(-child.pid!, "SIGKILL");
          } catch {
            /* 이미 끝 */
          }
        }
      }
      if (!process.env.LINK_SERVICE_KEEP) fs.rmSync(state, { recursive: true, force: true });
      for (const d of fs.existsSync(TMP) ? fs.readdirSync(TMP) : []) if (!tmpBefore.has(d)) fs.rmSync(path.join(TMP, d), { recursive: true, force: true });
    },
  };
}
