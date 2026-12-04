#!/usr/bin/env node
// 엔진 API 키 만들기(설계 2.5). 키 원문은 이 출력에서 한 번만 보이고, 엔진 D1 에는 SHA-256 해시만 들어간다.
//   node link-engine/service/scripts/key.mjs --tenant jsbeob --scopes ingest,read --label "jsbeob api" [--out 파일.sql]
// 출력: 키 원문(stderr) + 넣을 SQL(stdout 또는 --out). SQL 은 오너가 확인한 뒤
//   npx wrangler d1 execute link-engine-db -c link-engine/service/wrangler.toml --local|--remote --file <파일.sql>
// 로 넣는다(--remote 는 오너 승인 뒤). 키 원문은 저장소·PR·채팅에 쓰지 말고 사용처 비밀값(wrangler secret)으로만 옮긴다.
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";

const SCOPES = ["ingest", "read", "review", "export", "admin", "shared"];
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const tenant = opt("tenant");
const scopes = (opt("scopes") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const label = opt("label") ?? "";
if (!tenant || !/^[a-z0-9-]+$/.test(tenant) || tenant === "shared") {
  console.error("--tenant <사용처>(영문 소문자·숫자·-, shared 불가)가 필요합니다");
  process.exit(2);
}
const bad = scopes.filter((s) => !SCOPES.includes(s));
if (!scopes.length || bad.length) {
  console.error(`--scopes 는 ${SCOPES.join(",")} 중 쉼표로(틀림: ${bad.join(",") || "없음"})`);
  process.exit(2);
}
const key = "le_" + randomBytes(24).toString("base64url");
const hash = createHash("sha256").update(key).digest("hex");
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const sql =
  `-- 엔진 API 키(${tenant}: ${scopes.join(",")}) — 해시만. 원문은 만든 사람에게만 보였다.\n` +
  `INSERT INTO link_api_keys (key_hash, tenant, scopes, label) VALUES (${q(hash)}, ${q(tenant)}, ${q(scopes.join(","))}, ${q(label)});\n`;
const out = opt("out");
if (out) fs.writeFileSync(out, sql, { mode: 0o600 });
else process.stdout.write(sql);
console.error(`\n키 원문(지금 한 번만 보임 — 사용처 비밀값으로 옮기세요):\n${key}\n`);
