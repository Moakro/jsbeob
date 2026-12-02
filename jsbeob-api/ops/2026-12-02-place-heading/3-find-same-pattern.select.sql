-- 2026-12-02 같은 모양이 되는 다른 글 찾기 (SELECT 만, 운영에서 읽기 전용으로 실행)
-- ① 장소 제목: 소제목(heading) 바로 뒤에 지도(map) 블록이 오는 글(사이에 글(text) 블록만 있어도 포함)
--    heading 열 = 그 소제목, point_name = 지도 장소 이름. 소제목에 장소 이름이 들어 있어야 장소 제목으로 바뀐다(is_place=1)
SELECT 'place-heading' AS pattern, src, id, title, heading, point_name, instr(heading, point_name) > 0 AS is_place FROM (
  SELECT 'post' AS src, p.id, p.title AS title,
         (SELECT json_extract(k.value, '$.text') FROM json_each(p.body_blocks) k WHERE CAST(k.key AS INTEGER) < CAST(j.key AS INTEGER) AND json_extract(k.value, '$.type') <> 'text' ORDER BY CAST(k.key AS INTEGER) DESC LIMIT 1) AS heading,
         (SELECT mp.name FROM map_points mp WHERE mp.id = json_extract(j.value, '$.point')) AS point_name
    FROM posts p, json_each(p.body_blocks) j
   WHERE p.body_blocks IS NOT NULL AND json_valid(p.body_blocks) AND p.status <> 'deleted'
     AND json_extract(j.value, '$.type') = 'map'
     AND (SELECT json_extract(k.value, '$.type') FROM json_each(p.body_blocks) k
           WHERE CAST(k.key AS INTEGER) < CAST(j.key AS INTEGER) AND json_extract(k.value, '$.type') <> 'text'
           ORDER BY CAST(k.key AS INTEGER) DESC LIMIT 1) = 'heading'
  UNION ALL
  SELECT 'article' AS src, a.id, a.title AS title,
         (SELECT json_extract(k.value, '$.text') FROM json_each(a.body_blocks) k WHERE CAST(k.key AS INTEGER) < CAST(j.key AS INTEGER) AND json_extract(k.value, '$.type') <> 'text' ORDER BY CAST(k.key AS INTEGER) DESC LIMIT 1) AS heading,
         (SELECT mp.name FROM map_points mp WHERE mp.id = json_extract(j.value, '$.point')) AS point_name
    FROM articles a, json_each(a.body_blocks) j
   WHERE a.body_blocks IS NOT NULL AND json_valid(a.body_blocks)
     AND json_extract(j.value, '$.type') = 'map'
     AND (SELECT json_extract(k.value, '$.type') FROM json_each(a.body_blocks) k
           WHERE CAST(k.key AS INTEGER) < CAST(j.key AS INTEGER) AND json_extract(k.value, '$.type') <> 'text'
           ORDER BY CAST(k.key AS INTEGER) DESC LIMIT 1) = 'heading'
  UNION ALL
  SELECT 'place' AS src, pl.id, pl.name AS title,
         (SELECT json_extract(k.value, '$.text') FROM json_each(pl.body_blocks) k WHERE CAST(k.key AS INTEGER) < CAST(j.key AS INTEGER) AND json_extract(k.value, '$.type') <> 'text' ORDER BY CAST(k.key AS INTEGER) DESC LIMIT 1) AS heading,
         (SELECT mp.name FROM map_points mp WHERE mp.id = json_extract(j.value, '$.point')) AS point_name
    FROM places pl, json_each(pl.body_blocks) j
   WHERE pl.body_blocks IS NOT NULL AND json_valid(pl.body_blocks)
     AND json_extract(j.value, '$.type') = 'map'
     AND (SELECT json_extract(k.value, '$.type') FROM json_each(pl.body_blocks) k
           WHERE CAST(k.key AS INTEGER) < CAST(j.key AS INTEGER) AND json_extract(k.value, '$.type') <> 'text'
           ORDER BY CAST(k.key AS INTEGER) DESC LIMIT 1) = 'heading'
) ORDER BY src, id;

-- ② 주석: 텍스트 블록 안에 '[숫자] '로 시작하는 문단이 있는 글(후보 — 본문 속 [n] 과 번호가 맞는지는 눈으로 확인)
SELECT 'note' AS pattern, src, id, title FROM (
  SELECT 'post' AS src, p.id, p.title, json_extract(j.value, '$.text') AS tx
    FROM posts p, json_each(p.body_blocks) j
   WHERE p.body_blocks IS NOT NULL AND json_valid(p.body_blocks) AND p.status <> 'deleted' AND json_extract(j.value, '$.type') = 'text'
  UNION ALL
  SELECT 'article', a.id, a.title, json_extract(j.value, '$.text')
    FROM articles a, json_each(a.body_blocks) j
   WHERE a.body_blocks IS NOT NULL AND json_valid(a.body_blocks) AND json_extract(j.value, '$.type') = 'text'
  UNION ALL
  SELECT 'place', pl.id, pl.name, json_extract(j.value, '$.text')
    FROM places pl, json_each(pl.body_blocks) j
   WHERE pl.body_blocks IS NOT NULL AND json_valid(pl.body_blocks) AND json_extract(j.value, '$.type') = 'text'
) WHERE (tx GLOB '[[][0-9]*[]] *' OR instr(tx, char(10) || char(10) || '[') > 0)
GROUP BY src, id;
