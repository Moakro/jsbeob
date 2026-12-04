// 1단계 인용 조사 89건 회귀(설계 8장 P1): 정확 55 → 기대 위치, 못 찾음 1 → unresolved, 이미 연결 33 → 검증 통과.
// 자료: core/fixtures/stage1/ (2026-12-04 공개 API 사본 — scripts/build-stage1-fixtures.mjs)

import assert from "node:assert/strict";
import { test } from "node:test";
import type { MentionResult } from "../core/index.ts";
import { stage1, stage1Results, type Stage1Candidate } from "./helpers.ts";

/** 후보 한 줄에 해당하는 엔진 언급: 같은 블록(·문단)에서 그 장·절을 덮는 것 */
function findMention(ms: MentionResult[], c: Stage1Candidate): MentionResult | undefined {
  return ms.find((x) => {
    const m = x.mention;
    if (m.block !== c.block) return false;
    if (c.para != null && m.field !== "source" && m.para !== c.para) return false;
    if (c.jang === "서문") return m.ref.special === "pre";
    if (m.ref.jang !== c.jang || (c.pyeon ?? null) !== (m.ref.pyeon ?? null)) return false;
    if (c.jeol == null) return m.ref.jeol == null;
    return m.ref.jeol != null && m.ref.jeol <= c.jeol && (m.ref.jeolEnd ?? m.ref.jeol) >= c.jeol;
  });
}

test("1단계 자료: 89건(정확 55 · 못 찾음 1 · 이미 연결 33)", () => {
  const cs = stage1().candidates;
  assert.equal(cs.length, 89);
  const count = (f: (c: Stage1Candidate) => boolean) => cs.filter(f).length;
  assert.equal(count((c) => c.class === "정확히 맞음"), 55);
  assert.equal(count((c) => c.class === "못 찾음"), 1);
  assert.equal(count((c) => c.class.startsWith("이미 연결")), 33);
});

test("정확히 맞음 55건 → 기대 위치(장 글·문장 위치)로 맞춘다", async (t) => {
  const res = await stage1Results();
  const exact = stage1().candidates.filter((c) => c.class === "정확히 맞음");
  const tally: Record<string, number> = {};
  for (const c of exact) {
    const label = `${c.doc_title} ${c.block} ${c.label} (${c.jang}장 ${c.jeol ?? ""}절)`;
    const r = res.get(c.doc);
    assert.ok(r, `출처 결과 없음: ${label}`);
    const hit = findMention(r.mentions, c);
    assert.ok(hit, `언급을 못 찾음: ${label}`);
    const v = hit.verdict;
    assert.notEqual(v.status, "unresolved", `못 찾음으로 판정: ${label}`);
    const top = v.candidates[0];
    assert.equal(top.tgtChapter, c.target!.ch_id, `장 글이 다름: ${label}`);
    if (c.target!.chapter_level) {
      assert.equal(top.tgtType, "chapter", label);
    } else {
      assert.ok(top.span.includes(c.target!.anchor!), `기대 문장 ${c.target!.anchor} 가 후보 절 밖: ${label}`);
      // 범위 표기는 첫 절로 이동(오너 결정 3), 그 밖은 기대 문장이 곧 시작 문장
      if (hit.mention.ref.jeol === c.jeol) assert.equal(top.tgtAnchor, c.target!.anchor, `시작 문장이 다름: ${label}`);
    }
    // 인용 상자 정확 5건은 모두 자동(4.4)
    if (c.kind === "quote") assert.equal(v.status, "auto", `인용 상자는 자동이어야: ${label}`);
    const k = `${c.kind}/${hit.mention.field}/${v.status}${v.ambiguity ? ":" + v.ambiguity : ""}`;
    tally[k] = (tally[k] ?? 0) + 1;
  }
  t.diagnostic(`판정 분포(55건, 범위는 절마다 셈): ${JSON.stringify(tally)}`);
});

test("못 찾음 1건(정영규 『천지개벽경』) → unresolved, 연결 대기에 안 오름", async () => {
  const res = await stage1Results();
  const c = stage1().candidates.find((x) => x.class === "못 찾음")!;
  const r = res.get(c.doc)!;
  const ms = r.mentions.filter((x) => x.mention.block === c.block);
  assert.equal(ms.length, 1);
  assert.equal(ms[0].verdict.status, "unresolved");
  assert.equal(ms[0].mention.book.qualifier, "정영규");
  assert.deepEqual(
    ms[0].links.map((l) => l.status),
    ["unresolved"],
  );
});

test("이미 연결 33건 → 편집 연결 검증 통과(도서 13 일치, 주문 20 인용 표기 없음), 엔진이 새 연결을 만들지 않음", async () => {
  const res = await stage1Results();
  const already = stage1().candidates.filter((c) => c.class.startsWith("이미 연결"));
  let agree = 0;
  let noCitation = 0;
  for (const c of already) {
    const r = res.get(c.doc)!;
    const checks = r.editorChecks.filter((e) => e.block === c.block);
    assert.equal(checks.length, 1, `${c.doc_title} ${c.block}`);
    const ck = checks[0];
    assert.equal(ck.editor.id, c.existing![1]);
    assert.notEqual(ck.result, "conflict", `편집 연결과 다름: ${c.doc_title} ${c.label} → ${ck.verdict?.candidates[0]?.tgtAnchor}`);
    if (c.class === "이미 연결") {
      assert.equal(ck.result, "agree", `${c.doc_title} ${c.label}`);
      agree++;
    } else {
      assert.equal(ck.result, "no-citation");
      noCitation++;
    }
    assert.equal(r.links.filter((l) => l.srcBlock === c.block).length, 0, `편집 연결이 있는 블록에 엔진 연결: ${c.block}`);
  }
  assert.equal(agree, 13);
  assert.equal(noCitation, 20);
});

