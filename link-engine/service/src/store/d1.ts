// ports(core/ports.ts)의 엔진 D1 구현(설계 2.1 service/src/store/d1.ts).
// 한 인스턴스 = 한 사용처. 모든 질의는 인증에서 정해진 tenant(와 공용 'shared')로만 묶인다(2.5).

import { EditionIndex, indexChapter, type ChapterInput } from "../../../core/loci.ts";
import { hash64 } from "../../../core/normalize.ts";
import type { ExistingLink, LinkStore, LociStore, RunLog, SourceStore } from "../../../core/ports.ts";
import type { LinkDraft, Locus, SourceDoc } from "../../../core/types.ts";
import type { AliasDef, EditionDef, QualifierDef, WorkDef, WorkDict } from "../../../core/works.ts";
import type { D1Database, D1PreparedStatement } from "../d1.ts";

export const SHARED = "shared";

interface WorkRow { tenant: string; work: string; title: string; default_edition: string; numbering: string; meta: string | null; ord: number }
interface EditionRow { tenant: string; work: string; edition: string; label: string; book_title: string | null; numbering_source: string }
interface AliasRow { tenant: string; alias: string; target: string; qualifier: string | null; weight: number; meta: string | null; ord: number }
interface LocusRow {
  locus: string; work: string; edition: string; loc: string; level: "verse" | "chapter"; chapter_ref: string; chapter_url: string | null;
  chapter_title: string; block_id: string | null; sentences: string; ord: number;
}

const parse = <T>(s: string | null | undefined, d: T): T => {
  if (!s) return d;
  try {
    return JSON.parse(s) as T;
  } catch {
    return d;
  }
};

/** 작품 하나가 어느 사용처 것인지(사용처 전용 → 공용 순) */
export interface WorkOwner { tenant: string; work: WorkDef }

export class D1Stores implements LociStore, SourceStore, LinkStore {
  readonly db: D1Database;
  readonly tenant: string;
  private dict: WorkDict | null = null;
  private owners = new Map<string, string>();
  private editions = new Map<string, EditionIndex | null>();
  /** 공용 책 본문 색인 — 한 번 깨어남 안에서 사용처끼리 함께 쓴다(5.4-4 책마다 한 번만 읽기) */
  private sharedEditions: Map<string, EditionIndex | null>;
  queries = 0;

  constructor(db: D1Database, tenant: string, opts: { sharedEditions?: Map<string, EditionIndex | null> } = {}) {
    if (!tenant || tenant === SHARED) throw new Error("사용처가 필요합니다");
    this.db = db;
    this.tenant = tenant;
    this.sharedEditions = opts.sharedEditions ?? new Map();
  }

  /** 질의 하나(쿼리 수를 센다 — 실행기 예산 5.4) */
  q(sql: string, ...binds: unknown[]): D1PreparedStatement {
    this.queries++;
    return this.db.prepare(sql).bind(...binds);
  }

  // ── LociStore ──────────────────────────────────────────────

