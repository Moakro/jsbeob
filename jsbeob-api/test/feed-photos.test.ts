// 피드(오리알터) 사진 장수 검사 단위 시험 — pnpm test:feed-photos
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_PHOTOS, countPhotos, feedPhotoError } from "../feed-photos.ts";
import { MAX_PHOTOS as SCREEN_MAX } from "../../src/data/feed.ts";

const feed = { view: "feed" };
const list = { view: "list" };
const key = (i: number) => `comments/2026/12/08/01/local-test/00000000-0000-4000-8000-${String(i).padStart(12, "0")}.webp`;
/** 오리알터 화면이 만드는 모양 — 글 블록 + 사진 블록 하나(items) */
const post = (n: number) => [
  { id: "t1fd", type: "text", text: "시험" },
  ...(n ? [{ id: "i1fd", type: "image", items: Array.from({ length: n }, (_, i) => ({ key: key(i) })) }] : [])
];

test("한도는 화면과 같은 값 9", () => {
  assert.equal(MAX_PHOTOS, 9);
  assert.equal(SCREEN_MAX, MAX_PHOTOS);
});

test("새 글: 9장 통과", () => {
  assert.equal(feedPhotoError(feed, post(9)), null);
  assert.equal(feedPhotoError(feed, post(0)), null);
});

test("새 글: 10장 거부", () => {
  assert.equal(feedPhotoError(feed, post(10)), "사진은 9장까지 올릴 수 있습니다");
});

test("수정: 이미 12장 저장된 글을 10장으로 고치면 거부, 9장으로 줄이면 통과", () => {
  const stored = post(12); // 운영에 이미 있을 수 있는 글 — 보기에는 이 검사를 쓰지 않는다
  assert.equal(countPhotos(stored), 12);
  const edited10 = [{ ...stored[0] }, { ...stored[1], items: stored[1].items.slice(0, 10) }];
  assert.match(feedPhotoError(feed, edited10) ?? "", /9장까지/);
  const edited9 = [{ ...stored[0] }, { ...stored[1], items: stored[1].items.slice(0, 9) }];
  assert.equal(feedPhotoError(feed, edited9), null);
});

test("사진 블록 여러 개·옛 한 장 형식도 합쳐 센다", () => {
  const blocks = [
    { id: "a", type: "image", items: Array.from({ length: 5 }, (_, i) => ({ key: key(i) })) },
    { id: "b", type: "image", items: Array.from({ length: 4 }, (_, i) => ({ key: key(10 + i) })) },
    { id: "c", type: "image", key: key(20) }
  ];
  assert.equal(countPhotos(blocks), 10);
  assert.ok(feedPhotoError(feed, blocks));
});

test("피드가 아닌 게시판(소식 등)은 검사하지 않는다", () => {
  assert.equal(feedPhotoError(list, post(20)), null);
  assert.equal(feedPhotoError(null, post(20)), null);
});
