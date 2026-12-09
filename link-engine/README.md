# link-engine — 모악아카이브 (자동화 아카이브 엔진)

설계: [`docs/design/link-engine.md`](../docs/design/link-engine.md). 서비스 이름은 **모악아카이브**(2026-12-04 확정)이고, 폴더·Worker·D1·바인딩 이름(`link-engine` 등)은 내부 식별자라 그대로 둔다. 지금 있는 것은 **P1 core**(DB 없음)와 **P2 service**(엔진 Worker·엔진 D1·API v1 보내기/읽기/수동 실행)다.

```
core/                순수 TypeScript(Workers·Node 둘 다), DB·화면 모름
  types.ts           Fragment·Mention·Locus·Candidate·Verdict·LinkDraft …
  normalize.ts       글자 정규화(4.2): 독음 괄호·수(13일=十三일=십삼일)·이체자·옛 한글·사이트 표시
  similarity.ts      덮음 비율·문장 고르기(4.3), 본문 표기 핵심어 점수(kw_overlap)
  works.ts           작품·판본·별칭·금지 별칭·가르는 말 시드(2.3, 3.3, 4.1-1)
  loci.ts            서재 장 글 → 위치 색인(locus), 판본 색인(EditionIndex)
  matchers/citation.ts  인용 파서(4.1): 출처 표기·범위·나열·앞 문맥 책 잇기·주석/출처 목록 문단
  resolvers/scripture.ts 번호 → 위치, 인용문·핵심어 대조, 같은 책 전체 최근접
  judge.ts           판정: 자동 / 대기(A1~A8) / 못 찾음(4.4·4.5, 오너 결정 1·3·4)
  runner.ts          한 출처 처리(analyzeSource), 편집 연결 검증(A7), 바뀐 점(planWrites, 5.4)
  ports.ts           저장소 약속 — service 가 엔진 D1 로 구현
  stores/memory.ts   ports 메모리 구현(시험·dry-run 비교 기준)
  fixtures/stage1/   1단계 인용 조사 89건 + 출처 글 14편 + 서재 책 5권 사본(2026-12-04 공개 API)
service/             엔진 서비스 Worker(P2) — jsbeob 과 별개 Worker·D1(2.4)
  wrangler.toml      Worker `link-engine`, D1 `link-engine-db`(database_id 는 자리표시)
  migrations/        0001_init.sql(3.8 스키마 다듬은 것), 0002_seed.sql(core SEED 에서 생성 — 손으로 고치지 않음)
  src/index.ts       라우터(API v1)
  src/auth.ts        API 키(SHA-256 해시)·권한·사용처 — tenant 는 키에서만
  src/usage.ts       사용량(link_usage_daily, 한국 날짜)
  src/store/d1.ts    ports 의 D1 구현(사용처 전용 → 공용 순, 다른 사용처 것은 안 보임)
  src/api/           ingest.ts(보내기) · read.ts(읽기) · run.ts(수동 실행·dry-run)
  src/seed.ts        시드 SQL 만들기(scripts/seed-sql.ts 가 0002_seed.sql 로 씀)
  scripts/key.mjs    API 키 만들기(원문은 한 번만 보임, SQL 에는 해시만)
test/                node:test 시험(service.test.ts 는 로컬 wrangler dev 를 직접 띄움)
scripts/build-stage1-fixtures.mjs  fixtures 다시 만들기(입력 경로는 인자로)
```

## 시험

```bash
pnpm test:link            # = node --experimental-strip-types --test "link-engine/**/*.test.ts" + jsbeob 연결부 "jsbeob-api/link/*.test.ts"(확장자 없는 import 는 scripts/test-hooks 로 풂)
LINK_SERVICE_TEST=0 pnpm test:link   # 서비스(wrangler dev) 시험 빼고 core 만
npx tsc -p link-engine    # core·service 타입 검사
```

- `node --test link-engine/`(폴더 인자)은 Node 가 모듈로 읽으려 해서 안 된다 — 위 glob 을 쓴다.
- Node 22.18+/24 는 `.ts` 를 바로 돌린다(타입 지우기). 그래서 core·service 는 지울 수 있는 문법만 쓴다(`erasableSyntaxOnly`: enum·생성자 매개변수 속성 없음, import 에 `.ts` 확장자).
- 서비스 시험(`test/service.test.ts`)은 빈 포트·빈 임시 D1(`service/.wrangler/test-state`, git 제외)로 `wrangler dev` 를 띄우고, 시험용 사용처 `p2test`·키를 그 D1 에만 넣은 뒤 끝나면 내리고 지운다. 다른 worktree 의 dev 서버와 겹치지 않는다.

