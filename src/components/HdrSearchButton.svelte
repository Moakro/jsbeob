<script lang="ts">
  // 헤더 검색 아이콘 버튼(로고 옆 돋보기) — 사이트 검색(HeroSearch header)과 지도 페이지 휴대폰 헤더(MapSearchToggle)가 함께 쓴다 (2026-12-04)
  import type { HTMLButtonAttributes } from "svelte/elements";
  let {
    on = false,
    dot = false,
    el = $bindable(),
    ...rest
  }: HTMLButtonAttributes & { on?: boolean; dot?: boolean; el?: HTMLButtonElement } = $props();
</script>

<button type="button" class="hdr-btn" class:on title="검색" {...rest} bind:this={el}>
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>
  {#if dot}<span class="dot" aria-hidden="true"></span>{/if}
</button>

<style>
  .hdr-btn {
    position: relative;
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 1px solid var(--color-rule);
    border-radius: 50%;
    background: var(--color-surface);
    color: var(--color-ink);
    cursor: pointer;
    transition:
      color 0.15s,
      border-color 0.15s,
      background-color 0.15s;
  }
  .hdr-btn:hover,
  .hdr-btn.on {
    color: var(--color-primary);
    border-color: var(--color-primary);
    background: var(--color-primary-bg);
  }
  .hdr-btn:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
  .hdr-btn svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }
  .hdr-btn .dot {
    position: absolute;
    top: 1px;
    right: 1px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--color-primary);
    box-shadow: 0 0 0 2px var(--color-surface);
  }
  @media (max-width: 760px) {
    .hdr-btn {
      width: 34px;
      height: 34px;
    }
  }
</style>
