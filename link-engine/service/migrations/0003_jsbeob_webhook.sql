-- P4(2026-12-05): jsbeob 사용처 알림 주소(설계 5.6). 엔진 cron 이 화면 연결(auto·approved)이 바뀐 출처 목록을
-- service binding JSBEOB_API 의 POST /api/link-engine/changed 로 보낸다(서명 — src/notify.ts). 여러 번 돌려도 같은 결과.
UPDATE link_tenants SET webhook = 'binding:JSBEOB_API/api/link-engine/changed' WHERE tenant = 'jsbeob';