## 엔진 서비스 손으로 띄우기(로컬)

```bash
pnpm link:migrate:local                       # 로컬 엔진 D1(wrangler 로컬 상태, git 제외)에 스키마+시드
node link-engine/service/scripts/key.mjs --tenant jsbeob --scopes ingest,read,admin,shared --label local --out ~/.cache/link-key.sql
npx wrangler d1 execute link-engine-db -c link-engine/service/wrangler.toml --local --file ~/.cache/link-key.sql
pnpm link:dev -- --port 8890
curl -H "Authorization: Bearer <키>" http://localhost:8890/v1/whoami
```

## API v1 (P2 까지)

모든 요청 `Authorization: Bearer <사용처 키>`(service binding 도 같음). `/v1/ping` 만 키 없이.

| 요청 | 권한 | 하는 일 |
|---|---|---|
| `PUT /v1/sources/{key}` | ingest | `{title, url, visibility, updated_at, fragments:[{block, field, text, editor?, skip?}]}` — `skip` = 장소·인물·용어 자동 찾기에서 뺄 [시작, 끝) 자리(경전 풀이 줄) — 글자 해시가 같으면 무시, 다르면 대기열 |
| `DELETE /v1/sources/{key}` | ingest | 출처와 그 연결 삭제 |
| `PUT /v1/works/{work}/editions/{ed}/chapters/{ref}` | ingest (+ 공용 작품이면 shared) | 서재 장 `{title, url, seq, blocks:[{id, kind, label, sents:[[anchor, text]]}]}` → 위치 색인, 이 장을 가리키는 출처를 재검사 대기열에 |
| `PUT /v1/entities` | ingest | 사용처 대상 전부 `{entities:[{kind, id, title, url, meta:{same_as?, self_keys?, context?}, aliases:[글자 \| {alias, mode, weight}]}]}` — 목록에 없는 이 사용처 대상은 지움(P6) |
| `PUT·DELETE /v1/entities/{kind}/{id}` | ingest | 사용처 대상 하나(P6) |
| `POST /v1/links/editor` | ingest | 편집진 연결 한 출처 몫 통째로 바꾸기 `{src_key, links:[…]}`. 위키 표시 `{matcher:'wiki', tgt_type:'entity', tgt_id:'wiki:<대상 이름>', start, end}` 는 엔진 사전으로 풂(화면 있는 대상 approved, 없으면 unresolved) |
| `GET /v1/sources/{key}/links` | read | 화면 그리기용(auto·approved·editor). 장소·인물·용어는 `target.entity = {tenant, kind, id}`(사용처 대상 id = 화면 키) |
| `GET /v1/targets/{type}/{id}/backlinks` | read | 대상(장 글·장소·글)을 가리키는 출처 — 그 화면을 대상으로 한 장소·인물·용어 언급 포함. `?private=1` 비공개 포함 |
| `GET /v1/loci/{locus}/backlinks` | read | 구절을 인용한 자료(범위 포함). `?shared=1` 다른 사용처가 허락한 public 연결도 |
| `GET /v1/chapters/{work}/{ref}/annotations` | read | 장의 문장별 `cited_by`·`text_hash` (`marks` 는 P6) |
| `POST /v1/resolve` | read | 저장 없이 글자 → 언급·후보 |
| `GET /v1/usage?month=YYYY-MM` · `GET /v1/whoami` | read · (키만) | 사용량 · 키의 사용처·권한 |
| `GET /v1/review?status=pending\|auto&limit=50` | review | 연결 대기·자동 연결(P5, 설계 6.3): 출처별 묶음, 언급마다 문단 글자(앞뒤 한 문장, `mark`)·인용문·꼬리표, 후보마다 위치 이름(`화은당실기 7장 2절`)·절 본문(길면 인용과 겹치는 문장 중심으로 자름) |
| `POST /v1/links/{id}/approve` `{by}` | review | 대기 후보 하나 → `origin='human', status='approved'`, 같은 언급의 나머지 후보는 거절. `by` = 사용처 사용자 id |
| `POST /v1/mentions/{key}/reject` `{by}` | review | 언급 하나의 대기·자동 연결을 모두 거절(지문 기억 — 다음 실행에서 다시 안 나옴). `changed` = 화면 연결이 바뀜 |
| `GET /v1/review/count` · `GET /v1/stats?from=&to=` | review · read | 대기 언급 수(배지) · 날짜(한국)별 자동·승인·대기·못 찾음·오류 |
| `POST /v1/run[?dry=1]` | admin | `{keys?}` / `{all:true, limit, offset}` / (없으면 대기열) 을 core 로 돌림. dry 는 쓰지 않음. 잠금·예산 없이 한 사용처만(심야 실행은 아래 P4) |

