-- 4대성지 테마 = 장소 페이지 묶음 — 적용 전 확인(읽기 전용) (2026-12-02)
-- 실행: cd jsbeob-api && npx wrangler d1 execute jsbeob-db -c wrangler.toml --remote --json --file=ops/2026-12-02-theme-place-pages/<이 파일>
-- 기대: 모든 칸 1 (하나라도 0이면 apply.sql 을 돌리지 않는다)
SELECT
  (SELECT COUNT(*) FROM posts WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460' AND status='published' AND updated_at='2026-12-02 05:50:14' AND length(body_md)=9740 AND length(body_blocks)=16412) AS post_ok,
  (SELECT COUNT(*) FROM content_refs WHERE from_type='post' AND from_id='316bac2a-3e90-4ccf-8ded-901416a8d460')=4 AS post_refs_4,
  (SELECT theme_post_id FROM tags WHERE id='tag-c32c7ba8')='316bac2a-3e90-4ccf-8ded-901416a8d460' AS theme_ok,
  (SELECT COUNT(*) FROM tag_links WHERE tag_id='tag-c32c7ba8' AND owner_type='point' AND owner_id IN ('mp-e71cf328-4210-4f9c-b537-e1cb446601e1', '1bbe75af-b911-48b3-8be6-60192e2378be', '52e8bdc3-16e2-4850-8d3d-0dd98345ce85', 'd17f463e-234a-4ff4-aca5-e825a4182c16'))=4 AS members_4,
  (SELECT COUNT(*) FROM map_points WHERE id IN ('1bbe75af-b911-48b3-8be6-60192e2378be', '52e8bdc3-16e2-4850-8d3d-0dd98345ce85', 'd17f463e-234a-4ff4-aca5-e825a4182c16') AND place_id IS NULL AND status='published')=3 AS points_free,
  NOT EXISTS (SELECT 1 FROM places WHERE id IN ('a0989c7b-78f0-4937-985c-3f298bf236f3', 'e9495d2c-5e2b-49ad-9ee1-a4ee155a10a0', '6b83bd00-9f56-45a9-84da-a8d369370448') OR slug IN ('geumsansa','geumsan-church','suryu-cathedral')) AS places_new,
  NOT EXISTS (SELECT 1 FROM articles WHERE id='b9ec67b0-5afd-45f1-8344-5cb2028e5339' OR (section='about' AND slug='bonbu')) AS article_new,
  NOT EXISTS (SELECT 1 FROM articles WHERE section='about' AND kind='overview') AS no_overview,
  (SELECT COUNT(*) FROM home_tiles WHERE id IN ('ht-person','ht-jeongak','ht-silgi','ht-doctrine'))=4 AND NOT EXISTS (SELECT 1 FROM home_tiles WHERE id IN ('ht-bonbu','ht-branches')) AS tiles_ok,
  (SELECT COUNT(*) FROM media WHERE id IN ('c00b905d-c0d8-4184-8590-8493668e5e32', '4e8d4999-51f3-44ff-9d0e-3b470f244b90') AND status='active')=2 AS media_ok,
  (SELECT media_id FROM home_hero WHERE slot='mobile')='c00b905d-c0d8-4184-8590-8493668e5e32' AS hero_same,
  (SELECT COUNT(*) FROM articles WHERE id IN ('58421c5c-6337-4426-8dc3-56f382ea3e6c','58b83a1c-5cb4-49c9-9dd1-17da2a0f4411') AND status='published')=2 AS links_ok,
  (SELECT COUNT(*) FROM places WHERE kind='jeongak' AND status='published' AND id IN ('e9305e36-2424-4715-a980-e5526b650aa8', 'a520b94e-6a86-4e96-80f9-a04f06d204a4', '58cf192c-dd03-4bce-8699-12d802ec40bc', '9290ab37-3eb1-4fea-9348-265daba2169a', '8968b4b2-ca4e-482d-acbd-d7030b7f7fda', 'e71cf328-4210-4f9c-b537-e1cb446601e1', '08e97283-932b-4349-a17d-47102e9250b4', '04dd53bf-cfb6-4109-bb7f-7315597bfb3d', 'a2755728-11d3-4cd9-88eb-b41937ea8d2f', 'dae9bc51-ac50-410b-b8a6-78dfdf8ac295', 'e4e583c7-ad2a-46c6-a4fb-fa43cdda54b7', '128378bd-9ff1-4da3-8bd4-2cc4d1db8530'))=12 AS jeongak_ok,
  NOT EXISTS (SELECT 1 FROM sqlite_master WHERE name IN ('_tmp_theme_pages', '_bak_20261202_theme_post')) AS tables_free;
