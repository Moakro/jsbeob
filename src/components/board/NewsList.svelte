<script lang="ts" module>
  export type NewsTab = "all" | "schedule" | "news";
</script>

<script lang="ts">
  import { LEVEL } from "../../data/levels";
  import { ddayLabel, periodEnded } from "../../data/date-text";
  // 소식 목록(쪽 번호) — 공지(고정)·일정 표시. 고르면 onpick(id).
  // 복원(2026-11-01): 배포본 SSR(NewsRows 청크)·클라이언트(_astro/NewsList.*.js) 기준.
  import { onMount, untrack } from "svelte";
  import SubTabs from "../content/SubTabs.svelte";
  import { api, boardBase, fmtPeriodFull, fmtPostDate, type MeUser, type PostSummary } from "../../lib/api";
  import { TURNSTILE_SITE_KEY } from "../../lib/turnstile";

  let {
    current = null,
    onpick,
    size = 10,
    showWrite = true,
    inquiry = false,
    tab = "all",
    ontab,
    initial = null,
  }: {
    current?: string | null;
    /** kind: 고른 글의 탭(일정 글 → schedule, 나머지 → news) */
    onpick: (id: string, kind: NewsTab) => void;
    size?: number;
    showWrite?: boolean;
    /** 목록 위 오른쪽 '문의하기' — 소식 글 보기(NewsModal)에서만 (2026-11-29) */
    inquiry?: boolean;
    /** 알림 목록 탭 — null 이면 아직 정하지 않아 목록을 그리지 않는다(글을 읽고 그 글의 탭을 고를 때까지) (2026-12-02) */
    tab?: NewsTab | null;
    /** 있으면 목록 위에 탭 '전체 / 일정 / 소식'(알림 모달에서만) */
    ontab?: (t: NewsTab) => void;
    /** 서버가 미리 넣은 첫 쪽('전체' 1쪽) — 있으면 처음부터 목록을 그리고, 화면에서는 같은 쪽을 조용히 다시 읽는다.
     *  소식 글 주소로 들어와 좁은 화면 첫 칸이 '소식' 탭일 때 목록이 늦게 들어와 바닥글이 밀리지 않게(CLS) (2026-12-03) */
    initial?: { posts: PostSummary[]; page: number; pages: number } | null;
  } = $props();
  const TABS: { value: NewsTab; label: string }[] = [
    { value: "all", label: "전체" },
    { value: "schedule", label: "일정" },
    { value: "news", label: "소식" },
  ];

  let rows = $state<PostSummary[]>(untrack(() => initial?.posts ?? []));
  let page = $state(untrack(() => initial?.page ?? 1));
  let pages = $state(untrack(() => initial?.pages ?? 1));
  let loading = $state(untrack(() => !initial));
  /** 첫 읽기를 조용히(흐리게 하지 않고, 실패해도 서버 목록을 그대로) — 서버 첫 쪽이 있을 때 */
  let quietFirst = untrack(() => !!initial && tab === "all");
  let error = $state<string | null>(null);
  let me = $state<MeUser | null>(null);

  // 탭을 빨리 바꿀 때 늦게 온 앞 탭 응답이 덮어쓰지 않게
  let seq = 0;
  async function load(p: number, quiet = false) {
    const k = tab;
    if (!k) return;
    const my = ++seq;
    if (!quiet) loading = true;
    error = null;
    try {
      const r = await api.listPosts({ board: "news", page: p, limit: size, with_hidden: true, kind: k === "all" ? undefined : k });
      if (my !== seq) return;
      rows = r.posts;
      page = r.page ?? p;
      pages = r.pages ?? 1;
    } catch (e) {
      if (my === seq && !quiet) error = e instanceof Error ? e.message : "불러오지 못했습니다";
    } finally {
      if (my === seq) loading = false;
    }
  }

  // 탭이 정해지거나 바뀌면 첫 쪽부터 — 같은 탭이면 다시 읽지 않는다(목록에서 글을 골라도 쪽 그대로)
  $effect(() => {
    if (tab)
      untrack(() => {
        const q = quietFirst;
        quietFirst = false;
        load(1, q);
      });
  });

  onMount(() => {
    api
      .me()
      .then((r) => (me = r.user))
      .catch(() => {});
  });

  // 첫 화면 문의 상자(HelpBox)와 같은 주소 규칙 — 비회원도 바로 글쓰기(Turnstile 키가 있을 때)
  const helpWrite = `${boardBase("help")}/write/`;
  const inquiryHref = $derived(
    me || TURNSTILE_SITE_KEY ? helpWrite : `/login/?next=${encodeURIComponent(helpWrite)}`,
  );
  const adminWrite = $derived(showWrite && (me?.level ?? 0) >= LEVEL.ADMIN);

  // 끝난 일정(배지 '일정'과 같은 기준, 브라우저의 한국 날짜) — 회색 (2026-12-02 오너)
  const ended = $derived(rows.map((n) => !!n.period && periodEnded(n.period)));
  // 일정 탭: 임박한 일정 → 끝난 일정으로 바뀌는 자리에 구분선 하나. 경계가 쪽 맨 위면 없음 (2026-12-02 오너)
  const splitAt = $derived.by(() => {
    if (tab !== "schedule") return -1;
    const past = (i: number) => ended[i] && !rows[i].is_pinned;
    for (let i = 1; i < rows.length; i++) if (past(i) && !past(i - 1)) return i;
    return -1;
  });

  /** 현재 쪽 주변 최대 5쪽 */
  const nums = $derived.by(() => {
    const from = Math.max(1, Math.min(page - 2, pages - 4));
    const to = Math.min(pages, from + 4);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
</script>

<div class="nl">
  {#if ontab || adminWrite || inquiry}
    <div class="nl-top">
      {#if ontab}
        <SubTabs
          label="알림 종류"
          items={TABS.map((t) => ({ label: t.label, href: "#", value: t.value, on: t.value === tab }))}
          onselect={(t) => t.value !== tab && ontab(t.value as NewsTab)}
        />
      {/if}
      {#if adminWrite || inquiry}
        <div class="nl-tools">
          {#if adminWrite}<a class="btn btn-ghost sm" class:lead={inquiry} href="/community/news/write/">＋ 소식 쓰기</a>{/if}
          {#if inquiry}<a class="btn btn-ghost" href={inquiryHref}>문의하기</a>{/if}
        </div>
      {/if}
    </div>
  {/if}
  {#if error}
    <p class="state err">{error}</p>
  {:else if !loading && !rows.length}
    <p class="state">아직 올라온 소식이 없습니다.</p>
  {:else}
    <ul class:dim={loading}>
      {#each rows as n, i (n.id)}
        <li class:on={n.id === current} class:is-hidden={n.is_hidden} class:ended={ended[i]} class:split={i === splitAt}>
          <button
            type="button"
            aria-current={n.id === current ? "true" : undefined}
            onclick={() => onpick(n.id, n.period ? "schedule" : "news")}
          >
            {#if n.is_pinned}<span class="tag notice">공지</span>{/if}
            {#if n.period}<span class="tag sched">{ddayLabel(n.period)}</span>{/if}
            {#if !n.is_pinned && !n.period}<span class="tag">소식</span>{/if}
            {#if n.is_hidden}<span class="hidden-tag">{n.is_pending ? "대기" : "숨겨짐"}</span>{/if}
            <span class="t">{n.title}</span>
            {#if n.period}
              <small class="period">{fmtPeriodFull(n.period)}</small>
            {:else}
              <small>{fmtPostDate(n.created_at)}</small>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
    {#if pages > 1}
      <nav class="pg" aria-label="소식 쪽">
        <button
          type="button"
          aria-label="이전 쪽"
          disabled={page <= 1 || loading}
          onclick={() => load(page - 1)}>‹</button
        >
        {#each nums as n}
          <button
            type="button"
            class:on={n === page}
            aria-current={n === page ? "page" : undefined}
            disabled={loading}
            onclick={() => load(n)}>{n}</button
          >
        {/each}
        <button
          type="button"
          aria-label="다음 쪽"
          disabled={page >= pages || loading}
          onclick={() => load(page + 1)}>›</button
        >
      </nav>
    {/if}
  {/if}
</div>

<style>
  /* 맨 위 줄: 탭(왼쪽) + 쓰기·문의 도구(오른쪽). 좁으면 도구가 아랫줄로 (2026-12-02) */
  .nl-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 6px;
  }
  /* 탭 줄의 모바일 바깥 여백(페이지 gutter 기준)은 모달 안에서는 쓰지 않는다 */
  .nl-top :global(.subtabs) {
    margin-inline: 0;
    padding-inline: 0;
  }
  .nl-tools {
    display: flex;
    flex: 1 1 auto;
    justify-content: flex-end;
    align-items: center;
    gap: 8px;
  }
  /* 글 보기 도구 줄: '＋ 소식 쓰기'는 왼쪽 끝, '문의하기'는 오른쪽 (2026-11-29) */
  .lead {
    margin-right: auto;
  }
  .sm {
    padding: 5px 12px;
    font-size: 0.85rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    container-type: inline-size;
  }
  ul.dim {
    opacity: 0.55;
  }
  li + li {
    border-top: 1px solid var(--color-rule);
  }
  /* 일정 탭: 임박한 일정과 끝난 일정 사이 구분선 하나 — 줄 구분선과 확실히 다르게 섹션 제목 아래 선(.section-head)과 같은 2px 진한 선 */
  li.split {
    border-top: 2px solid var(--color-ink);
  }
  li button {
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
  li button:hover .t {
    color: var(--color-primary);
  }
  li.on button {
    background: var(--color-primary-bg);
  }
  li.on .t {
    color: var(--color-primary);
  }
  .t {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
    font-size: 1rem;
  }
  /* 배지: 메인 '공지·일정·소식'(NewsRows)과 같은 모양 — 둥근 테두리형, 바탕 없음 (2026-11-16) */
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
    white-space: nowrap;
  }
  .sched {
    color: var(--color-secondary);
  }
  small {
    flex: none;
    color: var(--color-muted);
    font-size: 0.88rem;
  }
  small.period {
    color: var(--color-secondary);
    font-weight: 700;
  }
  /* 끝난 일정 — 배지·제목·날짜를 흐린 글자색으로 (2026-12-02 오너) */
  li.ended .sched,
  li.ended:not(.on) .t,
  li.ended small.period {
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
  .state {
    margin: 0;
    padding: 20px 0;
    color: var(--color-muted);
    text-align: center;
  }
  .state.err {
    color: var(--color-primary);
  }
  .pg {
    display: flex;
    justify-content: center;
    gap: 4px;
    padding: 12px 0 4px;
  }
  .pg button {
    min-width: 32px;
    height: 32px;
    padding: 0 6px;
    border: 1px solid transparent;
    border-radius: var(--radius-md);
    background: none;
    font: inherit;
    font-size: 0.9rem;
    color: var(--color-fg);
    cursor: pointer;
  }
  .pg button:hover:not(:disabled) {
    border-color: var(--color-rule);
  }
  .pg button.on {
    border-color: var(--color-ink);
    font-weight: 700;
  }
  .pg button:disabled:not(.on) {
    color: var(--color-faint);
    cursor: default;
  }
  /* 좁은 폭(모바일 소식 탭·좁은 팝업): 요일 붙은 날짜가 제목을 밀어내지 않게 날짜를 아랫줄로 (2026-11-27) */
  @container (max-width: 520px) {
    li button {
      flex-wrap: wrap;
      row-gap: 2px;
    }
    .t {
      flex: 1 1 0;
    }
    small {
      flex-basis: 100%;
      padding-left: 2px;
    }
  }
</style>
