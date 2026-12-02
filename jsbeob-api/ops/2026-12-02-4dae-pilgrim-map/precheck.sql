-- 4대성지 소개 글 '순례길' — 네 성지 지도(지도 테마 지도 블록) + 네 이름 링크 — 적용 전 확인(읽기 전용) (2026-12-02)
-- 대상: posts 316bac2a-3e90-4ccf-8ded-901416a8d460 ('김제 모악산 4대 성지', 지도 테마 '4대성지' tag-c32c7ba8 의 소개 글)
-- 실행: cd jsbeob-api && npx wrangler d1 execute jsbeob-db -c wrangler.toml --remote --json --file=ops/2026-12-02-4dae-pilgrim-map/<이 파일>
-- 기대: 모든 칸 1 (하나라도 0이면 apply.sql 을 돌리지 않는다). 기준 = 2026-12-02 운영 공개 API 로 받은 글(블록 9개, updated_at 06:37:46)
-- 사이트·API 를 이 PR 로 배포한 뒤에 적용한다(옛 API 는 지도 테마 블록·문단 링크를 모른다)
SELECT
  (SELECT COUNT(*) FROM posts WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460' AND status='published' AND is_private=0 AND updated_at='2026-12-02 06:37:46')=1 AS post_ok,
  (SELECT body_blocks FROM posts WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460')='[{"id":"4y8pu6vrb","type":"text","text":"김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다[1]. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고[2], 이들을 잇는 약 22.7km의 순례길도 있다."},{"id":"qz3en3b6b","type":"heading","text":"순례길"},{"id":"wcwa3jizb","type":"text","text":"네 곳은 금산사 → 금산교회 → 증산법종교 → 수류성당으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다."},{"id":"v2n038","type":"heading","text":"주석"},{"id":"v2n039","type":"text","text":"[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.\n\n[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다."},{"id":"v2r040","type":"heading","text":"출처"},{"id":"qw23fj3hb","type":"text","text":"개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키."},{"id":"v2r080","type":"link","url":"https://www.jjan.kr/article/20210407729875","label":"전북일보(2021)"},{"id":"v2r081","type":"link","url":"https://www.khan.co.kr/article/201205161940355/amp","label":"경향신문(2012)"}]' AS blocks_same,
  (SELECT body_md FROM posts WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460')='김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다[1]. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고[2], 이들을 잇는 약 22.7km의 순례길도 있다.

순례길

네 곳은 금산사 → 금산교회 → 증산법종교 → 수류성당으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다.

주석

[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.

[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다.

출처

개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키.

전북일보(2021)

경향신문(2012)' AS md_same,
  (SELECT COUNT(*) FROM tags WHERE id='tag-c32c7ba8' AND slug='4대성지' AND on_map=1 AND status='active' AND theme_post_id='316bac2a-3e90-4ccf-8ded-901416a8d460')=1 AS tag_ok,
  (SELECT COUNT(*) FROM tag_links tl JOIN map_points mp ON mp.id=tl.owner_id WHERE tl.tag_id='tag-c32c7ba8' AND tl.owner_type='point' AND mp.status='published'
     AND tl.owner_id IN ('mp-e71cf328-4210-4f9c-b537-e1cb446601e1','1bbe75af-b911-48b3-8be6-60192e2378be','52e8bdc3-16e2-4850-8d3d-0dd98345ce85','d17f463e-234a-4ff4-aca5-e825a4182c16'))=4 AS points_ok,
  (SELECT COUNT(*) FROM content_refs WHERE from_type='post' AND from_id='316bac2a-3e90-4ccf-8ded-901416a8d460')=0 AS refs_none,
  (SELECT COUNT(*) FROM sqlite_master WHERE name='_bak_20261202_pilgrim_map')=0 AS bak_none;
