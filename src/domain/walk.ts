/** 걸음·거리·시간·칼로리 계산 (모두 기기 안에서 추정하는 값이에요) */

import type { ActiveWalk, WalkRecord } from "./types";

/** 실시간 타이머가 쓰는 평균 보행 속도 (분당 걸음수) — 직접 기록의 시간 계산에만 써요 */
export const STEPS_PER_MINUTE = 110;

/** 직접 기록에서 받는 최대 걸음수 */
export const MAX_MANUAL_STEPS = 100_000;

/** 직접 기록에서 받는 최대 산책 시간(분) — 24시간 */
export const MAX_MANUAL_MINUTES = 24 * 60;

/** 10초보다 짧은 산책은 저장하지 않아요 (잘못 누른 시작 정리) */
export const MIN_SAVE_ELAPSED_MS = 10_000;

/** 산책이 길어질 때 한 번만 알려 주는 기준 (3시간) */
export const LONG_WALK_NOTICE_MS = 3 * 60 * 60 * 1000;

/** 진행 중인 산책의 지금까지 경과 시간(ms) */
export function elapsedMsOf(walk: ActiveWalk, now: number): number {
  const running = walk.running ? Math.max(0, now - walk.segmentStartedAt) : 0;
  return Math.max(0, walk.accumulatedMs + running);
}

/**
 * 경과 시간으로 추정한 걸음수 — 평균 110보/분 + 직접 보정
 *
 * 이제 실시간 산책은 동작 센서로 세므로 여기서는 쓰지 않아요.
 * 예전에 저장된 진행 중 산책(센서 값이 없던 데이터)을 이어받을 때만 써요.
 */
export function estimateSteps(elapsedMs: number, extraSteps = 0): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  const base = (elapsedMs / 60_000) * STEPS_PER_MINUTE;
  return Math.max(0, Math.round(base + (Number.isFinite(extraSteps) ? extraSteps : 0)));
}

/** 진행 중인 산책의 지금까지 걸음수 = 센서 누적 + 직접 보정 (0 아래로는 내려가지 않아요) */
export function totalSteps(sensorSteps: number, extraSteps = 0): number {
  const sensor = Number.isFinite(sensorSteps) ? Math.max(0, Math.round(sensorSteps)) : 0;
  const extra = Number.isFinite(extraSteps) ? Math.round(extraSteps) : 0;
  return Math.max(0, sensor + extra);
}

/** 걸음수 → 거리(m). 보폭(cm)을 곱해요 */
export function distanceMeters(steps: number, strideCm: number): number {
  if (!Number.isFinite(steps) || steps <= 0) return 0;
  const stride = Number.isFinite(strideCm) && strideCm > 0 ? strideCm : 70;
  return Math.round((steps * stride) / 100);
}

/** 경과 시간 → 산책 분 (최소 1분) */
export function minutesOf(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 1;
  return Math.max(1, Math.round(elapsedMs / 60_000));
}

/**
 * 칼로리 추정 — 걷기 MET 값을 분당 걸음수로 골라 써요.
 * kcal = MET × 3.5 × 체중(kg) ÷ 200 × 분
 */
export function estimateCalories(steps: number, minutes: number, weightKg: number): number {
  if (!Number.isFinite(steps) || steps <= 0) return 0;
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  const weight = Number.isFinite(weightKg) && weightKg > 0 ? weightKg : 65;
  const perMinute = steps / minutes;
  const met = perMinute >= 120 ? 4.3 : perMinute >= 100 ? 3.5 : 2.8;
  return Math.round(((met * 3.5 * weight) / 200) * minutes);
}

/** 저장할 기록 만들기 (타이머·직접 기록 공통) */
export interface CreateWalkInput {
  id: string;
  date: string;
  startedAt: number;
  steps: number;
  minutes: number;
  course: string;
  strideCm: number;
  weightKg: number;
  source: WalkRecord["source"];
}

export function createWalkRecord(input: CreateWalkInput): WalkRecord {
  const steps = Math.max(0, Math.round(input.steps));
  const minutes = Math.max(1, Math.round(input.minutes));
  return {
    id: input.id,
    date: input.date,
    startedAt: input.startedAt,
    steps,
    minutes,
    distanceM: distanceMeters(steps, input.strideCm),
    calories: estimateCalories(steps, minutes, input.weightKg),
    course: input.course.trim().slice(0, 40),
    source: input.source,
  };
}

/** '01:23:45' / '12:05' */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** 직접 기록의 시간(분)을 걸음수로부터 추정 (입력하지 않았을 때) */
export function minutesFromSteps(steps: number): number {
  if (!Number.isFinite(steps) || steps <= 0) return 1;
  return Math.min(MAX_MANUAL_MINUTES, Math.max(1, Math.round(steps / STEPS_PER_MINUTE)));
}
