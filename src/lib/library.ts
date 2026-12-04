// 자료실 공용 상수·경로·관리 API — 서버(content.ts)와 클라이언트(관리자·글쓰기) 양쪽에서 쓴다.
// 복원(2026-11-01): 배포본 서버 청크(content_*.mjs)와 클라이언트 청크(_astro/library.*.js) 기준.
import { libraryOrder } from "./content-types";

export interface LibraryCategory {
  key: string;
  label: string;
  type: "article" | "post";
  list_order: "alpha" | "toc" | "recent";
  as_book: boolean;
  sort_order: number;
  place: "main" | "side";
  intro: string | null;
}

/** API 응답이 없을 때 쓰는 기본 카테고리 */
export const DEFAULT_LIBRARY_CATEGORIES: LibraryCategory[] = [
  { key: "book", label: "도서", type: "article", list_order: "alpha", as_book: false, sort_order: 1, place: "main", intro: null },
  { key: "mantra", label: "주문", type: "article", list_order: "alpha", as_book: true, sort_order: 2, place: "main", intro: null },
  { key: "etc", label: "기타 자료", type: "post", list_order: "recent", as_book: true, sort_order: 3, place: "side", intro: null },
];

/** 시리즈 아이콘(Material Symbols) */
export const SERIES_ICON_PATH =
  "M640-260q92 0 156-64.49 64-64.5 64-156Q860-572 796-636q-64-64-156-64-30.51 0-59.33 8.04Q551.86-683.93 527-669q34 38 53.5 86T600-480q0 55-19.5 103T527-291q24.86 14.93 53.67 22.96Q609.49-260 640-260Zm-160-69q28-29 44-68.25t16-83Q540-524 524-563t-44-68q-28 29-44 68.25t-16 83Q420-436 436-397t44 68Zm-160 69q30.51 0 59.33-8.04Q408.14-276.07 433-291q-34-38-53.5-86T360-480q0-55 19.5-103t53.5-86q-24.86-14.93-53.67-22.96Q350.51-700 320-700q-91.3 0-155.65 64Q100-572 100-480.49q0 91.5 64.35 156Q228.7-260 320-260Zm0 60q-117 0-198.5-81.5T40-480q0-117 81.5-198.5T320-760q45 0 85.5 13t74.5 37q34-24 74.5-37t85.5-13q117 0 198.5 81.5T920-480q0 117-81.5 198.5T640-200q-45 0-85.5-13T480-250q-34 24-74.5 37T320-200Z";

/** 게시물형 자료가 들어가는 게시판 */
export const LIBRARY_BOARD = "etc";
/** 경전(content/scripture) 이 붙는 카테고리 */
export const SCRIPTURE_CATEGORY = "book";

export const catHref = (key: string) => `/archive/${encodeURIComponent(key)}/`;
export const articleHref = (kind: string, slug: string) =>
  `/archive/${encodeURIComponent(kind)}/${encodeURIComponent(slug)}/`;
/** 장 주소 안의 장 이름 — 장 slug 가 "책slug-" 로 시작하면 그 뒤만 쓴다 (hwaeundang-silgi-1 → 1). API blocks.ts chapterPath 와 같은 규칙 */
export const chapterKey = (bookSlug: string, chapSlug: string) =>
  chapSlug.startsWith(`${bookSlug}-`) && chapSlug.length > bookSlug.length + 1 ? chapSlug.slice(bookSlug.length + 1) : chapSlug;
export const chapterHref = (kind: string, bookSlug: string, chapSlug: string) =>
  `${articleHref(kind, bookSlug)}${encodeURIComponent(chapterKey(bookSlug, chapSlug))}/`;
/** 권 묶음 — 장 글 meta 의 vol·vol_name·vol_hanja·year·year_ganji·chap (2026-12-03, jsbooks 천지개벽경 권·장).
 *  meta 는 영문 소문자 키·글자 값만 저장되므로(API normMeta) 숫자도 글자로 둔다. vol 이 없으면 null(묶음 없는 책은 지금 목차 그대로) */
export function volumeOf(meta: Record<string, unknown> | null | undefined) {
  const n = Number(meta?.vol);
  if (!Number.isInteger(n) || n < 1) return null;
  const name = meta?.vol_name ? String(meta.vol_name) : "";
  const hanja = meta?.vol_hanja ? String(meta.vol_hanja) : "";
  const sub = [meta?.year_ganji, meta?.year].filter((x) => x != null && x !== "").join(" ");
  const chap = Number(meta?.chap);
  return {
    n,
    name,
    /** "권 1 · 신축편(辛丑篇)" */
    title: `권 ${n}${name ? ` · ${name}${hanja ? `(${hanja})` : ""}` : ""}`,
    /** "권 1 신축편" — 장 화면 위쪽 줄 */
    short: `권 ${n}${name ? ` ${name}` : ""}`,
    /** "辛丑 1901" */
    sub,
    /** 권 안의 장 번호 */
    chap: Number.isInteger(chap) && chap > 0 ? chap : null,
  };
}