  /** 사용처 전용 → 공용 순으로 합친 작품 사전. 다른 사용처의 전용 작품·별칭은 보이지 않는다 */
  async dictionary(): Promise<WorkDict> {
    if (this.dict) return this.dict;
    const t = this.tenant;
    const [w, e, a] = await this.db.batch([
      this.q(`SELECT tenant, work, title, default_edition, numbering, meta, ord FROM link_works WHERE tenant IN (?, ?) ORDER BY ord, tenant = ? DESC`, t, SHARED, SHARED),
      this.q(`SELECT tenant, work, edition, label, book_title, numbering_source FROM link_editions WHERE tenant IN (?, ?) ORDER BY rowid`, t, SHARED),
      this.q(`SELECT tenant, alias, target, qualifier, weight, meta, ord FROM link_aliases WHERE tenant IN (?, ?) AND kind = 'work' ORDER BY ord, rowid`, t, SHARED),
    ]);
    const workRows = w.results as unknown as WorkRow[];
    const editionRows = e.results as unknown as EditionRow[];
    const aliasRows = a.results as unknown as AliasRow[];

    // 같은 작품 키가 둘 다 있으면 사용처 것
    const chosen = new Map<string, WorkRow>();
    for (const r of workRows) {
      const prev = chosen.get(r.work);
      if (!prev || (prev.tenant === SHARED && r.tenant !== SHARED)) chosen.set(r.work, r);
    }
    const works: WorkDef[] = [];
    for (const r of [...chosen.values()].sort((x, y) => x.ord - y.ord)) {
      const meta = parse<{ authors?: string[] }>(r.meta, {});
      const eds: EditionDef[] = editionRows
        .filter((x) => x.work === r.work && x.tenant === r.tenant)
        .map((x) => ({ edition: x.edition, label: x.label, book: x.book_title ?? "", numberingSource: x.numbering_source as EditionDef["numberingSource"] }));
      const def: WorkDef = { work: r.work, title: r.title, numbering: r.numbering as WorkDef["numbering"], defaultEdition: r.default_edition, editions: eds, scope: r.tenant === SHARED ? "shared" : "tenant" };
      if (meta.authors?.length) def.authors = meta.authors;
      works.push(def);
      this.owners.set(r.work, r.tenant);
    }

    // 별칭: 사용처가 같은 글자의 별칭을 가지면 공용 것을 덮는다(금지 별칭으로 끄기 포함)
    const plain = aliasRows.filter((r) => r.qualifier == null);
    const tenantAliases = new Set(plain.filter((r) => r.tenant !== SHARED).map((r) => r.alias));
    const visible = (target: string) => !target || this.owners.has(target.split("@")[0]);
    const aliases: AliasDef[] = [];
    for (const r of plain) {
      if (r.tenant === SHARED && tenantAliases.has(r.alias)) continue;
      if (!visible(r.target)) continue;
      const meta = parse<{ short?: boolean; requires_prior?: string; note?: string }>(r.meta, {});
      const def: AliasDef = { alias: r.alias, target: r.target || null, weight: r.weight };
      if (meta.short) def.short = true;
      if (meta.requires_prior) def.requiresPrior = meta.requires_prior;
      if (meta.note) def.note = meta.note;
      aliases.push(def);
    }
    const qualifiers: QualifierDef[] = aliasRows
      .filter((r) => r.qualifier != null && this.owners.has(r.alias))
      .map((r) => {
        const meta = parse<{ note?: string }>(r.meta, {});
        const def: QualifierDef = { work: r.alias, qualifier: r.qualifier!, target: r.target || null };
        if (meta.note) def.note = meta.note;
        return def;
      });
    this.dict = { works, aliases, qualifiers };
    return this.dict;
  }

  /** 이 사용처에 보이는 작품의 주인(사용처 전용 → 공용). 안 보이면 null */
  async owner(work: string): Promise<WorkOwner | null> {
    const dict = await this.dictionary();
    const w = dict.works.find((x) => x.work === work);
    return w ? { tenant: this.owners.get(work)!, work: w } : null;
  }

  async edition(work: string, edition: string): Promise<EditionIndex | null> {
    const key = `${work}@${edition}`;
    if (this.editions.has(key)) return this.editions.get(key)!;
    const own = await this.owner(work);
    const ed = own?.work.editions.find((x) => x.edition === edition);
    const sharedKey = own?.tenant === SHARED ? key : null;
    if (sharedKey && this.sharedEditions.has(sharedKey)) {
      const hit = this.sharedEditions.get(sharedKey)!;
      this.editions.set(key, hit);
      return hit;
    }
    let idx: EditionIndex | null = null;
    if (own && ed) {
      const { results } = await this.q(
        `SELECT locus, work, edition, loc, level, chapter_ref, chapter_url, chapter_title, block_id, sentences, ord
           FROM link_loci WHERE tenant = ? AND work = ? AND edition = ? ORDER BY ord`,
        own.tenant, work, edition,
      ).all<LocusRow>();
      if (results.length) idx = new EditionIndex(own.work, ed, results.map(rowToLocus));
    }
    this.editions.set(key, idx);
    if (sharedKey) this.sharedEditions.set(sharedKey, idx);
    return idx;
  }

  // ── SourceStore ────────────────────────────────────────────

  async dirty(limit: number): Promise<string[]> {
    const { results } = await this.q(`SELECT src_key FROM link_dirty WHERE tenant = ? ORDER BY queued_at, src_key LIMIT ?`, this.tenant, limit).all<{ src_key: string }>();
    return results.map((r) => r.src_key);
  }