권한: `ingest`·`read`·`review`(P5 — jsbeob 키는 마이그레이션 0004 가 더함)·`export`(P7)·`admin` + `shared`(공용 서재 쓰기 — 오너가 정한 사용처 키에만).

## 심야 실행기(P4) — `service/src/runner.ts`

- cron `*/20 17-19 * * *`(한국 02:00~04:40, 20분마다 9번). 한 번 깨어남: 잠금(`link_lock` 'cron', 만료 10분) → 대기열 있는 사용처를
  라운드 로빈(가장 오래 처리 안 된 사용처부터, 출처 하나씩 번갈아) → 사용처마다 `loci` 재검사 먼저, 그다음 오래된 순 →
  자체 예산(CPU 20초·쿼리 300·출처 40 중 먼저)에서 멈춤. 사용처별 밤 예산은 요금제 `plan`(지금 internal 2,000·기본 300, `PLAN_NIGHT_SOURCES`).
- 출처 하나(`process.ts`): 조각 읽기 → core 판정 → 기존 연결과 바뀐 점(engine 의 auto·pending·unresolved·stale 만) → batch.
  판정 오류는 `link_state.fail_count`+1, 3번이면 대기열에서 빼고 `link_runs.errors`·`note` 에. 글이 다시 저장되면(PUT, 글자 바뀜) 0으로.
- 장 본문이 바뀌면(PUT chapters) 글자 해시가 바뀐 위치를 가리키는 연결의 출처만 `reason='loci'` 로 대기열에. 실행기는 그 출처의
  자동 연결이 같은 곳·같은 문장으로 다시 확실하지 않으면 대기(A1, '도서 본문이 바뀜')로 내리고, 승인 연결은 근거에 `loci_changed` 만 적는다.
- 사용처별로 `link_runs` 한 행, `link_usage_daily` 에 chars_scanned·links_created·cpu_ms 더하기, 화면 연결(auto)이 바뀐 출처가 있으면
  알림 한 번(`notify.ts`, `link_tenants.webhook`: jsbeob 은 `binding:JSBEOB_API/api/link-engine/changed`, 서명 = 사용처 ingest 키 해시로 HMAC).
- 시험: `test/service-runner.test.ts`(wrangler dev --test-scheduled, `--var RUN_MAX_SOURCES:4`). 로컬 손 시험: `pnpm dev` 뒤
  `curl "http://localhost:<API+2000>/__scheduled?cron=*/20+17-19+*+*+*"`.

## jsbeob 연결부(P3) — `jsbeob-api/link/`

```
client.ts     엔진 부르기(service binding LINK_ENGINE + 비밀값 LINK_ENGINE_KEY). 실패·없음 → null(사이트는 연결 없이), 화면 읽기는 300ms·Cache API 5분
fragments.ts  블록 → 출처 조각 / 서재 장 본문 / 편집진 연결(content_refs 와 같은 목록 + 위키 표시 중 사이트 대상으로 풀리는 것)
sync.ts       보내기: 저장 때(syncAfterSave, waitUntil) · 한국 01:40 cron(지난 이틀 바뀐 글) · 관리자 전체 보내기
              · 첫 전체 보내기 자동(P4): 01:32·01:40·01:48·01:56 cron 이 jsbeob D1 link_engine_push('full') 완료 전이면 120개씩 이어 보냄(실패는 다음에 다시, 01:40 48시간 다시 보내기는 늘)
hook.ts       POST /api/link-engine/changed(P4): 엔진 서명 확인 → 출처 연결 캐시 지우기 + KV page-cache:version 올리기(PAGE_CACHE 바인딩)
entities.ts   대상 사전 보내기(P6): 장소·장소와 안 이어진 지도 장소·인물 소개 글(이름·한자 이름·테마 안 이름·meta.aliases) → PUT /v1/entities.
              인물 소개 글 → 공용 인물(PERSON_SAME_AS: 증산상제님=강증산, 화은당 선사님=강순임, 구암 정사님=김병철)
render.ts     화면 감싸기(6.2): 인용 상자 출처와 같은 <a class="ref-drawer">, 범위는 data-drawer-anchor-end.
              P6: 장소·인물·용어 연결과 위키 표시(풀린 것)도 같은 링크로 — 글 문단(markLinks)·경전 절(markVerse)
review.ts     관리 '연결 대기' 탭 중계(P5): /api/admin/links?status= · /:id/approve · /:mention_key/reject · /count · /stats (운영자).
              엔진 실패 → 빈 목록·0. 화면 연결이 바뀌면 출처 연결 캐시 지우기 + 페이지 캐시 버전(hook.ts bumpPageCache)
admin.ts      POST /api/admin/link-engine/push {offset, limit, since?} · GET /api/admin/link-engine/status (운영자)
```

