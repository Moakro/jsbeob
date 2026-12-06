// 판정 기준값(설계 4.4). 코드 상수가 아니라 사용처별 설정(link_tenants.config)으로 넘긴다(2.1).

export interface JudgeConfig {
  /** 인용 상자: 번호 위치 덮음 비율이 이 값 이상이면 자동 후보 */
  quoteAuto: number;
  /** 인용 상자: 번호 위치와 같은 책 다른 절(최근접)의 덮음 차이가 이 값 이상 */
  quoteMargin: number;
  /** 인용 상자: 이 값 미만이면 '글자 약함'도 아님(번호 위치가 없으면 못 찾음) */
  quoteWeak: number;
  /** 절 없는 책(60년사 등) 장 단위 자동 */
  chapterAuto: number;
  /** 본문 표기: 번호 위치 핵심어 점수 하한 */
  kwMin: number;
  /** 본문 표기: 핵심어가 2개 이상 맞아야 */
  kwMinMatched: number;
  /** 본문 표기: 번호 위치 점수가 같은 책 다른 절 최고점보다 이 비율만큼 높아야(뚜렷이 높음) */
  kwMargin: number;
}

export const DEFAULT_CONFIG: JudgeConfig = {
  quoteAuto: 0.9,
  quoteMargin: 0.2,
  quoteWeak: 0.3,
  chapterAuto: 0.95,
  kwMin: 8,
  kwMinMatched: 2,
  kwMargin: 0.15,
};

/** 엔진 버전 = 플러그인 버전 묶음(2.1). 바뀌면 전체 재검사 대상(5.2) */
export const ENGINE_VERSION = "cite@1+entity@1";
