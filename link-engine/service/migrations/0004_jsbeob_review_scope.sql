-- P5(2026-12-05): jsbeob 관리 화면 '연결 대기' 탭(설계 6.3)이 엔진 검토 API(/v1/review·approve·reject)를 부른다 →
-- jsbeob 의 살아 있는 ingest 키(운영·로컬)에 권한 'review' 를 더한다. 여러 번 돌려도 같은 결과.
UPDATE link_api_keys SET scopes = scopes || ',review'
 WHERE tenant = 'jsbeob' AND revoked_at IS NULL
   AND (',' || replace(scopes, ' ', '') || ',') LIKE '%,ingest,%'
   AND (',' || replace(scopes, ' ', '') || ',') NOT LIKE '%,review,%';
