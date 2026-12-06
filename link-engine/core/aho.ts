// Aho-Corasick — 별칭 수백 개를 글자 한 번 훑기로 찾는다(설계 4.7, P6 성능).
// 사전을 깨어날 때 한 번 만들고(EntityDict), 출처마다 글 조각을 한 번씩만 훑는다. UTF-16 단위(한글·한자는 BMP).

export interface AhoHit {
  /** 끝 위치(글자 하나 뒤) */
  end: number;
  /** 만들 때 준 낱말 번호 */
  word: number;
}

export class AhoCorasick {
  private next: Map<number, number>[] = [new Map()];
  private fail: number[] = [0];
  /** 이 상태에서 끝나는 낱말들(실패 고리로 이어진 것 포함) */
  private out: number[][] = [[]];
  readonly words: string[];

  constructor(words: string[]) {
    this.words = words;
    words.forEach((w, i) => {
      if (!w) return;
      let s = 0;
      for (let k = 0; k < w.length; k++) {
        const c = w.charCodeAt(k);
        let t = this.next[s].get(c);
        if (t === undefined) {
          t = this.next.length;
          this.next.push(new Map());
          this.fail.push(0);
          this.out.push([]);
          this.next[s].set(c, t);
        }
        s = t;
      }
      this.out[s].push(i);
    });
    // 너비 우선으로 실패 고리
    const queue: number[] = [];
    for (const t of this.next[0].values()) queue.push(t);
    for (let qi = 0; qi < queue.length; qi++) {
      const s = queue[qi];
      for (const [c, t] of this.next[s]) {
        queue.push(t);
        let f = this.fail[s];
        while (f && !this.next[f].has(c)) f = this.fail[f];
        const g = this.next[f].get(c);
        this.fail[t] = g !== undefined && g !== t ? g : 0;
        if (this.out[this.fail[t]].length) this.out[t] = this.out[t].concat(this.out[this.fail[t]]);
      }
    }
  }

  /** 글자 안 모든 나타남(겹침 포함) */
  scan(text: string): AhoHit[] {
    const hits: AhoHit[] = [];
    let s = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      while (s && !this.next[s].has(c)) s = this.fail[s];
      s = this.next[s].get(c) ?? 0;
      const o = this.out[s];
      for (let k = 0; k < o.length; k++) hits.push({ end: i + 1, word: o[k] });
    }
    return hits;
  }
}
