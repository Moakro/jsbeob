-- 자료 연결 엔진(가칭) 엔진 D1 `link-engine-db` 스키마 (P2, 2026-12-04)
-- 설계 docs/design/link-engine.md 3.8 초안을 다듬은 것. jsbeob D1 에는 만들지 않는다(2.9).
-- 사용처 전용 표는 모두 맨 앞 칸이 tenant 이고 기본키·색인의 앞자리다. 공용 자료는 tenant='shared'.
-- 사용처의 글·사용자 id 는 남의 DB 것이라 외래키를 걸지 않는다.
-- 3.8 초안과 다른 점: link_works·link_aliases 에 ord(사전 순서 — 같은 길이 별칭의 우선순위), link_aliases.meta,
-- link_editions.book_title·numbering_source 'chapter', link_loci.chapter_title·ord·기본키(tenant, chapter_ref, locus), link_api_keys 색인.

-- 사용처·키·사용량 (2.5)
CREATE TABLE IF NOT EXISTS link_tenants (
  tenant     TEXT PRIMARY KEY,                     -- 'shared'(공용), 'jsbeob', 'moakro', 'jsbooks' …
  name       TEXT NOT NULL,
  plan       TEXT NOT NULL DEFAULT 'internal',     -- internal | lease-basic … (요금제·한도, P12)
  status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','closed')),
  config     TEXT NOT NULL DEFAULT '{}',           -- JSON: judge(판정 기준값 덮어쓰기), share_backlinks …
  webhook    TEXT,                                 -- 바뀐 글 알림 주소(같은 계정은 'binding:<이름>', P4)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS link_api_keys (
  key_hash     TEXT PRIMARY KEY,                   -- SHA-256(키) hex. 원문은 만들 때 한 번만 보여 줌(scripts/key.mjs)
  tenant       TEXT NOT NULL REFERENCES link_tenants(tenant),
  scopes       TEXT NOT NULL,                      -- 'ingest,read,review,export,admin,shared' 중 일부
  label        TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT,
  revoked_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_link_api_keys_tenant ON link_api_keys (tenant);
CREATE TABLE IF NOT EXISTS link_usage_daily (
  tenant           TEXT NOT NULL,
  day              TEXT NOT NULL,                  -- 한국 날짜 YYYY-MM-DD
  api_calls        INTEGER NOT NULL DEFAULT 0,
  sources_ingested INTEGER NOT NULL DEFAULT 0,
  chars_scanned    INTEGER NOT NULL DEFAULT 0,
  links_created    INTEGER NOT NULL DEFAULT 0,
  links_reviewed   INTEGER NOT NULL DEFAULT 0,
  exports          INTEGER NOT NULL DEFAULT 0,
  cpu_ms           INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant, day)
);

-- 작품·판본·별칭·대상 사전 (tenant='shared' 공용 + 사용처 전용/덮어쓰기). 판정 때 사용처 전용 → 공용 순.
CREATE TABLE IF NOT EXISTS link_works (
  tenant          TEXT NOT NULL,
  work            TEXT NOT NULL,                   -- daesoon, hwaeundang … (바꾸지 않음)
  title           TEXT NOT NULL,
  default_edition TEXT NOT NULL DEFAULT '-',
  numbering       TEXT NOT NULL,                   -- '장.절' | '편.장.절' | '장'
  license         TEXT,                            -- 이용 허락 표기
  share_ok        INTEGER NOT NULL DEFAULT 0,      -- 임대 사용처에 원문 제공 가능
  meta            TEXT,                            -- JSON: authors(가르는 말 대조용) …
  ord             INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant, work)
);
CREATE TABLE IF NOT EXISTS link_editions (
  tenant           TEXT NOT NULL,
  work             TEXT NOT NULL,
  edition          TEXT NOT NULL,                  -- '6', '1', '-'
  label            TEXT NOT NULL,                  -- '6판(1965) 체계'
  book_title       TEXT,                           -- 원본 서재의 책 이름(색인 만들 때 장 글을 붙이는 기준)
  book_ref         TEXT,                           -- 원본 사용처의 책 id(jsbeob 책 글 id)
  book_url         TEXT,                           -- 원본 서재 주소
  numbering_source TEXT NOT NULL DEFAULT 'label' CHECK (numbering_source IN ('label','anchor','chapter')),
  note             TEXT,
  PRIMARY KEY (tenant, work, edition)
);
-- 별칭. qualifier 칸이 있는 행은 '가르는 말'(4.1-1): alias=작품 키, qualifier=저자 등, target=그때 잇는 대상('' = 서재 밖 다른 책)
CREATE TABLE IF NOT EXISTS link_aliases (
  tenant    TEXT NOT NULL,
  alias     TEXT NOT NULL,                         -- 책 이름 글자(사전 그대로)
  kind      TEXT NOT NULL CHECK (kind IN ('work','place','person','term')),
  target    TEXT NOT NULL,                         -- work: 'daesoon'·'daesoon@1'('' = 금지 별칭) / 그 밖: '<tenant>:<kind>/<id>'
  qualifier TEXT,
  weight    REAL NOT NULL DEFAULT 1,               -- < 0 이면 금지 별칭(사용처가 같은 alias 로 공용 별칭을 덮어 끌 수 있음)
  meta      TEXT,                                  -- JSON: short, requires_prior, note
  ord       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant, alias, kind, target)
);
CREATE TABLE IF NOT EXISTS link_entities (
  tenant     TEXT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('place','person','term')),
  id         TEXT NOT NULL,                        -- 사용처의 대상 id(jsbeob 장소 id, 모악로 지명 'jm-guritgol' …)
  title      TEXT NOT NULL,
  url        TEXT,
  meta       TEXT,                                 -- JSON: 좌표, 한자 이름, 사용처 장소 id …
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tenant, kind, id)
);

