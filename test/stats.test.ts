import { describe, expect, it } from "vitest";
import {
  bestStreak,
  currentStreak,
  dailySteps,
  goalDaysIn,
  goalDaysTotal,
  groupByDate,
  maxSingleWalkSteps,
  monthSummary,
  sortWalks,
  sumTotals,
  totalsOn,
  weekSummary,
  walksOn,
} from "../src/domain/stats";
import { makeWalk } from "./fixtures";

describe("합계", () => {
  it("걸음·거리·시간·칼로리를 더해요", () => {
    const walks = [
      makeWalk({ date: "2026-12-13", steps: 3000, minutes: 30, distanceM: 2100, calories: 110 }),
      makeWalk({ date: "2026-12-13", steps: 2000, minutes: 20, distanceM: 1400, calories: 70 }),
    ];
    expect(sumTotals(walks)).toEqual({
      steps: 5000,
      meters: 3500,
      minutes: 50,
      calories: 180,
      count: 2,
    });
  });

  it("빈 목록은 0이에요", () => {
    expect(sumTotals([])).toEqual({ steps: 0, meters: 0, minutes: 0, calories: 0, count: 0 });
  });

  it("그날 기록만 골라요", () => {
    const walks = [
      makeWalk({ date: "2026-12-13", steps: 1000 }),
      makeWalk({ date: "2026-12-12", steps: 9000 }),
    ];
    expect(walksOn(walks, "2026-12-13")).toHaveLength(1);
    expect(totalsOn(walks, "2026-12-13").steps).toBe(1000);
    expect(totalsOn(walks, "2026-12-11").steps).toBe(0);
  });

  it("최신 산책이 먼저 와요", () => {
    const walks = [
      makeWalk({ date: "2026-12-13", startedAt: 100 }),
      makeWalk({ date: "2026-12-13", startedAt: 300 }),
      makeWalk({ date: "2026-12-13", startedAt: 200 }),
    ];
    expect(sortWalks(walks).map((walk) => walk.startedAt)).toEqual([300, 200, 100]);
  });
});

describe("이번 주 요약 (월요일 시작)", () => {
  const walks = [
    makeWalk({ date: "2026-12-06", steps: 9000 }), // 지난주 일요일
    makeWalk({ date: "2026-12-07", steps: 7000 }), // 이번 주 월요일
    makeWalk({ date: "2026-12-13", steps: 6000 }), // 오늘 (일)
    makeWalk({ date: "2026-12-13", steps: 1000 }),
    makeWalk({ date: "2026-12-14", steps: 5000 }), // 다음 주
  ];

  it("월~일 7일 범위를 계산해요", () => {
    const week = weekSummary(walks, "2026-12-13", 6000);
    expect(week.days).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
    expect(week.from).toBe("2026-12-07");
    expect(week.to).toBe("2026-12-13");
    expect(week.totals.steps).toBe(14_000);
    expect(week.totals.count).toBe(3);
  });

  it("목표를 채운 날은 하루 합계로 세요", () => {
    const week = weekSummary(walks, "2026-12-13", 6000);
    // 12-07 7,000 / 12-13 7,000(합계) → 2일
    expect(week.goalDays).toBe(2);
  });
});

describe("이번 달 요약", () => {
  it("그 달 1일부터 말일까지만 세요", () => {
    const walks = [
      makeWalk({ date: "2026-11-30", steps: 4000 }),
      makeWalk({ date: "2026-12-01", steps: 4000 }),
      makeWalk({ date: "2026-12-31", steps: 4000 }),
      makeWalk({ date: "2027-01-01", steps: 4000 }),
    ];
    const month = monthSummary(walks, "2026-12-13", 6000);
    expect(month.from).toBe("2026-12-01");
    expect(month.to).toBe("2026-12-31");
    expect(month.totals.steps).toBe(8000);
    expect(month.totals.count).toBe(2);
  });

  it("2월 말일도 정확해요", () => {
    const month = monthSummary([], "2028-02-10", 6000);
    expect(month.to).toBe("2028-02-29");
  });
});

describe("연속 산책일", () => {
  it("오늘부터 거슬러 세요", () => {
    const walks = [
      makeWalk({ date: "2026-12-13" }),
      makeWalk({ date: "2026-12-12" }),
      makeWalk({ date: "2026-12-11" }),
      makeWalk({ date: "2026-12-09" }),
    ];
    expect(currentStreak(walks, "2026-12-13")).toBe(3);
  });

  it("오늘 아직 안 걸었으면 어제까지를 세요", () => {
    const walks = [makeWalk({ date: "2026-12-12" }), makeWalk({ date: "2026-12-11" })];
    expect(currentStreak(walks, "2026-12-13")).toBe(2);
  });

  it("이틀 이상 비면 연속이 끊겨요", () => {
    const walks = [makeWalk({ date: "2026-12-11" })];
    expect(currentStreak(walks, "2026-12-13")).toBe(0);
  });

  it("기록이 없으면 0일", () => {
    expect(currentStreak([], "2026-12-13")).toBe(0);
  });

  it("가장 길었던 연속 기록을 찾아요", () => {
    const walks = [
      makeWalk({ date: "2026-12-01" }),
      makeWalk({ date: "2026-12-02" }),
      makeWalk({ date: "2026-12-03" }),
      makeWalk({ date: "2026-12-05" }),
      makeWalk({ date: "2026-12-06" }),
    ];
    expect(bestStreak(walks)).toBe(3);
    expect(bestStreak([])).toBe(0);
  });
});

describe("목표 달성일·기록 묶기", () => {
  const walks = [
    makeWalk({ date: "2026-12-10", steps: 6500 }),
    makeWalk({ date: "2026-12-11", steps: 3000 }),
    makeWalk({ date: "2026-12-11", steps: 3500 }),
    makeWalk({ date: "2026-12-12", steps: 1000 }),
  ];

  it("여러 번 걸은 날은 합계로 목표를 판단해요", () => {
    expect(goalDaysIn(walks, "2026-12-01", "2026-12-31", 6000)).toBe(2);
    expect(goalDaysTotal(walks, 6000)).toBe(2);
  });

  it("날짜별로 묶고 최신 날짜가 먼저 와요", () => {
    const groups = groupByDate(walks);
    expect(groups.map((group) => group.date)).toEqual(["2026-12-12", "2026-12-11", "2026-12-10"]);
    expect(groups[1].walks).toHaveLength(2);
    expect(groups[1].totals.steps).toBe(6500);
  });

  it("하루 합계를 날짜별로 보여 줘요", () => {
    const daily = dailySteps(walks);
    expect(daily.get("2026-12-11")).toBe(6500);
    expect(daily.get("2026-12-12")).toBe(1000);
  });

  it("한 번에 가장 많이 걸은 기록", () => {
    expect(maxSingleWalkSteps(walks)).toBe(6500);
    expect(maxSingleWalkSteps([])).toBe(0);
  });
});
