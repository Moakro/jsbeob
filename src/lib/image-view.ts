// 사진 크게 보기(ImageViewer, Base 레이아웃에 하나) 를 여는 창 이벤트 — 도생광장 사진 앨범이 쓴다 (2026-12-06)
export const IMAGE_VIEW_EVENT = "jb:image-view";

export interface ImageViewDetail {
  /** 그 사진이 속한 오리알터 글의 사진들(원본 주소) — ‹ › 는 이 안에서만 넘긴다 */
  images: { url: string; width?: number; height?: number }[];
  index?: number;
  /** 사진 아래 겹친 바에 쓰는 글 제목·작성 시각(ISO) */
  title?: string;
  date?: string;
}

/** 앨범 사진 하나 = 그 사진이 속한 글(제목·날짜·사진들)과 글 안 순번 */
export interface AlbumPhoto {
  key: string;
  url: string;
  post: { title: string; date: string; images: ImageViewDetail["images"] };
  index: number;
}

type PostLike = {
  id: string;
  title: string;
  created_at: string;
  attachments: { type: string; url?: string; width?: number; height?: number }[];
};

/** 글 목록 → 앨범 사진들(글마다 사진 순서대로) */
export function albumPhotos(posts: PostLike[]): AlbumPhoto[] {
  const out: AlbumPhoto[] = [];
  for (const p of posts) {
    const images = p.attachments
      .filter((a) => a.type === "image" && a.url)
      .map((a) => ({ url: a.url!, width: a.width, height: a.height }));
    const post = { title: p.title, date: p.created_at, images };
    images.forEach((im, i) => out.push({ key: `${p.id}:${i}`, url: im.url, post, index: i }));
  }
  return out;
}

/** 앨범 사진을 원본으로 크게 연다(새 창·주소 기록 없음) */
export function openAlbumPhoto(ph: Pick<AlbumPhoto, "post" | "index">) {
  window.dispatchEvent(
    new CustomEvent<ImageViewDetail>(IMAGE_VIEW_EVENT, {
      detail: { images: ph.post.images, index: ph.index, title: ph.post.title, date: ph.post.date },
    }),
  );
}
