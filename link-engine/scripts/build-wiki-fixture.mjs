// P6 재현율 시험 자료: 공개 서재 사본의 위키 표시가 있는 한글 원문 줄(t)만 뽑아 core/fixtures/wiki/t-lines.json 으로.
// 화면 HTML 에는 화면 이름만 남으므로 대상 이름은 P1b 분류안(화면 이름 → 대상)으로 되살린다 → `[[대상|화면 이름]]`.
// 풀이 줄(h)은 넣지 않는다 — 지금 jsbeob 연결부(P3 파서)가 t 줄만 엔진에 보내기 때문(정답 1,220개 기준, 오너 지시 2026-12-06).
//
//   node link-engine/scripts/build-wiki-fixture.mjs --snapshot <사본.json> --csv <P1b 분류안.csv>
import fs from "node:fs";
import path from "node:path";
import { htmlBlocks } from "./snapshot.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, a) => (v.startsWith("--") ? [...acc, [v.slice(2), a[i + 1]]] : acc), []));
if (!args.snapshot || !args.csv) {
  console.error("사용법: --snapshot <사본.json> --csv <분류안.csv> [--out link-engine/core/fixtures/wiki/t-lines.json]");
  process.exit(2);
}
const OUT = args.out ?? path.join(path.dirname(new URL(import.meta.url).pathname), "../core/fixtures/wiki/t-lines.json");
const csv = fs.readFileSync(args.csv, "utf8").replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
const head = csv[0].split(",");
const iName = head.indexOf("이름");
const iTarget = head.indexOf("대상(위키 표시)");
const target = new Map();
for (const line of csv.slice(1)) {
  const cells = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
  const t = cells[iTarget];
  // '강순임 / 화은당' 은 대상 둘(같은 인물)의 요약 — 원문 대상 이름은 '화은당'
  target.set(cells[iName], t.includes(" / ") ? t.split(" / ").pop() : t);
}

const snap = JSON.parse(fs.readFileSync(args.snapshot, "utf8"));
const rows = [];
let marks = 0;
for (const b of snap.library)
  for (const c of b.chapters)
    for (const bl of htmlBlocks(c.html, (alias) => target.get(alias) ?? target.get(`[${alias}`) ?? null)) {
      if (bl.type !== "verse") continue;
      for (const l of bl.lines) {
        if (!l.t.includes("[[")) continue;
        marks += (l.t.match(/\[\[/g) ?? []).length;
        rows.push({ book: b.title, chapter: c.id, block: bl.id, a: l.a, t: l.t });
      }
    }
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ note: `jsbeob 서재 공개 API 사본(${snap.fetched.slice(0, 10)})의 위키 표시가 있는 t 줄 — P6 재현율 정답(표시 ${marks}개)`, marks, lines: rows }, null, 0).replace(/\},\{/g, "},\n{"));
console.log(`wrote ${OUT}: 줄 ${rows.length}, 표시 ${marks}`);
