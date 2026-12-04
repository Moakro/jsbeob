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

<div class="tabs tabline" role="tablist" aria-label={`${label} 보기`}>
  <a href={`${base}/`} role="tab" aria-selected={mine === false} onclick={(e) => pick(e, false)}
    >전체 {label}</a
  >
  <a href={`${base}/?mine=1`} role="tab" aria-selected={mine === true} onclick={(e) => pick(e, true)}
    >내 {label}</a
  >
</div>

<style>
  /* 줄 배치·여백만 — 글자·켜진 탭 밑줄 모양은 공용 .tabline(global.css, 도생광장 탭 줄과 같음) */
  .tabs {
    display: flex;
    gap: 0;
    margin-bottom: 16px;
  }
  .tabs a {
    padding: 10px 16px;
  }
</style>
