import { describe, expect, it } from "vitest";
import {
  MAX_MANUAL_MINUTES,
  STEPS_PER_MINUTE,
  createWalkRecord,
  distanceMeters,
  elapsedMsOf,
  estimateCalories,
  estimateSteps,
  formatClock,
  minutesFromSteps,
  minutesOf,
  totalSteps,
} from "../src/domain/walk";
import type { ActiveWalk } from "../src/domain/types";

const MINUTE = 60 * 1000;

describe("걸음수 추정", () => {
  it("분당 110보 기준으로 시간만큼 늘어나요", () => {
    expect(STEPS_PER_MINUTE).toBe(110);
    expect(estimateSteps(0)).toBe(0);
    expect(estimateSteps(10 * MINUTE)).toBe(1100);
    expect(estimateSteps(30 * MINUTE)).toBe(3300);
    expect(estimateSteps(30_000)).toBe(55);
  });

  it("직접 보정값을 더하고, 0 아래로는 내려가지 않아요", () => {
    expect(estimateSteps(10 * MINUTE, 200)).toBe(1300);
    expect(estimateSteps(10 * MINUTE, -200)).toBe(900);
    expect(estimateSteps(10 * MINUTE, -5000)).toBe(0);
  });

  it("잘못된 값이 들어와도 0을 돌려줘요", () => {
    expect(estimateSteps(-1000)).toBe(0);
    expect(estimateSteps(Number.NaN)).toBe(0);
    expect(estimateSteps(10 * MINUTE, Number.NaN)).toBe(1100);
  });
});

describe("거리 계산", () => {
  it("걸음수 × 보폭(cm)", () => {
    expect(distanceMeters(1000, 70)).toBe(700);
    expect(distanceMeters(10_000, 65)).toBe(6500);
    expect(distanceMeters(4200, 70)).toBe(2940);
  });

  it("보폭이 없으면 70cm로 계산해요", () => {
    expect(distanceMeters(1000, 0)).toBe(700);
    expect(distanceMeters(1000, Number.NaN)).toBe(700);
  });

  it("걸음수가 없으면 0m", () => {
    expect(distanceMeters(0, 70)).toBe(0);
    expect(distanceMeters(-5, 70)).toBe(0);
  });
});

describe("시간 계산", () => {
  it("분은 반올림하고 최소 1분이에요", () => {
    expect(minutesOf(30_000)).toBe(1);
    expect(minutesOf(90_000)).toBe(2);
    expect(minutesOf(10 * MINUTE)).toBe(10);
    expect(minutesOf(0)).toBe(1);
  });

  it("걸음수로 시간을 추정해요", () => {
    expect(minutesFromSteps(2200)).toBe(20);
    expect(minutesFromSteps(0)).toBe(1);
    expect(minutesFromSteps(10)).toBe(1);
    expect(minutesFromSteps(100_000)).toBe(Math.min(MAX_MANUAL_MINUTES, 909));
  });

  it("타이머 표시는 h:mm:ss / mm:ss", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(65_000)).toBe("01:05");
    expect(formatClock(61 * MINUTE)).toBe("1:01:00");
    expect(formatClock(3_661_000)).toBe("1:01:01");
    expect(formatClock(-5)).toBe("00:00");
  });
});

describe("칼로리 추정", () => {
  it("110보/분 60분 · 65kg이면 약 239kcal", () => {
    expect(estimateCalories(6600, 60, 65)).toBe(239);
  });

  it("빠르게 걸으면 강도가 올라가요", () => {
    const slow = estimateCalories(3000, 60, 65);
    const normal = estimateCalories(6600, 60, 65);
    const fast = estimateCalories(8000, 60, 65);
    expect(slow).toBeLessThan(normal);
    expect(normal).toBeLessThan(fast);
  });

  it("체중이 클수록 칼로리도 커져요", () => {
    expect(estimateCalories(6600, 60, 80)).toBeGreaterThan(estimateCalories(6600, 60, 55));
  });

  it("걸음이나 시간이 없으면 0kcal", () => {
    expect(estimateCalories(0, 30, 65)).toBe(0);
    expect(estimateCalories(3000, 0, 65)).toBe(0);
  });
});

