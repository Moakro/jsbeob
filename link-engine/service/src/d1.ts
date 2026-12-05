// D1 바인딩의 최소 타입(@cloudflare/workers-types 에 기대지 않는다 — link-engine 은 의존성 없이 돈다).

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: { changes?: number; last_row_id?: number; rows_read?: number; rows_written?: number };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

/** service binding(다른 Worker 부르기) */
export interface Fetcher {
  fetch(input: string | Request, init?: RequestInit): Promise<Response>;
}

export interface Env {
  LINK_DB: D1Database;
  /** 사용처 알림(5.6)용 service binding — link_tenants.webhook 의 'binding:<이름>/<경로>' 가 가리킨다(jsbeob: JSBEOB_API) */
  [binding: string]: unknown;
  /** 실행기 예산 덮어쓰기(시험용, wrangler dev --var). 운영은 비워 둔다 → 5.4 기본값 */
  RUN_MAX_SOURCES?: string;
  RUN_MAX_QUERIES?: string;
  RUN_MAX_CPU_MS?: string;
}

/** batch 를 나눠 보낸다(문장 수가 많을 때) */
export async function batchAll(db: D1Database, stmts: D1PreparedStatement[], size = 50): Promise<void> {
  for (let i = 0; i < stmts.length; i += size) await db.batch(stmts.slice(i, i + size));
}
