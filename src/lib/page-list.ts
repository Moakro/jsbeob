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