// ── 책 차례 묶음 (2026-12-04, 부품 통합 PR-5) — 책 메인 목차와 장 화면 옆 차례·휴대폰 차례 시트가 이 규칙 하나를 쓴다 ──
// 책마다 다르면 명시적으로 나눈다(억지로 하나로 만들지 않는다):
//   ① 권 묶음 책(어느 장이든 meta.vol): 묶음 = 권(접기, VolumeHead). 권 없는 장(서(序) 등)은
//      - 책 메인: 권들 앞이면 '서문', 뒤면 '부록' 머리(meta.part 가 있으면 그 값)
//      - 장 화면 차례: 묶음 없이 제자리(지금과 같음 — 권 사이 머리 줄을 늘리지 않는다)
//   ② 권 없는 책: 묶음 = 서문·본문·부록(chapterPart). 묶음이 둘 이상일 때만 머리 줄 — 책 메인·장 화면 차례 같은 규칙
// 서문·부록 판단: 장 글 meta.part('서문'|'본문'|'부록')가 있으면 그것, 없으면 제목 글자(아래 정규식, 예전 규칙)
export const BOOK_PARTS = ["서문", "본문", "부록"] as const;
export type BookPart = (typeof BOOK_PARTS)[number];
/** meta.part 만 본 장의 묶음 — 없거나 모르는 값이면 null */
export const metaPart = (meta: Record<string, unknown> | null | undefined): BookPart | null =>
  (BOOK_PARTS as readonly string[]).includes(String(meta?.part ?? "")) ? (String(meta!.part) as BookPart) : null;
/** 장의 묶음 — meta.part 우선, 없으면 제목(서문·序·머리말·일러두기 → 서문 / 부록·附錄·후기·발문·跋 → 부록 / 나머지 본문) */
export function chapterPart(c: { title?: string | null; meta?: Record<string, unknown> | null }): BookPart {
  const m = metaPart(c.meta);
  if (m) return m;
  const t = c.title ?? "";
  return /^(서문|序|머리말|일러두기)/.test(t) ? "서문" : /^(부록|附錄|후기|발문|跋)/.test(t) ? "부록" : "본문";
}
/** 권 없는 책의 차례 묶음 머리를 보일지 — 묶음이 둘 이상일 때만(책 메인과 같은 규칙) */
export const showPartHeads = (chapters: { title?: string | null; meta?: Record<string, unknown> | null }[]) =>
  new Set(chapters.map(chapterPart)).size > 1;

/** content/scripture 시절의 옛 경로(/archive/<책>/…)를 받아 줄 책 — 2026-11-14 DB 전환 후에도 주소 유지 */
export const LEGACY_SCRIPTURE_BOOKS = new Set(["hwaeundang-silgi"]);
export const libPostHref = (category: string | null | undefined, id: string) =>
  `/archive/${encodeURIComponent(category || LIBRARY_BOARD)}/${encodeURIComponent(id)}/`;
export const scriptureHref = (book: string, chap?: string) =>
  `/archive/${SCRIPTURE_CATEGORY}/${encodeURIComponent(book)}/${chap ? `${encodeURIComponent(chap)}/` : ""}`;

const ko = new Intl.Collator("ko");

/** 카테고리 목록 정렬 방식(list_order)대로 행을 정렬한다. */
export function sortForCategory<T extends { order: number; title: string; date?: string | null; pinned?: boolean; bjg?: boolean }>(
  listOrder: string,
  rows: T[],
): T[] {
  if (listOrder === "toc") return rows.sort((a, b) => a.order - b.order || ko.compare(a.title, b.title));
  if (listOrder === "recent") return rows.sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
  return rows.sort(libraryOrder);
}

// ── 자료실 관리 API (클라이언트) ──
async function req<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "same-origin", ...init });
  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) throw new Error(data?.error || `요청 실패 (${res.status})`);
  return data as T;
}
const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const library = {
  categories: () => req("/api/library/categories"),
  createCategory: (input: Partial<LibraryCategory>) => req("/api/library/categories", jsonBody("POST", input)),
  updateCategory: (key: string, input: Partial<LibraryCategory>) =>
    req(`/api/library/categories/${encodeURIComponent(key)}`, jsonBody("PUT", input)),
  /** 책 순서·'법종교 간행' 표시 저장 (2026-11-28) — 그 분류의 최상위 책 전부. status 는 안 바뀐다 */
  orderBooks: (kind: string, bjg: string[], others: string[]) =>
    req("/api/admin/content/books/order", jsonBody("PUT", { kind, bjg, others })),
  /** 목록에서 공개/비공개(작성 중) 바로 바꾸기 — 책이면 장도 함께 (2026-11-28) */
  setStatus: (id: string, status: "published" | "draft") =>
    req(`/api/admin/content/articles/${encodeURIComponent(id)}/status`, jsonBody("PUT", { status })),
  orderCategories: (keys: string[]) => req("/api/library/categories/order", jsonBody("PUT", { keys })),
  deleteCategory: (key: string) => req(`/api/library/categories/${encodeURIComponent(key)}`, { method: "DELETE" }),
  series: () => req("/api/library/series"),
  createSeries: (title: string) => req("/api/library/series", jsonBody("POST", { title })),
};
