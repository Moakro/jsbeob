# link-engine (가칭) — 자료 연결 엔진

설계: [`docs/design/link-engine.md`](../docs/design/link-engine.md). 지금 있는 것은 **P1 core**(DB 없음)다.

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
  ports.ts           저장소 약속 — P2 엔진 서비스가 엔진 D1 로 구현
  stores/memory.ts   ports 메모리 구현(시험·dry-run)
  fixtures/stage1/   1단계 인용 조사 89건 + 출처 글 14편 + 서재 책 5권 사본(2026-12-04 공개 API)
test/                node:test 시험
scripts/build-stage1-fixtures.mjs  fixtures 다시 만들기(입력 경로는 인자로)
```

## 시험

```bash
pnpm test:link            # = node --experimental-strip-types --test "link-engine/**/*.test.ts"
npx tsc -p link-engine    # core 타입 검사
```

- `node --test link-engine/`(폴더 인자)은 Node 가 모듈로 읽으려 해서 안 된다 — 위 glob 을 쓴다.
- Node 22.18+/24 는 `.ts` 를 바로 돌린다(타입 지우기). 그래서 core 는 지울 수 있는 문법만 쓴다(`erasableSyntaxOnly`: enum·생성자 매개변수 속성 없음, import 에 `.ts` 확장자).

## 경계(2.9)

- `link-engine/` 은 `jsbeob-api/`·`src/` 를 import 하지 않는다(시험 `boundary.test.ts`).
- core 는 `node:` 모듈을 쓰지 않는다(Workers 에서도 돈다). fs 는 시험·스크립트에서만.
