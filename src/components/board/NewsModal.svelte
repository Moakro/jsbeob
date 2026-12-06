<script lang="ts">
  import { MQ } from "../../lib/breakpoints";
  import { LEVEL } from "../../data/levels";
  import { ddayLabel } from "../../data/date-text";
  // 알림 모달(2026-12-02 '소식'에서 이름 바꿈) — 'jb:news-open' 이벤트로 열고, 글 + 소식 목록을 함께 보인다. syncUrl 이면 주소를 글 주소로 바꾼다.
  // 복원(2026-11-01): 배포본 SSR(NewsRows 청크)·클라이언트(_astro/NewsModal.*.js) 기준.
  import { onMount, tick } from "svelte";
  import { api, fmtPeriodFull, fmtPostDate, NEWS_OPEN_EVENT, postHref, type BoardConfig, type MeUser, type PostDetail } from "../../lib/api";
  import { confirmDialog } from "../../lib/confirm";
  import ModalFrame from "../ModalFrame.svelte";
  import { videoThumbs } from "../../lib/video-thumb";
  import ShareButton from "../ShareButton.svelte";
  import NewsList, { type NewsTab } from "./NewsList.svelte";
  import PublishToggle from "./PublishToggle.svelte";

  let { openId = null, syncUrl = false }: { openId?: string | null; syncUrl?: boolean } = $props();

  let open = $state(false);
  let id = $state<string | null>(null);
  let post = $state<PostDetail | null>(null);
  let loading = $state(false);
  let error = $state<string | null>(null);
  let me = $state<MeUser | null>(null);
  let returnUrl = "";
  let root = $state<HTMLElement | undefined>(undefined);
  // 본문 첫 사진은 팝업을 열면 바로 보이는 자리라 lazy 를 빼고 먼저 받는다(LCP). 나머지 사진은 그대로 lazy (2026-12-01 속도 개선)
  const firstEager = (html: string | null | undefined) =>
    (html ?? "").replace(/(<img\b[^>]*?) loading="lazy"/, '$1 fetchpriority="high"');
  // 주소로 바로 연 첫 글을 다 읽을 때까지 아래 목록 감춤 (CLS) — 목록 안에서 다른 글을 고를 때는 감추지 않는다
  let holdList = $state(!!openId);
  // 아래 목록 탭 — 글을 열면 그 글의 탭(일정 글 → 일정, 나머지 → 소식), '전체 보기'는 옆 알림 상자에서 고른 탭(없으면 전체, 2026-12-05).
  // 바깥(상자·달력 등)에서 글을 열면 글을 읽고 나서 정하므로 그동안은 null(목록을 그리지 않음) (2026-12-02)
  let tab = $state<NewsTab | null>(null);
  let cfgP: Promise<void> | null = null;

  // 삭제 — 게시판 설정(소식)의 삭제 권한을 따른다: 관리자, 삭제 등급 이상, 또는 본인 글 삭제 허용 시 글쓴이 (2026-11-21)
  let cfg = $state<BoardConfig | null>(null);
  const lv = $derived(me?.level ?? 0);
  const canDelete = $derived(
    !!me &&
      !!post &&
      (lv >= LEVEL.ADMIN || (!!cfg && ((cfg.delete_own && me.id === post.author_id) || lv >= cfg.delete_level))),
  );
  // 수정 — 같은 방식으로 게시판 설정의 수정 권한(본인 글 수정 허용·수정 등급)을 따른다 (2026-11-27 편집진 본인 글 수정)
  const canEdit = $derived(
    !!me &&
      !!post &&
      (lv >= LEVEL.ADMIN || (!!cfg && ((cfg.edit_own && me.id === post.author_id) || lv >= cfg.edit_level))),
  );
  // 공유 — 누구나 볼 수 있는 글만(비공개 글·회원 전용 게시판이면 숨김). 설정을 읽기 전엔 숨긴다 (2026-11-27)
  const canShare = $derived(!!post && !post.is_private && !!cfg && cfg.read_level < 0 && cfg.read_scope !== "own");
  let deleting = $state(false);
  async function remove() {
    if (!post || deleting) return;
    const ok = await confirmDialog({
      title: "소식 삭제",
      message: `'${post.title}' 소식을 삭제할까요? 달력에 들어간 일정도 함께 지워집니다.`,
      confirmText: "삭제",
      tone: "danger",
    });
    if (!ok) return;
    deleting = true;
    try {
      await api.deletePost(post.id);
      // 목록·도생광장·홈의 소식 상자가 서버에서 그려지므로 닫고 새로 불러온다
      close();
      location.reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : "삭제하지 못했습니다");
      deleting = false;
    }
  }

  /** 누른 일정 카드로 이동·강조 */
  async function focusBlock(block: string | null | undefined) {
    if (!block) return;
    await tick();
    const el = root?.querySelector<HTMLElement>(`#b-${CSS.escape(block)}`);
    if (!el || getComputedStyle(el).display === "none") return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.remove("hl");
    void el.offsetWidth;
    el.classList.add("hl");
  }
  /** 일정이 하나뿐이고 이름·메모가 없으면 위의 기간 표시와 같아서 본문 카드는 숨긴다 */
  const plainOne = $derived(
    !!post &&
      (post.body_html.match(/blk-schedule/g) ?? []).length === 1 &&
      !post.body_html.includes("sch-memo") &&
      !post.body_html.includes("sch-title"),
  );

  /** kind: 목록에서 고른 글처럼 종류를 이미 알면 그 탭으로 바로 */
  async function show(next: string | null, block: string | null = null, kind: NewsTab | null = null) {
    if (!open)
      // 닫을 때 돌아갈 주소. 글 주소로 바로 들어왔거나 PC 의 #news 면 도생광장으로.
      returnUrl =
        (syncUrl && openId && next === openId) ||
        (location.hash === "#news" && matchMedia(MQ.wide).matches)
          ? `/community/${location.search}`
          : location.pathname + location.search + location.hash;
    open = true;
    id = next;
    post = null;
    error = null;
    tab = next ? kind : (kind ?? "all");
    if (syncUrl) history.replaceState(history.state, "", next ? postHref("news", next) : returnUrl);
    await tick();
    root?.closest(".mf-back")?.scrollTo({ top: 0 });
    if (!next) return;
    loading = true;
    try {
      const r = await api.getPost(next);
      // 공유 버튼(게시판 설정)·수정/삭제(로그인)가 글보다 늦게 오면 제목 줄이 커지며 본문이 밀렸다(CLS) —
      // 글을 보이기 전에 함께 기다린다. 둘 다 이미 보낸 요청이라 대개 기다림이 없다 (2026-12-01 속도 개선)
      await Promise.allSettled([cfgP, api.me()]);
      if (id === next) {
        post = r.post;
        tab = r.post.period ? "schedule" : "news";
        loading = false;
        focusBlock(block);
      }
    } catch (e) {
      if (id === next) error = e instanceof Error ? e.message : "글을 불러오지 못했습니다";
    } finally {
      if (id === next && !tab) tab = "all";
      loading = false;
      holdList = false;
    }
  }

  function close() {
    open = false;
    if (syncUrl) history.replaceState(history.state, "", returnUrl);
  }

  onMount(() => {
    const onOpen = (e: Event) =>
      show((e as CustomEvent).detail?.id ?? null, (e as CustomEvent).detail?.block ?? null, (e as CustomEvent).detail?.kind ?? null);
    window.addEventListener(NEWS_OPEN_EVENT, onOpen);
    api
      .me()
      .then((r) => (me = r.user))
      .catch(() => {});
    cfgP = api
      .board("news")
      .then((r) => {
        cfg = r.board;
      })
      .catch(() => {});
    if (openId) show(openId, location.hash.startsWith("#b-") ? decodeURIComponent(location.hash.slice(3)) : null);
    else if (syncUrl && location.hash === "#news" && matchMedia(MQ.wide).matches) show(null);
    return () => window.removeEventListener(NEWS_OPEN_EVENT, onOpen);
  });
