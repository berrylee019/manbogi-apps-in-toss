/** 앱 이름 (콘솔 appName과는 별개로 화면에 보이는 이름) */
export const APP_DISPLAY_NAME = "동네산책 만보기";

/** 산책 기록 한 건 — 저장 시점의 계산 결과를 함께 남겨요 */
export interface WalkRecord {
  id: string;
  /** 로컬 날짜 YYYY-MM-DD */
  date: string;
  /** 산책을 시작한 시각(ms). 아침·저녁 산책 배지에 써요 */
  startedAt: number;
  steps: number;
  /** 산책 시간(분). 최소 1분 */
  minutes: number;
  /** 저장 시점 보폭으로 계산한 거리(m) */
  distanceM: number;
  /** 저장 시점 체중으로 추정한 칼로리(kcal) */
  calories: number;
  /** 코스 메모 (없으면 빈 문자열) */
  course: string;
  source: "timer" | "manual";
}

/** 진행 중인 산책 타이머 */
export interface ActiveWalk {
  /** 처음 '산책 시작'을 누른 시각(ms) */
  startedAt: number;
  /** 지금 달리는 구간을 시작한 시각(ms) */
  segmentStartedAt: number;
  /** 지금 구간 이전까지 쌓인 시간(ms) */
  accumulatedMs: number;
  running: boolean;
  /** 휴대폰 동작 센서(가속도)로 누적한 걸음수 */
  sensorSteps: number;
  /** 걸음수 직접 보정값 (센서 누적에 더해요, 음수도 가능) */
  extraSteps: number;
  /** 진행 중에 적어 둔 코스 메모 */
  course: string;
}

/** localStorage에 저장하는 앱 전체 상태 */
export interface AppState {
  version: 1;
  /** 하루 목표 걸음수 */
  goalSteps: number;
  /** 보폭(cm) */
  strideCm: number;
  /** 체중(kg) */
  weightKg: number;
  walks: WalkRecord[];
  activeWalk: ActiveWalk | null;
}

export const DEFAULT_GOAL_STEPS = 6000;
export const MIN_GOAL_STEPS = 3000;
export const MAX_GOAL_STEPS = 20_000;

export const DEFAULT_STRIDE_CM = 70;
export const MIN_STRIDE_CM = 40;
export const MAX_STRIDE_CM = 100;

export const DEFAULT_WEIGHT_KG = 65;
export const MIN_WEIGHT_KG = 30;
export const MAX_WEIGHT_KG = 150;

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function clampGoalSteps(value: unknown): number {
  return clampNumber(value, MIN_GOAL_STEPS, MAX_GOAL_STEPS, DEFAULT_GOAL_STEPS);
}

export function clampStrideCm(value: unknown): number {
  return clampNumber(value, MIN_STRIDE_CM, MAX_STRIDE_CM, DEFAULT_STRIDE_CM);
}

export function clampWeightKg(value: unknown): number {
  return clampNumber(value, MIN_WEIGHT_KG, MAX_WEIGHT_KG, DEFAULT_WEIGHT_KG);
}

export function createInitialState(): AppState {
  return {
    version: 1,
    goalSteps: DEFAULT_GOAL_STEPS,
    strideCm: DEFAULT_STRIDE_CM,
    weightKg: DEFAULT_WEIGHT_KG,
    walks: [],
    activeWalk: null,
  };
}
