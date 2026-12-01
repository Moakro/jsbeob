// 화면 크기에 맞춘 사진 주소 — src/pages/img/[w]/[...key].ts 가 사진 창고 원본(WebP)을 이 폭으로 줄여 준다 (2026-12-01)
export const IMG_WIDTHS = [960, 1280, 1600] as const;

/** 사진 창고 원본 주소(/api/files/media/….webp)면 줄인 주소, 아니면 null */
export function resizedUrl(url: string, w: (typeof IMG_WIDTHS)[number]): string | null {
  const m = url.match(/^\/api\/files\/(media\/[A-Za-z0-9/_-]+\.webp)$/);
  return m ? `/img/${w}/${m[1]}` : null;
}

/**
 * <img srcset> 값 — 줄인 사진들 + 원본. 원본 폭(width)보다 작은 폭만 넣는다(늘려 만들지 않으므로).
 * 사진 창고 주소가 아니면 undefined(원본 한 장만 쓴다).
 */
export function resizedSrcset(url: string, width: number | null | undefined): string | undefined {
  const w0 = width || 0;
  if (!w0 || !resizedUrl(url, 960)) return undefined;
  const parts = IMG_WIDTHS.filter((w) => w < w0).map((w) => `${resizedUrl(url, w)} ${w}w`);
  return parts.length ? [...parts, `${url} ${w0}w`].join(", ") : undefined;
}
