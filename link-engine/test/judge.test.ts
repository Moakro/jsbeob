// 판정(4.4·4.5): 서재 사본(stage1 library)에 일부러 만든 인용을 넣어 본다
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { analyzeSource, planWrites, type ExistingLink, type Fragment } from "../core/index.ts";
import { stage1Store } from "./helpers.ts";

/** 대순전경 1장 7절 원문 일부 */
const Q_1_7 = "하늘천자에 하늘 이치를 알았고 따지자에 땅 이치를 알았사오니 더 배울 것이 어디 있사오리까";

async function quote(source: string, text: string, editor?: Fragment["editor"]) {
  const r = await analyzeSource(
    { key: "article:t", fragments: [{ block: "q", field: "quote", text }, { block: "q", field: "source", text: source, editor }] },
    { loci: stage1Store() },
  );
  return r;
}
async function para(text: string) {
  return analyzeSource({ key: "article:t", fragments: [{ block: "p", field: "text", text }] }, { loci: stage1Store() });
}

describe("인용 상자", () => {
  test("번호·글자 맞음 → 자동(덮음 1.0, 최근접 = 번호 위치)", async () => {
    const r = await quote("『대순전경』 제1장 7절", Q_1_7);
    const v = r.mentions[0].verdict;
    assert.equal(v.status, "auto");
    assert.equal(v.candidates[0].tgtId, "daesoon@6:1.7");
    assert.equal(v.evidence.numbered, 1);
    assert.equal(r.links.length, 1);
    assert.equal(r.links[0].status, "auto");
  });

  test("A2 번호 오기: 1장 8절이라 적었지만 글자는 1장 7절 → 후보 둘(번호 위치·글자 위치)", async () => {
    const v = (await quote("『대순전경』 제1장 8절", Q_1_7)).mentions[0].verdict;
    assert.equal(v.status, "pending");
    assert.equal(v.ambiguity, "A2");
    assert.deepEqual(
      v.candidates.map((c) => c.tgtId),
      ["daesoon@6:1.8", "daesoon@6:1.7"],
    );
  });

  test("번호 위치가 책에 없고 글자는 다른 절 → A2(글자 위치 후보)", async () => {
    const v = (await quote("『대순전경』 제1장 99절", Q_1_7)).mentions[0].verdict;
    assert.equal(v.ambiguity, "A2");
    assert.equal(v.candidates[0].tgtId, "daesoon@6:1.7");
  });

  test("A1 번호 맞음·글자 약함", async () => {
    const half = Q_1_7.slice(0, 22) + " 그러나 이 글은 원문과 다르게 길게 풀어 쓴 문장이다";
    const v = (await quote("『대순전경』 제1장 7절", half)).mentions[0].verdict;
    assert.equal(v.status, "pending");
    assert.equal(v.ambiguity, "A1");
  });

  test("번호도 없고 글자도 없음 → 못 찾음(대기에 안 오름)", async () => {
    const v = (await quote("『대순전경』 제1장 99절", "서재 어디에도 없는 전혀 다른 내용의 인용문입니다")).mentions[0].verdict;
    assert.equal(v.status, "unresolved");
    assert.equal(v.candidates.length, 0);
  });

  test("A4 가르는 말이 서재 판본과 다름(모르는 저자)", async () => {
    const v = (await quote("홍길동, 『대순전경』 제1장 7절", Q_1_7)).mentions[0].verdict;
    assert.equal(v.ambiguity, "A4");
  });

  test("가르는 말로 서재 밖 다른 책(정영규) → 못 찾음", async () => {
    const v = (await quote("정영규, 『천지개벽경』 1장 10절", Q_1_7)).mentions[0].verdict;
    assert.equal(v.status, "unresolved");
    assert.match(v.evidence.reason ?? "", /서재 밖/);
  });

  test("금지 별칭 『전경』 → 못 찾음(대순전경으로 잇지 않음)", async () => {
    const v = (await quote("『전경』 제1장 7절", Q_1_7)).mentions[0].verdict;
    assert.equal(v.status, "unresolved");
    assert.match(v.evidence.reason ?? "", /금지 별칭/);
  });

  test("서재 색인 없는 작품(동곡비서, 사본에 없음) → 못 찾음", async () => {
    const v = (await quote("『동곡비서』 제1장 3절", Q_1_7)).mentions[0].verdict;
    assert.equal(v.status, "unresolved");
  });

  test("A7 편집 연결과 다름: source_ref 가 다른 장을 가리킴", async () => {
    const r = await quote("『대순전경』 제1장 7절", Q_1_7, { kind: "article", id: "other-chapter", anchor: "1-1" });
    assert.equal(r.editorChecks[0].result, "conflict");
    assert.equal(r.mentions[0].verdict.ambiguity, "A7");
    assert.equal(r.links[0].status, "pending");
  });

  test("편집 연결과 같으면 검증만(엔진 연결 없음)", async () => {
    const auto = (await quote("『대순전경』 제1장 7절", Q_1_7)).links[0];
    const r = await quote("『대순전경』 제1장 7절", Q_1_7, { kind: "article", id: auto.tgtChapter!, anchor: "1-7" });
    assert.equal(r.editorChecks[0].result, "agree");
    assert.equal(r.links.length, 0);
  });
});

