-- 4대성지 테마의 영대 덮어쓰기 되돌리기 (2026-12-02)
-- 실행: cd jsbeob-api && npx wrangler d1 execute jsbeob-db -c wrangler.toml --remote -y --file=ops/2026-12-02-theme-point-override/revert.sql
-- apply.sql 이 넣은 값 그대로일 때만 비운다. 칸(마이그레이션)은 그대로 둔다
UPDATE tag_links SET label=NULL, ref_kind=NULL, ref_id=NULL
 WHERE tag_id='tag-c32c7ba8' AND owner_type='point' AND owner_id='mp-e71cf328-4210-4f9c-b537-e1cb446601e1' AND label='증산법종교 본부' AND ref_kind='article' AND ref_id='b9ec67b0-5afd-45f1-8344-5cb2028e5339';
