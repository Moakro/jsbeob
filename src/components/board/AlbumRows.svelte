<script lang="ts">
  // 오리알터 앨범 — 사진이 있는 피드마다 가로 줄 하나(AlbumRow). 도생광장 '전체 보기' 앨범(PC 모달·휴대폰 앨범 탭)과
  // 오리알터 검색의 '사진' 옵션 결과가 같이 쓴다 — q·author 를 주면 그 조건의 사진 있는 피드만 (2026-12-06 오너).
  import { onMount } from "svelte";
  import { api } from "../../lib/api";
  import { albumFeeds, type AlbumFeed } from "../../lib/image-view";
  import AlbumRow from "./AlbumRow.svelte";

  let {
    q,
    author,
    empty = "아직 올라온 사진이 없습니다.",
  }: { q?: string[]; author?: string; empty?: string } = $props();

  const PAGE = 10;
  let feeds = $state<AlbumFeed[]>([]);
  let cursor: string | null = null;
  let done = $state(false);
  let loading = $state(false);
  let error = $state<string | null>(null);

  /** 사진 있는 피드를 PAGE 개 더 */
  async function more() {
    if (loading || done) return;
    loading = true;
    error = null;
    try {
      const r = await api.listPosts({
        board: "orialter",
        has_image: true,
        q,
        author,
        limit: PAGE,
        before: cursor ?? undefined,
      });
      feeds = [...feeds, ...albumFeeds(r.posts)];
      cursor = r.next;
      if (!r.next) done = true;
    } catch (e) {
      error = e instanceof Error ? e.message : "불러오지 못했습니다";
    } finally {
      loading = false;
    }
  }

  onMount(more);
</script>

{#if error && !feeds.length}
  <p class="state">{error}</p>
{:else if !feeds.length && done}
  <p class="state">{empty}</p>
{:else}
  <div class="ars">
    {#each feeds as f (f.id)}
      <AlbumRow feed={f} />
    {/each}
  </div>
  {#if !done && feeds.length}
    <button type="button" class="btn btn-ghost more" disabled={loading} onclick={more}
      >{loading ? "불러오는 중…" : "더보기"}</button
    >
  {/if}
{/if}

<style>
  .ars {
    display: grid;
    /* 긴 제목(nowrap)이 칸을 화면 밖으로 넓히지 않게 */
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }
  .more {
    display: flex;
    width: 100%;
    justify-content: center;
    margin-top: 10px;
  }
  .state {
    margin: 0;
    padding: 24px 0;
    text-align: center;
    color: var(--color-muted);
  }
</style>
