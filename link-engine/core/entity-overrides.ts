// 사용처별 공용 사전 덮어쓰기(설계 2.5 '사전 덮어쓰기', 리뷰 #117-2) — 손으로 고친다. service/src/seed.ts 가 0005 마이그레이션 행으로 만든다.
// 공용 사전에서 위키 표시에서만 쓰는 이름(mode editor)을 그 사용처에서만 자동 찾기에 쓴다.
// jsbeob: '상제님'·'대선생'은 jsbeob 글에서 늘 증산상제님(강증산)이므로 자동. 오너가 jsbeob 에서도 끄라고 하면 그 줄만 지우고
// 마이그레이션을 다시 만들면 된다(운영은 `DELETE FROM link_aliases WHERE tenant='jsbeob' AND alias='상제님' AND target='shared:person/강증산'`).

import type { AliasMode } from "./entities.ts";

export interface AliasOverride {
  tenant: string;
  alias: string;
  /** 공용 대상 key */
  target: string;
  mode: AliasMode;
}

export const TENANT_ALIAS_OVERRIDES: AliasOverride[] = [
  { tenant: "jsbeob", alias: "상제님", target: "shared:person/강증산", mode: "auto" },
  { tenant: "jsbeob", alias: "대선생", target: "shared:person/강증산", mode: "auto" },
];

/** 덮어쓰기 → 사전 별칭 행(EntityDict 입력) */
export const overrideAliases = (tenant: string) =>
  TENANT_ALIAS_OVERRIDES.filter((o) => o.tenant === tenant).map((o) => ({ alias: o.alias, target: o.target, mode: o.mode, weight: 1, tenant: o.tenant }));
