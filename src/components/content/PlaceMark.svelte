<script lang="ts">
  // 장소 줄 표시 — 지도 마커와 같은 색·아이콘 (2026-12-02). 장소 탭(LibRows)·장소 옆 목록(SideList)·모바일 목록 시트(RefDrawer) 공용.
  import { iconPath, isDocMarker } from "../../lib/map-categories";
  let { color, icon }: { color: string; icon: string } = $props();
</script>

<span class="mk" class:doc={isDocMarker(icon)} style:background={color} aria-hidden="true">
  <svg viewBox="0 -960 960 960" width="16" height="16"><path d={iconPath(icon)} fill="currentColor"></path></svg>
</span>

<style>
  .mk {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    box-sizing: border-box;
    border: 2px solid #fff;
    border-radius: 50%;
    box-shadow: 0 0 0 1px var(--color-rule);
    color: #fff;
  }
  .mk.doc {
    border-color: #4a4038;
    box-shadow: none;
    color: #4a4038;
  }
</style>
