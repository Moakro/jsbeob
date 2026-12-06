// 위키 표시 220종 분류안(P1b, 오너 결정 2026-12-05 반영본) → 공용 장소·인물·용어 사전 시드(core/entity-seed.ts).
//
// 한 번 만들어 저장소에 넣어 둔 파일을 다시 만들 때만 쓴다(시험은 이 스크립트를 부르지 않는다).
//   node link-engine/scripts/build-entity-seed.mjs --csv <P1b 분류안.csv>
//
// 규칙(설계 4.7, 오너 결정 2026-12-05·12-06 — docs/design/link-engine.md):
//  - CSV 한 줄 = 화면 이름(별칭) 하나. 같은 '대상' 끼리 사전 대상 하나로 묶는다.
//  - 오너 결정 1: 화은당 = 강순임 한 인물(대상 '화은당'·'강순임 / 화은당' → 강순임).
//  - 오너 결정 2: 대선생·강증산·미륵존불(彌勒尊佛) = 강증산 한 인물. 일반 칭호(상제·옥황상제·미륵불·미륵존불·彌勒尊佛)는
//    위키 표시에서만 잇고(mode 'editor') 표시 없는 글 자동 찾기에는 쓰지 않는다.
//  - 오너 결정 3: 4대 명당 = 장소, 남조선 = 용어(분류안 그대로).
//  - '연결 안 함'(權氏) 은 사전에만 두고 잇지 않는다(mode 'none').
//  - 동명 주의(요약.md): 대흥리·백암리·와룡리·원평은 같은 글에 지역 이름이 함께 나올 때만 확실(context), 간지 연도·
//    상생·상극·일심·선도·해인·구암, 그리고 확신 낮음 항목은 자동 찾기에서 늘 대기(mode 'caution').
//  - 표시 오류 '[시천주'·'[천지대신문'(`[[[시천주]]]` 꼴)은 앞 '[' 를 떼어 시천주·천지대신문으로 합친다.
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, a) => (v.startsWith("--") ? [...acc, [v.slice(2), a[i + 1]]] : acc), []));
if (!args.csv) {
  console.error("사용법: --csv <분류안.csv> [--out link-engine/core/entity-seed.ts]");
  process.exit(2);
}
const OUT = args.out ?? path.join(path.dirname(new URL(import.meta.url).pathname), "../core/entity-seed.ts");

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") row.push(cell), (cell = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell), rows.push(row), (row = []), (cell = "");
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

const rows = parseCsv(fs.readFileSync(args.csv, "utf8").replace(/^﻿/, ""));
const head = rows[0];
const col = (name) => {
  const i = head.indexOf(name);
  if (i < 0) throw new Error(`CSV 에 '${name}' 칸이 없습니다`);
  return i;
};
const C = { name: col("이름"), target: col("대상(위키 표시)"), hanja: col("한자(짝)"), kind: col("분류"), marks: col("표시 수"), moakro: col("모악로 지명 사전 일치"), conf: col("확신") };

const MERGE = { "강순임 / 화은당": "강순임", 화은당: "강순임", 대선생: "강증산", 미륵존불: "강증산", "[시천주": "시천주", "[천지대신문": "천지대신문" };
const KIND = { 인물: "person", 장소: "place", 용어: "term", "연도·때": "term", "연결 안 함": "person" };
const GENERAL_TITLES = new Set(["상제", "옥황상제", "미륵불", "미륵존불", "彌勒尊佛"]);
/** 공용에서는 위키 표시에서만(리뷰 #117-2): 다른 사용처(다른 교단)에서는 '상제님'·'대선생'이 다른 대상일 수 있다.
 *  jsbeob 은 사용처 덮어쓰기(core/entity-overrides.ts)로 자동 찾기를 켠다 */
const SHARED_EDITOR_ONLY = new Set(["상제님", "대선생"]);
const REGION = ["고부", "古阜", "태인", "泰仁", "정읍", "井邑", "김제", "金堤", "금구", "金溝", "전주", "全州", "부안", "扶安", "모악산", "母嶽山"];
const CONTEXT_PLACES = new Set(["대흥리", "백암리", "와룡리", "원평"]);
const CAUTION_NAMES = new Set(["상생", "相生", "상극", "相克", "일심", "一心", "선도", "仙道", "해인", "海印", "구암"]);
/** 오너 결정으로 확신 낮음이 풀린 화면 이름(자동 찾기에 써도 됨) */
const DECIDED = new Set(["화은당", "화은당선사님", "화은당 선사", "화은당선사", "오선위기", "五仙圍碁", "군신봉조", "君臣奉詔", "선녀직금", "仙女織錦", "호승예불"]);
const TITLE = { "걸-주": "걸·주", "요-당요": "당요", "천하-일가": "천하일가", "불선유-공사": "불선유 공사", "권씨-모친": "권씨 모친" };

