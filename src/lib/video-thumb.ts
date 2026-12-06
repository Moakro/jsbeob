// 본문 영상 블록(서버 blocks.ts 의 .blk-video-frame iframe)을 썸네일로 바꾼다 — 도생광장 글 창 (2026-12-06 오너).
// 누르면 사이트 공용 영상 모달(VideoPreview, [data-video-id])로 연다. 재생 표시는 오리알터 피드 카드와 같은 .v-play.
const FRAME =
  /<div class="blk-video-frame"><iframe src="https:\/\/www\.youtube\.com\/embed\/([\w-]{11})" title="([^"]*)"[^>]*><\/iframe><\/div>/g;

export const videoThumbs = (html: string | null | undefined) =>
  (html ?? "").replace(
    FRAME,
    (_, id: string, title: string) =>
      `<a class="blk-video-frame" href="https://www.youtube.com/watch?v=${id}" data-video-id="${id}" data-video-title="${title}" aria-label="영상 재생: ${title}"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" /><span class="v-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"></path></svg></span></a>`
  );
