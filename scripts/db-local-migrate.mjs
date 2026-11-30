#!/usr/bin/env node
// 로컬 D1(jsbeob-api/.wrangler/state)을 jsbeob-api/migrations/*.sql 최신까지 맞춘다 — 로컬 전용, 여러 번 돌려도 안전.
//
//   pnpm db:local:migrate          적용
//   pnpm db:local:migrate --dry    무엇을 할지 보여 주기만
//
// 운영 D1 은 건드리지 않는다: 로컬 sqlite 파일을 직접 열고, wrangler 는 빈 DB 파일을 만들 때만 --local 로 부른다.
// 운영 반영(--remote)은 지금처럼 오너 승인 뒤 파일마다 손으로 한다(CLAUDE.md "운영 반영").
//
// 적용 기록: 로컬 DB 안의 표 _local_migrations(name, applied_at, how). 운영 DB 에는 만들지 않는다.
//   how = applied(이 스크립트가 실행) / present(이미 반영돼 있어 기록만) / fresh(빈 DB: schema.sql + 데이터 문장)
// 기록이 없는 파일(손으로 적용했거나 기록 전 DB 사본)은 스키마를 보고 판단한다:
//   - 파일의 CREATE TABLE/INDEX·ALTER TABLE … ADD COLUMN 대상이 모두 있으면 → 이미 적용됨(기록만)
//   - 하나도 없으면 → 파일 전체 실행 / 일부만 있으면 → 있는 것만 건너뛰고 나머지 실행
//   - 스키마 문장이 없는 데이터 전용 파일 → 뒤 파일 중 '이미 적용됨'이 있으면 그 전에 적용된 것으로 보고 기록만,
//     없으면 실행(데이터 파일은 다시 돌려도 같은 결과가 되게 쓴다)
// 빈 DB(표 없음)는 schema.sql(최신 구조)을 먼저 넣고, 마이그레이션은 스키마 문장을 건너뛴 채 데이터 문장(기본 게시판 등)만 실행.
// 파일마다 한 트랜잭션 — 실패하면 그 파일은 통째로 되돌리고 멈춘다.
// 순서: 확장자를 뗀 이름순(…-library-bjg 다음 …-library-bjg-data). *.rollback.sql 은 제외.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { loadDevPorts, repoRoot } from "./dev-ports.mjs";

const argv = process.argv.slice(2);
if (argv.some((a) => /remote/i.test(a))) {
  console.error("db:local:migrate 는 로컬 전용입니다. 운영(--remote) 반영은 오너 승인 뒤 손으로 하세요.");
  process.exit(2);
}
const DRY = argv.includes("--dry");

const apiDir = path.join(repoRoot, "jsbeob-api");
const migDir = path.join(apiDir, "migrations");
const d1Dir = path.join(apiDir, ".wrangler", "state", "v3", "d1", "miniflare-D1DatabaseObject");
const RECORD = "_local_migrations";

// ── 이 worktree 의 API dev 서버가 떠 있으면 멈춤(같은 파일을 workerd 가 쥐고 있음) ──
async function portOpen(port) {
  const net = await import("node:net");
  return new Promise((resolve) => {
    const s = net.connect({ host: "127.0.0.1", port }, () => (s.destroy(), resolve(true)));
    s.on("error", () => resolve(false));
    s.setTimeout(500, () => (s.destroy(), resolve(false)));
  });
}

function findDbFile() {
  if (!fs.existsSync(d1Dir)) return null;
  const files = fs.readdirSync(d1Dir).filter((f) => f.endsWith(".sqlite") && f !== "metadata.sqlite");
  if (files.length > 1) throw new Error(`로컬 D1 파일이 여러 개입니다: ${files.join(", ")} (${d1Dir})`);
  return files[0] ? path.join(d1Dir, files[0]) : null;
}

// 빈 worktree: wrangler 가 로컬 DB 파일을 만들게 한다(파일 이름은 miniflare 가 정함). 반드시 --local.
function createLocalDb() {
  const args = ["d1", "execute", "jsbeob-db", "--local", "-c", "wrangler.toml", "--command", "SELECT 1"];
  if (!args.includes("--local") || args.some((a) => a.includes("remote"))) throw new Error("로컬 전용 인자 아님");
  execFileSync(path.join(repoRoot, "node_modules", ".bin", "wrangler"), args, { cwd: apiDir, stdio: ["ignore", "ignore", "inherit"] });
}

