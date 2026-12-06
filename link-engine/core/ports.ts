// 저장소 약속(설계 2.1 ports.ts). core 는 DB 를 모르고 이것만 안다.
// P2 엔진 서비스가 엔진 D1 로 구현한다(모든 질의는 인증에서 정해진 tenant 로만 묶임, 2.5).
// P1 에는 시험·dry-run 용 메모리 구현(stores/memory.ts)만 있다.

import type { EntityDict } from "./entities.ts";
import type { EditionIndex } from "./loci.ts";
import type { Ambiguity, LinkStatus, SourceDoc } from "./types.ts";
import type { WorkDict } from "./works.ts";

/** 바뀐 출처 자료와 받아 둔 글 조각(link_sources + link_dirty) */
export interface SourceStore {
  dirty(limit: number): Promise<string[]>;
  get(srcKey: string): Promise<SourceDoc | null>;
}

/** 작품·판본 사전과 위치 색인(link_works·link_editions·link_aliases·link_loci) — 사용처 전용 → 공용 순 */
export interface LociStore {
  dictionary(): Promise<WorkDict>;
  /** 한 판본 전체 색인. 한 번 깨어날 때 책마다 한 번만 부른다(5.4-4) */
  edition(work: string, edition: string): Promise<EditionIndex | null>;
}

/** 장소·인물·용어 사전(P6) — 공용 + 이 사용처, 합친 뒤. 깨어날 때 한 번 만든다 */
export interface EntityStore {
  entityDict(): Promise<EntityDict>;
}

/** 연결 표 한 줄 중 판정·바뀐 점 계산에 필요한 칸(3.2) */
export interface ExistingLink {
  id: string;
  mentionKey: string;
  fingerprint: string;
  tgtType: string;
  tgtId: string;
  origin: "engine" | "human" | "editor";
  status: LinkStatus | "approved" | "rejected" | "stale" | "reverted";
  ambiguity?: Ambiguity | null;
  score?: number | null;
  tgtAnchor?: string;
  tgtAnchorEnd?: string;
  /** 편집진 표시 자리·위키 다시 풀기용(P6) */
  matcher?: string;
  block?: string;
  field?: string;
  surface?: string;
  occurrence?: number;
  startAt?: number | null;
  /** 위키 표시 대상 이름(편집진 wiki 연결의 evidence.wiki) */
  wiki?: string | null;
}

export interface LinkStore {
  /** 한 출처의 기존 연결 */
  forSource(srcKey: string): Promise<ExistingLink[]>;
  /** 거절 지문(fingerprint) — 같은 글자·같은 대상은 다시 제안하지 않는다(오너 전제 1) */
  rejectedFingerprints(srcKey: string): Promise<Set<string>>;
}

/** 실행 기록(link_runs) */
export interface RunLog {
  start(trigger: "cron" | "manual", engineVer: string): Promise<number>;
  finish(runId: number, stats: Record<string, number>): Promise<void>;
}

/** 한 번 깨어날 때의 예산(5.4: CPU 20초·쿼리 300·자료 40) */
export interface Budget {
  remaining(): { cpuMs: number; queries: number; sources: number };
  spend(kind: "query" | "source", n?: number): void;
}
