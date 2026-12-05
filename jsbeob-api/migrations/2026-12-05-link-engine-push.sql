-- 자료 연결 엔진(모악아카이브) 첫 전체 보내기 진행 상태 (2026-12-05, 설계 docs/design/link-engine.md 8장 P4, link/sync.ts linkEngineNightly).
-- 한국 01:40·01:48·01:56 cron 이 'full' 행의 done_at 이 비어 있으면 모든 대상(서재 장 → 장 아닌 글 → 장소 → 게시글)을
-- 진행 위치(cursor)부터 이어 보내고, 다 보내면 done_at 을 적는다. 그 뒤로는 01:40 의 48시간 다시 보내기만 돈다.
-- 다시 전체를 보내려면: DELETE FROM link_engine_push WHERE name = 'full';  (엔진은 글자 해시가 같으면 무시하므로 안전)
-- 🔒 운영 적용은 오너 승인 뒤. 여러 번 돌려도 같은 결과.
CREATE TABLE IF NOT EXISTS link_engine_push (
  name         TEXT PRIMARY KEY,               -- 'full'
  cursor_key   TEXT,                           -- 마지막으로 보낸 대상 'article:<id>' 등(목록이 바뀌어도 그 다음부터)
  cursor_pos   INTEGER NOT NULL DEFAULT 0,     -- 마지막으로 보낸 위치(cursor_key 를 못 찾을 때)
  total        INTEGER NOT NULL DEFAULT 0,
  sent         INTEGER NOT NULL DEFAULT 0,
  failed       INTEGER NOT NULL DEFAULT 0,
  wakes        INTEGER NOT NULL DEFAULT 0,
  last_error   TEXT,
  started_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  done_at      TEXT
);
