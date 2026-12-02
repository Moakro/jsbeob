-- 되돌리기: 금산사 마커 아이콘 덮어쓰기를 비운다(다시 4대성지 태그 아이콘 'building').
UPDATE map_points SET icon = NULL WHERE id = '1bbe75af-b911-48b3-8be6-60192e2378be' AND icon = 'temple';
SELECT id, name, icon FROM map_points WHERE id = '1bbe75af-b911-48b3-8be6-60192e2378be';
