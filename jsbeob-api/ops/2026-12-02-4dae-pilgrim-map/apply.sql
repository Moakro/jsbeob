-- 4대성지 소개 글 '순례길' — 네 성지 지도(지도 테마 지도 블록) + 네 이름 링크 — 운영 적용(오너 승인 후에만) (2026-12-02)
-- 대상: posts 316bac2a-3e90-4ccf-8ded-901416a8d460 ('김제 모악산 4대 성지', 지도 테마 '4대성지' tag-c32c7ba8 의 소개 글)
-- 실행: cd jsbeob-api && npx wrangler d1 execute jsbeob-db -c wrangler.toml --remote -y --file=ops/2026-12-02-4dae-pilgrim-map/<이 파일>
-- 바뀌는 행: posts 1행의 body_md·body_html·body_blocks·updated_at. 블록 '순례길' 문단(wcwa3jizb) 글만 바뀌고(네 이름 → [이름](/archive/places/4대성지/<지도 장소 id>/)),
--   그 바로 아래에 지도 테마 지도 블록 1개(pmap4dsjb, {type:map, tag:tag-c32c7ba8})가 들어간다. 나머지 블록 8개는 글자 하나 안 바뀐다.
-- content_refs 는 바뀌지 않는다(지도 테마 블록·문단 링크는 참조 색인을 만들지 않음 — 사이트 저장 경로와 같음, 로컬에서 0건 확인).
-- 값은 손으로 만들지 않았다: 로컬 API(PATCH /api/posts/:id, 사이트 저장 경로)로 저장한 행을 그대로 옮겼다.
-- 이전 값은 _bak_20261202_pilgrim_map 표에 남긴다(revert.sql 이 쓴다). 조건이 있어 두 번 돌려도 같은 결과.
-- 순서: precheck.sql(모두 1) → 이 파일 → verify.sql / 되돌리기: revert.sql
-- 적용 뒤 비회원 페이지 캐시: D1 직접 수정은 page-cache:version 을 올리지 않으므로 최대 5분 예전 화면(바로 바꾸려면 KV page-cache:version 새 값)
CREATE TABLE IF NOT EXISTS _bak_20261202_pilgrim_map AS SELECT id, body_md, body_html, body_blocks, updated_at FROM posts WHERE 0;
INSERT INTO _bak_20261202_pilgrim_map SELECT id, body_md, body_html, body_blocks, updated_at FROM posts
  WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460' AND updated_at='2026-12-02 06:37:46' AND body_blocks='[{"id":"4y8pu6vrb","type":"text","text":"김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다[1]. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고[2], 이들을 잇는 약 22.7km의 순례길도 있다."},{"id":"qz3en3b6b","type":"heading","text":"순례길"},{"id":"wcwa3jizb","type":"text","text":"네 곳은 금산사 → 금산교회 → 증산법종교 → 수류성당으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다."},{"id":"v2n038","type":"heading","text":"주석"},{"id":"v2n039","type":"text","text":"[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.\n\n[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다."},{"id":"v2r040","type":"heading","text":"출처"},{"id":"qw23fj3hb","type":"text","text":"개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키."},{"id":"v2r080","type":"link","url":"https://www.jjan.kr/article/20210407729875","label":"전북일보(2021)"},{"id":"v2r081","type":"link","url":"https://www.khan.co.kr/article/201205161940355/amp","label":"경향신문(2012)"}]' AND NOT EXISTS (SELECT 1 FROM _bak_20261202_pilgrim_map);
UPDATE posts SET body_md='김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다[1]. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고[2], 이들을 잇는 약 22.7km의 순례길도 있다.

순례길

네 곳은 금산사 → 금산교회 → 증산법종교 → 수류성당으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다.

4대성지

주석

