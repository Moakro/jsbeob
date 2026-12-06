// 장소·인물·용어 사전(설계 2.5·2.6 공용/사용처 사전, 3.7 위키 표시 씨앗, 4.7 확실함 기준).
//
//  - 공용 사전(tenant='shared') = 위키 표시 220종 분류안(entity-seed.ts). 대상 key = 'shared:<kind>/<id>'.
//  - 사용처 사전 = 사용처가 보낸 자기 대상(PUT /v1/entities). 화면(페이지)이 있는 대상이다. key = '<tenant>:<kind>/<id>'.
//  - 합치기: 사용처 대상이 공용 대상을 '대신'하면(meta.same_as, 없으면 같은 종류·같은 이름) 공용 대상으로 가는 언급은
//    모두 사용처 대상으로 간다. 종류가 다르면 합치지 않는다 → 인물 '화은당'(강순임) ≠ 건물 '화은당'(오너 결정 1).
//  - 별칭 mode: auto(자동 찾기) / caution(찾되 늘 대기) / editor(위키 표시에서만 — 일반 칭호, 오너 결정 2) / none(잇지 않음).
//    사용처 별칭 weight<0 = 금지(그 글자로 공용 대상을 찾지 않음).
//  - 깨어날 때 사용처마다 한 번 만들고(별칭 Aho-Corasick 포함) 출처마다 다시 쓴다(P6 성능).

import { AhoCorasick } from "./aho.ts";
import { hash64 } from "./normalize.ts";

export type EntityKind = "place" | "person" | "term";
export type AliasMode = "auto" | "caution" | "editor" | "none";

/** 공용 사전 시드 한 대상(entity-seed.ts, scripts/build-entity-seed.mjs 가 만듦) */
export interface EntitySeed {
  kind: EntityKind;
  id: string;
  title: string;
  hanja?: string;
  aliases: [string, AliasMode][];
  /** 같은 글에 이 낱말 중 하나가 있을 때만 확실(같은 이름 다른 마을) */
  context?: string[];
  year?: boolean;
  /** 모악로 지명 사전과 겹침(메모) */
  moakro?: string;
  /** 위키 표시 수(분류안) */
  marks?: number;
}

/** 사전 한 대상(공용·사용처 공통 모양) */
export interface EntityDef {
  key: string;
  tenant: string;
  kind: EntityKind;
  id: string;
  title: string;
  url: string | null;
  /** 같은 글에 이 낱말 중 하나가 있어야 확실 */
  context: string[] | null;
  /** 이 대상 자신의 출처 키(자기 페이지 — 잇지 않음). 사용처 대상은 id 와 meta.self_keys */
  selfKeys: string[];
  /** 사용처 대상이 대신하는 공용 대상 key. null = 자동(같은 종류·같은 이름) */
  sameAs: string[] | null;
}

export interface EntityAliasDef {
  alias: string;
  target: string;
  mode: AliasMode;
  weight: number;
  /** 이 별칭 행을 가진 사용처(link_aliases.tenant). 없으면 대상의 사용처. 사용처 행이 공용 대상을 가리키면 '덮어쓰기'(그 사용처에서만 mode 를 바꿈) */
  tenant?: string;
}

export const SHARED = "shared";
export const entityKey = (tenant: string, kind: string, id: string) => `${tenant}:${kind}/${id}`;

export function parseEntityKey(key: string): { tenant: string; kind: string; id: string } | null {
  const c = key.indexOf(":");
  const s = key.indexOf("/", c + 1);
  if (c < 0 || s < 0) return null;
  return { tenant: key.slice(0, c), kind: key.slice(c + 1, s), id: key.slice(s + 1) };
}

/** 시드 → 공용 대상·별칭 */
export function seedEntities(seed: EntitySeed[]): { entities: EntityDef[]; aliases: EntityAliasDef[] } {
  const entities: EntityDef[] = [];
  const aliases: EntityAliasDef[] = [];
  for (const e of seed) {
    const key = entityKey(SHARED, e.kind, e.id);
    entities.push({ key, tenant: SHARED, kind: e.kind, id: e.id, title: e.title, url: null, context: e.context ?? null, selfKeys: [], sameAs: null });
    for (const [alias, mode] of e.aliases) aliases.push({ alias, target: key, mode, weight: 1 });
  }
  return { entities, aliases };
}

/** 한 언급 후보(합친 뒤의 대상) */
export interface AliasTarget {
  key: string;
  mode: AliasMode;
}

const HANGUL = /[가-힣]/;

