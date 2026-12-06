// 출처 자료 하나 처리(설계 5.4-3): 받아 둔 조각 → core 판정 → 그 출처의 기존 연결과 바뀐 점 → batch 쓰기.
// 수동 실행(POST /v1/run)과 심야 실행기(runner.ts)가 같이 쓴다.
// 쓰기 규칙: origin='engine' 이고 auto·pending·unresolved·stale 인 행만 바꾼다(core planWrites). 사람 결정은 건드리지 않는다.

import type { JudgeConfig } from "../../core/config.ts";
import { ENGINE_VERSION } from "../../core/config.ts";
import type { ExistingLink } from "../../core/ports.ts";
import { analyzeSource, planWrites, type WritePlan } from "../../core/runner.ts";
import type { LinkDraft, SourceResult } from "../../core/types.ts";
import { batchAll, type D1PreparedStatement } from "./d1.ts";
import type { D1Stores } from "./store/d1.ts";

/** 이 횟수만큼 실패하면 대기열에서 뺀다(5.5) — 글이 다시 저장되면 0으로 */
export const MAX_FAILS = 3;

export interface ProcessOutcome {
  key: string;
  /** link_sources 에 없음(지워진 출처) — 대기열에서만 뺐다 */
  missing?: boolean;
  /** 판정 중 오류 — fail_count 를 올렸다. dropped 면 3번째라 대기열에서 뺐다 */
  error?: string;
  failCount?: number;
  dropped?: boolean;
  result?: SourceResult;
  plan?: WritePlan;
  /** 실행 기록에 셀 연결 초안(사람이 정한 언급 제외) */
  counted?: LinkDraft[];
  /** 화면에 보이는 연결(auto·approved)이 바뀌었나 — 사용처 알림(5.6) */
  visibleChanged: boolean;
  chars: number;
  /** write:false 로 부르면 쓰기 문장을 돌려준다(실행기가 여러 출처를 한 batch 로 쓴다 — D1 왕복을 줄임) */
  stmts?: D1PreparedStatement[];
  /** stmts 중 편집진 위키 다시 풀기 문장의 자리 — 실제로 바뀐 행(changes)이 있을 때만 화면 바뀜으로 친다(리뷰 #117-5) */
  wikiIdx?: number[];
}

/** 쓴 결과에서 편집진 위키 다시 풀기가 실제로 바꾼 행 수 */
export function wikiChanged(results: { meta?: { changes?: number } }[], idx: number[] | undefined, offset = 0): number {
  return (idx ?? []).reduce((n, i) => n + Number(results[offset + i]?.meta?.changes ?? 0), 0);
}

/**
 * 책 본문이 바뀌어 다시 보는 출처(reason='loci', 5.3): 전에 자동이던 언급이 같은 곳·같은 문장으로 다시 확실하지 않으면
 * 자동으로 두지 않고 대기(A1, '도서 본문이 바뀜')로 내린다. 같은 곳으로 다시 확실하면 그대로.
 */
export function demoteAfterLociChange(existing: ExistingLink[], fresh: LinkDraft[]): LinkDraft[] {
  const prevAuto = existing.filter((e) => e.origin === "engine" && e.status === "auto" && e.tgtType !== "entity");
  if (!prevAuto.length) return fresh;
  const byMention = new Map<string, ExistingLink[]>();
  for (const e of prevAuto) byMention.set(e.mentionKey, [...(byMention.get(e.mentionKey) ?? []), e]);
  return fresh.map((d) => {
    if (d.matcher !== "cite") return d;
    const prev = byMention.get(d.mentionKey);
    if (!prev) return d;
    const same = prev.some((e) => e.tgtType === d.tgtType && e.tgtId === d.tgtId && (e.tgtAnchor ?? "") === d.tgtAnchor && (e.tgtAnchorEnd ?? "") === d.tgtAnchorEnd);
    if (d.status === "auto" && same) return d;
    const reason = d.evidence.reason ? `도서 본문이 바뀜 · ${d.evidence.reason}` : "도서 본문이 바뀜";
    if (d.status === "auto") return { ...d, status: "pending", ambiguity: "A1", evidence: { ...d.evidence, reason } };
    if (d.status === "pending") return { ...d, evidence: { ...d.evidence, reason } };
    return d;
  });
}

