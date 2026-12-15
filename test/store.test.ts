// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY, loadState } from "../src/state/store";

const MINUTE = 60 * 1000;

function legacyActiveWalk(ms: number) {
  const startedAt = Date.now() - ms;
  // 예전 버전 저장 데이터: sensorSteps가 없어요.
  return { startedAt, segmentStartedAt: startedAt, accumulatedMs: 0, running: true, extraSteps: 0, course: "" };
}

function save(activeWalk: unknown) {
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      goalSteps: 6000,
      strideCm: 70,
      weightKg: 65,
      walks: [],
      activeWalk,
    }),
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("진행 중인 산책 저장 데이터 호환", () => {
  it("센서 값이 없던 예전 데이터는 그때 보이던 시간 추정치를 이어받아요", () => {
    save(legacyActiveWalk(10 * MINUTE));
    const state = loadState();
    expect(state.activeWalk?.sensorSteps).toBe(1100);
    expect(state.activeWalk?.extraSteps).toBe(0);
    expect(state.activeWalk?.running).toBe(true);
  });

  it("예전 데이터의 직접 보정값은 그대로 남아요", () => {
    save({ ...legacyActiveWalk(5 * MINUTE), extraSteps: 120 });
    const state = loadState();
    expect(state.activeWalk?.sensorSteps).toBe(550);
    expect(state.activeWalk?.extraSteps).toBe(120);
  });

  it("센서 누적 값이 있으면 그 값을 그대로 써요", () => {
    save({ ...legacyActiveWalk(10 * MINUTE), sensorSteps: 42 });
    expect(loadState().activeWalk?.sensorSteps).toBe(42);
  });

  it("센서 값이 음수·숫자 아님·소수면 정리해서 저장해요", () => {
    save({ ...legacyActiveWalk(10 * MINUTE), sensorSteps: -5 });
    expect(loadState().activeWalk?.sensorSteps).toBe(1100);

    save({ ...legacyActiveWalk(10 * MINUTE), sensorSteps: Number.NaN });
    expect(loadState().activeWalk?.sensorSteps).toBe(1100);

    save({ ...legacyActiveWalk(10 * MINUTE), sensorSteps: 42.6 });
    expect(loadState().activeWalk?.sensorSteps).toBe(43);
  });
});