</script>

<ModalFrame {open} onclose={close} label="알림" title="알림">
  <div class="nm" bind:this={root}>
    {#if id}
      {#if loading}
        <p class="state">불러오는 중…</p>
      {:else if error || !post}
        <p class="state err">{error ?? "글을 찾을 수 없습니다."}</p>
      {:else}
        <article class="nv">
          {#if post.period}<p class="period">{fmtPeriodFull(post.period)}</p>{/if}
          <div class="head">
            <h1>
              {#if post.is_pinned}<span class="tag notice">공지</span>{/if}
              {#if post.period}<span class="tag sched">{ddayLabel(post.period)}</span>{/if}
              {#if !post.is_pinned && !post.period}<span class="tag">소식</span>{/if}
              <span class="tt">{post.title}</span>
            </h1>
            {#if canShare}<ShareButton
                url={postHref("news", post.id)}
                title={post.title}
                text={post.period ? `${fmtPeriodFull(post.period)} · ${post.title}` : post.title}
              />{/if}
          </div>
          <p class="by">
            <span>{fmtPostDate(post.created_at)}</span>
            <span>조회 {post.view_count}</span>
            <!-- 공식 글 실제 등록자 — 권한자에게만 온다 (2026-11-16) -->
            {#if post.registered_by}<span class="reg" title="권한자에게만 보입니다">등록 {post.registered_by}</span>{/if}
            {#if canEdit}<a href={`${postHref("news", post.id)}edit/`}>수정</a>{/if}
            {#if canDelete}<button type="button" class="del" disabled={deleting} onclick={remove}
                >{deleting ? "삭제 중…" : "삭제"}</button
              >{/if}
          </p>
          <PublishToggle {post} {me} onchange={(h) => post && (post = { ...post, is_hidden: h, is_pending: false })} />
          <div class="body" class:plain-one={plainOne}>{@html videoThumbs(firstEager(post.body_html))}</div>
        </article>
      {/if}
    {/if}
    <!-- 글 주소로 바로 들어왔을 때는 그 글을 읽는 동안 아래 목록을 감춰 둔다 — 목록이 먼저 그려졌다가 글이 들어오며
         밀려 내려가지 않게(CLS). 목록은 그동안에도 불러 두고, 글이 오면(또는 실패하면) 함께 보인다 (2026-12-01 속도 개선) -->
    <div class="list" class:under={!!id} hidden={holdList || !tab}>
      <NewsList current={id} onpick={(x, k) => show(x, null, k)} inquiry={!!id} {tab} ontab={(t) => (tab = t)} />
    </div>
  </div>
</ModalFrame>

<style>
  /* 일정이 하나뿐이고 이름·메모가 없으면 위의 기간 표시와 겹치므로 본문 카드는 숨긴다 (2026-11-16) */
  .body.plain-one :global(.blk-schedule) {
    display: none;
  }
  .nm {
    --nm-pad: 20px;
    padding: 8px var(--nm-pad) 16px;
  }
  .state {
    margin: 0;
    padding: 24px 0;
    text-align: center;
    color: var(--color-muted);
  }
  .state.err {
    color: var(--color-primary);
  }
  .nv {
    padding: 12px 0 8px;
  }
  /* 일정 기간 — 배지와 같은 테두리형 (2026-11-16) */
  .period {
    display: inline-block;
    margin: 0 0 10px;
    padding: 4px 12px;
    border: 1.5px solid var(--color-secondary);
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-secondary);
    font-size: 1.05rem;
    font-weight: 700;
    letter-spacing: 0.01em;
  }
  /* 제목 줄 — 공유 버튼은 오른쪽 끝. 한 줄이면 제목과 수직 중앙, 두 줄로 넘어가도
     버튼은 제목 첫 줄 높이의 가운데에 맞춘다 (2026-11-27) */
  .head {
    --head-line: calc(1.4rem * 1.35);
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 0 0 8px;
  }
  .head > :global(.share) {
    margin-left: auto;
    margin-right: -8px;
    margin-top: calc((var(--head-line) - var(--share-size, 38px)) / 2);
  }
  h1 {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: 1.4rem;
    line-height: 1.35;
  }
  /* 배지: 메인·목록과 같은 둥근 테두리형, 바탕 없음 (2026-11-16) */
  .tag {
    flex: none;
    padding: 0 8px;
    border: 1px solid currentColor;
    border-radius: 999px;
    background: transparent;
    color: var(--color-primary);
    font-size: 0.85rem;
    font-weight: 600;
    line-height: 1.45;
  }
  .sched {
    color: var(--color-secondary);
  }
  .tt {
    min-width: 0;
  }
  .by {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin: 0 0 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--color-rule);
    color: var(--color-muted);
    font-size: 0.92rem;
  }
  .by a {
    margin-left: auto;
    color: var(--color-muted);
  }
  .by .del {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-primary);
    font: inherit;
    cursor: pointer;
  }
  /* 수정 링크가 없으면(권한 차이) 삭제가 오른쪽 끝으로 */
  .by span + .del {
    margin-left: auto;
  }
  .by .del:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .body {
    font-size: 1.02rem;
    line-height: 1.8;
    word-break: break-word;
  }
  .nv .body :global(.blk-image),
  .nv .body :global(.blk-video) {
    margin-inline: calc(-1 * var(--nm-pad));
  }
  .nv .body :global(.blk-image:not(.blk-gallery)) > :global(img) {
    width: 100%;
  }
  .nv .body :global(.blk-image) :global(img),
  .nv .body :global(.blk-grid) :global(img),
  .nv .body :global(.blk-video-frame) {
    border-radius: 0;
  }
  .nv .body :global(.blk-image) :global(figcaption),
  .nv .body :global(.blk-video) :global(figcaption) {
    padding-inline: var(--nm-pad);
  }
  .list.under {
    margin-top: 20px;
    padding-top: 8px;
    border-top: 2px solid var(--color-rule);
  }
  @media (max-width: 760px) {
    .nm {
      --nm-pad: 16px;
    }
  }
  /* 공식 글 실제 등록자 (권한자에게만) */
  .reg {
    color: var(--color-muted);
    font-size: 0.85em;
  }
</style>
