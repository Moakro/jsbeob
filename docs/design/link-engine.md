# 모악아카이브 — 자동화 아카이브 엔진 설계

- 상태: **설계 확정판 1** (2026-12-04 — 초안 PR #104 머지 뒤, 오너 결정 17개 확정(이름 포함), 독립 서비스·다중 사용처 구조 반영) — 코드·DB·운영 변경 없음. 이 문서의 SQL 은 **초안이며 적용하지 않는다**(`jsbeob-api/migrations/` 에 넣지 않은 이유: 넣으면 `pnpm db:local:migrate` 가 자동 적용한다).
- 입력: 1단계 인용 조사(`~/.orca/bots/zec/memory/drafts/cite-links/보고서.md`·`candidates.json`, 2026-12-04), 대순전경 판본 조사(`drafts/daesoon-판본-조사.md`, 2026-12-01), 현재 코드(`jsbeob-api/blocks.ts`·`content.ts`, `src/components/RefDrawer.svelte`, `src/components/admin/`), 운영 D1 SELECT(2026-12-04).
- 오너 결정(전제):
  1. **확실한 연결**(장·절 번호와 인용 글자가 모두 맞음)은 **자동 연결**, 애매한 것만 사이트 관리 화면 안 **'연결 대기'**(개수 배지, 화면 안에서 승인·거절)에 올린다. **거절은 기억**해 다시 제안하지 않는다.
  2. 심야 실행은 **Cloudflare 서버(Worker cron)**. 미니PC 에 기대지 않는다.
  3. 연결은 **본문을 고치지 않고 별도 연결 데이터**로 저장하고, 화면이 그것을 읽어 그린다 → 되돌리기 쉽고, 역방향 조회('이 구절을 인용한 자료')가 된다.
- 배경: 2027년 민족종교협의회(민종협)가 민족종교 자료 아카이브를 시작한다. 오너가 jsbooks.wiki 를 그 웹서비스 모델로 제안했다. jsbeob 에서 엔진을 먼저 확실히 만들고, **jsbooks.wiki·민종협 아카이브가 같은 엔진을 쓰게** 한다.
- 오너 추가 요구(2026-12-04): "제대로 만들면 활용할 게 많다." **모악로 앱(Flutter, `Moakro/moakro`) 도서 탭**에 바로 적용하고, 엔진을 **임대(다른 기관에 빌려주기)** 로도 쓴다 → 엔진은 jsbeob 안 모듈이 아니라 **처음부터 여러 사용처가 API 로 쓰는 독립 서비스**로 설계한다(2.4~2.9). 첫 구현은 jsbeob 에서 시작하되 떼어 내기 쉬운 경계로(2.9).
- 이름: 엔진·서비스 이름은 **모악아카이브**(2026-12-04 오너 확정, 결정 12). 내부 식별자(Worker `link-engine`, D1 `link-engine-db`, 폴더 `link-engine/`, 서비스 바인딩 `LINK_ENGINE`, 비밀값 `LINK_ENGINE_KEY`)는 **바꾸지 않는다** — 운영 리소스 이름 변경은 위험하고 필요 없으며, 바꾸려면 오너가 따로 정한다.

## 한눈에

```mermaid
flowchart LR
  subgraph 사용처[사용처 = 테넌트]
    J[jsbeob 사이트<br>글·서재]
    M[모악로 앱 도서 탭<br>Moakro/moakro]
    W[jsbooks.wiki]
    K[민종협 아카이브<br>임대 고객]
  end
  subgraph 엔진[자료 연결 엔진 서비스 — 별도 Worker·별도 D1]
    API[엔진 API v1<br>API 키·권한·사용량]
    CORE[찾기 matcher → 맞추기 resolver → 판정<br>확실 → 자동 / 애매 → 대기]
    SH[(공용 자료<br>경전 원문·판본 대조·인물 사전)]
    TN[(사용처 전용<br>글 조각·연결·대기·거절·사전 덮어쓰기)]
    C[cron 02:00~04:40 KST<br>사용처별 예산으로 나눠 돎]
  end
  J -->|바뀐 글 조각 보내기| API
  W --> API
  K --> API
  API --> CORE
  C --> CORE
  CORE --> SH
  CORE --> TN
  API -->|연결·역링크·서랍 내용| J
  API -->|장 주석: 구절별 표시·역링크| M
  API -->|내보내기 JSON-LD| K
```

- 1단계 조사 결과(공개 글 전체, 블록 1,292개): 인용 89건 중 **정확히 맞음 55**(인용 상자 5 + 본문 표기 50), **애매함 0**, **못 찾음 1**, 이미 연결 33(도서 13·주문 20). 인용 상자 5건은 2026-12-04 기존 `source_ref` 방식으로 운영 반영됐다. **본문 표기 50건(링크 20곳)은 이 엔진의 첫 사례**로, 본문에 `[문구](/경로)` 를 넣지 않고 연결 표에 넣어 그린다(→ 6.2, 8장 P3). 1단계의 `sql/2-text-links/`(본문 수정 방식)는 **적용하지 않는다**.
- 운영 규모(2026-12-04 SELECT): 서재 장 글 184, 소개·자료실 등 글 47, 장소 15, 게시글 14, **옛 글 보관함 2,866편**(그중 경전 이름 + '장'·'절'이 함께 나오는 글 **255편**, '대순전경' 언급 383편). `content_refs` 79행(지도 장소 제외 66), `verse_links` **0행**, `tag_links` 43행.

---

## 1. 목표·범위·비목표, 용어

### 1.1 목표
1. 사이트 자료 속 **경전 인용**을 찾아 서재 도서의 **장·절(문장 위치)** 에 잇는다. 확실한 것은 사람 손 없이, 애매한 것은 관리 화면에서 한 번 눌러.
2. 같은 틀로 **장소·인물·용어 언급**도 잇는다(경전 인용 다음 단계).
3. 자료가 추가·수정되면 **매일 심야에 바뀐 것만** 다시 본다. 도서가 추가·수정되면 **그 도서를 가리키는 연결과, 전에 못 찾은 인용**을 다시 본다.
4. 연결은 **본문과 분리된 데이터**. 되돌리기·역방향 조회·내보내기가 쉬워야 한다.
5. **독립 서비스**: 엔진은 jsbeob 화면·DB 에 묶이지 않는 별도 서비스다. jsbeob·모악로 앱·jsbooks.wiki·민종협 아카이브·임대 고객이 **같은 엔진을 API 로** 쓰고, 사용처마다 데이터·사전·연결·사용량이 분리된다.
6. **실적이 숫자로 남는다**: 매일 몇 건을 새로 잇고 몇 건이 대기·거절됐는지 기록(실적 보고용).

### 1.2 범위(이번 엔진)
- 찾는 곳: 소개·자료실 글(`articles`), 장소(`places`), 게시글(`posts` — 공개·발행 글), 이후 옛 글 보관함(`legacy_posts`, 엔진 안정 뒤 — 오너 결정 8). 다른 사용처는 자기 자료를 보낸다(2.2).
- 찾는 것: 인용 상자의 출처 줄·인용문, 글 문단 속 `(책 N장 N절)`·`(N편 N장 N절)`·`(N장 N절)`(앞 문맥의 책 잇기)·범위(`5~6절`, `2·5·6절`) 표기, 주석 문단(`[n] …`)·출처 목록 문단(오너 결정 2).
- 잇는 곳: 서재 도서의 장 글과 그 안의 절 블록·문장 위치(`^1-7-64` 같은 위치 표시).

### 1.3 비목표
- 본문(`body_blocks`)을 엔진이 고치지 않는다. 편집진이 편집 화면에서 거는 연결(인용 상자 `source_ref`, 지도 블록 등)은 지금처럼 그대로 둔다.
- AI(LLM) 호출 없음. 엔진은 규칙·사전·글자 대조만 쓴다(Worker 안에서 결정적으로 돌고, 같은 입력이면 같은 결과). AI 는 나중에 '대기 후보 만들기'용으로만 붙일 수 있게 자리만 둔다(→ 2.1 플러그인).
- 엔진은 화면을 갖지 않는다(사용처 화면이 API 결과를 그린다). 임대 고객용 관리 화면은 나중(열린 질문 O3).
- 새 화면 꾸밈·안내 문구를 만들지 않는다. 연결된 인용은 **지금 인용 상자 출처 링크와 같은 모양·같은 동작**이다(→ 6장).
- 도서 원문 교정·판본 확정은 하지 않는다(판본 대조표는 '자료'로 받아 쓴다).

### 1.4 용어
| 용어 | 뜻 |
|---|---|
| **사용처(tenant)** | 엔진을 쓰는 곳. jsbeob·모악로 앱·jsbooks.wiki·민종협 아카이브·임대 고객 — 자료·연결이 서로 분리된다(2.5) |
| **공용 자료** | 모든 사용처가 함께 쓰는 경전 원문·판본 대조·인물/장소/용어 사전(2.6) |
| **출처 자료(source)** | 인용·언급이 들어 있는 글. 사용처가 정한 키(jsbeob: `article:<id>`·`place:<id>`·`post:<id>`·`legacy:<board>:<cid>`) |
| **언급(mention)** | 출처 자료의 한 블록 안 글자 조각. 예: `7장 6절`, `『대순전경』 제1장 7절`, `금산사` |
| **작품(work)** | 판·번역이 달라도 같은 책. 예: 대순전경 |
| **판본(edition)** | 작품의 한 판. 예: 대순전경 초판(1929), 6판(1965) 체계 |
| **위치(locus)** | 작품·판본 안의 인용 단위. 예: `daesoon@6:1.7`(6판 1장 7절) — 2.3 절 |
| **위치 표시(anchor)** | 서재 장 글 안 문장 DOM id. 지금 쓰는 `^1-7-64` (편집 화면 문장 끝 표시) |
| **연결(link)** | 언급 → 대상(위치·장소·글) 한 건. 점수·근거·만든 주체·상태를 가진다 |
| **대상(target)** | 연결이 가리키는 것. 경전이면 위치(locus), 장소면 `places`/`map_points` |
| **확실함** | 자동 연결해도 되는 판정(4.4) |
| **애매함** | 사람이 봐야 하는 판정. 분류 코드가 붙는다(4.5) |
| **못 찾음** | 어느 대상에도 맞지 않음. 화면에 안 나오고 기록·재시도 대상 |
| **판본 대조표** | 판본 A 위치 ↔ 판본 B 위치 (3판 4장 24절 ↔ 6판 4장 ?절) |

---

## 2. 엔진 구조 — 독립 서비스

### 2.1 층 나누기

```
link-engine/                    ← 모악아카이브 엔진. jsbeob 저장소 안 독립 폴더. 밖(jsbeob-api/·src/)을 import 하지 않는다
  core/                         ← 순수 TypeScript(Workers·Node 둘 다 돔), DB 모름
    normalize.ts                글자 정규화(4.2)
    similarity.ts               덮음 비율·n-gram 유사도
    types.ts                    Mention, Candidate, Link, Locus, Verdict …
    matchers/                   찾기 플러그인 — 글자 조각 → 언급 목록
      citation.ts               경전 인용(출처 표기 파싱 + 앞 문맥 책 잇기)
      wiki.ts                   경전 본문 위키 표시 [[ ]] 읽기(3.7)
      place.ts·person.ts·term.ts  장소·인물·용어(사전) — 2단계
    resolvers/
      scripture.ts              번호 → 위치, 인용문 대조, 같은 책 전체 최근접, 판본 대조
      entity.ts                 사전 대상 하나로 정하기(동명이인·동명 장소 가르기)
    judge.ts                    판정: 확실(auto) / 애매(pending + 분류) / 못 찾음
    runner.ts                   한 출처 자료 처리 = matchers → resolvers → judge → 바뀐 점(diff)
    ports.ts                    저장소 약속(아래) — core 는 이것만 안다
    export/jsonld.ts            내보내기 형식(7장)
    fixtures/                   1단계 89건 = 회귀 시험 자료
  service/                      ← 엔진 서비스 Worker(이름·D1 모두 jsbeob 과 별개, 2.4)
    wrangler.toml               Worker `link-engine`, D1 `link-engine-db`, cron
    migrations/                 3.8 의 표(사용처 칸 포함)
    src/api/                    엔진 API v1(2.7): 받기·읽기·검토·내보내기·사용량
    src/auth.ts                 API 키·권한·사용처 확인(2.5)
    src/store/d1.ts             ports 의 D1 구현
    src/cron.ts                 사용처별 예산으로 나눠 돌리기(5장)
  client/                       ← 사용처용 얇은 API 클라이언트(TypeScript) — jsbeob-api·모악로 api 가 같이 씀

jsbeob-api/link/                ← jsbeob 연결부(커넥터) — 엔진 API 의 '한 사용처'일 뿐
  push.ts                       저장된 글 → 글 조각으로 바꿔 보내기, 서재 장 → 공용 서재로 보내기
  render.ts                     화면 그릴 때 그 글의 연결 받아 감싸기(6.2)
  admin.ts                      관리 '연결 대기' 탭 → 엔진 검토 API 중계
```

저장소 약속(`ports.ts`) — core 는 DB 를 모른다(엔진 서비스가 D1 로 구현):

| 포트 | 하는 일 | 엔진 서비스 구현(사용처 칸으로 나뉨) |
|---|---|---|
| `SourceStore` | 바뀐 출처 자료 목록, 한 자료의 글자 조각들(블록 id·필드·글자) | `link_sources`(사용처가 보낸 조각) + `link_dirty` |
| `LociStore` | 작품·판본 사전(별칭), 위치 → 장·절·문장 위치·본문, 같은 책 전체 절 훑기 | `link_works`·`link_editions`·`link_loci`(본문 포함) — 공용 + 사용처 전용 |
| `EntityStore` | 장소·인물·용어 사전(2단계) | `link_entities`·`link_aliases` — 공용 + 사용처 전용(사용처가 자기 장소·인물 목록을 보냄) |
| `LinkStore` | 한 출처의 기존 연결 읽기, 바뀐 점 쓰기, 거절 지문 조회 | `links` |
| `RunLog` | 실행 기록·통계 | `link_runs` |
| `Budget` | 남은 CPU 시간·쿼리 수 | cron 핸들러 |

- **matcher 플러그인 모양**: `{ id: "citation", version: "1", find(fragments, ctx) → Mention[] }`. resolver 도 `{ id, version, resolve(mention, stores) → Candidate[] }`. 엔진 버전 = 플러그인 버전들의 묶음(`cite@1+place@0`) — 바뀌면 전체 재검사 대상(5.2).
- 판정 기준값(4.4)은 코드 상수가 아니라 **사용처별 설정**(`link_tenants.config`)으로 넘긴다 → jsbooks·민종협·임대 고객이 자기 기준을 쓸 수 있다.

### 2.2 사용처별로 같은 엔진을 쓰는 방법(요약)
| 사용처 | 무엇을 보내나 | 무엇을 받나 | 연결 방법 |
|---|---|---|---|
| jsbeob | 글 조각(소개·자료실·장소·게시글), 서재 장 본문(공용 서재 원본), 편집진 연결 | 글마다 연결(화면 감싸기), 역링크, 대기 목록, 통계 | service binding(같은 Cloudflare 계정) + 사용처 키 |
| 모악로 앱 도서 탭 | 자기 장소(지명) 사전, 앱 글(나중) | 장마다 구절별 표시(지명·인물·용어·인용)·구절 역링크(2.8) | 모악로 api Worker 가 service binding 으로 받아 앱에 중계 |
| jsbooks.wiki | 위키 문서 조각, 위키링크·대응표 | 같음 | API 키(HTTPS) |
| 민종협 아카이브·임대 고객 | 자기 자료·자기 경전 | 같음 + 내보내기 | API 키(HTTPS), 사용량 기록(2.5) |

- 엔진 버전·식별자 규칙·공용 자료는 모든 사용처가 같고, 기준값·사전 덮어쓰기·연결·대기·거절은 사용처마다 따로다.
- jsbooks.wiki 는 지금 위키링크(`[[대상|별칭]]`)·대응표(correspondences)를 쓴다. 연결 표는 `origin='editor'` 로 위키링크를 담는다(옛 `verse_links` 의 설계 의도를 이어받음, 3.7).
- **함께 쓰는 자산은 코드보다 '작품 사전'**: 작품·판본·별칭·판본 대조표를 `works.json` 으로 내보내고 받을 수 있게 한다(7.3). 민종협 아카이브에서는 이 사전이 **여러 교단 경전의 공통 식별자 표**가 된다.

### 2.3 고유 식별자 규칙 (작품·판본·권·장·절)

```
<작품>@<판본>:<위치>
daesoon@6:1.7            대순전경 6판 체계 1장 7절
daesoon@1:3.12           대순전경 초판(1929) 3장 12절
cheonji@-:7.3.10         천지개벽경 7편 3장 10절 (판본 하나뿐 → '-')
hwaeundang@-:7.10        화은당실기 7장 10절
hwaeundang@-:pre         화은당실기 서문
bjg60@-:2                증산법종교 60년사 2장 (절 없는 책 → 장 단위)
yonghwa@-:6              용화전경 6장
```

- **작품 키**는 영문 소문자·숫자·`-`, 한 번 정하면 바꾸지 않는다(내보내기·다른 기관이 이 키를 쓴다). 사이트 slug(`대순전경`, `hwaeundang-silgi`)와 별개다 — slug 는 화면 주소라 바뀔 수 있다.
- **위치**는 그 작품이 **인용될 때 쓰는 번호 체계 그대로**(편.장.절 / 장.절 / 장), 점으로 잇는다. 권이 있는 책은 맨 앞에 권. 숫자가 아닌 단위는 정해진 낱말(`pre` 서문, `post` 발문, `app-1` 부록).
- **문장은 식별자에 넣지 않는다.** 문장은 사이트마다 나누는 방법이 다르다(같은 화은당실기 7장 10절이 jsbeob 에서는 문장 `1-7-64`·`1-7-65`…). 문장 위치는 사이트 색인(`link_loci.anchors`)이 풀어 준다.

**지금 쓰는 `^권-장-절` 위치 표시와의 관계** (서재 장 글 184개를 훑은 결과):

| 책 | 절 블록 라벨 | 문장 위치(anchor) 예 | 위치(locus) ↔ anchor |
|---|---|---|---|
| 대순전경(6판 체계) | `7절` | `1-7` | 같다(1:1). `daesoon@6:1.7` ↔ `1-7` |
| 대순전경 초판 | `N절` | `1-1` | 같다. `daesoon@1:1.1` |
| 천지개벽경 | (장 블록 하나에 절 여러 개) | `7-3-10` | 같다. `cheonji@-:7.3.10` ↔ `7-3-10` |
| 화은당실기 | `10절` | `1-7-64`(권-장-**문장 번호**) | **다르다.** 7장 10절 = 절 블록 하나 = 문장 `1-7-64…` → 색인 필요 |
| 동곡비서 | `3절` | `1-1-8` | 다르다(화은당실기와 같은 방식) |
| 용화전경·고부인 신정기 | `N절` | `6-4` | 대체로 같다(색인으로 확인) |
| 증산천사공사기 | `N절` | `107`(일련번호) | 다르다 |
| 증산법종교 60년사 | 없음(글 문단) | 없음 | 장 단위만. 한 장이 여러 글(-1…-8)로 나뉨 → 인용문이 실제 들어 있는 글로 |

→ **위치 색인 `link_loci`** 가 `locus → (장 글 id, 절 블록 id, 문장 위치 목록)` 을 들고 있어, 책마다 다른 위치 표시 규칙을 엔진이 몰라도 된다. 색인은 사용처(지금은 jsbeob 서재)가 장 본문을 엔진에 보낼 때(또는 심야 실행 첫머리에) 절 블록 라벨(`N절`)과 문장 위치에서 만든다. 라벨이 없거나 규칙이 다른 책은 `link_editions.numbering` 에 '라벨에서 읽기 / anchor 에서 읽기' 를 적는다.

### 2.4 독립 서비스 구조
- 엔진은 **별도 Cloudflare Worker `link-engine` + 별도 D1 `link-engine-db`** 로 돈다. jsbeob D1 에는 엔진 표를 만들지 않는다 → 나중에 떼어 낼 때 데이터를 옮길 일이 없다.
- 주소 안: 서비스 **archive.moakro.com**(사업 주체 모악로닷컴, 도메인은 오너가 다시 등록 예정 — 아직 미등록), 엔진 API **api.moakro.com**. 내부 식별자(`link-engine`·`link-engine-db`·`LINK_ENGINE`·`LINK_ENGINE_KEY`)는 이름이 정해져도 그대로 둔다(1장 '이름').
- 엔진이 아는 것은 **사용처가 보내 준 글자 조각**과 **공용·사용처 서재 본문**뿐이다. 사용처 DB 를 직접 읽지 않는다(임대 고객 DB 는 읽을 수도 없다). 그래서 흐름은 '보내기(push)' 다:
  1. 사용처가 글을 저장하면 그 글의 조각(블록 id·필드·글자, 제목·주소·공개 여부)을 `PUT /v1/sources/{key}` 로 보낸다 → 엔진 대기열.
  2. 심야 cron 이 대기열을 사용처별 예산으로 처리해 연결을 만든다.
  3. 사용처는 화면 그릴 때 `GET /v1/sources/{key}/links`, 서랍·역링크·장 주석은 읽기 API 로 받는다.
  4. 연결이 바뀌면 엔진이 사용처에 '바뀐 글 목록'을 알린다(사용처 알림 주소, 서명; jsbeob 은 service binding) → jsbeob 은 페이지 캐시 버전을 올린다(5.6).
- 같은 계정의 사용처(jsbeob·모악로)는 **service binding** 으로 부른다(인터넷을 안 거침, 지연 작음). 바깥 사용처(jsbooks.wiki·임대 고객)는 HTTPS + API 키.
- 엔진이 멈춰도 사용처 화면은 깨지지 않는다: 연결 받기가 실패하면 연결 없이 그린다(지금 화면과 같음). jsbeob 은 받은 연결을 Cache API 에 5분 둔다.
- 사용처 화면(연결 대기 탭, 모악로 도서 탭)은 각 사용처가 만든다. 엔진은 화면을 갖지 않는다(임대 고객용 관리 화면은 나중 — O3).

### 2.5 다중 사용처(테넌트) 분리
| 항목 | 설계 |
|---|---|
| 사용처 | `link_tenants(tenant, name, plan, status, config, webhook)` — `jsbeob`, `moakro`, `jsbooks`, 이후 `minjonghyup` 등. `config` = 판정 기준값·켜는 matcher·첫 언급만 등 |
| 데이터 분리 | 사용처 전용 표는 모두 **맨 앞 칸 `tenant`** 이고 기본키·색인의 앞자리다. 모든 질의는 인증 단계에서 정해진 `tenant` 로만 묶인다(요청 값으로 받지 않음). 공용 표는 `tenant='shared'` |
| 서재·사전 분리 | 사용처는 자기 전용 작품(예: jsbeob 의 『증산법종교 60년사』, 임대 고객의 교단 경전)과 사전 덮어쓰기(별칭 추가·금지, 동명 대상 고르기)를 가진다. 판정 때 `사용처 전용 → 공용` 순으로 찾는다 |
| 연결·대기·거절 | 사용처마다 따로. A 사용처의 거절이 B 의 연결을 지우지 않는다 |
| API 키·권한 | `link_api_keys(key_hash, tenant, scopes, label, created_at, last_used_at, revoked_at)` — 키 원문은 만들 때 한 번만 보여 주고 해시만 저장. 권한: `ingest`(보내기)·`read`(연결 읽기)·`review`(승인·거절)·`export`·`admin`(사전·설정). 같은 계정 사용처도 키를 쓴다(service binding 이어도 사용처 확인은 같게) |
| 사용량 기록(임대 과금 근거) | `link_usage_daily(tenant, day, api_calls, sources_ingested, chars_scanned, links_created, links_reviewed, exports, cpu_ms)` — 요청·실행마다 더한다. 월 합계가 청구·보고 근거. 요금제(`plan`)별 한도(하루 보낼 수 있는 조각 글자 수, 밤 처리 예산)를 넘으면 다음 밤으로 미룸(거절하지 않음) |
| 격리 수준 | 처음엔 **D1 하나 + tenant 칸**(사용처 몇 곳). 큰 임대 고객은 그 고객 전용 D1 을 붙일 수 있게 store 를 `tenant → D1 바인딩` 으로 고른다(D1 은 DB 하나당 용량 상한이 있으므로 그때 확인) |
| 공개 범위 | 사용처는 조각마다 `visibility`(public/private)를 보낸다. 다른 사용처에 보이는 '공용 역링크'(2.6)는 public 조각의 auto·approved 연결 중 사용처가 허락한 것만(`config.share_backlinks`) |

### 2.6 공용 자료 vs 사용처 전용 자료
| 구분 | 자료 | 누가 고치나 |
|---|---|---|
| **공용**(`tenant='shared'`) | 작품·판본 등록(식별자), **경전 원문**(위치 색인 + 본문), 판본 대조표(승인분), 공용 별칭(책 이름), **공용 인물·장소·용어 사전**(위키 표시 220종 분류에서 시작), 이체자·정규화 표 | 공용 관리자(오너). 사용처는 '제안'만 — 사용처에서 승인한 대조표·사전 항목은 공용 대기로 올라가고 오너가 받아들인다 |
| **사용처 전용** | 글 조각(출처 자료), 연결·대기·거절·실행 기록, 사용처 전용 작품(공개 안 한 책), 사전 덮어쓰기, 판정 기준값, 사용량 | 그 사용처(키 권한대로) |
| **공용으로 낼 수 있는 사용처 자료** | public 글의 auto·approved 연결 → '이 구절을 인용한 자료'를 다른 사용처에서도 보여 줌(예: 모악로 앱 구절에서 jsbeob 소개 글로) | 사용처가 `share_backlinks` 로 허락 |

- 공용 경전 원문의 원본은 지금 **jsbeob 서재**다(공개한 책만: 대순전경·화은당실기·천지개벽경·동곡비서 등). jsbeob 연결부가 장 글을 저장할 때 공용 서재로 보낸다(`PUT /v1/works/{work}/editions/{ed}/chapters/{ref}`, 공용 관리 권한). 비공개 책·사내 책(60년사 등 오너가 공용으로 정하지 않은 것)은 jsbeob 전용 작품으로.
- 임대 시 공용 원문에도 저작권·이용 허락이 따르므로 작품마다 `license`·`share_ok` 를 둔다(O4).

### 2.7 엔진 API v1 (모양)
모든 요청: `Authorization: Bearer <사용처 키>`(service binding 도 같은 머리), 응답 JSON, 목록은 `cursor`. 출처 키 `{key}` = 사용처가 정하는 문자열(jsbeob: `article:<id>`, `place:<id>`, `post:<id>`).

| 묶음 | 요청 | 하는 일 |
|---|---|---|
| 보내기 | `PUT /v1/sources/{key}` | `{title, url, visibility, updated_at, fragments:[{block, field, text}]}` — 해시가 같으면 무시, 다르면 대기열 |
|  | `DELETE /v1/sources/{key}` | 출처 삭제(그 연결도 삭제) |
|  | `PUT /v1/works/{work}/editions/{ed}/chapters/{ref}` | 서재 장 본문(`seq` 장 순서·절 라벨·문장 위치·글자) — 위치 색인·역방향 재검사(5.3). 공용 작품은 `shared` 권한 |
|  | `PUT /v1/entities/{kind}/{id}` | 사용처 전용 장소·인물·용어 대상(이름·별칭·주소·좌표) |
|  | `POST /v1/links/editor` | 편집진 연결(사람이 만든 연결) 한 출처 몫 통째로 바꾸기(3.7) |
| 읽기 | `GET /v1/sources/{key}/links` | 화면 그리기용: 블록별 `{surface, occurrence, start, end, target:{type,id,title,url,anchor,anchor_end}, origin}` (auto·approved·editor) |
|  | `GET /v1/targets/{type}/{id}/backlinks` | 이 대상(장 글·장소)을 가리키는 출처 목록 |
|  | `GET /v1/loci/{locus}/backlinks` | 이 구절을 인용한 자료(공용 역링크 포함 여부 `?shared=1`) |
|  | `GET /v1/chapters/{work}/{ref}/annotations` | 장 하나의 구절별 표시·역링크 수(2.8, 모악로 도서 탭) |
|  | `POST /v1/resolve` | 저장 없이 글자 → 언급·후보(편집기 미리보기·시험용, 사용량에 셈) |
| 검토 | `GET /v1/review?status=pending\|auto` · `POST /v1/links/{id}/approve` · `POST /v1/mentions/{key}/reject` · `GET /v1/review/count` | 연결 대기·자동 연결 보기(6.3) |
| 기록 | `GET /v1/stats?from=&to=` · `GET /v1/usage?month=` | 실적 통계(5.7) · 사용량(2.5) |
| 내보내기 | `GET /v1/export?format=jsonld\|csv&since=` · `GET /v1/works.json` | 7장(권한 `export`) |
| 관리 | `POST /v1/run?dry=1` · `PUT /v1/config` | 수동 실행·설정(권한 `admin`) |

### 2.8 모악로 앱 도서 탭에 붙이기
- **지금 모악로**(2026-12-04, `Moakro/moakro` main): 모악로 api Worker 가 **jsbeob 서재 공개 API 를 읽어** 자기 D1 에 책·장·줄을 동기화한다(`books`·`book_chapters`·`book_lines`, 줄마다 jsbeob 문장 위치 `anchor` 를 그대로 열쇠로 씀). 지명 표시도 **자기 방식으로** 계산한다 — 지명 사전(`book_places`·`book_place_terms`)·교정(`book_mark_fixes`, anchor 기준)·줄마다 `marks [[시작, 길이, 지명id, 'text'|'orig'], …]`·장소의 인용 구절(`book_cites`). 이것은 엔진의 **장소 matcher + 구절 역링크와 같은 일**이다.
- **엔진을 붙이면**: 모악로는 `moakro` 사용처가 된다.
  - 보내기: 지명 사전(`book_places`·별칭) → `PUT /v1/entities/place/{id}`(모악로 전용 대상, 좌표·모악로 장소 id 포함), 교정(`book_mark_fixes`) → 그 구절 언급의 거절·다른 대상 승인으로 옮김.
  - 받기: 장 화면은 `GET /v1/chapters/{work}/{ref}/annotations` 를 모악로 api 가 받아 지금 `marks` 와 같은 모양으로 앱에 넘긴다. 앱(`chapter_page.dart`)은 바꿀 것이 거의 없다.
  ```json
  {
    "work": "cheonji", "ref": "<jsbeob 장 글 id>", "text_hash": "…",
    "lines": {
      "7-3-10": {
        "marks": [
          { "start": 12, "len": 3, "field": "orig", "kind": "place",
            "target": { "type": "place", "id": "jm-geumsansa", "title": "금산사", "tenant_ref": "<모악로 장소 id>" } },
          { "start": 0, "len": 2, "field": "text", "kind": "person",
            "target": { "type": "entity", "id": "shared:person/daeseonsaeng", "title": "대선생" } }
        ],
        "cited_by": 2
      }
    }
  }
  ```
  - `start/len` 은 엔진이 가진 그 구절 글자 기준이다. 모악로 줄 글자와 같은지 `text_hash`(구절별)로 확인하고, 다르면 모악로가 `surface` 로 다시 찾는다(엔진이 `surface` 도 함께 줌).
  - 장소 시트의 '인용 구절'(`GET /places/:id/cites`)은 `GET /v1/targets/place/{id}/backlinks` 로 바꾼다.
  - '이 구절을 인용한 자료'(`cited_by`)는 공용 역링크(jsbeob 소개 글 등)를 `?shared=1` 로 받을 수 있다 — 모악로 화면에 넣을지는 모악로 담당(Zio)·오너가 정한다(이 문서는 데이터만).
- 순서: 모악로는 지금 방식 그대로 두고, 엔진 P6(장소 matcher) 이 jsbeob 에서 안정되면 모악로 연결 PR 을 따로 낸다(모악로 저장소, 담당 Zio). 그 전까지 모악로 지명 사전은 엔진 공용 장소 사전의 씨앗으로 받는다(겹치는 장소 확인).

### 2.9 첫 구현은 jsbeob 에서 — 떼어 내기 쉬운 경계
- **P1~P5 는 jsbeob 저장소 안 `link-engine/` 폴더**에서 만든다(오너 지시). 하지만 경계는 처음부터 서비스 모양이다:
  1. `link-engine/` 은 `jsbeob-api/`·`src/` 를 import 하지 않는다(P1 시험에 검사 한 줄).
  2. 엔진 데이터는 처음부터 **엔진 전용 D1**(`link-engine-db`)에만 있다. jsbeob D1 에는 엔진 표가 없다.
  3. jsbeob 은 엔진을 **API(service binding)로만** 부른다. jsbeob 코드가 엔진 표를 SQL 로 직접 읽는 일은 없다.
  4. 엔진 Worker 는 처음부터 `tenant` 칸·API 키·사용량 기록을 갖는다(사용처가 jsbeob 하나여도).
- 이 네 가지를 지키면 '떼어 내기' = `link-engine/` 폴더를 새 저장소 `Moakro/link-engine`(이름은 그때 정함, 비공개)로 옮기고 배포 명령 위치만 바꾸는 일이다(데이터 이동 없음).
- **저장소를 떼는 시점**: 두 번째 사용처(모악로 도서 탭 또는 jsbooks.wiki)를 붙이는 PR 직전. 그 전에 떼면 두 저장소를 오가며 고치는 비용만 는다.

---

## 3. 데이터 모델

### 3.1 표 한눈에
아래 표는 모두 **엔진 D1** 에 있고, 사용처 전용 표는 맨 앞 칸이 `tenant` 다(2.5, 정의는 3.8). 사용처·키·사용량 표(`link_tenants`·`link_api_keys`·`link_usage_daily`)와 받은 글 조각 `link_sources`, 대상 사전 `link_entities` 가 더 있다.

| 표 | 역할 | 행 수(예상) |
|---|---|---|
| `link_works` | 작품 사전(키·이름·기본 판본·번호 체계) | 수십 |
| `link_editions` | 판본(작품별, 서재 도서 글과 연결) | 수십 |
| `link_aliases` | 별칭 사전(책 이름 별칭, 이후 장소·인물·용어) | 수백 |
| `link_loci` | 위치 색인(locus → 장 글·절 블록·문장 위치) | 서재 절 수 ≈ 5천 |
| `link_edition_map` | 판본 대조표 | 판본 쌍마다 절 수 |
| `links` | **연결 표**(본체) | 수천~수만 |
| `link_dirty` | 다시 볼 출처 자료 대기열 | 그때그때 |
| `link_state` | 출처 자료별 마지막 처리(해시·엔진 버전·실패 수) | 출처 자료 수 |
| `link_runs` | 실행 기록·통계 | 하루 몇 행 |

### 3.2 연결 표 `links`

| 칸 | 뜻 |
|---|---|
| `id` | 연결 id(짧은 무작위) |
| `matcher` | `cite`·`wiki`(경전 본문 위키 표시, 3.7)·`place`·`person`·`term` |
| `tenant` | 사용처 |
| `src_key` | 출처 자료(사용처가 정한 키, 예 `article:<id>`) |
| `src_block` | 블록 id(블록 없는 옛 글은 `''`) |
| `src_field` | `text`(문단 글자)·`source`(인용 상자 출처 줄)·`quote`(인용문 전체)·`note`(주석 문단)·`list`(출처 목록 문단) |
| `surface` | 본문에 나온 글자 그대로(`7장 6절`) — 화면은 이 글자를 찾아 감싼다 |
| `occurrence` | 같은 블록·필드에서 같은 글자의 몇 번째 |
| `start_at`·`end_at` | 글자 위치(힌트). 그림 때는 `surface`+`occurrence` 가 우선 |
| `tgt_type`·`tgt_id` | `locus`(경전 위치) / `chapter`(장 단위) / `entity`(장소·인물·용어 대상) / `page`(사용처의 다른 글 — 편집진 참조 블록) |
| `tgt_anchor`·`tgt_anchor_end` | 강조할 첫 문장 위치, 범위면 끝 문장 위치(색인에서 풀어 저장 → 화면 그릴 때 조회 없이 씀) |
| `tgt_chapter` | 장 id(서랍 카드 열기용, 색인에서 풀어 저장) |
| `score` | 0~1 |
| `evidence` | JSON 근거: 파싱 결과(책·편·장·절, 책을 어디서 이었나), 덮음 비율, 같은 책 최근접 절과 점수, 판본 대조 사용 여부, 엔진 버전 |
| `ambiguity` | 애매함 분류 코드(4.5), 대기일 때만 |
| `origin` | `engine`(자동) / `human`(관리 화면에서 사람이 고르거나 승인) / `editor`(편집 화면 블록 표시·위키 표시에서 옮겨 담은 것, 3.7). 우선순위 editor > human > engine |
| `status` | `auto` 자동 연결 / `pending` 대기 / `approved` 승인 / `rejected` 거절 / `unresolved` 못 찾음 / `stale` 본문이 바뀌어 글자를 못 찾음(재검사 대기) / `reverted` 실행 단위 되돌림 |
| `mention_key` | `matcher|src|block|field|정규화 글자|occurrence` 해시 — 한 언급 |
| `fingerprint` | `matcher|src|block|field|정규화 글자|대상` 해시 — **거절 기억** 키(occurrence 를 빼서 글자 앞뒤가 바뀌어도 유지) |
| `engine_ver`·`run_id` | 만든 엔진 버전·실행 |
| `created_at`·`updated_at`·`reviewed_by`·`reviewed_at` | 시각·검토자 |

- **화면에 나오는 것 = `status IN ('auto','approved')`.** 대기·거절·못 찾음은 화면에 안 나온다.
- 한 언급에 후보가 여럿이면 `pending` 행이 여럿(같은 `mention_key`). 하나를 승인하면 나머지는 `rejected`(지문 기억).
- 거절 기억: 새로 찾은 후보의 `fingerprint` 가 `rejected` 로 있으면 만들지 않는다. 블록 글자가 바뀌어도 같은 글자·같은 대상이면 다시 안 나온다.
- 되돌리기: 한 건 = 관리 화면 '자동 연결' 보기에서 거절(6.3). 한 번의 실행 전체 = `UPDATE links SET status='reverted' WHERE tenant=? AND run_id=? AND origin='engine' AND status='auto'`(오너 승인 뒤 SQL, 화면 없음).

### 3.3 작품·판본·별칭·색인·대조표
- `link_works(tenant, work, title, default_edition, numbering, license, share_ok, meta)` — numbering 예: `장.절`, `편.장.절`, `장`.
- `link_editions(tenant, work, edition, label, book_ref, book_url, numbering_source('label'|'anchor'), note)` — 원본 서재(지금은 jsbeob)의 책 글 하나 = 판본 하나. 예: `('daesoon','6','6판(1965) 체계',<대순전경 책 id>)`, `('daesoon','1','초판(1929)',<대순전경 초판 책 id>)`.
- `link_aliases(alias, kind, target, qualifier, weight, PK(alias, kind, target))` — `kind='work'` 이면 target 은 `work@edition` 또는 `work`. `qualifier` 는 저자·교단 같은 가르는 말(예: `정영규` → 서재에 없는 다른 『천지개벽경』 — 오너 결정 11로 서재에 넣지 않으므로 늘 '못 찾음'). `weight<0` 은 **금지 별칭**(예: `전경` 은 대순진리회 『전경』이므로 대순전경으로 잇지 않음).
- `link_loci(tenant, locus, work, edition, loc, level, chapter_ref, chapter_url, block_id, sentences JSON(문장 위치+글자), text_hash)` — 엔진이 사용처 DB 를 못 읽으므로 **본문을 함께 둔다**(서재 원문 약 5천 절, 수 MB).
- `link_edition_map(from_locus, to_locus, relation('same'|'part'|'merge'|'moved'), score, source, status('proposed'|'approved'|'rejected'), reviewed_by, reviewed_at, PK(from_locus, to_locus))` — `source` 는 `text-sim@1`(엔진이 두 판 본문을 대조해 만든 제안) 또는 `paper:고남식2016` 같은 출처.

### 3.4 판본 대조표 — 대순전경 사례
- 서재에는 **대순전경(6판 체계, 9장 859절)** 과 **대순전경 초판(1929, 13장 체제)** 이 따로 있다. 판본 조사(2026-12-01) 결론: 서재 '대순전경'은 3판(1947, 731절)이 아니라 6판(1965) 체계(7~12판과 장·절 번호 같음).
- 사이트 글·옛 글은 3판·초판·6판 번호가 섞여 인용될 수 있다(옛 글 '대순전경' 언급 383편). 그래서:
  1. **초판 ↔ 6판 대조표**는 두 책이 모두 서재에 있으므로 엔진이 **본문 대조로 제안**을 만든다(절마다 상대 판에서 가장 비슷한 절, 점수). 사람은 점수가 낮은 것만 본다. **오너 결정 9: 판본 대조는 나중**(엔진 안정 뒤, 8장 P10). 서재 '대순전경' 판 표기는 Item 192 에서 따로 정한다.
  2. **3판 ↔ 6판**은 3판 본문이 서재에 없으므로 논문 등 출처로 받은 것만 넣는다(`source='paper:…'`). 3판 장별 절 수(30/120/136/148/42/145/21/58/31)를 알므로, **번호가 6판 범위를 넘는 인용**(예: 1장 31절 이상은 3판에 없음, 반대로 3장 137절 이상은 3판에 없음)은 판 판별 단서로 쓴다.
  3. 인용에 판 표기가 없으면 **기본 판본(6판)** 으로 먼저 맞추고, 글자가 안 맞으면 대조표로 다른 판 위치를 찾아본다 → 맞으면 **애매(A3 판본 번호)** 로 대기. 판본 대조로 옮긴 연결은 자동으로 하지 않는다.

### 3.5 증분 처리 표
- `link_dirty(tenant, src_key, reason('saved'|'sweep'|'loci'|'engine'|'manual'), queued_at)`.
- `link_state(tenant, src_key, blocks_hash, engine_ver, scanned_at, fail_count, last_error)`.
- `link_runs(id, tenant, started_at, finished_at, trigger('cron'|'manual'), engine_ver, sources_scanned, mentions_found, links_auto, links_pending, links_unresolved, links_stale, links_removed, errors, cpu_ms, queries, note)`.

### 3.6 기존 표와의 관계
| 기존 표 | 지금 하는 일 | 계획 |
|---|---|---|
| `content_refs` (79행: 글 49·장소 17·지도 장소 13) | 편집 화면 저장 때 블록의 `ref`/`source_ref`/지도 장소를 색인. 역링크(`/api/content/backlinks`)·지도 장소 사용 확인(삭제 막기)·검색 제목 보강에 쓰임. 기본키가 블록당 1행 | **병행 — jsbeob 에 그대로 둔다**(3.7). 엔진이 별도 서비스가 되었으므로 지도 장소 삭제 막기 같은 jsbeob 안 확인은 로컬 색인이 맞다. 같은 내용을 엔진에 '편집진 연결'로 보내(`POST /v1/links/editor`) 역링크·내보내기·공용 역링크가 한곳에서 나오게 한다. 엔진은 편집진 연결이 있는 언급을 새로 잇지 않고 **검증만** 한다(어긋나면 대기 `A7`) |
| `verse_links` (0행) | 2026-11-14 '경전 문장 → 다른 자료' 관련링크용으로 표만 만듦. 코드 사용처 없음 | 엔진 `links` 가 같은 일을 더 넓게 한다(출처 = 경전 장 글의 절 블록, `origin='editor'` 로 위키 표시). **jsbeob D1 에서 지운다**(P3, 운영 0행 확인: 2026-12-04, 적용 직전 다시 확인) |
| `tag_links` (43행) | 태그(테마) 안 장소·글 묶음과 순서·이름 덮어쓰기 — 사람이 고르는 '소속' | **그대로 둔다**(언급이 아니라 편성). 2단계에서 jsbeob 연결부가 장소 대상을 보낼 때 `tag_links.label`(테마 안 이름)을 별칭으로 함께 보낸다. '이 장소를 언급한 자료'는 `links` 에서 나온다 |

### 3.7 기존 연결 흡수 — '사람이 만든 연결'로 이관

지금 사이트의 연결은 모두 **글 데이터 안에 직접 박혀** 있다(운영 SELECT, 2026-12-04):

| 기존 연결 | 어디에 | 규모 | 만든 방법 |
|---|---|---|---|
| ① 인용 상자 출처 `source_ref {kind,id,anchor}` | 출처 글 `body_blocks` | 도서 18건(1단계 이전 13 + 2026-12-04 SQL 5), 주문 20건 | 편집 화면, 일부 운영 SQL |
| ② 경전 본문 위키 표시 `[[대상]]`·`[[대상\|별칭]]` | 서재 장 글 절 문장 | **2,409개, 장 글 119개**(화은당실기·천지개벽경·동곡비서), 화면 이름 220종 | jsbooks 에서 가져옴. 지금은 `wikiText` 가 `span.wikiref`(초록 글자)로만 그림 — 연결 아님 |
| ③ 지도·장소·글 참조 블록(`point`, `ref`) | 출처 글 `body_blocks` | 지도 장소 13, 글·장소 참조 | 편집 화면 |

**이관 원칙**
1. 기존 연결은 지우지 않고 **연결 표에 `origin='editor'`, `status='approved'` 로 옮겨 담는다**(편집진이 손으로 건 것 = 사람이 만든 연결).
2. **우선순위: `editor` > `human`(대기 화면 승인) > `engine`(자동).** 같은 언급(같은 블록·필드·글자)에 편집진 연결이 있으면 엔진은 후보를 만들지 않고 검증만 하며, 다르면 대기 A7 로 올린다(편집진 연결을 엔진이 바꾸지 않는다).
3. 블록 안 표시(`source_ref`, `point`, `ref`)는 **편집 화면의 입력 방법으로 그대로 둔다**(오너 결정 16 — 지금은 파생 색인 유지). 저장할 때 jsbeob 은 지금처럼 `content_refs` 를 다시 쓰고, 같은 내용을 엔진에 '편집진 연결'로 보낸다(`POST /v1/links/editor`, 그 출처 몫 통째로 바꾸기). 역링크·내보내기는 엔진 연결 표에서 나온다.
4. 2026-12-04 운영 SQL 로 넣은 인용 상자 5건처럼 **엔진 일을 사람이 SQL 로 대신한 것**도 블록에 남아 있으므로 ①과 같이 `editor` 로 옮긴다. 블록에서 `source_ref` 를 빼서 연결 표에만 두는 '완전 분리'는 하지 않는다(오너 결정 16, 엔진 안정 뒤 다시 판단).

**`content_refs` 와의 관계 — 병행(jsbeob 로컬 색인 유지)**
| 단계 | jsbeob | 엔진 |
|---|---|---|
| P3 | 저장 때 `content_refs`(그대로) + 엔진에 편집진 연결 보내기. 한 번 '전체 보내기'로 기존 79행 + 블록 표시 + 위키 표시를 옮김 | `links(origin='editor', status='approved')` |
| P3 이후 | 지도 장소 삭제 막기(`usersOfPoint`, branch.ts)·검색 제목 보강(`refTitles`)은 `content_refs` 로 계속(로컬 확인이 빠르고 엔진 장애와 무관). 역링크(`publicBacklinks`)는 엔진 역링크 API 로 바꾼다 | 역링크·내보내기·공용 역링크의 한 원천 |

- 처음 초안(PR #104)은 `content_refs` 를 `links` 로 대체하려 했으나, 엔진이 jsbeob 밖 서비스가 되면서 jsbeob 안의 무결성 확인(삭제 막기)을 남의 서비스에 기대지 않도록 **병행**으로 바꿨다. 두 쪽이 어긋나지 않게 시험에서 `content_refs` 와 엔진 editor 연결의 (출처, 대상) 집합을 비교한다.

**위키 표시 `[[ ]]` → 인물·장소·용어 연결의 씨앗**
- 화면 이름 상위: 인물 `대선생` 149·`최수운`·`차경석`·`전명숙`·`최익현`·`김형렬`·`박공우`·`진묵`·`공자`, 장소 `구릿골` 90·`대흥리`·`금산사`·`고부`/`古阜`·`원평`·`모악산`·`백암리`, 용어 `선천`/`先天`·`후천`/`后天`·`천지대공사`/`天地大公事`·`천지대신문`·`해원`/`解寃`·`상생`·`시천주`·`태을주`/`太乙呪`, 해 `기유년`·`무신년`.
- 이관: 표시 하나 = `matcher='wiki'` 언급 하나(출처 = 장 글·절 블록·`src_field='text'`, `surface` = 화면 이름). 대상 이름이 사이트 대상 하나로 바로 풀리면(장소 `places`·`map_points` 이름, 인물 소개 글 제목) `origin='editor', status='approved'` 연결. 풀리지 않으면 `unresolved` 로 두고 대상은 이름 그대로 기억한다(대상 페이지가 생기면 재시도 — 5.3).
- 사전 씨앗: `[[대상|별칭]]` 쌍과 한글·한자 쌍(`선천`↔`先天`)에서 **별칭 사전 초안**을 만든다(220종 → 사람 분류: 인물/장소/용어/해·연도/연결 안 함). 이 분류는 **워커가 분류안을 만들어 오너가 확인**한다(오너 결정 17). 확인되면 **공용** `link_entities`·`link_aliases(kind='person'|'place'|'term')` 가 되어, 2단계 matcher 가 **표시가 없는 다른 글**(대순전경·소개 글 등)에서 같은 이름을 찾는다.
- 화면: 풀린 위키 표시는 `span.wikiref` 대신 다른 연결과 같은 `ref-drawer` 링크로(초록 글자 → 링크 모양은 지금 글자 연결과 같게), 안 풀린 것은 지금처럼 `span.wikiref`. jsbooks.wiki 도 같은 표시를 쓰므로 이 이관 규칙이 그대로 jsbooks 사용처의 적용 규칙이 된다. 모악로 지명 사전(2.8)도 같은 공용 장소 사전으로 합친다.
- matcher 목록에 `wiki` 를 더한다(표 `CHECK` 에 포함): 경전 본문 위키 표시는 찾기가 아니라 '읽기'라 점수 1.0, 판정은 대상 풀이에서만.
- **풀이(h) 줄(2026-12-08)**: 절 블록 출처 글자는 줄마다 원문(t) → 풀이(h) 순서(화면 순서)로 이은 것이고(`jsbeob-api/wiki.ts` `verseParts`), 풀이 줄의 위키 표시도 원문 줄과 똑같이 표시마다 편집진 연결(화면 있으면 approved)이다. **풀이 줄은 표시만 쓴다**(오너 결정 2026-12-09): 풀이 글자 자리는 글자 조각의 `skip` 으로 보내 장소·인물·용어 자동 찾기(자동·연결 대기 모두)에서 뺀다. 원문 줄 자동 찾기는 지금 규칙(첫 언급만·확실한 것만 자동) 그대로. 서재 위치 색인(`chapterBlocks`)은 원문만. 대상 화면 역링크는 출처(장 글)마다 하나로 묶어 보인다(`publicBacklinks`).
- **세 겹 괄호 `[[[시천주]]]`**: jsbooks 자동 위키 적용(jsbooks #32)이 원문 대괄호 `[시천주]`·`[천지대신문(天地大神門)]` 의 안쪽 이름만 감싼 모양이다(동곡비서 4곳). 표시 안쪽에는 `[` `]` 가 없다는 규칙(`\[\[([^\[\]]+)\]\]`)으로 읽어 가운데 `[[시천주]]` 가 표시, 바깥 괄호는 원문 글자다. 본문은 고치지 않는다.

### 3.8 엔진 D1 마이그레이션 초안 (적용 금지)

> **P2(2026-12-04) 반영**: 이 초안은 `link-engine/service/migrations/0001_init.sql` 로 옮겨 다듬었고, 이제 그 파일이 기준이다. 달라진 점 — `link_works`·`link_aliases` 에 `ord`(사전 순서, 같은 길이 별칭의 우선순위), `link_aliases.meta`(short·requires_prior·note)와 가르는 말 행(`qualifier` 칸이 있는 행: alias=작품 키), `link_editions.book_title`·`numbering_source='chapter'`, `link_loci.chapter_title`·`ord` 와 기본키 `(tenant, chapter_ref, locus)`(장 단위 책은 한 장이 여러 글로 나뉨). 시드는 `0002_seed.sql`(core `SEED` 에서 생성). 키 권한에 `shared`(공용 서재 쓰기)를 더했다.

엔진 전용 D1(`link-engine-db`)의 표다. jsbeob D1 에는 만들지 않는다(2.9). 사용처 전용 표는 모두 `tenant` 가 맨 앞 칸이고, 공용 자료는 `tenant='shared'`. 사용처의 글·사용자 id 는 남의 DB 것이라 외래키를 걸지 않는다.

```sql
-- 모악아카이브 엔진 D1 초안 (2026-12-04) — 적용 금지. P2 에서 link-engine/service/migrations/ 로 옮겨 다듬는다.
-- 사용처·키·사용량
CREATE TABLE IF NOT EXISTS link_tenants (
  tenant     TEXT PRIMARY KEY,                     -- 'shared'(공용), 'jsbeob', 'moakro', 'jsbooks' …
  name       TEXT NOT NULL,
  plan       TEXT NOT NULL DEFAULT 'internal',     -- internal | lease-basic … (요금제·한도)
  status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','closed')),
  config     TEXT NOT NULL DEFAULT '{}',           -- JSON: 판정 기준값, 켜는 matcher, first_mention_only, share_backlinks …
  webhook    TEXT,                                 -- 바뀐 글 알림 주소(같은 계정은 'binding:<이름>')
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS link_api_keys (
  key_hash     TEXT PRIMARY KEY,                   -- SHA-256(키). 원문은 만들 때 한 번만 보여 줌
  tenant       TEXT NOT NULL REFERENCES link_tenants(tenant),
  scopes       TEXT NOT NULL,                      -- 'ingest,read,review,export,admin' 중 일부
  label        TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT,
  revoked_at   TEXT
);
CREATE TABLE IF NOT EXISTS link_usage_daily (
  tenant           TEXT NOT NULL,
  day              TEXT NOT NULL,                  -- 한국 날짜 YYYY-MM-DD
  api_calls        INTEGER NOT NULL DEFAULT 0,
  sources_ingested INTEGER NOT NULL DEFAULT 0,
  chars_scanned    INTEGER NOT NULL DEFAULT 0,
  links_created    INTEGER NOT NULL DEFAULT 0,
  links_reviewed   INTEGER NOT NULL DEFAULT 0,
  exports          INTEGER NOT NULL DEFAULT 0,
  cpu_ms           INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant, day)
);
-- 작품·판본·별칭·대상 사전 (tenant='shared' 공용 + 사용처 전용/덮어쓰기)
CREATE TABLE IF NOT EXISTS link_works (
  tenant          TEXT NOT NULL,
  work            TEXT NOT NULL,                   -- daesoon, hwaeundang … (바꾸지 않음)
  title           TEXT NOT NULL,
  default_edition TEXT NOT NULL DEFAULT '-',
  numbering       TEXT NOT NULL,                   -- '장.절' | '편.장.절' | '장'
  license         TEXT,                            -- 이용 허락 표기
  share_ok        INTEGER NOT NULL DEFAULT 0,      -- 임대 사용처에 원문 제공 가능
  meta            TEXT,
  PRIMARY KEY (tenant, work)
);
CREATE TABLE IF NOT EXISTS link_editions (
  tenant           TEXT NOT NULL,
  work             TEXT NOT NULL,
  edition          TEXT NOT NULL,                  -- '6', '1', '-'
  label            TEXT NOT NULL,                  -- '6판(1965) 체계'
  book_ref         TEXT,                           -- 원본 사용처의 책 id(jsbeob 책 글 id)
  book_url         TEXT,                           -- 원본 서재 주소
  numbering_source TEXT NOT NULL DEFAULT 'label' CHECK (numbering_source IN ('label','anchor')),
  note             TEXT,
  PRIMARY KEY (tenant, work, edition)
);
CREATE TABLE IF NOT EXISTS link_aliases (
  tenant    TEXT NOT NULL,
  alias     TEXT NOT NULL,                         -- 정규화한 글자
  kind      TEXT NOT NULL CHECK (kind IN ('work','place','person','term')),
  target    TEXT NOT NULL,                         -- work: 'daesoon'·'daesoon@1' / 그 밖: link_entities 의 '<tenant>:<kind>/<id>'
  qualifier TEXT,                                  -- 저자·교단 등 가르는 말
  weight    REAL NOT NULL DEFAULT 1,               -- < 0 이면 금지 별칭(사용처가 공용 별칭을 끌 때도)
  PRIMARY KEY (tenant, alias, kind, target)
);
CREATE TABLE IF NOT EXISTS link_entities (
  tenant     TEXT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('place','person','term')),
  id         TEXT NOT NULL,                        -- 사용처의 대상 id(jsbeob 장소 id, 모악로 지명 'jm-guritgol' …)
  title      TEXT NOT NULL,
  url        TEXT,                                 -- 사용처 화면 주소
  meta       TEXT,                                 -- JSON: 좌표, 한자 이름, 사용처 장소 id …
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tenant, kind, id)
);
-- 위치 색인(본문 포함 — 엔진은 사용처 DB 를 못 읽으므로 받은 본문을 둔다)
CREATE TABLE IF NOT EXISTS link_loci (
  tenant      TEXT NOT NULL,                       -- 'shared' 또는 사용처 전용 작품의 사용처
  locus       TEXT NOT NULL,                       -- daesoon@6:1.7
  work        TEXT NOT NULL,
  edition     TEXT NOT NULL,
  loc         TEXT NOT NULL,                       -- 1.7
  level       TEXT NOT NULL CHECK (level IN ('chapter','verse')),
  chapter_ref TEXT NOT NULL,                       -- 원본 서재의 장 id(jsbeob 장 글 id)
  chapter_url TEXT,
  block_id    TEXT,                                -- 절 블록 id(장 단위면 NULL)
  sentences   TEXT NOT NULL DEFAULT '[]',          -- JSON: [{"a":"1-7-64","t":"…"}, …] 문장 위치와 글자
  text_hash   TEXT NOT NULL,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tenant, locus)
);
CREATE INDEX IF NOT EXISTS idx_link_loci_chapter ON link_loci (tenant, chapter_ref);
CREATE INDEX IF NOT EXISTS idx_link_loci_work ON link_loci (tenant, work, edition, loc);
CREATE TABLE IF NOT EXISTS link_edition_map (
  tenant      TEXT NOT NULL,                       -- 'shared' 이 기본, 사용처 제안은 그 사용처 → 오너가 공용으로 받아들임
  from_locus  TEXT NOT NULL,
  to_locus    TEXT NOT NULL,
  relation    TEXT NOT NULL CHECK (relation IN ('same','part','merge','moved')),
  score       REAL,
  source      TEXT NOT NULL,                       -- 'text-sim@1' | 'paper:…' | 'human'
  status      TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','rejected')),
  reviewed_by TEXT,
  reviewed_at TEXT,
  PRIMARY KEY (tenant, from_locus, to_locus)
);
-- 출처 자료(사용처가 보낸 글 조각)
CREATE TABLE IF NOT EXISTS link_sources (
  tenant      TEXT NOT NULL,
  src_key     TEXT NOT NULL,                       -- 'article:<id>' 등, 사용처가 정함
  title       TEXT,
  url         TEXT,
  visibility  TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','private')),
  fragments   TEXT NOT NULL,                       -- JSON: [{"block":"…","field":"text","text":"…"}, …]
  blocks_hash TEXT NOT NULL,
  src_updated_at TEXT,
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tenant, src_key)
);
-- 연결 표
CREATE TABLE IF NOT EXISTS links (
  tenant         TEXT NOT NULL,
  id             TEXT NOT NULL,
  matcher        TEXT NOT NULL CHECK (matcher IN ('cite','wiki','place','person','term')),
  src_key        TEXT NOT NULL,
  src_block      TEXT NOT NULL DEFAULT '',
  src_field      TEXT NOT NULL DEFAULT 'text' CHECK (src_field IN ('text','source','quote','note','list')),
  surface        TEXT NOT NULL,
  occurrence     INTEGER NOT NULL DEFAULT 1,
  start_at       INTEGER,
  end_at         INTEGER,
  tgt_type       TEXT NOT NULL CHECK (tgt_type IN ('locus','chapter','entity','page')),
  tgt_id         TEXT NOT NULL,                    -- locus: 'daesoon@6:1.7' / chapter: 장 id / entity: '<tenant>:<kind>/<id>' / page: 사용처 글 키
  tgt_chapter    TEXT,                             -- 서랍으로 열 장 id
  tgt_anchor     TEXT NOT NULL DEFAULT '',
  tgt_anchor_end TEXT NOT NULL DEFAULT '',
  score          REAL,
  evidence       TEXT,
  ambiguity      TEXT,
  origin         TEXT NOT NULL CHECK (origin IN ('engine','human','editor')),
  status         TEXT NOT NULL CHECK (status IN ('auto','pending','approved','rejected','unresolved','stale','reverted')),
  mention_key    TEXT NOT NULL,
  fingerprint    TEXT NOT NULL,
  engine_ver     TEXT NOT NULL,
  run_id         INTEGER,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_by    TEXT,                             -- 사용처 사용자 id(엔진은 이름을 모름)
  reviewed_at    TEXT,
  PRIMARY KEY (tenant, id),
  UNIQUE (tenant, mention_key, tgt_type, tgt_id)
);
CREATE INDEX IF NOT EXISTS idx_links_src ON links (tenant, src_key, status);
CREATE INDEX IF NOT EXISTS idx_links_tgt ON links (tenant, tgt_type, tgt_id, status);
CREATE INDEX IF NOT EXISTS idx_links_tgt_chapter ON links (tenant, tgt_chapter, status);
CREATE INDEX IF NOT EXISTS idx_links_status ON links (tenant, status, created_at);
CREATE INDEX IF NOT EXISTS idx_links_fp ON links (tenant, fingerprint, status);
CREATE INDEX IF NOT EXISTS idx_links_shared ON links (tgt_type, tgt_id, status);  -- 공용 역링크(사용처를 넘는 조회)
-- 대기열·처리 상태·실행 기록·잠금
CREATE TABLE IF NOT EXISTS link_dirty (
  tenant    TEXT NOT NULL,
  src_key   TEXT NOT NULL,                         -- 서재 장이면 'chapter:<ref>'
  reason    TEXT NOT NULL,                         -- saved | sweep | loci | engine | manual
  queued_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tenant, src_key)
);
CREATE TABLE IF NOT EXISTS link_state (
  tenant      TEXT NOT NULL,
  src_key     TEXT NOT NULL,
  blocks_hash TEXT NOT NULL,
  engine_ver  TEXT NOT NULL,
  scanned_at  TEXT NOT NULL,
  fail_count  INTEGER NOT NULL DEFAULT 0,
  last_error  TEXT,
  PRIMARY KEY (tenant, src_key)
);
CREATE TABLE IF NOT EXISTS link_runs (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant           TEXT NOT NULL,
  started_at       TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at      TEXT,
  trigger          TEXT NOT NULL,                  -- cron | manual
  engine_ver       TEXT NOT NULL,
  sources_scanned  INTEGER NOT NULL DEFAULT 0,
  mentions_found   INTEGER NOT NULL DEFAULT 0,
  links_auto       INTEGER NOT NULL DEFAULT 0,
  links_pending    INTEGER NOT NULL DEFAULT 0,
  links_unresolved INTEGER NOT NULL DEFAULT 0,
  links_stale      INTEGER NOT NULL DEFAULT 0,
  links_removed    INTEGER NOT NULL DEFAULT 0,
  errors           INTEGER NOT NULL DEFAULT 0,
  cpu_ms           INTEGER,
  queries          INTEGER,
  note             TEXT
);
CREATE INDEX IF NOT EXISTS idx_link_runs_tenant ON link_runs (tenant, started_at);
CREATE TABLE IF NOT EXISTS link_lock (
  name       TEXT PRIMARY KEY,                     -- 'cron'
  run_id     INTEGER,
  expires_at TEXT NOT NULL
);
```

- 데이터 시드: `link_tenants`(`shared`, `jsbeob`), 공용 `link_works`·`link_editions`(공개한 서재 책) + jsbeob 전용 작품(『증산법종교 60년사』 등, 오너가 공용으로 정하지 않은 책), 책 별칭(4.1). API 키는 시드에 넣지 않고 배포 뒤 관리 명령으로 만들어 `wrangler secret` 으로 jsbeob 에 넣는다.
- `link_loci`·`link_sources` 는 마이그레이션이 아니라 사용처 보내기로 채운다(jsbeob 연결부의 첫 '전체 보내기' 명령).
- jsbeob D1 쪽 변경: `verse_links` 삭제(운영 0행, 2026-12-04 확인 — 적용 직전 다시 확인)만. `content_refs` 는 그대로(3.7).

---

## 4. 맞추기 규칙 (경전 인용)

### 4.1 출처 표기 파싱
1. **책 이름 찾기** — 별칭 사전으로 가장 긴 것부터. 1단계에서 실제로 나온 모양:
   - `『대순전경』 제1장 7절`, `『화은당실기』 제7장 5절`, `『증산법종교 60년사』 제2장 — 선사님 마지막 말씀`, `『용화전경』 제6장 정씨사모`(장 이름), `『화은당실기』 서문`
   - `천지개벽경 7편 3장 10절`, `화은당실기 6장 5~6절`, `화은당실기(7장 18절)`, `정영규, 『천지개벽경』 1장 10절`
   - 초기 별칭: 대순전경(`대순전경`, `대순`), 화은당실기(`화은당실기`, `실기`는 앞에 화은당실기가 나온 글에서만), 천지개벽경(`천지개벽경`, `개벽경`), 동곡비서, 용화전경, 고부인 신정기(`고부인신정기`), 증산천사공사기(`공사기`), 상제님 유서, 증산법종교 60년사(`60년사`). **금지 별칭**: `전경`(대순진리회 『전경』), `도전`(증산도 『도전』 — 서재에 없음 → 못 찾음으로).
   - **가르는 말**: 책 이름 앞 저자(`정영규, 『천지개벽경』`)가 서재 판본의 저자와 다르면 같은 작품으로 잇지 않는다 → 애매(A4) 또는 못 찾음. 1단계의 못 찾음 1건이 이 경우다.
2. **번호 읽기** — `제?N편? 제?N장 N절`, 범위 `N~M절`·`N-M절`, 나열 `N·M·K절`, 한자 숫자(`七章`)·`제N장` 의 `제`, 장 이름(`제6장 정씨사모`), `서문`·`발문`. 편 없는 표기가 편이 있는 책(천지개벽경)에 오면 앞 문맥에서 편을 잇거나 애매(A6).
3. **앞 문맥 책 잇기** — `(7장 6절)` 처럼 책이 없으면:
   - 같은 블록 안 앞에 나온 책을 잇는다(가장 가까운 것).
   - 같은 블록에 없으면 **같은 소제목 아래 앞 블록**까지 거슬러 간다. 소제목·인용 상자 경계를 넘지 않는다.
   - 이은 책은 근거에 `carried_from: <블록 id>` 로 남긴다. 블록을 넘어 이은 것은 글자 대조(4.3)를 통과해야 자동, 아니면 애매(A5).
   - 1단계: 본부·금산사 글의 `7장 6절` 등 20곳 모두 이 규칙으로 맞았다.
4. **출처 목록 문단·주석 문단도 연결한다**(오너 결정 2). `출처: 화은당실기 6장 5~6절, 7장 2·5·6·8…` 처럼 번호만 늘어놓은 문단은 `src_field='list'`, 주석 문단(`[n] …`)은 `'note'` 로 같은 규칙으로 읽는다. 1단계 출처 목록 23건·주석 2건은 사람이 이미 대조했으므로 본문 표기 20곳과 함께 '승인' 으로 넣는다(P3). 출처 목록은 책 잇기가 쉼표·가운뎃점으로 이어진 같은 문단 안에서만.

### 4.2 글자 정규화
대조 전에 양쪽(인용문·절 본문)을 같은 방식으로:
1. 유니코드 NFC, 전각 → 반각, 줄바꿈·공백·문장부호·따옴표(「」『』“”‘’)·`~`·`…` 제거.
2. **한자 독음 괄호**: `천사(天師)` → `천사`, `天師(천사)` → `천사`. 한글 문장 대조는 한글만, 한문본(천지개벽경)은 한자만 남긴 판도 따로 만든다(4.3 은 두 판 중 높은 쪽).
3. **이체자·구자체 사전**: `爲/為`, `說/説`, `敎/教`, `來/来` … (작은 표, 엔진 설정). 옛 표기 `ᄒᆞ`·아래아는 `하` 로.
4. **숫자**: `十三일` ↔ `13일` 은 같은 것으로(화은당실기·동곡비서가 한자 숫자를 씀).
5. 위키 표시 `[[대상|별칭]]` → 별칭, 주석 표시 `[n]` 제거, 사이트 링크 `[문구](/경로)` → 문구.

### 4.3 유사도
- **덮음 비율(coverage)** = 인용문 글자 중, 대상 본문과 **3글자 이상 연속으로 겹치는** 글자의 비율(1단계에서 쓴 것). 인용문이 절의 일부만 따 온 경우에 강하다.
- **절 안 문장 고르기**: 절이 여러 문장이면 인용문이 가장 많이 겹치는 문장을 `tgt_anchor` 로(인용이 문장 둘에 걸치면 시작 문장, 끝 문장은 `tgt_anchor_end`).
- **같은 책 최근접**: 번호로 찾은 절 말고도, 그 판본 전체에서 덮음 비율이 가장 높은 절과 두 번째 절을 구한다(번호 오기·판본 차이를 잡는다). 비용: 대순전경 전체 859절 ≈ `link_loci` 한 번 읽기 — 한 번의 실행에서 책마다 한 번만 읽고 메모리에 둔다.
- **본문 표기(풀어 쓴 문장)**: 인용 상자가 아니라 문단 속 `(7장 6절)` 은 원문을 그대로 옮긴 글이 아니다(1단계 자동 점수 0.1~0.8, 한문본은 더 낮음). 그래서 대조 대상은 **그 표기가 붙은 문장(앞 문장 1개 포함)** 과 절 본문의 **핵심어 겹침**(2글자 이상 명사성 낱말·연월일·인명·지명)으로 따로 잰다(`kw_overlap`).

### 4.4 '확실함' 기준값 (자동 연결)
| 언급 모양 | 자동 연결 조건(모두 만족) |
|---|---|
| **인용 상자**(인용문 + 출처 표기) | ① 책이 별칭 사전으로 하나로 정해짐(가르는 말 충돌 없음) ② 번호로 위치를 찾음 ③ 번호 위치의 덮음 비율 **≥ 0.90** ④ 같은 책 최근접 절이 번호 위치와 같음(또는 두 번째와의 차이 **≥ 0.20**) ⑤ 판본 대조를 쓰지 않음 |
| **절 없는 책(60년사 등) 인용 상자** | 인용문이 그 장(나뉜 글 중 하나)에 덮음 비율 **≥ 0.95** 로 있음 → 장 단위(`tgt_type='article'`) 자동 |
| **본문 표기**(번호만, 원문 글자 없음) | **오너 결정 1**: ① 책·번호 위치가 있고 ② 핵심어 대조(`kw_overlap`)가 맞으며 — 같은 책 다른 절보다 뚜렷이 높아 최근접 = 번호 위치 ③ **같은 문단 안에서** 책이 이어진 경우(책 이름이 그 문단에 있음)만 자동. 문단을 넘어 이은 것·핵심어가 약한 것은 대기(A5·A8) |

- 1단계 89건에 넣어 보면: 인용 상자 정확 5건은 모두 덮음 1.0·최근접 일치 → 자동. 본문 표기 20곳은 1단계에서 사람이 이미 대조했으므로 P3 에서 `origin='human', status='approved'` 로 넣고, P1 회귀에서는 결정 1 규칙으로 자동/대기가 어떻게 갈리는지 기록해 기준값을 맞춘다.
- 기준값은 사용처 설정이며, 자동 연결은 **관리 화면 '자동 연결' 보기**(오너 결정 5, 관리 화면에만)에서 보고 되돌릴 수 있다. 거절률을 보고 조정한다.

### 4.5 애매함 분류 (대기에 오르는 이유)
| 코드 | 이름 | 예 | 대기 화면에 보이는 것 |
|---|---|---|---|
| A1 | 번호 맞음·글자 약함 | 번호 위치 덮음 0.5~0.9 | 인용문, 번호 위치 절 |
| A2 | 번호와 글자가 다른 곳 | 덮음 최고 절이 번호 위치와 다름(번호 오기 의심) | 후보 둘(번호 위치·글자 위치) |
| A3 | 판본 번호 | 기본 판본에서는 안 맞고 판본 대조표로 옮긴 위치에서 맞음 | 원래 번호 → 옮긴 위치, 판 이름 |
| A4 | 책 모호 | 대순전경 ↔ 대순전경 초판처럼 서재 안 두 판이 모두 맞음(가르는 말로 서재 밖 책이 확실하면 못 찾음) | 후보 책별 위치 |
| A5 | 책을 멀리서 이음 | 블록 경계를 넘어 이은 책 + 글자 대조 미달 | 이은 곳 |
| A6 | 번호 불완전 | 편 없이 장·절만, 범위가 책 밖, 장 이름만 | 후보 위치들 |
| A7 | 편집 연결과 다름 | 인용 상자 `source_ref` 가 이미 있는데 번호·글자가 다른 위치를 가리킴 | 지금 연결 vs 엔진 후보 |
| A8 | 본문 표기 | 번호만 있는 문단 표기(4.4 기본안) | 표기가 붙은 문장, 번호 위치 절 |

- **못 찾음**(덮음 < 0.3 이고 번호 위치도 없음, 또는 서재에 없는 책): **연결 대기에 보이지 않는다**(오너 결정 4). `unresolved` 로 남겨 통계에만 세고, 책이 들어오면 재시도(5.3).

### 4.6 판본 대조 사용 순서
1. 인용에 판 표기가 있으면(`3판`, `초판`, `1929`) 그 판본으로 → 서재에 그 판본이 있으면 거기, 없으면 대조표로 기본 판본 위치를 찾는다(A3).
2. 판 표기가 없으면 기본 판본 → 글자가 안 맞으면 다른 판본(서재에 있는 판본 본문 + 대조표)으로 최근접을 찾는다 → 맞으면 A3.
3. 대조표 행 중 `approved` 만 자동 판정 근거로, `proposed` 는 대기 근거로만 쓴다.

### 4.7 장소·인물·용어 (2단계, 같은 틀)
- 사전: **위키 표시 220종 분류안에서 시작**(오너 결정 7·17)해 공용 사전으로. 사용처는 자기 대상을 보내 덧붙인다 — jsbeob: 장소 `places`·`map_points` 이름·한자 이름·`tag_links.label`, 인물 소개 글(`meta.aliases`) / 모악로: 지명 사전 `book_places`·`book_place_terms`(2.8). **씨앗은 경전 본문 위키 표시 2,409개·220종**(3.7) — 편집진이 이미 '여기는 인물·장소·용어'라고 표시해 둔 것이라 사전의 출발점이자 시험 정답지가 된다.
- 확실함: 사전 별칭이 **대상 하나로만** 풀리고, 글자 경계가 맞을 때(앞뒤가 한글 낱말 일부가 아님, 조사는 허용). 동명 장소·인물(같은 이름 둘 이상)·짧은 이름(2글자 이하)은 대기.
- **글마다 첫 언급만** 잇는다(오너 결정 7, 사용처 설정 `first_mention_only`). 경전 인용과 편집진 위키 표시는 모두 잇는다. 모악로 도서 탭은 구절마다 지명을 표시해 왔으므로 모악로 사용처 설정은 Zio·오너가 정한다.
- 자기 자신 페이지(금산사 글 안의 '금산사')는 잇지 않는다.
- **P6 구현(2026-12-06)**: 대기 꼬리표 P1 같은 이름 대상 여럿 / P2 2글자 이하 / P3 동명 주의·일반어·확신 낮음·지역 조건 없음. 화면(사용처 대상) 없는 공용 대상 언급은 연결 행을 만들지 않고(못 찾음, 통계에도 안 셈), 사전이 바뀌면(사전 지문) 출처를 다시 본다. 위키 표시는 표시마다 편집진 연결(화면 있으면 approved, 없으면 unresolved). 일반 칭호(상제·옥황상제·미륵불·미륵존불)는 위키 표시에서만(오너 결정 2026-12-05). 자세한 규칙은 `link-engine/README.md` '장소·인물·용어'.

---

## 5. 점진 실행

### 5.1 언제 도나
- cron 은 **엔진 Worker** 에 있다(jsbeob API Worker 의 올림함 정리 cron `0 18 * * *` 와 별개). 심야 창 안에서 여러 번 깨어나 대기열을 나눠 비운다: `crons = ["*/20 17-19 * * *"]` → **한국 02:00~04:40, 20분마다 9번**(오너 결정 13).
- 사용처가 여럿이면 깨어날 때마다 사용처를 돌아가며(라운드 로빈) 처리하고, 사용처별 밤 예산(요금제)을 넘으면 다음 밤으로 미룬다 — 한 사용처가 밤을 독차지하지 않게.
- 할 일이 없으면 한 번 깨어남 = 쿼리 2~3개(잠금·대기열 확인)로 끝난다.
- 수동·시험용으로 `POST /v1/run`(권한 admin, 잠금·예산 없이 그 사용처의 `limit`개(최대 100)만 — 출처 하나 처리는 cron 과 같음)과 `?dry=1`(쓰지 않고 결과만 JSON). jsbeob 관리 화면에는 이 버튼을 두지 않는다.

### 5.2 변경 감지
1. **저장 경로에서 바로 보내기**: jsbeob 글 저장이 이미 `refIndexStmts`(content.ts·index.ts 3곳)를 부르는 자리에서, 저장 뒤 `ctx.waitUntil` 로 엔진 `PUT /v1/sources/{key}` 를 부른다(엔진이 느려도 저장은 안 기다림). 장 글(서재)이면 장 보내기(`reason='loci'`).
2. **밤마다 훑기(안전망)**: jsbeob API Worker 의 cron 에 한국 01:40 한 번(`40 16 * * *`)을 더해, `updated_at > 지난 보낸 시각` 인 `articles`·`places`·`posts`(공개·발행 글만)를 엔진에 보낸다 — D1 을 직접 고친 경우(`--remote` 수정, 동기화 도구)와 저장 때 보내기 실패도 잡힌다. 엔진은 해시가 같으면 무시한다. 다른 사용처도 같은 방식(저장 때 보내기 + 하루 한 번 다시 보내기)을 권한다.
3. **바뀌지 않았으면 건너뛰기**: `link_state.blocks_hash` 가 같고 `engine_ver` 가 같으면 처리하지 않는다(updated_at 만 바뀐 경우).
4. **엔진 버전이 바뀌면**(사전·기준값·플러그인 변경): `engine_ver` 가 다른 출처 자료를 밤마다 조금씩(예: 50개) 대기열에 넣는다 — 한 번에 전체를 돌지 않는다.

### 5.3 책 추가·수정 → 역방향 재검사
- 장 글이 바뀌면(`reason='loci'`) 먼저 그 장의 `link_loci` 를 다시 만든다. `text_hash` 가 바뀐 위치를 가리키는 `links`(auto·approved·pending)의 출처 자료를 대기열에 넣어 **다시 검증**한다. 다시 봐도 확실하면 그대로, 아니면:
  - `auto` → `pending`(A1 등, 근거에 '도서 본문이 바뀜')
  - `approved`(사람) → 그대로 두되 근거에 표시(사람 결정을 엔진이 뒤집지 않는다)
- 새 책(판본)이 생기면(`link_editions` 추가 또는 별칭 추가) 그 별칭으로 `unresolved` 였던 언급의 출처 자료를 대기열에 넣는다(정영규 『천지개벽경』은 오너 결정 11로 넣지 않으므로 그 1건은 계속 못 찾음).
- 장 글이 지워지면 연결부가 장 삭제를 보내고(`DELETE …/chapters/{ref}`), 엔진은 그 장의 `link_loci` 를 지우며 그 위치를 가리키던 연결은 다음 검증에서 `stale`. 공용 장이 바뀌면 **모든 사용처**의 그 위치 연결을 재검사 대기열에 넣는다.

### 5.4 한 번 깨어날 때의 예산과 나눠 돌리기
- 한도(구현 PR 에서 Cloudflare 문서로 다시 확인): Workers Paid 의 cron 은 CPU 시간을 `limits.cpu_ms` 로 늘릴 수 있고(기본 30초), D1 은 호출 하나당 쿼리 수 상한이 있다(유료 1,000). 엔진은 **한도보다 훨씬 낮은 자체 예산**으로 멈춘다: **CPU 20초 또는 쿼리 300개 또는 출처 자료 40개** 중 먼저 닿는 것.
- 처리 순서(한 번 깨어남):
  1. 잠금(`link_lock`, 만료 10분) — 이미 돌고 있으면 끝.
  2. `loci` 대기 먼저(책 색인이 최신이어야 맞추기가 맞다).
  3. 출처 대기열에서 오래된 순으로 꺼내 하나씩: 받아 둔 조각 읽기(`link_sources`, 쿼리 1) → 엔진(메모리) → 그 출처의 기존 연결 읽기(쿼리 1) → 바뀐 점만 `batch` 쓰기(쿼리 1, 여러 문장) → `link_state` 갱신·`link_dirty` 삭제(같은 batch).
  4. 책 본문은 한 번 깨어날 때 책마다 한 번만 읽어 메모리에 둔다(같은 책을 인용한 글이 많아도 한 번).
  5. 예산에 닿으면 남은 대기열은 다음 깨어남으로. 밤이 끝나도 남으면 다음 날 밤.
- **P6 실측(2026-12-06)**: 첫 밤 '출처 20~30개에서 CPU 20초'는 CPU 가 아니라 D1 왕복 대기였다(Workers 의 `Date.now()` 는 I/O 때만 흐름 — core 계산은 공개 사본 234출처 평균 1.2ms·최대 12ms, Node). 그래서 출처를 8개씩 미리 읽고(조각·기존 연결·거절 지문 = 왕복 1번) 8개 쓰기를 한 batch 로(왕복 1번) — 출처당 왕복 4번 → 약 0.25번.
- 바뀐 점 쓰기 규칙: 그 출처의 `origin='engine'` 이고 `status IN ('auto','pending','unresolved','stale')` 인 행만 새 결과로 바꾼다. `human`·`editor`·`approved`·`rejected` 행은 건드리지 않는다(사람 결정 보존). 같은 `mention_key` 가 이미 승인돼 있으면 그 언급은 다시 판정하지 않는다.
- 규모 추정: 지금 출처 자료 ≈ 260개(글 47·장소 15·게시글 14 + 서재 장 184 — 장 글 안 다른 책 인용은 1단계에서 0건이지만 검사 대상에는 넣음) → 첫 전체 검사 하루 밤(9번 × 40개). 옛 글 보관함 2,866편은 엔진 안정 뒤(오너 결정 8) 넣으며, 약 8일 밤에 나눠 돈다.

### 5.5 실패와 재시도
- 출처 자료 하나에서 오류가 나면 그 자료만 `link_state.fail_count+1`, `last_error` 에 요약, 대기열에 남겨 다음 깨어남에 다시. **3번 실패하면 대기열에서 빼고** 실행 기록 `errors` 에 남긴다(같은 글이 매일 밤 예산을 먹지 않게). 글이 다시 저장되면 0으로.
- 실행 전체가 중간에 끊기면(시간 초과) 잠금이 10분 뒤 풀리고, 처리 못 한 자료는 대기열에 그대로 있다(자료 단위 batch 라 반쯤 쓰인 상태가 없다).
- 오류 알림: cron 은 Cloudflare 에서 돌므로 미니PC work-notify 를 부르지 않는다. 실행 기록 `link_runs.errors` 와 Workers 로그(Observability)에 남기고, jsbeob 관리 화면에는 통계 보기(5.7)의 오류 수 한 칸만.

### 5.6 화면 캐시
- 연결이 바뀌면 비회원 페이지 캐시(5분, KV `page-cache:version`)가 옛 화면을 낼 수 있다. 엔진 cron 은 jsbeob 밖에서 돌므로, 한 번 깨어남에서 화면에 보이는 연결(auto·approved)이 바뀐 사용처마다 **알림 주소로 '바뀐 출처 목록'을 한 번 보낸다**(jsbeob 은 service binding 으로 `POST /api/link-engine/changed`, 서명 확인). jsbeob 은 받은 출처의 연결 캐시(Cache API)를 지우고 페이지 캐시 버전을 한 번 올린다(API Worker 에 같은 KV 이름공간 바인딩, P4). 관리 화면 승인·거절은 이미 `/api` 프록시를 거치므로 지금처럼 오른다.

### 5.7 실행 기록·통계 (실적 보고용)
- `link_runs` 한 행 = 한 번 깨어남. 하루·월 합계는 SQL 로:
  ```sql
  SELECT date(started_at, '+9 hours') AS 날짜, SUM(links_auto) AS 자동, SUM(links_pending) AS 대기, SUM(links_unresolved) AS 못찾음
    FROM link_runs WHERE tenant = 'jsbeob' GROUP BY 1 ORDER BY 1 DESC LIMIT 31;
  -- 누적 연결 수(화면에 보이는 것)
  SELECT matcher, origin, COUNT(*) FROM links WHERE tenant = 'jsbeob' AND status IN ('auto','approved') GROUP BY 1, 2;
  ```
- 같은 숫자를 `GET /v1/stats?from=&to=` 로. **jsbeob 관리 화면에만** 보인다(오너 결정 14): '연결 대기' 탭 안 '통계' 보기 — 날짜별 자동·승인·대기·못 찾음·오류 수 표 하나(꾸밈·설명 없이). 사이트 공개 화면에는 없다.

---

## 6. 화면

### 6.1 지금 되는 것 (1단계에서 확인)
- 인용 상자 출처 줄에 `source_ref {kind, id, anchor}` 가 있으면 `blocks.ts` renderBlocks 가 `<a class="ref-drawer" data-drawer-kind data-drawer-id data-drawer-anchor data-ref-title data-ref-label>` 로 그린다.
- 누르면 `RefDrawer.svelte` `openCard` 가 서랍 카드로 그 장을 열고, `showAnchor` 가 카드 안 `[id=anchor]` 문장으로 내려가 `.is-cited` 로 강조한다(global.css `.blk-verse .vs.is-cited`). 장 단위면 장만 열린다.
- 서랍 '이 페이지에서 등장'은 본문의 `data-drawer-*` 링크를 세고, '이 자료를 인용한 곳'(역링크)은 `/api/content/backlinks`(content_refs)를 읽는다.

### 6.2 엔진 연결을 그리는 방법 (같은 모양·같은 동작)
1. `loadRenderCtx` 가 엔진 `GET /v1/sources/{key}/links`(service binding, Cache API 5분)를 **한 번** 불러 블록 id 별로 나눠 둔다. 대상 제목·주소·문장 위치는 엔진이 함께 준다. 엔진이 실패하거나 느리면(예: 300ms) 연결 없이 그린다 — 지금 화면과 같다.
2. `textParas`(글 문단)·주석 문단·인용 상자 출처 줄을 그릴 때, 그 블록의 연결마다 `surface` 의 `occurrence` 번째를 찾아 **인용 상자 출처와 똑같은 `<a class="ref-drawer" …>`** 로 감싼다. 감싸기는 이스케이프 전 원문 위치에서 자르고 조각마다 이스케이프한다. 이미 사이트 링크(`[문구](/경로)`)·주석 표시(`[n]`)와 겹치면 감싸지 않는다(편집진 링크가 이긴다).
3. 글자를 못 찾으면(본문이 바뀜) 그 연결은 그리지 않고, 다음 밤에 `stale` → 재검사.
4. 인용 상자에 편집진 `source_ref` 가 있으면 엔진 연결은 그리지 않는다(같은 곳에 둘 X).
5. 검색 글(`body_md`)·발췌·공유 미리보기는 바뀌지 않는다(본문을 안 고치므로).

**지금 기능에 더 필요한 것**(작은 코드 변경, P3):
| 필요 | 이유 | 변경 |
|---|---|---|
| 범위 강조 | `7장 22~26절` → 문장 여러 개 | `data-drawer-anchor-end` 속성 추가, `showAnchor` 가 첫~끝 `.vs` 를 모두 `.is-cited`, 첫 문장으로 내려감 |
| '등장' 목록 이름 | RefDrawer 의 `el.closest(".blk-quote") ? "인용" : "링크"` 가 글 문단 인용을 '링크'로 표시 | 경전 위치(`data-drawer-anchor`)가 있으면 '인용' |
| 역링크 합치기 | '이 자료를 인용한 곳'에 엔진 연결이 안 보임 | `publicBacklinks` 가 엔진 `GET /v1/targets/chapter/{id}/backlinks`(편집진 연결 포함)를 쓰고, 엔진 실패 시 지금처럼 `content_refs` — 같은 글은 한 번(지금처럼) |
| 화면 캐시 | 5.6 | API 에 KV 바인딩, 엔진 알림 받는 주소 |

- **'이 구절을 인용한 자료'(절 단위 역방향)**: 데이터(`links.tgt_id = locus`)는 생긴다. 화면은 지금 있는 서랍 역링크 목록에 합쳐 보이는 것까지만 하고, 서재 본문 절 옆에 표시·숫자 같은 새 UI 는 만들지 않는다(오너 결정 6).
- 휴대폰: 연결된 인용을 눌렀을 때 지금 서랍(아래 시트)과 같다. 서랍을 열 때 입력칸에 focus 를 주지 않는다(지금도 없음 — 유지).

### 6.3 관리 '연결 대기' 탭
- 위치: **기존 관리 화면(`AdminApp.svelte`) 안의 탭** '연결 대기' 한 칸(오너 결정 15). 배지는 신고 탭과 같은 부품·같은 방식(`badge`, `badgeLabel: 대기 N건`), 자리는 '신고' 옆. jsbeob API 가 엔진 검토 API 를 사용처 키로 중계한다(`/api/admin/links/*` → `/v1/review…`).
- 목록 모양은 **신고 목록(`ReportsAdmin.svelte`)과 같은 틀**: 출처 글별로 묶고, 한 줄 = 언급 하나.
  - 출처 글 제목(묶음 머리, 글자만)
  - 그 문단 글자(앞뒤 한두 문장), 언급 글자는 `<mark>`
  - 후보마다: 책·위치 이름(`대순전경 1장 7절`)과 **그 절 본문을 화면 안에 바로**(긴 절은 인용과 겹치는 문장 중심으로 잘라서) — "링크로 들어가 확인하라" 같은 안내 없이, 보고 판단할 것이 이 화면에 다 있다.
  - 버튼: 후보마다 **[승인]**, 언급마다 **[거절]**. 후보가 하나면 [승인] [거절] 두 개. 누르면 그 줄만 사라지고 배지 숫자가 준다(목록 다시 그리기는 신고 탭과 같게).
  - 애매함 이유는 짧은 꼬리표 하나(`판본 번호`, `번호·글자 다름` …) — 오너 결정 15로 유지.
- 보기 셋(신고 탭의 보기 전환과 같은 모양): **대기**(기본) / **자동 연결**(최근 자동 연결 + [거절], 되돌리기용 — 오너 결정 5, 관리 화면에만) / **통계**(5.7, 오너 결정 14). 못 찾음은 어느 보기에도 없다(오너 결정 4).
- 오너 원칙 점검: 요청 없는 안내 문구·도움말·묶음 제목 없음 / 같은 기능 같은 UI(신고 탭 틀·배지 재사용) / 휴대폰 자동 focus 없음(입력칸 자체가 없음) / 이중 여백 없음(관리 화면 기존 목록 여백 그대로, 카드 안 카드 금지) / 360px 에서 후보 본문은 아래로 쌓음.
- API(jsbeob 중계): `GET /api/admin/links?status=pending|auto&limit=50`(묶음 포함), `POST /api/admin/links/:id/approve`, `POST /api/admin/links/:mention_key/reject`, `GET /api/admin/links/count`(배지), `GET /api/admin/links/stats`. 권한은 운영자(관리 화면과 같은 등급). 승인한 사람은 jsbeob 사용자 id 로 엔진에 남는다(엔진은 이름을 모름).

---

## 7. 내보내기

### 7.1 형식 — W3C Web Annotation(JSON-LD)
다른 기관(민종협·연구자)에게 보여 줄 때 '우리 식' 형식보다 **국제 표준 주석 형식**이 설득력이 있다. 연결 하나 = 주석(Annotation) 하나:

```json
{
  "@context": ["http://www.w3.org/ns/anno.jsonld", { "jsb": "https://jsbeob.com/ns/link#" }],
  "type": "AnnotationCollection",
  "label": "증산법종교 자료 연결",
  "generated": "2026-12-05T03:00:00+09:00",
  "generator": { "type": "Software", "name": "자료 연결 엔진", "jsb:version": "cite@1" },
  "total": 1,
  "items": [{
    "id": "https://jsbeob.com/links/k3x9ab",
    "type": "Annotation",
    "motivation": "linking",
    "created": "2026-12-05T02:20:11+09:00",
    "creator": { "type": "Software", "name": "자료 연결 엔진" },
    "jsb:status": "auto",
    "jsb:confidence": 1.0,
    "jsb:evidence": { "parsed": { "work": "daesoon", "jang": 1, "jeol": 7 }, "coverage": 1.0, "nearest": "daesoon@6:1.7" },
    "target": {
      "source": "https://jsbeob.com/about/jeungsan-sangje/",
      "selector": [
        { "type": "FragmentSelector", "value": "b-wtdrlihpb" },
        { "type": "TextQuoteSelector", "exact": "『대순전경』 제1장 7절" }
      ]
    },
    "body": {
      "id": "https://jsbeob.com/archive/book/대순전경/02/#1-7",
      "jsb:locus": "daesoon@6:1.7",
      "jsb:work": "대순전경",
      "jsb:edition": "6판(1965) 체계"
    }
  }]
}
```

- **출처**(`target.source` + 블록 + 글자), **신뢰도**(`jsb:confidence`, `jsb:status` auto/approved, 사람이 승인했으면 `creator` 가 Person 대신 '검토자' 역할만 — 개인 이름은 넣지 않음), **근거**(`jsb:evidence`)가 함께 나간다.
- 사람이 읽을 판은 CSV(출처 글·위치·인용 글자·대상 위치·상태·점수)로 같은 내용.

### 7.2 범위·권한
- 공개 글·발행 글의 `auto`·`approved` 연결만. 비공개 글(`is_private`)·비공개 게시판·초안은 빼고(역링크와 같은 규칙, `maskPrivatePost` 기준), 대기·거절·못 찾음은 관리자용 내보내기에서만.
- **처음엔 관리자만**(오너 결정 10): 엔진 `GET /v1/export`(권한 export) — jsbeob 은 관리자 중계 `GET /api/admin/links/export?format=jsonld|csv&since=` 로 파일을 받는다. 공개 주소로 열지·라이선스 표기는 **민종협 논의 때** 정한다(열린 질문 O2).
- 임대 사용처는 자기 연결만 내보낸다. 공용 자료(원문·사전)는 작품별 `share_ok`·`license` 에 따라.

### 7.3 작품 사전 내보내기 (`works.json`)
- `link_works`·`link_editions`·`link_aliases(kind='work')`·`link_edition_map(approved)` 를 한 파일로. 위치 식별자 규칙(2.3)과 함께 내면 민종협 아카이브가 **같은 식별자로 다른 교단 경전을 등록**하는 출발점이 된다. CTS URN(`urn:cts:…`) 같은 고전 문헌 식별자와의 대응은 그때 필요하면 칸 하나(`meta.cts`)로 붙인다.

---

## 8. 단계별 구현 계획 (PR 단위)

P1~P5 는 jsbeob 저장소에서(오너 지시), 경계는 처음부터 서비스 모양(2.9). 두 번째 사용처를 붙이기 직전에 저장소를 뗀다.

| PR | 저장소 | 내용 | 운영 영향 | 시험 |
|---|---|---|---|---|
| **P0** | jsbeob | 설계 문서(초안 #104 머지, 이 확정판) | 없음 | — |
| **P1** | jsbeob | `link-engine/core`: 정규화·유사도·인용 파서·위키 표시 읽기·별칭 사전 시드·판정(4장, 오너 결정 1·2·3 반영). DB 없음 | 없음 | `node --test`: 1단계 89건 회귀(정확 55 → 기대 위치, 못 찾음 1 → unresolved, 이미 연결 33 → 검증 통과), 출처 목록·주석 문단, 범위, 금지 별칭·가르는 말, `link-engine/` 이 `jsbeob-api/`·`src/` 를 import 하지 않는지 |
| **P1b** | (파일) | **위키 표시 220종 분류안**(인물/장소/용어/연도/연결 안 함, 한글·한자 짝, 모악로 지명 사전과 겹침 표시) — 오너 확인용 파일(오너 결정 17) | 없음 | 2,409개 전부 분류됐는지 |
| **P2** | jsbeob | `link-engine/service`: 엔진 Worker·엔진 D1(3.8), 사용처·API 키·사용량, API v1 의 보내기·읽기·`run?dry=1`(2.7), core 를 D1 에 잇는 store | 새 Worker·D1 만들기(오너 승인 뒤). jsbeob 영향 없음 | 로컬 `wrangler dev`: 사용처 둘(jsbeob·시험용)로 **서로의 연결·사전이 안 보이는지**, 키 권한별 거절, 사용량 더해짐, dry-run 결과 = P1 회귀 |
| **P3** | jsbeob | jsbeob 연결부(`jsbeob-api/link/`): 공용 서재 보내기(공개 책 장), 글 보내기(저장 때 + 01:40 다시 보내기), 편집진 연결·위키 표시 보내기(3.7), 화면 감싸기(6.2)·범위 강조·'인용' 이름, 역링크를 엔진으로(실패 시 `content_refs`), 1단계 사람 대조분(본문 20곳 + 출처 목록 23 + 주석 2)을 `human/approved` 로, jsbeob D1 `verse_links` 삭제 | 엔진·API·사이트 배포, jsbeob D1 SQL(승인 뒤) | 헤드리스 Chrome: 본부·금산사 `7장 6절` → 서랍 열림·절 강조(PC·360px), `22~26절` 범위 전체 강조, 역링크에 본부 글, **엔진을 끄면 연결 없이 정상 화면**, `content_refs` 와 엔진 editor 연결 집합 같음 |
| **P4** | jsbeob | 실행기: 엔진 cron 02:00~04:40(5.1), 사용처 라운드 로빈·예산·잠금·재시도, `link_runs`, 알림 주소 → jsbeob 페이지 캐시 버전(5.6) | 엔진·API 배포 | `--test-scheduled`: 예산에서 멈추고 이어 감, 같은 입력 두 번 = 변화 없음, 사람 결정 보존, 3번 실패 제외, 사용처 둘이 번갈아 처리 |
| **P5** | jsbeob | 관리 '연결 대기' 탭(6.3: 대기·자동 연결·통계 보기, 배지) + jsbeob 중계 API | API·사이트 배포 | 승인·거절, 거절한 지문이 다음 실행에 다시 안 나옴, 360px·PC 스크린샷 |
| **P6** | jsbeob | 장소·인물·용어 matcher(4.7, 글마다 첫 언급만), 사전 = P1b 분류(오너 확인분) + jsbeob 장소·인물 보내기 | 엔진·API 배포 | 위키 표시가 있는 절에서 표시를 지우고 돌려 같은 대상을 찾는지(재현율), 지도 장소 29·장소 15 이름 |
| **P7** | jsbeob | 내보내기 JSON-LD·CSV·`works.json`(관리자만, 7장) + 사용량 보고 | 엔진·API 배포 | JSON-LD expand 검사, 비공개 글 빠짐, 다른 사용처 자료 안 섞임 |
| **P8** | 새 저장소 | **엔진 저장소 분리**: `link-engine/` → `Moakro/link-engine`(이름은 그때 정함). 데이터 이동 없음(이미 엔진 D1), jsbeob 은 클라이언트만 남김 | 배포 위치만 바뀜 | 분리 전후 같은 API 응답 |
| **P9** | moakro | **모악로 도서 탭 연결**(2.8, 담당 Zio): `moakro` 사용처·키, 지명 사전·교정 보내기, 장 주석 API 로 `marks` 대체, 장소 인용 구절을 엔진 역링크로 | 모악로 api 배포(모악로 쪽 승인) | 모악로 지금 지명 표시와 엔진 결과 비교(같은 구절·같은 지명), 앱 위젯 시험 |
| **P10** | link-engine | 대순전경 초판 ↔ 6판 대조표(본문 대조 제안) + A3 판정 — 오너 결정 9 '나중' | 엔진 배포 | 판본 조사의 알려진 6판 위치 40여 곳 |
| **P11** | jsbeob | 옛 글 보관함(`legacy_posts`) 보내기 — 오너 결정 8 '엔진 안정 뒤' | API 배포 | 255편 중 표본 |
| **P12** | link-engine | 임대 준비: 요금제 한도·사용량 청구 자료, 사용처 만들기·키 발급 명령, API 문서, (필요하면) 임대 고객용 관리 화면 — 민종협·jsbooks.wiki 착수 때 | — | — |

- P1~P3 이 끝나면 **오늘 상태(인용 상자 5 + 본문 20곳 + 출처 목록·주석)가 엔진 데이터로 재현**되고, P4 부터 매일 밤 자동으로 늘어난다. 실적 숫자는 P4 부터 쌓인다.
- 운영 반영 순서: 엔진 Worker 배포 → jsbeob API 배포 → jsbeob D1 SQL → 사이트 배포, 단계마다 오너 승인.

### 8.1 나중 활용 — 옵시디언식 그래프 보기
- 연결 데이터로 그리는 그래프: 노드 = 자료·구절·장소·인물·용어, 간선 = `links`. **로컬 그래프**(지금 페이지 주변 1~2단계)와 **전체 그래프**(종류·책·테마 필터).
- 엔진 쪽은 읽기 API(이웃 노드·간선 목록) 하나면 되고, 연결이 충분히 쌓인 **P4 이후 검토**한다.
- 새 UI 이므로 만들지·어디에 둘지는 **오너 결정 필요**(지금 계획에는 넣지 않음).

---

## 9. 위험

| 위험 | 대응 |
|---|---|
| 자동 연결이 틀려 교단 자료의 신뢰를 잃음 | 자동 기준을 엄격하게(덮음 ≥ 0.9 + 최근접 일치), 판본 대조·멀리 이은 책은 항상 대기, 실행 단위 되돌리기(3.2), 관리 화면 '자동 연결' 보기로 확인·거절(오너 결정 5) |
| 같은 이름 다른 책(『전경』, 정영규 『천지개벽경』, 『도전』) | 금지 별칭·가르는 말(4.1), 서재에 없는 책은 못 찾음으로 |
| 대순전경 판 미확정(6판 vs 8판 등) | 식별자에 판본을 넣고(`daesoon@6`) 표기는 '6판(1965) 체계'. 판이 확정되면 `link_editions.label` 만 고친다(식별자 불변) |
| 본문 수정으로 글자 위치가 어긋남 | 위치가 아니라 `surface`+`occurrence` 로 그리고, 못 찾으면 안 그림 → 다음 밤 `stale` 재검사 |
| 화면 조회 비용 | 페이지 하나에 쿼리 하나(출처 자료로 색인), 비회원 5분 캐시. D1 읽기 급증 시 `wrangler d1 insights` 로 확인 |
| cron 이 한도·시간을 넘김 | 자체 예산(20초·쿼리 300·자료 40), 자료 단위 batch, 잠금 만료 |
| 사람 결정이 엔진 재실행으로 덮임 | 엔진은 `origin='engine'` 의 auto/pending/unresolved/stale 만 바꾼다 |
| 비공개 글이 역링크·내보내기로 샘 | 역링크·내보내기는 출처 자료마다 `is_private`·status 확인(지금 `publicBacklinks` 규칙 그대로) |
| 옛 글(2013~) 인용은 판·표기가 제각각 | P9 를 따로 두고, 처음에는 dry-run 결과를 보고 기준값 조정 |
| 엔진이 jsbeob 에 엉겨 붙어 이식 불가 | 2.9 의 네 경계(import 금지 검사, 엔진 전용 D1, API 로만 호출, 처음부터 tenant 칸) |
| 사용처 사이 자료가 섞임(임대 신뢰 문제) | tenant 는 키에서만 정함(요청 값 아님), 모든 질의에 tenant 조건, P2 시험에 '두 사용처 교차 조회 0건', 공용 역링크는 사용처 허락분만 |
| 엔진 장애가 사이트 장애로 번짐 | 사이트는 연결 받기 실패 시 연결 없이 그림, 짧은 시간 제한, Cache API, jsbeob 안 확인은 `content_refs` 로 |
| 공용 원문의 이용 허락(임대 시) | 작품마다 `license`·`share_ok`, 허락 없는 원문은 임대 사용처에 본문을 내주지 않고 위치 식별자만 |
| 모악로·jsbeob 의 지명 처리 중복 | P9 에서 모악로 계산을 엔진으로 옮기고, 그 전까지는 지명 사전을 공용 사전 씨앗으로만 공유 |

## 10. 오너 결정 (2026-12-04 확정)

| # | 항목 | 결정 | 반영 |
|---|---|---|---|
| 1 | 본문 표기(번호만) 자동 연결 | 핵심어 대조가 맞고 **같은 문단에서** 책이 이어진 경우만 자동, 나머지 대기 | 4.4 |
| 2 | 출처 목록·주석 문단 | **둘 다 연결** | 4.1, P3 |
| 3 | 범위 표기 | **범위 전체 강조**(첫 절로 이동) | 6.2 |
| 4 | 못 찾음 | 연결 대기에 **안 보임**, 통계에만 | 4.5, 6.3 |
| 5 | 자동 연결 보기 | **관리 화면에만**(되돌리기용) | 6.3 |
| 6 | '이 구절을 인용한 자료' 새 UI | **안 만듦**, 서랍 역링크에 합침 | 6.2 |
| 7 | 장소·인물·용어 | **글마다 첫 언급만**, 사전은 위키 표시 220종에서 시작 | 4.7 |
| 8 | 옛 글 보관함 | **엔진 안정 뒤** | P11 |
| 9 | 대순전경 판본 대조 | **나중**, 서재 판 표기는 Item 192 에서 따로 | 3.4, P10 |
| 10 | 내보내기 | 처음엔 **관리자만**, 공개 범위는 민종협 논의 때 | 7.2 |
| 11 | 정영규 『천지개벽경』 | **서재에 안 넣음**(그 인용은 계속 못 찾음) | 3.3, 5.3 |
| 12 | 엔진 이름 | **모악아카이브**(2026-12-04 확정). 내부 식별자 `link-engine` 등은 그대로 | 머리말, 2.4 |
| 13 | 심야 실행 | **02:00~04:40 KST**(20분마다) | 5.1 |
| 14 | 실적 통계 | **관리 화면에만** | 5.7, 6.3 |
| 15 | 연결 대기 위치·꼬리표 | 기존 관리 화면 안 탭('신고' 옆), 애매함 꼬리표 유지 | 6.3 |
| 16 | 인용 상자 연결 | 지금은 블록 표시 + **파생 색인 유지** | 3.7 |
| 17 | 위키 220종 분류 | **워커가 분류안을 만들어 오너 확인** | P1b |
| 추가 | 독립 서비스·임대 | 처음부터 여러 사용처가 API 로 쓰는 독립 서비스, 모악로 도서 탭 적용, 임대 가능 구조. 첫 구현은 jsbeob 에서 | 2.4~2.9, 8장 |

### 남은 열린 질문
| # | 질문 | 제안 |
|---|---|---|
| ~~O1~~ | ~~엔진 이름~~ — **해결**(2026-12-04, 결정 12: 모악아카이브) | 문서의 임시 이름 표현 정리. 내부 식별자 `link-engine` 은 그대로, 식별자(`daesoon@6:1.7`)에는 이름이 들어가지 않아 영향 없음 |
| O2 | 내보내기 공개 범위·라이선스 | 민종협 논의 때(결정 10) |
| O3 | 임대 고객용 관리 화면(연결 대기·통계)을 엔진이 따로 갖출지 | 첫 임대 고객이 생길 때. 그 전에는 API 만 |
| O4 | 공용 원문 중 임대 사용처에 본문까지 내줄 책(`share_ok`)·요금제 | 민종협·임대 논의 때 |
| O5 | 모악로 도서 탭의 표시 범위(구절마다 지명 표시 유지 vs 첫 언급만, 공용 역링크 표시 여부) | 모악로 담당(Zio)·오너가 P9 전에 |
| O6 | 공용 서재에 넣을 jsbeob 책 범위(60년사 등 교단 내부 책은 jsbeob 전용으로 둘지) | 공개한 경전은 공용, 교단 출간·내부 책은 jsbeob 전용 |

## 11. 참고
- 모악로 도서 탭: `Moakro/moakro` 의 `api/migrations/0003_books.sql`·`0004_book_places.sql`, `api/src/routes/books.ts`, `app/lib/features/books/`.
- 1단계 조사: `~/.orca/bots/zec/memory/drafts/cite-links/보고서.md`(분류·대조 방법·코드 변경 범위), `candidates.json`(89건 — P1 회귀 시험 자료), 작업 스크립트 `~/.cache/cite-scan/`.
- 대순전경 판본 조사: `~/.orca/bots/zec/memory/drafts/daesoon-판본-조사.md`.
- 코드: `jsbeob-api/blocks.ts`(parseRef·renderBlocks 인용 상자 출처·textParas·INLINE_LINK_RE·fillVerseAnchors), `jsbeob-api/content.ts`(refIndexStmts·publicBacklinks·publicCard), `jsbeob-api/index.ts`(scheduled), `src/components/RefDrawer.svelte`(openCard·showAnchor·등장 목록), `src/components/admin/AdminApp.svelte`·`ReportsAdmin.svelte`(배지·목록 틀), `jsbeob-api/migrations/2026-11-14-verse-links.sql`.
