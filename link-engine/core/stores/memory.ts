// ports 의 메모리 구현 — 시험·dry-run 용. 서재 장 글(ChapterInput)을 받아 판본 색인을 만든다.

import { EditionIndex, type ChapterInput } from "../loci.ts";
import type { LociStore } from "../ports.ts";
import { editionOfBook, type WorkDict } from "../works.ts";

export interface LibraryBook {
  title: string;
  chapters: ChapterInput[];
}

export class MemoryLociStore implements LociStore {
  private dict: WorkDict;
  private books = new Map<string, ChapterInput[]>();
  private cache = new Map<string, EditionIndex | null>();

  constructor(dict: WorkDict, library: LibraryBook[]) {
    this.dict = dict;
    for (const b of library) {
      const hit = editionOfBook(dict, b.title);
      if (hit) this.books.set(`${hit[0].work}@${hit[1].edition}`, b.chapters);
    }
  }

  async dictionary(): Promise<WorkDict> {
    return this.dict;
  }

  async edition(work: string, edition: string): Promise<EditionIndex | null> {
    const key = `${work}@${edition}`;
    if (this.cache.has(key)) return this.cache.get(key)!;
    const w = this.dict.works.find((x) => x.work === work);
    const e = w?.editions.find((x) => x.edition === edition);
    const chapters = this.books.get(key);
    const idx = w && e && chapters ? EditionIndex.fromChapters(w, e, chapters) : null;
    this.cache.set(key, idx);
    return idx;
  }
}
