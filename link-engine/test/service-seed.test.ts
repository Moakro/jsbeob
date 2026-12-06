// 엔진 D1 시드(service/migrations/0002_seed.sql)가 core SEED 에서 만든 것과 같은지 — 서버 없이 돈다.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { entityOverrideSql, entityRows, entitySeedSql, seedRows, seedSql } from "../service/src/seed.ts";

test("0002_seed.sql = seedSql(SEED) (손으로 고치지 않음 — 다시 만들기: service/scripts/seed-sql.ts)", () => {
  const file = fs.readFileSync(new URL("../service/migrations/0002_seed.sql", import.meta.url), "utf8");
  assert.equal(file, seedSql());
});

test("0005_entities.sql = entitySeedSql(SHARED_ENTITIES) — 공용 장소·인물·용어 사전(P6)", () => {
  const file = fs.readFileSync(new URL("../service/migrations/0005_entities.sql", import.meta.url), "utf8");
  assert.equal(file, entitySeedSql());
  const r = entityRows();
  assert.equal(r.entities.length, 133);
  assert.ok(r.aliases.every((a) => a.tenant === "shared" && a.target.startsWith(`shared:${a.kind}/`)));
  assert.ok(r.aliases.some((a) => a.alias === "상제" && a.meta === '{"mode":"editor"}'), "일반 칭호는 위키 표시에서만");
  assert.match(file, /first_mention_only/);
});

test("0006_entity_overrides.sql = entityOverrideSql() — 공용 '상제님'·'대선생' editor, jsbeob 덮어쓰기 auto(리뷰 #117-2)", () => {
  const file = fs.readFileSync(new URL("../service/migrations/0006_entity_overrides.sql", import.meta.url), "utf8");
  assert.equal(file, entityOverrideSql());
  assert.match(file, /alias = '상제님' AND target = 'shared:person\/강증산'/);
  assert.match(file, /VALUES \('jsbeob', '상제님', 'person', 'shared:person\/강증산', 1, NULL/);
  const r = entityRows();
  assert.ok(r.aliases.some((a) => a.alias === "상제님" && a.meta === '{"mode":"editor"}'), "공용은 위키 표시에서만");
});

test("공용 작품은 shared, 60년사(scope=tenant)와 그 별칭은 jsbeob 전용", () => {
  const r = seedRows();
  assert.equal(r.works.find((w) => w.work === "bjg60")?.tenant, "jsbeob");
  assert.equal(r.works.find((w) => w.work === "daesoon")?.tenant, "shared");
  assert.deepEqual(new Set(r.aliases.filter((a) => a.target === "bjg60").map((a) => a.tenant)), new Set(["jsbeob"]));
  assert.ok(r.aliases.some((a) => a.alias === "전경" && a.target === "" && a.weight < 0 && a.tenant === "shared"), "금지 별칭은 공용");
  assert.ok(r.aliases.some((a) => a.qualifier === "정영규" && a.alias === "cheonji"), "가르는 말");
});

test("마이그레이션에 운영 비밀값이 없다(D1 id 는 운영 link-engine-db, 2026-12-04)", () => {
  const toml = fs.readFileSync(new URL("../service/wrangler.toml", import.meta.url), "utf8");
  assert.match(toml, /database_id = "d9b50390-b231-4a10-a92a-9b75920e3366"/);
  for (const f of fs.readdirSync(new URL("../service/migrations/", import.meta.url)))
    assert.doesNotMatch(fs.readFileSync(new URL(`../service/migrations/${f}`, import.meta.url), "utf8"), /link_api_keys\s*\(key_hash[^)]*\)\s*VALUES/i, `${f} 에 키를 넣지 않는다`);
});
