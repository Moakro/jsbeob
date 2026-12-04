<script lang="ts">
  // 권 제목 — '권 1 · 신축편(辛丑篇)' + 간지·연도 '辛丑 1901' (2026-12-04 오너: 같은 뜻 = 같은 모양).
  // 책 메인 목차의 권 제목과 장 화면 옆 차례(SideList)·휴대폰 차례 시트(RefDrawer)의 권 줄이 이 하나로 그린다 — 장 줄보다 상위로 보이게.
  let { title, sub = "" }: { title: string; sub?: string | null } = $props();
</script>

<span class="vh"><span class="vt">{title}</span>{#if sub}{" "}<small>{sub}</small>{/if}</span>

<style>
  /* 책 메인 목차 h2 와 같은 글꼴(제목용 명조) — 옆 차례·시트 안에서도 같은 모양 */
  .vh {
    font-family: var(--font-display);
    letter-spacing: -0.01em;
  }
  .vt {
    color: var(--color-primary);
    font-size: 1.05rem;
    font-weight: 700;
  }
  small {
    margin-left: 8px;
    color: var(--color-muted);
    font-size: 0.82rem;
    font-weight: 400;
  }
</style>
