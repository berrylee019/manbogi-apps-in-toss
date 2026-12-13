/** 산책 기록 집계 — 오늘/이번 주/이번 달/연속 일수 */

import { addDays, weekDaysOf, weekStartKey } from "../lib/date";
import type { WalkRecord } from "./types";

export interface Totals {
  steps: number;
  meters: number;
  minutes: number;
  calories: number;
  count: number;
}

export const EMPTY_TOTALS: Totals = { steps: 0, meters: 0, minutes: 0, calories: 0, count: 0 };

export function sumTotals(walks: WalkRecord[]): Totals {
  return walks.reduce<Totals>(
    (acc, walk) => ({
      steps: acc.steps + walk.steps,
      meters: acc.meters + walk.distanceM,
      minutes: acc.minutes + walk.minutes,
      calories: acc.calories + walk.calories,
      count: acc.count + 1,
    }),
    { ...EMPTY_TOTALS },
  );
}

/** 최신 산책이 위로 */
export function sortWalks(walks: WalkRecord[]): WalkRecord[] {
  return [...walks].sort((a, b) => b.startedAt - a.startedAt);
}

export function walksOn(walks: WalkRecord[], date: string): WalkRecord[] {
  return sortWalks(walks.filter((walk) => walk.date === date));
}

export function totalsOn(walks: WalkRecord[], date: string): Totals {
  return sumTotals(walks.filter((walk) => walk.date === date));
}

/** from ~ to (YYYY-MM-DD, 양끝 포함) */
export function walksBetween(walks: WalkRecord[], from: string, to: string): WalkRecord[] {
  return walks.filter((walk) => walk.date >= from && walk.date <= to);
}

export function totalsBetween(walks: WalkRecord[], from: string, to: string): Totals {
  return sumTotals(walksBetween(walks, from, to));
}

export interface WeekSummary {
  days: string[];
  from: string;
  to: string;
  totals: Totals;
  /** 목표를 채운 날 수 */
  goalDays: number;
}

export function weekSummary(walks: WalkRecord[], todayKey: string, goalSteps: number): WeekSummary {
  const days = weekDaysOf(todayKey);
  const from = weekStartKey(todayKey);
  const to = days[6];
  return {
    days,
    from,
    to,
    totals: totalsBetween(walks, from, to),
    goalDays: goalDaysIn(walks, from, to, goalSteps),
  };
}

export function monthSummary(walks: WalkRecord[], todayKey: string, goalSteps: number) {
  const month = todayKey.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const from = `${month}-01`;
  const to = `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
  return {
    month,
    from,
    to,
    totals: totalsBetween(walks, from, to),
    goalDays: goalDaysIn(walks, from, to, goalSteps),
  };
}

/** 날짜별 걸음수 합계 */
export function dailySteps(walks: WalkRecord[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const walk of walks) {
    map.set(walk.date, (map.get(walk.date) ?? 0) + walk.steps);
  }
  return map;
}

/** 목표를 채운 날 수 (기간 안) */
export function goalDaysIn(walks: WalkRecord[], from: string, to: string, goalSteps: number): number {
  const daily = dailySteps(walksBetween(walks, from, to));
  let count = 0;
  for (const steps of daily.values()) {
    if (goalSteps > 0 && steps >= goalSteps) count += 1;
  }
  return count;
}

export function goalDaysTotal(walks: WalkRecord[], goalSteps: number): number {
  return goalDaysIn(walks, "0000-01-01", "9999-12-31", goalSteps);
}

/**
 * 연속 산책일 — 오늘 걸었으면 오늘부터, 아직 안 걸었으면 어제부터 거슬러 세요.
 * (오늘 아직 안 걸었다고 어제까지의 연속 기록이 0이 되면 안 되니까요)
 */
export function currentStreak(walks: WalkRecord[], todayKey: string): number {
  const daily = dailySteps(walks);
  let cursor = daily.has(todayKey) ? todayKey : addDays(todayKey, -1);
  let streak = 0;
  while (daily.has(cursor) && (daily.get(cursor) ?? 0) > 0) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** 지금까지 가장 길었던 연속 산책일 */
export function bestStreak(walks: WalkRecord[]): number {
  const days = [...dailySteps(walks).entries()]
    .filter(([, steps]) => steps > 0)
    .map(([date]) => date)
    .sort();
  let best = 0;
  let run = 1;
  for (let i = 0; i < days.length; i += 1) {
    if (i > 0 && days[i] === addDays(days[i - 1], 1)) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
  }
  return best;
}

/** 날짜별로 묶은 기록 (최신 날짜 → 과거) */
export interface DayGroup {
  date: string;
  walks: WalkRecord[];
  totals: Totals;
}

export function groupByDate(walks: WalkRecord[]): DayGroup[] {
  const byDate = new Map<string, WalkRecord[]>();
  for (const walk of walks) {
    const list = byDate.get(walk.date);
    if (list) list.push(walk);
    else byDate.set(walk.date, [walk]);
  }
  return [...byDate.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, list]) => {
      const sorted = sortWalks(list);
      return { date, walks: sorted, totals: sumTotals(sorted) };
    });
}

export function totalSteps(walks: WalkRecord[]): number {
  return walks.reduce((sum, walk) => sum + walk.steps, 0);
}

export function maxSingleWalkSteps(walks: WalkRecord[]): number {
  return walks.reduce((max, walk) => Math.max(max, walk.steps), 0);
}

/** 코스 메모가 없을 때 목록에 보여 줄 기본 이름 */
export function courseLabel(walk: WalkRecord): string {
  if (walk.course.trim().length > 0) return walk.course.trim();
  return walk.source === "timer" ? "실시간 산책" : "직접 기록한 산책";
}
