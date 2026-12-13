import { describe, expect, it } from "vitest";
import {
  BADGE_NOTICE,
  GRADES,
  computeBadges,
  gradeFor,
  gradeProgress,
  unlockedCount,
} from "../src/domain/achievements";
import { createInitialState } from "../src/domain/types";
import type { AppState } from "../src/domain/types";
import { makeWalk } from "./fixtures";

function stateWith(walks: AppState["walks"], overrides: Partial<AppState> = {}): AppState {
  return { ...createInitialState(), walks, ...overrides };
}

function badgeById(state: AppState, id: string) {
  const badge = computeBadges(state).find((item) => item.id === id);
  if (!badge) throw new Error(`배지를 찾지 못했어요: ${id}`);
  return badge;
}

describe("산책 등급", () => {
  it("누적 걸음수 구간으로 등급이 올라가요", () => {
    expect(GRADES.map((grade) => grade.name)).toEqual([
      "동네 마실꾼",
      "골목 탐험가",
      "산책 매니아",
      "동네 산책왕",
    ]);
    expect(gradeFor(0).name).toBe("동네 마실꾼");
    expect(gradeFor(29_999).name).toBe("동네 마실꾼");
    expect(gradeFor(30_000).name).toBe("골목 탐험가");
    expect(gradeFor(99_999).name).toBe("골목 탐험가");
    expect(gradeFor(100_000).name).toBe("산책 매니아");
    expect(gradeFor(300_000).name).toBe("동네 산책왕");
    expect(gradeFor(1_000_000).name).toBe("동네 산책왕");
  });

  it("다음 등급까지 남은 걸음과 진행률을 계산해요", () => {
    const start = gradeProgress(0);
    expect(start.current.name).toBe("동네 마실꾼");
    expect(start.next?.name).toBe("골목 탐험가");
    expect(start.toNext).toBe(30_000);
    expect(start.percent).toBe(0);

    const half = gradeProgress(15_000);
    expect(half.percent).toBe(50);
    expect(half.toNextSteps).toBe(15_000);

    const top = gradeProgress(300_000);
    expect(top.next).toBeNull();
    expect(top.percent).toBe(100);
    expect(top.toNextSteps).toBe(0);
  });

  it("음수·잘못된 값은 0으로 다뤄요", () => {
    expect(gradeProgress(-500).totalSteps).toBe(0);
    expect(gradeProgress(Number.NaN).current.name).toBe("동네 마실꾼");
  });
});

describe("성취 배지", () => {
  it("기록이 없으면 모두 잠겨 있어요", () => {
    const badges = computeBadges(createInitialState());
    expect(badges.length).toBeGreaterThanOrEqual(8);
    expect(unlockedCount(badges)).toBe(0);
    expect(badgeById(createInitialState(), "first-walk").progress).toEqual({ current: 0, target: 1 });
  });

  it("첫 산책을 남기면 첫 산책 배지가 열려요", () => {
    const state = stateWith([makeWalk({ date: "2026-12-13", steps: 3000 })]);
    const badge = badgeById(state, "first-walk");
    expect(badge.unlocked).toBe(true);
    expect(unlockedCount(computeBadges(state))).toBeGreaterThanOrEqual(1);
  });

  it("한 번에 1만 보를 걸으면 하루 1만 보 배지가 열려요", () => {
    const state = stateWith([
      makeWalk({ date: "2026-12-13", steps: 10_000 }),
      makeWalk({ date: "2026-12-12", steps: 6000 }),
    ]);
    expect(badgeById(state, "day-10k").unlocked).toBe(true);
    expect(badgeById(state, "goal-day").unlocked).toBe(true);
    expect(badgeById(state, "total-50k").unlocked).toBe(false);
    expect(badgeById(state, "total-50k").progress.current).toBe(16_000);
  });

  it("목표를 채운 날 7일, 연속 3일 배지를 실제 기록으로 판단해요", () => {
    const days = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];
    const state = stateWith(days.map((date) => makeWalk({ date, steps: 6000 })));
    expect(badgeById(state, "goal-days-7").unlocked).toBe(true);
    expect(badgeById(state, "streak-3").unlocked).toBe(true);
    expect(badgeById(state, "streak-7").unlocked).toBe(true);
    expect(badgeById(state, "walks-10").unlocked).toBe(false);
    expect(badgeById(state, "walks-10").progress.current).toBe(7);
  });

  it("하루 목표를 낮추면 목표 달성일 기준도 함께 바뀌어요", () => {
    const walks = [makeWalk({ date: "2026-12-13", steps: 4000 })];
    expect(badgeById(stateWith(walks), "goal-day").unlocked).toBe(false);
    expect(badgeById(stateWith(walks, { goalSteps: 4000 }), "goal-day").unlocked).toBe(true);
  });

  it("아침·저녁·한 시간 산책 배지를 시작 시각과 시간으로 판단해요", () => {
    const morning = makeWalk({
      date: "2026-12-13",
      startedAt: new Date("2026-12-13T07:30:00").getTime(),
      minutes: 20,
    });
    const evening = makeWalk({
      date: "2026-12-12",
      startedAt: new Date("2026-12-12T20:10:00").getTime(),
      minutes: 70,
    });
    const state = stateWith([morning, evening]);
    expect(badgeById(state, "morning").unlocked).toBe(true);
    expect(badgeById(state, "evening").unlocked).toBe(true);
    expect(badgeById(state, "hour-long").unlocked).toBe(true);
  });

  it("누적 5만 보·30만 보 배지의 진행 상황을 보여 줘요", () => {
    const state = stateWith([
      makeWalk({ date: "2026-12-13", steps: 30_000 }),
      makeWalk({ date: "2026-12-12", steps: 25_000 }),
    ]);
    expect(badgeById(state, "total-50k").unlocked).toBe(true);
    expect(badgeById(state, "total-300k").unlocked).toBe(false);
    expect(badgeById(state, "total-300k").progress).toEqual({ current: 55_000, target: 300_000 });
  });

  it("배지 안내는 현금·쿠폰 교환이 없다는 점을 분명히 해요", () => {
    expect(BADGE_NOTICE).toContain("현금");
    expect(BADGE_NOTICE).toContain("쿠폰");
    expect(BADGE_NOTICE).toContain("성취 배지");
  });
});