// ── SQL 문장 나누기: 문자열·식별자 따옴표, -- /* */ 주석, CREATE TRIGGER … BEGIN … END 를 고려 ──
function splitSql(sql) {
  const out = [];
  let cur = "";
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    const n = sql[i + 1];
    if (c === "-" && n === "-") {
      const e = sql.indexOf("\n", i);
      i = e < 0 ? sql.length : e + 1;
      cur += "\n";
      continue;
    }
    if (c === "/" && n === "*") {
      const e = sql.indexOf("*/", i + 2);
      i = e < 0 ? sql.length : e + 2;
      cur += " ";
      continue;
    }
    if (c === "'" || c === '"' || c === "`" || c === "[") {
      const close = c === "[" ? "]" : c;
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === close) {
          if (close !== "]" && sql[j + 1] === close) { j += 2; continue; }
          break;
        }
        j++;
      }
      cur += sql.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === ";") {
      // 트리거 본문 안의 ; 는 END 전까지 잇는다
      if (/^\s*CREATE\s+(TEMP\w*\s+)?TRIGGER\b/i.test(cur) && !/\bEND\s*$/i.test(cur)) { cur += c; i++; continue; }
      if (cur.trim()) out.push(cur.trim());
      cur = "";
      i++;
      continue;
    }
    cur += c;
    i++;
  }
  if (cur.trim()) out.push(cur.trim());
  // 파일 안의 BEGIN/COMMIT 은 빼고 파일마다 우리 트랜잭션으로 감싼다
  return out.filter((s) => !/^(BEGIN(\s+(DEFERRED|IMMEDIATE|EXCLUSIVE))?(\s+TRANSACTION)?|COMMIT(\s+TRANSACTION)?|END(\s+TRANSACTION)?)$/i.test(s));
}

const ident = String.raw`(?:"([^"]+)"|\x60([^\x60]+)\x60|\[([^\]]+)\]|([\w$]+))`;
const pick = (m, k) => m[k] ?? m[k + 1] ?? m[k + 2] ?? m[k + 3];

/** 스키마를 '추가'하는 문장이면 {kind, name, table?, column?}, 아니면 null(데이터·기타). */
function schemaTarget(stmt) {
  let m = new RegExp(String.raw`^CREATE\s+(?:TEMP\w*\s+)?(?:UNIQUE\s+)?(TABLE|INDEX|VIEW|TRIGGER)\s+(?:IF\s+NOT\s+EXISTS\s+)?` + ident, "i").exec(stmt);
  if (m) return { kind: m[1].toLowerCase(), name: pick(m, 2) };
  m = new RegExp(String.raw`^ALTER\s+TABLE\s+` + ident + String.raw`\s+ADD\s+(?:COLUMN\s+)?` + ident, "i").exec(stmt);
  if (m) return { kind: "column", table: pick(m, 1), column: pick(m, 5) };
  return null;
}

function present(db, t) {
  if (t.kind === "column") {
    const ok = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t.table);
    if (!ok) return false;
    return db.prepare(`SELECT name FROM pragma_table_info(?)`).all(t.table).some((r) => r.name.toLowerCase() === t.column.toLowerCase());
  }
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type=? AND name=? COLLATE NOCASE").get(t.kind, t.name);
}

function userTables(db) {
  return db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name NOT IN (?, 'd1_migrations')")
    .all(RECORD)
    .map((r) => r.name);
}

function listMigrations() {
  const list = fs
    .readdirSync(migDir)
    .filter((f) => f.endsWith(".sql") && !f.endsWith(".rollback.sql"))
    .sort((a, b) => {
      const x = a.slice(0, -4), y = b.slice(0, -4);
      return x < y ? -1 : x > y ? 1 : 0;
    });
  // 머리 주석에 "<다른 파일>.sql 다음에 적용" 이 있고 그 파일이 뒤에 오면 바로 뒤로 옮긴다
  for (const f of [...list]) {
    const head = fs.readFileSync(path.join(migDir, f), "utf8").split("\n").filter((l) => l.startsWith("--")).join("\n");
    const dep = /([\w.-]+\.sql)\s*다음에\s*적용/.exec(head)?.[1];
    if (!dep || dep === f || !list.includes(dep) || list.indexOf(dep) < list.indexOf(f)) continue;
    list.splice(list.indexOf(f), 1);
    list.splice(list.indexOf(dep) + 1, 0, f);
  }
  return list;
}