/** 바뀐 점 중 화면(auto·approved)에 보이는 것이 있나 */
export function visibleChange(existing: ExistingLink[], plan: WritePlan): boolean {
  if (plan.insert.some((d) => d.status === "auto")) return true;
  const byId = new Map(existing.map((e) => [e.id, e]));
  for (const id of plan.remove) if (byId.get(id)?.status === "auto") return true;
  for (const u of plan.update) {
    const e = byId.get(u.id);
    if (!e) continue;
    if (e.status !== "auto" && u.draft.status !== "auto") continue;
    if (e.status !== u.draft.status || (e.tgtAnchor ?? "") !== u.draft.tgtAnchor || (e.tgtAnchorEnd ?? "") !== u.draft.tgtAnchorEnd) return true;
  }
  return false;
}

/** 출처를 처리한 버전: 엔진 버전 + 사전 지문 — 사전(장소·인물·용어)이 바뀌면 출처를 밤마다 조금씩 다시 본다(5.2-4) */
export const stateVersion = (dictHash: string | null) => (dictHash ? `${ENGINE_VERSION}#${dictHash}` : ENGINE_VERSION);

export async function processSource(
  s: D1Stores,
  key: string,
  o: { cfg: JudgeConfig; runId: number | null; dry: boolean; reason?: string; queuedAt?: string | null; firstMentionOnly?: boolean; write?: boolean },
): Promise<ProcessOutcome> {
  const t = s.tenant;
  // 대기열 지우기 — 읽은 뒤 다시 저장·재검사로 새로 들어온 대기(queued_at 이 바뀜)는 남긴다(5.4 경쟁)
  const dropDirty = () =>
    o.queuedAt ? s.q(`DELETE FROM link_dirty WHERE tenant = ? AND src_key = ? AND queued_at = ?`, t, key, o.queuedAt) : s.q(`DELETE FROM link_dirty WHERE tenant = ? AND src_key = ?`, t, key);
  let chars = 0;
  try {
    // 조각·기존 연결·거절 지문을 한 번에(실행기는 여러 출처를 미리 읽어 둔다 — D1 왕복을 줄임)
    const { source: src, existing, rejected } = await s.bundle(key);
    if (!src) {
      if (!o.dry) await dropDirty().run();
      return { key, missing: true, visibleChanged: false, chars: 0 };
    }
    const doc = src.doc;
    chars = doc.fragments.reduce((n, f) => n + f.text.length, 0);
    const entities = await s.entityDict();
    let r: SourceResult = await analyzeSource(doc, { loci: s, config: o.cfg, rejected, entities, firstMentionOnly: o.firstMentionOnly ?? true, existing });
    const fresh = o.reason === "loci" ? demoteAfterLociChange(existing, r.links) : r.links;
    if (fresh !== r.links) r = { ...r, links: fresh };
    const plan = planWrites(existing, fresh);
    if (!o.dry) {
      const wikiStmts = r.editorUpdates.map((u) => s.updateEditorWiki(u));
      const stmts: D1PreparedStatement[] = [
        ...(plan.insert.length ? [s.insertLinks(plan.insert, o.runId)] : []),
        ...plan.update.map((u) => s.updateLink(u.id, u.draft, o.runId)),
        ...(plan.remove.length ? [s.removeLinks(plan.remove)] : []),
        ...wikiStmts,
        // 처리한 글자의 해시(읽은 값) — 그 사이 새 글자가 들어왔으면 그것은 대기열에 남아 다음에 처리된다
        s.q(
          `INSERT INTO link_state (tenant, src_key, blocks_hash, engine_ver, scanned_at, fail_count, last_error) VALUES (?, ?, ?, ?, datetime('now'), 0, NULL)
           ON CONFLICT (tenant, src_key) DO UPDATE SET blocks_hash = excluded.blocks_hash, engine_ver = excluded.engine_ver, scanned_at = excluded.scanned_at, fail_count = 0, last_error = NULL`,
          t,
          key,
          src.blocksHash,
          stateVersion(entities.hash()),
        ),
        dropDirty(),
      ];
      const wikiIdx = wikiStmts.map((w) => stmts.indexOf(w));
      if (o.write === false) {
        // 위키 다시 풀기의 화면 바뀜은 쓴 뒤(실행기 flush) changes 로 더한다
        return { key, result: r, plan, counted: plan.counted, visibleChanged: visibleChange(existing, plan), chars, stmts, wikiIdx };
      }
      const res = await s.db.batch(stmts);
      return { key, result: r, plan, counted: plan.counted, visibleChanged: visibleChange(existing, plan) || wikiChanged(res, wikiIdx) > 0, chars };
    }
    return { key, result: r, plan, counted: plan.counted, visibleChanged: visibleChange(existing, plan), chars };
  } catch (e) {
    return recordFailure(s, key, String(e).slice(0, 500), o.dry, chars);
  }
}

