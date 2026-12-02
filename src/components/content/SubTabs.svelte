<script lang="ts">
  // 탭 줄(자료실·소개·보관함·계정·사이트 관리·올림함 공용) — SubTabs.astro 가 이 컴포넌트를 그대로 그린다 (2026-12-02).
  // Svelte 화면(사이트 관리·올림함)도 같은 줄을 쓰려고 구현을 여기 한 곳에 둔다.
  // item: label·href·on, count(흐린 숫자), off(누를 수 없는 칸), sep(앞에 구분선), badge(붉은 숫자)·badgeLabel.
  // onselect 가 있으면 주소 이동 없이 화면 안에서 바꾼다(올림함).
  type Item = {
    label: string;
    href: string;
    on?: boolean;
    count?: number | null;
    off?: boolean;
    sep?: boolean;
    badge?: number | null;
    badgeLabel?: string;
    value?: string;
  };
  let { items, label, onselect }: { items: Item[]; label: string; onselect?: (t: Item) => void } = $props();
  const pick = (e: MouseEvent, t: Item) => {
    if (!onselect) return;
    e.preventDefault();
    onselect(t);
  };
</script>

<nav class="subtabs" aria-label={label}>
  {#each items as t}
    {#if t.sep}<span class="sep" aria-hidden="true"></span>{/if}
    {#if t.off}
      <span class="off" aria-disabled="true">{t.label}</span>
    {:else}
      <a href={t.href} class:on={t.on} aria-current={t.on ? "page" : undefined} onclick={(e) => pick(e, t)}>
        {t.label}
        {#if t.count != null}<span class="n">{t.count}</span>{/if}
        {#if t.badge}<span class="badge" aria-label={t.badgeLabel}>{t.badge}</span>{/if}
      </a>
    {/if}
  {/each}
</nav>

<style>
  .subtabs {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .subtabs::-webkit-scrollbar {
    display: none;
  }
  .subtabs a,
  .subtabs .off {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 14px;
    border: 1px solid var(--color-rule);
    border-radius: 999px;
    background: var(--color-surface);
    color: var(--color-fg);
    font-size: 0.9rem;
    white-space: nowrap;
  }
  .subtabs a:hover {
    border-color: var(--color-primary);
  }
  .subtabs a.on {
    background: var(--color-primary);
    border-color: var(--color-primary);
    color: #fff;
  }
  .subtabs .off {
    opacity: 0.45;
    cursor: default;
  }
  .sep {
    flex: none;
    width: 1px;
    align-self: center;
    height: 18px;
    margin: 0 2px;
    background: var(--color-rule);
  }
  .n {
    font-size: 0.75rem;
    opacity: 0.7;
  }
  .badge {
    min-width: 18px;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--color-primary);
    color: #fff;
    font-size: 0.72rem;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
  }
  .on .badge {
    background: #fff;
    color: var(--color-primary);
  }
  @media (max-width: 760px) {
    .subtabs {
      margin-inline: calc(-1 * var(--gutter));
      padding-inline: var(--gutter);
    }
  }
</style>
