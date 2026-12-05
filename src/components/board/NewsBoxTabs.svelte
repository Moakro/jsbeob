<script lang="ts">
  // 도생광장(PC) 옆 알림 상자 머리줄의 '전체 / 일정 / 소식' — 알림 창 목록(NewsList)과 같은 탭 부품(SubTabs)·같은 탭 이름 (2026-12-05 오너)
  import SubTabs from "../content/SubTabs.svelte";
  import { NEWS_TABS, type NewsTab } from "./NewsList.svelte";
  import { newsBox } from "../../lib/news-box.svelte";
</script>

<div class="nbt">
  <SubTabs
    label="알림 종류"
    items={NEWS_TABS.map((t) => ({ label: t.label, href: "#", value: t.value, on: t.value === newsBox.tab }))}
    onselect={(t) => (newsBox.tab = t.value as NewsTab)}
  />
</div>

<style>
  /* 머리줄 안: 줄 높이를 늘리지 않게 탭의 위아래를 겹쳐 둔다. 모바일 바깥 여백(페이지 gutter)·가로 스크롤은 쓰지 않는다 */
  .nbt {
    display: flex;
    align-self: center;
    margin-block: -6px;
  }
  .nbt :global(.subtabs) {
    gap: 4px;
    margin-inline: 0;
    padding-inline: 0;
    overflow: visible;
  }
  /* 좁은 PC 칸(861px 창의 오른쪽 칸, 안쪽 약 290px)에서도 '알림 · 탭 · 전체 보기(+대기 배지)'가 한 줄에 들도록 좌우 여백만 줄인다 */
  .nbt :global(.subtabs a) {
    padding-inline: 10px;
  }
</style>