/** 출처 하나 실패 기록: 실패 수 +1, 3번째면 대기열에서 뺀다(5.5) */
export async function recordFailure(s: D1Stores, key: string, msg: string, dry: boolean, chars = 0): Promise<ProcessOutcome> {
  const t = s.tenant;
  if (dry) return { key, error: msg, visibleChanged: false, chars };
  // 실패 수 +1, 3번째면 대기열에서 뺀다(같은 글이 매일 밤 예산을 먹지 않게) — 한 batch. 기록마저 실패하면 오류만 돌려준다
  try {
    const [st] = await s.db.batch([
      s.q(
        `INSERT INTO link_state (tenant, src_key, blocks_hash, engine_ver, scanned_at, fail_count, last_error) VALUES (?, ?, '', ?, datetime('now'), 1, ?)
           ON CONFLICT (tenant, src_key) DO UPDATE SET fail_count = fail_count + 1, last_error = excluded.last_error, scanned_at = excluded.scanned_at
           RETURNING fail_count`,
        t,
        key,
        ENGINE_VERSION,
        msg,
      ),
      s.q(`DELETE FROM link_dirty WHERE tenant = ? AND src_key = ? AND (SELECT fail_count FROM link_state WHERE tenant = ? AND src_key = ?) >= ?`, t, key, t, key, MAX_FAILS),
    ]);
    const failCount = Number((st.results[0] as { fail_count?: number } | undefined)?.fail_count ?? 1);
    return { key, error: msg, failCount, dropped: failCount >= MAX_FAILS, visibleChanged: false, chars };
  } catch (e2) {
    return { key, error: `${msg} / 실패 기록도 실패: ${String(e2).slice(0, 200)}`, visibleChanged: false, chars };
  }
}

/** 실행 기록 한 행에 더할 숫자(link_runs) */
export function emptyStats() {
  return { sources_scanned: 0, mentions_found: 0, links_auto: 0, links_pending: 0, links_unresolved: 0, links_stale: 0, links_removed: 0, errors: 0 };
}
export type RunStats = ReturnType<typeof emptyStats>;

export function addStats(st: RunStats, o: ProcessOutcome): void {
  if (o.error) {
    st.errors++;
    return;
  }
  if (!o.result || !o.plan) return;
  st.sources_scanned++;
  st.mentions_found += o.result.mentions.length + o.result.entities.filter((e) => e.status !== "unresolved").length;
  for (const l of o.counted ?? o.result.links) {
    if (l.status === "auto") st.links_auto++;
    else if (l.status === "pending") st.links_pending++;
    else st.links_unresolved++;
  }
  st.links_removed += o.plan.remove.length;
}