  /** 실행기 대기열: 책 색인 재검사(loci)를 먼저, 그다음 오래된 순(5.4-2·3) */
  async queue(limit: number): Promise<{ key: string; reason: string; queuedAt: string }[]> {
    const { results } = await this.q(
      `SELECT src_key, reason, queued_at FROM link_dirty WHERE tenant = ? ORDER BY reason = 'loci' DESC, queued_at, src_key LIMIT ?`,
      this.tenant, limit,
    ).all<{ src_key: string; reason: string; queued_at: string }>();
    return results.map((r) => ({ key: r.src_key, reason: r.reason, queuedAt: r.queued_at }));
  }

  /** 실행용 읽기: 조각 + 그 글자 해시(처리한 해시를 link_state 에 적는다) */
  async source(srcKey: string): Promise<{ doc: SourceDoc; blocksHash: string } | null> {
    const r = await this.q(`SELECT src_key, title, url, fragments, blocks_hash FROM link_sources WHERE tenant = ? AND src_key = ?`, this.tenant, srcKey)
      .first<{ src_key: string; title: string | null; url: string | null; fragments: string; blocks_hash: string }>();
    if (!r) return null;
    const doc: SourceDoc = { key: r.src_key, fragments: parse(r.fragments, []) };
    if (r.title != null) doc.title = r.title;
    if (r.url != null) doc.url = r.url;
    return { doc, blocksHash: r.blocks_hash };
  }

  async get(srcKey: string): Promise<SourceDoc | null> {
    const r = await this.q(`SELECT src_key, title, url, fragments FROM link_sources WHERE tenant = ? AND src_key = ?`, this.tenant, srcKey)
      .first<{ src_key: string; title: string | null; url: string | null; fragments: string }>();
    if (!r) return null;
    const doc: SourceDoc = { key: r.src_key, fragments: parse(r.fragments, []) };
    if (r.title != null) doc.title = r.title;
    if (r.url != null) doc.url = r.url;
    return doc;
  }

  // ── LinkStore ──────────────────────────────────────────────