/** 위키 표시 대상 이름 정리: `[[[시천주]]]` 꼴 표시 오류의 '[' ']' 를 뗀다(본문은 고치지 않음) */
export const cleanWikiName = (s: string) => s.replace(/^\[+|\]+$/g, "").trim();

export class EntityDict {
  readonly tenant: string;
  readonly entities = new Map<string, EntityDef>();
  /** 공용 key → 그것을 대신하는 사용처 key */
  private canon = new Map<string, string>();
  /** 별칭 → 합친 뒤 대상들(자동 찾기·위키 풀이 모두) */
  private byAlias = new Map<string, AliasTarget[]>();
  /** 공용 별칭만(위키 표시 풀이 — 위키 대상은 공용 분류의 이름이다) */
  private sharedByAlias = new Map<string, string[]>();
  private sharedById = new Map<string, string>();
  /** 자동 찾기에 쓰는 별칭(auto·caution) */
  readonly matchAliases: string[];
  private aho: AhoCorasick | null = null;
  private _hash: string | null = null;

  constructor(tenant: string, entities: EntityDef[], aliases: EntityAliasDef[]) {
    this.tenant = tenant;
    for (const e of entities) if (e.tenant === SHARED || e.tenant === tenant) this.entities.set(e.key, e);
    const own = (a: EntityAliasDef) => this.entities.get(a.target);
    const rowTenant = (a: EntityAliasDef) => a.tenant ?? own(a)?.tenant;
    const shared = aliases.filter((a) => rowTenant(a) === SHARED && own(a)?.tenant === SHARED);
    // 사용처 행: 자기 대상의 별칭 + 공용 대상 덮어쓰기(예: jsbeob 에서만 '상제님' 자동 — 공용은 editor)
    const mine = aliases.filter((a) => rowTenant(a) === tenant && tenant !== SHARED && !!own(a));

    for (const a of shared) {
      if (a.mode === "none") continue;
      const list = this.sharedByAlias.get(a.alias) ?? [];
      if (!list.includes(a.target)) list.push(a.target);
      this.sharedByAlias.set(a.alias, list);
    }
    for (const e of this.entities.values()) if (e.tenant === SHARED) this.sharedById.set(e.id, e.key);

    // 합치기: 사용처 대상(정렬해서 결정적으로) → 공용 대상
    const tenantEnts = [...this.entities.values()].filter((e) => e.tenant !== SHARED).sort((x, y) => x.key.localeCompare(y.key));
    for (const e of tenantEnts) {
      let targets: string[];
      if (e.sameAs) {
        targets = e.sameAs.map((s) => (s.includes(":") ? s : `${SHARED}:${s}`)).filter((k) => this.entities.get(k)?.tenant === SHARED);
      } else {
        // 같은 종류에서 이름(제목·별칭)이 공용 별칭과 같은 것(일반 칭호 editor 도 이름으로는 맞춘다)
        const names = new Set([e.title, ...mine.filter((a) => a.target === e.key && a.weight > 0).map((a) => a.alias)]);
        targets = [];
        for (const n of names)
          for (const k of this.sharedByAlias.get(n) ?? []) if (this.entities.get(k)!.kind === e.kind && !targets.includes(k)) targets.push(k);
      }
      // 한 공용 대상은 사용처 대상 하나로(먼저 정한 것 — 제목이 공용 제목과 같은 것이 먼저)
      targets.sort((x, y) => Number(this.entities.get(y)!.title === e.title) - Number(this.entities.get(x)!.title === e.title));
      for (const k of targets) if (!this.canon.has(k)) this.canon.set(k, e.key);
    }

    // 별칭 목록: 공용(합친 대상으로) → 사용처(같은 대상이면 사용처 mode 가 이김, 금지 별칭은 공용 것을 끈다)
    const forbidden = new Set(mine.filter((a) => a.weight < 0).map((a) => a.alias));
    const put = (alias: string, key: string, mode: AliasMode, override: boolean) => {
      const list = this.byAlias.get(alias) ?? [];
      const i = list.findIndex((x) => x.key === key);
      if (i < 0) list.push({ key, mode });
      else if (override) list[i] = { key, mode };
      this.byAlias.set(alias, list);
    };
    for (const a of shared) {
      if (a.mode === "none" || forbidden.has(a.alias)) continue;
      put(a.alias, this.canonical(a.target), a.mode, false);
    }
    // 공용에서 위키 표시에서만 쓰는 이름(일반 칭호 등)은 사용처 대상 별칭(소개 글 meta.aliases 등)으로 들어와도 자동 찾기를 켜지 않는다 —
    // 켜려면 공용 대상 덮어쓰기 행으로 분명히(리뷰 #117-2)
    const sharedQuiet = new Set(shared.filter((a) => a.mode === "editor" || a.mode === "none").map((a) => a.alias));
    for (const a of mine) {
      if (a.weight <= 0 || a.mode === "none") continue;
      if (own(a)!.tenant === SHARED) put(a.alias, this.canonical(a.target), a.mode, true);
      else put(a.alias, a.target, sharedQuiet.has(a.alias) && a.mode === "auto" ? "editor" : a.mode, true);
    }
    this.matchAliases = [...this.byAlias.keys()].filter((al) => al.length > 0 && this.byAlias.get(al)!.some((t) => t.mode === "auto" || t.mode === "caution")).sort();
  }

