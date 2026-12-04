// 지도 테마 틀 (2026-12-02) — 자료실 '장소' 탭 아래. 소개 글(tags.theme_post_id)과 그 테마 장소 화면들이
// 같은 틀(자료실 탭 줄 '장소' 켜짐·옆 목록·모바일 목록 시트)에서 가운데 본문만 바뀐다. 모든 지도 테마에 같은 규칙 —
// 소개 글이 없는 테마는 소개 화면에 본문이 없을 뿐(제목 = 테마 칩, 번호 목록) 틀은 같다 (2026-12-04 일반화).
//   소개      /archive/places/<테마 키>/            (테마 키 = 태그 slug)
//   장소 화면 /archive/places/<테마 키>/<지도 장소 id>/
// 보통 링크 이동이라 공유·새로 고침·뒤로 가기가 그대로 된다.
// 장소 순서·이름·페이지·마커는 API(theme-points = 서랍 테마와 같은 계산)를 그대로 따른다.
import { LIBRARY_BOARD, getThemePoints, listThemes, type Theme } from "./content";

export type ThemePoint = { id: string; name: string; color: string; icon: string; href: string | null };
/** 장소 페이지 종류 — 테마 안에서 그릴 수 있는 것만. 나머지(자료실 책·장 등)는 단독 페이지로 링크 */
export type ThemePage =
  | { type: "place"; slug: string }
  | { type: "jeongak"; slug: string }
  | { type: "about"; slug: string }
  | { type: "post"; board: string; id: string };

const UUID = /^[0-9a-f-]{36}$/;
const dec = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
/** 장소 페이지 주소(API refHref 규칙) → 종류 */
export function themePageOf(href: string | null): ThemePage | null {
  if (!href) return null;
  const seg = href.split(/[?#]/)[0].split("/").filter(Boolean).map(dec);
  if (seg.length === 3 && seg[0] === "archive" && seg[1] === "places") return { type: "place", slug: seg[2] };
  if (seg.length === 2 && seg[0] === "jeongak") return { type: "jeongak", slug: seg[1] };
  if (seg.length === 2 && seg[0] === "about") return { type: "about", slug: seg[1] };
  if (seg.length === 3 && seg[0] === "archive" && UUID.test(seg[2])) return { type: "post", board: LIBRARY_BOARD, id: seg[2] };
  if (seg.length === 3 && seg[0] === "community") return { type: "post", board: seg[1], id: seg[2] };
  return null;
}

export const themePointHref = (theme: Theme, pointId: string) => `${theme.href}${encodeURIComponent(pointId)}/`;

export const findTheme = async (request: Request, key: string) =>
  (await listThemes(request)).find((t) => t.key === key) ?? null;

/** 테마 소개 화면 제목 — 소개 글 제목, 소개 글이 없으면 테마 이름 */
export const themeTitle = (theme: Theme) => theme.post?.title ?? theme.name;

type Nav = { href: string; label: string } | null;

/** 테마 화면 제목 앞 지도 테마 칩(ThemeChip) — 이름·색 = 지도 테마, 누르면 테마 소개 화면 (2026-12-02) */
export const themeChipOf = (theme: Theme) => ({ label: theme.name, color: theme.color, href: theme.href });

/**
 * 테마 틀 데이터 — 이전·다음(소개 → 장소들 순서), 번호 목록 points(옆 목록·모바일 목록 시트·본문 아래 — 모두 ThemeRows,
 * 번호 = 지도 마커 번호), 제목 앞 테마 칩.
 * head: 옆 목록·모바일 목록 시트 맨 위 테마 줄(지도 테마 칩 + 소개 글 제목, 누르면 소개 화면, 소개 화면이면 지금 줄) —
 *   장소 탭·장소 단독 옆 목록의 테마 줄과 같은 모양 (2026-12-02 오너 추가 결정).
 * pointId 가 없으면 소개 화면. 장소 줄 링크는 테마 안 장소 화면으로(그릴 수 없는 종류는 단독 페이지 그대로).
 */
export async function themeFrame(request: Request, theme: Theme, pointId: string | null = null) {
  const raw: ThemePoint[] = await getThemePoints(request, theme.key);
  const points = raw.map((p) => {
    const page = themePageOf(p.href);
    return { ...p, page, href: page ? themePointHref(theme, p.id) : p.href };
  });
  const seq = [
    { key: `theme:${theme.key}`, title: themeTitle(theme), href: theme.href, on: !pointId },
    ...points.filter((p) => p.href).map((p) => ({ key: `point:${p.id}`, title: p.name, href: p.href!, on: p.id === pointId })),
  ];
  const at = seq.findIndex((s) => s.on);
  const prev: Nav = at > 0 ? { href: seq[at - 1].href, label: seq[at - 1].title } : null;
  const next: Nav = at >= 0 && at < seq.length - 1 ? { href: seq[at + 1].href, label: seq[at + 1].title } : null;
  const point = pointId ? (points.find((p) => p.id === pointId) ?? null) : null;
  const head = { title: themeTitle(theme), href: theme.href, on: !pointId, theme: { label: theme.name, color: theme.color } };
  return { prev, next, points, point, head, chip: themeChipOf(theme) };
}
