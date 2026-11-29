-- 비회원 문의 (2026-11-29 오너 결정)
-- 게시판 options.guest_posts 가 켜진 게시판(문의)은 로그인 없이 이름·비밀번호로 글을 쓴다.
-- 비회원 글은 늘 비공개(is_private=1), 글쓴이는 공용 계정 'guest'(로그인 수단 없음), 이름은 guest_name,
-- 비밀번호는 PBKDF2 해시(guest_pw_hash, 평문 저장 없음). 비밀번호를 맞히면 그 글 하나만 30분 볼·고칠·지울 수 있다.
-- rate_limits: 하루 단위 횟수 제한(비회원 글쓰기·비밀번호 틀림, IP 는 해시로만).
-- 되돌리기: UPDATE boards SET options=json_remove(options,'$.guest_posts') WHERE key='help';
--          (칸·표·guest 계정은 그대로 두어도 된다)
ALTER TABLE posts ADD COLUMN guest_name TEXT;
ALTER TABLE posts ADD COLUMN guest_pw_hash TEXT;

INSERT OR IGNORE INTO users (id, provider, display_name, level) VALUES ('guest', NULL, NULL, 0);

CREATE TABLE IF NOT EXISTS rate_limits (
  key   TEXT NOT NULL,   -- '<종류>:<IP 해시>' 등
  day   TEXT NOT NULL,   -- 한국 날짜 YYYY-MM-DD
  n     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, day)
);

UPDATE boards
   SET options = json_set(COALESCE(NULLIF(options, ''), '{}'), '$.guest_posts', json('true')),
       updated_at = datetime('now')
 WHERE key = 'help';
