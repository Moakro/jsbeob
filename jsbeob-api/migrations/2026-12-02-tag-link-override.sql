-- 2026-12-02 태그 연결별 이름·페이지 덮어쓰기
-- 같은 지도 장소를 태그(지도 테마)마다 다른 이름·페이지로 보이게 한다. 예: 4대성지 테마의 영대 → '증산법종교 본부'·소개 /about/bonbu/
-- label: 이 태그 안에서 쓸 이름. 비우면(NULL) 원래 이름
-- ref_kind·ref_id: 이 태그 안에서 열 페이지(블록 참조와 같은 형식, ref_kind = article | place | post). 비우면 원래 페이지(연결된 장소 자료)
-- (관리 화면 편집 UI 없음 — 태그 장소 순서를 저장해도 이 값은 유지된다)
ALTER TABLE tag_links ADD COLUMN label TEXT;
ALTER TABLE tag_links ADD COLUMN ref_kind TEXT;
ALTER TABLE tag_links ADD COLUMN ref_id TEXT;
