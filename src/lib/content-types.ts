// 자료(문서·장소) 종류 라벨과 정렬 규칙 — 서버·클라이언트 공용.
// 복원(2026-11-01): 배포본 content-types 청크와 클라이언트 library 청크 기준.

/** 지도 장소 종류(관리자 장소 편집의 선택지 묶음) */
export const MAP_KIND_GROUPS = [
  {
    label: "법종교",
    kinds: [
      { value: "jeongak", label: "전각" },
      { value: "branch", label: "지부·분원" },
      { value: "affiliated", label: "기타 소속" },
    ],
  },
  {
    label: "외부",
    kinds: [
      { value: "sacred", label: "성지" },
      { value: "general", label: "일반 장소" },
    ],
  },
];

// 복원: 추정 — 배포본에는 이 값이 계산만 되고 쓰이지 않아 이름이 남지 않았다.
export const MAP_KIND_LABEL: Record<string, string> = Object.fromEntries(
  MAP_KIND_GROUPS.flatMap((g) => g.kinds.map((k) => [k.value, k.label])),
);

/** 소개(about) 문서 종류 */
export const ABOUT_KINDS: Record<string, string> = {
  person: "창교",
  doctrine: "교기·교지·교리",
  history: "연혁",
  org: "조직",
  branches: "지부·분원·기관",
  anthem: "교가",
  directions: "찾아오시는 길",
  overview: "일반 소개",
};

/** 소개 메인·옆 목록에서 빼는 분류 — 조직표는 싣지 않는다 (2026-11-20 사용자 결정) */
export const ABOUT_HIDDEN = new Set(["org"]);

/** 소개 페이지 하위 메뉴 순서 — 일반 소개(증산법종교 본부)는 연혁 앞 (2026-12-02 오너 결정) */
export const ABOUT_NAV = ["person", "doctrine", "overview", "history", "branches", "directions"];

/** 하위 메뉴에서만 분류 이름 대신 쓰는 글자 (2026-12-02 오너 결정: 메뉴는 '법종교 본부', 글 제목은 그대로) */
export const ABOUT_NAV_LABEL: Record<string, string> = { overview: "법종교 본부" };

// 복원: 이름 추정 — 클라이언트 청크에만 남은 장소 종류 라벨
export const PLACE_KINDS: Record<string, string> = {
  jeongak: "전각",
  landmark: "성지·유적",
  branch: "지부·분원",
  etc: "기타 장소",
};

const koCollator = new Intl.Collator("ko");

/** 법종교 간행·관련 묶음 이름 (2026-11-28) — 도서 목록 위 묶음 소제목·배지 */
export const BJG_LABEL = "법종교 간행·관련";
export const BJG_OTHERS_LABEL = "교계 참고 도서";

type OrderRow = { bjg?: boolean; pinned?: boolean; order: number; title: string };
/**
 * 자료 목록 기본 정렬: 법종교 간행·관련(bjg) 묶음 먼저(묶음 안은 order — 관리 화면에서 정함),
 * 그 아래는 고정(pinned) 먼저(고정끼리는 order), 나머지는 가나다순
 */
export const libraryOrder = (a: OrderRow, b: OrderRow) =>
  Number(!!b.bjg) - Number(!!a.bjg) ||
  (a.bjg ? a.order - b.order : 0) ||
  Number(!!b.pinned) - Number(!!a.pinned) ||
  (a.pinned ? a.order - b.order : 0) ||
  koCollator.compare(a.title, b.title);
