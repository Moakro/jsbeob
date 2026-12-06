<script lang="ts">
  // 사이트 검색폼의 검색 버튼(칸 안 오른쪽 끝, 네모 + 돋보기 — 2026-12-06 오너: 왼쪽 돋보기를 빼고 버튼 안으로) — 사이트 검색(HeroSearch)과 오리알터 검색(OrialterSearch)이 함께 쓴다 (2026-12-06 오너)
  // 크기·색은 둘러싼 검색칸이 --ss-size·--ss-bg·--ss-bg-hover·--ss-fg 로 정한다(기본값 = 홈 히어로 검색칸).
  import type { HTMLButtonAttributes } from "svelte/elements";
  let { ...rest }: HTMLButtonAttributes = $props();
</script>

<button type="submit" class="ss-go" aria-label="검색" {...rest}>
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>
</button>

<style>
  .ss-go {
    flex: none;
    width: var(--ss-size, 50px);
    height: var(--ss-size, 50px);
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: var(--ss-bg, #ffffff24);
    color: var(--ss-fg, #fff);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: background-color 0.15s;
  }
  .ss-go:hover {
    background: var(--ss-bg-hover, #ffffff3d);
  }
  .ss-go:focus-visible {
    outline: 2px solid var(--ss-ring, #f5c84c);
    outline-offset: 2px;
  }
  .ss-go svg {
    width: var(--ss-icon, 22px);
    height: var(--ss-icon, 22px);
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