-- 위치 색인(본문 포함 — 엔진은 사용처 DB 를 못 읽으므로 받은 본문을 둔다)
CREATE TABLE IF NOT EXISTS link_loci (
  tenant        TEXT NOT NULL,                     -- 'shared' 또는 사용처 전용 작품의 사용처
  locus         TEXT NOT NULL,                     -- daesoon@6:1.7 (장 단위 책은 한 장이 여러 글로 나뉘면 같은 locus 가 글마다 한 줄)
  work          TEXT NOT NULL,
  edition       TEXT NOT NULL,
  loc           TEXT NOT NULL,                     -- 1.7
  level         TEXT NOT NULL CHECK (level IN ('chapter','verse')),
  chapter_ref   TEXT NOT NULL,                     -- 원본 서재의 장 id(jsbeob 장 글 id)
  chapter_url   TEXT,
  chapter_title TEXT NOT NULL DEFAULT '',
  block_id      TEXT,                              -- 절 블록 id(장 단위면 NULL)
  sentences     TEXT NOT NULL DEFAULT '[]',        -- JSON: [{"a":"1-7-64","t":"…"}, …] 문장 위치와 글자
  text_hash     TEXT NOT NULL,
  ord           INTEGER NOT NULL,                  -- 책 안 순서(장 순서 × 100000 + 장 안 순서)
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tenant, chapter_ref, locus)
);
CREATE INDEX IF NOT EXISTS idx_link_loci_locus ON link_loci (tenant, locus);
CREATE INDEX IF NOT EXISTS idx_link_loci_work ON link_loci (tenant, work, edition, ord);
CREATE TABLE IF NOT EXISTS link_edition_map (
  tenant      TEXT NOT NULL,
  from_locus  TEXT NOT NULL,
  to_locus    TEXT NOT NULL,
  relation    TEXT NOT NULL CHECK (relation IN ('same','part','merge','moved')),
  score       REAL,
  source      TEXT NOT NULL,                       -- 'text-sim@1' | 'paper:…' | 'human'
  status      TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','rejected')),
  reviewed_by TEXT,
  reviewed_at TEXT,
  PRIMARY KEY (tenant, from_locus, to_locus)
);

-- 출처 자료(사용처가 보낸 글 조각)
CREATE TABLE IF NOT EXISTS link_sources (
  tenant         TEXT NOT NULL,
  src_key        TEXT NOT NULL,                    -- 'article:<id>' 등, 사용처가 정함
  title          TEXT,
  url            TEXT,
  visibility     TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','private')),
  fragments      TEXT NOT NULL,                    -- JSON: [{"block":"…","field":"text","text":"…","editor":{…}}, …]
  blocks_hash    TEXT NOT NULL,
  src_updated_at TEXT,
  received_at    TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tenant, src_key)
);

