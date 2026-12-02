-- 4대성지 소개 글 '순례길' — 네 성지 지도(지도 테마 지도 블록) + 네 이름 링크 — 적용 후 확인(읽기 전용) (2026-12-02)
-- 대상: posts 316bac2a-3e90-4ccf-8ded-901416a8d460 ('김제 모악산 4대 성지', 지도 테마 '4대성지' tag-c32c7ba8 의 소개 글)
-- 실행: cd jsbeob-api && npx wrangler d1 execute jsbeob-db -c wrangler.toml --remote --json --file=ops/2026-12-02-4dae-pilgrim-map/<이 파일>
-- 기대: 모든 칸 1
SELECT
  (SELECT body_blocks FROM posts WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460')='[{"id":"4y8pu6vrb","type":"text","text":"김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다[1]. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고[2], 이들을 잇는 약 22.7km의 순례길도 있다."},{"id":"qz3en3b6b","type":"heading","text":"순례길"},{"id":"wcwa3jizb","type":"text","text":"네 곳은 [금산사](/archive/places/4대성지/1bbe75af-b911-48b3-8be6-60192e2378be/) → [금산교회](/archive/places/4대성지/52e8bdc3-16e2-4850-8d3d-0dd98345ce85/) → [증산법종교](/archive/places/4대성지/mp-e71cf328-4210-4f9c-b537-e1cb446601e1/) → [수류성당](/archive/places/4대성지/d17f463e-234a-4ff4-aca5-e825a4182c16/)으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다."},{"id":"pmap4dsjb","type":"map","tag":"tag-c32c7ba8"},{"id":"v2n038","type":"heading","text":"주석"},{"id":"v2n039","type":"text","text":"[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.\n\n[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다."},{"id":"v2r040","type":"heading","text":"출처"},{"id":"qw23fj3hb","type":"text","text":"개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키."},{"id":"v2r080","type":"link","url":"https://www.jjan.kr/article/20210407729875","label":"전북일보(2021)"},{"id":"v2r081","type":"link","url":"https://www.khan.co.kr/article/201205161940355/amp","label":"경향신문(2012)"}]' AS blocks_ok,
  (SELECT body_md FROM posts WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460')='김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다[1]. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고[2], 이들을 잇는 약 22.7km의 순례길도 있다.

순례길

네 곳은 금산사 → 금산교회 → 증산법종교 → 수류성당으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다.

4대성지

주석

[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.

[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다.

출처

개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키.

전북일보(2021)

경향신문(2012)' AS md_ok,
  (SELECT body_html FROM posts WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460')='<section class="blk blk-text" id="b-4y8pu6vrb"><p>김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다<a class="fn-ref" href="#fn-1" data-note="1"><sup>[1]</sup></a>. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고<a class="fn-ref" href="#fn-2" data-note="2"><sup>[2]</sup></a>, 이들을 잇는 약 22.7km의 순례길도 있다.</p></section>
<h3 class="blk blk-heading" id="b-qz3en3b6b">순례길</h3>
<section class="blk blk-text" id="b-wcwa3jizb"><p>네 곳은 <a href="/archive/places/4대성지/1bbe75af-b911-48b3-8be6-60192e2378be/">금산사</a> → <a href="/archive/places/4대성지/52e8bdc3-16e2-4850-8d3d-0dd98345ce85/">금산교회</a> → <a href="/archive/places/4대성지/mp-e71cf328-4210-4f9c-b537-e1cb446601e1/">증산법종교</a> → <a href="/archive/places/4대성지/d17f463e-234a-4ff4-aca5-e825a4182c16/">수류성당</a>으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다.</p></section>
<figure class="blk blk-map is-tag" id="b-pmap4dsjb" data-map-tag="tag-c32c7ba8" data-points="[{&quot;n&quot;:1,&quot;name&quot;:&quot;증산법종교 본부&quot;,&quot;lat&quot;:35.717963,&quot;lng&quot;:127.02012,&quot;color&quot;:&quot;#B8322A&quot;,&quot;icon&quot;:&quot;temple&quot;},{&quot;n&quot;:2,&quot;name&quot;:&quot;금산사&quot;,&quot;lat&quot;:35.723173,&quot;lng&quot;:127.053892,&quot;color&quot;:&quot;#C98A12&quot;,&quot;icon&quot;:&quot;temple&quot;},{&quot;n&quot;:3,&quot;name&quot;:&quot;금산교회&quot;,&quot;lat&quot;:35.719374,&quot;lng&quot;:127.035101,&quot;color&quot;:&quot;#C98A12&quot;,&quot;icon&quot;:&quot;building&quot;},{&quot;n&quot;:4,&quot;name&quot;:&quot;수류성당&quot;,&quot;lat&quot;:35.685514,&quot;lng&quot;:127.047768,&quot;color&quot;:&quot;#C98A12&quot;,&quot;icon&quot;:&quot;building&quot;}]"><a class="map-tag" href="/map/?tag=4%EB%8C%80%EC%84%B1%EC%A7%80" aria-label="지도에서 보기: 4대성지"><span class="map-tag-img" aria-hidden="true"></span></a><figcaption><a href="/map/?tag=4%EB%8C%80%EC%84%B1%EC%A7%80">지도에서 보기 →</a></figcaption></figure>
<h3 class="blk blk-heading" id="b-v2n038">주석</h3>
<section class="blk blk-text" id="b-v2n039"><p class="fn-note" id="fn-1">[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.</p><p class="fn-note" id="fn-2">[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다.</p></section>
<h3 class="blk blk-heading" id="b-v2r040">출처</h3>
<section class="blk blk-text" id="b-qw23fj3hb"><p>개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키.</p></section>
<p class="blk blk-link" id="b-v2r080"><a class="ext-link" href="https://www.jjan.kr/article/20210407729875" target="_blank" rel="noopener nofollow">전북일보(2021) <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r081"><a class="ext-link" href="https://www.khan.co.kr/article/201205161940355/amp" target="_blank" rel="noopener nofollow">경향신문(2012) <span aria-hidden="true">↗</span></a></p>' AS html_ok,
  (SELECT updated_at FROM posts WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460')>'2026-12-02 06:37:46' AS updated_ok,
  (SELECT COUNT(*) FROM _bak_20261202_pilgrim_map WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460' AND updated_at='2026-12-02 06:37:46' AND body_blocks='[{"id":"4y8pu6vrb","type":"text","text":"김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다[1]. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고[2], 이들을 잇는 약 22.7km의 순례길도 있다."},{"id":"qz3en3b6b","type":"heading","text":"순례길"},{"id":"wcwa3jizb","type":"text","text":"네 곳은 금산사 → 금산교회 → 증산법종교 → 수류성당으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다."},{"id":"v2n038","type":"heading","text":"주석"},{"id":"v2n039","type":"text","text":"[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.\n\n[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다."},{"id":"v2r040","type":"heading","text":"출처"},{"id":"qw23fj3hb","type":"text","text":"개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키."},{"id":"v2r080","type":"link","url":"https://www.jjan.kr/article/20210407729875","label":"전북일보(2021)"},{"id":"v2r081","type":"link","url":"https://www.khan.co.kr/article/201205161940355/amp","label":"경향신문(2012)"}]')=1 AS bak_ok,
  (SELECT COUNT(*) FROM content_refs WHERE from_type='post' AND from_id='316bac2a-3e90-4ccf-8ded-901416a8d460')=0 AS refs_none;