- 편집진 연결 대상: 글 `page article:<id>`(tgt_chapter = 그 글 id → 서랍 카드), 장소·게시글·지도 장소 `page <종류>:<id>`. 역링크(`/api/content/backlinks`)는 글이면 `targets/chapter/<id>`, 나머지는 `targets/page/<종류>:<id>` 를 content_refs 와 합친다(공개 여부는 jsbeob DB 로 다시 확인).
- 1단계 사람 대조분: `service/sql/stage1-human.sql`(`scripts/stage1-human.ts` 가 만듦, 시험 `stage1-human.test.ts`) — 엔진 D1 에 human/approved 39행.
- 로컬 키: `service/dev/local-jsbeob-key.sql`(공개된 가짜 키의 해시, `pnpm link:setup:local`). 운영 D1 에 넣지 않는다.

## 장소·인물·용어(P6) — `core/entities.ts`·`core/matchers/entity.ts`

- 공용 사전 = 위키 표시 220종 분류안(`core/entity-seed.ts`, `scripts/build-entity-seed.mjs` 가 만듦 → `service/migrations/0005_entities.sql`).
  별칭 mode: auto / caution(늘 대기) / editor(위키 표시에서만 — 일반 칭호) / none. `context`: 같은 글에 지역 이름이 있어야 확실.
- 사용처 대상이 공용 대상을 대신(meta.same_as, 없으면 같은 종류·같은 이름) → 언급은 사용처 대상(화면)으로. 종류가 다르면 안 합침(인물 화은당 ≠ 건물).
- 찾기: 별칭 Aho-Corasick 한 번 훑기(깨어날 때 사전 하나), 한글 낱말 경계·조사 허용, 한자 이름은 한문 안에서도.
- 판정: 대상 하나·화면 있음·3글자 이상·auto → 자동. 같은 이름 여럿 P1, 2글자 이하 P2, 동명 주의·일반어·지역 조건 P3 → 대기.
  화면 없는 대상은 연결 행을 만들지 않음(사전이 바뀌면 다시 봄). 자기 페이지 제외, 글마다 첫 언급만(`config.first_mention_only`, jsbeob 켬).
- 사전 지문: `link_state.engine_ver = <엔진 버전>#<사전 지문>`. 바뀌면 실행기가 깨어날 때마다 출처 예산만큼 다시 대기열에(5.2-4).
- 시험: `test/entity.test.ts`(재현율 — `core/fixtures/wiki/t-lines.json`, `scripts/build-wiki-fixture.mjs`), `test/service-entities.test.ts`.
- 출처당 CPU: `scripts/bench-sources.mjs --snapshot <공개 API 사본>`(사본은 `scripts/fetch-public-snapshot.mjs`).

## 경계(2.9)

- `link-engine/` 은 `jsbeob-api/`·`src/` 를 import 하지 않는다(시험 `boundary.test.ts`).
- core 는 `node:` 모듈을 쓰지 않는다(Workers 에서도 돈다). fs 는 시험·스크립트에서만. service 도 Workers 코드만(`node:` 는 scripts/ 뿐).
- 엔진 데이터는 엔진 전용 D1 에만. jsbeob D1·코드는 P2 에서 건드리지 않는다(P3 에서 API 로 연결).
