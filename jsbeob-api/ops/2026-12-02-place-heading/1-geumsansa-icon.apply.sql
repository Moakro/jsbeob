-- 2026-12-02 금산사(4대성지 태그의 금산사 지도 장소) 마커 아이콘을 법종교 전각과 같은 'temple' 로 덮어쓴다.
-- 먼저 마이그레이션 2026-12-02-map-point-icon.sql(map_points.icon 칸)을 운영에 적용한 뒤에 실행.
-- 색은 그대로 4대성지 태그 색(#C98A12). 비어 있을 때만 채운다.
UPDATE map_points SET icon = 'temple'
 WHERE id = '1bbe75af-b911-48b3-8be6-60192e2378be' AND name = '금산사' AND (icon IS NULL OR icon = '');
SELECT id, name, icon FROM map_points WHERE id = '1bbe75af-b911-48b3-8be6-60192e2378be';
