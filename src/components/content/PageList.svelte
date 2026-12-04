<script lang="ts">
  // 페이지 목록 (2026-12-04, 부품 통합 PR-2) — PC 옆 목록(SideList)과 모바일 목록 시트(RefDrawer)가 이 부품 하나·같은 모델로 그린다.
  // 모델: lib/page-list.ts pageListModel — 머리 줄(책 이름·한자·책 메인 ›), 묶음 제목 줄(권 묶음은 접기, VolumeHead),
  //   줄(마커·테마 칩·제목·한자·비공개 배지·부제·›), 지금 줄 강조. 지도 테마 화면은 테마 목록(ThemeRows).
  // 접기: 처음엔 지금 줄의 묶음만 펼친다. 서버에서만 그린 옆 목록(SideList)은 SideList 스크립트가 같은 표시(aria-expanded·hidden)를 바꾼다.
  // direct: 서랍 안 링크를 이동 확인 없이(모바일 목록 시트).
  // bare: 시트 안 — 시트가 그릇이므로 상자(테두리·둥근 모서리·바탕) 없이 시트 폭 그대로 줄만. 줄 모양은 같다.
  import type { PageListModel } from "../../lib/page-list";
  import DraftBadge from "./DraftBadge.svelte";
  import PlaceMark from "./PlaceMark.svelte";
  import ThemeChip from "./ThemeChip.svelte";
  import ThemeRows from "./ThemeRows.svelte";
  import VolumeHead from "./VolumeHead.svelte";

  let { model, direct = false, bare = false }: { model: PageListModel; direct?: boolean; bare?: boolean } = $props();
  const items = $derived(model.items);
  const openGroup = $derived(items.find((s) => s.on)?.group ?? "");
  let toggled = $state<Record<string, boolean>>({});
  const isOpen = (g: string) => toggled[g] ?? g === openGroup;
  const d = $derived(direct ? "" : undefined);
</script>

{#if model.theme}
  <div class="pl" class:bare>
    <!-- 테마 머리 줄 + 번호 줄 = ThemeRows 하나(본문 아래·지도 서랍과 같은 모양) -->
    <ThemeRows points={model.theme.points} current={model.theme.current} head={model.theme.head} {direct} boxed />
  </div>
{:else}
  <ul class="pl" class:bare aria-label={model.label}>
    {#if model.head}
      <li class="head">
        <a href={model.head.href} data-direct={d}>
          <span class="t">{model.head.title}</span>
          {#if model.head.hanja}<span class="hanja">{model.head.hanja}</span>{/if}
          <span class="hd-go">책 메인 ›</span>
        </a>
      </li>
    {/if}
    {#each items as s, i (s.href + i)}
      {#if s.group && s.group !== items[i - 1]?.group}
        {#if s.fold}
          <li class="grp fold">
            <button
              type="button"
              aria-expanded={isOpen(s.group) ? "true" : "false"}
              data-fold={s.group}
              onclick={() => (toggled[s.group] = !isOpen(s.group))}
            >
              <VolumeHead title={s.group} sub={s.groupSub} />
              <svg class="fchev" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"
                ><path
                  d="M5 7.5l5 5 5-5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                ></path></svg
              >
            </button>
          </li>
        {:else if s.bookGroup}
          <!-- 책 묶음 머리(서문·본문·부록) — 책 메인 목차와 같은 모양 -->
          <li class="grp book" aria-hidden="true"><VolumeHead title={s.group} /></li>
        {:else}
          <li class="grp" aria-hidden="true">{s.group}</li>
        {/if}
      {/if}
      <li class:sep={s.sep} data-fold-of={s.fold ? s.group : undefined} hidden={s.fold && !isOpen(s.group)}>
        <a href={s.href} class:on={s.on} aria-current={s.on ? "page" : undefined} data-direct={d}>
          {#if s.marker}<PlaceMark color={s.marker.color} icon={s.marker.icon} />{/if}
          {#if s.theme}<ThemeChip label={s.theme.label} color={s.theme.color} />{/if}
          <span class="t">{s.title}</span>
          {#if s.hanja}<span class="hanja">{s.hanja}</span>{/if}
          {#if s.draft}<DraftBadge label={s.draft} />{/if}
          {#if s.sub}<span class="sub">{s.sub}</span>{/if}
          <span class="chev" aria-hidden="true">›</span>
        </a>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .pl {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--color-rule);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    overflow: hidden;
  }
  /* 시트 안: 상자 없이 시트 폭 그대로(이중 테두리·여백 없음) */
  .pl.bare {
    border: 0;
    border-radius: 0;
    background: none;
  }
  li + li {
    border-top: 1px solid var(--color-rule);
  }
  /* 묶음 사이 구분선 — 자료실 장소 탭(LibRows 묶음 사이 선)과 같은 색 */
  li.sep {
    border-top-color: var(--color-faint);
  }
  .head a {
    background: var(--color-surface-2);
    min-height: 48px;
  }
  .head .t {
    font-weight: 700;
  }
  .hd-go {
    margin-left: auto;
    color: var(--color-muted);
    font-size: 0.8rem;
  }
  .head a:hover .hd-go {
    color: var(--color-primary);
  }
  .grp {
    padding: 9px 14px 5px;
    background: var(--color-surface-2);
    color: var(--color-muted);
    font-size: 0.78rem;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .grp.fold {
    padding: 0;
  }
  /* 책 묶음 머리 — 권 제목 줄(접는 줄)과 같은 높이·여백 */
  .grp.book {
    padding: 9px 14px;
  }
  .grp.fold button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 9px 14px;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-align: left;
    cursor: pointer;
  }
  .grp.fold button:hover {
    color: var(--color-primary);
  }
  .fchev {
    flex: none;
    margin-left: auto;
    transition: transform 0.18s ease;
  }
  [aria-expanded="true"] > .fchev {
    transform: rotate(180deg);
  }
  a {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 14px;
    color: var(--color-ink);
  }
  a:hover {
    background: var(--color-surface-2);
  }
  a:hover .t {
    color: var(--color-primary);
  }
  a.on {
    background: var(--color-primary-bg);
    box-shadow: inset 3px 0 0 var(--color-primary);
    color: var(--color-primary);
  }
  a.on .t {
    font-weight: 700;
  }
  /* 긴 제목(미디어 영상 등)은 줄임표 — 짧은 제목은 예전과 같다 (2026-12-02) */
  .t {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .hanja {
    color: var(--color-muted);
    font-size: 0.82em;
  }
  .sub {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-muted);
    font-size: 0.88em;
  }
  a.on .sub {
    color: inherit;
  }
  .chev {
    flex: none;
    margin-left: auto;
    color: var(--color-muted);
    font-size: 1.1rem;
    line-height: 1;
  }
  a.on .chev {
    color: var(--color-primary);
  }
</style>
