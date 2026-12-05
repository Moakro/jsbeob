// 블록 본문 편집(관리자 문서·게시글 에디터) 공용 — 관리자 API, 사진 업로드, 블록 ↔ API 변환.
// 복원(2026-11-01): 배포본 _astro/blocks.*.js 기준. parseYouTube 외 함수 이름은 원본에 남지 않아 새로 붙였다
// (압축명: a=adminApi b=resizeImage e=emptyBlock f=fromApi h=hasContent k=fmtKst l=loadImageBlocks
//  n=newImage p=parseYouTube s=searchContent t=toApi u=uploadImage).

async function req<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "same-origin", ...init });
  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) {
    const err = new Error(data?.error || `요청 실패 (${res.status})`) as Error & { status?: number; data?: any };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export type ContentKind = "article" | "place";
const seg = (kind: ContentKind) => (kind === "article" ? "articles" : "places");

/** 관리자 API (/api/admin/*) */
export const adminApi = {
  list: (kind: ContentKind, section?: string) =>
    req(`/api/admin/content/${seg(kind)}${kind === "article" ? `?section=${section}` : ""}`),
  get: (kind: ContentKind, id: string) => req(`/api/admin/content/${seg(kind)}/${id}`),
  create: (kind: ContentKind, input: unknown) => req(`/api/admin/content/${seg(kind)}`, jsonBody("POST", input)),
  update: (kind: ContentKind, id: string, input: unknown) =>
    req(`/api/admin/content/${seg(kind)}/${id}`, jsonBody("PUT", input)),
  remove: (kind: ContentKind, id: string) => req(`/api/admin/content/${seg(kind)}/${id}`, { method: "DELETE" }),
  revisions: (kind: ContentKind, id: string) => req(`/api/admin/content/${seg(kind)}/${id}/revisions`),
  orderChapters: (bookId: string, ids: string[]) =>
    req(`/api/admin/content/articles/${encodeURIComponent(bookId)}/chapters/order`, jsonBody("PUT", { ids })),
  revision: (id: string) => req(`/api/admin/revisions/${id}`),

  listPoints: () => req("/api/admin/points"),
  getPoint: (id: string) => req(`/api/admin/points/${encodeURIComponent(id)}`),
  createPoint: (input: unknown) => req("/api/admin/points", jsonBody("POST", input)),
  updatePoint: (id: string, input: unknown) => req(`/api/admin/points/${encodeURIComponent(id)}`, jsonBody("PUT", input)),
  removePoint: (id: string) => req(`/api/admin/points/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // 지부·분원 (2026-11-06) — code 는 회원 소속이 참조하므로 새로 만들 때만 정한다
  listBranches: () => req("/api/admin/branches"),
  getBranch: (code: string) => req(`/api/admin/branches/${encodeURIComponent(code)}`),
  createBranch: (input: unknown) => req("/api/admin/branches", jsonBody("POST", input)),
  updateBranch: (code: string, input: unknown) =>
    req(`/api/admin/branches/${encodeURIComponent(code)}`, jsonBody("PUT", input)),
  removeBranch: (code: string) => req(`/api/admin/branches/${encodeURIComponent(code)}`, { method: "DELETE" }),
  orderBranches: (codes: string[]) => req("/api/admin/branches/order", jsonBody("PUT", { codes })),

  listTags: () => req("/api/admin/tags"),
  getTag: (id: string) => req(`/api/admin/tags/${encodeURIComponent(id)}`),
  createTag: (input: unknown) => req("/api/admin/tags", jsonBody("POST", input)),
  updateTag: (id: string, input: unknown) => req(`/api/admin/tags/${encodeURIComponent(id)}`, jsonBody("PUT", input)),
  removeTag: (id: string) => req(`/api/admin/tags/${encodeURIComponent(id)}`, { method: "DELETE" }),
  orderTags: (ids: string[]) => req("/api/admin/tags/order", jsonBody("PUT", { ids })),

  listMediaVideos: () => req("/api/admin/media-videos"),
  refreshMediaVideos: () => req("/api/admin/media-videos/refresh", { method: "POST" }),
  saveMediaVideo: (id: string, input: unknown) =>
    req(`/api/admin/media-videos/${encodeURIComponent(id)}`, jsonBody("PUT", input)),

  listHomeTiles: () => req("/api/admin/home-tiles"),
  createHomeTile: (input: unknown) => req("/api/admin/home-tiles", jsonBody("POST", input)),
  updateHomeTile: (id: string, input: unknown) =>
    req(`/api/admin/home-tiles/${encodeURIComponent(id)}`, jsonBody("PUT", input)),
  removeHomeTile: (id: string) => req(`/api/admin/home-tiles/${encodeURIComponent(id)}`, { method: "DELETE" }),
  orderHomeTiles: (ids: string[]) => req("/api/admin/home-tiles/order", jsonBody("PUT", { ids })),
  getHomeHero: () => req("/api/content/home-hero"),
  saveHomeHero: (mediaId: string | null) => req("/api/admin/home-hero", jsonBody("PUT", { mobile_media_id: mediaId })),

  listMedia: (opts: { q?: string; offset?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (opts.q) sp.set("q", opts.q);
    if (opts.offset) sp.set("offset", String(opts.offset));
    if (opts.limit) sp.set("limit", String(opts.limit));
    return req(`/api/admin/media?${sp}`);
  },
  uploadMedia: (blob: Blob, width: number, height: number) =>
    req("/api/admin/media", {
      method: "POST",
      headers: { "Content-Type": blob.type, "X-Image-Width": String(width), "X-Image-Height": String(height) },
      body: blob,
    }),
  updateMedia: (id: string, input: unknown) => req(`/api/admin/media/${id}`, jsonBody("PATCH", input)),
  deleteMedia: (id: string) => req(`/api/admin/media/${id}`, { method: "DELETE" }),

  listUsers: () => req("/api/admin/users"),
  updateUserLevel: (id: string, level: number) =>
    req(`/api/admin/users/${encodeURIComponent(id)}`, jsonBody("PATCH", { level })),
};

/** 사진을 긴 변 max 픽셀 이하 WebP 로 줄인다(EXIF 방향 반영). */
/** 브라우저가 읽지 못한 사진 — 형식 안내를 붙여 보인다 (2026-11-21) */
export class ImageDecodeError extends Error {}

/**
 * 고른 사진을 바로 메모리로 복사한다 (2026-12-01).
 * 안드로이드에서는 고른 뒤 원본 파일이 바뀌면(삼성 카메라가 찍은 직후 모션 포토·고화소 처리를 뒤에서 마치며
 * 파일을 다시 쓰는 경우 등) 브라우저가 그 File 을 더는 읽지 못해(NotReadableError) 올릴 때 '사진을 열 수 없습니다'가 난다.
 * 고르는 순간 내용을 떠 두면 글을 쓰는 동안 원본이 바뀌어도 그대로 올라간다.
 * 카메라 버튼으로 찍은 직후에는 파일이 아직 다 써지지 않았을 수 있어(0바이트·끝이 잘린 JPEG·읽기 실패)
 * 다 써질 때까지 잠깐씩 기다렸다 다시 읽는다(readImageBytes). 끝내 온전히 못 읽으면 원본을 그대로 돌려준다.
 */
export async function snapshotFile(file: File): Promise<File> {
  const r = await readImageBytes(file);
  if (!r.complete) {
    console.warn(`[사진] 고를 때 온전히 읽지 못해 원본을 그대로 둠 (${file.name}): ${r.reason}`);
    return file;
  }
  return new File([r.bytes as BlobPart], file.name, { type: file.type, lastModified: file.lastModified });
}
export const snapshotFiles = (files: File[]) => Promise.all(files.map(snapshotFile));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 다시 읽기 전 기다리는 시간(ms) — 첫 읽기는 바로, 그 뒤 합쳐 약 4초 */
export const READ_RETRY_DELAYS = [0, 300, 500, 700, 1000, 1500];

/**
 * 사진 파일 내용을 읽는다. 0바이트·끝이 잘림·읽기 실패면 READ_RETRY_DELAYS 만큼 기다렸다 다시 읽는다 (2026-12-01).
 * 끝내 온전하지 않으면 마지막으로 읽은 내용(없으면 null)과 이유를 돌려준다.
 */
export async function readImageBytes(
  file: Blob,
  delays: number[] = READ_RETRY_DELAYS,
): Promise<{ bytes: Uint8Array | null; complete: boolean; reason: string }> {
  const name = (file as File).name ?? "";
  let bytes: Uint8Array | null = null;
  let reason = "";
  for (let i = 0; i < delays.length; i++) {
    if (delays[i]) await sleep(delays[i]);
    try {
      const b = new Uint8Array(await file.arrayBuffer());
      reason = imageIncomplete(b);
      if (b.length || !bytes) bytes = b;
      if (!reason) {
        if (i) console.warn(`[사진] ${i + 1}번째 읽기에서 온전히 읽음 (${name}, ${b.length}B)`);
        return { bytes: b, complete: true, reason: "" };
      }
    } catch (e) {
      reason = `읽기 실패 ${(e as Error)?.name || e}`;
    }
    console.warn(`[사진] 읽기 ${i + 1}/${delays.length} (${name}, size=${file.size}): ${reason}`);
  }
  return { bytes, complete: false, reason };
}

/** 사진 내용이 끝까지 다 써지지 않았으면 이유, 온전하면 "" — 형식을 모르면 판단하지 않는다("") */
export function imageIncomplete(b: Uint8Array): string {
  if (!b.length) return "0바이트";
  const type = sniffImageType(b);
  if (type === "image/jpeg") return jpegHasEoi(b) ? "" : `JPEG 끝(EOI) 없음 ${b.length}B`;
  if (type === "image/png") {
    // IEND 청크 — 뒤에 덧붙은 자료가 있을 수 있어 끝에서부터 찾는다
    for (let i = b.length - 8; i >= 8; i--)
      if (b[i] === 0x49 && b[i + 1] === 0x45 && b[i + 2] === 0x4e && b[i + 3] === 0x44) return "";
    return `PNG 끝(IEND) 없음 ${b.length}B`;
  }
  if (type === "image/webp") {
    const need = 8 + (b[4] | (b[5] << 8) | (b[6] << 16) | (b[7] << 24)) >>> 0;
    return b.length >= need ? "" : `WebP 잘림 ${b.length}/${need}B`;
  }
  return "";
}

/**
 * 본 그림의 끝 표시(EOI, FF D9)가 있는지. 머리 조각(EXIF 썸네일 안의 FF D9 포함)은 길이로 건너뛰고
 * 첫 SOS 뒤 압축 자료에서 찾는다(압축 자료 안의 FF 는 FF 00 으로 쓰이므로 FF D9 는 끝 표시뿐).
 * 삼성 모션 포토처럼 EOI 뒤에 영상이 붙은 파일도 온전한 것으로 본다.
 */
function jpegHasEoi(b: Uint8Array): boolean {
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return false;
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    if (m === 0xd9) return true;
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) {
      i += 2;
      continue;
    }
    const len = (b[i + 2] << 8) | b[i + 3];
    if (m === 0xda) {
      for (let j = b.indexOf(0xd9, i + 2 + len); j > 0; j = b.indexOf(0xd9, j + 1)) if (b[j - 1] === 0xff) return true;
      return false;
    }
    i += 2 + len;
  }
  return false;
}

/** 실제 내용(매직 바이트)으로 본 사진 형식 — 확장자·MIME 은 믿지 않는다 */
export function sniffImageType(b: Uint8Array): string | null {
  const at = (i: number, ...v: number[]) => v.every((x, j) => b[i + j] === x);
  const str = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (str(0, 4) === "RIFF" && str(8, 4) === "WEBP") return "image/webp";
  if (str(0, 4) === "GIF8") return "image/gif";
  if (at(0, 0x42, 0x4d)) return "image/bmp";
  if (str(4, 4) === "ftyp") {
    const brands = str(8, Math.min(b.length, 64) - 8);
    if (/avi[fs]/.test(brands)) return "image/avif";
    if (/hei[cmsx]|hev[cmsx]|mif1|msf1/.test(brands)) return "image/heic";
  }
  return null;
}

/** 머리에 적힌 그림 크기(JPEG SOF·PNG IHDR) — 디코드 전에 아주 큰 사진을 가려 바로 줄여 열려고 쓴다 */
function headerSize(b: Uint8Array, type: string | null): { w: number; h: number } | null {
  if (type === "image/png" && b.length >= 24) {
    const v = new DataView(b.buffer, b.byteOffset);
    return { w: v.getUint32(16), h: v.getUint32(20) };
  }
  if (type !== "image/jpeg") return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    const len = (b[i + 2] << 8) | b[i + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
      return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
    i += 2 + len;
  }
  return null;
}

/** 이보다 화소가 많으면 원본 크기 디코드를 건너뛰고 줄여서 연다(휴대폰 메모리 한도) */
const BIG_PIXELS = 48e6;

/**
 * 사진 열기 (2026-12-01 보강)
 * 1) 내용을 한 번 읽어 매직 바이트로 형식을 정하고 그 형식의 Blob 으로 연다
 * 2) createImageBitmap 원본 크기 → 줄인 크기(resizeWidth/resizeHeight) — 아주 큰 사진은 줄인 크기부터
 * 3) <img> decode (Safari 의 HEIC 처럼 <img> 로만 열리는 경우가 있다)
 * 모두 안 되면 ImageDecodeError.
 */
export async function decodeImage(file: Blob, max = 2400): Promise<ImageBitmap | HTMLImageElement> {
  const name = (file as File).name ?? "";
  const fail = () => {
    const heic = /\.(heic|heif)$/i.test(name) || /hei[cf]/i.test(file.type);
    return new ImageDecodeError(
      heic
        ? "아이폰 HEIC 사진은 이 브라우저에서 열 수 없습니다. JPG로 바꿔 올리거나, 아이폰 설정 > 카메라 > 포맷에서 '높은 호환성'을 골라 주세요."
        : `사진을 열 수 없습니다${name ? ` (${name})` : ""}. JPG·PNG·WebP 사진인지, 파일이 손상되지 않았는지 확인해 주세요.`,
    );
  };
  // 두 번 해 본다 — 카메라가 아직 쓰는 중이던 파일이면 잠깐 뒤에 열릴 수 있다 (2026-12-01).
  // 고를 때(snapshotFile) 이미 몇 초 기다렸으므로 여기서는 짧게: 첫 번은 1.5초 안에서 다시 읽기, 두 번째는 0.5초 뒤 한 번
  for (let round = 1; ; round++) {
    const r = await readImageBytes(file, round === 1 ? [0, 500, 1000] : [0]);
    // 끝내 다 읽지 못했어도 읽힌 만큼은 열어 본다. 아예 못 읽으면(고른 뒤 원본이 바뀌었거나 지워짐) 실패
    if (r.bytes?.length) {
      const img = await decodeBytes(r.bytes, file.type, max);
      if (img) return img;
      console.warn(`[사진] 디코드 실패 ${round}회 (${name}, ${r.bytes.length}B${r.complete ? "" : ", " + r.reason})`);
    }
    if (round >= 2) throw fail();
    await sleep(500);
  }
}

/** 읽은 내용으로 사진 열기 — 모든 방법이 안 되면 null */
async function decodeBytes(bytes: Uint8Array, fallbackType: string, max: number) {
  const type = sniffImageType(bytes);
  const blob = new Blob([bytes as BlobPart], { type: type ?? fallbackType });
  const size = headerSize(bytes, type);
  const big = !!size && size.w * size.h > BIG_PIXELS;

  const full = () => createImageBitmap(blob, { imageOrientation: "from-image" });
  // 한 변만 주면 비율은 유지된다. 세로 사진이 길어도 이어지는 resizeImage 가 다시 맞춘다.
  const scaled = (side: "resizeWidth" | "resizeHeight") => () =>
    createImageBitmap(blob, { imageOrientation: "from-image", [side]: max, resizeQuality: "high" });
  const tries = big
    ? [scaled("resizeWidth"), scaled("resizeHeight"), full]
    : [full, scaled("resizeWidth"), scaled("resizeHeight")];
  const labels = big ? ["줄인 폭", "줄인 높이", "원본"] : ["원본", "줄인 폭", "줄인 높이"];
  for (const [i, t] of tries.entries()) {
    try {
      return await t();
    } catch (e) {
      console.warn(`[사진] createImageBitmap(${labels[i]}) 실패: ${(e as Error)?.name || e}`); // 다음 방법
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth) throw new Error("empty");
    return img;
  } catch (e) {
    console.warn(`[사진] <img> decode 실패: ${(e as Error)?.name || e}`);
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function resizeImage(file: Blob, max = 2400) {
  const src = await decodeImage(file, max);
  const bmp = { width: (src as any).naturalWidth || src.width, height: (src as any).naturalHeight || src.height };
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const width = Math.max(1, Math.round(bmp.width * scale));
  const height = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("사진을 처리할 수 없습니다");
  ctx.drawImage(src, 0, 0, width, height);
  (src as any).close?.();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.88));
  if (!blob) throw new Error("사진 변환에 실패했습니다");
  return { blob, width, height };
}

/** DB 시각(UTC, "YYYY-MM-DD HH:MM:SS" 또는 ISO) → KST "YYYY-MM-DD HH:MM" */
export function fmtKst(s: string | null | undefined) {
  if (!s) return "";
  const iso = /Z$|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(" ", "T") + "Z";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? s : new Date(d.getTime() + 9 * 36e5).toISOString().slice(0, 16).replace("T", " ");
}

/** 유튜브 주소(또는 11자 ID) → 영상 ID */
export function parseYouTube(input: string): string | null {
  const v = input.trim();
  if (/^[\w-]{11}$/.test(v)) return v;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be") {
      const id = u.pathname.slice(1).split("/")[0];
      return /^[\w-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
      const q = u.searchParams.get("v");
      if (q && /^[\w-]{11}$/.test(q)) return q;
      const m = u.pathname.match(/^\/(shorts|embed|live)\/([\w-]{11})/);
      if (m) return m[2];
    }
  } catch {
    /* 주소가 아님 */
  }
  return null;
}

// ── 편집용 블록 ──
let keySeq = 0;
/** 편집기 안에서만 쓰는 고유 키(each 키) */
const newKey = () => `k${Date.now().toString(36)}${++keySeq}`;

export interface EditImage {
  _k: string;
  media_id: string | null;
  key: string | null;
  caption: string;
  view_url: string | null;
}

/** verse = 경전 절(문장마다 위치 표시 ^1-1-3). 편집할 때는 label=절 이름, text=문장 줄("문장 ^위치") */
/** schedule = 일정(시작일·끝나는 날·일정 이름) — 저장하면 달력 일정이 된다. 글 하나에 하나 (2026-11-16) */
export type BlockType = "heading" | "text" | "quote" | "image" | "video" | "link" | "imageref" | "map" | "verse" | "schedule";

/** 절 블록 lines([{a,t,h?}]) ↔ 편집 글("문장 ^a" 줄). 문장 안 줄바꿈(시구)은 편집 글에서 한 칸 띄움으로 보인다 */
type VerseLine = { a?: string; t: string; h?: string };
const flatLine = (t: string) => t.replace(/\s*\n\s*/g, " ");
export const verseToText = (lines: VerseLine[] | undefined) =>
  (lines ?? []).map((l) => (l.a ? `${flatLine(l.t)} ^${l.a}` : flatLine(l.t))).join("\n");

/** 편집 글 → lines. 원래 문장(위치가 같은 것)의 풀이(h)는 그대로 잇고, 문장을 고치지 않았으면 줄바꿈도 되살린다 (2026-12-03) */
function mergeVerseText(text: string, orig: VerseLine[]): VerseLine[] {
  const byA = new Map(orig.filter((l) => l.a).map((l) => [l.a as string, l]));
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/\s*\^([^\s^]+)\s*$/);
      const a = m ? m[1] : "";
      const t = m ? l.slice(0, m.index) : l;
      const o = a ? byA.get(a) : undefined;
      return { a, t: o && flatLine(o.t) === t ? o.t : t, ...(o?.h ? { h: o.h } : {}) };
    });
}

export interface EditBlock {
  _k: string;
  id?: string;
  type: BlockType;
  text: string;
  source: string;
  caption: string;
  images: EditImage[];
  video: string;
  url: string;
  label: string;
  ref: any;
  source_ref: any;
  block: any;
  view_thumbs: any[];
  view_title: string | null;
  view_kind: string | null;
  view_href: string | null;
  point: string | null;
  /** 지도 블록: 지도 테마(태그 id) — 그 테마의 지도 장소 전부를 테마 번호 마커로 (2026-12-02). point 와 둘 중 하나 */
  tag: string | null;
  view_point: any;
  /** 일정 블록: YYYY-MM-DD */
  start: string;
  end: string;
  /** 일정 블록: 이 일정만의 안내(글자) */
  memo: string;
  /** 절 블록: 불러온 원래 문장들 — 편집 글에 없는 풀이(h)·줄바꿈을 저장할 때 되살린다 */
  lines0: VerseLine[] | null;
}

export function newImage(i: Partial<EditImage>): EditImage {
  return { _k: newKey(), media_id: i.media_id ?? null, key: i.key ?? null, caption: i.caption ?? "", view_url: i.view_url ?? null };
}

export function emptyBlock(type: BlockType): EditBlock {
  return {
    _k: newKey(),
    type,
    text: "",
    source: "",
    caption: "",
    images: [],
    video: "",
    url: "",
    label: "",
    ref: null,
    source_ref: null,
    block: null,
    view_thumbs: [],
    view_title: null,
    view_kind: null,
    view_href: null,
    point: null,
    tag: null,
    view_point: null,
    start: "",
    end: "",
    memo: "",
    lines0: null,
  };
}

/** API(편집용 응답) 블록 → 편집 블록 */
export function fromApi(blocks: any[] | null | undefined): EditBlock[] {
  return (blocks ?? []).map((b) => ({
    ...emptyBlock(b.type),
    id: b.id,
    text: b.type === "verse" ? verseToText(b.lines) : (b.text ?? ""),
    lines0: b.type === "verse" && Array.isArray(b.lines) ? b.lines : null,
    source: b.source ?? "",
    caption: b.caption ?? "",
    // 예전 단일 이미지 블록(media_id/key 직접)은 items 하나로 본다
    images: (Array.isArray(b.items) ? b.items : b.media_id || b.key ? [b] : []).map((i: any) =>
      newImage({ media_id: i.media_id, key: i.key, caption: i === b ? "" : i.caption, view_url: i.view_url }),
    ),
    video: b.video_id ?? "",
    url: b.url ?? "",
    label: b.label ?? "",
    ref: b.ref ?? null,
    source_ref: b.source_ref ?? null,
    block: b.block ?? null,
    view_thumbs: Array.isArray(b.view_thumbs) ? b.view_thumbs : [],
    view_title: b.view_title ?? null,
    view_kind: b.view_kind ?? null,
    view_href: b.view_href ?? null,
    point: b.point ?? null,
    tag: b.tag ?? null,
    view_point: b.view_point ?? null,
    start: b.start ?? "",
    end: b.end ?? "",
    memo: b.memo ?? "",
  }));
}

/** 편집 블록 → API 저장 형식. 빈 블록은 뺀다. */
export function toApi(blocks: EditBlock[]) {
  const out: any[] = [];
  for (const b of blocks) {
    const base = b.id ? { id: b.id, type: b.type } : { type: b.type };
    if (b.type === "heading") {
      if (!b.text.trim()) continue;
      out.push({ ...base, text: b.text });
    } else if (b.type === "text") {
      if (!b.text.trim()) continue;
      out.push({ ...base, text: b.text });
    } else if (b.type === "quote") {
      if (!b.text.trim() && !b.source.trim() && !b.source_ref) continue;
      out.push({ ...base, text: b.text, source: b.source, ...(b.source_ref ? { source_ref: b.source_ref } : {}) });
    } else if (b.type === "image") {
      const items = b.images
        .filter((i) => i.media_id || i.key)
        .map((i) => ({ ...(i.media_id ? { media_id: i.media_id } : { key: i.key }), caption: i.caption }));
      if (!items.length) continue;
      out.push({ ...base, items, caption: b.caption });
    } else if (b.type === "video") {
      if (!b.video.trim() && !b.caption.trim()) continue;
      out.push({ ...base, video_id: b.video, caption: b.caption });
    } else if (b.type === "imageref") {
      if (!b.ref || !b.block) {
        if (b.caption.trim()) out.push({ ...base, caption: b.caption });
        continue;
      }
      out.push({ ...base, ref: b.ref, block: b.block, caption: b.caption });
    } else if (b.type === "map") {
      if (b.point) out.push({ ...base, point: b.point, caption: b.caption });
      else if (b.tag) out.push({ ...base, tag: b.tag, caption: b.caption });
      else if (b.caption.trim()) out.push({ ...base, caption: b.caption });
    } else if (b.type === "link") {
      if (b.ref) out.push({ ...base, ref: b.ref });
      else if (b.url.trim() || b.label.trim()) out.push({ ...base, url: b.url, label: b.label });
    } else if (b.type === "schedule") {
      if (!b.start && !b.end && !b.label.trim() && !b.memo.trim()) continue;
      out.push({ ...base, start: b.start, ...(b.end ? { end: b.end } : {}), label: b.label, memo: b.memo });
    } else if (b.type === "verse") {
      // 서버가 "문장 ^위치" 줄을 나눠 저장하고, 위치가 없는 새 문장에는 번호를 이어 붙인다
      if (!b.text.trim()) continue;
      // 풀이·줄바꿈이 있는 문장이 있으면 lines 로 보내 지킨다(그 밖에는 예전처럼 글로)
      if (b.lines0?.some((l) => l.h || l.t.includes("\n"))) out.push({ ...base, label: b.label, lines: mergeVerseText(b.text, b.lines0) });
      else out.push({ ...base, label: b.label, text: b.text });
    }
  }
  return out;
}

/** 블록에 저장할 내용이 있는지 */
export function hasContent(b: EditBlock) {
  return toApi([b]).length > 0;
}

/** 회원 사진 업로드(/api/upload/image) — 1600px WebP 로 줄이고 SHA-256 해시로 중복을 막는다. */
export async function uploadImage(file: Blob) {
  const { blob, width, height } = await resizeImage(file, 1600);
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const hash = [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, "0")).join("");
  const res = await fetch("/api/upload/image", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": blob.type,
      "X-Upload-Hash": hash,
      "X-Image-Width": String(width),
      "X-Image-Height": String(height),
    },
    body: blob,
  });
  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || !data.key) throw new Error(data?.error || `사진을 올리지 못했습니다 (${res.status})`);
  return { key: data.key as string, view_url: (data.view_url ?? data.url) as string };
}

/** 자료 검색(링크·인용 블록의 대상 고르기) */
export async function searchContent(q: string, kinds?: string[]) {
  const k = kinds?.length ? `&kinds=${kinds.join(",")}` : "";
  const res = await fetch(`/api/content/search?q=${encodeURIComponent(q)}${k}`, { credentials: "same-origin" });
  return res.ok ? ((await res.json()) as any).items ?? [] : [];
}

/** 다른 문서의 이미지 블록 목록(이미지 참조 블록용) */
export async function loadImageBlocks(kind: string, id: string) {
  const res = await fetch(`/api/content/imageblocks?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}`);
  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) throw new Error(data?.error || "이미지 블록을 불러오지 못했습니다");
  return data.blocks ?? [];
}
