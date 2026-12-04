// 떼어 내기 쉬운 경계(설계 2.9-1): link-engine/ 은 jsbeob-api/·src/ 를 import 하지 않는다.
// 덧붙여 core 는 Workers 에서도 돌아야 하므로 node: 모듈을 쓰지 않고, 개인 경로에 기대지 않는다.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CODE = /\.(ts|mts|cts|js|mjs|cjs)$/;

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" || e.name === "fixtures" ? [] : walk(p);
    return CODE.test(e.name) ? [p] : [];
  });
}

function specifiers(src: string): string[] {
  const out: string[] = [];
  const res = [
    /\bfrom\s*["']([^"']+)["']/g,
    /\bimport\s*["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const re of res) for (const m of src.matchAll(re)) out.push(m[1]);
  return out;
}

const files = walk(ROOT);

test("link-engine/ 은 jsbeob-api/·src/ 를 import 하지 않는다(밖으로 나가는 상대 경로 없음)", () => {
  assert.ok(files.length > 10);
  const bad: string[] = [];
  for (const f of files) {
    for (const s of specifiers(fs.readFileSync(f, "utf8"))) {
      if (s.startsWith(".")) {
        const target = path.resolve(path.dirname(f), s);
        if (!target.startsWith(ROOT + path.sep)) bad.push(`${path.relative(ROOT, f)} → ${s}`);
      } else if (/^(\/|jsbeob-api|src\/|~)/.test(s)) bad.push(`${path.relative(ROOT, f)} → ${s}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("core 는 node: 모듈을 쓰지 않는다(Workers·Node 둘 다)", () => {
  const core = files.filter((f) => f.startsWith(path.join(ROOT, "core") + path.sep));
  const bad = core.filter((f) => specifiers(fs.readFileSync(f, "utf8")).some((s) => s.startsWith("node:") || ["fs", "path", "url"].includes(s)));
  assert.deepEqual(bad.map((f) => path.relative(ROOT, f)), []);
});

test("개인 경로에 기대지 않는다(시험 자료는 저장소 안 fixtures)", () => {
  const self = fileURLToPath(import.meta.url);
  const bad = files.filter((f) => f !== self && /\/home\/|~\/\.orca|\.orca\/bots|~\/\.cache/.test(fs.readFileSync(f, "utf8")));
  assert.deepEqual(bad.map((f) => path.relative(ROOT, f)), []);
});
