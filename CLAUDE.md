# jsbeob — 작업 안내 (Claude·사람 공용)

자세한 로컬 개발 설명은 `DEVELOPMENT.md`. 여기에는 매번 필요한 규칙만 적는다.

## 구조
- **사이트** (저장소 최상위): Astro 6 + Svelte 5, Cloudflare Worker `jsbeob` (`wrangler.jsonc`). 화면은 `src/`.
- **API** (`jsbeob-api/`): Cloudflare Worker, 운영 이름 `jsbeob-api-preview` (`jsbeob-api/wrangler.toml`), D1 `jsbeob-db`, R2 `jsbeob-uploads`.
- 사이트 SSR 은 service binding `API` 로 API 를 **이름으로** 부른다. 브라우저의 `/api/*` 는 dev 에서 vite proxy 가 API 포트로 넘긴다.
- 패키지 관리자: pnpm (Node ≥ 22.12).

## 설치
```bash
pnpm install
```
새 worktree 라면 아래 "worktree 규칙"의 준비 스크립트가 설치까지 한다.

## dev 실행 — 포트 규칙
```bash
pnpm dev        # API + 사이트 함께. Ctrl+C 한 번에 둘 다 멈춤
pnpm dev:api    # API 만
pnpm dev:site   # 사이트만
pnpm dev:login  # 로컬 운영자 로그인 쿠키 한 줄 출력 (해당 사이트 포트 주소를 알려 줌)
pnpm dev:login 편집진 --level 60   # 등급별 시험 계정(local-dev-l60 등). 일반 회원은 --level 20
DEV_HOST=100.67.11.49 pnpm dev     # 사이트를 Tailscale 주소로도 연다(다른 기기에서 보기, 올림함 출처 검사도 맞춰 줌)
```
- 포트 결정 (`scripts/dev-ports.mjs`): 환경변수 `SITE_PORT`/`API_PORT` > 최상위 `.dev-ports`(git 제외) > 기본 **4321 / 8788**.
- **main(원래 폴더)은 `.dev-ports` 가 없어 4321 / 8788 그대로.** worktree 는 준비 스크립트가 4322/8789, 4323/8790 … 처럼 비어 있는 쌍을 골라 `.dev-ports` 에 적는다.
- `scripts/dev.mjs`, `dev:api`, `dev:site`, `astro.config.mjs`(사이트 포트·`/api` proxy), `dev:login`, `scripts/import-scripture.mjs` 가 모두 이 값을 따른다.
- `.dev-ports` 가 있으면 wrangler 개발 레지스트리를 `.wrangler/dev-registry/`(이 폴더)에 따로 둔다. 안 그러면 사이트가 다른 worktree 의 `jsbeob-api-preview` 에 붙는다. API 디버거 포트도 `API_PORT+1000` 으로 고정.
- worktree 에서 사이트 포트가 4321 이 아니면 API 의 `SITE_ORIGIN` 을 `http://localhost:<사이트 포트>` 로 덮어 띄운다. 소셜 로그인 리디렉트는 4321 만 등록돼 있으므로 worktree 에서는 `pnpm dev:login` 쿠키로 로그인한다.
- dev 서버를 내린 뒤에는 그 worktree 포트(예: `ss -ltn | grep -E ':(4322|8789)\b'`)가 비었는지 확인한다. 다른 worktree·main 의 서버를 이름(`pkill -f dev.mjs`)으로 끄지 않는다 — 다 같이 꺼진다.
- `astro.config.mjs` 를 고치면 dev 서버를 재시작한다.

