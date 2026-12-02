// 자료실 목록 행 — 문서형(article) 카테고리와 게시물형(post) 카테고리를 같은 행 모양으로 만든다.
// 복원(2026-11-01): 배포본 서버 청크(library-rows_*.mjs)의 프로젝트 코드.
import { listArticles, listLibraryPosts, listPlaceIndex, listThemes } from "./content";
import { articleHref, libPostHref, sortForCategory } from "./library";

export interface LibRow {
  key: string;
  id: string | null;
  title: string;
  hanja?: string | null;
  href: string;
  meta?: string | null;
  pinned?: boolean;
  featured?: boolean;
  /** 법종교 간행·관련 도서 (2026-11-28) */
  bjg?: boolean;
  order?: number;
  date?: string | null;
  thumb?: any;
  draft?: boolean;
  series?: any;
  /** 책 카드용 (2026-11-21) — 장 수·소개·표지 한 줄 */
  chapters?: number;
  summary?: string | null;
  byline?: string | null;
  /** 장소 줄: 지도 마커와 같은 색·아이콘 */
  marker?: { color: string; icon: string };
  /** 지도 테마 줄: 제목 앞 지도 테마 칩(ThemeChip) — 이름·색 = 지도 테마 칩 */
  theme?: { label: string; color: string };
}

/** 자료실 장소 줄(place-index 항목) — '장소' 탭과 '전체' 탭 장소 상자가 같이 쓴다 (2026-12-02) */
export const placeRow = (p: any): LibRow => ({
  key: p.id,
  id: p.id,
  href: p.href,
  title: p.name,
  hanja: p.name_hanja,
  draft: p.status === "draft",
  marker: { color: p.color, icon: p.icon },
});

/**
 * 지도 테마 줄 — 장소 탭·'전체' 탭 장소 상자·장소 옆 목록·모바일 목록 시트 맨 위. 모든 목록이 이 한 규칙(2026-12-02 오너 결정):
 * 제목(소개 글 제목) 앞에 지도 테마 칩(ThemeChip — 지도 테마 이름·색), 누르면 테마 소개 화면.
 */
export const themeRow = (t: any): LibRow => ({
  key: `theme:${t.key}`,
  id: t.post.id,
  href: t.href,
  title: t.post.title,
  theme: { label: t.name, color: t.color },
});

/**
 * 자료실 '장소' 탭 목록 — 맨 위 묶음 = 지도 테마, 그 아래 장소(지도 테마 순서 묶음). 묶음 사이는 구분선.
 * '장소' 탭(places/index)과 장소 단독 페이지의 옆 목록이 같이 쓴다 (2026-12-02).
 */
export async function placeTabGroups(request: Request) {
  const [items, themes] = await Promise.all([listPlaceIndex(request), listThemes(request)]);
  const groups: { key: string; rows: LibRow[] }[] = themes.length ? [{ key: "theme:", rows: themes.map(themeRow) }] : [];
  for (const p of items) {
    const row = placeRow(p);
    const last = groups[groups.length - 1];
    if (last && last.key === (p.group ?? "")) last.rows.push(row);
    else groups.push({ key: p.group ?? "", rows: [row] });
  }
  return { groups, themes, places: items };
}
/**
 * 장소 최근 등록순 목록 (2026-12-02 오너 결정) — 맨 위 지도 테마 줄, 그 아래 장소(최근 등록순, 번호 없음).
 * '전체' 탭 장소 상자(limit 10)와 장소 단독 페이지의 옆 목록·모바일 목록 시트(전부)가 같이 쓴다.
 */
export function placeRecentGroups(themes: any[], places: any[], limit = Infinity) {
  const recent = [...places]
    .sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")))
    .slice(0, limit)
    .map(placeRow);
  return [
    ...(themes.length ? [{ key: "theme:", rows: themes.map(themeRow) }] : []),
    ...(recent.length ? [{ key: "place:", rows: recent }] : []),
  ];
}
/** 장소 목록 → 옆 목록(SideList) 항목 — 줄 표시(테마 칩·장소 마커)는 LibRow 그대로, 묶음 첫 줄에 sep(구분선) */
export const placeSideItems = (groups: { key: string; rows: LibRow[] }[], onHref: string | null) =>
  groups.flatMap((g, gi) =>
    g.rows.map((r, i) => ({
      key: r.key,
      title: r.title,
      hanja: r.hanja,
      href: r.href,
      on: r.href === onHref,
      draft: r.draft,
      sep: gi > 0 && i === 0,
      marker: r.marker,
      theme: r.theme,
    })),
  );

const fromArticle = (a: any, extra: Partial<LibRow> = {}): LibRow => ({
  key: a.id,
  id: a.id,
  title: a.title,
  hanja: a.title_hanja,
  href: articleHref(a.kind, a.slug),
  meta: a.chapter_count ? `${a.chapter_count}장` : null, // 책(2026-10-02): 장 수
  chapters: a.chapter_count ?? 0,
  summary: a.summary ?? null,
  byline: a.meta?.byline ?? null,
  pinned: !!a.pinned,
  bjg: !!a.bjg,
  featured: !!a.featured,
  order: a.sort_order ?? 0,
  date: a.published_at ?? a.updated_at,
  thumb: a.thumb,
  draft: a.status === "draft",
  ...extra,
});

/** 문서형 카테고리 행. 경전도 DB 자료실 책(2026-11-14 전환, 옛 content/scripture 병합 제거)이다. */
export async function articleRows(request: Request, cat: { key: string; list_order: string }, library?: any[]) {
  const all = library ?? (await listArticles(request, "library", cat.key));
  const mine = all.filter((a: any) => a.kind === cat.key);
  const rows: LibRow[] = mine.map((a: any) => fromArticle(a));
  return sortForCategory(cat.list_order, rows as any);
}

const ymd = (s: string) => String(s).slice(0, 10).replace(/-/g, ".");

/** 게시물형 카테고리 행(최근순, 커서 페이지) */
export async function postRows(request: Request, cat: { key: string }, opts: { limit?: number; before?: string | null } = {}) {
  const { items, next } = await listLibraryPosts(request, cat.key, opts);
  const rows: LibRow[] = items.map((p: any) => ({
    key: p.id,
    id: p.id,
    title: p.title,
    href: libPostHref(p.category, p.id),
    meta: ymd(p.created_at),
    series: p.series,
  }));
  return { rows, next };
}
