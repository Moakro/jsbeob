-- 로컬 개발 전용 jsbeob 사용처 키(엔진 D1 --local 에만). 운영 D1 에 넣지 않는다 — 운영 키는 따로 발급(키 원문은 저장소 밖).
-- 키 원문(공개된 가짜 값): le_local_jsbeob_dev_only_not_a_secret  → jsbeob-api/.dev.vars 의 LINK_ENGINE_KEY
-- pnpm link:setup:local 이 마이그레이션 뒤에 넣는다.
INSERT OR REPLACE INTO link_api_keys (key_hash, tenant, scopes, label) VALUES ('44d5dbe583b3cadfda4ad9413adc159e42df78257e22dcc3cfbaeda491f3c81f', 'jsbeob', 'ingest,read,review,admin,shared', 'local dev');
