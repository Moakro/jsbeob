<script lang="ts">
  // 앨범 가로 줄 하나 = 피드 하나 — 제목·날짜 한 줄 + 그 피드 사진을 한 줄 가로 스크롤(정사각형, 사이 화면 픽셀 1개 머리카락 선(공용 .hairline), 줄 폭에 약 3장 반).
  // 사진이 줄 폭을 넘을 때만 양 끝에 ‹ ›(ImageViewer 와 같은 NavArrow) — 처음이면 ‹, 끝이면 › 를 숨기고, 누르면 한 화면 분량을 부드럽게 넘긴다.
  // 사진을 누르면 사진 크게 보기(ImageViewer 앨범 모드)로 그 사진부터, 같은 피드 안에서 넘긴다 (2026-12-06 오너)
  import { fmtPostDate } from "../../lib/api";
  import { openAlbumPhoto, type AlbumFeed } from "../../lib/image-view";
  import NavArrow from "../NavArrow.svelte";

  let { feed }: { feed: AlbumFeed } = $props();
  let track = $state<HTMLUListElement | null>(null);
  let canPrev = $state(false);
  let canNext = $state(false);

  function sync() {
    if (!track) return;
    canPrev = track.scrollLeft > 1;
    canNext = track.scrollLeft + track.clientWidth < track.scrollWidth - 1;
  }

  $effect(() => {
    if (!track) return;
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(track);
    return () => ro.disconnect();
  });

  /** 한 화면에 다 보이는 사진 수만큼 넘긴다(칸 경계에 맞춰) */
  function page(d: number) {
    if (!track) return;
    const first = track.firstElementChild as HTMLElement | null;
    const cell = first?.getBoundingClientRect().width || track.clientWidth;
    const n = Math.max(1, Math.floor(track.clientWidth / cell));
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({ left: d * n * cell, behavior: smooth ? "smooth" : "auto" });
  }
</script>

<section class="ar">
  <h3>
    <strong>{feed.title}</strong>
    <span>{fmtPostDate(feed.date)}</span>
  </h3>
  <div class="ar-row">
    <ul class="ar-track hairline" bind:this={track} onscroll={sync}>
      {#each feed.images as im, i (i)}
        <li>
          <button type="button" aria-label="사진 크게 보기" onclick={() => openAlbumPhoto(feed, i)}>
            <img src={im.url} alt="" loading="lazy" />
          </button>
        </li>
      {/each}
    </ul>
    {#if canPrev}<NavArrow dir="prev" label="이전 사진들" onclick={() => page(-1)} />{/if}
    {#if canNext}<NavArrow dir="next" label="다음 사진들" onclick={() => page(1)} />{/if}
  </div>
</section>

<style>
  h3 {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin: 0 0 6px;
    padding-inline: var(--ar-pad, 0);
    font-size: 0.95rem;
    line-height: 1.4;
  }
  h3 strong {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  h3 span {
    flex: none;
    font-size: 0.82rem;
    font-weight: 400;
    color: var(--color-muted);
  }
  /* 줄 폭의 기준 — 사진 칸 = 줄 폭 ÷ 3.5 (사이 선은 자리를 차지하지 않음) : 휴대폰·PC 모두 줄에 3장 반이 보인다 */
  .ar-row {
    position: relative;
    container-type: inline-size;
  }
  .ar-track {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    overflow-x: auto;
    overscroll-behavior-x: contain;
  }
  .ar-track li {
    flex: none;
    width: calc(100cqw / 3.5);
  }
  .ar-track button {
    display: block;
    width: 100%;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    overflow: hidden;
    background: var(--color-surface-2);
    cursor: pointer;
  }
  .ar-track img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
