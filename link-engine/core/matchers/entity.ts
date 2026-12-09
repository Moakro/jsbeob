// 장소·인물·용어 matcher + 판정(설계 4.7, 오너 결정 7, P6).
//
// 찾기: 사전 별칭(EntityDict.automaton)으로 글 조각을 한 번 훑고, 글자 경계를 본다.
//   - 한글로 시작하는 별칭: 앞 글자가 한글이면 낱말 일부 → 버림.
//   - 한글로 끝나는 별칭: 뒤가 한글이면 조사(이·가·은·는·을·를·의·에·께·와·과·도·만·로·으로·님 …)로 시작할 때만.
//   - 한자 별칭은 한문(띄어쓰기 없음) 안에서도 찾는다(開天地大神門).
//   - 겹치면 왼쪽·긴 것 먼저. 사이트 링크 `[문구](/경로)`·주석 `[n]`·편집진 표시 자리·사용처가 뺀 자리(fragment.skip — 경전 풀이 줄)는 건드리지 않는다.
// 판정(확실함 = 자동):
//   - 별칭이 대상 하나로만 풀리고(합친 뒤), 그 대상에 사용처 화면이 있고, 2글자 넘고, 별칭 mode 가 auto 이고,
//     대상의 지역 조건(context)이 있으면 같은 글에 그 낱말이 있을 때.
//   - 같은 이름 대상 여럿 = 대기 P1, 2글자 이하 = 대기 P2, 동명 주의·일반어·확신 낮음(caution)·지역 조건 없음 = 대기 P3.
//   - 화면 없는 대상(공용 사전만) = 못 찾음(unresolved, 화면에 안 나옴). 자기 페이지 안 언급 = 만들지 않음.
//   - 사용처 설정 first_mention_only(jsbeob 켬): 한 글에서 대상마다 첫 언급만. 이미 이 글에 이어진 대상(편집진 위키 표시·
//     사람 승인)은 다시 잇지 않는다. 거절 지문(글·글자·대상)은 다시 만들지 않는다.

import type { EntityDict } from "../entities.ts";
import type { Fragment } from "../types.ts";

export const ENTITY_MATCHER = { id: "entity", version: "1" } as const;

/** 한글 이름 뒤에 붙어도 되는 조사·호칭(앞부분 일치) */
const JOSA = [
  "으로", "에서", "에게", "께서", "처럼", "보다", "부터", "까지", "마저", "조차", "하고", "한테",
  "이", "가", "은", "는", "을", "를", "의", "에", "께", "와", "과", "도", "만", "로", "라", "란", "님", "씨",
];
const HANGUL_RE = /[가-힣]/;
const isHangul = (c: string | undefined) => !!c && HANGUL_RE.test(c);
const INLINE_LINK_RE = /\[([^\[\]\n]+)\]\((\/(?!\/)[^\s()<>"]*)\)/g;
const NOTE_RE = /\[\d{1,3}\]/g;
const WIKI_RE = /\[\[[^\[\]]*\]\]/g;
const URL_RE = /https?:\/\/[^\s)]+/g;

export interface EntityMention {
  block: string;
  field: "text";
  surface: string;
  occurrence: number;
  start: number;
  end: number;
  /** 합친 뒤 후보 대상 key 들 */
  targets: { key: string; mode: "auto" | "caution" }[];
  /** 조각 순서(글 안 순서) */
  order: number;
}

/** 편집진이 이미 표시한 자리(위키 표시 등) — 블록별 [시작, 끝) */
export type Spans = Map<string, [number, number][]>;

function josaOk(text: string, at: number): boolean {
  if (!isHangul(text[at])) return true;
  for (const j of JOSA) if (text.startsWith(j, at)) return true;
  return false;
}

function blockedRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const re of [INLINE_LINK_RE, NOTE_RE, WIKI_RE, URL_RE]) for (const m of text.matchAll(re)) out.push([m.index!, m.index! + m[0].length]);
  return out;
}