## 빌드·테스트·lint
```bash
pnpm build      # astro build — 화면 쪽 자동 검사(lint 스크립트는 없음)
pnpm test:intake  # 올림함 API 시험 — pnpm dev 를 띄운 상태에서. 로컬 D1 에 시험 계정을 만들고 시험 데이터는 지운다
pnpm test:guest-help  # 비회원 문의·문의 게시판 권한(운영진 80)·help_new 시험 — pnpm dev(또는 dev:api)를 띄운 상태에서.
                  # .dev.vars 의 TURNSTILE_SECRET_KEY 가 Cloudflare 테스트 키여야 돈다(아니면 멈춤). 시험 글·오늘 횟수 기록은 끝에 되돌린다
pnpm test:content  # 소식·공지·일정(권한, 일정 블록→events, 공개/대기/비공개 노출, 대기 배지)·서재(도서 순서, draft, 장)·지도(map-points·태그·카드)·페이지 캐시 버전 규칙 — pnpm dev(또는 dev:api)를 띄운 상태에서. 시험 데이터는 끝에 지운다
pnpm test:link     # 자료 연결 엔진(link-engine/) 시험 + jsbeob 연결부 단위 시험(jsbeob-api/link/*.test.ts — 경전 풀이 줄·위키 표시) — 띄워 둔 서버 필요 없음. core(1단계 89건 회귀·파서·판정·import 경계) +
                   # 엔진 서비스(P2): 시험이 직접 로컬 wrangler dev 를 빈 포트·임시 D1(link-engine/service/.wrangler/test-state)로 띄워
                   # 사용처 분리·키 권한·사용량·dry-run=P1 을 보고 끝나면 내린다. 서비스 쪽만 빼려면 LINK_SERVICE_TEST=0
pnpm link:setup:local   # 로컬 엔진 D1 준비(스키마·시드 + 로컬 jsbeob 키). pnpm dev 가 엔진 Worker 도 띄운다(포트 = API+2000, LINK_ENGINE=0 이면 안 띄움)
                        # .dev.vars 에 LINK_ENGINE_KEY(로컬 가짜 키, .dev.vars.example) 가 있어야 API 가 엔진을 부른다. 없거나 엔진이 꺼져도 사이트는 연결 없이 정상
pnpm test:link-site     # 엔진 연결부(jsbeob-api/link/) 시험 — pnpm dev(엔진 포함)를 띄운 상태에서. 전체 보내기·1단계 사람 대조 SQL·서랍/범위 강조(헤드리스 Chrome PC·360)·
                        # 역링크·content_refs = 엔진 editor 연결. 엔진 끔 시험은 LINK_ENGINE=0 pnpm dev(API 캐시 .wrangler/state/v3/cache 비우고) 뒤 -- --engine-off
                        # pnpm dev(엔진 포함)가 떠 있는 동안 pnpm test:link 를 돌리면 엔진 dev 번들이 깨질 수 있다 → 끝나면 pnpm dev 를 다시 띄운다
pnpm test:link-night    # P4 jsbeob 쪽: 첫 전체 보내기 자동(01:32·01:40·01:48·01:56 cron 을 /__scheduled 로)·위키 인물≠장소·엔진 알림 서명 — pnpm dev 를 띄운 상태에서
                        # (pnpm link:setup:local·pnpm db:local:migrate 먼저). 엔진 cron 손 시험: curl "http://localhost:<API+2000>/__scheduled?cron=*/20+17-19+*+*+*"
pnpm link:migrate:local / pnpm link:dev -- --port <포트>   # 엔진 Worker 를 손으로 띄울 때(로컬 엔진 D1). 운영 엔진 Worker `link-engine`·D1 `link-engine-db` 는 2026-12-04 생성(service binding 전용)
pnpm test:library-sync  # 공용 자료실 → 사진 창고 동기화 시험 — pnpm dev:api 를 띄운 상태에서(.dev.vars 에 LIBRARY_SYNC_TOKEN 필요)
pnpm library:sync       # 자료실 동기화 미리보기(--dry 기본). 실제 반영은 --apply, 운영 대상(--api https://jsbeob.com)은 오너 확인 뒤에만
                        # 범위: 기본 scripts/library-sync.config.json include(증산-·전북). --only <패턴>(여러 번), --all
pnpm library:export-scripture --out <폴더> [--remote] [--library ~/GenMedia]
                        # 자료실 책(경전 6종) → 공용 자료실 text/증산-경전/ (DB 는 SELECT 만, 되읽기 검사, GenMedia 커밋은 Zoy)
```

