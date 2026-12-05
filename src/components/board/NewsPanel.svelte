<script>
  // 도생광장 '소식' 탭 — 소식 목록에서 고르면 소식 모달을 연다.
  // 복원(2026-11-01): 배포본 클라이언트(_astro/NewsPanel.*.js) 기준. 원본은 runes 를 쓰지 않는(legacy) 컴포넌트였다.
  // 목록 위 '전체 / 일정 / 소식' 탭 — 알림 창·PC 알림 상자와 같은 NewsList 탭(SubTabs). 화면 안에서만 바꾼다(주소·history 그대로) (2026-12-05 오너)
  import NewsList from "./NewsList.svelte";
  import { NEWS_OPEN_EVENT } from "../../lib/api";
  /** 서버가 미리 넣은 첫 쪽(소식 글 주소로 들어왔을 때만) — NewsList initial (2026-12-03) */
  export let initial = null;
  /** @type {import("./NewsList.svelte").NewsTab} */
  let tab = "all";
</script>

<NewsList
  {initial}
  {tab}
  ontab={(t) => (tab = t)}
  onpick={(id, kind) => window.dispatchEvent(new CustomEvent(NEWS_OPEN_EVENT, { detail: { id, kind } }))}
/>
