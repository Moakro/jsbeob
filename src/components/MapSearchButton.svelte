<script lang="ts">
  // 지도 검색 버튼(어두운 반투명 원 + 흰 돋보기) — 지도 검색폼 오른쪽 끝(KakaoMap)과 지도 페이지 휴대폰 헤더(MapSearchToggle)가 함께 쓴다 (2026-12-04 오너)
  import type { HTMLButtonAttributes } from "svelte/elements";
  let { type = "button", ...rest }: HTMLButtonAttributes = $props();
  // Material Symbols search
  const SEARCH =
    "M784-120 532-372q-30 24-69 38t-83 14q-109 0-184.5-75.5T120-580q0-109 75.5-184.5T380-840q109 0 184.5 75.5T640-580q0 44-14 83t-38 69l252 252-56 56ZM380-400q75 0 127.5-52.5T560-580q0-75-52.5-127.5T380-760q-75 0-127.5 52.5T200-580q0 75 52.5 127.5T380-400Z";
</script>

<button {type} class="km-s-go" {...rest}>
  <svg viewBox="0 -960 960 960" aria-hidden="true"><path d={SEARCH}></path></svg>
</button>

<style>
  .km-s-go {
    flex: none;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: #ffffff24;
    color: #fff;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: background-color 0.15s;
  }
  .km-s-go:hover,
  .km-s-go:active {
    background: #ffffff3d;
  }
  .km-s-go svg {
    width: 20px;
    height: 20px;
    fill: currentColor;
  }
  .km-s-go:focus-visible {
    outline: 2px solid var(--color-primary, #a8352a);
    outline-offset: 2px;
  }
</style>