## 로컬 D1
- 로컬 D1·R2 는 `jsbeob-api/.wrangler/state/` 에 있고 **worktree 마다 따로**다(확인함: 한 worktree 에 만든 표가 다른 worktree·main 에는 없음).
- 명령은 `jsbeob-api/` 에서 `-c wrangler.toml` 을 꼭 붙인다 (없으면 `Couldn't find a D1 DB … wrangler.jsonc` 오류):
  ```bash
  cd jsbeob-api
  npx wrangler d1 execute jsbeob-db -c wrangler.toml --local --command "SELECT COUNT(*) FROM sqlite_master"
  npx wrangler d1 execute jsbeob-db -c wrangler.toml --local --file=migrations/<파일>.sql   # 마이그레이션 하나만 적용
  ```
- **로컬 D1 을 최신 마이그레이션까지 한 번에: `pnpm db:local:migrate`** (최상위에서, API dev 서버를 내린 상태로. `--dry` 는 미리보기). 로컬 전용·여러 번 돌려도 안전 — 적용 기록은 로컬 DB 의 `_local_migrations`, 기록 없는 파일은 스키마를 보고 이미 적용됐으면 건너뜀. 빈 DB 는 schema.sql + 데이터 문장. 새 worktree 준비 때 자동 실행된다. 새 마이그레이션은 데이터 문장도 다시 돌려 같은 결과가 되게 쓰고, 이름순이 아닌 순서가 필요하면 머리 주석에 `<파일>.sql 다음에 적용` 을 적는다.
- 스키마를 바꾸면 `jsbeob-api/migrations/` 에 SQL 을 추가하고 `schema.sql` 도 맞춘다.
- 시험: `pnpm dev:api` 를 띄워 `curl http://localhost:<API 포트>/api/...`, 끝나면 내리고 포트가 비었는지 확인.

## 운영 반영 — 사용자 승인 후에만
- 운영 D1 SQL(`--remote`), API 배포(`cd jsbeob-api && npx wrangler deploy -c wrangler.toml`), 사이트 배포(`pnpm run deploy`)는 **사용자가 승인한 뒤에만** 한다. 에이전트는 실행하지 않는다.
- 로컬 작업에는 절대 `--remote` 를 붙이지 않는다.
- 순서(여러 개가 바뀐 경우): 커밋·푸시 → API 배포 → 운영 D1 SQL → 사이트 배포.
- main 에 직접 push 하지 않는다. feature 브랜치 → PR → 사용자가 GitHub 에서 머지.

## worktree 규칙
- main(원래 폴더 `~/Dev/svelte/jsbeob`)에서는 작업하지 않는다. 작업마다 Orca worktree 를 새로 만들고, 머지 후 지운다.
- 새 worktree 준비는 `orca.yaml` 의 `scripts.setup` 이 자동으로 한다 (첫 실행 때 Orca 가 승인을 묻는다):
  `pnpm install --frozen-lockfile` → `scripts/worktree-setup.sh` → `pnpm db:local:migrate`(실패해도 준비는 계속, 메시지만)
  - 본 저장소에서 `.env`, `jsbeob-api/.dev.vars` 를 없을 때만 복사
  - 로컬 D1·R2(`jsbeob-api/.wrangler/state`)를 비어 있을 때만 복사 (덮어쓰기: `pnpm setup:worktree --force`)
  - `.dev-ports` 에 이 worktree 전용 포트 쌍 기록 (없을 때만)
- 수동 실행: `pnpm setup:worktree` → `pnpm db:local:migrate`(복사한 DB 에 빠진 마이그레이션 적용).
- 비밀값(`.env`, `.dev.vars`)의 내용은 커밋·PR·로그·채팅에 쓰지 않는다. 파일 이름만 다룬다.
