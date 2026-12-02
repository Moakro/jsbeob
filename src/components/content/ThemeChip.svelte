<script lang="ts">
  // 지도 테마 칩 (2026-12-02 오너 결정 — 같은 뜻은 같은 모양) — 테마임을 보이는 곳은 모두 이 하나로 그린다:
  // 지도 서랍(테마 시트) 머리·접힌 줄의 테마 버튼, 테마 소개·테마 안 장소 화면 제목 앞 버튼,
  // 자료실 장소 탭·'전체' 탭 장소 상자·장소 옆 목록·모바일 목록 시트의 테마 줄.
  // 이름 = 지도 테마(태그) 이름, 점 색 = 지도 테마 칩(KakaoMap)과 같은 태그 색.
  // href → 링크, onclick → 버튼, 둘 다 없으면 표시만(줄 전체가 링크인 목록 안).
  let {
    label,
    color = "",
    href = null,
    onclick = null,
  }: { label: string; color?: string | null; href?: string | null; onclick?: (() => void) | null } = $props();
</script>

{#if href}
  <a class="th-chip is-btn" {href} style:--th-color={color || null}><span class="dot" aria-hidden="true"></span>{label}</a>
{:else if onclick}
  <button type="button" class="th-chip is-btn" {onclick} style:--th-color={color || null}
    ><span class="dot" aria-hidden="true"></span>{label}</button
  >
{:else}
  <span class="th-chip" style:--th-color={color || null}><span class="dot" aria-hidden="true"></span>{label}</span>
{/if}

<style>
  /* 지도 서랍 테마 버튼(.chip.is-btn)과 같은 알약 + 지도 칩의 색 점 */
  .th-chip {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    max-width: 100%;
    box-sizing: border-box;
    padding: 1px 8px;
    border: 1px solid var(--color-primary-soft);
    border-radius: 999px;
    background: #fff;
    color: var(--color-primary);
    font: inherit;
    font-size: 0.72rem;
    font-weight: 600;
    line-height: 1.5;
    white-space: nowrap;
    text-decoration: none;
    vertical-align: middle;
  }
  .th-chip.is-btn {
    cursor: pointer;
  }
  .th-chip.is-btn:hover {
    background: var(--color-primary-bg);
  }
  .dot {
    flex: none;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--th-color, var(--color-primary));
  }
</style>
