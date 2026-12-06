<script lang="ts">
  // 이미지 참조 블록 뷰어 — 본문의 .imgref-thumb 를 누르면 같은 블록([data-viewer])의 사진들을 크게 넘겨 본다.
  // 복원(2026-11-01): 배포본 클라이언트(_astro/ImageViewer.*.js) 기준.
  // 도생광장 사진 앨범(최근 사진 상자·앨범 목록·휴대폰 앨범 탭)도 이 뷰어로 원본 사진을 연다 — IMAGE_VIEW_EVENT (2026-12-06 오너).
  //  앨범 모드(album, 2026-12-06 오너 '세로 쌓기'): 같은 어두운 전체 화면에 그 피드 사진들을 원본으로 위에서부터 세로로 쌓는다.
  //  맨 위에 피드 제목·날짜 한 줄, 사진 사이 1px(앨범 줄과 같은 값), 누른 사진이 화면 위쪽에 오게 스크롤된 채 열린다.
  //  사진은 화면 폭에 맞추고 PC 는 가운데 한 줄(최대 720px). 닫기 X 는 화면에 고정. ‹ ›·순번·키보드 ←/→·출처 단추는 없고,
  //  닫기 단추로 focus 를 옮기지 않으며 주소·history 는 건드리지 않는다. 안의 스크롤만 움직이고 뒤 화면은 잠근다(holdModal).
  import { onMount, tick } from "svelte";
  import { confirmNavigate } from "../lib/confirm";
  import { IMAGE_VIEW_EVENT, type ImageViewDetail } from "../lib/image-view";
  import { fmtPostDate } from "../lib/api";
  import { holdModal } from "./ModalFrame.svelte";
  import NavArrow from "./NavArrow.svelte";

  interface ViewerData {
    images: { url: string; caption?: string; width?: number; height?: number }[];
    caption?: string;
    source?: { href: string; label: string; title?: string };
    album?: { title: string; date: string };
  }

  let data = $state<ViewerData | null>(null);
  let index = $state(0);
  let closeBtn = $state<HTMLButtonElement | null>(null);
  let opener: HTMLElement | null = null;

  const current = $derived(data ? data.images[index] : null);
  const album = $derived(data?.album ?? null);
  const many = $derived(!!data && data.images.length > 1);
  /** 앨범 모드의 세로 스크롤 틀 — 연 직후 누른 사진으로 맞추고, 위쪽 사진이 늦게 크기를 알리면 사용자가 움직이기 전까지 다시 맞춘다 */
  let scroller = $state<HTMLDivElement | null>(null);
  let moved = false;
  function align() {
    if (!scroller || moved) return;
    const el = scroller.querySelector<HTMLElement>(`[data-i="${index}"]`);
    scroller.scrollTop = index > 0 && el ? el.offsetTop : 0;
  }

  // 열려 있는 동안 공용 모달 스택에 올린다 — 다른 모달과 같은 스크롤 잠금, 앨범 모달 위에서 Esc 는 이 뷰어만 닫는다
  let hold: ReturnType<typeof holdModal> | null = null;
  $effect(() => {
    if (!data) return;
    hold = holdModal();
    return () => {
      hold?.release();
      hold = null;
    };
  });

  function close() {
    data = null;
    opener?.focus?.();
  }

  function step(d: number) {
    if (!data) return;
    const n = data.images.length;
    index = (index + d + n) % n;
  }

  onMount(() => {
    const onClick = (e: MouseEvent) => {
      const thumb = (e.target as Element | null)?.closest?.(".imgref-thumb") as HTMLElement | null;
      if (!thumb) return;
      const holder = thumb.closest("[data-viewer]") as HTMLElement | null;
      if (!holder) return;
      e.preventDefault();
      try {
        data = JSON.parse(holder.dataset.viewer || "null");
        index = Number(thumb.dataset.viewerIndex) || 0;
        opener = thumb;
        tick().then(() => closeBtn?.focus());
      } catch {
        data = null;
      }
    };
    const onView = (e: Event) => {
      const d = (e as CustomEvent<ImageViewDetail>).detail;
      if (!d?.images?.length) return;
      opener = null;
      index = Math.min(Math.max(0, d.index ?? 0), d.images.length - 1);
      data = { images: d.images, album: { title: d.title ?? "", date: d.date ?? "" } };
      moved = false;
      tick().then(align);
    };
    const onKey = (e: KeyboardEvent) => {
      if (!data || (hold && !hold.isTop())) return;
      if (e.key === "Escape") {
        // 뒤의 앨범 모달(ModalFrame, window 에서 받음)까지 닫히지 않게 여기서 멈춘다 — 닫는 사이 스택이 먼저 내려가므로
        e.stopPropagation();
        close();
      } else if (data.album) return;
      else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener(IMAGE_VIEW_EVENT, onView);
    return () => {
      window.removeEventListener(IMAGE_VIEW_EVENT, onView);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  });
</script>

{#if data && album}
  <div class="iv iv-album" role="dialog" aria-modal="true" aria-label="사진 보기">
    <div class="iv-scrim" role="presentation"></div>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div
      class="iv-scroll"
      bind:this={scroller}
      onclick={(e) => e.target === e.currentTarget && close()}
      onwheel={() => (moved = true)}
      ontouchstart={() => (moved = true)}
    >
      <div class="iv-col">
        {#if album.title || album.date}
          <p class="iv-head">
            <strong>{album.title}</strong>
            {#if album.date}<span>{fmtPostDate(album.date)}</span>{/if}
          </p>
        {/if}
        {#each data.images as im, i (i)}
          <img
            data-i={i}
            src={im.url}
            alt=""
            width={im.width || undefined}
            height={im.height || undefined}
            onload={i < index ? align : undefined}
          />
        {/each}
      </div>
    </div>
    <button type="button" class="iv-x iv-x-fix" aria-label="닫기" onclick={close}>✕</button>
  </div>
{:else if data && current}
  <div class="iv" role="dialog" aria-modal="true" aria-label="이미지 보기">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="iv-scrim" role="presentation" onclick={close}></div>
    <div class="iv-box">
      <header>
        <span class="iv-count">{index + 1} / {data.images.length}</span>
        <button type="button" class="iv-x" aria-label="닫기" bind:this={closeBtn} onclick={close}>✕</button>
      </header>
      <div class="iv-stage">
        {#if many}
          <NavArrow dir="prev" label="이전 사진" onclick={() => step(-1)} />
        {/if}
        <img
          src={current.url}
          alt={current.caption}
          width={current.width || undefined}
          height={current.height || undefined}
        />
        {#if many}
          <NavArrow dir="next" label="다음 사진" onclick={() => step(1)} />
        {/if}
      </div>
      {#if current.caption || data.caption || data.source}
      <footer>
        {#if current.caption}<p class="iv-cap">{current.caption}</p>{/if}
        {#if data.caption}<p class="iv-sub">{data.caption}</p>{/if}
        {#if data.source}
        <button
          type="button"
          class="iv-src"
          onclick={() => confirmNavigate(data!.source!.href, data!.source!.title)}
        >
          <span class="iv-label">{data.source.label}</span>
          {data.source.title ?? ""} — 원본 페이지로 이동 →
        </button>
        {/if}
      </footer>
      {/if}
    </div>
  </div>
{/if}

<style>
  .iv {
    position: fixed;
    inset: 0;
    z-index: 120;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  .iv-scrim {
    position: absolute;
    inset: 0;
    background: #0c0908d1;
  }
  .iv-box {
    position: relative;
    width: min(1100px, 100%);
    max-height: 100%;
    display: flex;
    flex-direction: column;
    color: #f4ede2;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 4px 0 8px;
  }
  .iv-count {
    font-size: 0.85rem;
    opacity: 0.8;
  }
  .iv-x {
    margin-left: auto;
    border: 0;
    background: none;
    color: inherit;
    font-size: 1.4rem;
    cursor: pointer;
  }
  .iv-stage {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 0;
  }
  .iv-stage img {
    max-width: 100%;
    max-height: 72vh;
    width: auto;
    height: auto;
    object-fit: contain;
    border-radius: var(--radius-sm);
  }
  /* 앨범 모드(세로 쌓기): 안쪽 틀만 세로로 스크롤, 가운데 한 줄 */
  .iv-album {
    display: block;
    padding: 0;
  }
  .iv-scroll {
    position: absolute;
    inset: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .iv-col {
    display: grid;
    gap: 1px;
    width: min(720px, 100%);
    margin: 0 auto;
    color: #f4ede2;
  }
  .iv-head {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin: 0;
    padding: 14px 60px 10px 16px;
    line-height: 1.4;
  }
  .iv-head strong {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .iv-head span {
    flex: none;
    font-size: 0.85rem;
    opacity: 0.85;
  }
  .iv-col img {
    display: block;
    width: 100%;
    height: auto;
  }
  /* 닫기 — 화면에 고정(사진 위에서도 보이게 어두운 원) */
  .iv-x-fix {
    position: fixed;
    z-index: 2;
    top: 8px;
    right: 8px;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: #0000008c;
    color: #fff;
    font-size: 1.1rem;
  }
  footer {
    padding-top: 10px;
    display: grid;
    gap: 6px;
  }
  .iv-cap {
    margin: 0;
    font-weight: 600;
  }
  .iv-sub {
    margin: 0;
    font-size: 0.88rem;
    opacity: 0.85;
  }
  .iv-src {
    justify-self: start;
    display: inline-flex;
    gap: 8px;
    align-items: center;
    border: 1px solid rgba(255, 255, 255, 0.35);
    background: none;
    color: inherit;
    border-radius: 999px;
    padding: 6px 14px;
    cursor: pointer;
    font: inherit;
    font-size: 0.88rem;
  }
  .iv-label {
    font-size: 0.72rem;
    padding: 1px 7px;
    border-radius: 999px;
    background: #fff3;
  }
</style>
