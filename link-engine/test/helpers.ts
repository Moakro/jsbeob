import fs from "node:fs";
import { analyzeSource, MemoryLociStore, SEED, type Fragment, type LibraryBook, type SourceDoc, type SourceResult } from "../core/index.ts";

const FIX = new URL("../core/fixtures/stage1/", import.meta.url);
const read = (name: string) => JSON.parse(fs.readFileSync(new URL(name, FIX), "utf8"));

export interface Stage1Candidate {
  kind: "quote" | "text";
  doc: string;
  doc_title: string;
  block: string;
  para: number | null;
  label: string | null;
  book: string | null;
  pyeon: number | null;
  jang: number | string | null;
  jeol: number | null;
  existing: [string, string, string | null] | null;
  class: string;
  target?: { ch_id: string; anchor: string | null; chapter_level: boolean };
  is_list?: boolean;
  is_note?: boolean;
}

let cache: { sources: SourceDoc[]; library: LibraryBook[]; candidates: Stage1Candidate[] } | null = null;
export function stage1() {
  cache ??= { sources: read("sources.json"), library: read("library.json").books, candidates: read("candidates.json") };
  return cache;
}

let store: MemoryLociStore | null = null;
export function stage1Store(): MemoryLociStore {
  store ??= new MemoryLociStore(SEED, stage1().library);
  return store;
}

let results: Map<string, SourceResult> | null = null;
/** 1단계 출처 글 14편을 엔진에 돌린 결과(글 id → 결과) */
export async function stage1Results(): Promise<Map<string, SourceResult>> {
  if (results) return results;
  const m = new Map<string, SourceResult>();
  for (const s of stage1().sources) m.set(s.key.slice(s.key.indexOf(":") + 1), await analyzeSource(s, { loci: stage1Store() }));
  results = m;
  return m;
}

/** 시험용 출처 자료 한 편: 글 문단만 */
export function doc(...fragments: (Fragment | string)[]): SourceDoc {
  return {
    key: "article:test",
    fragments: fragments.map((f, i) => (typeof f === "string" ? { block: `b${i}`, field: "text", text: f } : f)),
  };
}
