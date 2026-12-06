// 출처 하나당 CPU 재기(P6 성능, 설계 5.4) — 공개 API 사본을 엔진 core 에 돌려 출처마다 걸린 CPU 시간을 잰다.
// D1 왕복은 빼고 core(찾기·맞추기·판정)만 잰다. 깨어날 때 한 번 하는 일(책 색인·사전 만들기)은 따로 적는다.
//
//   node --experimental-strip-types link-engine/scripts/bench-sources.mjs --snapshot <사본.json> \
//        [--core <다른 저장소의 link-engine/core/index.ts>] [--repeat 3] [--json out.json]
// --core 로 main 의 core 를 주면 P6 전(경전 인용만) 값을 같은 입력으로 잴 수 있다(그 core 에 사전이 없으면 인용만).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { snapshotEntities, snapshotInputs } from "./snapshot.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, a) => (v.startsWith("--") ? [...acc, [v.slice(2), a[i + 1]]] : acc), []));
if (!args.snapshot) {
  console.error("사용법: --snapshot <prod.json> [--core <core/index.ts>] [--repeat 3] [--json <out>]");
  process.exit(2);
}
const corePath = args.core ? path.resolve(args.core) : path.join(path.dirname(new URL(import.meta.url).pathname), "../core/index.ts");
const core = await import(pathToFileURL(corePath).href);
const snap = JSON.parse(fs.readFileSync(args.snapshot, "utf8"));
const { library, sources } = snapshotInputs(snap);
const repeat = Number(args.repeat ?? 3);

/** jsbeob 인물 소개 글 → 공용 인물(jsbeob-api/link/entities.ts PERSON_SAME_AS 와 같게) */
const PERSON_SAME_AS = { "jeungsan-sangje": "person/강증산", hwaeundang: "person/강순임", guam: "person/김병철" };

const now = () => performance.now();
const t0 = now();
const store = new core.MemoryLociStore(core.SEED, library);
// 깨어날 때 한 번: 인용된 책 색인(여기서는 서재 전부)
for (const w of core.SEED.works) for (const e of w.editions) await store.edition(w.work, e.edition);
const tLoci = now() - t0;

let dict = null;
let tDict = 0;
if (core.EntityDict && !args["no-entities"]) {
  const t1 = now();
  const s = core.seedEntities(core.SHARED_ENTITIES);
  const ents = snapshotEntities(snap, PERSON_SAME_AS);
  const tEnt = ents.map((e) => ({ key: `jsbeob:${e.kind}/${e.id}`, tenant: "jsbeob", kind: e.kind, id: e.id, title: e.title, url: null, context: null, selfKeys: e.meta.self_keys ?? [], sameAs: e.meta.same_as ?? null }));
  const tAl = ents.flatMap((e) => [...new Set(e.aliases)].map((a) => ({ alias: a, target: `jsbeob:${e.kind}/${e.id}`, mode: "auto", weight: 1 })));
  dict = new core.EntityDict("jsbeob", [...s.entities, ...tEnt], [...s.aliases, ...(core.overrideAliases ? core.overrideAliases("jsbeob") : []), ...tAl]);
  dict.automaton();
  tDict = now() - t1;
}

const per = new Map();
let totals = { links: 0, auto: 0, pending: 0, unresolved: 0, entity: 0 };
for (let r = 0; r < repeat; r++) {
  for (const s of sources) {
    const a = now();
    const res = await core.analyzeSource(s, { loci: store, ...(dict ? { entities: dict, firstMentionOnly: true } : {}) });
    const ms = now() - a;
    const prev = per.get(s.key) ?? { key: s.key, title: s.title, kind: s.kind, chars: s.fragments.reduce((n, f) => n + f.text.length, 0), ms: [], links: 0 };
    prev.ms.push(ms);
    if (r === 0) {
      prev.links = res.links.length;
      for (const l of res.links) {
        totals.links++;
        totals[l.status]++;
        if (l.tgtType === "entity") totals.entity++;
      }
    }
    per.set(s.key, prev);
  }
}
const rows = [...per.values()].map((x) => ({ ...x, med: x.ms.sort((a, b) => a - b)[Math.floor(x.ms.length / 2)] }));
const sum = rows.reduce((n, x) => n + x.med, 0);
const byKind = {};
for (const x of rows) {
  const k = (byKind[x.kind] ??= { n: 0, ms: 0, max: 0, maxKey: "" });
  k.n++;
  k.ms += x.med;
  if (x.med > k.max) (k.max = x.med), (k.maxKey = x.title);
}
const pct = (p) => {
  const v = rows.map((x) => x.med).sort((a, b) => a - b);
  return v[Math.min(v.length - 1, Math.floor(p * v.length))];
};
const out = {
  core: corePath,
  sources: rows.length,
  wake_setup_ms: { loci: +tLoci.toFixed(1), dict: +tDict.toFixed(1) },
  per_source_ms: { mean: +(sum / rows.length).toFixed(2), p50: +pct(0.5).toFixed(2), p90: +pct(0.9).toFixed(2), max: +Math.max(...rows.map((x) => x.med)).toFixed(2), total: +sum.toFixed(1) },
  by_kind: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, { n: v.n, mean: +(v.ms / v.n).toFixed(2), max: +v.max.toFixed(2), max_title: v.maxKey }])),
  links: totals,
  slowest: rows.sort((a, b) => b.med - a.med).slice(0, 5).map((x) => ({ title: x.title, ms: +x.med.toFixed(1), chars: x.chars })),
};
console.log(JSON.stringify(out, null, 2));
if (args.json) fs.writeFileSync(args.json, JSON.stringify(out, null, 2));
