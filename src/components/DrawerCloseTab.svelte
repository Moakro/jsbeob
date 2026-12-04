<script lang="ts">
  // 옆 서랍 닫기 (2026-12-04 오너) — 사이트의 모든 옆 서랍(자료·지도 서랍 RefDrawer, 보관함 찾기·분류 LegacySide, AI 대화 AiChatDrawer)이
  // 이 부품 하나를 쓴다. 서랍 오른쪽 세로 가운데에 붙은 반원(반투명 회색, 흰 화살표), 서랍 안이 스크롤돼도 같은 자리.
  // 반투명이라 본문 글자 위에 겹쳐도 된다 — 버튼 자리를 비우려고 서랍 본문에 여백을 두지 않는다.
  // 화살표 › = 서랍이 들어가는 방향(오른쪽). 서랍을 여는 오른쪽 모서리 탭·예전 머리의 › 와 같은 뜻이라 '삭제·취소'(×)로 헷갈리지 않는다.
  // 휴대폰 아래 시트는 손잡이·내리기로 닫으므로 쓰지 않는다.
  // 위치 기준은 서랍(position 이 있는 부모). 서랍 자체가 스크롤되는 경우(LegacySide)는 부모가 position: fixed 로 바꿔 쓴다.
  import type { HTMLButtonAttributes } from "svelte/elements";
  let { label = "서랍 닫기", ...rest }: { label?: string } & HTMLButtonAttributes = $props();
</script>

<button type="button" class="dct" aria-label={label} title="닫기" {...rest}>
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"
    ><polyline
      points="9,5 16,12 9,19"
      fill="none"
      stroke="currentColor"
      stroke-width="2.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    ></polyline></svg
  >
</button>

<style>
  .dct {
    position: absolute;
    top: 50%;
    right: 0;
    z-index: 5;
    display: grid;
    place-items: center;
    width: 26px;
    height: 52px;
    margin-top: -26px;
    padding: 0 0 0 4px;
    border: 0;
    border-radius: 26px 0 0 26px;
    background: rgb(70 70 70 / 0.45);
    color: #fff;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .dct:hover {
    background: rgb(70 70 70 / 0.62);
  }
  .dct:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
</style>
