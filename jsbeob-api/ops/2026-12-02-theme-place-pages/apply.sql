-- 4대성지 테마 = 장소 페이지 묶음 — 운영 적용(오너 승인 후에만) (2026-12-02)
-- 실행: cd jsbeob-api && npx wrangler d1 execute jsbeob-db -c wrangler.toml --remote -y --file=ops/2026-12-02-theme-place-pages/<이 파일>
-- 바뀌는 행: places 3행 추가(금산사·금산교회·수류성당), articles 1행 추가(소개 '증산법종교 본부'), tag_links 1행, content_refs +15(본부 글)·-4(테마 글 지도 블록),
--   map_points 3행 place_id, posts 1행(테마 글 본문 3칸·updated_at — 이전 값은 _bak_20261202_theme_post 표에), home_tiles 2행 추가·순서.
-- 긴 본문은 임시 표에 15KB 이하 조각으로 이어 붙인 뒤 옮기고 임시 표를 지운다. 각 문장은 조건이 있어 두 번 돌려도 같은 결과.
-- 순서: precheck.sql(모두 기대값) → 이 파일 → verify.sql / 되돌리기: revert.sql
DROP TABLE IF EXISTS _tmp_theme_pages;
CREATE TABLE _tmp_theme_pages (k TEXT PRIMARY KEY, v TEXT NOT NULL);
-- geumsansa.body_md: 2816자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('geumsansa.body_md', '백제 때 처음 세웠다고 전하며, 신라 진표율사가 크게 일으킨 미륵신앙의 중심 사찰이다. 3층 목조 건물인 미륵전(국보)을 비롯해 여러 보물이 있다.

연혁

599년 또는 600년 — 백제 때 처음 세웠다고 전한다. 금산사 공식 사이트는 법왕 원년(599), 국가유산청은 법왕 2년(600)으로 적는다.
766년(신라 혜공왕 2) — 진표율사가 다시 크게 지었다(국가유산청. 한국민족문화대백과사전은 762~766년). 이 무렵부터 미륵신앙 도량의 성격이 굳어졌다.
935년 — 후백제 견훤이 아들 신검에 의해 금산사에 갇혔다(한국민족문화대백과사전).
고려 — 혜덕왕사가 절을 다시 지었고, 법상종 불서를 펴내고 퍼뜨리는 데 힘썼다(국가유산청 사적 해설).
정유재란 — 절이 불탔다(한국민족문화대백과사전은 1598년). 임진왜란 때에는 호국사찰 역할을 했다.[1]
1635년(인조 13) — 수문대사가 미륵전을 다시 지었다(금산사, 국가유산청).
1934년 무렵 — 미륵전 본존불이 불에 탔다. 조각가 김복진이 석고로 다시 만들었다(출처에 따라 1936년 또는 1938년).
1962년 12월 20일 — 미륵전이 국보로 지정됐다.
1963년 1월 21일 — 석조유물 8건이 보물로 지정됐다.
1986년 12월 — 대적광전이 불탔다. 1987년 보물 지정이 해제됐고, 그 뒤 다시 지었다(1990년 또는 1992년).
2008년 12월 18일 — 절 일대가 사적 「김제 금산사 일원」으로 지정됐다.

볼거리

국보 「김제 금산사 미륵전」(옛 제62호) — 겉은 3층이고 안은 하나로 트인 통층이다. 1층에 ‘대자보전’, 2층에 ‘용화지회’, 3층에 ‘미륵전’ 현판이 걸려 있다. 본존 미륵불은 높이 11.82m, 협시불은 8.79m다(금산사). 불상 받침은 한국민족문화대백과사전이 ‘철수미좌’, 금산사가 ‘청동대좌’라고 부르며, 오래 닳아 솥 모양이 됐다는 해설도 있다.

보물 8건(1963년 지정, 옛 제22~29호) — 노주, 석련대, 혜덕왕사탑비, 오층석탑, 금강계단, 육각 다층석탑, 당간지주, 심원암 삼층석탑. 공식 명칭은 모두 앞에 ‘김제 금산사’가 붙는다.

보물 2건(1985년 지정, 옛 제827·828호) — 대장전, 석등.

국가등록문화유산 「김제 금산사 석고미륵여래입상」(2014년) — 김복진이 석고로 만든 미륵전 본존불로, 근대 조각사의 대표작으로 평가된다.

상제님과 법종교

법종교 경전에서 금산사는 상제님이 인간 세상에 오기 전 머무셨다는 곳이다.

상제님은 하늘에서 천계탑에 내려와 천하를 두루 살피다가 동토에 인연이 있어 금산사 미륵전에 삼십 년 동안 머물렀다고 말씀하셨다(천지개벽경 7편 3장 10절).[2]

“나를 보고 싶은 사람은 금산사 미륵불을 보라” 하셨다(4편 5장 20절). 금산사 미륵불은 구슬을 손바닥에 들었지만 당신은 세상에 오면서 그것을 삼켰다며 아랫입술 안의 붉은 점을 보여 주셨다(4편 5장 21절).

“때가 오면 금산사에 사람들이 산과 바다를 이루리라”(5편 5장 42절), “금산사는 이제부터 미륵도장이 되노라”(8편 3장 29절) 하셨다. 구릿골에 계실 때에는 “내가 앞으로 금산사에 있으리니, 너희들은 나를 보려거든 그 절로 오라” 하셨다(9편 9장 14절). 동곡비서에는 금산사 안골을 가리키며 “이곳이 나의 기지라” 하신 대목이 있다.[3]

교단사에도 금산사가 나온다. 화은당 선사는 성부님의 지시로 고향 객망리를 찾아 성묘한 뒤, 돌아오는 길에 금산사 미륵존불전에 참배했다(화은당실기 4장 14절). 본부 삼청전에 열석 자 미륵불상을 모신 것은 “나는 미륵이노라” 하신 말씀을 이루기 위한 것이었다고 적는다(7장 10절).

찾아가는 길

주소 — 전북 김제시 금산면 모악15길 1(금산리)
대중교통(금산사 안내) — 전주에서 79번 버스(전주역에서 약 1시간), 김제에서 5번 버스(김제역에서 약 40분)
자동차 — 호남고속도로 금산사IC에서 약 5km

주석

[1] 금산사 연도는 출처마다 다르다. 정유재란 때 불탄 해는 한국민족문화대백과사전이 1598년으로 적으며, 1597년이라고 적은 공식 출처는 찾지 못했다. 미륵전 중건은 국가유산청 해설이 1635년, 같은 페이지의 시대 칸이 1636년이다. 대적광전 복원은 1990년과 1992년 두 가지가 있다. 미륵불상은 화재가 1934년인지 1935년인지, 김복진이 다시 만든 해가 1936년인지 1938년인지 출처마다 다르다.

[2] 천지개벽경 7편 3장 10절은 미륵전에 ‘삼십 년’ 머물렀다고 적는다. 동곡비서에는 ‘금산사 삼층전에 삼일유련’이라고 적은 구절과 ‘삼십년을 지나면서’라고 적은 구절이 함께 있다. 이 글은 천지개벽경을 따랐다.

[3] 동곡비서는 장·절 구분이 없어 책 이름만 적었다.

출처

천지개벽경 4편 5장 20·21절, 5편 5장 42절, 7편 3장 10절, 8편 3장 29절, 9편 9장 14절. 동곡비서(장·절 없음). 화은당실기 4장 14절, 7장 10절.

jsbooks 서재 『천지개벽경』

국가유산청 「김제 금산사 미륵전」

국가유산청 「김제 금산사 일원」

국가유산청 「김제 금산사 노주」

국가유산청 「김제 금산사 석련대」

국가유산청 「김제 금산사 혜덕왕사탑비」

국가유산청 「김제 금산사 오층석탑」

국가유산청 「김제 금산사 금강계단」

국가유산청 「김제 금산사 육각 다층석탑」

국가유산청 「김제 금산사 당간지주」

국가유산청 「김제 금산사 심원암 삼층석탑」

국가유산청 「김제 금산사 대장전」

국가유산청 「김제 금산사 석등」

국가유산청 「김제 금산사 석고미륵여래입상」

금산사 「창건과 역사」

금산사 「문화유산」

금산사 「오시는 길」

한국민족문화대백과사전 「금산사」

한국민족문화대백과사전 「금산사 미륵전」

한국민족문화대백과사전 「견훤」');
-- geumsansa.body_html: 8063자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('geumsansa.body_html', '<section class="blk blk-text" id="b-ytsxopfyb"><p>백제 때 처음 세웠다고 전하며, 신라 진표율사가 크게 일으킨 미륵신앙의 중심 사찰이다. 3층 목조 건물인 미륵전(국보)을 비롯해 여러 보물이 있다.</p></section>
<h3 class="blk blk-heading" id="b-v2g012">연혁</h3>
<section class="blk blk-text" id="b-v2g013"><p>599년 또는 600년 — 백제 때 처음 세웠다고 전한다. 금산사 공식 사이트는 법왕 원년(599), 국가유산청은 법왕 2년(600)으로 적는다.<br>766년(신라 혜공왕 2) — 진표율사가 다시 크게 지었다(국가유산청. 한국민족문화대백과사전은 762~766년). 이 무렵부터 미륵신앙 도량의 성격이 굳어졌다.<br>935년 — 후백제 견훤이 아들 신검에 의해 금산사에 갇혔다(한국민족문화대백과사전).<br>고려 — 혜덕왕사가 절을 다시 지었고, 법상종 불서를 펴내고 퍼뜨리는 데 힘썼다(국가유산청 사적 해설).<br>정유재란 — 절이 불탔다(한국민족문화대백과사전은 1598년). 임진왜란 때에는 호국사찰 역할을 했다.<a class="fn-ref" href="#fn-1" data-note="1"><sup>[1]</sup></a><br>1635년(인조 13) — 수문대사가 미륵전을 다시 지었다(금산사, 국가유산청).<br>1934년 무렵 — 미륵전 본존불이 불에 탔다. 조각가 김복진이 석고로 다시 만들었다(출처에 따라 1936년 또는 1938년).<br>1962년 12월 20일 — 미륵전이 국보로 지정됐다.<br>1963년 1월 21일 — 석조유물 8건이 보물로 지정됐다.<br>1986년 12월 — 대적광전이 불탔다. 1987년 보물 지정이 해제됐고, 그 뒤 다시 지었다(1990년 또는 1992년).<br>2008년 12월 18일 — 절 일대가 사적 「김제 금산사 일원」으로 지정됐다.</p></section>
<h3 class="blk blk-heading" id="b-v2g014">볼거리</h3>
<section class="blk blk-text" id="b-v2g015"><p>국보 「김제 금산사 미륵전」(옛 제62호) — 겉은 3층이고 안은 하나로 트인 통층이다. 1층에 ‘대자보전’, 2층에 ‘용화지회’, 3층에 ‘미륵전’ 현판이 걸려 있다. 본존 미륵불은 높이 11.82m, 협시불은 8.79m다(금산사). 불상 받침은 한국민족문화대백과사전이 ‘철수미좌’, 금산사가 ‘청동대좌’라고 부르며, 오래 닳아 솥 모양이 됐다는 해설도 있다.</p><p>보물 8건(1963년 지정, 옛 제22~29호) — 노주, 석련대, 혜덕왕사탑비, 오층석탑, 금강계단, 육각 다층석탑, 당간지주, 심원암 삼층석탑. 공식 명칭은 모두 앞에 ‘김제 금산사’가 붙는다.</p><p>보물 2건(1985년 지정, 옛 제827·828호) — 대장전, 석등.</p><p>국가등록문화유산 「김제 금산사 석고미륵여래입상」(2014년) — 김복진이 석고로 만든 미륵전 본존불로, 근대 조각사의 대표작으로 평가된다.</p></section>
<h3 class="blk blk-heading" id="b-v2g016">상제님과 법종교</h3>
<section class="blk blk-text" id="b-v2g017"><p>법종교 경전에서 금산사는 상제님이 인간 세상에 오기 전 머무셨다는 곳이다.</p><p>상제님은 하늘에서 천계탑에 내려와 천하를 두루 살피다가 동토에 인연이 있어 금산사 미륵전에 삼십 년 동안 머물렀다고 말씀하셨다(천지개벽경 7편 3장 10절).<a class="fn-ref" href="#fn-2" data-note="2"><sup>[2]</sup></a></p><p>“나를 보고 싶은 사람은 금산사 미륵불을 보라” 하셨다(4편 5장 20절). 금산사 미륵불은 구슬을 손바닥에 들었지만 당신은 세상에 오면서 그것을 삼켰다며 아랫입술 안의 붉은 점을 보여 주셨다(4편 5장 21절).</p><p>“때가 오면 금산사에 사람들이 산과 바다를 이루리라”(5편 5장 42절), “금산사는 이제부터 미륵도장이 되노라”(8편 3장 29절) 하셨다. 구릿골에 계실 때에는 “내가 앞으로 금산사에 있으리니, 너희들은 나를 보려거든 그 절로 오라” 하셨다(9편 9장 14절). 동곡비서에는 금산사 안골을 가리키며 “이곳이 나의 기지라” 하신 대목이 있다.<a class="fn-ref" href="#fn-3" data-note="3"><sup>[3]</sup></a></p><p>교단사에도 금산사가 나온다. 화은당 선사는 성부님의 지시로 고향 객망리를 찾아 성묘한 뒤, 돌아오는 길에 금산사 미륵존불전에 참배했다(화은당실기 4장 14절). 본부 삼청전에 열석 자 미륵불상을 모신 것은 “나는 미륵이노라” 하신 말씀을 이루기 위한 것이었다고 적는다(7장 10절).</p></section>
<h3 class="blk blk-heading" id="b-v2g018">찾아가는 길</h3>
<section class="blk blk-text" id="b-v2g019"><p>주소 — 전북 김제시 금산면 모악15길 1(금산리)<br>대중교통(금산사 안내) — 전주에서 79번 버스(전주역에서 약 1시간), 김제에서 5번 버스(김제역에서 약 40분)<br>자동차 — 호남고속도로 금산사IC에서 약 5km</p></section>
<h3 class="blk blk-heading" id="b-v2n038">주석</h3>
<section class="blk blk-text" id="b-v2n039"><p class="fn-note" id="fn-1">[1] 금산사 연도는 출처마다 다르다. 정유재란 때 불탄 해는 한국민족문화대백과사전이 1598년으로 적으며, 1597년이라고 적은 공식 출처는 찾지 못했다. 미륵전 중건은 국가유산청 해설이 1635년, 같은 페이지의 시대 칸이 1636년이다. 대적광전 복원은 1990년과 1992년 두 가지가 있다. 미륵불상은 화재가 1934년인지 1935년인지, 김복진이 다시 만든 해가 1936년인지 1938년인지 출처마다 다르다.</p><p class="fn-note" id="fn-2">[2] 천지개벽경 7편 3장 10절은 미륵전에 ‘삼십 년’ 머물렀다고 적는다. 동곡비서에는 ‘금산사 삼층전에 삼일유련’이라고 적은 구절과 ‘삼십년을 지나면서’라고 적은 구절이 함께 있다. 이 글은 천지개벽경을 따랐다.</p><p class="fn-note" id="fn-3">[3] 동곡비서는 장·절 구분이 없어 책 이름만 적었다.</p></section>
<h3 class="blk blk-heading" id="b-v2r040">출처</h3>
<section class="blk blk-text" id="b-v2r045"><p>천지개벽경 4편 5장 20·21절, 5편 5장 42절, 7편 3장 10절, 8편 3장 29절, 9편 9장 14절. 동곡비서(장·절 없음). 화은당실기 4장 14절, 7장 10절.</p></section>
<p class="blk blk-link" id="b-v2r046"><a class="ext-link" href="https://jsbooks.wiki/library/cheonjigaebyeokgyeong/" target="_blank" rel="noopener nofollow">jsbooks 서재 『천지개벽경』 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r047"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1113500620000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 미륵전」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r048"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1333504960000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 일원」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r049"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500220000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 노주」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r050"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500230000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 석련대」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r051"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500240000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 혜덕왕사탑비」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r052"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500250000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 오층석탑」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r053"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500260000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 금강계단」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r054"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500270000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 육각 다층석탑」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r055"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500280000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 당간지주」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r056"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500290000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 심원암 삼층석탑」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r057"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123508270000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 대장전」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r058"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123508280000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 석등」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r059"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=4413506190000" target="_blank" rel="noopener nofollow">국가유산청 「김제 금산사 석고미륵여래입상」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r060"><a class="ext-link" href="https://www.geumsansa.org/37" target="_blank" rel="noopener nofollow">금산사 「창건과 역사」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r061"><a class="ext-link" href="https://www.geumsansa.org/38" target="_blank" rel="noopener nofollow">금산사 「문화유산」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r062"><a class="ext-link" href="https://www.geumsansa.org/39" target="_blank" rel="noopener nofollow">금산사 「오시는 길」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r063"><a class="ext-link" href="https://encykorea.aks.ac.kr/Article/E0007797" target="_blank" rel="noopener nofollow">한국민족문화대백과사전 「금산사」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r064"><a class="ext-link" href="https://encykorea.aks.ac.kr/Article/E0007804" target="_blank" rel="noopener nofollow">한국민족문화대백과사전 「금산사 미륵전」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r065"><a class="ext-link" href="https://encykorea.aks.ac.kr/Article/E0032617" target="_blank" rel="noopener nofollow">한국민족문화대백과사전 「견훤」 <span aria-hidden="true">↗</span></a></p>');
-- geumsansa.body_blocks: 5592자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('geumsansa.body_blocks', '[{"id":"ytsxopfyb","type":"text","text":"백제 때 처음 세웠다고 전하며, 신라 진표율사가 크게 일으킨 미륵신앙의 중심 사찰이다. 3층 목조 건물인 미륵전(국보)을 비롯해 여러 보물이 있다."},{"id":"v2g012","type":"heading","text":"연혁"},{"id":"v2g013","type":"text","text":"599년 또는 600년 — 백제 때 처음 세웠다고 전한다. 금산사 공식 사이트는 법왕 원년(599), 국가유산청은 법왕 2년(600)으로 적는다.\n766년(신라 혜공왕 2) — 진표율사가 다시 크게 지었다(국가유산청. 한국민족문화대백과사전은 762~766년). 이 무렵부터 미륵신앙 도량의 성격이 굳어졌다.\n935년 — 후백제 견훤이 아들 신검에 의해 금산사에 갇혔다(한국민족문화대백과사전).\n고려 — 혜덕왕사가 절을 다시 지었고, 법상종 불서를 펴내고 퍼뜨리는 데 힘썼다(국가유산청 사적 해설).\n정유재란 — 절이 불탔다(한국민족문화대백과사전은 1598년). 임진왜란 때에는 호국사찰 역할을 했다.[1]\n1635년(인조 13) — 수문대사가 미륵전을 다시 지었다(금산사, 국가유산청).\n1934년 무렵 — 미륵전 본존불이 불에 탔다. 조각가 김복진이 석고로 다시 만들었다(출처에 따라 1936년 또는 1938년).\n1962년 12월 20일 — 미륵전이 국보로 지정됐다.\n1963년 1월 21일 — 석조유물 8건이 보물로 지정됐다.\n1986년 12월 — 대적광전이 불탔다. 1987년 보물 지정이 해제됐고, 그 뒤 다시 지었다(1990년 또는 1992년).\n2008년 12월 18일 — 절 일대가 사적 「김제 금산사 일원」으로 지정됐다."},{"id":"v2g014","type":"heading","text":"볼거리"},{"id":"v2g015","type":"text","text":"국보 「김제 금산사 미륵전」(옛 제62호) — 겉은 3층이고 안은 하나로 트인 통층이다. 1층에 ‘대자보전’, 2층에 ‘용화지회’, 3층에 ‘미륵전’ 현판이 걸려 있다. 본존 미륵불은 높이 11.82m, 협시불은 8.79m다(금산사). 불상 받침은 한국민족문화대백과사전이 ‘철수미좌’, 금산사가 ‘청동대좌’라고 부르며, 오래 닳아 솥 모양이 됐다는 해설도 있다.\n\n보물 8건(1963년 지정, 옛 제22~29호) — 노주, 석련대, 혜덕왕사탑비, 오층석탑, 금강계단, 육각 다층석탑, 당간지주, 심원암 삼층석탑. 공식 명칭은 모두 앞에 ‘김제 금산사’가 붙는다.\n\n보물 2건(1985년 지정, 옛 제827·828호) — 대장전, 석등.\n\n국가등록문화유산 「김제 금산사 석고미륵여래입상」(2014년) — 김복진이 석고로 만든 미륵전 본존불로, 근대 조각사의 대표작으로 평가된다."},{"id":"v2g016","type":"heading","text":"상제님과 법종교"},{"id":"v2g017","type":"text","text":"법종교 경전에서 금산사는 상제님이 인간 세상에 오기 전 머무셨다는 곳이다.\n\n상제님은 하늘에서 천계탑에 내려와 천하를 두루 살피다가 동토에 인연이 있어 금산사 미륵전에 삼십 년 동안 머물렀다고 말씀하셨다(천지개벽경 7편 3장 10절).[2]\n\n“나를 보고 싶은 사람은 금산사 미륵불을 보라” 하셨다(4편 5장 20절). 금산사 미륵불은 구슬을 손바닥에 들었지만 당신은 세상에 오면서 그것을 삼켰다며 아랫입술 안의 붉은 점을 보여 주셨다(4편 5장 21절).\n\n“때가 오면 금산사에 사람들이 산과 바다를 이루리라”(5편 5장 42절), “금산사는 이제부터 미륵도장이 되노라”(8편 3장 29절) 하셨다. 구릿골에 계실 때에는 “내가 앞으로 금산사에 있으리니, 너희들은 나를 보려거든 그 절로 오라” 하셨다(9편 9장 14절). 동곡비서에는 금산사 안골을 가리키며 “이곳이 나의 기지라” 하신 대목이 있다.[3]\n\n교단사에도 금산사가 나온다. 화은당 선사는 성부님의 지시로 고향 객망리를 찾아 성묘한 뒤, 돌아오는 길에 금산사 미륵존불전에 참배했다(화은당실기 4장 14절). 본부 삼청전에 열석 자 미륵불상을 모신 것은 “나는 미륵이노라” 하신 말씀을 이루기 위한 것이었다고 적는다(7장 10절)."},{"id":"v2g018","type":"heading","text":"찾아가는 길"},{"id":"v2g019","type":"text","text":"주소 — 전북 김제시 금산면 모악15길 1(금산리)\n대중교통(금산사 안내) — 전주에서 79번 버스(전주역에서 약 1시간), 김제에서 5번 버스(김제역에서 약 40분)\n자동차 — 호남고속도로 금산사IC에서 약 5km"},{"id":"v2n038","type":"heading","text":"주석"},{"id":"v2n039","type":"text","text":"[1] 금산사 연도는 출처마다 다르다. 정유재란 때 불탄 해는 한국민족문화대백과사전이 1598년으로 적으며, 1597년이라고 적은 공식 출처는 찾지 못했다. 미륵전 중건은 국가유산청 해설이 1635년, 같은 페이지의 시대 칸이 1636년이다. 대적광전 복원은 1990년과 1992년 두 가지가 있다. 미륵불상은 화재가 1934년인지 1935년인지, 김복진이 다시 만든 해가 1936년인지 1938년인지 출처마다 다르다.\n\n[2] 천지개벽경 7편 3장 10절은 미륵전에 ‘삼십 년’ 머물렀다고 적는다. 동곡비서에는 ‘금산사 삼층전에 삼일유련’이라고 적은 구절과 ‘삼십년을 지나면서’라고 적은 구절이 함께 있다. 이 글은 천지개벽경을 따랐다.\n\n[3] 동곡비서는 장·절 구분이 없어 책 이름만 적었다."},{"id":"v2r040","type":"heading","text":"출처"},{"id":"v2r045","type":"text","text":"천지개벽경 4편 5장 20·21절, 5편 5장 42절, 7편 3장 10절, 8편 3장 29절, 9편 9장 14절. 동곡비서(장·절 없음). 화은당실기 4장 14절, 7장 10절."},{"id":"v2r046","type":"link","url":"https://jsbooks.wiki/library/cheonjigaebyeokgyeong/","label":"jsbooks 서재 『천지개벽경』"},{"id":"v2r047","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1113500620000","label":"국가유산청 「김제 금산사 미륵전」"},{"id":"v2r048","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1333504960000","label":"국가유산청 「김제 금산사 일원」"},{"id":"v2r049","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500220000","label":"국가유산청 「김제 금산사 노주」"},{"id":"v2r050","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500230000","label":"국가유산청 「김제 금산사 석련대」"},{"id":"v2r051","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500240000","label":"국가유산청 「김제 금산사 혜덕왕사탑비」"},{"id":"v2r052","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500250000","label":"국가유산청 「김제 금산사 오층석탑」"},{"id":"v2r053","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500260000","label":"국가유산청 「김제 금산사 금강계단」"},{"id":"v2r054","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500270000","label":"국가유산청 「김제 금산사 육각 다층석탑」"},{"id":"v2r055","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500280000","label":"국가유산청 「김제 금산사 당간지주」"},{"id":"v2r056","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123500290000","label":"국가유산청 「김제 금산사 심원암 삼층석탑」"},{"id":"v2r057","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123508270000","label":"국가유산청 「김제 금산사 대장전」"},{"id":"v2r058","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=1123508280000","label":"국가유산청 「김제 금산사 석등」"},{"id":"v2r059","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=4413506190000","label":"국가유산청 「김제 금산사 석고미륵여래입상」"},{"id":"v2r060","type":"link","url":"https://www.geumsansa.org/37","label":"금산사 「창건과 역사」"},{"id":"v2r061","type":"link","url":"https://www.geumsansa.org/38","label":"금산사 「문화유산」"},{"id":"v2r062","type":"link","url":"https://www.geumsansa.org/39","label":"금산사 「오시는 길」"},{"id":"v2r063","type":"link","url":"https://encykorea.aks.ac.kr/Article/E0007797","label":"한국민족문화대백과사전 「금산사」"},{"id":"v2r064","type":"link","url":"https://encykorea.aks.ac.kr/Article/E0007804","label":"한국민족문화대백과사전 「금산사 미륵전」"},{"id":"v2r065","type":"link","url":"https://encykorea.aks.ac.kr/Article/E0032617","label":"한국민족문화대백과사전 「견훤」"}]');
-- geumsan-church.body_md: 1475자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('geumsan-church.body_md', '1905년 무렵 시작된 교회로, 1908년 미국 선교사 테이트(L. B. Tate)가 지금 자리에 한옥 예배당을 지었다. 남북 5칸에 동쪽으로 2칸을 붙인 ‘ㄱ자’ 모양으로, 두 날개가 만나는 곳에 강단을 두고 남녀 자리를 나누었다. 전북 문화재자료 제136호.

연혁

1904년 또는 1905년 — 교회가 시작됐다. 디지털김제문화대전 「금산교회」 항목은 1905년 미국 남장로교 선교사 테이트(L. B. Tate, 한국명 최의덕)가 조덕삼·이자익·박희서를 전도했다고 적는다. 첫 예배는 조덕삼의 집 사랑채에서 드렸다. 같은 책의 다른 항목은 1904년 설립으로 적는다.
1905년 — 첫 예배당을 5칸으로 지었다(국가유산청, 조선예수교장로회 사기 인용).
1908년 — 지금 자리로 옮겨 ‘ㄱ자’ 예배당을 지었다(국가유산청). 헌당일은 4월 4일 또는 3월로 출처마다 다르다.
1908년 장로 선거 — 교회 설립에 힘쓴 지주 조덕삼이 아니라 그의 마부였던 이자익이 먼저 장로로 뽑혔다. 조덕삼은 이를 받아들이고 이자익의 공부를 뒷바라지했다고 전한다. 이자익은 1915년 목사 안수를 받았고, 뒤에 장로교 총회장을 세 차례 맡았다(한국민족문화대백과사전 「이자익」).
1940년대 — 예배당 안에서 남녀 자리를 가르던 휘장을 걷었다(디지털김제문화대전).
1988년 — 옛 예배당 옆에 새 본당과 사택을 지었다.
1997년 7월 18일 — 전라북도 문화재자료(옛 제136호)로 지정됐다. 지금 종목은 전북특별자치도 문화유산자료다.

볼거리

옛 예배당 「금산교회」(국가유산청 지정 명칭) — 남북으로 5칸을 놓고 동쪽으로 2칸을 붙인 ‘뒤집힌 ㄱ자’ 모양이고, 안은 통칸이다. 국가유산청은 두 날개가 만나는 곳에 강단을 두고 남쪽 날개를 남자석, 동쪽 날개를 여자석으로 나눴다고 설명한다.[1] 남녀를 구분하던 전통 사회에서 남녀가 나뉘어 예배드리게 한 방식으로, 한옥 구조와 서양식 교회의 쓰임을 합친 초기 교회 건축의 토착화 사례로 평가된다.

한국민족문화대백과사전은 강단이 신도석보다 2단 높고, 남녀 출입문을 따로 두었다고 적는다.

상량문 — 종도리 밑에 남아 있다. 남쪽은 한자, 동쪽은 한글로 썼다(한국민족문화대백과사전). 상량문의 내용은 (미확인).

상제님과 법종교

금산교회와 증산상제님·법종교 사이에 직접 관련된 기록은 찾지 못했다. 이 글에서는 같은 모악산 자락의 이웃 성지로 소개한다. 금산사·영대·수류성당과 함께 김제 4대 종교 순례길로 이어진다.

찾아가는 길

주소 — 전북 김제시 금산면 모악로 407(금산리 290-1)
영대에서 금산사 쪽으로 약 1.4km 떨어져 있다.
대중교통 — (미확인)

주석

[1] 금산교회 강단 위치 — 국가유산청은 두 날개가 만나는 곳이라고 적고, 디지털김제문화대전은 북서쪽 모서리라고 적는다.

출처

국가유산청 「금산교회」

한국민족문화대백과사전 「금산교회」

한국민족문화대백과사전 「이자익」

디지털김제문화대전 「금산교회」

디지털김제문화대전 초창기 기독교 관련 항목');
-- geumsan-church.body_html: 3291자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('geumsan-church.body_html', '<section class="blk blk-text" id="b-75d7ebbob"><p>1905년 무렵 시작된 교회로, 1908년 미국 선교사 테이트(L. B. Tate)가 지금 자리에 한옥 예배당을 지었다. 남북 5칸에 동쪽으로 2칸을 붙인 ‘ㄱ자’ 모양으로, 두 날개가 만나는 곳에 강단을 두고 남녀 자리를 나누었다. 전북 문화재자료 제136호.</p></section>
<h3 class="blk blk-heading" id="b-v2c021">연혁</h3>
<section class="blk blk-text" id="b-v2c022"><p>1904년 또는 1905년 — 교회가 시작됐다. 디지털김제문화대전 「금산교회」 항목은 1905년 미국 남장로교 선교사 테이트(L. B. Tate, 한국명 최의덕)가 조덕삼·이자익·박희서를 전도했다고 적는다. 첫 예배는 조덕삼의 집 사랑채에서 드렸다. 같은 책의 다른 항목은 1904년 설립으로 적는다.<br>1905년 — 첫 예배당을 5칸으로 지었다(국가유산청, 조선예수교장로회 사기 인용).<br>1908년 — 지금 자리로 옮겨 ‘ㄱ자’ 예배당을 지었다(국가유산청). 헌당일은 4월 4일 또는 3월로 출처마다 다르다.<br>1908년 장로 선거 — 교회 설립에 힘쓴 지주 조덕삼이 아니라 그의 마부였던 이자익이 먼저 장로로 뽑혔다. 조덕삼은 이를 받아들이고 이자익의 공부를 뒷바라지했다고 전한다. 이자익은 1915년 목사 안수를 받았고, 뒤에 장로교 총회장을 세 차례 맡았다(한국민족문화대백과사전 「이자익」).<br>1940년대 — 예배당 안에서 남녀 자리를 가르던 휘장을 걷었다(디지털김제문화대전).<br>1988년 — 옛 예배당 옆에 새 본당과 사택을 지었다.<br>1997년 7월 18일 — 전라북도 문화재자료(옛 제136호)로 지정됐다. 지금 종목은 전북특별자치도 문화유산자료다.</p></section>
<h3 class="blk blk-heading" id="b-v2c023">볼거리</h3>
<section class="blk blk-text" id="b-v2c024"><p>옛 예배당 「금산교회」(국가유산청 지정 명칭) — 남북으로 5칸을 놓고 동쪽으로 2칸을 붙인 ‘뒤집힌 ㄱ자’ 모양이고, 안은 통칸이다. 국가유산청은 두 날개가 만나는 곳에 강단을 두고 남쪽 날개를 남자석, 동쪽 날개를 여자석으로 나눴다고 설명한다.<a class="fn-ref" href="#fn-1" data-note="1"><sup>[1]</sup></a> 남녀를 구분하던 전통 사회에서 남녀가 나뉘어 예배드리게 한 방식으로, 한옥 구조와 서양식 교회의 쓰임을 합친 초기 교회 건축의 토착화 사례로 평가된다.</p><p>한국민족문화대백과사전은 강단이 신도석보다 2단 높고, 남녀 출입문을 따로 두었다고 적는다.</p><p>상량문 — 종도리 밑에 남아 있다. 남쪽은 한자, 동쪽은 한글로 썼다(한국민족문화대백과사전). 상량문의 내용은 (미확인).</p></section>
<h3 class="blk blk-heading" id="b-v2c025">상제님과 법종교</h3>
<section class="blk blk-text" id="b-v2c026"><p>금산교회와 증산상제님·법종교 사이에 직접 관련된 기록은 찾지 못했다. 이 글에서는 같은 모악산 자락의 이웃 성지로 소개한다. 금산사·영대·수류성당과 함께 김제 4대 종교 순례길로 이어진다.</p></section>
<h3 class="blk blk-heading" id="b-v2c027">찾아가는 길</h3>
<section class="blk blk-text" id="b-v2c028"><p>주소 — 전북 김제시 금산면 모악로 407(금산리 290-1)<br>영대에서 금산사 쪽으로 약 1.4km 떨어져 있다.<br>대중교통 — (미확인)</p></section>
<h3 class="blk blk-heading" id="b-v2n038">주석</h3>
<section class="blk blk-text" id="b-v2n039"><p class="fn-note" id="fn-1">[1] 금산교회 강단 위치 — 국가유산청은 두 날개가 만나는 곳이라고 적고, 디지털김제문화대전은 북서쪽 모서리라고 적는다.</p></section>
<h3 class="blk blk-heading" id="b-v2r040">출처</h3>
<p class="blk blk-link" id="b-v2r067"><a class="ext-link" href="https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=3413501360000&amp;ccbaKdcd=31&amp;ccbaAsno=01360000&amp;ccbaCtcd=35" target="_blank" rel="noopener nofollow">국가유산청 「금산교회」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r068"><a class="ext-link" href="https://encykorea.aks.ac.kr/Article/E0007787" target="_blank" rel="noopener nofollow">한국민족문화대백과사전 「금산교회」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r069"><a class="ext-link" href="https://encykorea.aks.ac.kr/Article/E0076679" target="_blank" rel="noopener nofollow">한국민족문화대백과사전 「이자익」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r070"><a class="ext-link" href="https://gimje.grandculture.net/gimje/toc/GC02601783" target="_blank" rel="noopener nofollow">디지털김제문화대전 「금산교회」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r071"><a class="ext-link" href="https://gimje.grandculture.net/gimje/toc/GC02600003" target="_blank" rel="noopener nofollow">디지털김제문화대전 초창기 기독교 관련 항목 <span aria-hidden="true">↗</span></a></p>');
-- geumsan-church.body_blocks: 2516자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('geumsan-church.body_blocks', '[{"id":"75d7ebbob","type":"text","text":"1905년 무렵 시작된 교회로, 1908년 미국 선교사 테이트(L. B. Tate)가 지금 자리에 한옥 예배당을 지었다. 남북 5칸에 동쪽으로 2칸을 붙인 ‘ㄱ자’ 모양으로, 두 날개가 만나는 곳에 강단을 두고 남녀 자리를 나누었다. 전북 문화재자료 제136호."},{"id":"v2c021","type":"heading","text":"연혁"},{"id":"v2c022","type":"text","text":"1904년 또는 1905년 — 교회가 시작됐다. 디지털김제문화대전 「금산교회」 항목은 1905년 미국 남장로교 선교사 테이트(L. B. Tate, 한국명 최의덕)가 조덕삼·이자익·박희서를 전도했다고 적는다. 첫 예배는 조덕삼의 집 사랑채에서 드렸다. 같은 책의 다른 항목은 1904년 설립으로 적는다.\n1905년 — 첫 예배당을 5칸으로 지었다(국가유산청, 조선예수교장로회 사기 인용).\n1908년 — 지금 자리로 옮겨 ‘ㄱ자’ 예배당을 지었다(국가유산청). 헌당일은 4월 4일 또는 3월로 출처마다 다르다.\n1908년 장로 선거 — 교회 설립에 힘쓴 지주 조덕삼이 아니라 그의 마부였던 이자익이 먼저 장로로 뽑혔다. 조덕삼은 이를 받아들이고 이자익의 공부를 뒷바라지했다고 전한다. 이자익은 1915년 목사 안수를 받았고, 뒤에 장로교 총회장을 세 차례 맡았다(한국민족문화대백과사전 「이자익」).\n1940년대 — 예배당 안에서 남녀 자리를 가르던 휘장을 걷었다(디지털김제문화대전).\n1988년 — 옛 예배당 옆에 새 본당과 사택을 지었다.\n1997년 7월 18일 — 전라북도 문화재자료(옛 제136호)로 지정됐다. 지금 종목은 전북특별자치도 문화유산자료다."},{"id":"v2c023","type":"heading","text":"볼거리"},{"id":"v2c024","type":"text","text":"옛 예배당 「금산교회」(국가유산청 지정 명칭) — 남북으로 5칸을 놓고 동쪽으로 2칸을 붙인 ‘뒤집힌 ㄱ자’ 모양이고, 안은 통칸이다. 국가유산청은 두 날개가 만나는 곳에 강단을 두고 남쪽 날개를 남자석, 동쪽 날개를 여자석으로 나눴다고 설명한다.[1] 남녀를 구분하던 전통 사회에서 남녀가 나뉘어 예배드리게 한 방식으로, 한옥 구조와 서양식 교회의 쓰임을 합친 초기 교회 건축의 토착화 사례로 평가된다.\n\n한국민족문화대백과사전은 강단이 신도석보다 2단 높고, 남녀 출입문을 따로 두었다고 적는다.\n\n상량문 — 종도리 밑에 남아 있다. 남쪽은 한자, 동쪽은 한글로 썼다(한국민족문화대백과사전). 상량문의 내용은 (미확인)."},{"id":"v2c025","type":"heading","text":"상제님과 법종교"},{"id":"v2c026","type":"text","text":"금산교회와 증산상제님·법종교 사이에 직접 관련된 기록은 찾지 못했다. 이 글에서는 같은 모악산 자락의 이웃 성지로 소개한다. 금산사·영대·수류성당과 함께 김제 4대 종교 순례길로 이어진다."},{"id":"v2c027","type":"heading","text":"찾아가는 길"},{"id":"v2c028","type":"text","text":"주소 — 전북 김제시 금산면 모악로 407(금산리 290-1)\n영대에서 금산사 쪽으로 약 1.4km 떨어져 있다.\n대중교통 — (미확인)"},{"id":"v2n038","type":"heading","text":"주석"},{"id":"v2n039","type":"text","text":"[1] 금산교회 강단 위치 — 국가유산청은 두 날개가 만나는 곳이라고 적고, 디지털김제문화대전은 북서쪽 모서리라고 적는다."},{"id":"v2r040","type":"heading","text":"출처"},{"id":"v2r067","type":"link","url":"https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=3413501360000&ccbaKdcd=31&ccbaAsno=01360000&ccbaCtcd=35","label":"국가유산청 「금산교회」"},{"id":"v2r068","type":"link","url":"https://encykorea.aks.ac.kr/Article/E0007787","label":"한국민족문화대백과사전 「금산교회」"},{"id":"v2r069","type":"link","url":"https://encykorea.aks.ac.kr/Article/E0076679","label":"한국민족문화대백과사전 「이자익」"},{"id":"v2r070","type":"link","url":"https://gimje.grandculture.net/gimje/toc/GC02601783","label":"디지털김제문화대전 「금산교회」"},{"id":"v2r071","type":"link","url":"https://gimje.grandculture.net/gimje/toc/GC02600003","label":"디지털김제문화대전 초창기 기독교 관련 항목"}]');
-- suryu-cathedral.body_md: 1637자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('suryu-cathedral.body_md', '박해를 피한 신자들이 모여 살던 교우촌에서 시작된 성당으로 130여 년의 역사를 지닌다. 옛 목조 성당은 한국전쟁 때 불에 탔고, 지금 건물은 1959년 신자들이 다시 지었다. 2021년 전북 문화재자료(제196호)로 지정되었다.

연혁

1882년 가을 — 리우빌(류달영) 신부가 배재공소를 세웠다(디지털김제문화대전).
1889년 — 베르모렐(장약슬) 신부가 배재에 머물면서 본당이 됐다(디지털김제문화대전, 전주교구. 한국민족문화대백과사전은 1889년 5월). 같은 해 수류공소도 세워졌다.
1895년 10월 — 라크루(구마슬) 신부가 수류의 재실을 사서 본당을 배재에서 수류로 옮겼다.
1907년 — 48칸 목조 성당을 새로 지었다(국가유산청. 디지털김제문화대전 한 항목은 1906년). 국가유산청은 이 성당을 완주의 되재성당·화산성당과 함께 호남의 3대 성당으로 꼽는다.
1950년 9월 24일 — 한국전쟁 중 인민군이 성당을 불태웠고 신자 50여 명이 희생됐다(전주교구). 이때 수류로 피신해 있던 교구장과 신부·수녀들이 끌려갔고, 교구청 문서는 항아리에 담아 땅에 묻어 지켜 냈다.
1959년 — 신자들이 직접 벽돌을 만들어 성당과 사제관·수녀원을 다시 지었다(전주교구).
1960~1961년 무렵 — 본당을 원평으로 옮겼다(출처에 따라 1960년 또는 1961년). 1966년 4월 수류로 돌아왔다.
1980년 6월 — 사제관을 새로 지었다.
2021년 4월 9일 — 성당 터 일대가 전라북도 문화재자료(옛 제196호) 「수류성당지」로 지정됐다. 지금 종목은 문화유산자료다.[1]

볼거리

성당 — 1959년에 지은 벽돌조 성당이다. 국가유산청은 수류성당지를 신부와 수도자를 많이 배출한 곳으로 설명하고, 전주 전동 본당과 함께 전라도에서 가장 오래된 역사를 지녔으며 가까이에 교우촌이 이어져 온 곳이라고 적는다. 지정 면적은 1필지 5,332㎡다.

종탑 — 전북일보는 1890년대에 지은 종탑이 남아 있다고 적었다. 다른 출처로는 (미확인).

영화 촬영지 — 2003년 영화 〈보리울의 여름〉을 이곳에서 찍었다(전북일보, 경향신문).

상제님과 법종교

수류성당과 증산상제님·법종교 사이에 직접 관련된 기록은 찾지 못했다. 이 글에서는 같은 금산면의 이웃 성지로 소개한다.

참고로 동곡비서에는 금산사의 옛 소재지를 ‘금구 수류면’으로 적은 구절이 있다. 이는 옛 행정구역 이름일 뿐이며 성당과의 관계를 뜻하지 않는다.

찾아가는 길

주소 — 전북 김제시 금산면 수류로 643(화율리)
금산사에서 남쪽으로 약 4km 떨어져 있다.
대중교통 — (미확인)

주석

[1] 국가유산청 등록 명칭은 ‘수류성당’이 아니라 ‘수류성당지(水流聖堂址)’(성당 터)다. 종목은 문화유산자료(옛 전북 문화재자료 제196호), 지정일은 2021년 4월 9일이다. 이 글은 장소 이름을 ‘수류성당’으로 적었다. 천주교 전주교구 안내 페이지 한 곳은 종목을 ‘전라북도 기념물’로 적어 국가유산청과 다르다.

출처

국가유산청 「수류성당지」

천주교 전주교구 성지 안내

천주교 전주교구 교구 기사

디지털김제문화대전 수류성당 관련 항목(GC02601297)

디지털김제문화대전 수류성당 관련 항목(GC02600286)

한국민족문화대백과사전 「수류성당」

한국천주교주교회의 성지 목록

전북일보(2021)

경향신문(2012)');
-- suryu-cathedral.body_html: 4265자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('suryu-cathedral.body_html', '<section class="blk blk-text" id="b-bakf7yihb"><p>박해를 피한 신자들이 모여 살던 교우촌에서 시작된 성당으로 130여 년의 역사를 지닌다. 옛 목조 성당은 한국전쟁 때 불에 탔고, 지금 건물은 1959년 신자들이 다시 지었다. 2021년 전북 문화재자료(제196호)로 지정되었다.</p></section>
<h3 class="blk blk-heading" id="b-v2s030">연혁</h3>
<section class="blk blk-text" id="b-v2s031"><p>1882년 가을 — 리우빌(류달영) 신부가 배재공소를 세웠다(디지털김제문화대전).<br>1889년 — 베르모렐(장약슬) 신부가 배재에 머물면서 본당이 됐다(디지털김제문화대전, 전주교구. 한국민족문화대백과사전은 1889년 5월). 같은 해 수류공소도 세워졌다.<br>1895년 10월 — 라크루(구마슬) 신부가 수류의 재실을 사서 본당을 배재에서 수류로 옮겼다.<br>1907년 — 48칸 목조 성당을 새로 지었다(국가유산청. 디지털김제문화대전 한 항목은 1906년). 국가유산청은 이 성당을 완주의 되재성당·화산성당과 함께 호남의 3대 성당으로 꼽는다.<br>1950년 9월 24일 — 한국전쟁 중 인민군이 성당을 불태웠고 신자 50여 명이 희생됐다(전주교구). 이때 수류로 피신해 있던 교구장과 신부·수녀들이 끌려갔고, 교구청 문서는 항아리에 담아 땅에 묻어 지켜 냈다.<br>1959년 — 신자들이 직접 벽돌을 만들어 성당과 사제관·수녀원을 다시 지었다(전주교구).<br>1960~1961년 무렵 — 본당을 원평으로 옮겼다(출처에 따라 1960년 또는 1961년). 1966년 4월 수류로 돌아왔다.<br>1980년 6월 — 사제관을 새로 지었다.<br>2021년 4월 9일 — 성당 터 일대가 전라북도 문화재자료(옛 제196호) 「수류성당지」로 지정됐다. 지금 종목은 문화유산자료다.<a class="fn-ref" href="#fn-1" data-note="1"><sup>[1]</sup></a></p></section>
<h3 class="blk blk-heading" id="b-v2s032">볼거리</h3>
<section class="blk blk-text" id="b-v2s033"><p>성당 — 1959년에 지은 벽돌조 성당이다. 국가유산청은 수류성당지를 신부와 수도자를 많이 배출한 곳으로 설명하고, 전주 전동 본당과 함께 전라도에서 가장 오래된 역사를 지녔으며 가까이에 교우촌이 이어져 온 곳이라고 적는다. 지정 면적은 1필지 5,332㎡다.</p><p>종탑 — 전북일보는 1890년대에 지은 종탑이 남아 있다고 적었다. 다른 출처로는 (미확인).</p><p>영화 촬영지 — 2003년 영화 〈보리울의 여름〉을 이곳에서 찍었다(전북일보, 경향신문).</p></section>
<h3 class="blk blk-heading" id="b-v2s034">상제님과 법종교</h3>
<section class="blk blk-text" id="b-v2s035"><p>수류성당과 증산상제님·법종교 사이에 직접 관련된 기록은 찾지 못했다. 이 글에서는 같은 금산면의 이웃 성지로 소개한다.</p><p>참고로 동곡비서에는 금산사의 옛 소재지를 ‘금구 수류면’으로 적은 구절이 있다. 이는 옛 행정구역 이름일 뿐이며 성당과의 관계를 뜻하지 않는다.</p></section>
<h3 class="blk blk-heading" id="b-v2s036">찾아가는 길</h3>
<section class="blk blk-text" id="b-v2s037"><p>주소 — 전북 김제시 금산면 수류로 643(화율리)<br>금산사에서 남쪽으로 약 4km 떨어져 있다.<br>대중교통 — (미확인)</p></section>
<h3 class="blk blk-heading" id="b-v2n038">주석</h3>
<section class="blk blk-text" id="b-v2n039"><p class="fn-note" id="fn-1">[1] 국가유산청 등록 명칭은 ‘수류성당’이 아니라 ‘수류성당지(水流聖堂址)’(성당 터)다. 종목은 문화유산자료(옛 전북 문화재자료 제196호), 지정일은 2021년 4월 9일이다. 이 글은 장소 이름을 ‘수류성당’으로 적었다. 천주교 전주교구 안내 페이지 한 곳은 종목을 ‘전라북도 기념물’로 적어 국가유산청과 다르다.</p></section>
<h3 class="blk blk-heading" id="b-v2r040">출처</h3>
<p class="blk blk-link" id="b-v2r073"><a class="ext-link" href="https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaKdcd=31&amp;ccbaAsno=0001960000000&amp;ccbaCtcd=35" target="_blank" rel="noopener nofollow">국가유산청 「수류성당지」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r074"><a class="ext-link" href="https://www.jcatholic.or.kr/theme/main/pages/terrasanta19.php" target="_blank" rel="noopener nofollow">천주교 전주교구 성지 안내 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r075"><a class="ext-link" href="https://www.jcatholic.or.kr/bbs/board.php?theme=interbro&amp;bo_table=interbro_special&amp;wr_id=353" target="_blank" rel="noopener nofollow">천주교 전주교구 교구 기사 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r076"><a class="ext-link" href="https://gimje.grandculture.net/gimje/toc/GC02601297" target="_blank" rel="noopener nofollow">디지털김제문화대전 수류성당 관련 항목(GC02601297) <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r077"><a class="ext-link" href="https://gimje.grandculture.net/gimje/toc/GC02600286" target="_blank" rel="noopener nofollow">디지털김제문화대전 수류성당 관련 항목(GC02600286) <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r078"><a class="ext-link" href="https://encykorea.aks.ac.kr/Article/E0076781" target="_blank" rel="noopener nofollow">한국민족문화대백과사전 「수류성당」 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r079"><a class="ext-link" href="https://missa.cbck.or.kr/Shrines" target="_blank" rel="noopener nofollow">한국천주교주교회의 성지 목록 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r080"><a class="ext-link" href="https://www.jjan.kr/article/20210407729875" target="_blank" rel="noopener nofollow">전북일보(2021) <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r081"><a class="ext-link" href="https://www.khan.co.kr/article/201205161940355/amp" target="_blank" rel="noopener nofollow">경향신문(2012) <span aria-hidden="true">↗</span></a></p>');
-- suryu-cathedral.body_blocks: 3083자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('suryu-cathedral.body_blocks', '[{"id":"bakf7yihb","type":"text","text":"박해를 피한 신자들이 모여 살던 교우촌에서 시작된 성당으로 130여 년의 역사를 지닌다. 옛 목조 성당은 한국전쟁 때 불에 탔고, 지금 건물은 1959년 신자들이 다시 지었다. 2021년 전북 문화재자료(제196호)로 지정되었다."},{"id":"v2s030","type":"heading","text":"연혁"},{"id":"v2s031","type":"text","text":"1882년 가을 — 리우빌(류달영) 신부가 배재공소를 세웠다(디지털김제문화대전).\n1889년 — 베르모렐(장약슬) 신부가 배재에 머물면서 본당이 됐다(디지털김제문화대전, 전주교구. 한국민족문화대백과사전은 1889년 5월). 같은 해 수류공소도 세워졌다.\n1895년 10월 — 라크루(구마슬) 신부가 수류의 재실을 사서 본당을 배재에서 수류로 옮겼다.\n1907년 — 48칸 목조 성당을 새로 지었다(국가유산청. 디지털김제문화대전 한 항목은 1906년). 국가유산청은 이 성당을 완주의 되재성당·화산성당과 함께 호남의 3대 성당으로 꼽는다.\n1950년 9월 24일 — 한국전쟁 중 인민군이 성당을 불태웠고 신자 50여 명이 희생됐다(전주교구). 이때 수류로 피신해 있던 교구장과 신부·수녀들이 끌려갔고, 교구청 문서는 항아리에 담아 땅에 묻어 지켜 냈다.\n1959년 — 신자들이 직접 벽돌을 만들어 성당과 사제관·수녀원을 다시 지었다(전주교구).\n1960~1961년 무렵 — 본당을 원평으로 옮겼다(출처에 따라 1960년 또는 1961년). 1966년 4월 수류로 돌아왔다.\n1980년 6월 — 사제관을 새로 지었다.\n2021년 4월 9일 — 성당 터 일대가 전라북도 문화재자료(옛 제196호) 「수류성당지」로 지정됐다. 지금 종목은 문화유산자료다.[1]"},{"id":"v2s032","type":"heading","text":"볼거리"},{"id":"v2s033","type":"text","text":"성당 — 1959년에 지은 벽돌조 성당이다. 국가유산청은 수류성당지를 신부와 수도자를 많이 배출한 곳으로 설명하고, 전주 전동 본당과 함께 전라도에서 가장 오래된 역사를 지녔으며 가까이에 교우촌이 이어져 온 곳이라고 적는다. 지정 면적은 1필지 5,332㎡다.\n\n종탑 — 전북일보는 1890년대에 지은 종탑이 남아 있다고 적었다. 다른 출처로는 (미확인).\n\n영화 촬영지 — 2003년 영화 〈보리울의 여름〉을 이곳에서 찍었다(전북일보, 경향신문)."},{"id":"v2s034","type":"heading","text":"상제님과 법종교"},{"id":"v2s035","type":"text","text":"수류성당과 증산상제님·법종교 사이에 직접 관련된 기록은 찾지 못했다. 이 글에서는 같은 금산면의 이웃 성지로 소개한다.\n\n참고로 동곡비서에는 금산사의 옛 소재지를 ‘금구 수류면’으로 적은 구절이 있다. 이는 옛 행정구역 이름일 뿐이며 성당과의 관계를 뜻하지 않는다."},{"id":"v2s036","type":"heading","text":"찾아가는 길"},{"id":"v2s037","type":"text","text":"주소 — 전북 김제시 금산면 수류로 643(화율리)\n금산사에서 남쪽으로 약 4km 떨어져 있다.\n대중교통 — (미확인)"},{"id":"v2n038","type":"heading","text":"주석"},{"id":"v2n039","type":"text","text":"[1] 국가유산청 등록 명칭은 ‘수류성당’이 아니라 ‘수류성당지(水流聖堂址)’(성당 터)다. 종목은 문화유산자료(옛 전북 문화재자료 제196호), 지정일은 2021년 4월 9일이다. 이 글은 장소 이름을 ‘수류성당’으로 적었다. 천주교 전주교구 안내 페이지 한 곳은 종목을 ‘전라북도 기념물’로 적어 국가유산청과 다르다."},{"id":"v2r040","type":"heading","text":"출처"},{"id":"v2r073","type":"link","url":"https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaKdcd=31&ccbaAsno=0001960000000&ccbaCtcd=35","label":"국가유산청 「수류성당지」"},{"id":"v2r074","type":"link","url":"https://www.jcatholic.or.kr/theme/main/pages/terrasanta19.php","label":"천주교 전주교구 성지 안내"},{"id":"v2r075","type":"link","url":"https://www.jcatholic.or.kr/bbs/board.php?theme=interbro&bo_table=interbro_special&wr_id=353","label":"천주교 전주교구 교구 기사"},{"id":"v2r076","type":"link","url":"https://gimje.grandculture.net/gimje/toc/GC02601297","label":"디지털김제문화대전 수류성당 관련 항목(GC02601297)"},{"id":"v2r077","type":"link","url":"https://gimje.grandculture.net/gimje/toc/GC02600286","label":"디지털김제문화대전 수류성당 관련 항목(GC02600286)"},{"id":"v2r078","type":"link","url":"https://encykorea.aks.ac.kr/Article/E0076781","label":"한국민족문화대백과사전 「수류성당」"},{"id":"v2r079","type":"link","url":"https://missa.cbck.or.kr/Shrines","label":"한국천주교주교회의 성지 목록"},{"id":"v2r080","type":"link","url":"https://www.jjan.kr/article/20210407729875","label":"전북일보(2021)"},{"id":"v2r081","type":"link","url":"https://www.khan.co.kr/article/201205161940355/amp","label":"경향신문(2012)"}]');
-- bonbu.body_md: 2687자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('bonbu.body_md', '1949년 교조 증산상제님과 정씨성모 양위분의 체백을 오리알터에 안장하면서 본부 성지가 되었다. 영대·삼청전·천하전·대령전 등 여러 전각이 함께 있다.

국가등록문화유산

「김제 증산법종교 본부영대와 삼청전」 — 2005년 6월 18일 국가등록문화유산(옛 등록문화재 제185호)으로 등록됐다(국가유산청). 국가유산청은 이곳을 구한말 모악산 일대의 종교 운동과 근대 민족종교의 흐름을 보여 주는 유적지로 평가한다.

전각 둘러보기

영대

삼청전

천하전

태평전

대령전

만고종각

숭도묘

성신사

경춘대

구룡사

호국사

화은당

영대

영대 · 김제시 금산면 모악로 260

교조 증산상제님과 정씨성모 양위분의 체백을 모신 묘각으로, 증산법종교 본부의 중심 전각이다.

영대 · 연혁

교단 날짜는 음력이다. 국가유산청 등록 정보는 영대와 삼청전을 모두 ‘1949년 건립’으로 적지만, 교단 기록으로는 1949년이 양위분 체백을 오리알터에 안장하고 삼청전을 지은 해이고, 영대는 1952년 10월 10일에 상량했다.[1]

1948년 2월 27일 — 정읍에서 상제님 체백을 찾아 모셔 왔다. 3월 3일 동곡 성전 뒤에 묘각을 짓고 봉안식을 올렸다(화은당실기 6장 5~6절).
1948년 10월 — 오리알터 기지를 샀다(법종교 연혁).
1949년 1월 20일 — 오리알터에서 개기제를 올렸다(화은당실기 7장 2절).
1949년 3월 15일 — 성부·성모 양위분의 장사식을 치렀다. 상여 두 채가 구릿골에서 오리알터까지 운구했다(7장 6절).
1949년 4월 9일 — 귀빈이 참석한 가운데 다시 예식을 올려 체백을 영영 안장했다(7장 8절).
1949년 12월 26일 — 삼청전을 짓고 열석 자 미륵불상을 모셨다(7장 10절).
1952년 10월 10일 — 묘각 영대를 상량했다(7장 18절).
1953~1958년 — 본부 전각이 차례로 들어섰다. 태평전·구룡사·호국사(1954년 봉안), 경춘대(1954~55년), 도선영 사당(1956년), 대령전(1957년), 천하전(1958년)(7장 22~26절, 연혁).[2]
1953년 10월 26일 — 증산선불교 증산천사법문연구회로 등록했다(7장 21절). 1961년 동도교법종교회, 1978년 8월 3일 증산법종교로 교명을 바꿨다(연혁).
1973~1975년 — 영대에 모신 체백을 둘러싼 소송이 있었다. 1975년 대법원에서 본교가 이겼고, 그해 4월 15일 영대환봉치성을 올렸다(연혁).
1979~1995년 — 영대 보수(1979), 단청(1981·1993), 내부 단청과 봉분 보수(1995)가 이어졌다(연혁).
2005년 6월 18일 — 국가등록문화유산 「김제 증산법종교 본부영대와 삼청전」(옛 등록문화재 제185호)으로 등록됐다(국가유산청).

영대 · 볼거리

영대 — 2층 목조, 연면적 71.4㎡. 국가유산청은 이 건물을 증산상제 부부의 무덤을 보호하는 묘각으로 설명한다. 본부 안에서 가장 중심에 있고, 정면 가운데 2칸에만 위층을 올려 건물의 중요성을 드러낸다고 한다. 영대라는 이름은 성부님의 성령이 오가는 곳이라는 뜻으로 지었다(화은당실기 7장 22절).

삼청전 — 2층 목조, 연면적 80.65㎡. 열석 자(13척) 증산미륵존불상과 아홉 자 좌우 보처불상을 모셨다. 국가유산청은 위층 살창으로 들어온 햇빛이 불상 얼굴을 비추게 지었다고 설명한다. 이름은 천상의 태청·상청·옥청을 본떴다.

그 밖의 전각 — 천하전(열석 자 상제님 목조영상, 수련도장), 대령전(신명사), 태평전, 구룡사, 경춘대(본부 정문) 등이 있다.

영대 · 상제님과 법종교

화은당실기는 오리알터를 안장지로 정한 것이 성부님의 하명이었다고 전한다. 성부님은 “오리알터는 나와 너의 어머니의 영원한 안장지니라” 하셨고, 이날 장사를 “천하장사 지하장사 인간장사 천지대장사”라 부르라 하셨다(화은당실기 7장 5절).

영대를 짓는 동안 교단은 끼니를 잇기도 어려웠다. 목수들이 다른 곳 일을 해 받은 쌀로 식구들이 살면서 영대 짓는 비용까지 댔다고 한다(7장 18절).

같은 무렵 본부 앞에서는 금평저수지 공사가 진행됐다. 화은당실기는 교단 공사가 멈추면 저수지 공사도 멈추고 교단 공사가 풀리면 저수지 공사도 진척되기를 칠팔 년 동안 되풀이했다고 적고, 이를 영대와 영소(靈沼)가 음양으로 짝을 이뤄 진행된 일로 풀었다(7장 19절).

연혁·찾아오시는 길

법종교 연혁

찾아오시는 길

주석

[1] 영대 건립 연도 — 국가유산청 등록 정보는 영대와 삼청전을 모두 ‘1949년 건립’으로 적는다. 화은당실기(7장 18절)는 영대 상량을 임진년(1952) 10월 10일로 적고, 법종교 연혁 글은 이날을 ‘영대 건립’, 지도 장소 설명은 ‘준공’으로 적는다. 1949년은 양위분 체백을 오리알터에 안장하고 삼청전을 지은 해다. 이 글은 교단 기록을 따라 ‘1949년 안장, 1952년 영대 상량’으로 적었다.

[2] 교단 기록끼리 날짜가 다른 곳 — 경춘대는 화은당실기가 갑오·을미(1954~55)년에 걸쳐 지었다고 적고, 연혁 글은 1954년 8월 15일, 지도 장소 설명은 1956년으로 적는다. 대령전은 연혁 글이 1957년 9월 19일, 지도 장소 설명이 1957년 7월 15일이다.

출처

화은당실기 6장 5~6절, 7장 2·5·6·8·10·18·19·21~26절. jsbeob 「법종교 연혁」, 지도 장소 영대·삼청전·천하전·대령전·경춘대 설명.

jsbooks 서재 『화은당실기』

국가유산청 「김제 증산법종교 본부영대와 삼청전」');
-- bonbu.body_html: 8700자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('bonbu.body_html', '<section class="blk blk-text" id="b-mk974gfvb"><p>1949년 교조 증산상제님과 정씨성모 양위분의 체백을 오리알터에 안장하면서 본부 성지가 되었다. 영대·삼청전·천하전·대령전 등 여러 전각이 함께 있다.</p></section>
<h3 class="blk blk-heading" id="b-1j9yx7pmb">국가등록문화유산</h3>
<section class="blk blk-text" id="b-dj6e7jycb"><p>「김제 증산법종교 본부영대와 삼청전」 — 2005년 6월 18일 국가등록문화유산(옛 등록문화재 제185호)으로 등록됐다(국가유산청). 국가유산청은 이곳을 구한말 모악산 일대의 종교 운동과 근대 민족종교의 흐름을 보여 주는 유적지로 평가한다.</p></section>
<h3 class="blk blk-heading" id="b-4dbzfohsb">전각 둘러보기</h3>
<p class="blk blk-link" id="b-a4slracob"><a class="ref-link" href="/jeongak/yeongdae/" data-ref-kind="place" data-ref-id="e71cf328-4210-4f9c-b537-e1cb446601e1" data-ref-title="영대" data-ref-label="전각"><span class="ref-kind">전각</span>영대</a></p>
<p class="blk blk-link" id="b-vceu9kehb"><a class="ref-link" href="/jeongak/samcheongjeon/" data-ref-kind="place" data-ref-id="e4e583c7-ad2a-46c6-a4fb-fa43cdda54b7" data-ref-title="삼청전" data-ref-label="전각"><span class="ref-kind">전각</span>삼청전</a></p>
<p class="blk blk-link" id="b-wcd8dwrqb"><a class="ref-link" href="/jeongak/cheonhajeon/" data-ref-kind="place" data-ref-id="128378bd-9ff1-4da3-8bd4-2cc4d1db8530" data-ref-title="천하전" data-ref-label="전각"><span class="ref-kind">전각</span>천하전</a></p>
<p class="blk blk-link" id="b-5gz56bt5b"><a class="ref-link" href="/jeongak/taepyeongjeon/" data-ref-kind="place" data-ref-id="a520b94e-6a86-4e96-80f9-a04f06d204a4" data-ref-title="태평전" data-ref-label="전각"><span class="ref-kind">전각</span>태평전</a></p>
<p class="blk blk-link" id="b-e41pzh4cb"><a class="ref-link" href="/jeongak/daeryeongjeon/" data-ref-kind="place" data-ref-id="08e97283-932b-4349-a17d-47102e9250b4" data-ref-title="대령전" data-ref-label="전각"><span class="ref-kind">전각</span>대령전</a></p>
<p class="blk blk-link" id="b-gb63rlb3b"><a class="ref-link" href="/jeongak/mangojonggak/" data-ref-kind="place" data-ref-id="04dd53bf-cfb6-4109-bb7f-7315597bfb3d" data-ref-title="만고종각" data-ref-label="전각"><span class="ref-kind">전각</span>만고종각</a></p>
<p class="blk blk-link" id="b-7k1xy720b"><a class="ref-link" href="/jeongak/sungdomyo/" data-ref-kind="place" data-ref-id="9290ab37-3eb1-4fea-9348-265daba2169a" data-ref-title="숭도묘" data-ref-label="전각"><span class="ref-kind">전각</span>숭도묘</a></p>
<p class="blk blk-link" id="b-62j01f6nb"><a class="ref-link" href="/jeongak/seongsinsa/" data-ref-kind="place" data-ref-id="58cf192c-dd03-4bce-8699-12d802ec40bc" data-ref-title="성신사" data-ref-label="전각"><span class="ref-kind">전각</span>성신사</a></p>
<p class="blk blk-link" id="b-s0jckxakb"><a class="ref-link" href="/jeongak/gyeongchundae/" data-ref-kind="place" data-ref-id="dae9bc51-ac50-410b-b8a6-78dfdf8ac295" data-ref-title="경춘대" data-ref-label="전각"><span class="ref-kind">전각</span>경춘대</a></p>
<p class="blk blk-link" id="b-9985a72jb"><a class="ref-link" href="/jeongak/guryongsa/" data-ref-kind="place" data-ref-id="8968b4b2-ca4e-482d-acbd-d7030b7f7fda" data-ref-title="구룡사" data-ref-label="전각"><span class="ref-kind">전각</span>구룡사</a></p>
<p class="blk blk-link" id="b-p6gentwbb"><a class="ref-link" href="/jeongak/hoguksa/" data-ref-kind="place" data-ref-id="a2755728-11d3-4cd9-88eb-b41937ea8d2f" data-ref-title="호국사" data-ref-label="전각"><span class="ref-kind">전각</span>호국사</a></p>
<p class="blk blk-link" id="b-39ao7ol8b"><a class="ref-link" href="/jeongak/hwaeundang/" data-ref-kind="place" data-ref-id="e9305e36-2424-4715-a980-e5526b650aa8" data-ref-title="화은당" data-ref-label="전각"><span class="ref-kind">전각</span>화은당</a></p>
<h3 class="blk blk-heading is-place" id="b-c4cb3gzeb"><span class="ph-mk" style="background:#B8322A" aria-hidden="true"><svg viewBox="0 -960 960 960" width="18" height="18"><path fill="currentColor" d="m330-720 150-200 150 200H330Zm-90 160v-46q-52-13-86-55t-34-98h80q0 32 23.5 55.5T279-680h402q32 0 55.5-23.5T760-759h80q0 56-34 98t-86 55v46H240ZM160-80v-366q-52-13-86-55t-34-98h80q0 32 23.5 55.5T199-520h562q32 0 55.5-23.5T840-599h80q0 56-34 98t-86 55v366H520v-160q0-17-11.5-28.5T480-280q-17 0-28.5 11.5T440-240v160H160Z"/></svg></span>영대</h3>
<figure class="blk blk-map" id="b-co03aynob" data-map-point="mp-e71cf328-4210-4f9c-b537-e1cb446601e1" data-name="영대" data-hanja="靈臺" data-lat="35.717963" data-lng="127.02012" data-color="#B8322A" data-icon="temple"><button type="button" class="map-thumb" aria-label="지도에서 보기: 영대"><span class="map-thumb-img" aria-hidden="true"></span><span class="map-thumb-mk" aria-hidden="true"></span></button><figcaption><strong>영대</strong> <span class="hanja">靈臺</span> · 김제시 금산면 모악로 260</figcaption></figure>
<section class="blk blk-text" id="b-v2y001"><p>교조 증산상제님과 정씨성모 양위분의 체백을 모신 묘각으로, 증산법종교 본부의 중심 전각이다.</p></section>
<h3 class="blk blk-heading" id="b-v2y002">영대 · 연혁</h3>
<section class="blk blk-text" id="b-v2y003"><p>교단 날짜는 음력이다. 국가유산청 등록 정보는 영대와 삼청전을 모두 ‘1949년 건립’으로 적지만, 교단 기록으로는 1949년이 양위분 체백을 오리알터에 안장하고 삼청전을 지은 해이고, 영대는 1952년 10월 10일에 상량했다.<a class="fn-ref" href="#fn-1" data-note="1"><sup>[1]</sup></a></p></section>
<section class="blk blk-text" id="b-v2y004"><p>1948년 2월 27일 — 정읍에서 상제님 체백을 찾아 모셔 왔다. 3월 3일 동곡 성전 뒤에 묘각을 짓고 봉안식을 올렸다(화은당실기 6장 5~6절).<br>1948년 10월 — 오리알터 기지를 샀다(법종교 연혁).<br>1949년 1월 20일 — 오리알터에서 개기제를 올렸다(화은당실기 7장 2절).<br>1949년 3월 15일 — 성부·성모 양위분의 장사식을 치렀다. 상여 두 채가 구릿골에서 오리알터까지 운구했다(7장 6절).<br>1949년 4월 9일 — 귀빈이 참석한 가운데 다시 예식을 올려 체백을 영영 안장했다(7장 8절).<br>1949년 12월 26일 — 삼청전을 짓고 열석 자 미륵불상을 모셨다(7장 10절).<br>1952년 10월 10일 — 묘각 영대를 상량했다(7장 18절).<br>1953~1958년 — 본부 전각이 차례로 들어섰다. 태평전·구룡사·호국사(1954년 봉안), 경춘대(1954~55년), 도선영 사당(1956년), 대령전(1957년), 천하전(1958년)(7장 22~26절, 연혁).<a class="fn-ref" href="#fn-2" data-note="2"><sup>[2]</sup></a><br>1953년 10월 26일 — 증산선불교 증산천사법문연구회로 등록했다(7장 21절). 1961년 동도교법종교회, 1978년 8월 3일 증산법종교로 교명을 바꿨다(연혁).<br>1973~1975년 — 영대에 모신 체백을 둘러싼 소송이 있었다. 1975년 대법원에서 본교가 이겼고, 그해 4월 15일 영대환봉치성을 올렸다(연혁).<br>1979~1995년 — 영대 보수(1979), 단청(1981·1993), 내부 단청과 봉분 보수(1995)가 이어졌다(연혁).<br>2005년 6월 18일 — 국가등록문화유산 「김제 증산법종교 본부영대와 삼청전」(옛 등록문화재 제185호)으로 등록됐다(국가유산청).</p></section>
<h3 class="blk blk-heading" id="b-v2y005">영대 · 볼거리</h3>
<section class="blk blk-text" id="b-v2y006"><p>영대 — 2층 목조, 연면적 71.4㎡. 국가유산청은 이 건물을 증산상제 부부의 무덤을 보호하는 묘각으로 설명한다. 본부 안에서 가장 중심에 있고, 정면 가운데 2칸에만 위층을 올려 건물의 중요성을 드러낸다고 한다. 영대라는 이름은 성부님의 성령이 오가는 곳이라는 뜻으로 지었다(화은당실기 7장 22절).</p><p>삼청전 — 2층 목조, 연면적 80.65㎡. 열석 자(13척) 증산미륵존불상과 아홉 자 좌우 보처불상을 모셨다. 국가유산청은 위층 살창으로 들어온 햇빛이 불상 얼굴을 비추게 지었다고 설명한다. 이름은 천상의 태청·상청·옥청을 본떴다.</p><p>그 밖의 전각 — 천하전(열석 자 상제님 목조영상, 수련도장), 대령전(신명사), 태평전, 구룡사, 경춘대(본부 정문) 등이 있다.</p></section>
<h3 class="blk blk-heading" id="b-v2y007">영대 · 상제님과 법종교</h3>
<section class="blk blk-text" id="b-v2y008"><p>화은당실기는 오리알터를 안장지로 정한 것이 성부님의 하명이었다고 전한다. 성부님은 “오리알터는 나와 너의 어머니의 영원한 안장지니라” 하셨고, 이날 장사를 “천하장사 지하장사 인간장사 천지대장사”라 부르라 하셨다(화은당실기 7장 5절).</p><p>영대를 짓는 동안 교단은 끼니를 잇기도 어려웠다. 목수들이 다른 곳 일을 해 받은 쌀로 식구들이 살면서 영대 짓는 비용까지 댔다고 한다(7장 18절).</p><p>같은 무렵 본부 앞에서는 금평저수지 공사가 진행됐다. 화은당실기는 교단 공사가 멈추면 저수지 공사도 멈추고 교단 공사가 풀리면 저수지 공사도 진척되기를 칠팔 년 동안 되풀이했다고 적고, 이를 영대와 영소(靈沼)가 음양으로 짝을 이뤄 진행된 일로 풀었다(7장 19절).</p></section>
<h3 class="blk blk-heading" id="b-ez1o6tleb">연혁·찾아오시는 길</h3>
<p class="blk blk-link" id="b-q3xtefhab"><a class="ref-link" href="/about/history/" data-ref-kind="article" data-ref-id="58421c5c-6337-4426-8dc3-56f382ea3e6c" data-ref-title="법종교 연혁" data-ref-label="소개"><span class="ref-kind">소개</span>법종교 연혁</a></p>
<p class="blk blk-link" id="b-jy6vi2e3b"><a class="ref-link" href="/about/directions/" data-ref-kind="article" data-ref-id="58b83a1c-5cb4-49c9-9dd1-17da2a0f4411" data-ref-title="찾아오시는 길" data-ref-label="소개"><span class="ref-kind">소개</span>찾아오시는 길</a></p>
<h3 class="blk blk-heading" id="b-v2n038">주석</h3>
<section class="blk blk-text" id="b-v2n039"><p class="fn-note" id="fn-1">[1] 영대 건립 연도 — 국가유산청 등록 정보는 영대와 삼청전을 모두 ‘1949년 건립’으로 적는다. 화은당실기(7장 18절)는 영대 상량을 임진년(1952) 10월 10일로 적고, 법종교 연혁 글은 이날을 ‘영대 건립’, 지도 장소 설명은 ‘준공’으로 적는다. 1949년은 양위분 체백을 오리알터에 안장하고 삼청전을 지은 해다. 이 글은 교단 기록을 따라 ‘1949년 안장, 1952년 영대 상량’으로 적었다.</p><p class="fn-note" id="fn-2">[2] 교단 기록끼리 날짜가 다른 곳 — 경춘대는 화은당실기가 갑오·을미(1954~55)년에 걸쳐 지었다고 적고, 연혁 글은 1954년 8월 15일, 지도 장소 설명은 1956년으로 적는다. 대령전은 연혁 글이 1957년 9월 19일, 지도 장소 설명이 1957년 7월 15일이다.</p></section>
<h3 class="blk blk-heading" id="b-v2r040">출처</h3>
<section class="blk blk-text" id="b-v2r042"><p>화은당실기 6장 5~6절, 7장 2·5·6·8·10·18·19·21~26절. jsbeob 「법종교 연혁」, 지도 장소 영대·삼청전·천하전·대령전·경춘대 설명.</p></section>
<p class="blk blk-link" id="b-v2r043"><a class="ext-link" href="https://jsbooks.wiki/library/hwaeundang-silgi/" target="_blank" rel="noopener nofollow">jsbooks 서재 『화은당실기』 <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r044"><a class="ext-link" href="https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaKdcd=79&amp;ccbaAsno=0001850000000&amp;ccbaCtcd=35" target="_blank" rel="noopener nofollow">국가유산청 「김제 증산법종교 본부영대와 삼청전」 <span aria-hidden="true">↗</span></a></p>');
-- bonbu.body_blocks: 5092자, 1조각
INSERT INTO _tmp_theme_pages (k, v) VALUES ('bonbu.body_blocks', '[{"id":"mk974gfvb","type":"text","text":"1949년 교조 증산상제님과 정씨성모 양위분의 체백을 오리알터에 안장하면서 본부 성지가 되었다. 영대·삼청전·천하전·대령전 등 여러 전각이 함께 있다."},{"id":"1j9yx7pmb","type":"heading","text":"국가등록문화유산"},{"id":"dj6e7jycb","type":"text","text":"「김제 증산법종교 본부영대와 삼청전」 — 2005년 6월 18일 국가등록문화유산(옛 등록문화재 제185호)으로 등록됐다(국가유산청). 국가유산청은 이곳을 구한말 모악산 일대의 종교 운동과 근대 민족종교의 흐름을 보여 주는 유적지로 평가한다."},{"id":"4dbzfohsb","type":"heading","text":"전각 둘러보기"},{"id":"a4slracob","type":"link","ref":{"kind":"place","id":"e71cf328-4210-4f9c-b537-e1cb446601e1"}},{"id":"vceu9kehb","type":"link","ref":{"kind":"place","id":"e4e583c7-ad2a-46c6-a4fb-fa43cdda54b7"}},{"id":"wcd8dwrqb","type":"link","ref":{"kind":"place","id":"128378bd-9ff1-4da3-8bd4-2cc4d1db8530"}},{"id":"5gz56bt5b","type":"link","ref":{"kind":"place","id":"a520b94e-6a86-4e96-80f9-a04f06d204a4"}},{"id":"e41pzh4cb","type":"link","ref":{"kind":"place","id":"08e97283-932b-4349-a17d-47102e9250b4"}},{"id":"gb63rlb3b","type":"link","ref":{"kind":"place","id":"04dd53bf-cfb6-4109-bb7f-7315597bfb3d"}},{"id":"7k1xy720b","type":"link","ref":{"kind":"place","id":"9290ab37-3eb1-4fea-9348-265daba2169a"}},{"id":"62j01f6nb","type":"link","ref":{"kind":"place","id":"58cf192c-dd03-4bce-8699-12d802ec40bc"}},{"id":"s0jckxakb","type":"link","ref":{"kind":"place","id":"dae9bc51-ac50-410b-b8a6-78dfdf8ac295"}},{"id":"9985a72jb","type":"link","ref":{"kind":"place","id":"8968b4b2-ca4e-482d-acbd-d7030b7f7fda"}},{"id":"p6gentwbb","type":"link","ref":{"kind":"place","id":"a2755728-11d3-4cd9-88eb-b41937ea8d2f"}},{"id":"39ao7ol8b","type":"link","ref":{"kind":"place","id":"e9305e36-2424-4715-a980-e5526b650aa8"}},{"id":"c4cb3gzeb","type":"heading","text":"영대"},{"id":"co03aynob","type":"map","point":"mp-e71cf328-4210-4f9c-b537-e1cb446601e1","caption":"김제시 금산면 모악로 260"},{"id":"v2y001","type":"text","text":"교조 증산상제님과 정씨성모 양위분의 체백을 모신 묘각으로, 증산법종교 본부의 중심 전각이다."},{"id":"v2y002","type":"heading","text":"영대 · 연혁"},{"id":"v2y003","type":"text","text":"교단 날짜는 음력이다. 국가유산청 등록 정보는 영대와 삼청전을 모두 ‘1949년 건립’으로 적지만, 교단 기록으로는 1949년이 양위분 체백을 오리알터에 안장하고 삼청전을 지은 해이고, 영대는 1952년 10월 10일에 상량했다.[1]"},{"id":"v2y004","type":"text","text":"1948년 2월 27일 — 정읍에서 상제님 체백을 찾아 모셔 왔다. 3월 3일 동곡 성전 뒤에 묘각을 짓고 봉안식을 올렸다(화은당실기 6장 5~6절).\n1948년 10월 — 오리알터 기지를 샀다(법종교 연혁).\n1949년 1월 20일 — 오리알터에서 개기제를 올렸다(화은당실기 7장 2절).\n1949년 3월 15일 — 성부·성모 양위분의 장사식을 치렀다. 상여 두 채가 구릿골에서 오리알터까지 운구했다(7장 6절).\n1949년 4월 9일 — 귀빈이 참석한 가운데 다시 예식을 올려 체백을 영영 안장했다(7장 8절).\n1949년 12월 26일 — 삼청전을 짓고 열석 자 미륵불상을 모셨다(7장 10절).\n1952년 10월 10일 — 묘각 영대를 상량했다(7장 18절).\n1953~1958년 — 본부 전각이 차례로 들어섰다. 태평전·구룡사·호국사(1954년 봉안), 경춘대(1954~55년), 도선영 사당(1956년), 대령전(1957년), 천하전(1958년)(7장 22~26절, 연혁).[2]\n1953년 10월 26일 — 증산선불교 증산천사법문연구회로 등록했다(7장 21절). 1961년 동도교법종교회, 1978년 8월 3일 증산법종교로 교명을 바꿨다(연혁).\n1973~1975년 — 영대에 모신 체백을 둘러싼 소송이 있었다. 1975년 대법원에서 본교가 이겼고, 그해 4월 15일 영대환봉치성을 올렸다(연혁).\n1979~1995년 — 영대 보수(1979), 단청(1981·1993), 내부 단청과 봉분 보수(1995)가 이어졌다(연혁).\n2005년 6월 18일 — 국가등록문화유산 「김제 증산법종교 본부영대와 삼청전」(옛 등록문화재 제185호)으로 등록됐다(국가유산청)."},{"id":"v2y005","type":"heading","text":"영대 · 볼거리"},{"id":"v2y006","type":"text","text":"영대 — 2층 목조, 연면적 71.4㎡. 국가유산청은 이 건물을 증산상제 부부의 무덤을 보호하는 묘각으로 설명한다. 본부 안에서 가장 중심에 있고, 정면 가운데 2칸에만 위층을 올려 건물의 중요성을 드러낸다고 한다. 영대라는 이름은 성부님의 성령이 오가는 곳이라는 뜻으로 지었다(화은당실기 7장 22절).\n\n삼청전 — 2층 목조, 연면적 80.65㎡. 열석 자(13척) 증산미륵존불상과 아홉 자 좌우 보처불상을 모셨다. 국가유산청은 위층 살창으로 들어온 햇빛이 불상 얼굴을 비추게 지었다고 설명한다. 이름은 천상의 태청·상청·옥청을 본떴다.\n\n그 밖의 전각 — 천하전(열석 자 상제님 목조영상, 수련도장), 대령전(신명사), 태평전, 구룡사, 경춘대(본부 정문) 등이 있다."},{"id":"v2y007","type":"heading","text":"영대 · 상제님과 법종교"},{"id":"v2y008","type":"text","text":"화은당실기는 오리알터를 안장지로 정한 것이 성부님의 하명이었다고 전한다. 성부님은 “오리알터는 나와 너의 어머니의 영원한 안장지니라” 하셨고, 이날 장사를 “천하장사 지하장사 인간장사 천지대장사”라 부르라 하셨다(화은당실기 7장 5절).\n\n영대를 짓는 동안 교단은 끼니를 잇기도 어려웠다. 목수들이 다른 곳 일을 해 받은 쌀로 식구들이 살면서 영대 짓는 비용까지 댔다고 한다(7장 18절).\n\n같은 무렵 본부 앞에서는 금평저수지 공사가 진행됐다. 화은당실기는 교단 공사가 멈추면 저수지 공사도 멈추고 교단 공사가 풀리면 저수지 공사도 진척되기를 칠팔 년 동안 되풀이했다고 적고, 이를 영대와 영소(靈沼)가 음양으로 짝을 이뤄 진행된 일로 풀었다(7장 19절)."},{"id":"ez1o6tleb","type":"heading","text":"연혁·찾아오시는 길"},{"id":"q3xtefhab","type":"link","ref":{"kind":"article","id":"58421c5c-6337-4426-8dc3-56f382ea3e6c"}},{"id":"jy6vi2e3b","type":"link","ref":{"kind":"article","id":"58b83a1c-5cb4-49c9-9dd1-17da2a0f4411"}},{"id":"v2n038","type":"heading","text":"주석"},{"id":"v2n039","type":"text","text":"[1] 영대 건립 연도 — 국가유산청 등록 정보는 영대와 삼청전을 모두 ‘1949년 건립’으로 적는다. 화은당실기(7장 18절)는 영대 상량을 임진년(1952) 10월 10일로 적고, 법종교 연혁 글은 이날을 ‘영대 건립’, 지도 장소 설명은 ‘준공’으로 적는다. 1949년은 양위분 체백을 오리알터에 안장하고 삼청전을 지은 해다. 이 글은 교단 기록을 따라 ‘1949년 안장, 1952년 영대 상량’으로 적었다.\n\n[2] 교단 기록끼리 날짜가 다른 곳 — 경춘대는 화은당실기가 갑오·을미(1954~55)년에 걸쳐 지었다고 적고, 연혁 글은 1954년 8월 15일, 지도 장소 설명은 1956년으로 적는다. 대령전은 연혁 글이 1957년 9월 19일, 지도 장소 설명이 1957년 7월 15일이다."},{"id":"v2r040","type":"heading","text":"출처"},{"id":"v2r042","type":"text","text":"화은당실기 6장 5~6절, 7장 2·5·6·8·10·18·19·21~26절. jsbeob 「법종교 연혁」, 지도 장소 영대·삼청전·천하전·대령전·경춘대 설명."},{"id":"v2r043","type":"link","url":"https://jsbooks.wiki/library/hwaeundang-silgi/","label":"jsbooks 서재 『화은당실기』"},{"id":"v2r044","type":"link","url":"https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaKdcd=79&ccbaAsno=0001850000000&ccbaCtcd=35","label":"국가유산청 「김제 증산법종교 본부영대와 삼청전」"}]');
-- 장소 자료 금산사 (geumsansa)
INSERT INTO places (id, slug, kind, name, name_hanja, summary, body_md, body_html, built, lat, lng, location_hidden, geojson, branch_code, hero_media_id, sort_order, status, created_by, updated_by, created_at, updated_at, body_blocks, thumb_media_id, thumb_crop)
  SELECT 'a0989c7b-78f0-4937-985c-3f298bf236f3', 'geumsansa', 'landmark', '금산사', NULL, '모악산 남서쪽 기슭에 있는 미륵신앙의 중심 사찰로, 대한불교조계종 제17교구 본사다.', (SELECT v FROM _tmp_theme_pages WHERE k='geumsansa.body_md'), (SELECT v FROM _tmp_theme_pages WHERE k='geumsansa.body_html'), NULL, NULL, NULL, 0, NULL, NULL, NULL, 10, 'published', NULL, NULL, '2026-12-02 06:21:19', '2026-12-02 06:21:19', (SELECT v FROM _tmp_theme_pages WHERE k='geumsansa.body_blocks'), NULL, NULL
  WHERE NOT EXISTS (SELECT 1 FROM places WHERE id='a0989c7b-78f0-4937-985c-3f298bf236f3' OR slug='geumsansa');
-- 장소 자료 금산교회 (geumsan-church)
INSERT INTO places (id, slug, kind, name, name_hanja, summary, body_md, body_html, built, lat, lng, location_hidden, geojson, branch_code, hero_media_id, sort_order, status, created_by, updated_by, created_at, updated_at, body_blocks, thumb_media_id, thumb_crop)
  SELECT 'e9495d2c-5e2b-49ad-9ee1-a4ee155a10a0', 'geumsan-church', 'landmark', '금산교회', NULL, '1908년 지은 ‘ㄱ자’ 한옥 예배당이 남아 있는 개신교(장로교) 교회로, 초기 한국 교회 건축의 토착화를 보여 준다.', (SELECT v FROM _tmp_theme_pages WHERE k='geumsan-church.body_md'), (SELECT v FROM _tmp_theme_pages WHERE k='geumsan-church.body_html'), NULL, NULL, NULL, 0, NULL, NULL, NULL, 20, 'published', NULL, NULL, '2026-12-02 06:21:19', '2026-12-02 06:21:19', (SELECT v FROM _tmp_theme_pages WHERE k='geumsan-church.body_blocks'), NULL, NULL
  WHERE NOT EXISTS (SELECT 1 FROM places WHERE id='e9495d2c-5e2b-49ad-9ee1-a4ee155a10a0' OR slug='geumsan-church');
-- 장소 자료 수류성당 (suryu-cathedral)
INSERT INTO places (id, slug, kind, name, name_hanja, summary, body_md, body_html, built, lat, lng, location_hidden, geojson, branch_code, hero_media_id, sort_order, status, created_by, updated_by, created_at, updated_at, body_blocks, thumb_media_id, thumb_crop)
  SELECT '6b83bd00-9f56-45a9-84da-a8d369370448', 'suryu-cathedral', 'landmark', '수류성당', NULL, '박해기 교우촌에서 시작한 천주교 전주교구의 오래된 본당으로, 한국전쟁 때 불탄 뒤 신자들이 다시 지은 성당이 남아 있다.', (SELECT v FROM _tmp_theme_pages WHERE k='suryu-cathedral.body_md'), (SELECT v FROM _tmp_theme_pages WHERE k='suryu-cathedral.body_html'), NULL, NULL, NULL, 0, NULL, NULL, NULL, 30, 'published', NULL, NULL, '2026-12-02 06:21:19', '2026-12-02 06:21:19', (SELECT v FROM _tmp_theme_pages WHERE k='suryu-cathedral.body_blocks'), NULL, NULL
  WHERE NOT EXISTS (SELECT 1 FROM places WHERE id='6b83bd00-9f56-45a9-84da-a8d369370448' OR slug='suryu-cathedral');
-- 소개 글 증산법종교 본부 (about/bonbu, kind=overview)
INSERT INTO articles (id, section, kind, slug, title, title_hanja, summary, body_md, body_html, hero_media_id, meta, sort_order, status, published_at, created_by, updated_by, created_at, updated_at, body_blocks, thumb_media_id, thumb_crop, pinned, featured, parent_id, bjg)
  SELECT 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'about', 'overview', 'bonbu', '증산법종교 본부', NULL, NULL, (SELECT v FROM _tmp_theme_pages WHERE k='bonbu.body_md'), (SELECT v FROM _tmp_theme_pages WHERE k='bonbu.body_html'), NULL, NULL, 40, 'published', '2026-12-02T06:21:19Z', NULL, NULL, '2026-12-02 06:21:19', '2026-12-02 06:28:59', (SELECT v FROM _tmp_theme_pages WHERE k='bonbu.body_blocks'), NULL, NULL, 0, 0, NULL, 0
  WHERE NOT EXISTS (SELECT 1 FROM articles WHERE id='b9ec67b0-5afd-45f1-8344-5cb2028e5339' OR (section='about' AND slug='bonbu'));
-- 본부 글에 4대성지 태그(테마 묶음에서 영대 자리를 이 글로)
INSERT OR IGNORE INTO tag_links (tag_id, owner_type, owner_id, sort_order) VALUES ('tag-c32c7ba8', 'article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 0);
-- 본부 글의 참조 색인 15건(전각 링크·연혁·찾아오시는 길·영대 지도 블록)
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', '39ao7ol8b', 'place', 'e9305e36-2424-4715-a980-e5526b650aa8');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', '5gz56bt5b', 'place', 'a520b94e-6a86-4e96-80f9-a04f06d204a4');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', '62j01f6nb', 'place', '58cf192c-dd03-4bce-8699-12d802ec40bc');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', '7k1xy720b', 'place', '9290ab37-3eb1-4fea-9348-265daba2169a');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', '9985a72jb', 'place', '8968b4b2-ca4e-482d-acbd-d7030b7f7fda');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'a4slracob', 'place', 'e71cf328-4210-4f9c-b537-e1cb446601e1');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'co03aynob', 'point', 'mp-e71cf328-4210-4f9c-b537-e1cb446601e1');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'e41pzh4cb', 'place', '08e97283-932b-4349-a17d-47102e9250b4');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'gb63rlb3b', 'place', '04dd53bf-cfb6-4109-bb7f-7315597bfb3d');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'jy6vi2e3b', 'article', '58b83a1c-5cb4-49c9-9dd1-17da2a0f4411');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'p6gentwbb', 'place', 'a2755728-11d3-4cd9-88eb-b41937ea8d2f');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'q3xtefhab', 'article', '58421c5c-6337-4426-8dc3-56f382ea3e6c');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 's0jckxakb', 'place', 'dae9bc51-ac50-410b-b8a6-78dfdf8ac295');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'vceu9kehb', 'place', 'e4e583c7-ad2a-46c6-a4fb-fa43cdda54b7');
INSERT OR IGNORE INTO content_refs (from_type, from_id, block_id, to_type, to_id) VALUES ('article', 'b9ec67b0-5afd-45f1-8344-5cb2028e5339', 'wcd8dwrqb', 'place', '128378bd-9ff1-4da3-8bd4-2cc4d1db8530');
-- 지도 장소에 장소 자료 연결(비어 있을 때만)
UPDATE map_points SET place_id='a0989c7b-78f0-4937-985c-3f298bf236f3', updated_at=datetime('now') WHERE id='1bbe75af-b911-48b3-8be6-60192e2378be' AND place_id IS NULL AND EXISTS (SELECT 1 FROM places WHERE id='a0989c7b-78f0-4937-985c-3f298bf236f3');
UPDATE map_points SET place_id='e9495d2c-5e2b-49ad-9ee1-a4ee155a10a0', updated_at=datetime('now') WHERE id='52e8bdc3-16e2-4850-8d3d-0dd98345ce85' AND place_id IS NULL AND EXISTS (SELECT 1 FROM places WHERE id='e9495d2c-5e2b-49ad-9ee1-a4ee155a10a0');
UPDATE map_points SET place_id='6b83bd00-9f56-45a9-84da-a8d369370448', updated_at=datetime('now') WHERE id='d17f463e-234a-4ff4-aca5-e825a4182c16' AND place_id IS NULL AND EXISTS (SELECT 1 FROM places WHERE id='6b83bd00-9f56-45a9-84da-a8d369370448');
-- 테마 소개 글: 지금 본문을 백업 표에 남기고 소개(개요·순례길·공통 주석·출처)만으로
CREATE TABLE IF NOT EXISTS _bak_20261202_theme_post AS SELECT id, body_md, body_html, body_blocks, updated_at FROM posts WHERE 0;
INSERT INTO _bak_20261202_theme_post SELECT id, body_md, body_html, body_blocks, updated_at FROM posts WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460' AND updated_at='2026-12-02 05:50:14' AND length(body_md)=9740 AND length(body_blocks)=16412 AND NOT EXISTS (SELECT 1 FROM _bak_20261202_theme_post);
UPDATE posts SET body_md='김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다[1]. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고[2], 이들을 잇는 약 22.7km의 순례길도 있다.

순례길

네 곳은 금산사 → 금산교회 → 증산법종교 → 수류성당으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다.

주석

[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.

[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다.

출처

개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키.

전북일보(2021)

경향신문(2012)', body_html='<section class="blk blk-text" id="b-4y8pu6vrb"><p>김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다<a class="fn-ref" href="#fn-1" data-note="1"><sup>[1]</sup></a>. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고<a class="fn-ref" href="#fn-2" data-note="2"><sup>[2]</sup></a>, 이들을 잇는 약 22.7km의 순례길도 있다.</p></section>
<h3 class="blk blk-heading" id="b-qz3en3b6b">순례길</h3>
<section class="blk blk-text" id="b-wcwa3jizb"><p>네 곳은 금산사 → 금산교회 → 증산법종교 → 수류성당으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다.</p></section>
<h3 class="blk blk-heading" id="b-v2n038">주석</h3>
<section class="blk blk-text" id="b-v2n039"><p class="fn-note" id="fn-1">[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.</p><p class="fn-note" id="fn-2">[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다.</p></section>
<h3 class="blk blk-heading" id="b-v2r040">출처</h3>
<section class="blk blk-text" id="b-qw23fj3hb"><p>개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키.</p></section>
<p class="blk blk-link" id="b-v2r080"><a class="ext-link" href="https://www.jjan.kr/article/20210407729875" target="_blank" rel="noopener nofollow">전북일보(2021) <span aria-hidden="true">↗</span></a></p>
<p class="blk blk-link" id="b-v2r081"><a class="ext-link" href="https://www.khan.co.kr/article/201205161940355/amp" target="_blank" rel="noopener nofollow">경향신문(2012) <span aria-hidden="true">↗</span></a></p>', body_blocks='[{"id":"4y8pu6vrb","type":"text","text":"김제시 금산면 모악산 자락에는 네 종교의 성지가 몇 킬로미터 안에 모여 있다[1]. 증산법종교 본부, 불교 금산사, 개신교 금산교회, 천주교 수류성당이다. 네 곳 모두 국가 또는 전북의 문화유산으로 지정되어 있고[2], 이들을 잇는 약 22.7km의 순례길도 있다."},{"id":"qz3en3b6b","type":"heading","text":"순례길"},{"id":"wcwa3jizb","type":"text","text":"네 곳은 금산사 → 금산교회 → 증산법종교 → 수류성당으로 이어지는 약 22.7km 걷기 길로 묶여 있다(2009년 문을 연 전북 4대 종교 순례길의 김제 구간). 길 안내 표지가 부족하다는 지적이 있었으니 지도를 미리 확인하고 걷는 것이 좋다."},{"id":"v2n038","type":"heading","text":"주석"},{"id":"v2n039","type":"text","text":"[1] 네 곳의 페이지에 적은 거리는 지도 좌표로 잰 직선거리다. 걷는 길이나 찻길 거리는 이보다 길다.\n\n[2] 국가유산 지정번호는 2021년 11월 19일부터 공식 표기에서 빠졌다. 이 글과 네 곳의 페이지는 ‘옛 ○○호’로 괄호에 넣었다."},{"id":"v2r040","type":"heading","text":"출처"},{"id":"qw23fj3hb","type":"text","text":"개요·순례길 — 한국관광공사 여행코스, 경향신문(2012), 전북일보(2009·2021), 한국민족문화대백과사전, 한국학중앙연구원 문화유산 위키."},{"id":"v2r080","type":"link","url":"https://www.jjan.kr/article/20210407729875","label":"전북일보(2021)"},{"id":"v2r081","type":"link","url":"https://www.khan.co.kr/article/201205161940355/amp","label":"경향신문(2012)"}]', updated_at=datetime('now')
  WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460' AND updated_at='2026-12-02 05:50:14' AND length(body_md)=9740 AND length(body_blocks)=16412 AND EXISTS (SELECT 1 FROM _bak_20261202_theme_post WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460');
-- 테마 글의 지도 블록이 빠졌으므로 그 참조 색인(4건)도 지움(사이트 저장 경로와 같음)
DELETE FROM content_refs WHERE from_type='post' AND from_id='316bac2a-3e90-4ccf-8ded-901416a8d460' AND (SELECT length(body_blocks) FROM posts WHERE id='316bac2a-3e90-4ccf-8ded-901416a8d460')=1025;
-- 홈 '증산법종교 둘러보기' 카드: 본부(사진 = 모바일 첫 화면 히어로)·지부·분원·기관(서울 지부 사진) 추가, 순서 창교 → 본부 → 전각 → 화은당실기 → 지부·분원·기관 → 찾아오시는 길
INSERT OR IGNORE INTO home_tiles (id, title, subtitle, href, media_id, glyph, sort_order, status) VALUES ('ht-bonbu', '증산법종교 본부', '양위분을 모신 본부 성지', '/about/bonbu/', 'c00b905d-c0d8-4184-8590-8493668e5e32', '本部', 1, 'active');
INSERT OR IGNORE INTO home_tiles (id, title, subtitle, href, media_id, glyph, sort_order, status) VALUES ('ht-branches', '지부·분원·기관', '전국의 지부·분원과 기관', '/about/branches/', '4e8d4999-51f3-44ff-9d0e-3b470f244b90', '支部', 4, 'active');
UPDATE home_tiles SET sort_order=0 WHERE id='ht-person';
UPDATE home_tiles SET sort_order=1 WHERE id='ht-bonbu';
UPDATE home_tiles SET sort_order=2 WHERE id='ht-jeongak';
UPDATE home_tiles SET sort_order=3 WHERE id='ht-silgi';
UPDATE home_tiles SET sort_order=4 WHERE id='ht-branches';
UPDATE home_tiles SET sort_order=5 WHERE id='ht-doctrine';
DROP TABLE IF EXISTS _tmp_theme_pages;
