-- 4대성지 테마의 영대 덮어쓰기 — 적용 후 확인(읽기 전용) (2026-12-02)
-- 실행: cd jsbeob-api && npx wrangler d1 execute jsbeob-db -c wrangler.toml --remote --json --file=ops/2026-12-02-theme-point-override/verify.sql
-- 기대: override_ok=1, others_empty=1(다른 연결은 덮어쓰기 없음)
SELECT
  (SELECT COUNT(*) FROM tag_links WHERE tag_id='tag-c32c7ba8' AND owner_type='point' AND owner_id='mp-e71cf328-4210-4f9c-b537-e1cb446601e1' AND label='증산법종교 본부' AND ref_kind='article' AND ref_id='b9ec67b0-5afd-45f1-8344-5cb2028e5339')=1 AS override_ok,
  NOT EXISTS (SELECT 1 FROM tag_links WHERE NOT (tag_id='tag-c32c7ba8' AND owner_type='point' AND owner_id='mp-e71cf328-4210-4f9c-b537-e1cb446601e1') AND (label IS NOT NULL OR ref_kind IS NOT NULL OR ref_id IS NOT NULL)) AS others_empty;
