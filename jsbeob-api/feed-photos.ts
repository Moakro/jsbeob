// 피드(오리알터) 글 사진 장수 검사 — 새 글·수정 모두 (2026-12-08).
// 한도는 화면과 같은 src/data/feed.ts 의 MAX_PHOTOS. 이미 9장 넘게 저장된 글은 보기에는 손대지 않고,
// 저장(새 글·수정) 요청만 막는다 → 고칠 때 9장 이하로 줄여야 저장된다.
// 블록 없는 옛 첨부(attachments) 저장 경로는 sanitizeAttachments 가 MAX_ATTACHMENTS(6)개에서 자르므로 따로 검사하지 않는다.
import { MAX_PHOTOS } from "../src/data/feed.ts";

export { MAX_PHOTOS };

/** 사진 수 — 이미지 블록(items·옛 한 장 형식)을 모두 합쳐 센다 */
export function countPhotos(blocks: any[] | null | undefined): number {
  let n = 0;
  for (const b of blocks ?? []) {
    if (!b || b.type !== "image") continue;
    if (Array.isArray(b.items)) n += b.items.length;
    else if (b.media_id || b.key) n += 1;
  }
  return n;
}

/** 피드 게시판 글의 사진이 한도를 넘으면 오류 문장, 아니면 null. 피드가 아닌 게시판은 검사하지 않는다 */
export function feedPhotoError(board: { view?: string } | null | undefined, blocks: any[] | null | undefined): string | null {
  if (board?.view !== "feed") return null;
  return countPhotos(blocks) > MAX_PHOTOS ? `사진은 ${MAX_PHOTOS}장까지 올릴 수 있습니다` : null;
}
