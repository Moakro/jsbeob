<script lang="ts">
  // 점 넘김 ‹ ● ━ ● › — 자료실 도서 쪽 넘김(LibPager, 서버 렌더 + 자체 스크립트)과 자료 서랍 카드 넘김이 같이 쓴다 (2026-12-02).
  // ongo 가 없으면(서버 렌더만) 버튼만 그리고, LibPager 스크립트가 .arrow[data-step]·.dot[data-i] 로 움직인다.
  let {
    count,
    current = 0,
    prevLabel = "이전 쪽",
    nextLabel = "다음 쪽",
    dotLabel = (i: number) => `${i + 1}쪽`,
    ongo,
  }: {
    count: number;
    current?: number;
    prevLabel?: string;
    nextLabel?: string;
    dotLabel?: (i: number) => string;
    ongo?: (i: number) => void;
  } = $props();
</script>

<div class="nav">
  <button
    type="button"
    class="arrow"
    data-step="-1"
    aria-label={prevLabel}
    disabled={current <= 0}
    onclick={() => ongo?.(current - 1)}
  >
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
      ></path>
    </svg>
  </button>
  <div class="dots">
    {#each { length: count } as _, i}
      <button
        type="button"
        class="dot"
        aria-label={dotLabel(i)}
        aria-current={i === current ? "true" : undefined}
        data-i={i}
        onclick={() => ongo?.(i)}
      ></button>
    {/each}
  </div>
  <button
    type="button"
    class="arrow"
    data-step="1"
    aria-label={nextLabel}
    disabled={current >= count - 1}
    onclick={() => ongo?.(current + 1)}
  >
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
      ></path>
    </svg>
  </button>
</div>

<style>
  .nav {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-width: 0;
  }
  .dots {
    display: flex;
    justify-content: center;
    gap: 2px;
    min-width: 0;
  }
  .arrow {
    flex: none;
    width: 30px;
    height: 30px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--color-muted);
    cursor: pointer;
    display: grid;
    place-items: center;
  }
  .arrow:hover:not(:disabled) {
    background: var(--color-bg);
    color: var(--color-primary);
  }
  .arrow:disabled {
    color: var(--color-faint);
    opacity: 0.45;
    cursor: default;
  }
  /* 점이 많으면(장소 15곳 등) 좁은 화면에서 누름 폭만 줄어든다 */
  .dot {
    flex: 0 1 22px;
    min-width: 10px;
    height: 22px;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    display: grid;
    place-items: center;
  }
  .dot:before {
    content: "";
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--color-faint);
    transition:
      width 0.2s,
      background 0.2s;
  }
  .dot[aria-current="true"] {
    flex-basis: 22px;
    min-width: 18px;
  }
  .dot[aria-current="true"]:before {
    width: 16px;
    background: var(--color-primary);
  }
</style>
