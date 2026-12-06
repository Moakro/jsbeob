<script lang="ts">
  // 오리알터 검색칸 — 검색어를 피드 필터에 더한다(여러 개면 모두 포함하는 글).
  // 복원(2026-11-01): 배포본 SSR(CommunityHome 청크)·클라이언트(_astro/OrialterSearch.*.js) 기준.
  // '사진' 옵션(2026-12-06 오너): 켜면 피드가 같은 검색 조건의 사진 있는 피드만 앨범 가로 줄로 — 사이트 알약 탭(SubTabs) 한 칸을
  //  검색칸 오른쪽 끝 안에 겹쳐 둔다(검색칸 높이·줄 수 그대로). 켜도 입력칸에 focus 를 주지 않고, 주소에도 남기지 않는다.
  import { ORIALTER_FILTER_EVENT } from "../../lib/api";
  import { orialterPhoto } from "../../lib/orialter-photo.svelte";
  import SubTabs from "../content/SubTabs.svelte";

  let q = $state("");

  function submit(e: Event) {
    e.preventDefault();
    const v = q.trim();
    if (!v) return;
    window.dispatchEvent(new CustomEvent(ORIALTER_FILTER_EVENT, { detail: { addQ: v, keepAuthor: true } }));
    q = "";
    (document.activeElement as HTMLElement | null)?.blur?.();
  }
</script>

<form class="osearch" role="search" onsubmit={submit}>
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"
    ><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"></circle><path
      d="M16 16l4.5 4.5"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
    ></path></svg
  >
  <input
    type="search"
    bind:value={q}
    placeholder="오리알터 검색"
    aria-label="오리알터 검색(검색어를 더 넣으면 모두 포함하는 글)"
  />
  <div class="opt">
    <SubTabs
      label="검색 옵션"
      items={[{ label: "사진", href: "#", on: orialterPhoto.on }]}
      onselect={() => (orialterPhoto.on = !orialterPhoto.on)}
    />
  </div>
</form>

<style>
  .osearch {
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: 682px;
    padding: 0 5px 0 14px;
    height: 42px;
    border: 1px solid var(--color-rule);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-muted);
  }
  .osearch:focus-within {
    border-color: var(--color-primary-soft);
  }
  /* 알림 상자 머리줄 탭(NewsBoxTabs)과 같은 방식 — 위아래를 겹쳐 검색칸 높이를 늘리지 않는다 */
  .opt {
    display: flex;
    flex: none;
    margin-block: -6px;
  }
  .opt :global(.subtabs) {
    margin-inline: 0;
    padding-inline: 0;
    overflow: visible;
  }
  .opt :global(.subtabs a) {
    padding: 4px 12px;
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
