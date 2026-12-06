<script lang="ts">
  // 영상 미리보기 모달 — 페이지 어디서든 [data-video-id] 요소를 누르면 유튜브 영상을 바로 띄운다.
  // 복원(2026-11-01): 배포본 클라이언트(_astro/VideoPreview.*.js) 기준.
  import { onMount, tick } from "svelte";
  import { holdModal } from "./ModalFrame.svelte";

  let video = $state<{ id: string; title: string; date: string } | null>(null);
  let closeBtn = $state<HTMLButtonElement | null>(null);
  let opener: HTMLElement | null = null;
  // 모달 스택에 올린다 — 도생광장 글 창(ModalFrame) 위에서 열면 Esc 는 이 모달만 닫는다 (2026-12-06)
  let hold: ReturnType<typeof holdModal> | null = null;
  let frameEl = $state<HTMLIFrameElement | null>(null);

  // 유튜브 자막(CC) 기본 끄기 (2026-12-06 오너) — 채널·시청자 설정으로 켜져 나오는 자막은 주소 매개변수
  // (cc_load_policy=0)만으로는 안 꺼질 때가 있어, IFrame Player API 로 처음 재생될 때 자막 모듈을 한 번 내린다.
  // 그 뒤 보는 사람이 플레이어의 자막 버튼으로 켜는 것은 그대로 된다.
  type YTPlayer = { unloadModule(m: string): void; setOption(m: string, k: string, v: unknown): void };
  type YTNs = { Player: new (el: HTMLIFrameElement, o: object) => YTPlayer; PlayerState: { PLAYING: number } };
  let ytApi: Promise<YTNs> | null = null;
  function loadYT(): Promise<YTNs> {
    const w = window as unknown as { YT?: YTNs; onYouTubeIframeAPIReady?: () => void };
    if (w.YT?.Player) return Promise.resolve(w.YT);
    ytApi ??= new Promise((resolve, reject) => {
      const prev = w.onYouTubeIframeAPIReady;
      w.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(w.YT!);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.onerror = () => {
        ytApi = null;
        reject(new Error("iframe_api"));
      };
      document.head.append(s);
    });
    return ytApi;
  }
  async function captionsOff(frame: HTMLIFrameElement) {
    let YT: YTNs;
    try {
      YT = await loadYT();
    } catch {
      return; // API 를 못 받아도 영상은 그대로 나온다
    }
    if (frameEl !== frame) return; // 그 사이 닫았거나 다른 영상
    let done = false;
    const off = (p: YTPlayer) => {
      try {
        p.unloadModule("captions");
        p.setOption("captions", "track", {});
      } catch {}
    };
    new YT.Player(frame, {
      events: {
        onReady: (e: { target: YTPlayer }) => off(e.target),
        onStateChange: (e: { target: YTPlayer; data: number }) => {
          if (done || e.data !== YT.PlayerState.PLAYING) return;
          done = true;
          off(e.target);
        },
      },
    });
  }

  async function openVideo(id: string, title: string, date: string, from: HTMLElement) {
    opener = from;
    video = { id, title, date };
    hold ??= holdModal();
    document.documentElement.style.overflow = "hidden";
    await tick();
    closeBtn?.focus();
    if (frameEl) captionsOff(frameEl);
  }

  function close() {
    if (!video) return;
    video = null;
    hold?.release();
    hold = null;
    document.documentElement.style.overflow = "";
    opener?.focus();
  }

  onMount(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const el = (e.target as Element | null)?.closest?.("[data-video-id]") as HTMLElement | null;
      const id = el?.dataset.videoId ?? "";
      if (!el || !/^[\w-]{11}$/.test(id)) return;
      e.preventDefault();
      openVideo(id, el.dataset.videoTitle ?? "", el.dataset.videoDate ?? "", el);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && video && hold?.isTop()) {
        e.preventDefault();
        // 아래 글 창(ModalFrame, window 에서 받음)까지 닫히지 않게 — 닫고 나면 그 창이 맨 위가 되므로
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      if (video) close();
    };
  });
</script>

