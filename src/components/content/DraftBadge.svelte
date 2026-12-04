<script lang="ts">
  // 비공개·작성 중 배지 — DraftBadge.astro 와 옆 목록·목록 시트(PageList)가 이 하나로 그린다 (2026-12-04).
  // label: 기본 "작성 중" — 소개는 "비공개" (2026-11-20)
  let { label = "작성 중" }: { label?: string } = $props();
</script>

<span class="draft-badge">{label}</span>

<style>
  .draft-badge {
    display: inline-block;
    flex: none;
    margin-left: 6px;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--color-primary-bg);
    color: var(--color-primary);
    font-size: 0.72rem;
    font-weight: 600;
    line-height: 1.5;
    vertical-align: 2px;
    white-space: nowrap;
  }
</style>
