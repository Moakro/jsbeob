<script lang="ts">
  // '전체 | 내 글' 탭 줄 — 게시판 목록(Board)과 그 게시판 글 화면이 같은 줄을 쓴다 (2026-12-02).
  // mine: 켜질 탭(true = 내 글, false = 전체, null = 켜진 탭 없음 — 글 화면). onselect 가 있으면 주소 이동 없이 목록 안에서 바꾼다.
  let {
    base,
    label,
    mine = null,
    onselect,
  }: { base: string; label: string; mine?: boolean | null; onselect?: (v: boolean) => void } = $props();
  const pick = (e: MouseEvent, v: boolean) => {
    if (!onselect) return;
    e.preventDefault();
    onselect(v);
  };
</script>

<div class="tabs" role="tablist" aria-label={`${label} 보기`}>
  <a href={`${base}/`} role="tab" aria-selected={mine === false} class:on={mine === false} onclick={(e) => pick(e, false)}
    >전체 {label}</a
  >
  <a href={`${base}/?mine=1`} role="tab" aria-selected={mine === true} class:on={mine === true} onclick={(e) => pick(e, true)}
    >내 {label}</a
  >
</div>

<style>
  .tabs {
    display: flex;
    gap: 0;
    margin-bottom: 16px;
    border-bottom: 1px solid var(--color-rule);
  }
  .tabs a {
    padding: 10px 16px;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
    color: var(--color-muted);
    font-weight: 600;
    text-decoration: none;
  }
  .tabs a.on {
    color: var(--color-primary);
    border-bottom-color: var(--color-primary);
  }
</style>
