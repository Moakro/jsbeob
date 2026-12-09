// 글자 정규화(설계 4.2). 인용문·절 본문 양쪽을 같은 방식으로 바꾼 뒤 대조한다.

const HANGUL = /[가-힣]/;
const HANJA_CLASS = "\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF";
const HANJA = new RegExp(`[${HANJA_CLASS}]`);

/** 이체자·구자체 → 대표 글자(작은 표, 엔진 설정으로 늘린다) */
export const VARIANTS: Record<string, string> = {
  為: "爲", 説: "說", 教: "敎", 来: "來", 国: "國", 气: "氣", 気: "氣", 灵: "靈", 霊: "靈",
  仏: "佛", 竜: "龍", 亀: "龜", 学: "學", 会: "會", 体: "體", 礼: "禮", 声: "聲", 万: "萬",
  与: "與", 无: "無", 并: "竝", 並: "竝", 卆: "卒", 尽: "盡", 経: "經", 歳: "歲",
  郷: "鄕", 真: "眞", 黒: "黑", 帰: "歸", 戸: "戶", 処: "處", 拝: "拜",
};

const HANJA_DIGIT: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 〇: 0, 零: 0 };
const HANJA_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
const KO_DIGIT = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];

/** 한자 숫자(十三, 二十, 三十一) → 수. 숫자가 아니면 null */
export function hanjaNumber(s: string): number | null {
  if (!s) return null;
  let total = 0;
  let cur = 0;
  let any = false;
  for (const ch of s) {
    if (ch in HANJA_DIGIT) {
      cur = cur * 10 + HANJA_DIGIT[ch];
      any = true;
    } else if (ch in HANJA_UNIT) {
      total += (cur || 1) * HANJA_UNIT[ch];
      cur = 0;
      any = true;
    } else return null;
  }
  return any ? total + cur : null;
}

/** 수 → 한글 독음(13 → 십삼, 1949 → 천구백사십구, 20 → 이십) */
export function koreanNumber(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "";
  if (n === 0) return "영";
  const parts: string[] = [];
  const units: [number, string][] = [[10000, "만"], [1000, "천"], [100, "백"], [10, "십"], [1, ""]];
  let rest = Math.floor(n);
  for (const [u, name] of units) {
    const d = Math.floor(rest / u);
    rest %= u;
    if (!d) continue;
    if (u === 10000) parts.push(koreanNumber(d) + name);
    else parts.push((d === 1 && u !== 1 ? "" : KO_DIGIT[d]) + name);
  }
  return parts.join("");
}

/** 수 표기 읽기: '7', '七', '十三' */
export function readNumber(s: string): number | null {
  const t = toHalfWidth(s).trim();
  if (/^\d+$/.test(t)) return parseInt(t, 10);
  return hanjaNumber(t);
}

/** 전각 → 반각 */
export function toHalfWidth(s: string): string {
  return s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/　/g, " ");
}

/** 옛 한글(아래아 등) → 지금 글자: ᄒᆞ → 하 */
function modernizeOldHangul(s: string): string {
  if (!/[ᄀ-ᇿㄱ-ㆎ]/.test(s)) return s;
  return s.replace(/ᆞ/g, "ᅡ").replace(/ㆍ/g, "ㅏ").normalize("NFC");
}

/** 사이트 표시 걷어 내기: 위키 표시 [[대상|별칭]] → 별칭(안쪽에 '[' ']' 없음 — `[[[시천주]]]` → `[시천주]`), 사이트 링크 [문구](/경로) → 문구, 주석 표시 [n] 제거 */
export function stripMarkup(s: string): string {
  return s
    .replace(/\[\[([^\[\]|]+)\|([^\[\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\[\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\((\/[^)\s]*)\)/g, "$1")
    .replace(/\[\d{1,3}\]/g, "");
}

const HJ = `${HANJA_CLASS}\\d一二三四五六七八九十百千`;
const READING_HG_HJ = new RegExp(`([가-힣]+)\\(([${HJ}]+)\\)`, "g");
const READING_HJ_HG = new RegExp(`([${HJ}][${HJ} ]*)\\(([가-힣 ]+)\\)`, "g");

/** 한자 독음 괄호 정리. mode=hangul: 천사(天師) → 천사, 天師(천사) → 천사 / mode=hanja: 天師(천사) → 天師, 천사(天師) → 天師 */
function foldReadings(s: string, mode: "hangul" | "hanja"): string {
  // 한글(漢字)
  s = s.replace(READING_HG_HJ, (_m, a, b) => (mode === "hangul" ? a : b));
  // 漢字(한글) — 한자 덩어리 안 띄어쓰기 허용(중첩 반복 없이: 역추적 폭발 방지)
  s = s.replace(READING_HJ_HG, (_m, a, b) => (mode === "hangul" ? b : a.trimEnd()));
  return s;
}

/** 수 → 한글 독음(한글 대조용): '13일' → '십삼일', '十三일' → '십삼일'. 정월 → 일월 */
function foldNumbers(s: string): string {
  s = s.replace(/\d+/g, (d) => koreanNumber(parseInt(d, 10)));
  s = s.replace(/[一二三四五六七八九十百千]+(?=[년월일세살시장절편])/g, (h) => {
    const n = hanjaNumber(h);
    return n == null ? h : koreanNumber(n);
  });
  return s.replace(/정월/g, "일월");
}

/**
 * 대조용 정규화. mode=hangul 은 한글 글자만, mode=hanja 는 한자만 남긴다(한문본 대조, 4.2-2).
 * 공백·문장부호·따옴표·~·… 는 모두 지운다.
 */
export function normalize(s: string, mode: "hangul" | "hanja" = "hangul"): string {
  let t = toHalfWidth(stripMarkup(s)).normalize("NFC");
  t = modernizeOldHangul(t);
  t = foldReadings(t, mode);
  if (mode === "hangul") {
    t = foldNumbers(t);
    return t.replace(/[^가-힣]/g, "");
  }
  let out = "";
  for (const ch of t) if (HANJA.test(ch)) out += VARIANTS[ch] ?? ch;
  return out;
}

export function hasHangul(s: string): boolean {
  return HANGUL.test(s);
}

export function hanjaRatio(s: string): number {
  let h = 0;
  let n = 0;
  for (const ch of s) {
    if (HANJA.test(ch)) h++;
    if (HANJA.test(ch) || HANGUL.test(ch)) n++;
  }
  return n ? h / n : 0;
}

/** 짧은 결정적 해시(FNV-1a 64비트, 16진) — mention_key·fingerprint 용. 보안 용도 아님 */
export function hash64(s: string): string {
  let h = 0xcbf29ce484222325n;
  const p = 0x100000001b3n;
  const bytes = new TextEncoder().encode(s);
  for (const b of bytes) {
    h ^= BigInt(b);
    h = (h * p) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, "0");
}
