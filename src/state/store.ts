import { useCallback, useEffect, useState } from "react";
import {
  clampGoalSteps,
  clampStrideCm,
  clampWeightKg,
  createInitialState,
} from "../domain/types";
import type { ActiveWalk, AppState, WalkRecord } from "../domain/types";
import { estimateSteps } from "../domain/walk";

/** 저장 키: 구조가 바뀌면 버전을 올려요 */
export const STORAGE_KEY = "neighborhood-walk:state:v1";

function normalizeWalk(value: unknown): WalkRecord | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<WalkRecord>;
  if (typeof v.id !== "string" || typeof v.date !== "string") return null;
  if (typeof v.steps !== "number" || typeof v.minutes !== "number") return null;
  return {
    id: v.id,
    date: v.date,
    startedAt: typeof v.startedAt === "number" ? v.startedAt : 0,
    steps: Math.max(0, Math.round(v.steps)),
    minutes: Math.max(1, Math.round(v.minutes)),
    distanceM: Math.max(0, Math.round(typeof v.distanceM === "number" ? v.distanceM : 0)),
    calories: Math.max(0, Math.round(typeof v.calories === "number" ? v.calories : 0)),
    course: typeof v.course === "string" ? v.course.slice(0, 40) : "",
    source: v.source === "manual" ? "manual" : "timer",
  };
}

function normalizeActiveWalk(value: unknown): ActiveWalk | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<ActiveWalk> & { sensorSteps?: number };
  if (typeof v.startedAt !== "number" || typeof v.segmentStartedAt !== "number") return null;
  const accumulatedMs = typeof v.accumulatedMs === "number" && v.accumulatedMs >= 0 ? v.accumulatedMs : 0;
  const running = Boolean(v.running);
  const sensorSteps =
    typeof v.sensorSteps === "number" && Number.isFinite(v.sensorSteps) && v.sensorSteps >= 0
      ? Math.round(v.sensorSteps)
      : // 예전 저장 데이터(센서 값이 없던 산책)는 그때 보이던 시간 추정치를 그대로 이어받아요.
        // 이제 그 값은 더 늘지 않고, 새로 센 걸음부터 다시 쌓여요.
        estimateSteps(accumulatedMs + (running ? Math.max(0, Date.now() - v.segmentStartedAt) : 0));
  return {
    startedAt: v.startedAt,
    segmentStartedAt: v.segmentStartedAt,
    accumulatedMs,
    running,
    sensorSteps,
    extraSteps: typeof v.extraSteps === "number" && Number.isFinite(v.extraSteps) ? Math.round(v.extraSteps) : 0,
    course: typeof v.course === "string" ? v.course.slice(0, 40) : "",
  };
}

/** localStorage에서 읽은 값이 이 앱의 상태인지 최소한만 확인해요 */
export function isAppState(value: unknown): value is AppState {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<AppState>;
  return typeof v.goalSteps === "number" && Array.isArray(v.walks);
}

export function normalizeState(parsed: Partial<AppState>): AppState {
  const base = createInitialState();
  return {
    version: 1,
    goalSteps: clampGoalSteps(parsed.goalSteps ?? base.goalSteps),
    strideCm: clampStrideCm(parsed.strideCm ?? base.strideCm),
    weightKg: clampWeightKg(parsed.weightKg ?? base.weightKg),
    walks: Array.isArray(parsed.walks)
      ? parsed.walks.map(normalizeWalk).filter((walk): walk is WalkRecord => walk !== null)
      : [],
    activeWalk: normalizeActiveWalk(parsed.activeWalk),
  };
}

export function loadState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed: unknown = JSON.parse(raw);
    if (!isAppState(parsed)) return createInitialState();
    return normalizeState(parsed);
  } catch {
    return createInitialState();
  }
}

export function saveState(state: AppState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * 앱 상태 훅 — 변경할 때마다 localStorage에 바로 저장하므로 앱을 닫아도 기록이 남아요.
 * 산책 타이머(activeWalk)도 함께 저장해서 앱을 잠시 닫았다 와도 이어서 볼 수 있어요.
 */
export function useAppStore() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    const ok = saveState(state);
    setSaveFailed(!ok);
  }, [state]);

  const update = useCallback((fn: (prev: AppState) => AppState) => {
    setState((prev) => fn(prev));
  }, []);

  const reset = useCallback(() => {
    setState(createInitialState());
  }, []);

  return { state, update, reset, saveFailed };
}
