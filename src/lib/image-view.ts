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

/** 앨범 피드 하나 = 사진이 있는 오리알터 글(제목·날짜·사진들). 최근 사진 상자·앨범 가로 줄·사진 검색이 같이 쓴다 (2026-12-06) */
export interface AlbumFeed {
  id: string;
  title: string;
  date: string;
  images: ImageViewDetail["images"];
}

type PostLike = {
  id: string;
  title: string;
  created_at: string;
  attachments: { type: string; url?: string; width?: number; height?: number }[];
};

/** 글 목록 → 앨범 피드들(사진 없는 글은 뺀다, 사진은 글 안 순서대로) */
export function albumFeeds(posts: PostLike[]): AlbumFeed[] {
  const out: AlbumFeed[] = [];
  for (const p of posts) {
    const images = (p.attachments ?? [])
      .filter((a) => a.type === "image" && a.url)
      .map((a) => ({ url: a.url!, width: a.width, height: a.height }));
    if (images.length) out.push({ id: p.id, title: p.title, date: p.created_at, images });
  }
  return out;
}

/** 앨범 피드의 index 번째 사진을 원본으로 크게 연다 — 같은 피드 사진만 ‹ › (새 창·주소 기록 없음) */
export function openAlbumPhoto(feed: Pick<AlbumFeed, "title" | "date" | "images">, index = 0) {
  window.dispatchEvent(
    new CustomEvent<ImageViewDetail>(IMAGE_VIEW_EVENT, {
      detail: { images: feed.images, index, title: feed.title, date: feed.date },
    }),
  );
}
