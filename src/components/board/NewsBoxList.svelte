<script lang="ts">
  // 도생광장(PC) 옆 알림 상자 목록(홈 상자는 탭이 없어 NewsRows.astro 그대로) — 줄은 NewsRow(variant "box", 알림 창·모바일 알림 탭 목록과 같은 줄 규칙, 2026-12-04).
  // 첫 화면은 서버가 그린 '전체'(news). 머리줄 탭(NewsBoxTabs)을 바꾸면 같은 개수로 그 탭 글을 불러온다(페이지 이동 없음).
  // 일정 탭: 임박한 일정 → 끝난 일정 경계에 구분선 하나(알림 창 목록과 같은 규칙) (2026-12-05 오너)
  import { onMount, untrack } from "svelte";
  import { ddayLabel, periodEnded } from "../../data/date-text";
  import { api, type PostSummary } from "../../lib/api";
  import { newsBox } from "../../lib/news-box.svelte";
  import type { NewsTab } from "./NewsList.svelte";
  import NewsRow from "./NewsRow.svelte";

  let { news, limit }: { news: PostSummary[]; limit: number } = $props();

  const cache: Partial<Record<NewsTab, PostSummary[]>> = { all: untrack(() => news) };
  let rows = $state<PostSummary[]>(untrack(() => news));
  let loading = $state(false);
  let root = $state<HTMLElement>();

  let seq = 0;
  async function load(k: NewsTab) {
    const my = ++seq;
    if (cache[k]) {
      rows = cache[k];
      loading = false;
      return;
    }
    loading = true;
    try {
      const r = await api.listPosts({ board: "news", limit, kind: k === "all" ? undefined : k });
      cache[k] = r.posts;
      if (my === seq) rows = r.posts;
    } catch {
      /* 앞 목록 그대로 */
    } finally {
      if (my === seq) loading = false;
    }
  }
  let first = true;
  $effect(() => {
    const k = newsBox.tab;
    if (first) {
      first = false;
      if (k === "all") return;
    }
    untrack(() => load(k));
  });

  const ended = $derived(rows.map((n) => !!n.period && periodEnded(n.period)));
  const splitAt = $derived.by(() => {
    if (newsBox.tab !== "schedule") return -1;
    const past = (i: number) => ended[i] && !rows[i].is_pinned;
    for (let i = 1; i < rows.length; i++) if (past(i) && !past(i - 1)) return i;
    return -1;
  });

  // 서버가 그린 첫 목록의 일정 배지(D-N·D-DAY·일정)와 끝난 일정 회색은 비회원 페이지 캐시(5분)·브라우저 캐시에 든 HTML 이
  // 자정을 넘겨도 맞게 화면에서 다시 센다 (2026-12-02, 옛 NewsRows 그대로)
  onMount(() => {
    for (const el of root?.querySelectorAll<HTMLElement>("[data-dday]") ?? []) {
      try {
        const p = JSON.parse(el.dataset.dday!);
        el.textContent = ddayLabel(p);
        el.closest("li")?.classList.toggle("ended", periodEnded(p));
      } catch {
        /* 서버가 그린 글자 그대로 */
      }
    }
  });
</script>

<div bind:this={root}>
  {#if rows.length}
    <ul class="news" class:dim={loading}>
      {#each rows as n, i (n.id)}
        <NewsRow {n} split={i === splitAt} />
      {/each}
    </ul>
  {:else if !loading}
    <p class="empty">아직 올라온 소식이 없습니다.</p>
  {/if}
</div>

<style>
  .news {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  .news.dim {
    opacity: 0.55;
  }
  .empty {
    margin: 0;
    padding: 14px 0 10px;
    color: var(--color-muted);
    font-size: 0.9rem;
  }
</style>
