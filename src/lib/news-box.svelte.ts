// 도생광장(PC) 옆 알림 상자의 지금 고른 탭 — 머리줄 탭(NewsBoxTabs)·목록(NewsBoxList)·'전체 보기'(CommunityHome 스크립트)가 함께 본다.
// 홈 알림 상자에는 탭을 넣지 않는다(홈은 NewsRows 그대로, 2026-12-05 오너).
// 주소·history 에는 남기지 않는다(새로고침하면 '전체') (2026-12-05 오너)
import type { NewsTab } from "../components/board/NewsList.svelte";

export const newsBox = $state<{ tab: NewsTab }>({ tab: "all" });
