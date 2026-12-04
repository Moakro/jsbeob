// 1단계 사람 대조분 SQL(service/sql/stage1-human.sql, 8장 P3)이 지금 엔진 결과와 같은지 — core 를 바꾸면 스크립트로 다시 만든다:
//   node --experimental-strip-types link-engine/scripts/stage1-human.ts > link-engine/service/sql/stage1-human.sql
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { stage1HumanLinks, toSql } from "../scripts/stage1-human.ts";

test("1단계 사람 대조 50건 → human/approved 39행(본문 20곳 · 출처 목록 17 · 주석 2), 저장된 SQL 과 같음", async () => {
  const { drafts, cands } = await stage1HumanLinks();
  assert.equal(cands, 50);
  const by = (f: string) => drafts.filter((d) => d.srcField === f).length;
  assert.equal(by("text"), 20);
  assert.equal(by("list"), 17);
  assert.equal(by("note"), 2);
  assert.ok(drafts.every((d) => d.tgtChapter && d.tgtAnchor), "모두 장 글·문장 위치가 있음");
  const range = drafts.find((d) => d.surface === "7장 22~26절");
  assert.ok(range && range.tgtAnchorEnd && range.tgtAnchorEnd !== range.tgtAnchor, "범위 표기는 끝 문장까지");
  const saved = fs.readFileSync(new URL("../service/sql/stage1-human.sql", import.meta.url), "utf8");
  assert.equal(saved, toSql(drafts, cands), "service/sql/stage1-human.sql 을 다시 만들어야 함");
});
