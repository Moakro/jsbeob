<script lang="ts">
  // 지도 테마 장소 목록 — 번호 = 지도 마커 번호. 서랍 테마 첫 쪽(RefDrawer)과 테마 소개 글 페이지(PostView)가 같이 쓴다 (2026-12-02).
  // 줄마다 href 가 있으면 링크, onpick 이 있으면 버튼(서랍 쪽 넘김), 둘 다 없으면 글자만.
  // current: 테마 안 장소 화면에서 지금 장소 id — 그 줄을 옆 목록(SideList)의 지금 줄처럼 강조
  // 테마 안 화면의 옆 목록(SideList)·모바일 목록 시트(RefDrawer)도 이 컴포넌트 (2026-12-02). direct: 서랍 안 링크 이동 확인 없이(목록 시트)
  type Row = { id: string; name: string; color: string; icon: string; href?: string | null };
  let {
    points,
    onpick = null,
    current = null,
    direct = false,
  }: { points: Row[]; onpick?: ((i: number) => void) | null; current?: string | null; direct?: boolean } = $props();
</script>

<ul class="th-rows">
  {#each points as p, i (p.id)}
    <li>
      {#if onpick}
        <button type="button" onclick={() => onpick(i)}>
          <span class="mk" class:doc={p.icon === "doc"} style:background={p.color} aria-hidden="true">{i + 1}</span>
          <span class="t">{p.name}</span>
        </button>
      {:else if p.href}
        <a
          href={p.href}
          class:on={p.id === current}
          aria-current={p.id === current ? "page" : undefined}
          data-title={p.name}
          data-direct={direct ? "" : undefined}
        >
          <span class="mk" class:doc={p.icon === "doc"} style:background={p.color} aria-hidden="true">{i + 1}</span>
          <span class="t">{p.name}</span>
        </a>
      {:else}
        <span class="row">
          <span class="mk" class:doc={p.icon === "doc"} style:background={p.color} aria-hidden="true">{i + 1}</span>
          <span class="t">{p.name}</span>
        </span>
      {/if}
    </li>
  {/each}
</ul>

<style>
  /* LibRows(자료실 줄 목록)와 같은 모양, 아이콘 자리에 마커 번호 */
  .th-rows {
    list-style: none;
    margin: 16px 0 0;
    padding: 0;
    border-top: 1px solid var(--color-rule);
  }
  .th-rows li {
    border-bottom: 1px solid var(--color-rule);
  }
  .th-rows button,
  .th-rows a,
  .th-rows .row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 48px;
    padding: 8px 4px;
    box-sizing: border-box;
    border: 0;
    background: none;
    color: var(--color-ink);
    font: inherit;
    text-align: left;
    text-decoration: none;
  }
  .th-rows button {
    cursor: pointer;
  }
  .th-rows button:hover .t,
  .th-rows a:hover .t {
    color: var(--color-primary);
  }
  .th-rows a.on {
    background: var(--color-primary-bg);
    box-shadow: inset 3px 0 0 var(--color-primary);
  }
  .th-rows a.on .t {
    color: var(--color-primary);
    font-weight: 700;
  }
  .t {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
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
    font-size: 13px;
    font-weight: 700;
  }
  .mk.doc {
    border-color: #4a4038;
    box-shadow: none;
    color: #4a4038;
  }
</style>
