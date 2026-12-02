-- 4대성지 테마의 영대 → '증산법종교 본부'·소개 /about/bonbu/ — 적용 전 확인(읽기 전용) (2026-12-02)
-- 실행: cd jsbeob-api && npx wrangler d1 execute jsbeob-db -c wrangler.toml --remote --json --file=ops/2026-12-02-theme-point-override/precheck.sql
-- 기대: 모든 칸 1 (하나라도 0이면 apply.sql 을 돌리지 않는다). 마이그레이션 2026-12-02-tag-link-override.sql 을 먼저 적용해야 cols_ok=1
SELECT
  (SELECT COUNT(*) FROM pragma_table_info('tag_links') WHERE name IN ('label','ref_kind','ref_id'))=3 AS cols_ok,
  (SELECT COUNT(*) FROM tags WHERE id='tag-c32c7ba8' AND name='4대성지')=1 AS tag_ok,
  (SELECT COUNT(*) FROM map_points WHERE id='mp-e71cf328-4210-4f9c-b537-e1cb446601e1' AND name='영대' AND status='published')=1 AS point_ok,
  (SELECT COUNT(*) FROM tag_links WHERE tag_id='tag-c32c7ba8' AND owner_type='point' AND owner_id='mp-e71cf328-4210-4f9c-b537-e1cb446601e1')=1 AS link_ok,
  (SELECT COUNT(*) FROM articles WHERE id='b9ec67b0-5afd-45f1-8344-5cb2028e5339' AND section='about' AND slug='bonbu' AND title='증산법종교 본부' AND status='published')=1 AS article_ok;
-- 덮어쓰기 칸이 비어 있는지(별도로 — cols_ok=0 이면 이 문장은 칸이 없어 오류가 난다)
SELECT (SELECT COUNT(*) FROM tag_links WHERE tag_id='tag-c32c7ba8' AND owner_type='point' AND owner_id='mp-e71cf328-4210-4f9c-b537-e1cb446601e1' AND label IS NULL AND ref_kind IS NULL AND ref_id IS NULL)=1 AS link_empty;
