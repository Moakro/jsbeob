// 페이지 목록 모델 (2026-12-04, 부품 통합 PR-1) — 상세 화면 옆 목록(SideList)·모바일 목록 시트(RefDrawer)·이전·다음(DocPager)이
// 같은 목록 하나에서 나온다. 이전·다음과 위치(창교 1/4)를 화면마다 따로 계산하지 않고 여기 한 곳에서.
// 서버(.astro)·브라우저(RefDrawer) 모두 쓴다 — 순수 함수만 둔다.

/** 이전·다음 한 칸 — DocPager 데이터·아래 막대 ‹ › */
export type PageNav = { href: string; label: string } | null;

/** 목록 한 줄 — 옆 목록 항목(SideList items)과 같은 칸. nav: 이전·다음 글자(없으면 title) */
export interface PageListItem {
  key?: string;
  title: string;
  href: string;
  on?: boolean;
  hanja?: string | null;
  sub?: string | null;
  draft?: boolean | string;
  group?: string | null;
  fold?: boolean;
  sep?: boolean;
  nav?: string;
  [k: string]: unknown;
}

/** 목록에서 지금 줄(on) 앞·뒤 — 지금 줄이 없으면 둘 다 null */
export function pageNeighbors<T extends { href: string; title: string; on?: boolean; nav?: string }>(
  list: T[],
): { prev: PageNav; next: PageNav } {
  const at = list.findIndex((s) => s.on);
  const nav = (s: T | undefined): PageNav => (s ? { href: s.href, label: s.nav ?? s.title } : null);
  return { prev: at > 0 ? nav(list[at - 1]) : null, next: at >= 0 ? nav(list[at + 1]) : null };
}

/** 지금 줄의 위치 — 묶음이 있으면 '창교 1/4'(그 묶음 안), 없으면 '3/12'. 지금 줄이 없으면 '' */
export function pagePosition<T extends { on?: boolean; group?: string | null }>(list: T[]): string {
  const cur = list.find((p) => p.on);
  if (!cur) return "";
  const g = cur.group ?? "";
  const same = list.filter((p) => (p.group ?? "") === g);
  return `${g ? `${g} ` : ""}${same.indexOf(cur) + 1}/${same.length}`;
}

// ── 페이지 목록 모델 하나 (2026-12-04, 부품 통합 PR-2) ──
// PC 옆 목록(SideList)과 모바일 목록 시트(RefDrawer)가 같은 모델을 같은 부품(PageList.svelte)으로 그린다.
// SideList 가 이 모델을 data-page-model(JSON)로 남기고, RefDrawer 는 HTML 을 다시 읽지 않고 이 JSON 을 쓴다.

/** 목록 한 줄(그리기용) — draft 는 배지 글자(없으면 ""), sep 은 첫 줄이 아닐 때만 */
export interface PageModelItem {
  title: string;
  href: string;
  on: boolean;
  hanja: string;
  sub: string;
  group: string;
  groupSub: string;
  /** 책 묶음 머리(서문·본문·부록) — 책 메인 목차와 같은 모양(VolumeHead), 접지 않음 */
  bookGroup: boolean;
  fold: boolean;
  draft: string;
  sep: boolean;
  marker: { color: string; icon: string } | null;
  theme: { label: string; color: string } | null;
}
export interface PageModelTheme {
  current: string | null;
  head: { title: string; href?: string | null; on?: boolean; theme: { label: string; color: string } } | null;
  points: { id: string; name: string; color: string; icon: string; href: string | null }[];
}
export interface PageListModel {
  /** 목록 이름 — '전각 목록', '화은당실기 차례' */
  label: string;
  /** 맨 위 머리 줄 — 책 차례의 책 이름·한자·책 메인 링크 */
  head: { title: string; hanja: string; href: string } | null;
  items: PageModelItem[];
  /** 지도 테마 안 화면 — 줄 대신 테마 목록(ThemeRows). items 는 위치 계산용으로 같은 순서 */
  theme: PageModelTheme | null;
  /** 목록이 한 쪽만 싣는 경우(보관함 글) 전체 위치 '12/340' */
  pos: string;
}

type ThemeHead = PageModelTheme["head"];
type ThemePoint = { id: string; name: string; color: string; icon: string; href?: string | null };

/** 옆 목록 입력(SideList props) → 모델 */
export function pageListModel(o: {
  label: string;
  items?: any[];
  head?: { title: string; hanja?: string | null; href: string } | null;
  draftLabel?: string;
  themePoints?: ThemePoint[] | null;
  themeCurrent?: string | null;
  themeHead?: ThemeHead;
  pos?: string;
}): PageListModel {
  const draftLabel = o.draftLabel ?? "작성 중";
  const theme = o.themePoints?.length
    ? {
        current: o.themeCurrent ?? null,
        head: o.themeHead ?? null,
        points: o.themePoints.map(({ id, name, color, icon, href }) => ({ id, name, color, icon, href: href ?? null })),
      }
    : null;
  // 테마 화면: 위치(1/5)·목록 수는 테마 줄(머리 + 링크 있는 장소) 순서로
  const src: any[] = theme
    ? [
        ...(theme.head?.href ? [{ title: theme.head.title, href: theme.head.href, on: !!theme.head.on }] : []),
        ...theme.points.filter((p) => p.href).map((p) => ({ title: p.name, href: p.href, on: p.id === theme.current })),
      ]
    : (o.items ?? []);
  const items: PageModelItem[] = src.map((s, i) => ({
    title: String(s.title ?? ""),
    href: String(s.href ?? ""),
    on: !!s.on,
    hanja: s.hanja ?? "",
    sub: s.sub ?? "",
    group: s.group ?? "",
    groupSub: s.groupSub ?? "",
    bookGroup: !!s.bookGroup,
    fold: !!s.fold,
    draft: s.draft ? (typeof s.draft === "string" ? s.draft : draftLabel) : "",
    sep: !!s.sep && i > 0,
    marker: s.marker ? { color: s.marker.color ?? "", icon: s.marker.icon ?? "" } : null,
    theme: s.theme ? { label: s.theme.label, color: s.theme.color ?? "" } : null,
  }));
  return {
    label: o.label,
    head: o.head ? { title: o.head.title, hanja: o.head.hanja ?? "", href: o.head.href } : null,
    items,
    theme,
    pos: o.pos ?? "",
  };
}

// ── 옆 칸에 무엇을 보이나 (2026-12-04 오너 개념) ──
// 기본: 상위 트리가 있으면 상위 트리를, 없으면 목록(PageList)을 보인다. 화면 종류에 따라 다를 수 있고, 그 분기는 여기 표에만 적는다.
//   - 목록(기본, DocFrame side=항목들): 자료실(도서·장·주문·기타 자료·장소·지도 테마)·소개·전각·미디어
//   - 상위 트리(DocFrame slot="side"): 옛 홈페이지 보관함 글 — 찾기 + 게시판 › 분류 트리(LegacySide, 지금 분류 강조)
// 좁은 화면의 아래 막대 '목록' 시트는 늘 목록이다 — 트리 화면도 같은 범위의 글 목록 모델(side)을 DocFrame 이 숨은 데이터로 남긴다.
// 옆 칸을 고르는 곳은 DocFrame 하나뿐이다(페이지마다 if 를 두지 않는다).
export type SidePanel = "list" | "tree";