{#if video}
  <div class="vp" role="dialog" aria-modal="true" aria-label={`영상 미리보기: ${video.title}`}>
    <button type="button" class="vp-dim" tabindex="-1" aria-label="닫기" onclick={close}></button>
    <div class="vp-box">
      <div class="vp-frame">
        <iframe
          bind:this={frameEl}
          src={`https://www.youtube.com/embed/${video.id}?autoplay=1&rel=0&playsinline=1&cc_load_policy=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`}
          title={video.title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowfullscreen
          referrerpolicy="strict-origin-when-cross-origin"
        ></iframe>
      </div>
      <div class="vp-info">
        <div class="vp-text">
          <strong>{video.title}</strong>
          {#if video.date}<small>{video.date}</small>{/if}
        </div>
        <div class="vp-actions">
          <a class="vp-go" href={`/media/${video.id}/`}>영상 페이지로 →</a>
          <a class="vp-yt" href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noopener"
            >유튜브에서 보기 ↗</a
          >
        </div>
      </div>
    </div>
    <button
      type="button"
      class="vp-close"
      aria-label="미리보기 닫기"
      title="닫기"
      bind:this={closeBtn}
      onclick={close}
    >
      <svg viewBox="0 -960 960 960" aria-hidden="true"
        ><path
          d="m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z"
        ></path></svg
      >
    </button>
  </div>
{/if}

<style>
  .vp {
    position: fixed;
    inset: 0;
    z-index: 120;
    display: grid;
    place-items: center;
    padding: 24px 24px 110px;
  }
  .vp-dim {
    position: absolute;
    inset: 0;
    border: 0;
    padding: 0;
    background: #0e0a08d1;
    cursor: default;
  }
  .vp-box {
    position: relative;
    width: min(1100px, 100%, calc((100dvh - 250px) * 16 / 9));
    min-width: min(100%, 320px);
    animation: vp-in 0.18s ease-out;
  }
  @keyframes vp-in {
    from {
      transform: translateY(10px);
      opacity: 0;
    }
  }
  .vp-frame {
    position: relative;
    aspect-ratio: 16 / 9;
    border-radius: var(--radius-md);
    overflow: hidden;
    background: #000;
    box-shadow: 0 24px 60px #00000080;
  }
  .vp-frame iframe {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
  }
  .vp-info {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
    margin-top: 12px;
    color: #fff;
  }
  .vp-text {
    display: grid;
    gap: 2px;
    min-width: 0;
  }
  .vp-text strong {
    font-size: 1.05rem;
    line-height: 1.4;
  }
  .vp-text small {
    color: #ffffffa6;
  }
  .vp-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .vp-actions a {
    display: inline-flex;
    align-items: center;
    height: 38px;
    padding: 0 16px;
    border-radius: var(--radius-md);
    font-weight: 600;
    font-size: 0.9rem;
    text-decoration: none;
    white-space: nowrap;
  }
  .vp-go {
    background: #fff;
    color: #1b1714;
  }
  .vp-yt {
    border: 1px solid rgba(255, 255, 255, 0.45);
    color: #fff;
  }
  .vp-actions a:hover {
    filter: brightness(0.92);
  }
  .vp-close {
    position: absolute;
    left: 50%;
    bottom: 28px;
    transform: translate(-50%);
    width: 58px;
    height: 58px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 1px solid rgba(255, 255, 255, 0.28);
    border-radius: 50%;
    background: #0e0b099e;
    -webkit-backdrop-filter: blur(14px);
    backdrop-filter: blur(14px);
    color: #fff;
    cursor: pointer;
    box-shadow: 0 10px 28px #0006;
  }
  .vp-close svg {
    width: 28px;
    height: 28px;
    fill: currentColor;
  }
  .vp-close:focus-visible {
    outline: 2px solid #f5c84c;
    outline-offset: 3px;
  }
  /* 휴대폰 세로 — 영상은 화면 폭 끝까지(좌우 여백 0), 제목·버튼 줄만 12px 안쪽 (2026-12-06 오너) */
  @media (max-width: 760px) {
    .vp {
      padding: 12px 0 110px;
    }
    .vp-box {
      width: 100%;
    }
    .vp-frame {
      border-radius: 0;
    }
    .vp-info {
      padding: 0 12px;
    }
  }
  /* 휴대폰 가로 — 16:9 를 지키며 화면에 들어가는 최대 크기. 제목·버튼 줄은 숨기고
     닫기는 오른쪽 구석(영상 밖)에. 오른쪽에 닫기 자리(56px)만 남기고 그 안에서 가운데 정렬 */
  @media (orientation: landscape) and (max-height: 520px) {
    .vp {
      place-items: center;
      padding: 0 calc(56px + env(safe-area-inset-right)) 0 env(safe-area-inset-left);
      background: #000;
    }
    .vp-dim {
      background: #000;
    }
    .vp-box {
      width: min(100%, 100dvh * 16 / 9);
      min-width: 0;
    }
    .vp-frame {
      border-radius: 0;
      box-shadow: none;
    }
    .vp-info {
      display: none;
    }
    .vp-close {
      left: auto;
      right: calc(4px + env(safe-area-inset-right));
      top: 8px;
      bottom: auto;
      transform: none;
      width: 48px;
      height: 48px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .vp-box {
      animation: none;
    }
  }
</style>
