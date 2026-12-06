// 엔진 D1 시드 SQL(설계 3.8 '데이터 시드') — core 의 SEED(works.ts)를 표 행으로 바꾼다.
// migrations/0002_seed.sql 은 이 함수의 출력이고, 시험이 둘이 같은지 확인한다(손으로 고치지 않는다).
//   다시 만들기: node --experimental-strip-types link-engine/service/scripts/seed-sql.ts
// API 키는 시드에 넣지 않는다(scripts/key.mjs 로 만들어 따로 넣음).

import { SHARED_ENTITIES } from "../../core/entity-seed.ts";
import { TENANT_ALIAS_OVERRIDES } from "../../core/entity-overrides.ts";
import type { EntitySeed } from "../../core/entities.ts";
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

// ── 공용 장소·인물·용어 사전(P6) → migrations/0005_entities.sql ──
// 위키 표시 220종 분류안(core/entity-seed.ts) 을 공용(tenant='shared') 대상·별칭 행으로. jsbeob 사용처 설정에 first_mention_only 를 켠다.

export function entityRows(seed: EntitySeed[] = SHARED_ENTITIES) {
  const entities = seed.map((e) => {
    const meta: Record<string, unknown> = {};
    if (e.hanja) meta.hanja = e.hanja;
    if (e.context?.length) meta.context = e.context;
    if (e.year) meta.year = true;
    if (e.moakro) meta.moakro = e.moakro;
    if (e.marks) meta.marks = e.marks;
    return { tenant: "shared", kind: e.kind, id: e.id, title: e.title, meta: Object.keys(meta).length ? JSON.stringify(meta) : null };
  });
  let ord = 0;
  const aliases = seed.flatMap((e) =>
    e.aliases.map(([alias, mode]) => ({ tenant: "shared", alias, kind: e.kind, target: `shared:${e.kind}/${e.id}`, weight: 1, meta: mode === "auto" ? null : JSON.stringify({ mode }), ord: ord++ })),
  );
  return { entities, aliases };
}

export function entitySeedSql(seed: EntitySeed[] = SHARED_ENTITIES): string {
  const r = entityRows(seed);
  const out = [
    "-- P6(2026-12-06) 공용 장소·인물·용어 사전 — 자동 생성(link-engine/service/src/seed.ts entitySeedSql), 손으로 고치지 않는다.",
    "-- 원본: 위키 표시 220종 분류안(오너 결정 2026-12-05 반영, core/entity-seed.ts). 사용처 대상(jsbeob 장소·인물)은 jsbeob 이 PUT /v1/entities 로 보낸다.",
    "-- 여러 번 돌려도 같은 결과(공용 사전 행을 지우고 다시 넣음). 운영(--remote)은 오너 승인 뒤.",
    "DELETE FROM link_aliases WHERE tenant = 'shared' AND kind <> 'work';",
    "DELETE FROM link_entities WHERE tenant = 'shared';",
  ];
  for (const e of r.entities) out.push(`INSERT INTO link_entities (tenant, kind, id, title, meta) VALUES (${[e.tenant, e.kind, e.id, e.title, e.meta].map(q).join(", ")});`);
  for (const a of r.aliases)
    out.push(`INSERT OR REPLACE INTO link_aliases (tenant, alias, kind, target, weight, meta, ord) VALUES (${[a.tenant, a.alias, a.kind, a.target, a.weight, a.meta, a.ord].map(q).join(", ")});`);
  out.push(...overrideLines());
  out.push("-- 글마다 첫 언급만(설계 4.7, 오너 결정 7) — jsbeob 켬");
  out.push(`UPDATE link_tenants SET config = json_set(CASE WHEN json_valid(config) THEN config ELSE '{}' END, '$.first_mention_only', json('true')) WHERE tenant = 'jsbeob';`);
  return out.join("\n") + "\n";
}

/** 사용처 덮어쓰기 행(core/entity-overrides.ts) — 공용에서 위키 표시에서만 쓰는 이름을 그 사용처에서만 자동 찾기에(리뷰 #117-2) */
function overrideLines(): string[] {
  const out = [
    "-- 사용처 덮어쓰기(core/entity-overrides.ts): 공용에서는 위키 표시에서만 쓰는 이름을 그 사용처에서만 자동 찾기에. 끄려면 그 행만 지운다",
    `DELETE FROM link_aliases WHERE tenant <> 'shared' AND kind <> 'work' AND target LIKE 'shared:%';`,
  ];
  for (const [i, o] of TENANT_ALIAS_OVERRIDES.entries()) {
    const kind = o.target.slice(o.target.indexOf(":") + 1, o.target.indexOf("/"));
    out.push(`INSERT OR REPLACE INTO link_aliases (tenant, alias, kind, target, weight, meta, ord) VALUES (${[o.tenant, o.alias, kind, o.target, 1, o.mode === "auto" ? null : JSON.stringify({ mode: o.mode }), i].map(q).join(", ")});`);
  }
  return out;
}

/**
 * migrations/0006_entity_overrides.sql — #117 리뷰 반영(2026-12-06). 0005 를 이미 넣은 D1(로컬)도 같은 상태가 되게:
 * 공용 별칭 mode 를 시드와 맞추고('상제님'·'대선생' → editor) 사용처 덮어쓰기 행을 넣는다. 0005 와 함께 돌려도 같은 결과.
 */
export function entityOverrideSql(seed: EntitySeed[] = SHARED_ENTITIES): string {
  const out = [
    "-- #117 리뷰 반영(2026-12-06) — 자동 생성(link-engine/service/src/seed.ts entityOverrideSql), 손으로 고치지 않는다.",
    "-- 공용 별칭 mode 를 시드(core/entity-seed.ts)와 맞추고, 사용처 덮어쓰기(core/entity-overrides.ts)를 넣는다. 여러 번 돌려도 같은 결과.",
  ];
  for (const e of seed)
    for (const [alias, mode] of e.aliases)
      out.push(`UPDATE link_aliases SET meta = ${q(mode === "auto" ? null : JSON.stringify({ mode }))} WHERE tenant = 'shared' AND alias = ${q(alias)} AND target = ${q(`shared:${e.kind}/${e.id}`)};`);
  out.push(...overrideLines());
  return out.join("\n") + "\n";
}
