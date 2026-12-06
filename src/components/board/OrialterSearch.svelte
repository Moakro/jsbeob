<script lang="ts">
  // 오리알터 검색칸 — 검색어를 피드 필터에 더한다(여러 개면 모두 포함하는 글).
  // 복원(2026-11-01): 배포본 SSR(CommunityHome 청크)·클라이언트(_astro/OrialterSearch.*.js) 기준.
  // '사진' 옵션(2026-12-06 오너): 켜면 피드가 같은 검색 조건의 사진 있는 피드만 앨범 가로 줄로 — 사이트 알약 탭(SubTabs) 한 칸을
  //  검색칸 바깥 같은 줄 오른쪽에 둔다. 켜도 입력칸에 focus 를 주지 않고, 주소에도 남기지 않는다.
  // 검색 버튼(2026-12-06 오너, 엔터를 모르는 사람도 많다): 칸 안 오른쪽에 사이트 검색폼(HeroSearch)과 같은 버튼(SiteSearchSubmit).
  import { ORIALTER_FILTER_EVENT } from "../../lib/api";
  import { orialterPhoto } from "../../lib/orialter-photo.svelte";
  import SubTabs from "../content/SubTabs.svelte";
  import SiteSearchSubmit from "../SiteSearchSubmit.svelte";

  let q = $state("");
  let input = $state<HTMLInputElement | undefined>(undefined);

  function submit(e: Event) {
    e.preventDefault();
    const v = q.trim();
    if (!v) return;
    window.dispatchEvent(new CustomEvent(ORIALTER_FILTER_EVENT, { detail: { addQ: v, keepAuthor: true } }));
    q = "";
    // 엔터·버튼 어느 쪽이든 focus 를 풀어 휴대폰 자판을 내린다
    input?.blur();
    (document.activeElement as HTMLElement | null)?.blur?.();
  }
</script>

<div class="osearch">
  <form class="obox" role="search" onsubmit={submit}>
    <svg class="oico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"
      ><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"></circle><path
        d="M16 16l4.5 4.5"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      ></path></svg
    >
    <input
      type="search"
      bind:this={input}
      bind:value={q}
      enterkeyhint="search"
      placeholder="오리알터 검색"
      aria-label="오리알터 검색(검색어를 더 넣으면 모두 포함하는 글)"
    />
    <SiteSearchSubmit />
  </form>
  <div class="opt">
    <SubTabs
      label="검색 옵션"
      items={[{ label: "사진", href: "#", on: orialterPhoto.on }]}
      onselect={() => (orialterPhoto.on = !orialterPhoto.on)}
    />
  </div>
</div>

<style>
  .osearch {
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: 682px;
  }
  .obox {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 3px 0 14px;
    height: 42px;
    border: 1px solid var(--color-rule);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-muted);
    /* 검색 버튼(SiteSearchSubmit) — 밝은 칸에 맞춘 색 */
    --ss-size: 34px;
    --ss-icon: 20px;
    --ss-bg: rgba(31, 28, 26, 0.06);
    --ss-bg-hover: rgba(31, 28, 26, 0.12);
    --ss-fg: var(--color-ink);
    --ss-ring: var(--color-primary);
  }
  .obox:focus-within {
    border-color: var(--color-primary-soft);
  }
  .oico {
    flex: none;
  }
  .opt {
    display: flex;
    flex: none;
  }
  .opt :global(.subtabs) {
    margin-inline: 0;
    padding-inline: 0;
    overflow: visible;
  }
  input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: none;
    font: inherit;
    color: var(--color-fg);
    outline: none;
  }
</style>
