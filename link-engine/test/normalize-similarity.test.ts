// 글자 정규화(4.2)·유사도(4.3)
import assert from "node:assert/strict";
import { test } from "node:test";
import { chapterNumber, coverage, hanjaNumber, keywords, koreanNumber, normalize, pickSentences, verseNumber } from "../core/index.ts";

test("한자 독음 괄호: 천사(天師) → 천사, 天師(천사) → 천사 / 한자 판은 한자만", () => {
  assert.equal(normalize("천사(天師)께서"), "천사께서");
  assert.equal(normalize("大先生(대선생)이 在銅谷(재동곡)하사"), "대선생이재동곡하사");
  assert.equal(normalize("大先生(대선생)이 在銅谷(재동곡)하사", "hanja"), "大先生在銅谷");
  assert.equal(normalize("천사(天師)", "hanja"), "天師");
});

test("공백·문장부호·따옴표 제거, 전각 → 반각, 사이트 표시 걷기", () => {
  assert.equal(normalize("“오리알터는 나와… 안장지니라”, 하셨다!"), "오리알터는나와안장지니라하셨다");
  assert.equal(normalize("[[구릿골|동곡]]에서 [본부](/about/bonbu/)로[2]"), "동곡에서본부로");
  assert.equal(normalize("제１장"), "제일장");
});

test("수: 13일 = 十三일 = 십삼일, 1월 = 정월", () => {
  assert.equal(normalize("13일"), normalize("十三일"));
  assert.equal(normalize("13일"), "십삼일");
  assert.equal(normalize("1월 20일"), normalize("정월 이십일"));
  assert.equal(koreanNumber(1949), "천구백사십구");
  assert.equal(koreanNumber(26), "이십육");
  assert.equal(hanjaNumber("三十一"), 31);
  assert.equal(hanjaNumber("十"), 10);
});

test("이체자(한자 판): 爲/為, 敎/教", () => {
  assert.equal(normalize("為敎", "hanja"), normalize("爲教", "hanja"));
});

test("옛 한글: ᄒᆞ → 하", () => {
  assert.equal(normalize("ᄒᆞ늘"), normalize("하늘"));
});

test("덮음 비율: 3글자 이상 연속 겹침", () => {
  assert.equal(coverage("가나다라", "가나다라마바"), 1);
  assert.equal(coverage("가나다라", "마바사아"), 0);
  assert.equal(coverage("가나다XYZ".replace(/[A-Z]/g, "차"), "가나다"), 0.5);
});

test("문장 고르기: 가장 많이 겹치는 문장, 걸치면 끝 문장까지", () => {
  const sents = ["첫째문장입니다여기는아니고", "둘째문장의오리알터는나와너의어머니의", "영원한안장지니라천하장사지하장사", "넷째문장"].map((s) => normalize(s));
  assert.deepEqual(pickSentences(normalize("오리알터는 나와 너의 어머니의 영원한 안장지니라"), sents), { first: 1, last: 2 });
  assert.deepEqual(pickSentences(normalize("천하장사 지하장사"), sents), { first: 2, last: 2 });
});

test("핵심어: 조사 떼기, 서기 연도 버림, 수는 한글 독음", () => {
  const k = keywords("1949년 1월 20일 — 오리알터에서 개기제를 올렸다");
  assert.ok(k.includes("오리알터"), k.join(","));
  assert.ok(k.includes("개기제"), k.join(","));
  assert.ok(k.includes("이십일"), k.join(","));
  assert.ok(!k.some((x) => x.startsWith("천구백")), k.join(","));
});

test("장 제목·절 라벨 읽기", () => {
  assert.deepEqual(chapterNumber("제 1 장 천사(天師)의 탄강과 유소시대"), { n: 1 });
  assert.deepEqual(chapterNumber("제7장 육기초공사 — 오리알터"), { n: 7 });
  assert.deepEqual(chapterNumber("제 3장 교단의 발전기-1"), { n: 3 });
  assert.deepEqual(chapterNumber("서(序)"), { special: "pre" });
  assert.deepEqual(chapterNumber("서문"), { special: "pre" });
  assert.equal(chapterNumber("간행사, 머리말"), null);
  assert.equal(verseNumber("7절"), 7);
  assert.equal(verseNumber("12."), 12);
  assert.equal(verseNumber(""), null);
});