describe("진행 중인 산책 걸음수", () => {
  it("센서 누적 + 직접 보정이에요", () => {
    expect(totalSteps(1200, 0)).toBe(1200);
    expect(totalSteps(1200, 50)).toBe(1250);
    expect(totalSteps(1200, -200)).toBe(1000);
  });

  it("가만히 있어 센 걸음이 없으면 0이에요", () => {
    expect(totalSteps(0, 0)).toBe(0);
    expect(totalSteps(0, 30)).toBe(30);
  });

  it("0 아래로는 내려가지 않아요", () => {
    expect(totalSteps(100, -500)).toBe(0);
    expect(totalSteps(-50, 0)).toBe(0);
  });

  it("잘못된 값이 들어와도 0으로 계산해요", () => {
    expect(totalSteps(Number.NaN, Number.NaN)).toBe(0);
    expect(totalSteps(1200, Number.NaN)).toBe(1200);
  });
});

describe("진행 중인 산책 시간", () => {
  const base: ActiveWalk = {
    startedAt: 1_000_000,
    segmentStartedAt: 1_000_000,
    accumulatedMs: 0,
    running: true,
    sensorSteps: 0,
    extraSteps: 0,
    course: "",
  };

  it("달리는 동안은 지금 시각까지 더해요", () => {
    expect(elapsedMsOf(base, 1_000_000 + 5 * MINUTE)).toBe(5 * MINUTE);
  });

  it("일시정지하면 쌓인 시간에서 멈춰요", () => {
    const paused: ActiveWalk = { ...base, accumulatedMs: 5 * MINUTE, running: false };
    expect(elapsedMsOf(paused, 1_000_000 + 60 * MINUTE)).toBe(5 * MINUTE);
  });

  it("이어서 걸으면 새 구간만 더해요", () => {
    const resumed: ActiveWalk = {
      ...base,
      accumulatedMs: 5 * MINUTE,
      segmentStartedAt: 2_000_000,
      running: true,
    };
    expect(elapsedMsOf(resumed, 2_000_000 + 3 * MINUTE)).toBe(8 * MINUTE);
  });
});

describe("기록 만들기", () => {
  it("저장 시점 보폭·체중으로 거리와 칼로리를 계산해요", () => {
    const record = createWalkRecord({
      id: "w1",
      date: "2026-12-13",
      startedAt: 1_700_000_000_000,
      steps: 4200,
      minutes: 38,
      course: "  미사호수공원  ",
      strideCm: 70,
      weightKg: 65,
      source: "manual",
    });
    expect(record.steps).toBe(4200);
    expect(record.distanceM).toBe(2940);
    expect(record.course).toBe("미사호수공원");
    expect(record.calories).toBeGreaterThan(100);
    expect(record.source).toBe("manual");
  });

  it("코스 메모는 40자까지만 남겨요", () => {
    const record = createWalkRecord({
      id: "w2",
      date: "2026-12-13",
      startedAt: 0,
      steps: 100,
      minutes: 1,
      course: "가".repeat(80),
      strideCm: 70,
      weightKg: 65,
      source: "timer",
    });
    expect(record.course).toHaveLength(40);
  });

  it("걸음수가 0이어도 시간은 1분으로 저장돼요", () => {
    const record = createWalkRecord({
      id: "w3",
      date: "2026-12-13",
      startedAt: 0,
      steps: 0,
      minutes: 0,
      course: "",
      strideCm: 70,
      weightKg: 65,
      source: "timer",
    });
    expect(record.steps).toBe(0);
    expect(record.minutes).toBe(1);
    expect(record.distanceM).toBe(0);
  });
});
