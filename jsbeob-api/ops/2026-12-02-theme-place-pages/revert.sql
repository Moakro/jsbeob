-- 4대성지 테마 = 장소 페이지 묶음 — 되돌리기(오너 승인 후에만) (2026-12-02)
-- 실행: cd jsbeob-api && npx wrangler d1 execute jsbeob-db -c wrangler.toml --remote -y --file=ops/2026-12-02-theme-place-pages/<이 파일>
-- apply.sql 로 넣은 행을 지우고 테마 글 본문을 백업 표 값으로 되돌린다. 지도 블록 참조 색인 4건도 다시 넣는다.
DROP TABLE IF EXISTS _tmp_theme_pages;
UPDATE posts SET body_md=(SELECT body_md FROM _bak_20261202_theme_post WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460'), body_html=(SELECT body_html FROM _bak_20261202_theme_post WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460'), body_blocks=(SELECT body_blocks FROM _bak_20261202_theme_post WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460'), updated_at=(SELECT updated_at FROM _bak_20261202_theme_post WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460') WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460' AND EXISTS (SELECT 1 FROM _bak_20261202_theme_post WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) SELECT 'post', '316bac2a-3e90-4ccf-8ded-901416a8d460', 'co03aynob', 'point', 'mp-e71cf328-4210-4f9c-b537-e1cb446601e1' WHERE EXISTS (SELECT 1 FROM _bak_20261202_theme_post WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) SELECT 'post', '316bac2a-3e90-4ccf-8ded-901416a8d460', 'z9l5uvxcb', 'point', '1bbe75af-b911-48b3-8be6-60192e2378be' WHERE EXISTS (SELECT 1 FROM _bak_20261202_theme_post WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) SELECT 'post', '316bac2a-3e90-4ccf-8ded-901416a8d460', 'xhxu9mq1b', 'point', '52e8bdc3-16e2-4850-8d3d-0dd98345ce85' WHERE EXISTS (SELECT 1 FROM _bak_20261202_theme_post WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) SELECT 'post', '316bac2a-3e90-4ccf-8ded-901416a8d460', 'r8ywscasb', 'point', 'd17f463e-234a-4ff4-aca5-e825a4182c16' WHERE EXISTS (SELECT 1 FROM _bak_20261202_theme_post WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460');
UPDATE map_points SET place_id=NULL, updated_at=datetime('now') WHERE id IN ('1bbe75af-b911-48b3-8be6-60192e2378be', '52e8bdc3-16e2-4850-8d3d-0dd98345ce85', 'd17f463e-234a-4ff4-aca5-e825a4182c16') AND place_id IN ('a0989c7b-78f0-4937-985c-3f298bf236f3', 'e9495d2c-5e2b-49ad-9ee1-a4ee155a10a0', '6b83bd00-9f56-45a9-84da-a8d369370448');
DELETE FROM content_refs WHERE from_type IN ('article','place') AND from_id IN ('b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'a0989c7b-78f0-4937-985c-3f298bf236f3', 'e9495d2c-5e2b-49ad-9ee1-a4ee155a10a0', '6b83bd00-9f56-45a9-84da-a8d369370448');
DELETE FROM tag_links WHERE owner_type IN ('article','place') AND owner_id IN ('b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'a0989c7b-78f0-4937-985c-3f298bf236f3', 'e9495d2c-5e2b-49ad-9ee1-a4ee155a10a0', '6b83bd00-9f56-45a9-84da-a8d369370448');
DELETE FROM content_revisions WHERE owner_id IN ('b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'a0989c7b-78f0-4937-985c-3f298bf236f3', 'e9495d2c-5e2b-49ad-9ee1-a4ee155a10a0', '6b83bd00-9f56-45a9-84da-a8d369370448');
DELETE FROM media_links WHERE owner_id IN ('b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'a0989c7b-78f0-4937-985c-3f298bf236f3', 'e9495d2c-5e2b-49ad-9ee1-a4ee155a10a0', '6b83bd00-9f56-45a9-84da-a8d369370448');
DELETE FROM articles WHERE id='b9ec67b0-5afd-45f1-8344-5cb2028e5339';
DELETE FROM places WHERE id IN ('a0989c7b-78f0-4937-985c-3f298bf236f3', 'e9495d2c-5e2b-49ad-9ee1-a4ee155a10a0', '6b83bd00-9f56-45a9-84da-a8d369370448');
DELETE FROM home_tiles WHERE id IN ('ht-bonbu','ht-branches');
UPDATE home_tiles SET sort_order=0 WHERE id='ht-person';
UPDATE home_tiles SET sort_order=1 WHERE id='ht-jeongak';
UPDATE home_tiles SET sort_order=2 WHERE id='ht-silgi';
UPDATE home_tiles SET sort_order=3 WHERE id='ht-doctrine';
DROP TABLE IF EXISTS _bak_20261202_theme_post;
