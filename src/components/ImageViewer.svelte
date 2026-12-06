<script lang="ts">
  // 이미지 참조 블록 뷰어 — 본문의 .imgref-thumb 를 누르면 같은 블록([data-viewer])의 사진들을 크게 넘겨 본다.
  // 복원(2026-11-01): 배포본 클라이언트(_astro/ImageViewer.*.js) 기준.
  // 도생광장 사진 앨범(최근 사진 상자·앨범 목록·휴대폰 앨범 탭)도 이 뷰어로 원본 사진을 연다 — IMAGE_VIEW_EVENT (2026-12-06 오너).
  //  앨범 모드(album): 그 사진이 속한 글의 사진들만 ‹ › 로 넘기고(끝에서는 그쪽 화살표 숨김, 돌아가지 않음),
  //  사진 아래에 반투명 바로 글 제목·날짜(여러 장이면 순번 '2/5' 도 바 안)를 겹친다.
  //  위쪽 순번·키보드 ←/→·출처 단추는 없고, 닫기 단추로 focus 를 옮기지 않는다.
  import { onMount, tick } from "svelte";
  import { confirmNavigate } from "../lib/confirm";
  import { IMAGE_VIEW_EVENT, type ImageViewDetail } from "../lib/image-view";
  import { fmtPostDate } from "../lib/api";
  import { holdModal } from "./ModalFrame.svelte";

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
  const hasPrev = $derived(!!data && data.images.length > 1 && (!album || index > 0));
  const hasNext = $derived(!!data && data.images.length > 1 && (!album || index < data.images.length - 1));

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
    index = data.album ? Math.min(Math.max(0, index + d), n - 1) : (index + d + n) % n;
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

{#if data && current}
  <div class="iv" role="dialog" aria-modal="true" aria-label="이미지 보기">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="iv-scrim" role="presentation" onclick={close}></div>
    <div class="iv-box">
      <header>
        {#if !album}<span class="iv-count">{index + 1} / {data.images.length}</span>{/if}
        <button type="button" class="iv-x" aria-label="닫기" bind:this={closeBtn} onclick={close}>✕</button>
      </header>
      <div class="iv-stage">
        {#if hasPrev}
          <button type="button" class="iv-nav prev" aria-label="이전 사진" onclick={() => step(-1)}>‹</button>
        {/if}
        {#if album}
          <div class="iv-photo">
            <img src={current.url} alt="" width={current.width || undefined} height={current.height || undefined} />
            {#if album.title || album.date || data.images.length > 1}
              <div class="iv-bar">
                <strong>{album.title}</strong>
                {#if album.date}<span>{fmtPostDate(album.date)}</span>{/if}
                {#if data.images.length > 1}<span class="iv-bar-n">{index + 1}/{data.images.length}</span>{/if}
              </div>
            {/if}
          </div>
        {:else}
          <img
            src={current.url}
            alt={current.caption}
            width={current.width || undefined}
            height={current.height || undefined}
          />
        {/if}
        {#if hasNext}
          <button type="button" class="iv-nav next" aria-label="다음 사진" onclick={() => step(1)}>›</button>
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
  /* 앨범 모드: 사진 크기만 한 틀에 바를 겹친다(바 때문에 사진 아래 여백을 만들지 않음) */
  .iv-photo {
    position: relative;
    max-width: 100%;
    line-height: 0;
  }
  .iv-photo img {
    display: block;
    max-width: calc(100vw - 32px);
  }
  .iv-bar {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: baseline;
    gap: 10px;
    padding: 10px 14px;
    line-height: 1.4;
    background: #000000a6;
    color: #fff;
    border-radius: 0 0 var(--radius-sm) var(--radius-sm);
  }
  .iv-bar strong {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .iv-bar span {
    flex: none;
    font-size: 0.85rem;
    opacity: 0.85;
  }
  .iv-bar-n {
    font-variant-numeric: tabular-nums;
  }
  .iv-nav {
    position: absolute;
    z-index: 1;
    top: 50%;
    transform: translateY(-50%);
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 0;
    background: #ffffff2e;
    color: #fff;
    font-size: 1.6rem;
    cursor: pointer;
  }
  .iv-nav.prev {
    left: 6px;
  }
  .iv-nav.next {
    right: 6px;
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
