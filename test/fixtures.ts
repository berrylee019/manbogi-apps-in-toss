import type { WalkRecord } from "../src/domain/types";

let seq = 0;

/** 테스트용 산책 기록 만들기 */
export function makeWalk(overrides: Partial<WalkRecord> & { date: string }): WalkRecord {
  seq += 1;
  const steps = overrides.steps ?? 3000;
  const minutes = overrides.minutes ?? 30;
  return {
    id: overrides.id ?? `walk_${overrides.date}_${seq}`,
    date: overrides.date,
    startedAt: overrides.startedAt ?? new Date(`${overrides.date}T08:00:00`).getTime(),
    steps,
    minutes,
    distanceM: overrides.distanceM ?? Math.round(steps * 0.7),
    calories: overrides.calories ?? Math.round(steps * 0.04),
    course: overrides.course ?? "",
    source: overrides.source ?? "manual",
  };
}