  async forSource(srcKey: string): Promise<ExistingLink[]> {
    const { results } = await this.q(
      `SELECT id, mention_key, fingerprint, tgt_type, tgt_id, origin, status, ambiguity, score, tgt_anchor, tgt_anchor_end
         FROM links WHERE tenant = ? AND src_key = ?`,
      this.tenant, srcKey,
    ).all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      mentionKey: String(r.mention_key),
      fingerprint: String(r.fingerprint),
      tgtType: String(r.tgt_type),
      tgtId: String(r.tgt_id),
      origin: r.origin as ExistingLink["origin"],
      status: r.status as ExistingLink["status"],
      ambiguity: (r.ambiguity as ExistingLink["ambiguity"]) ?? null,
      score: (r.score as number | null) ?? null,
      tgtAnchor: String(r.tgt_anchor ?? ""),
      tgtAnchorEnd: String(r.tgt_anchor_end ?? ""),
    }));
  }

  async rejectedFingerprints(srcKey: string): Promise<Set<string>> {
    const { results } = await this.q(`SELECT fingerprint FROM links WHERE tenant = ? AND src_key = ? AND status = 'rejected'`, this.tenant, srcKey).all<{ fingerprint: string }>();
    return new Set(results.map((r) => r.fingerprint));
  }

  // ── 쓰기(바뀐 점, 5.4-3) ────────────────────────────────────

  insertLink(d: LinkDraft, runId: number | null): D1PreparedStatement {
    return this.q(
      `INSERT INTO links (tenant, id, matcher, src_key, src_block, src_field, surface, occurrence, start_at, end_at, tgt_type, tgt_id, tgt_chapter,
                          tgt_anchor, tgt_anchor_end, score, evidence, ambiguity, origin, status, mention_key, fingerprint, engine_ver, run_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT DO NOTHING`,
      this.tenant, newId(), d.matcher, d.srcKey, d.srcBlock, d.srcField, d.surface, d.occurrence, d.startAt, d.endAt, d.tgtType, d.tgtId, d.tgtChapter,
      d.tgtAnchor, d.tgtAnchorEnd, d.score, JSON.stringify(d.evidence), d.ambiguity, d.origin, d.status, d.mentionKey, d.fingerprint, d.engineVer, runId,
    );
  }

  updateLink(id: string, d: LinkDraft, runId: number | null): D1PreparedStatement {
    return this.q(
      `UPDATE links SET surface = ?, occurrence = ?, start_at = ?, end_at = ?, tgt_chapter = ?, tgt_anchor = ?, tgt_anchor_end = ?, score = ?, evidence = ?,
                        ambiguity = ?, status = ?, fingerprint = ?, engine_ver = ?, run_id = ?, updated_at = datetime('now')
        WHERE tenant = ? AND id = ? AND origin = 'engine'`,
      d.surface, d.occurrence, d.startAt, d.endAt, d.tgtChapter, d.tgtAnchor, d.tgtAnchorEnd, d.score, JSON.stringify(d.evidence),
      d.ambiguity, d.status, d.fingerprint, d.engineVer, runId, this.tenant, id,
    );
  }

  removeLink(id: string): D1PreparedStatement {
    return this.q(`DELETE FROM links WHERE tenant = ? AND id = ? AND origin = 'engine' AND status IN ('auto','pending','unresolved','stale')`, this.tenant, id);
  }

  // ── 서재 장 → 위치 색인(2.3, 2.7 PUT chapters) ─────────────

  /** 장 하나의 색인 행을 통째로 바꾼다. owner = 작품 주인(공용이면 'shared') */
  chapterStatements(owner: string, work: WorkDef, ed: EditionDef, ch: ChapterInput, seq: number): { stmts: D1PreparedStatement[]; loci: Locus[]; hashes: Map<string, string> } {
    const loci = indexChapter(work, ed, ch, 0);
    const stmts = [this.q(`DELETE FROM link_loci WHERE tenant = ? AND chapter_ref = ?`, owner, ch.ref)];
    const hashes = new Map<string, string>();
    loci.forEach((l, i) => {
      const sentences = JSON.stringify(l.sentences.map((s) => ({ a: s.anchor, t: s.text })));
      const textHash = hash64(l.sentences.map((s) => s.text).join("\n"));
      hashes.set(l.id, textHash);
      stmts.push(
        this.q(
          `INSERT OR REPLACE INTO link_loci (tenant, locus, work, edition, loc, level, chapter_ref, chapter_url, chapter_title, block_id, sentences, text_hash, ord)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          owner, l.id, l.work, l.edition, l.loc, l.level, l.chapterRef, l.chapterUrl, l.chapterTitle, l.blockId, sentences, textHash, seq * 100000 + i,
        ),
      );
    });
    return { stmts, loci, hashes };
  }
}

export function rowToLocus(r: LocusRow): Locus {
  return {
    id: r.locus,
    work: r.work,
    edition: r.edition,
    loc: r.loc,
    level: r.level,
    chapterRef: r.chapter_ref,
    chapterUrl: r.chapter_url ?? null,
    chapterTitle: r.chapter_title,
    blockId: r.block_id ?? null,
    sentences: parse<{ a: string; t: string }[]>(r.sentences, []).map((s) => ({ anchor: s.a, text: s.t })),
    order: r.ord,
  };
}

/** 연결 id(짧은 무작위) */
export function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(9));
  return [...b].map((x) => x.toString(36).padStart(2, "0")).join("").slice(0, 14);
}

/** 실행 기록(link_runs) */
export class D1RunLog implements RunLog {
  private db: D1Database;
  private tenant: string;
  constructor(db: D1Database, tenant: string) {
    this.db = db;
    this.tenant = tenant;
  }
  async start(trigger: "cron" | "manual", engineVer: string): Promise<number> {
    const r = await this.db.prepare(`INSERT INTO link_runs (tenant, trigger, engine_ver) VALUES (?, ?, ?) RETURNING id`).bind(this.tenant, trigger, engineVer).first<{ id: number }>();
    return r!.id;
  }
  async finish(runId: number, stats: Record<string, number>, note: string | null = null): Promise<void> {
    const cols = ["sources_scanned", "mentions_found", "links_auto", "links_pending", "links_unresolved", "links_stale", "links_removed", "errors", "cpu_ms", "queries"];
    await this.db
      .prepare(`UPDATE link_runs SET finished_at = datetime('now'), ${cols.map((c) => `${c} = ?`).join(", ")}, note = ? WHERE tenant = ? AND id = ?`)
      .bind(...cols.map((c) => stats[c] ?? 0), note, this.tenant, runId)
      .run();
  }
}
