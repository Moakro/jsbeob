// 인용 파서(설계 4.1): 출처 표기·범위·나열·앞 문맥 책 잇기·금지 별칭·가르는 말
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CitationMatcher, SEED, type Fragment, type Mention } from "../core/index.ts";

const cm = new CitationMatcher(SEED);
const find = (...fr: (Fragment | string)[]): Mention[] =>
  cm.find(fr.map((f, i) => (typeof f === "string" ? { block: `b${i}`, field: "text", text: f } : f)));
const one = (text: string) => {
  const ms = find(text);
  assert.equal(ms.length, 1, `${text} → ${ms.map((m) => m.surface).join(" / ")}`);
  return ms[0];
};

describe("출처 표기 읽기", () => {
  test("『책』 제N장 N절", () => {
    const [m] = find({ block: "q", field: "source", text: "『대순전경』 제1장 7절" });
    assert.equal(m.book.work, "daesoon");
    assert.deepEqual([m.ref.jang, m.ref.jeol, m.ref.jeolEnd], [1, 7, null]);
    assert.equal(m.surface, "『대순전경』 제1장 7절");
    assert.equal(m.field, "source");
  });

  test("편·장·절(천지개벽경), 한자 숫자·한자 표기", () => {
    const a = one("그 말씀(천지개벽경 7편 3장 10절)이 있다.");
    assert.deepEqual([a.book.work, a.ref.pyeon, a.ref.jang, a.ref.jeol], ["cheonji", 7, 3, 10]);
    const b = one("『대순전경』 第一章 七節에 보인다.");
    assert.deepEqual([b.book.work, b.ref.jang, b.ref.jeol], ["daesoon", 1, 7]);
  });

  test("범위 5~6절·5-6절은 언급 하나, 나열 2·5·6절은 번호마다", () => {
    for (const r of ["5~6절", "5-6절", "5～6절"]) {
      const m = one(`봉안식을 올렸다(화은당실기 6장 ${r}).`);
      assert.deepEqual([m.ref.jeol, m.ref.jeolEnd], [5, 6], r);
      assert.equal(m.surface, `화은당실기 6장 ${r}`);
    }
    const ms = find("화은당실기 7장 2·5·21~26절.");
    assert.deepEqual(
      ms.map((m) => [m.surface, m.ref.jeol, m.ref.jeolEnd]),
      [
        ["화은당실기 7장 2", 2, null],
        ["5", 5, null],
        ["21~26절", 21, 26],
      ],
    );
    assert.ok(ms.every((m) => m.field === "list"));
  });

  test("서문·장만(장 이름)·번호 뒤 이름", () => {
    const [pre] = find({ block: "q", field: "source", text: "『화은당실기』 서문" });
    assert.equal(pre.ref.special, "pre");
    const [ch] = find({ block: "q", field: "source", text: "『용화전경』 제6장 정씨사모" });
    assert.deepEqual([ch.ref.jang, ch.ref.jeol, ch.ref.named], [6, null, "정씨사모"]);
    const [n] = find({ block: "q", field: "source", text: "『화은당실기』 제1장 9절 — 대모님 선화 때 화은당 선사님의 말씀" });
    assert.equal(n.ref.named, "대모님 선화 때 화은당 선사님의 말씀");
    assert.equal(n.surface, "『화은당실기』 제1장 9절");
  });

  test("책(번호) 꼴은 닫는 괄호까지 한 덩어리", () => {
    const m = one("[1] 화은당실기(7장 18절)는 상량을 임진년으로 적는다.");
    assert.equal(m.surface, "화은당실기(7장 18절)");
    assert.equal(m.field, "note");
  });

  test("같은 글자 두 번 → occurrence 1, 2", () => {
    const ms = find("가(화은당실기 7장 5절). 나(화은당실기 7장 5절).");
    assert.deepEqual(
      ms.map((m) => m.occurrence),
      [1, 2],
    );
  });

  test("숫자 뒤 낱말(장군·장사)·날짜는 인용이 아니다", () => {
    assert.equal(find("화은당실기를 보면 3장군이 왔고 1949년 3월 15일 장사를 치렀다.").length, 0);
  });
});

describe("앞 문맥 책 잇기(4.1-3)", () => {
  test("같은 문단: 앞 표기의 책", () => {
    const ms = find("가(화은당실기 7장 2절). 나(7장 6절).");
    assert.equal(ms[1].book.work, "hwaeundang");
    assert.equal(ms[1].book.carried, "same-para");
    assert.equal(ms[1].surface, "7장 6절");
  });

  test("같은 문단: 글 속 책 이름", () => {
    const m = one("화은당실기는 칠팔 년 동안 되풀이했다고 적는다(7장 19절).");
    assert.equal(m.book.carried, "same-para");
  });

  test("같은 블록 다른 문단 → same-block, 다른 문단에서 이은 것을 다시 이어도 same-block", () => {
    const ms = find("가(천지개벽경 7편 3장 10절).\n\n나(4편 5장 20절). 다(4편 5장 21절).");
    assert.deepEqual(
      ms.map((m) => m.book.carried),
      ["none", "same-block", "same-block"],
    );
  });

  test("소제목 아래 앞 블록 → prev-block, 소제목·인용 상자는 넘지 않는다", () => {
    const a = find("가(화은당실기 7장 2절).", "나(7장 6절).");
    assert.equal(a[1].book.carried, "prev-block");
    const b = find("가(화은당실기 7장 2절).", { block: "h", field: "heading", text: "다음" }, "나(7장 6절).");
    assert.equal(b[1].book.work, null);
    const c = find("가(화은당실기 7장 2절).", { block: "q", field: "quote", text: "인용" }, "나(7장 6절).");
    assert.equal(c[1].book.work, null);
  });

  test("책을 이어 온 표기는 절이 있어야(장만 '3장'은 버림)", () => {
    assert.equal(find("화은당실기 7장 5절에서 보듯 3장에도 나온다.").length, 1);
  });

  test("'실기'는 앞에 화은당실기가 나온 글에서만", () => {
    assert.equal(one("(실기 7장 5절)").book.work, null);
    const ms = find("화은당실기를 보면 이렇다(실기 7장 5절).");
    assert.equal(ms[0].book.work, "hwaeundang");
    assert.equal(ms[0].book.carried, "none");
  });
});

describe("금지 별칭·가르는 말", () => {
  test("『전경』·『도전』은 금지 별칭(다른 교단 책)", () => {
    const a = one("『전경』 1장 2절");
    assert.equal(a.book.work, null);
    assert.match(a.book.forbidden ?? "", /대순진리회/);
    const b = one("(『도전』 2편 33장 5절)");
    assert.match(b.book.forbidden ?? "", /증산도/);
  });

  test("'대순전경'은 금지 별칭 '전경'에 걸리지 않음, 다른 낱말 속 '전경'도 책이 아님", () => {
    assert.equal(one("(대순전경 1장 7절)").book.work, "daesoon");
    const m = one("미륵전경 1장 7절");
    assert.equal(m.book.work, null);
    assert.equal(m.book.forbidden, null);
  });

  test("가르는 말: 정영규, 『천지개벽경』", () => {
    const [m] = find({ block: "q", field: "source", text: "정영규, 『천지개벽경』 1장 10절" });
    assert.equal(m.book.work, "cheonji");
    assert.equal(m.book.qualifier, "정영규");
  });

  test("사전에 없는 『책』", () => {
    const m = one("『증산종단개관』 3장 2절");
    assert.equal(m.book.unknown, true);
  });
});
