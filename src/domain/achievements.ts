/**
 * 앱 안 성취 시스템 — 등급과 배지.
 * 모든 값은 저장된 산책 기록에서 계산하며, 따로 수령하거나 교환하지 않아요.
 */

import { bestStreak, goalDaysTotal, maxSingleWalkSteps, totalSteps } from "./stats";
import type { AppState } from "./types";

export interface Grade {
  id: "stroller" | "explorer" | "mania" | "king";
  name: string;
  emoji: string;
  /** 이 등급이 되는 최소 누적 걸음수 */
  minSteps: number;
  /** 등급 소개 */
  tagline: string;
}

export const GRADES: Grade[] = [
  { id: "stroller", name: "동네 마실꾼", emoji: "🚶", minSteps: 0, tagline: "동네 한 바퀴를 시작했어요" },
  { id: "explorer", name: "골목 탐험가", emoji: "🧭", minSteps: 30_000, tagline: "안 가 본 골목까지 걸어 봐요" },
  { id: "mania", name: "산책 매니아", emoji: "🏃", minSteps: 100_000, tagline: "이제 산책이 하루의 습관이에요" },
  { id: "king", name: "동네 산책왕", emoji: "👑", minSteps: 300_000, tagline: "우리 동네를 다 걸어 봤어요" },
];

export interface GradeProgress {
  current: Grade;
  next: Grade | null;
  /** 다음 등급까지 남은 걸음수 */
  toNextSteps: number;
  /** 타입 안전을 위한 별칭 */
  toNext: number;
  /** 이번 등급 구간에서의 진행률 0~100 */
  percent: number;
  totalSteps: number;
}

export function gradeFor(steps: number): Grade {
  let grade = GRADES[0];
  for (const candidate of GRADES) {
    if (steps >= candidate.minSteps) grade = candidate;
  }
  return grade;
}

export function gradeProgress(steps: number): GradeProgress {
  const safe = Math.max(0, Math.round(Number.isFinite(steps) ? steps : 0));
  const current = gradeFor(safe);
  const next = GRADES.find((grade) => grade.minSteps > current.minSteps) ?? null;
  if (!next) {
    return { current, next: null, toNextSteps: 0, toNext: 0, percent: 100, totalSteps: safe };
  }
  const span = next.minSteps - current.minSteps;
  const gained = safe - current.minSteps;
  const toNext = Math.max(0, next.minSteps - safe);
  return {
    current,
    next,
    toNextSteps: toNext,
    toNext,
    percent: span > 0 ? Math.max(0, Math.min(100, Math.round((gained / span) * 100))) : 100,
    totalSteps: safe,
  };
}

export interface Badge {
  id: string;
  emoji: string;
  title: string;
  description: string;
  unlocked: boolean;
  /** 진행 상황 (현재 / 목표) */
  progress: { current: number; target: number };
}

/** 모든 배지는 저장된 기록에서 계산해요 */
export function computeBadges(state: AppState): Badge[] {
  const walks = state.walks;
  const total = totalSteps(walks);
  const best = bestStreak(walks);
  const goalDays = goalDaysTotal(walks, state.goalSteps);
  const recordCount = walks.length;
  const longestSingle = maxSingleWalkSteps(walks);
  const earlyWalks = walks.filter((walk) => new Date(walk.startedAt).getHours() < 9).length;
  const eveningWalks = walks.filter((walk) => new Date(walk.startedAt).getHours() >= 19).length;
  const longWalks = walks.filter((walk) => walk.minutes >= 60).length;

  const make = (
    id: string,
    emoji: string,
    title: string,
    description: string,
    current: number,
    target: number,
  ): Badge => ({
    id,
    emoji,
    title,
    description,
    unlocked: current >= target,
    progress: { current: Math.min(current, target), target },
  });

  return [
    make("first-walk", "🌱", "첫 산책", "산책 기록을 처음 남겼어요", recordCount, 1),
    make("walks-10", "📒", "산책 10회", "산책 기록 10번", recordCount, 10),
    make("walks-50", "🗂️", "산책 50회", "산책 기록 50번", recordCount, 50),
    make("day-10k", "💧", "하루 1만 보", "한 번의 산책에서 10,000보", longestSingle, 10_000),
    make("goal-day", "🎯", "목표 달성", "하루 목표를 채운 날 1일", goalDays, 1),
    make("goal-days-7", "🔥", "목표 7일 달성", `하루 목표를 채운 날 7일 (목표 ${state.goalSteps.toLocaleString("ko-KR")}보 기준)`, goalDays, 7),
    make("streak-3", "🌿", "3일 연속", "3일 연속으로 산책했어요", best, 3),
    make("streak-7", "🏅", "7일 연속", "7일 연속으로 산책했어요", best, 7),
    make("total-50k", "🥾", "누적 5만 보", "누적 걸음수 50,000보", total, 50_000),
    make("total-300k", "🏔️", "누적 30만 보", "누적 걸음수 300,000보", total, 300_000),
    make("morning", "🌅", "아침 산책", "오전 9시 전에 산책을 시작했어요", earlyWalks, 1),
    make("evening", "🌙", "저녁 산책", "저녁 7시 이후에 산책했어요", eveningWalks, 1),
    make("hour-long", "⏱️", "한 시간 산책", "한 번에 60분 이상 걸었어요", longWalks, 1),
  ];
}

/** 오늘 날짜 기준으로 해금된 배지 수 */
export function unlockedCount(badges: Badge[]): number {
  return badges.filter((badge) => badge.unlocked).length;
}

export const BADGE_NOTICE =
  "앱 안 기록 기반 성취 배지예요. 현금·쿠폰 교환은 지원하지 않고, 따로 받아 가는 절차도 없어요.";

export const GRADE_NOTICE = "등급은 누적 걸음수로만 올라가요. 걸을수록 다음 등급이 가까워져요.";
