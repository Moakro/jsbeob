<script lang="ts">
  // 연결 대기(관리자, 자료 연결 엔진 설계 6.3 · P5) — 신고 목록(ReportsAdmin)과 같은 틀.
  // 보기: 대기(승인·거절) / 자동 연결(거절 = 되돌리기) / 통계(날짜별 표). 못 찾음은 목록에 없다(오너 결정 4).
  // 엔진이 멈추면 API 가 빈 목록을 주므로 빈 목록과 같이 그린다.
  import { onMount } from "svelte";
  import { api, type LinkReviewSource, type LinkStatDay } from "../../lib/api";
  import SubTabs from "../content/SubTabs.svelte";

  let { onchange }: { onchange?: (pending: number) => void } = $props();

  type View = "pending" | "auto" | "stats";
  let view = $state<View>("pending");
  let list = $state<LinkReviewSource[]>([]);
  let days = $state<LinkStatDay[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let busy = $state<string | null>(null);

  const VIEWS: { value: View; label: string }[] = [
    { value: "pending", label: "대기" },
    { value: "auto", label: "자동 연결" },
    { value: "stats", label: "통계" },
  ];
  /** 애매함 꼬리표(설계 4.5) */
  const TAG: Record<string, string> = {
    A1: "번호 맞음·글자 약함",
    A2: "번호·글자 다름",
    A3: "판본 번호",
    A4: "책 모호",
    A5: "책을 멀리서 이음",
    A6: "번호 불완전",
    A7: "편집 연결과 다름",
    A8: "본문 표기",
    // 장소·인물·용어(설계 4.7, P6)
    P1: "같은 이름 여럿",
    P2: "짧은 이름",
    P3: "동명 주의",
  };
  /** 장소·인물·용어 꼬리표 앞에 붙는 종류 이름 */
  const MATCHER: Record<string, string> = { place: "장소", person: "인물", term: "용어" };
  const tagOf = (m: { matcher?: string; ambiguity: string | null }) =>
    m.ambiguity && TAG[m.ambiguity] ? (m.matcher && MATCHER[m.matcher] ? `${MATCHER[m.matcher]} · ${TAG[m.ambiguity]}` : TAG[m.ambiguity]) : null;

  async function load() {
    loading = true;
    error = null;
    try {
      if (view === "stats") {
        days = (await api.adminLinksStats()).days;
      } else {
        const r = await api.adminLinks(view);
        list = r.sources;
        onchange?.(r.pending);
      }
    } catch (e) {
      error = e instanceof Error ? e.message : "불러오지 못했습니다";
    } finally {
      loading = false;
    }
  }
  onMount(load);

  function pick(v: View) {
    view = v;
    list = [];
    days = [];
    load();
  }

  async function act(action: "approve" | "reject", key: string) {
    busy = key;
    try {
      const r = await api.reviewLink(action, key);
      onchange?.(r.pending);
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : "처리하지 못했습니다";
    } finally {
      busy = null;
    }
  }
</script>

<section class="ra">
  <SubTabs
    label="연결 보기"
    items={VIEWS.map((t) => ({ label: t.label, href: "#", value: t.value, on: t.value === view }))}
    onselect={(t) => t.value !== view && pick(t.value as View)}
  />

  {#if loading && !list.length && !days.length}
    <p class="dim">불러오는 중…</p>
  {:else if error}
    <p class="err">{error}</p>
  {:else if view === "stats" ? !days.length : !list.length}
    <p class="empty">{view === "stats" ? "기록이 없습니다." : view === "auto" ? "자동 연결이 없습니다." : "처리할 연결이 없습니다."}</p>
  {/if}

  {#if view === "stats"}
    {#if days.length}
      <div class="tbl">
        <table>
          <thead><tr><th>날짜</th><th>자동</th><th>승인</th><th>대기</th><th>못 찾음</th><th>오류</th></tr></thead>
          <tbody>
            {#each days as d (d.day)}
              <tr><td>{d.day}</td><td>{d.auto}</td><td>{d.approved}</td><td>{d.pending}</td><td>{d.unresolved}</td><td>{d.errors}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {:else}
    {#each list as g (g.src_key)}
      <div class="grp">
        <p class="ttl">{g.title ?? g.src_key}</p>
        <ul class="ra-list">
          {#each g.mentions as m (m.mention_key)}
            {@const one = m.candidates.length === 1}
            <li>
              {#if tagOf(m)}
                <div class="ra-top"><span class="kind">{tagOf(m)}</span></div>
              {/if}
              {#if m.quote}<p class="ex clamp">{m.quote}</p>{/if}
              <p class="ex">{m.context.slice(0, m.mark[0])}<mark>{m.context.slice(m.mark[0], m.mark[1])}</mark>{m.context.slice(m.mark[1])}</p>
              <ul class="cands">
                {#each m.candidates as c (c.id)}
                  <li class="cand">
                    <b>{c.name}</b>
                    <span class="vt">{c.text}</span>
                    {#if view === "pending" && !one}
                      <button type="button" class="btn btn-primary" disabled={busy != null} onclick={() => act("approve", c.id)}>승인</button>
                    {/if}
                  </li>
                {/each}
              </ul>
              <div class="ra-btns">
                {#if view === "pending" && one}
                  <button type="button" class="btn btn-primary" disabled={busy != null} onclick={() => act("approve", m.candidates[0].id)}>승인</button>
                {/if}
                <button type="button" class="btn btn-ghost" disabled={busy != null} onclick={() => act("reject", m.mention_key)}>거절</button>
              </div>
            </li>
          {/each}
        </ul>
      </div>
    {/each}
  {/if}
</section>

<style>
  /* 신고 목록(ReportsAdmin)과 같은 값 */
  .ra {
    display: grid;
    gap: 14px;
  }
  .dim {
    color: var(--color-muted);
    font-size: 0.9rem;
  }
  .err {
    color: var(--color-primary);
  }
  .empty {
    padding: 24px;
    text-align: center;
    color: var(--color-muted);
    border: 1px dashed var(--color-rule);
    border-radius: 10px;
  }
  .grp {
    display: grid;
    gap: 8px;
  }
  .ttl {
    margin: 0;
    font-weight: 700;
  }
  .ra-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 12px;
  }
  .ra-list > li {
    padding: 14px 16px;
    border: 1px solid var(--color-rule);
    border-radius: 12px;
    background: var(--color-surface);
    display: grid;
    gap: 10px;
  }
  .ra-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: 0.82rem;
  }
  .ra-top span {
    padding: 1px 8px;
    border-radius: 999px;
    background: var(--color-surface-2);
  }
  .ex {
    margin: 0;
    white-space: pre-line;
    font-size: 0.92rem;
  }
  /* 신고 목록 본문과 같은 4줄 */
  .clamp {
    display: -webkit-box;
    -webkit-line-clamp: 4;
    line-clamp: 4;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  /* 후보: 바깥 카드 안에서 구분선 하나로(카드 안 상자 없음) */
  .cands {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.88rem;
    display: grid;
  }
  .cands > li {
    padding: 8px 0 8px 10px;
    border-top: 1px solid var(--color-rule);
  }
  .cand {
    display: grid;
    grid-template-columns: 11em 1fr auto;
    gap: 4px 12px;
    align-items: start;
  }
  .cand .btn {
    align-self: center;
  }
  .ra-btns {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }
  .tbl {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 0.9rem;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: 6px 12px;
    border-bottom: 1px solid var(--color-rule);
    text-align: right;
    white-space: nowrap;
  }
  th:first-child,
  td:first-child {
    text-align: left;
  }
  th {
    font-weight: 600;
    color: var(--color-muted);
  }
  @media (max-width: 600px) {
    th,
    td {
      padding: 6px 7px;
    }
    .cand {
      grid-template-columns: 1fr;
    }
    .cand .btn {
      justify-self: end;
    }
  }
</style>