/** 글 조각들에서 별칭 언급 찾기(경계·겹침 처리, 판정 전) */
export function findEntityMentions(fragments: Fragment[], dict: EntityDict, editorSpans: Spans = new Map()): EntityMention[] {
  if (!dict.matchAliases.length) return [];
  const aho = dict.automaton();
  const out: EntityMention[] = [];
  fragments.forEach((f, fi) => {
    if (f.field !== "text" || !f.text) return;
    const text = f.text;
    // 사용처가 뺀 자리(경전 풀이 줄 — 위키 표시만 쓰고 자동 찾기는 안 함, 오너 결정 2026-12-09)
    const blocked = [...blockedRanges(text), ...(editorSpans.get(f.block) ?? []), ...(f.skip ?? [])];
    const cands: { s: number; e: number; alias: string }[] = [];
    for (const h of aho.scan(text)) {
      const alias = aho.words[h.word];
      const s = h.end - alias.length;
      const e = h.end;
      if (isHangul(alias[0]) && isHangul(text[s - 1])) continue;
      if (isHangul(alias[alias.length - 1]) && !josaOk(text, e)) continue;
      cands.push({ s, e, alias });
    }
    if (!cands.length) return;
    // 왼쪽·긴 것 먼저, 겹치지 않게
    cands.sort((a, b) => a.s - b.s || b.e - a.e);
    const taken: [number, number][] = [];
    for (const c of cands) {
      if (taken.some(([a, b]) => c.s < b && a < c.e)) continue;
      taken.push([c.s, c.e]);
      if (blocked.some(([a, b]) => c.s < b && a < c.e)) continue;
      const targets = dict.targets(c.alias).map((t) => ({ key: t.key, mode: t.mode as "auto" | "caution" }));
      if (!targets.length) continue;
      out.push({ block: f.block, field: "text", surface: c.alias, occurrence: 0, start: c.s, end: c.e, targets, order: fi });
    }
  });
  // occurrence = 같은 블록·같은 글자의 몇 번째(글자 전체에서, 화면 감싸기의 찾기와 같은 셈)
  for (const m of out) {
    const t = fragments[m.order].text;
    let n = 0;
    let at = -1;
    while ((at = t.indexOf(m.surface, at + 1)) >= 0 && at <= m.start) n++;
    m.occurrence = Math.max(1, n);
  }
  return out;
}

export type EntityStatus = "auto" | "pending" | "unresolved";
export type EntityAmbiguity = "P1" | "P2" | "P3";

export interface EntityVerdict {
  mention: EntityMention;
  status: EntityStatus;
  ambiguity: EntityAmbiguity | null;
  /** 연결로 만들 대상(자동 1개 / 대기 여럿 / 못 찾음 1개) */
  targets: string[];
  reason: string | null;
}

export interface EntityJudgeOpts {
  srcKey: string;
  firstMentionOnly: boolean;
  /** 이 글에 이미 이어진 대상(편집진 위키 표시·사람 승인) */
  covered?: Set<string>;
  /** 이 글에서 거절한 대상인가(글·대상) */
  rejected?: (m: EntityMention, target: string) => boolean;
  /** 글 전체 글자(지역 조건 확인) */
  docText: string;
}

/** 판정 + 첫 언급만(글 안 순서대로) */
export function judgeEntities(mentions: EntityMention[], dict: EntityDict, o: EntityJudgeOpts): EntityVerdict[] {
  const covered = new Set(o.covered ?? []);
  const seenGroups = new Set<string>();
  const out: EntityVerdict[] = [];
  const sorted = [...mentions].sort((a, b) => a.order - b.order || a.start - b.start);
  for (const m of sorted) {
    // 자기 페이지 안의 언급은 잇지 않는다(그 이름이 자기 자신일 수 있으면 통째로)
    if (m.targets.some((t) => dict.isSelf(t.key, o.srcKey))) continue;
    let targets = m.targets.filter((t) => !o.rejected?.(m, t.key));
    if (!targets.length) continue;
    const paged = targets.filter((t) => dict.hasPage(t.key));
    if (!paged.length) {
      // 화면 없는 대상 — 못 찾음(대상 이름은 기억, 화면이 생기면 다시 본다)
      const t = targets[0].key;
      if (o.firstMentionOnly && covered.has(t)) continue;
      covered.add(t);
      out.push({ mention: m, status: "unresolved", ambiguity: null, targets: [t], reason: "화면 없는 대상" });
      continue;
    }
    if (targets.length > 1) {
      const group = targets.map((t) => t.key).sort().join("|");
      if (o.firstMentionOnly && (seenGroups.has(group) || paged.some((t) => covered.has(t.key)))) continue;
      seenGroups.add(group);
      // 후보 대상들도 첫 언급을 쓴 것으로 친다 — 같은 글에 같은 대상의 대기(P1)와 자동이 함께 생기지 않게(리뷰 #117-4)
      for (const t of paged) covered.add(t.key);
      out.push({ mention: m, status: "pending", ambiguity: "P1", targets: paged.map((t) => t.key), reason: "같은 이름 대상 여럿" });
      continue;
    }
    const t = paged[0];
    if (o.firstMentionOnly && covered.has(t.key)) continue;
    covered.add(t.key);
    const ctx = dict.context(t.key);
    let status: EntityStatus = "auto";
    let amb: EntityAmbiguity | null = null;
    let reason: string | null = null;
    if (t.mode === "caution") (status = "pending"), (amb = "P3"), (reason = "동명 주의·일반어");
    else if (ctx.length && !ctx.some((w) => o.docText.includes(w))) (status = "pending"), (amb = "P3"), (reason = "지역 이름이 함께 나오지 않음");
    else if (EntityDictShort(m.surface)) (status = "pending"), (amb = "P2"), (reason = "2글자 이하 이름");
    out.push({ mention: m, status, ambiguity: amb, targets: [t.key], reason });
  }
  return out;
}

const EntityDictShort = (s: string) => s.replace(/\s+/g, "").length <= 2;
