-- 2026-12-02 지도 장소별 마커 아이콘 덮어쓰기
-- icon: 비우면(NULL) 지금처럼 그 장소 태그의 아이콘, 값이 있으면 이 아이콘(src/lib/map-categories.ts MARKER_ICONS 의 key, 예: 'temple').
-- 색은 그대로 태그 색. 지도 마커·지도 카드·글 속 지도 블록·장소 제목이 모두 이 값을 따른다. (관리 화면 편집 UI 없음)
ALTER TABLE map_points ADD COLUMN icon TEXT;
