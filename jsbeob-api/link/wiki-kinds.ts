// 경전 위키 표시 대상의 분류(P1b 위키 220종 분류안, 2026-12-05) — 이름 풀이(sync.ts wikiNames)가 엉뚱한 종류로 잇지 않게.
// 원본: ~/.orca/bots/zec/memory/drafts/wiki-220-분류/분류안.csv('인물'·'연결 안 함' 대상).
// 오너 결정(2026-12-05): 위키 표시 '화은당'·'강순임'은 한 인물이고 건물 '화은당'(jsbeob 장소·지도 장소)과 분리한다.
// 인물 사전 합치기는 P6 — 여기서는 인물 표시가 장소로 이어지지 않게만 막는다.
//   - 인물 대상은 jsbeob 장소·지도 장소로 풀지 않는다(예: 인물 '화은당'(강순임) ≠ 건물 '화은당'). 소개 글로는 풀 수 있다.
//   - '연결 안 함' 대상은 어디로도 풀지 않는다.
// 인물·장소 사전 matcher(P6)가 생기면 엔진 사전으로 옮긴다.

/** P1b 에서 '인물'로 분류된 위키 표시 대상 이름(38) */
export const WIKI_PERSON_TARGETS = new Set([
  "강순임", "강증산", "강흥주", "걸-주", "공자", "관운장", "김갑칠", "김광찬", "김병욱", "김병철",
  "김일부", "김자현", "김형렬", "단주", "대선생", "미륵존불", "민영환", "박공우", "석가불", "손병희",
  "순임금", "신농", "신원일", "안내성", "안록산", "요-당요", "이마두", "이영평", "이용구", "전명숙",
  "제갈공명", "진묵", "진표율사", "차경석", "최수운", "최익현", "한고조", "화은당"
]);

/** P1b 에서 '연결 안 함'으로 분류된 대상 */
export const WIKI_NO_LINK_TARGETS = new Set(["권씨-모친"]);

/** 위키 표시 대상 이름을 이 종류의 사이트 대상(place·point·article)으로 이어도 되는가 */
export function wikiTargetAllowed(target: string, kind: string): boolean {
  if (WIKI_NO_LINK_TARGETS.has(target)) return false;
  if (WIKI_PERSON_TARGETS.has(target) && (kind === "place" || kind === "point")) return false;
  return true;
}
