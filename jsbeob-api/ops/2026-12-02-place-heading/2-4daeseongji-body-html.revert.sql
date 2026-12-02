-- 되돌리기: 4대성지 글 body_html 을 apply 직전 값(백업 표)으로. body_md·body_blocks 는 그대로.
UPDATE posts SET body_html = (SELECT body_html FROM _bak_20261202_posts_body_html WHERE id = '316bac2a-3e90-4ccf-8ded-901416a8d460')
 WHERE id = '316bac2a-3e90-4ccf-8ded-901416a8d460'
   AND EXISTS (SELECT 1 FROM _bak_20261202_posts_body_html WHERE id = '316bac2a-3e90-4ccf-8ded-901416a8d460');
SELECT id, length(body_html) AS len, instr(body_html, 'is-place') > 0 AS has_place FROM posts WHERE id = '316bac2a-3e90-4ccf-8ded-901416a8d460';
-- 확인 뒤 백업 표 정리(선택): DROP TABLE _bak_20261202_posts_body_html;
