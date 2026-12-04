// 엔진 D1 시드 SQL(설계 3.8 '데이터 시드') — core 의 SEED(works.ts)를 표 행으로 바꾼다.
// migrations/0002_seed.sql 은 이 함수의 출력이고, 시험이 둘이 같은지 확인한다(손으로 고치지 않는다).
//   다시 만들기: node --experimental-strip-types link-engine/service/scripts/seed-sql.ts
// API 키는 시드에 넣지 않는다(scripts/key.mjs 로 만들어 따로 넣음).

import { SEED, type WorkDict } from "../../core/works.ts";

/** 처음 사용처(2.5). 시험용 사용처는 시드에 넣지 않는다(시험이 로컬 D1 에만 만든다) */
export const SEED_TENANTS: { tenant: string; name: string; config: Record<string, unknown> }[] = [
  { tenant: "shared", name: "공용 서재·사전", config: {} },
  { tenant: "jsbeob", name: "증산법종교 누리집(jsbeob.com)", config: { share_backlinks: false } },
];

/** 사용처 전용 작품(scope='tenant')을 가진 사용처 — 지금은 jsbeob 하나(60년사, 열린 질문 O6) */
export const SEED_TENANT_OWNER = "jsbeob";

const q = (v: unknown): string => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
};

export function seedRows(dict: WorkDict = SEED) {
  const ownerOf = new Map(dict.works.map((w) => [w.work, w.scope === "shared" ? "shared" : SEED_TENANT_OWNER]));
  const workOf = (target: string | null) => (target ? target.split("@")[0] : null);
  const works = dict.works.map((w, i) => ({
    tenant: ownerOf.get(w.work)!,
    work: w.work,
    title: w.title,
    default_edition: w.defaultEdition,
    numbering: w.numbering,
    meta: w.authors?.length ? JSON.stringify({ authors: w.authors }) : null,
    ord: i,
  }));
  const editions = dict.works.flatMap((w) =>
    w.editions.map((e) => ({ tenant: ownerOf.get(w.work)!, work: w.work, edition: e.edition, label: e.label, book_title: e.book, numbering_source: e.numberingSource })),
  );
  const aliases = dict.aliases.map((a, i) => {
    const meta: Record<string, unknown> = {};
    if (a.short) meta.short = true;
    if (a.requiresPrior) meta.requires_prior = a.requiresPrior;
    if (a.note) meta.note = a.note;
    const w = workOf(a.target);
    return {
      tenant: (w && ownerOf.get(w)) || "shared",
      alias: a.alias,
      kind: "work",
      target: a.target ?? "",
      qualifier: null as string | null,
      weight: a.weight,
      meta: Object.keys(meta).length ? JSON.stringify(meta) : null,
      ord: i,
    };
  });
  const qualifiers = dict.qualifiers.map((x, i) => ({
    tenant: ownerOf.get(x.work) ?? "shared",
    alias: x.work,
    kind: "work",
    target: x.target ?? "",
    qualifier: x.qualifier,
    weight: x.target ? 1 : -1,
    meta: x.note ? JSON.stringify({ note: x.note }) : null,
    ord: 1000 + i,
  }));
  return { works, editions, aliases: [...aliases, ...qualifiers] };
}

export function seedSql(dict: WorkDict = SEED): string {
  const r = seedRows(dict);
  const out = [
    "-- 자료 연결 엔진 엔진 D1 시드 — 자동 생성(link-engine/service/src/seed.ts), 손으로 고치지 않는다.",
    "-- 공용 작품·판본·책 별칭(tenant='shared') + jsbeob 전용 작품(60년사). 위치 색인·글 조각은 사용처 보내기로 채운다.",
    "-- 여러 번 돌려도 같은 결과(INSERT OR REPLACE).",
  ];
  for (const t of SEED_TENANTS)
    out.push(`INSERT OR IGNORE INTO link_tenants (tenant, name, config) VALUES (${q(t.tenant)}, ${q(t.name)}, ${q(JSON.stringify(t.config))});`);
  for (const w of r.works)
    out.push(`INSERT OR REPLACE INTO link_works (tenant, work, title, default_edition, numbering, meta, ord) VALUES (${[w.tenant, w.work, w.title, w.default_edition, w.numbering, w.meta, w.ord].map(q).join(", ")});`);
  for (const e of r.editions)
    out.push(`INSERT OR REPLACE INTO link_editions (tenant, work, edition, label, book_title, numbering_source) VALUES (${[e.tenant, e.work, e.edition, e.label, e.book_title, e.numbering_source].map(q).join(", ")});`);
  for (const a of r.aliases)
    out.push(`INSERT OR REPLACE INTO link_aliases (tenant, alias, kind, target, qualifier, weight, meta, ord) VALUES (${[a.tenant, a.alias, a.kind, a.target, a.qualifier, a.weight, a.meta, a.ord].map(q).join(", ")});`);
  return out.join("\n") + "\n";
}