[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.

[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다.

출처

개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키.

전북일보(2021)

경향신문(2012)',
  body_html='<section class="blk blk-text" id="b-4y8pu6vrb"><p>김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다<a class="fn-ref" href="#fn-1" data-note="1"><sup>[1]</sup></a>. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고<a class="fn-ref" href="#fn-2" data-note="2"><sup>[2]</sup></a>, 이들을 잇는 약 22.7km의 순례길도 있다.</p></section>
<h3 class="blk blk-heading" id="b-qz3en3b6b">순례길</h3>
<section class="blk blk-text" id="b-wcwa3jizb"><p>네 곳은 <a href="/archive/places/4대성지/1bbe75af-b911-48b3-8be6-60192e2378be/">금산사</a> → <a href="/archive/places/4대성지/52e8bdc3-16e2-4850-8d3d-0dd98345ce85/">금산교회</a> → <a href="/archive/places/4대성지/mp-e71cf328-4210-4f9c-b537-e1cb446601e1/">증산법종교</a> → <a href="/archive/places/4대성지/d17f463e-234a-4ff4-aca5-e825a4182c16/">수류성당</a>으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다.</p></section>
<figure class="blk blk-map is-tag" id="b-pmap4dsjb" data-map-tag="tag-c32c7ba8" data-points="[{&quot;n&quot;:1,&quot;name&quot;:&quot;증산법종교 본부&quot;,&quot;lat&quot;:35.717963,&quot;lng&quot;:127.02012,&quot;color&quot;:&quot;#B8322A&quot;,&quot;icon&quot;:&quot;temple&quot;},{&quot;n&quot;:2,&quot;name&quot;:&quot;금산사&quot;,&quot;lat&quot;:35.723173,&quot;lng&quot;:127.053892,&quot;color&quot;:&quot;#C98A12&quot;,&quot;icon&quot;:&quot;temple&quot;},{&quot;n&quot;:3,&quot;name&quot;:&quot;금산교회&quot;,&quot;lat&quot;:35.719374,&quot;lng&quot;:127.035101,&quot;color&quot;:&quot;#C98A12&quot;,&quot;icon&quot;:&quot;building&quot;},{&quot;n&quot;:4,&quot;name&quot;:&quot;수류성당&quot;,&quot;lat&quot;:35.685514,&quot;lng&quot;:127.047768,&quot;color&quot;:&quot;#C98A12&quot;,&quot;icon&quot;:&quot;building&quot;}]"><a class="map-tag" href="/map/?tag=4%EB%8C%80%EC%84%B1%EC%A7%80" aria-label="지도에서 보기: 4대성지"><span class="map-tag-img" aria-hidden="true"></span></a><figcaption><a href="/map/?tag=4%EB%8C%80%EC%84%B1%EC%A7%80">지도에서 보기 →</a></figcaption></figure>
<h3 class="blk blk-heading" id="b-v2n038">주석</h3>
<section class="blk blk-text" id="b-v2n039"><p class="fn-note" id="fn-1">[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.</p><p class="fn-note" id="fn-2">[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다.</p></section>
<h3 class="blk blk-heading" id="b-v2r040">출처</h3>
<section class="blk blk-text" id="b-qw23fj3hb"><p>개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키.</p></section>
<p class="blk blk-link" id="b-v2r080"><a class="ext-link" href="https://www.jjan.kr/article/20210407729875" target="_blank" rel="noopener nofollow">전북일보(2021) <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r081"><a class="ext-link" href="https://www.khan.co.kr/article/201205161940355/amp" target="_blank" rel="noopener nofollow">경향신문(2012) <span aria-hidden="true">↗</span></a></p>',
  body_blocks='[{"id":"4y8pu6vrb","type":"text","text":"김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다[1]. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고[2], 이들을 잇는 약 22.7km의 순례길도 있다."},{"id":"qz3en3b6b","type":"heading","text":"순례길"},{"id":"wcwa3jizb","type":"text","text":"네 곳은 [금산사](/archive/places/4대성지/1bbe75af-b911-48b3-8be6-60192e2378be/) → [금산교회](/archive/places/4대성지/52e8bdc3-16e2-4850-8d3d-0dd98345ce85/) → [증산법종교](/archive/places/4대성지/mp-e71cf328-4210-4f9c-b537-e1cb446601e1/) → [수류성당](/archive/places/4대성지/d17f463e-234a-4ff4-aca5-e825a4182c16/)으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다."},{"id":"pmap4dsjb","type":"map","tag":"tag-c32c7ba8"},{"id":"v2n038","type":"heading","text":"주석"},{"id":"v2n039","type":"text","text":"[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.\n\n[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다."},{"id":"v2r040","type":"heading","text":"출처"},{"id":"qw23fj3hb","type":"text","text":"개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키."},{"id":"v2r080","type":"link","url":"https://www.jjan.kr/article/20210407729875","label":"전북일보(2021)"},{"id":"v2r081","type":"link","url":"https://www.khan.co.kr/article/201205161940355/amp","label":"경향신문(2012)"}]',
  updated_at=datetime('now')
  WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460' AND updated_at='2026-12-02 06:37:46' AND body_blocks='[{"id":"4y8pu6vrb","type":"text","text":"김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다[1]. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고[2], 이들을 잇는 약 22.7km의 순례길도 있다."},{"id":"qz3en3b6b","type":"heading","text":"순례길"},{"id":"wcwa3jizb","type":"text","text":"네 곳은 금산사 → 금산교회 → 증산법종교 → 수류성당으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다."},{"id":"v2n038","type":"heading","text":"주석"},{"id":"v2n039","type":"text","text":"[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.\n\n[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다."},{"id":"v2r040","type":"heading","text":"출처"},{"id":"qw23fj3hb","type":"text","text":"개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키."},{"id":"v2r080","type":"link","url":"https://www.jjan.kr/article/20210407729875","label":"전북일보(2021)"},{"id":"v2r081","type":"link","url":"https://www.khan.co.kr/article/201205161940355/amp","label":"경향신문(2012)"}]' AND EXISTS (SELECT 1 FROM _bak_20261202_pilgrim_map WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460');
