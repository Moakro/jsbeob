<script lang="ts">
  // 지도 테마 목록 — 번호 = 지도 마커 번호. 테마 번호 목록이 나오는 모든 곳이 이 부품 하나·같은 모양이다 (2026-12-04 오너):
  //   테마의 모든 쪽 본문 바로 아래(자료실 테마 틀의 소개·장소 화면, 지도 서랍의 테마 첫 쪽·장소 쪽),
  //   자료실 PC 옆 목록(SideList), 모바일 목록 시트(RefDrawer). 자리마다 줄 높이·여백·강조를 따로 바꾸지 않는다.
  // head: 맨 위 테마 줄(지도 테마 칩 + 소개 제목, 누르면 테마 첫 쪽) — 모든 자리에 같이. on = 지금 쪽이 테마 첫 쪽.
  // 줄은 href 가 있으면 링크, onpick 이 있으면 버튼(서랍 안 쪽 넘김), 둘 다 없으면 글자만. 머리 줄은 head.href 또는 onhead.
  // current: 지금 장소 id — 그 줄을 강조(링크·버튼 모두). direct: 서랍 안 링크를 이동 확인 없이(모바일 목록 시트).
  // boxed: 테두리 있는 상자 안(옆 목록) — 상자 테두리와 겹치는 맨 위·맨 아래 선만 뺀다.
  import ThemeChip from "./ThemeChip.svelte";
  import { isDocMarker } from "../../lib/map-categories";
  type Row = { id: string; name: string; color: string; icon: string; href?: string | null };
  type Head = { title: string; href?: string | null; on?: boolean; theme: { label: string; color: string } };
  let {
    points,
    head = null,
    onpick = null,
    onhead = null,
    current = null,
    direct = false,
    boxed = false,
  }: {
    points: Row[];
    head?: Head | null;
    onpick?: ((i: number) => void) | null;
    onhead?: (() => void) | null;
    current?: string | null;
    direct?: boolean;
    boxed?: boolean;
  } = $props();
</script>

{#snippet mark(p: Row, i: number)}
  <span class="mk" class:doc={isDocMarker(p.icon)} style:background={p.color} aria-hidden="true">{i + 1}</span>
  <span class="t">{p.name}</span>
{/snippet}

<ul class="th-rows" class:boxed>
  {#if head}
    <li>
      {#if onhead}
        <button type="button" class:on={head.on} aria-current={head.on ? "true" : undefined} onclick={onhead}>
          <ThemeChip label={head.theme.label} color={head.theme.color} />
          <span class="t">{head.title}</span>
        </button>
      {:else if head.href}
        <a
          href={head.href}
          class:on={head.on}
          aria-current={head.on ? "page" : undefined}
          data-title={head.title}
          data-theme-label={head.theme.label}
          data-theme-color={head.theme.color}
          data-direct={direct ? "" : undefined}
        >
          <ThemeChip label={head.theme.label} color={head.theme.color} />
          <span class="t">{head.title}</span>
        </a>
      {:else}
        <span class="row">
          <ThemeChip label={head.theme.label} color={head.theme.color} />
          <span class="t">{head.title}</span>
        </span>
      {/if}
    </li>
  {/if}
  {#each points as p, i (p.id)}
    <li>
      {#if onpick}
        <button
          type="button"
          class:on={p.id === current}
          aria-current={p.id === current ? "true" : undefined}
          onclick={() => onpick(i)}
        >
          {@render mark(p, i)}
        </button>
      {:else if p.href}
        <a
          href={p.href}
          class:on={p.id === current}
          aria-current={p.id === current ? "page" : undefined}
          data-title={p.name}
          data-direct={direct ? "" : undefined}
        >
          {@render mark(p, i)}
        </a>
      {:else}
        <span class="row">{@render mark(p, i)}</span>
      {/if}
    </li>
  {/each}
</ul>

<style>
  /* LibRows(자료실 줄 목록)와 같은 줄 선, 아이콘 자리에 마커 번호 */
  .th-rows {
    list-style: none;
    margin: 16px 0 0;
    padding: 0;
    border-top: 1px solid var(--color-rule);
  }
  .th-rows li {
    border-bottom: 1px solid var(--color-rule);
  }
  /* 테두리 상자 안: 상자 선과 겹치는 맨 위·맨 아래 선만 뺀다(줄 모양은 같다) */
  .th-rows.boxed {
    margin: 0;
    border-top: 0;
  }
  .th-rows.boxed li:last-child {
    border-bottom: 0;
  }
  /* 제목 줄(밑줄) 바로 아래면 겹선이 되지 않게 — 소개 글 없는 테마 첫 쪽 */
  :global(.ptitle) + .th-rows {
    margin-top: 0;
    border-top: 0;
  }
  .th-rows button,
  .th-rows a,
  .th-rows .row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 48px;
    padding: 8px 12px 8px 10px;
    box-sizing: border-box;
    border: 0;
    background: none;
    color: var(--color-ink);
    font: inherit;
    text-align: left;
    text-decoration: none;
  }
  .th-rows button {
    cursor: pointer;
  }
  .th-rows button:hover .t,
  .th-rows a:hover .t {
    color: var(--color-primary);
  }
  /* 지금 쪽 — 옅은 주색 바탕 + 왼쪽 주색 막대 + 굵은 주색 제목 */
  .th-rows .on {
    background: var(--color-primary-bg);
    box-shadow: inset 3px 0 0 var(--color-primary);
  }
  .th-rows .on .t {
    color: var(--color-primary);
    font-weight: 700;
  }
  .t {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mk {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    box-sizing: border-box;
    border: 2px solid #fff;
    border-radius: 50%;
    box-shadow: 0 0 0 1px var(--color-rule);
    color: #fff;
    font-size: 13px;
    font-weight: 700;
  }
  .mk.doc {
    border-color: #4a4038;
    box-shadow: none;
    color: #4a4038;
  }
</style>
