// 모악아카이브(자동화 아카이브 엔진) core 의 자료 모양. 설계: docs/design/link-engine.md 1.4 용어, 3.2 연결 표.
// core 는 DB·화면을 모른다. 사용처가 보낸 글 조각과 서재 색인(ports.ts)만 받는다.

/** 사용처가 보내는 글 조각 하나(2.7 `PUT /v1/sources/{key}` 의 fragments). */
export interface Fragment {
  block: string;
  /** heading 은 소제목(책 잇기 경계), quote/source 는 인용 상자의 인용문/출처 줄 */
  field: "text" | "heading" | "quote" | "source";
  text: string;
  /** 편집진이 블록에 건 연결(인용 상자 source_ref 등) — 엔진은 검증만 한다(3.7) */
  editor?: EditorRef | null;
  /** 장소·인물·용어 자동 찾기에서 뺄 글자 자리 [시작, 끝) — 경전 풀이(h) 줄(오너 결정 2026-12-09: 풀이는 위키 표시만 쓴다). 편집진 연결은 그대로 */
  skip?: [number, number][] | null;
}

export interface EditorRef {
  kind: string;
  id: string;
  anchor?: string | null;
}

export interface SourceDoc {
  key: string;
  title?: string;
  url?: string;
  fragments: Fragment[];
}

/** 연결 표 src_field(3.2) */
export type SrcField = "text" | "source" | "quote" | "note" | "list";

/** 인용 표기에서 읽은 번호 */
export interface CiteRef {
  pyeon: number | null;
  jang: number | null;
  /** 서문 pre / 발문 post / 부록 app */
  special: "pre" | "post" | "app" | null;
  jeol: number | null;
  jeolEnd: number | null;
  /** '제6장 정씨사모', '— 선사님 마지막 말씀' 처럼 번호 뒤에 붙은 이름 */
  named: string | null;
}

export type CarryKind = "none" | "same-para" | "same-block" | "prev-block";

export interface BookRef {
  /** 글에 나온 책 이름 글자(이었으면 이어 온 책의 글자) */
  surface: string;
  /** 작품 키(daesoon …). 사전에 없거나 금지 별칭이면 null */
  work: string | null;
  edition: string | null;
  /** 책 이름 앞 가르는 말(저자 등) */
  qualifier: string | null;
  /** 금지 별칭이면 그 이유 */
  forbidden: string | null;
  /** 사전에 없는 『책』 */
  unknown: boolean;
  carried: CarryKind;
  carriedFrom: string | null;
}

/** 언급 하나 = 연결 하나의 출발점(1.4). 범위 표기는 언급 하나, 나열(2·5·6절)은 번호마다 하나. */
export interface Mention {
  matcher: "cite";
  block: string;
  field: SrcField;
  /** 블록 안 문단 번호(빈 줄로 나뉜 것) */
  para: number;
  surface: string;
  /** 같은 블록·필드에서 같은 글자의 몇 번째(1부터) */
  occurrence: number;
  start: number;
  end: number;
  book: BookRef;
  ref: CiteRef;
  /** 인용 상자의 인용문 */
  quote: string | null;
  /** 본문 표기가 붙은 문장(앞 문장 1개 포함) */
  context: string | null;
}

/** 위치 색인 한 줄(link_loci). 절 단위 또는 장 단위. */
export interface Locus {
  /** 'daesoon@6:1.7' */
  id: string;
  work: string;
  edition: string;
  /** '1.7', '7.3.10', 'pre', 장 단위면 '2' */
  loc: string;
  level: "verse" | "chapter";
  chapterRef: string;
  chapterUrl: string | null;
  chapterTitle: string;
  blockId: string | null;
  sentences: { anchor: string; text: string }[];
  /** 책 안 순서(범위·이웃 계산용) */
  order: number;
}

/** A1~A8 = 경전 인용(4.5), P1~P3 = 장소·인물·용어(4.7: 같은 이름 여럿 / 2글자 이하 / 동명 주의·일반어·지역 조건) */
export type Ambiguity = "A1" | "A2" | "A3" | "A4" | "A5" | "A6" | "A7" | "A8" | "P1" | "P2" | "P3";
export type LinkStatus = "auto" | "pending" | "unresolved";

