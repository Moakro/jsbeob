// 오리알터 검색칸의 '사진' 옵션 — 켜면 피드(OrialterFeed)가 지금 검색 조건의 사진 있는 피드만 앨범 가로 줄(AlbumRows)로 보여 준다.
// 검색칸(OrialterSearch)과 피드가 함께 본다. 주소·history 에는 남기지 않는다(새로고침하면 꺼짐) (2026-12-06 오너)
export const orialterPhoto = $state<{ on: boolean }>({ on: false });