test("본문 표기 자동/대기 갈림(오너 결정 1: 핵심어 맞음 + 같은 문단에서 책이 이어진 것만 자동)", async () => {
  const res = await stage1Results();
  const text = [...res.values()].flatMap((r) => r.mentions).filter((x) => x.mention.field === "text" || x.mention.field === "note");
  for (const x of text) {
    if (x.verdict.status === "auto") {
      assert.ok(["none", "same-para"].includes(x.mention.book.carried), `다른 문단에서 이은 책이 자동: ${x.mention.surface}`);
    }
    if (x.mention.book.carried === "same-block" || x.mention.book.carried === "prev-block") {
      assert.equal(x.verdict.ambiguity, "A5", `${x.mention.block} ${x.mention.surface}`);
    }
  }
  // 지금 기준값(4.4 사용처 설정 기본값)으로의 갈림 — 기준값을 바꾸면 이 표를 함께 고친다
  const got = Object.fromEntries(
    text
      .filter((x) => ["v2y004", "v2y006", "v2y008", "v2g017", "v2n039"].includes(x.mention.block))
      .map((x) => [`${x.mention.block}/${x.mention.para}/${x.mention.surface}`, x.verdict.status + (x.verdict.ambiguity ? ":" + x.verdict.ambiguity : "")]),
  );
  assert.deepEqual(got, {
    "v2y004/0/화은당실기 6장 5~6절": "auto",
    "v2y004/0/화은당실기 7장 2절": "auto",
    "v2y004/0/7장 6절": "auto",
    "v2y004/0/7장 8절": "auto",
    "v2y004/0/7장 10절": "auto",
    "v2y004/0/7장 18절": "auto",
    "v2y004/0/7장 22~26절": "auto",
    "v2y004/0/7장 21절": "auto",
    "v2y006/0/화은당실기 7장 22절": "pending:A8",
    "v2y008/0/화은당실기 7장 5절": "auto",
    "v2y008/1/7장 18절": "pending:A5",
    "v2y008/2/7장 19절": "auto",
    "v2n039/0/화은당실기(7장 18절)": "auto",
    "v2g017/1/천지개벽경 7편 3장 10절": "auto",
    "v2g017/2/4편 5장 20절": "pending:A5",
    "v2g017/2/4편 5장 21절": "pending:A5",
    "v2g017/3/5편 5장 42절": "pending:A5",
    "v2g017/3/8편 3장 29절": "pending:A5",
    "v2g017/3/9편 9장 14절": "pending:A5",
    "v2g017/4/화은당실기 4장 14절": "auto",
    "v2g017/4/7장 10절": "auto",
    "v2n039/1/천지개벽경 7편 3장 10절": "auto",
  });
});

test("범위 표기는 범위 전체(첫 절 첫 문장 ~ 끝 절 끝 문장, 오너 결정 3)", async () => {
  const res = await stage1Results();
  const bonbu = [...res.values()].find((r) => r.mentions.some((x) => x.mention.block === "v2y004"))!;
  const range = bonbu.mentions.find((x) => x.mention.block === "v2y004" && x.mention.surface === "7장 22~26절")!;
  const c = range.verdict.candidates[0];
  assert.equal(c.tgtId, "hwaeundang@-:7.22-26");
  assert.equal(c.loci.length, 5);
  assert.equal(c.tgtAnchor, "1-7-165");
  assert.equal(c.tgtAnchorEnd, c.span[c.span.length - 1]);
  for (const a of ["1-7-169", "1-7-174", "1-7-183", "1-7-187"]) assert.ok(c.span.includes(a));
});

test("출처 목록·주석 문단도 읽는다(오너 결정 2): 목록 23건은 대기 A8, 위치는 맞음", async () => {
  const res = await stage1Results();
  const list = [...res.values()].flatMap((r) => r.mentions).filter((x) => x.mention.field === "list");
  const covered = list.flatMap((x) => {
    const r = x.mention.ref;
    const out: string[] = [];
    for (let v = r.jeol!; v <= (r.jeolEnd ?? r.jeol!); v++) out.push(`${x.mention.block}:${r.pyeon ?? ""}.${r.jang}.${v}`);
    return out;
  });
  const expected = stage1().candidates.filter((c) => c.is_list).map((c) => `${c.block}:${c.pyeon ?? ""}.${c.jang}.${c.jeol}`);
  assert.equal(expected.length, 23);
  for (const e of expected) assert.ok(covered.includes(e), `목록 언급 없음: ${e}`);
  for (const x of list) assert.equal(x.verdict.ambiguity, "A8");
  const notes = [...res.values()].flatMap((r) => r.mentions).filter((x) => x.mention.field === "note");
  assert.equal(notes.length, 2);
});

test("같은 입력 두 번 = 같은 결과(결정적, AI 호출 없음)", async () => {
  const { analyzeSource, MemoryLociStore, SEED } = await import("../core/index.ts");
  const s = stage1().sources.find((x) => x.title === "금산사")!;
  const a = await analyzeSource(s, { loci: new MemoryLociStore(SEED, stage1().library) });
  const b = await analyzeSource(s, { loci: new MemoryLociStore(SEED, stage1().library) });
  assert.deepEqual(a.links, b.links);
});
