-- 4대성지 테마의 영대 → 이름 '증산법종교 본부'·페이지 소개 /about/bonbu/ — 운영 적용(오너 승인 후에만) (2026-12-02)
-- 실행: cd jsbeob-api && npx wrangler d1 execute jsbeob-db -c wrangler.toml --remote -y --file=ops/2026-12-02-theme-point-override/apply.sql
-- 바뀌는 행: tag_links 1행(4대성지 태그의 영대 연결: label·ref_kind·ref_id). 비어 있을 때만 바꾸므로 두 번 돌려도 같은 결과.
-- 순서: precheck.sql(모두 1) → 이 파일 → verify.sql / 되돌리기: revert.sql
UPDATE tag_links SET label='증산법종교 본부', ref_kind='article', ref_id='b9ec67b0-5afd-45f1-8344-5cb2028e5339'
 WHERE tag_id='tag-c32c7ba8' AND owner_type='point' AND owner_id='mp-e71cf328-4210-4f9c-b537-e1cb446601e1' AND label IS NULL AND ref_kind IS NULL AND ref_id IS NULL
   AND EXISTS (SELECT 1 FROM articles WHERE id='b9ec67b0-5afd-45f1-8344-5cb2028e5339' AND section='about' AND slug='bonbu');
