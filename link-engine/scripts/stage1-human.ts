// 1단계 사람 대조분(본문 표기 20곳 25건 + 출처 목록 23 + 주석 2 = 50건) → 엔진 연결 표 'human/approved' SQL(설계 4.1-4, 8장 P3).
// 1단계 조사(2026-12-04)에서 사람이 원문과 대조해 '정확히 맞음'으로 확인한 본문 표기를, 엔진이 같은 글자에서 찾는 언급·후보로 다시 만들어
// 사람 결정(origin='human', status='approved')으로 넣는다. 엔진 실행(P4)은 사람 결정을 건드리지 않는다(5.4).
//
//   node --experimental-strip-types link-engine/scripts/stage1-human.ts > link-engine/service/sql/stage1-human.sql
// 엔진 D1 에 넣기(로컬):  npx wrangler d1 execute link-engine-db -c link-engine/service/wrangler.toml --local --file link-engine/service/sql/stage1-human.sql
// 운영(--remote)은 오너 승인 뒤. 시험 stage1-human.test.ts 가 이 파일이 지금 엔진 결과와 같은지 본다.
import { analyzeSource, hash64, MemoryLociStore, SEED, type LinkDraft, type MentionResult, type SourceDoc } from "../core/index.ts";
import fs from "node:fs";

const FIX = new URL("../core/fixtures/stage1/", import.meta.url);
const read = (n: string) => JSON.parse(fs.readFileSync(new URL(n, FIX), "utf8"));

interface Cand {
  kind: string; doc: string; doc_title: string; block: string; para: number | null; label: string | null;
  pyeon: number | null; jang: number | string | null; jeol: number | null; class: string;
  target?: { ch_id: string; anchor: string | null; chapter_level: boolean };
  is_list?: boolean; is_note?: boolean;
}

function findMention(ms: MentionResult[], c: Cand): MentionResult | undefined {
  return ms.find((x) => {
    const m = x.mention;
    if (m.block !== c.block) return false;
    if (c.para != null && m.field !== "source" && m.para !== c.para) return false;
    if (c.jang === "서문") return m.ref.special === "pre";
    if (m.ref.jang !== c.jang || (c.pyeon ?? null) !== (m.ref.pyeon ?? null)) return false;
    if (c.jeol == null) return m.ref.jeol == null;
    return m.ref.jeol != null && m.ref.jeol <= c.jeol && (m.ref.jeolEnd ?? m.ref.jeol) >= c.jeol;
  });
}

export async function stage1HumanLinks(): Promise<{ drafts: LinkDraft[]; cands: number }> {
  const sources: SourceDoc[] = read("sources.json");
  const store = new MemoryLociStore(SEED, read("library.json").books);
  const cands: Cand[] = read("candidates.json").filter((c: Cand) => c.kind === "text" && c.class === "정확히 맞음");
  const byDoc = new Map<string, MentionResult[]>();
  for (const s of sources) byDoc.set(s.key.slice(s.key.indexOf(":") + 1), (await analyzeSource(s, { loci: store })).mentions);
  const out = new Map<string, LinkDraft>();
  for (const c of cands) {
    const hit = findMention(byDoc.get(c.doc) ?? [], c);
    if (!hit) throw new Error(`언급 없음: ${c.doc_title} ${c.block} ${c.label}`);
    const d = hit.links.find((l) => l.tgtChapter === c.target!.ch_id);
    if (!d) throw new Error(`기대 장 후보 없음: ${c.doc_title} ${c.block} ${c.label}`);
    out.set(`${d.mentionKey}|${d.tgtType}|${d.tgtId}`, d);
  }
  return { drafts: [...out.values()], cands: cands.length };
}

const q = (v: unknown) => (v == null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

/** 이 SQL 을 만든 때(2026-12-04, P3)의 엔진 버전 — 운영에 이미 넣은 행과 같게 고정(엔진 버전이 올라도 바뀌지 않음) */
const STAGE1_VER = "cite@1";

export function toSql(drafts: LinkDraft[], cands: number): string {
  const head =
    `-- 1단계 사람 대조분 → 엔진 연결 표 human/approved (설계 4.1-4, 8장 P3). 만든 것: link-engine/scripts/stage1-human.ts — 손으로 고치지 않는다.\n` +
    `-- 후보 ${cands}건(본문 표기 25 · 출처 목록 23 · 주석 2) → 연결 ${drafts.length}행(범위 표기는 한 행). 사용처 jsbeob, 엔진 D1 에만.\n` +
    `-- 🔒 운영(--remote)은 오너 승인 뒤. 여러 번 넣어도 같은 결과(같은 언급·대상이면 human/approved 로 덮음).\n`;
  const rows = drafts.map((d) => {
    const id = "h1" + hash64(`${d.mentionKey}|${d.tgtType}|${d.tgtId}`).slice(0, 12);
    const ev = JSON.stringify({ ...d.evidence, engine: STAGE1_VER, reason: "1단계 인용 조사(2026-12-04) 사람 대조" });
    return (
      `INSERT INTO links (tenant, id, matcher, src_key, src_block, src_field, surface, occurrence, start_at, end_at, tgt_type, tgt_id, tgt_chapter, tgt_anchor, tgt_anchor_end, score, evidence, ambiguity, origin, status, mention_key, fingerprint, engine_ver, reviewed_by, reviewed_at)\n` +
      `  VALUES ('jsbeob', ${q(id)}, 'cite', ${q(d.srcKey)}, ${q(d.srcBlock)}, ${q(d.srcField)}, ${q(d.surface)}, ${d.occurrence}, ${d.startAt}, ${d.endAt}, ${q(d.tgtType)}, ${q(d.tgtId)}, ${q(d.tgtChapter)}, ${q(d.tgtAnchor)}, ${q(d.tgtAnchorEnd)}, ${q(d.score)}, ${q(ev)}, NULL, 'human', 'approved', ${q(d.mentionKey)}, ${q(d.fingerprint)}, ${q(STAGE1_VER)}, 'stage1', '2026-12-04 00:00:00')\n` +
      `  ON CONFLICT (tenant, mention_key, tgt_type, tgt_id) DO UPDATE SET origin = 'human', status = 'approved', ambiguity = NULL, reviewed_by = 'stage1', reviewed_at = '2026-12-04 00:00:00', updated_at = datetime('now');`
    );
  });
  return head + rows.join("\n") + "\n";
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { drafts, cands } = await stage1HumanLinks();
  process.stdout.write(toSql(drafts, cands));
}