-- 연결 표 (3.2)
CREATE TABLE IF NOT EXISTS links (
  tenant         TEXT NOT NULL,
  id             TEXT NOT NULL,
  matcher        TEXT NOT NULL CHECK (matcher IN ('cite','wiki','place','person','term')),
  src_key        TEXT NOT NULL,
  src_block      TEXT NOT NULL DEFAULT '',
  src_field      TEXT NOT NULL DEFAULT 'text' CHECK (src_field IN ('text','source','quote','note','list')),
  surface        TEXT NOT NULL,
  occurrence     INTEGER NOT NULL DEFAULT 1,
  start_at       INTEGER,
  end_at         INTEGER,
  tgt_type       TEXT NOT NULL CHECK (tgt_type IN ('locus','chapter','entity','page')),
  tgt_id         TEXT NOT NULL,
  tgt_chapter    TEXT,
  tgt_anchor     TEXT NOT NULL DEFAULT '',
  tgt_anchor_end TEXT NOT NULL DEFAULT '',
  score          REAL,
  evidence       TEXT,
  ambiguity      TEXT,
  origin         TEXT NOT NULL CHECK (origin IN ('engine','human','editor')),
  status         TEXT NOT NULL CHECK (status IN ('auto','pending','approved','rejected','unresolved','stale','reverted')),
  mention_key    TEXT NOT NULL,
  fingerprint    TEXT NOT NULL,
  engine_ver     TEXT NOT NULL,
  run_id         INTEGER,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_by    TEXT,
  reviewed_at    TEXT,
  PRIMARY KEY (tenant, id),
  UNIQUE (tenant, mention_key, tgt_type, tgt_id)
);
CREATE INDEX IF NOT EXISTS idx_links_src ON links (tenant, src_key, status);
CREATE INDEX IF NOT EXISTS idx_links_tgt ON links (tenant, tgt_type, tgt_id, status);
CREATE INDEX IF NOT EXISTS idx_links_tgt_chapter ON links (tenant, tgt_chapter, status);
CREATE INDEX IF NOT EXISTS idx_links_status ON links (tenant, status, created_at);
CREATE INDEX IF NOT EXISTS idx_links_fp ON links (tenant, fingerprint, status);
CREATE INDEX IF NOT EXISTS idx_links_shared ON links (tgt_type, tgt_id, status);  -- 공용 역링크(사용처를 넘는 조회)

-- 대기열·처리 상태·실행 기록·잠금 (3.5, 5장)
CREATE TABLE IF NOT EXISTS link_dirty (
  tenant    TEXT NOT NULL,
  src_key   TEXT NOT NULL,
  reason    TEXT NOT NULL,                         -- saved | sweep | loci | engine | manual
  queued_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tenant, src_key)
);
CREATE TABLE IF NOT EXISTS link_state (
  tenant      TEXT NOT NULL,
  src_key     TEXT NOT NULL,
  blocks_hash TEXT NOT NULL,
  engine_ver  TEXT NOT NULL,
  scanned_at  TEXT NOT NULL,
  fail_count  INTEGER NOT NULL DEFAULT 0,
  last_error  TEXT,
  PRIMARY KEY (tenant, src_key)
);
CREATE TABLE IF NOT EXISTS link_runs (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant           TEXT NOT NULL,
  started_at       TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at      TEXT,
  trigger          TEXT NOT NULL,                  -- cron | manual
  engine_ver       TEXT NOT NULL,
  sources_scanned  INTEGER NOT NULL DEFAULT 0,
  mentions_found   INTEGER NOT NULL DEFAULT 0,
  links_auto       INTEGER NOT NULL DEFAULT 0,
  links_pending    INTEGER NOT NULL DEFAULT 0,
  links_unresolved INTEGER NOT NULL DEFAULT 0,
  links_stale      INTEGER NOT NULL DEFAULT 0,
  links_removed    INTEGER NOT NULL DEFAULT 0,
  errors           INTEGER NOT NULL DEFAULT 0,
  cpu_ms           INTEGER,
  queries          INTEGER,
  note             TEXT
);
CREATE INDEX IF NOT EXISTS idx_link_runs_tenant ON link_runs (tenant, started_at);
CREATE TABLE IF NOT EXISTS link_lock (
  name       TEXT PRIMARY KEY,                     -- 'cron' (P4)
  run_id     INTEGER,
  expires_at TEXT NOT NULL
);
