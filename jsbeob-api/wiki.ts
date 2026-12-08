// 경전 본문 위키 표시 `[[대상]]`·`[[대상|화면 이름]]` 읽기 — 화면(blocks.ts)·엔진 보내기(link/fragments.ts)·화면 감싸기(link/render.ts) 공용 규칙.
//
// 표시 안쪽에는 '[' ']' 가 없다. 그래서 `[[[시천주]]]` 는 원문 대괄호 `[시천주]` 안의 표시 `[[시천주]]` 로 읽는다
// (jsbooks 자동 위키 적용(#32)이 원문 `[시천주]`·`[천지대신문(天地大神門)]` 의 안쪽 이름만 감싸서 생긴 모양 — 바깥 괄호는 원문 글자다).
// 예전 규칙(`[^\]]+`)은 `[[` 를 맨 앞 괄호에서 잡아 대상 이름이 '[시천주' 가 되고 초록 글자에 '[' 가 들어갔다.

export const WIKI_RE = /\[\[([^\[\]]+)\]\]/g;

/** 표시 안쪽 → 화면 글자(별칭이 있으면 별칭) */
export const wikiShown = (inner: string) => (inner.includes("|") ? inner.split("|").pop()! : inner).trim();

/** 표시 안쪽 → 대상 이름 */
export const wikiTarget = (inner: string) => inner.split("|")[0].trim();

/** 위키 표시를 걷어 낸 글자(화면 글자) */
export const stripWiki = (t) => (t ?? "").replace(WIKI_RE, (_, inner) => wikiShown(inner));

/**
 * 절 블록 줄 → 엔진에 보내는 글자 조각의 순서: 줄마다 원문(t), 그다음 풀이(h)(화면 순서와 같음).
 * 위키 표시를 걷어 내면 빈 글자는 뺀다. 조각 글자 = 이 순서대로 stripWiki(raw) 를 '\n' 으로 이은 것.
 */
export function verseParts(lines): { i: number; part: "t" | "h"; raw: string }[] {
  const out = [];
  (lines ?? []).forEach((l, i) => {
    for (const part of ["t", "h"] as const) {
      const raw = l?.[part] ?? "";
      if (typeof raw === "string" && stripWiki(raw).trim()) out.push({ i, part, raw });
    }
  });
  return out;
}