const ents = new Map();
for (const r of rows.slice(1)) {
  const rawTarget = r[C.target].trim();
  const id = MERGE[rawTarget] ?? rawTarget;
  const name = r[C.name].trim().replace(/^\[+/, "");
  const cls = r[C.kind].trim();
  const kind = KIND[cls];
  if (!kind) throw new Error(`분류 '${cls}' 를 모릅니다(${name})`);
  const e = ents.get(id) ?? { kind, id, title: TITLE[id] ?? (/-\d{4}$/.test(id) ? id.replace(/-(\d{4})$/, "($1)") : id), hanja: null, aliases: new Map(), marks: 0, moakro: null, year: cls === "연도·때", context: null };
  if (e.kind !== kind) throw new Error(`대상 '${id}' 의 분류가 둘(${e.kind}, ${kind})`);
  e.marks += Number(r[C.marks]) || 0;
  const hj = r[C.hanja].trim();
  if (hj && /[㐀-鿿]/.test(hj) && /[가-힣]/.test(name) && !e.hanja && /^[㐀-鿿]+$/.test(hj)) e.hanja = hj;
  if (r[C.moakro].trim()) e.moakro = r[C.moakro].trim();
  let mode = "auto";
  if (cls === "연결 안 함") mode = "none";
  else if (GENERAL_TITLES.has(name) || SHARED_EDITOR_ONLY.has(name)) mode = "editor";
  else if (e.year || CAUTION_NAMES.has(name)) mode = "caution";
  else if (r[C.conf].trim() === "낮음" && !DECIDED.has(name) && !rawTarget.startsWith("[")) mode = "caution"; // '[시천주' 낮음은 표시 오류 탓
  if (CONTEXT_PLACES.has(name)) e.context = REGION;
  const prev = e.aliases.get(name);
  // 같은 이름이 두 줄이면(표시 오류 합침) 더 조심스러운 쪽
  const rank = { none: 0, editor: 1, caution: 2, auto: 3 };
  if (!prev || rank[mode] < rank[prev]) e.aliases.set(name, mode);
  ents.set(id, e);
}

const order = { person: 0, place: 1, term: 2 };
const list = [...ents.values()].sort((a, b) => order[a.kind] - order[b.kind] || (a.year === b.year ? 0 : a.year ? 1 : -1) || a.id.localeCompare(b.id, "ko"));
const lit = (v) => JSON.stringify(v);
const lines = list.map((e) => {
  const parts = [`kind: ${lit(e.kind)}`, `id: ${lit(e.id)}`, `title: ${lit(e.title)}`];
  if (e.hanja) parts.push(`hanja: ${lit(e.hanja)}`);
  parts.push(`aliases: [${[...e.aliases].map(([a, m]) => `[${lit(a)}, ${lit(m)}]`).join(", ")}]`);
  if (e.context) parts.push(`context: ${lit(e.context)}`);
  if (e.year) parts.push(`year: true`);
  if (e.moakro) parts.push(`moakro: ${lit(e.moakro)}`);
  parts.push(`marks: ${e.marks}`);
  return `  { ${parts.join(", ")} },`;
});
const total = list.reduce((n, e) => n + e.marks, 0);
const src = `// 공용 장소·인물·용어 사전 시드 — 자동 생성(link-engine/scripts/build-entity-seed.mjs), 손으로 고치지 않는다.
// 원본: 위키 표시 220종 분류안(P1b, 오너 결정 2026-12-05 반영). 대상 ${list.length}개, 화면 이름 ${list.reduce((n, e) => n + e.aliases.size, 0)}개, 표시 ${total}개.
// mode: auto = 자동 찾기에 씀 / caution = 찾되 늘 대기(동명·일반어·확신 낮음) / editor = 위키 표시에서만(일반 칭호) / none = 잇지 않음.
// context: 같은 글에 이 낱말 중 하나가 있을 때만 확실(같은 이름 다른 마을). moakro: 모악로 지명 사전과 겹침(메모, 모악로 연결은 P9).

import type { EntitySeed } from "./entities.ts";

export const SHARED_ENTITIES: EntitySeed[] = [
${lines.join("\n")}
];
`;
fs.writeFileSync(OUT, src);
console.log(`wrote ${OUT}: 대상 ${list.length}, 표시 ${total}`);