function inTx(db, fn) {
  db.exec("BEGIN");
  try {
    fn();
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

async function main() {
  const { api } = loadDevPorts();
  if (!DRY && (await portOpen(api))) {
    console.error(`  ! :${api} 에 이 worktree 의 API dev 서버가 떠 있습니다 — 멈춘 뒤 다시 실행하세요(로컬 D1 을 같이 씀).`);
    process.exit(1);
  }

  let file = findDbFile();
  if (!file) {
    if (DRY) {
      console.log("로컬 D1 파일 없음 — 실행하면 새로 만들고 schema.sql + 마이그레이션 데이터를 넣습니다.");
      return;
    }
    console.log("로컬 D1 파일 없음 — wrangler --local 로 새로 만듭니다.");
    createLocalDb();
    file = findDbFile();
    if (!file) throw new Error("로컬 D1 파일을 만들지 못했습니다");
  }

  const db = new DatabaseSync(file);
  db.exec("PRAGMA busy_timeout = 5000");
  const fresh = userTables(db).length === 0;
  const files = listMigrations();

  if (!DRY) db.exec(`CREATE TABLE IF NOT EXISTS ${RECORD} (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')), how TEXT NOT NULL)`);
  const hasRecord = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(RECORD);
  const done = new Set(hasRecord ? db.prepare(`SELECT name FROM ${RECORD}`).all().map((r) => r.name) : []);
  const record = (name, how) => db.prepare(`INSERT OR REPLACE INTO ${RECORD} (name, how) VALUES (?, ?)`).run(name, how);

  console.log(`로컬 D1: ${path.relative(repoRoot, file)}${fresh ? " (빈 DB)" : ""}`);

  if (fresh) {
    console.log("  + schema.sql (최신 구조)");
    if (!DRY) inTx(db, () => db.exec(fs.readFileSync(path.join(apiDir, "schema.sql"), "utf8")));
  }

  const todo = files.filter((f) => !done.has(f));
  if (todo.length === 0) {
    console.log(`  = 마이그레이션 ${files.length}개 모두 적용돼 있음`);
    db.close();
    return;
  }

  // 기록 없는 파일마다 스키마 증거로 상태 판정
  const plan = todo.map((name) => {
    const stmts = splitSql(fs.readFileSync(path.join(migDir, name), "utf8"));
    const targets = stmts.map(schemaTarget);
    const schemaIdx = targets.map((t, i) => (t ? i : -1)).filter((i) => i >= 0);
    const have = schemaIdx.filter((i) => present(db, targets[i]));
    let state;
    if (fresh) state = "fresh";
    else if (schemaIdx.length === 0) state = "data";
    else if (have.length === schemaIdx.length) state = "present";
    else if (have.length === 0) state = "new";
    else state = "partial";
    return { name, stmts, targets, state };
  });
  // 데이터 전용 파일: 뒤에 '이미 적용됨' 파일이 있으면 그 전에 손으로 적용된 것으로 본다
  for (let i = 0; i < plan.length; i++) {
    if (plan[i].state !== "data") continue;
    plan[i].state = plan.slice(i + 1).some((p) => p.state === "present" || p.state === "partial") ? "present" : "new";
  }

  let applied = 0, marked = 0;
  for (const p of plan) {
    if (p.state === "present") {
      console.log(`  = ${p.name}: 이미 반영돼 있음 → 기록만`);
      if (!DRY) record(p.name, "present");
      marked++;
      continue;
    }
    // fresh·partial: 이미 있는 스키마 문장만 건너뛰고 나머지 실행 / new: 전부 실행
    const label = { fresh: "데이터 문장 실행(구조는 schema.sql)", partial: "일부만 반영돼 있음 → 빠진 것만 실행", new: "적용" }[p.state];
    console.log(`  + ${p.name}: ${label}`);
    if (DRY) continue;
    try {
      inTx(db, () => {
        for (let i = 0; i < p.stmts.length; i++) {
          const t = p.targets[i];
          if (p.state !== "new" && t && present(db, t)) continue;
          db.exec(p.stmts[i]);
        }
        record(p.name, p.state === "fresh" ? "fresh" : "applied");
      });
      applied++;
    } catch (e) {
      console.error(`  ✗ ${p.name}: ${e.message} — 이 파일은 되돌렸고 여기서 멈춥니다.`);
      db.close();
      process.exit(1);
    }
  }
  db.close();
  console.log(`${DRY ? "(미리보기) " : ""}완료: 실행 ${applied}개, 기록만 ${marked}개, 전부 ${files.length}개`);
}

main().catch((e) => {
  console.error(`db:local:migrate 실패: ${e.message}`);
  process.exit(1);
});
