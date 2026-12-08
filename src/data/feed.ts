// 피드(오리알터) 글 한도 — 화면(src/lib/orialter.ts)과 API(jsbeob-api/feed-photos.ts)가 같이 쓴다.
// 다른 파일을 import 하지 않는다(API 단위 시험이 node 로 바로 읽는다).

/** 글 하나에 붙이는 사진 수 (2026-12-06 오너: 6 → 9, 2026-12-07 서버 검사 추가) */
export const MAX_PHOTOS = 9;
