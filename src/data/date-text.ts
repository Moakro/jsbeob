// 날짜 표기 공용 규칙 — 사이트(src/)와 API(jsbeob-api/blocks.ts)가 함께 쓴다 (2026-11-27)
//   하루:  2026.12.01(화)
//   기간:  2026.12.04(금) ~ 12.13(일)   해가 바뀌면 끝에도 연도: 2026.12.30(수) ~ 2027.01.02(토)

export const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"];

/** "YYYY-MM-DD…" → "2026.12.01(화)" (withYear=false 면 "12.01(화)") */
export function ymdWeekday(d: string, withYear = true) {
  const [y, m, dd] = d.slice(0, 10).split("-");
  const w = WEEKDAY_KO[new Date(Date.UTC(+y, +m - 1, +dd)).getUTCDay()];
  return `${withYear ? `${y}.` : ""}${m}.${dd}(${w})`;
}

/** 일정 기간 → "2026.12.04(금) ~ 12.13(일)". 끝이 없거나 시작과 같으면 하루만 */
export function periodText(p: { start: string; end?: string | null }) {
  const start = ymdWeekday(p.start);
  if (!p.end || p.end.slice(0, 10) === p.start.slice(0, 10)) return start;
  return `${start} ~ ${ymdWeekday(p.end, p.end.slice(0, 4) !== p.start.slice(0, 4))}`;
}

/** 시각(ISO, UTC) → 한국 날짜 "2026.11.27(금)" */
export function kstDateText(iso: string) {
  const s = /[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso.replace(" ", "T")}Z`;
  const k = new Date(new Date(s).getTime() + 9 * 3600e3);
  return ymdWeekday(k.toISOString());
}

/** 오늘 한국 날짜 "YYYY-MM-DD" */
export function kstToday(now = Date.now()) {
  return new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
}

/** 제목 앞 일정 배지 글자 (2026-12-02 오너) — 한국 날짜 기준.
 *  시작 전 'D-N', 시작일~끝나는 날 'D-DAY', 다 끝났으면 '일정'.
 *  일정이 여러 개면 아직 끝나지 않은 가장 가까운 일정 기준(진행 중인 일정이 있으면 D-DAY). */
export function ddayLabel(
  p: { start: string; end?: string | null; ranges?: { start: string; end?: string | null }[] },
  today = kstToday(),
) {
  const rs = p.ranges?.length ? p.ranges : [p];
  let next: string | null = null;
  for (const r of rs) {
    const a = r.start.slice(0, 10);
    const b = (r.end || r.start).slice(0, 10);
    if (b < today) continue;
    if (a <= today) return "D-DAY";
    if (!next || a < next) next = a;
  }
  if (!next) return "일정";
  const days = Math.round((Date.parse(`${next}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400e3);
  return `D-${days}`;
}

/** 일정이 다 끝났는지 — 배지가 '일정'이 되는 것과 같은 기준(한국 날짜) (2026-12-02 오너: 끝난 일정은 회색) */
export function periodEnded(
  p: { start: string; end?: string | null; ranges?: { start: string; end?: string | null }[] },
  today = kstToday(),
) {
  return ddayLabel(p, today) === "일정";
}
