<script lang="ts">
  // 지도 페이지 휴대폰 헤더 가운데의 검색 아이콘 — 지도 위 검색폼(KakaoMap)을 열고 닫는다 (2026-12-04 오너)
  // 누르면 jb:map-search-toggle, 지도가 열림 상태를 jb:map-search-state 로 알려 준다.
  // 모양은 지도 검색폼 안의 검색 버튼과 같다(MapSearchButton) — 사이트 검색 버튼(HdrSearchButton)과 구분 (2026-12-04 오너)
  import MapSearchButton from "./MapSearchButton.svelte";
  // 결과 목록이 있고 폼이 닫혀 있으면 '검색목록 열기'(돋보기+목록 아이콘) — 누르면 폼과 결과 목록이 함께 열린다 (2026-12-04 오너)
  let open = $state(false);
  let hasResults = $state(false);
  const listMode = $derived(hasResults && !open);
  $effect(() => {
    const onState = (e: Event) => {
      const d = (e as CustomEvent<{ open: boolean; hasResults?: boolean }>).detail;
      open = !!d?.open;
      hasResults = !!d?.hasResults;
    };
    window.addEventListener("jb:map-search-state", onState);
    return () => window.removeEventListener("jb:map-search-state", onState);
  });
</script>

<MapSearchButton
  icon={listMode ? "list" : "search"}
  aria-label={listMode ? "검색목록 열기" : "지도 검색"}
  aria-expanded={open}
  data-map-search-toggle=""
  onclick={() => window.dispatchEvent(new CustomEvent("jb:map-search-toggle"))}
/>
