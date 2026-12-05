<script lang="ts">
  // 알림 한 줄 (2026-12-04, 부품 통합 ④) — 홈·도생광장 옆 알림 상자(NewsRows, variant "box")와
  // 모바일 알림 탭·알림 창 목록(NewsList, variant "list")이 같은 줄 규칙을 쓴다:
  // 배지(공지 / 일정 D-N·D-DAY·일정 / 소식) + 숨김·대기 + 제목 + 기간(일정) 또는 날짜, 끝난 일정은 흐린 글자.
  // box = 링크(문서 클릭 위임 data-news-id), list = 버튼(onpick). 줄 배치·크기는 예전 두 화면 그대로.
  import { ddayLabel, periodEnded } from "../../data/date-text";
  import { fmtPeriodFull, fmtPostDate, postHref } from "../../lib/api";

  let {
    n,
    variant = "box",
    on = false,
    split = false,
    onpick = null,
  }: {
    n: any;
    variant?: "box" | "list";
    /** list: 지금 보는 글 */
    on?: boolean;
    /** 이 줄 위에 임박/끝난 일정 경계선(일정 탭) */
    split?: boolean;
    /** list: 고르면 — kind = 일정 글이면 schedule, 나머지 news */
    onpick?: ((id: string, kind: "schedule" | "news") => void) | null;
  } = $props();
  const ended = $derived(!!n.period && periodEnded(n.period));
</script>

{#snippet head()}
  {#if n.is_pinned}<span class="tag notice">공지</span>{/if}
  <!-- data-dday: 서버가 그린 상자(NewsRows)는 캐시된 HTML 이 자정을 넘겨도 맞게 화면에서 다시 센다 -->
  {#if n.period}<span class="tag sched" data-dday={JSON.stringify(n.period)}>{ddayLabel(n.period)}</span>{/if}
  {#if !n.is_pinned && !n.period}<span class="tag">소식</span>{/if}
  {#if n.is_hidden}<span class="hidden-tag">{n.is_pending ? "대기" : "숨겨짐"}</span>{/if}
  <span class="t">{n.title}</span>
{/snippet}

{#snippet when()}
  {#if n.period}
    <small class="period">{fmtPeriodFull(n.period)}</small>
  {:else}
    <small>{fmtPostDate(n.created_at)}</small>
  {/if}
{/snippet}

{#if variant === "list"}
  <li class="row list" class:on class:is-hidden={n.is_hidden} class:ended class:split>
    <button type="button" aria-current={on ? "true" : undefined} onclick={() => onpick?.(n.id, n.period ? "schedule" : "news")}>
      {@render head()}
      {@render when()}
    </button>
  </li>
{:else}
  <li class="row box" class:ended class:split>
    <a href={postHref(n.board, n.id)} data-news-id={n.id}>
      {@render head()}
    </a>
    {@render when()}
  </li>
{/if}

<style>
  /* ── 공통: 배지·기간·끝난 일정 ── */
  /* 배지: 테두리형 — 바탕 없이 테두리·글자만 색 (2026-11-16 사용자 지시) */
  .tag {
    flex: none;
    font-size: 0.8rem;
    line-height: 1.35;
    padding: 0 7px;
    border: 1px solid currentColor;
    border-radius: 999px;
    background: transparent;
    color: var(--color-primary);
    font-weight: 600;
  }
  .tag.sched {
    color: var(--color-secondary);
  }
  .t {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    color: var(--color-muted);
  }
  small.period {
    color: var(--color-secondary);
    font-weight: 700;
  }
  /* 끝난 일정 — 배지·제목·날짜를 흐린 글자색으로 (2026-12-02 오너) */
  .ended .tag.sched,
  .ended:not(.on) .t,
  .ended small.period {
    color: var(--color-muted);
  }
  /* 숨긴 글 — 오리알터 피드(OrialterFeed .post.is-hidden·.hidden-tag)와 같은 표시 (2026-11-28) */
  .is-hidden {
    opacity: 0.72;
    outline: 2px dashed var(--color-rule);
    outline-offset: -2px;
  }
  .hidden-tag {
    flex: none;
    display: inline-block;
    padding: 0 7px;
    border-radius: 999px;
    background: var(--color-ink);
    color: #fff;
    font-size: 0.72rem;
    font-weight: 700;
    line-height: 18px;
    vertical-align: 1px;
  }

  /* ── box: 옆 알림 상자(홈·도생광장 PC) — 제목 줄 아래 날짜 ── */
  .box {
    display: grid;
    gap: 2px;
  }
  .box a {
    display: flex;
    gap: 8px;
    align-items: baseline;
    color: var(--color-ink);
    min-width: 0;
  }
  .box a:hover .t,
  .box.ended a:hover .t {
    color: var(--color-primary);
  }
  .box small {
    font-size: 0.85rem;
    padding-left: 2px;
  }
  /* 일정 탭 경계선 — 목록(list.split)과 같은 2px 진한 선, 줄 사이 간격(10px) 가운데 */
  .box.split {
    border-top: 2px solid var(--color-ink);
    padding-top: 10px;
  }

  /* ── list: 쪽 목록(모바일 알림 탭·알림 창) — 줄마다 선, 넓으면 날짜가 오른쪽 ── */
  /* 줄 사이 선 — 목록(ul)에는 이 줄만 들어 있다 */
  .list:not(:first-child) {
    border-top: 1px solid var(--color-rule);
  }
  /* 일정 탭: 임박한 일정과 끝난 일정 사이 구분선 하나 — 줄 구분선과 확실히 다르게 섹션 제목 아래 선(.section-head)과 같은 2px 진한 선 */
  .list.split {
    border-top: 2px solid var(--color-ink);
  }
  .list button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 46px;
    padding: 8px 4px;
    border: 0;
    background: none;
    font: inherit;
    text-align: left;
    color: var(--color-ink);
    cursor: pointer;
  }
  .list button:hover .t {
    color: var(--color-primary);
  }
  .list.on button {
    background: var(--color-primary-bg);
  }
  .list.on .t {
    color: var(--color-primary);
  }
  .list .t {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    font-size: 1rem;
  }
  .list .tag {
    white-space: nowrap;
  }
  .list small {
    flex: none;
    font-size: 0.88rem;
  }
  /* 좁은 폭(모바일 소식 탭·좁은 팝업): 요일 붙은 날짜가 제목을 밀어내지 않게 날짜를 아랫줄로 (2026-11-27) — 컨테이너 = NewsList 의 ul */
  @container (max-width: 520px) {
    .list button {
      flex-wrap: wrap;
      row-gap: 2px;
    }
    .list .t {
      flex: 1 1 0;
    }
    .list small {
      flex-basis: 100%;
      padding-left: 2px;
    }
  }
</style>