describe("본문 표기", () => {
  test("A6 편 없음(편이 있는 책): 천지개벽경 3장 10절 → 편마다 후보", async () => {
    const v = (await para("말씀하셨다(천지개벽경 3장 10절).")).mentions[0].verdict;
    assert.equal(v.ambiguity, "A6");
    assert.ok(v.candidates.length > 1);
  });

  test("A6 범위가 책 밖", async () => {
    const v = (await para("오리알터 이야기(화은당실기 7장 1~400절).")).mentions[0].verdict;
    assert.equal(v.ambiguity, "A6");
  });

  test("책·번호만 있고 대조할 문장이 없으면 A8(대기)", async () => {
    const v = (await para("(화은당실기 7장 2절)")).mentions[0].verdict;
    assert.equal(v.status, "pending");
    assert.equal(v.ambiguity, "A8");
  });

  test("핵심어가 다른 절에 더 맞으면 A2(후보 둘)", async () => {
    // 7장 6절(장사식·상여) 내용에 7장 2절 번호
    const v = (await para("1949년 3월 15일 — 성부·성모 양위분의 장사식을 치렀다. 상여 두 채가 구릿골에서 오리알터까지 운구했다(화은당실기 7장 2절).")).mentions[0].verdict;
    assert.equal(v.ambiguity, "A2");
    assert.deepEqual(
      v.candidates.map((c) => c.tgtId),
      ["hwaeundang@-:7.2", "hwaeundang@-:7.6"],
    );
  });

  test("번호 위치가 책에 없음 → 못 찾음", async () => {
    const v = (await para("오리알터에서 개기제를 올렸다(화은당실기 7장 400절).")).mentions[0].verdict;
    assert.equal(v.status, "unresolved");
  });

  test("거절 지문은 다시 만들지 않는다", async () => {
    const text = "1949년 1월 20일 — 오리알터에서 개기제를 올렸다(화은당실기 7장 2절).";
    const first = await para(text);
    assert.equal(first.links[0].status, "auto");
    const again = await analyzeSource(
      { key: "article:t", fragments: [{ block: "p", field: "text", text: "고친 앞 문장. " + text }] },
      { loci: stage1Store(), rejected: new Set([first.links[0].fingerprint]) },
    );
    assert.equal(again.links.length, 0);
  });
});

describe("바뀐 점 쓰기(5.4)", () => {
  const draftOf = async () => (await para("1949년 1월 20일 — 오리알터에서 개기제를 올렸다(화은당실기 7장 2절).")).links[0];
  const ex = (o: Partial<ExistingLink>): ExistingLink => ({ id: "x", mentionKey: "m", fingerprint: "f", tgtType: "locus", tgtId: "t", origin: "engine", status: "auto", ...o });

  test("새 연결은 insert, 같은 결과는 keep, 사라진 엔진 연결은 remove", async () => {
    const d = await draftOf();
    assert.deepEqual(planWrites([], [d]).insert, [d]);
    const same = ex({ id: "a", mentionKey: d.mentionKey, fingerprint: d.fingerprint, tgtId: d.tgtId, score: d.score, tgtAnchor: d.tgtAnchor, tgtAnchorEnd: d.tgtAnchorEnd });
    const p = planWrites([same, ex({ id: "gone", mentionKey: "old" })], [d]);
    assert.deepEqual([p.insert.length, p.keep, p.remove], [0, ["a"], ["gone"]]);
  });

  test("사람 결정(human·editor·approved·rejected)은 건드리지 않는다", async () => {
    const d = await draftOf();
    const p = planWrites(
      [
        ex({ id: "h", origin: "human", status: "approved", mentionKey: d.mentionKey }),
        ex({ id: "e", origin: "editor", status: "approved", mentionKey: "other" }),
        ex({ id: "r", status: "rejected", mentionKey: "z" }),
      ],
      [d],
    );
    assert.deepEqual([p.insert.length, p.update.length, p.remove.length], [0, 0, 0]);
  });

  test("거절된 지문은 다시 넣지 않는다", async () => {
    const d = await draftOf();
    const p = planWrites([ex({ id: "r", status: "rejected", mentionKey: d.mentionKey + "-old", fingerprint: d.fingerprint })], [d]);
    assert.equal(p.insert.length, 0);
  });

  test("되돌린(reverted) 연결과 같은 언급·대상은 다시 만들지도 세지도 않는다(리뷰 5)", async () => {
    const d = await draftOf();
    const p = planWrites([ex({ id: "rv", status: "reverted", mentionKey: d.mentionKey, fingerprint: d.fingerprint, tgtId: d.tgtId, tgtType: d.tgtType })], [d]);
    assert.deepEqual([p.insert.length, p.update.length, p.remove.length, p.counted.length], [0, 0, 0, 0]);
    assert.equal(planWrites([], [d]).counted.length, 1);
  });
});
