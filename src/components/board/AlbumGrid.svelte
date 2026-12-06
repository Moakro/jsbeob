<script lang="ts">
  // 오리알터 앨범 — 사진이 있는 글의 사진을 격자로. 누르면 그 사진 원본을 사진 크게 보기(ImageViewer 앨범 모드)로 연다 —
  // 같은 글의 사진들만 ‹ › 로 넘기고 아래 바에 글 제목·날짜 (2026-12-06 오너: 글 모달 대신 원본 사진).
  // 복원(2026-11-01): 배포본 SSR(CommunityHome 청크)·클라이언트(_astro/AlbumGrid.*.js) 기준.
  import { onMount } from "svelte";
  import { api } from "../../lib/api";
  import { albumPhotos, openAlbumPhoto, type AlbumPhoto } from "../../lib/image-view";

  const PAGE = 30;
  let photos = $state<AlbumPhoto[]>([]);
  let cursor: string | null = null;
  let done = $state(false);
  let loading = $state(false);

  /** 사진을 PAGE 장 더 모은다(글 20개씩 불러와 사진만 뽑는다). */
  async function more() {
    if (loading || done) return;
    loading = true;
    try {
      const want = photos.length + PAGE;
      const next = [...photos];
      while (next.length < want && !done) {
        const r = await api.listPosts({
          board: "orialter",
          has_image: true,
          limit: 20,
          before: cursor ?? undefined,
        });
        next.push(...albumPhotos(r.posts));
        cursor = r.next;
        if (!r.next) done = true;
      }
      photos = next;
    } finally {
      loading = false;
    }
  }

  onMount(more);

</script>

{#if !photos.length && done}
  <p class="state">아직 올라온 사진이 없습니다.</p>
{:else}
  <ul class="ag">
    {#each photos as ph (ph.key)}
      <li>
        <button type="button" aria-label="사진 크게 보기" onclick={() => openAlbumPhoto(ph)}>
          <img src={ph.url} alt="" loading="lazy" />
        </button>
      </li>
    {/each}
  </ul>
  {#if !done}
    <button type="button" class="btn btn-ghost more" disabled={loading} onclick={more}
      >{loading ? "불러오는 중…" : "더보기"}</button
    >
  {/if}
{/if}

<style>
  .ag {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1px;
  }
  .ag button {
    display: block;
    width: 100%;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    overflow: hidden;
    background: var(--color-surface-2);
    cursor: pointer;
  }
  .ag img {
    width: 100%;
    height: 100%;
    object-fit: cover;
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
  @media (min-width: 761px) {
    .ag {
      grid-template-columns: repeat(4, 1fr);
    }
  }
</style>
