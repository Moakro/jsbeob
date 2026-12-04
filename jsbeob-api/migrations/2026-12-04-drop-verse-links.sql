-- 경전 문장 관련링크 표 verse_links 삭제 (2026-12-04, 자료 연결 엔진 설계 docs/design/link-engine.md 3.6·8장 P3).
-- 2026-11-14 에 표만 만들고 쓰는 코드가 없었다(운영 0행, 2026-12-04 SELECT). 같은 일은 자료 연결 엔진의 연결 표(엔진 D1 links)가 한다.
-- 🔒 운영 적용은 오너 승인 뒤(적용 직전 다시 확인: SELECT COUNT(*) FROM verse_links; → 0 이어야 함).
DROP INDEX IF EXISTS idx_verse_links_from;
DROP INDEX IF EXISTS idx_verse_links_to;
DROP TABLE IF EXISTS verse_links;