  /** 공용 대상 → 그것을 대신하는 사용처 대상(없으면 그대로) */
  canonical(key: string): string {
    return this.canon.get(key) ?? key;
  }

  /** 대상의 지역 조건(합친 공용 대상 것 포함) */
  context(key: string): string[] {
    const out = [...(this.entities.get(key)?.context ?? [])];
    for (const [k, v] of this.canon) if (v === key) out.push(...(this.entities.get(k)?.context ?? []));
    return out;
  }

  /** 사용처 화면이 있는 대상인가(사용처 대상 = 페이지) */
  hasPage(key: string): boolean {
    const e = this.entities.get(key);
    return !!e && e.tenant !== SHARED;
  }

  /** 자동 찾기 후보(합친 뒤, auto·caution) */
  targets(alias: string): AliasTarget[] {
    return (this.byAlias.get(alias) ?? []).filter((t) => t.mode === "auto" || t.mode === "caution");
  }

  /**
   * 위키 표시 `[[대상|화면 이름]]` → 대상 key(합친 뒤). 위키 대상 이름은 공용 분류(220종)의 이름이므로 공용 사전에서만 찾고,
   * 그다음 합치기로 사용처 대상에 간다 — 그래서 인물 표시는 이름이 같은 건물로 가지 않는다(오너 결정 1).
   * 못 풀면 null(사전에 없는 이름).
   */
  resolveWiki(target: string, surface?: string): string | null {
    const t = cleanWikiName(target);
    const byId = this.sharedById.get(t);
    if (byId) return this.canonical(byId);
    for (const name of [t, surface ? cleanWikiName(surface) : ""]) {
      if (!name) continue;
      const list = this.sharedByAlias.get(name) ?? [];
      if (list.length === 1) return this.canonical(list[0]);
    }
    // 공용 분류에 없는 이름 — 사용처 대상 하나로만 풀리면 그것(예: 장소 이름 그대로 표시한 [[천하전]])
    if (!this.sharedByAlias.has(t)) {
      const own = (this.byAlias.get(t) ?? []).filter((x) => this.entities.get(x.key)?.tenant !== SHARED);
      if (own.length === 1) return own[0].key;
    }
    return null;
  }

  /** 별칭 Aho-Corasick(한 번만 만든다) */
  automaton(): AhoCorasick {
    this.aho ??= new AhoCorasick(this.matchAliases);
    return this.aho;
  }

  /** 사전 지문 — 바뀌면 이 사용처 출처를 밤마다 조금씩 다시 본다(5.2-4) */
  hash(): string {
    if (this._hash) return this._hash;
    const parts: string[] = [];
    for (const al of [...this.byAlias.keys()].sort()) parts.push(`${al}=${this.byAlias.get(al)!.map((t) => `${t.key}:${t.mode}`).sort().join(",")}`);
    for (const k of [...this.canon.keys()].sort()) parts.push(`~${k}>${this.canon.get(k)}`);
    for (const e of [...this.entities.values()].sort((x, y) => x.key.localeCompare(y.key)))
      if (e.context?.length || e.selfKeys.length) parts.push(`@${e.key}|${(e.context ?? []).join(",")}|${e.selfKeys.join(",")}`);
    this._hash = hash64(parts.join("\n")).slice(0, 8);
    return this._hash;
  }

  /** 이 출처가 이 대상 자신의 페이지인가(자기 페이지 안 언급은 잇지 않음) */
  isSelf(key: string, srcKey: string): boolean {
    const e = this.entities.get(key);
    if (!e || e.tenant === SHARED) return false;
    return e.id === srcKey || e.selfKeys.includes(srcKey);
  }

  /** 한글 글자 수(공백 뺀) — 2글자 이하는 대기(4.7) */
  static short(alias: string): boolean {
    return alias.replace(/\s+/g, "").length <= 2;
  }

  static hangulEdge(alias: string): { start: boolean; end: boolean } {
    return { start: HANGUL.test(alias[0] ?? ""), end: HANGUL.test(alias[alias.length - 1] ?? "") };
  }
}