export interface Candidate {
  tgtType: "locus" | "chapter";
  /** locus 면 locus id(범위면 'daesoon@6:7.22-26'), chapter 면 장 글 id */
  tgtId: string;
  tgtChapter: string;
  tgtUrl: string | null;
  tgtAnchor: string;
  tgtAnchorEnd: string;
  /** 이 후보가 덮는 절 위치들 */
  loci: string[];
  /** 이 후보 절들의 문장 위치 전부(편집 연결 검증용, 저장하지 않음) */
  span: string[];
  score: number;
  /** 'number'(번호로 찾음) | 'nearest'(같은 책 최근접) */
  via: "number" | "nearest";
}

export interface Evidence {
  parsed: { work: string | null; edition: string | null; pyeon: number | null; jang: number | null; jeol: number | null; jeolEnd: number | null; special: string | null };
  carried: CarryKind;
  carriedFrom: string | null;
  /** 'coverage'(인용 상자) | 'keywords'(본문 표기) | 'none' */
  measure: "coverage" | "keywords" | "none";
  numbered: number | null;
  nearest: { locus: string; score: number } | null;
  second: { locus: string; score: number } | null;
  keywords?: string[];
  reason?: string;
  engine: string;
}

export interface Verdict {
  status: LinkStatus;
  ambiguity: Ambiguity | null;
  candidates: Candidate[];
  evidence: Evidence;
}

/** 편집진 연결 검증 결과(3.7) */
export interface EditorCheck {
  block: string;
  editor: EditorRef;
  /** agree = 엔진 후보와 같은 곳 / conflict = 다른 곳(A7) / no-citation = 출처 줄에 인용 표기 없음(주문 글 링크 등) */
  result: "agree" | "conflict" | "no-citation";
  mention: Mention | null;
  verdict: Verdict | null;
}

/** 장소·인물·용어 연결 근거(4.7) */
export interface EntityEvidence {
  matcher: "entity";
  /** 찾은 별칭(글자 그대로) */
  alias: string;
  mode: "auto" | "caution";
  /** 이 언급의 후보 대상 전부(합친 뒤) */
  targets: string[];
  reason?: string;
  engine: string;
}

export type LinkMatcher = "cite" | "place" | "person" | "term";

/** 엔진이 만든 연결 한 줄(3.2 links 의 엔진 몫, id·tenant·시각은 store 가 붙인다) */
export interface LinkDraft {
  matcher: LinkMatcher;
  srcKey: string;
  srcBlock: string;
  srcField: SrcField;
  surface: string;
  occurrence: number;
  startAt: number;
  endAt: number;
  tgtType: "locus" | "chapter" | "entity";
  tgtId: string;
  tgtChapter: string | null;
  tgtAnchor: string;
  tgtAnchorEnd: string;
  score: number | null;
  evidence: Evidence | EntityEvidence;
  ambiguity: Ambiguity | null;
  origin: "engine";
  status: LinkStatus;
  mentionKey: string;
  fingerprint: string;
  engineVer: string;
}

export interface MentionResult {
  mention: Mention;
  verdict: Verdict;
  /** 편집진 연결이 있는 언급이면 엔진은 연결을 만들지 않고 검증만 한다 */
  editor: EditorCheck | null;
  links: LinkDraft[];
}

export interface SourceResult {
  srcKey: string;
  mentions: MentionResult[];
  /** 장소·인물·용어 언급 판정(첫 언급만 고른 뒤) */
  entities: { surface: string; block: string; status: LinkStatus; ambiguity: Ambiguity | null; targets: string[] }[];
  editorChecks: EditorCheck[];
  links: LinkDraft[];
  /** 편집진 위키 표시 연결 다시 풀기(사전이 바뀌어 대상·상태가 달라진 것) */
  editorUpdates: { id: string; tgtId: string; status: "approved" | "unresolved" }[];
}
