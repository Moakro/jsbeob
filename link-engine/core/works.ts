// 작품·판본·별칭 사전 시드(설계 2.3 식별자, 3.3 link_works·link_editions·link_aliases, 4.1-1 초기 별칭).
// P2 에서 엔진 D1 의 공용(tenant='shared')·사용처 전용 행으로 옮긴다. 키(work)는 한 번 정하면 바꾸지 않는다.

export type Numbering = "장.절" | "편.장.절" | "장";

export interface EditionDef {
  edition: string;
  label: string;
  /** 원본 서재(지금은 jsbeob)의 책 이름 — 위치 색인을 만들 때 장 글을 이 판본에 붙인다 */
  book: string;
  /** 절 번호를 어디서 읽나: 절 블록 라벨(N절, N.) / 문장 위치(편-장-절) / 장 단위만 */
  numberingSource: "label" | "anchor" | "chapter";
}

export interface WorkDef {
  work: string;
  title: string;
  numbering: Numbering;
  defaultEdition: string;
  editions: EditionDef[];
  /** 'shared'(공용) 또는 사용처 전용 */
  scope: "shared" | "tenant";
  /** 서재 판본의 저자·편자(가르는 말 대조용). 모르면 비워 둔다 */
  authors?: string[];
}

export interface AliasDef {
  alias: string;
  /** 'daesoon' 또는 'daesoon@1'(판본 고정). 금지 별칭은 null */
  target: string | null;
  /** 음수 = 금지 별칭(그 이름으로는 잇지 않음) */
  weight: number;
  /** 짧은 별칭: 번호 표기에 바로 붙거나 『』 안일 때만 책으로 본다(글 속 낱말과 헷갈림 방지) */
  short?: boolean;
  /** 이 작품이 같은 글 앞에 나왔을 때만(예: '실기' ← 화은당실기) */
  requiresPrior?: string;
  note?: string;
}

/** 가르는 말: 책 이름 앞 저자 등. target=null 이면 '서재 밖 다른 책'(늘 못 찾음, 오너 결정 11) */
export interface QualifierDef {
  work: string;
  qualifier: string;
  target: string | null;
  note?: string;
}

export interface WorkDict {
  works: WorkDef[];
  aliases: AliasDef[];
  qualifiers: QualifierDef[];
}

export const SEED: WorkDict = {
  works: [
    {
      work: "daesoon", title: "대순전경", numbering: "장.절", defaultEdition: "6", scope: "shared",
      editions: [
        { edition: "6", label: "6판(1965) 체계", book: "대순전경", numberingSource: "label" },
        { edition: "1", label: "초판(1929)", book: "대순전경 초판", numberingSource: "label" },
      ],
    },
    { work: "hwaeundang", title: "화은당실기", numbering: "장.절", defaultEdition: "-", scope: "shared", editions: [{ edition: "-", label: "", book: "화은당실기", numberingSource: "label" }] },
    { work: "cheonji", title: "천지개벽경", numbering: "편.장.절", defaultEdition: "-", scope: "shared", editions: [{ edition: "-", label: "", book: "천지개벽경", numberingSource: "anchor" }] },
    { work: "donggok", title: "동곡비서", numbering: "장.절", defaultEdition: "-", scope: "shared", editions: [{ edition: "-", label: "", book: "동곡비서", numberingSource: "label" }] },
    { work: "yonghwa", title: "용화전경", numbering: "장.절", defaultEdition: "-", scope: "shared", editions: [{ edition: "-", label: "", book: "용화전경", numberingSource: "label" }] },
    { work: "gobuin", title: "고부인 신정기", numbering: "장.절", defaultEdition: "-", scope: "shared", editions: [{ edition: "-", label: "", book: "고부인 신정기", numberingSource: "label" }] },
    { work: "gongsagi", title: "증산천사공사기", numbering: "장.절", defaultEdition: "-", scope: "shared", editions: [{ edition: "-", label: "", book: "증산천사공사기", numberingSource: "label" }] },
    { work: "yuseo", title: "상제님 유서", numbering: "장", defaultEdition: "-", scope: "shared", editions: [{ edition: "-", label: "", book: "상제님 유서", numberingSource: "chapter" }] },
    // 교단 출간 책 — 오너가 공용으로 정하기 전까지 jsbeob 전용(열린 질문 O6)
    { work: "bjg60", title: "증산법종교 60년사", numbering: "장", defaultEdition: "-", scope: "tenant", editions: [{ edition: "-", label: "", book: "증산법종교 60년사", numberingSource: "chapter" }] },
  ],
  aliases: [
    { alias: "대순전경", target: "daesoon", weight: 1 },
    { alias: "대순전경 초판", target: "daesoon@1", weight: 1 },
    { alias: "초판 대순전경", target: "daesoon@1", weight: 1 },
    { alias: "대순", target: "daesoon", weight: 1, short: true },
    { alias: "화은당실기", target: "hwaeundang", weight: 1 },
    { alias: "화은당 실기", target: "hwaeundang", weight: 1 },
    { alias: "실기", target: "hwaeundang", weight: 1, short: true, requiresPrior: "hwaeundang" },
    { alias: "천지개벽경", target: "cheonji", weight: 1 },
    { alias: "개벽경", target: "cheonji", weight: 1, short: true },
    { alias: "동곡비서", target: "donggok", weight: 1 },
    { alias: "용화전경", target: "yonghwa", weight: 1 },
    { alias: "고부인 신정기", target: "gobuin", weight: 1 },
    { alias: "고부인신정기", target: "gobuin", weight: 1 },
    { alias: "증산천사공사기", target: "gongsagi", weight: 1 },
    { alias: "공사기", target: "gongsagi", weight: 1, short: true },
    { alias: "상제님 유서", target: "yuseo", weight: 1 },
    { alias: "증산법종교 60년사", target: "bjg60", weight: 1 },
    { alias: "60년사", target: "bjg60", weight: 1, short: true },
    // 금지 별칭(4.1-1): 다른 교단의 다른 책
    { alias: "전경", target: null, weight: -1, short: true, note: "대순진리회 『전경』 — 대순전경으로 잇지 않음" },
    { alias: "도전", target: null, weight: -1, short: true, note: "증산도 『도전』 — 서재에 없음" },
    { alias: "증산도 도전", target: null, weight: -1, note: "증산도 『도전』 — 서재에 없음" },
  ],
  qualifiers: [
    { work: "cheonji", qualifier: "정영규", target: null, note: "정영규 『천지개벽경』 — 서재의 천지개벽경과 다른 책(오너 결정 11: 서재에 넣지 않음)" },
  ],
};

export function findWork(dict: WorkDict, work: string): WorkDef | undefined {
  return dict.works.find((w) => w.work === work);
}

/** 'daesoon' / 'daesoon@1' → [work, edition|null] */
export function splitTarget(t: string): [string, string | null] {
  const i = t.indexOf("@");
  return i < 0 ? [t, null] : [t.slice(0, i), t.slice(i + 1)];
}

/** 책 이름(서재 도서 제목) → [work, edition] */
export function editionOfBook(dict: WorkDict, book: string): [WorkDef, EditionDef] | null {
  for (const w of dict.works) for (const e of w.editions) if (e.book === book) return [w, e];
  return null;
}
