// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../src/App";
import { STORAGE_KEY } from "../src/state/store";
import { createInitialState } from "../src/domain/types";
import type { AppState } from "../src/domain/types";
import { readMotionSample } from "../src/lib/motionSensor";

const MINUTE = 60 * 1000;
const HZ = 50;
const DT_MS = 1000 / HZ;

function seed(partial: Partial<AppState>) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...createInitialState(), ...partial }));
}

function stored(): AppState {
  return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as AppState;
}

function runningWalk(ms: number, sensorSteps = 0): NonNullable<AppState["activeWalk"]> {
  const startedAt = Date.now() - ms;
  return {
    startedAt,
    segmentStartedAt: startedAt,
    accumulatedMs: 0,
    running: true,
    sensorSteps,
    extraSteps: 0,
    course: "",
  };
}

/** 센서 이벤트 하나를 흘려보내요 (가속도 + 샘플 시각) */
function dispatchMotion(z: number, t: number, x = 0, y = 0) {
  const event = new Event("devicemotion");
  Object.defineProperty(event, "accelerationIncludingGravity", { value: { x, y, z } });
  Object.defineProperty(event, "timeStamp", { value: t });
  window.dispatchEvent(event);
}

/** 초당 1.9보로 걷는 동안의 센서 신호를 흘려보내요 */
function walkFor(seconds: number, startAt = 1000) {
  const count = Math.round(seconds * HZ);
  let seedValue = 4242;
  const rand = () => {
    seedValue = (seedValue * 1103515245 + 12345) % 2147483648;
    return seedValue / 2147483648 - 0.5;
  };
  for (let i = 0; i < count; i += 1) {
    const t = startAt + i * DT_MS;
    const phase = 2 * Math.PI * 1.9 * ((t - startAt) / 1000);
    dispatchMotion(
      9.8 + 3.2 * Math.sin(phase) + 0.1 * rand(),
      t,
      0.4 * Math.sin(phase),
      1.2 * Math.sin(phase + Math.PI / 3),
    );
  }
}

/** 걸음마다 앱 상태에 반영되는 걸 기다려요 (400ms마다 묶어서 반영) */
async function waitForSteps(min: number) {
  await waitFor(() => expect(stored().activeWalk?.sensorSteps ?? 0).toBeGreaterThan(min), {
    timeout: 2000,
  });
}

beforeEach(() => {
  cleanup();
  window.localStorage.clear();
});

/** jsdom이 기본으로 주는 DeviceMotionEvent (테스트마다 되돌려 놓아요) */
const ORIGINAL_DEVICE_MOTION = (window as { DeviceMotionEvent?: unknown }).DeviceMotionEvent;

afterEach(() => {
  (window as { DeviceMotionEvent?: unknown }).DeviceMotionEvent = ORIGINAL_DEVICE_MOTION;
});

describe("동작 센서로 걸음 세기", () => {
  it("걷는 신호를 받으면 걸음수가 올라가고, 저장하면 기록에 남아요", async () => {
    const user = userEvent.setup();
    seed({ activeWalk: runningWalk(20 * MINUTE) });
    render(<App />);

    walkFor(20);
    await waitForSteps(30);

    const timerStats = document.querySelector(".timer-stats") as HTMLElement;
    expect(timerStats.textContent).toMatch(/걸음수/);
    expect(timerStats.textContent).not.toMatch(/걸음수\s*0/);

    await user.click(screen.getByRole("button", { name: /산책 완료하고 저장하기/ }));

    await waitFor(() => expect(stored().walks).toHaveLength(1));
    const walk = stored().walks[0];
    expect(walk.source).toBe("timer");
    expect(walk.steps).toBeGreaterThan(30);
    expect(walk.steps).toBeLessThan(60);
    expect(stored().activeWalk).toBeNull();
  });

  it("가만히 있으면 걸음수가 0으로 유지돼요", async () => {
    seed({ activeWalk: runningWalk(20 * MINUTE) });
    render(<App />);

    // 서 있을 때의 신호 (중력 + 아주 작은 잡음)만 흘려보내요.
    for (let i = 0; i < 10 * HZ; i += 1) {
      dispatchMotion(9.8, 1000 + i * DT_MS, 0.02, 0.02);
    }
    await new Promise((resolve) => setTimeout(resolve, 600));

    expect(stored().activeWalk?.sensorSteps).toBe(0);
    const timerStats = document.querySelector(".timer-stats") as HTMLElement;
    expect(timerStats.textContent).toMatch(/걸음수\s*0/);
  });

  it("일시정지 중에는 걸음을 세지 않고, 다시 걸으면 이어서 세요", async () => {
    const user = userEvent.setup();
    seed({ activeWalk: runningWalk(20 * MINUTE) });
    render(<App />);

    walkFor(10, 1000);
    await waitForSteps(15);
    const afterFirst = stored().activeWalk?.sensorSteps ?? 0;

    await user.click(screen.getByRole("button", { name: "일시정지" }));
    await waitFor(() => expect(stored().activeWalk?.running).toBe(false));
    expect(screen.getByText("잠시 멈춤")).toBeTruthy();

    walkFor(10, 2000);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(stored().activeWalk?.sensorSteps).toBe(afterFirst);

    await user.click(screen.getByRole("button", { name: "계속 걷기" }));
    await waitFor(() => expect(stored().activeWalk?.running).toBe(true));

    walkFor(10, 4000);
    await waitFor(() => expect(stored().activeWalk?.sensorSteps ?? 0).toBeGreaterThan(afterFirst));
  });

  it("다른 탭을 보고 있어도 걸음을 계속 세요", async () => {
    const user = userEvent.setup();
    seed({ activeWalk: runningWalk(20 * MINUTE) });
    render(<App />);

    await user.click(screen.getByRole("button", { name: "기록" }));
    walkFor(10);
    await waitForSteps(15);

    await user.click(screen.getByRole("button", { name: "오늘 산책" }));
    const timerStats = document.querySelector(".timer-stats") as HTMLElement;
    expect(timerStats.textContent).toMatch(/걸음수/);
    expect(timerStats.textContent).not.toMatch(/걸음수\s*0/);
  });
});

describe("동작 센서 허용 (아이폰)", () => {
  it("'산책 시작'을 누르면 허용 창을 한 번 요청하고, 허용되면 걸음을 세요", async () => {
    const user = userEvent.setup();
    let calls = 0;
    class FakeDeviceMotionEvent extends Event {
      static requestPermission = async () => {
        calls += 1;
        return "granted";
      };
    }
    (window as { DeviceMotionEvent?: unknown }).DeviceMotionEvent = FakeDeviceMotionEvent;
    render(<App />);

    // 허용 안내 문구는 시작 전 화면에 있어요.
    expect(screen.getAllByText(/동작 센서 허용 창/).length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: /산책 시작/ }));

    await waitFor(() => expect(calls).toBe(1));
    expect(stored().activeWalk?.sensorSteps).toBe(0);

    walkFor(10, 5000);
    await waitForSteps(10);
    expect(calls).toBe(1);
  });

  it("허용을 거부하면 안내하고 걸음수를 세지 않아요", async () => {
    const user = userEvent.setup();
    class FakeDeviceMotionEvent extends Event {
      static requestPermission = async () => "denied";
    }
    (window as { DeviceMotionEvent?: unknown }).DeviceMotionEvent = FakeDeviceMotionEvent;
    render(<App />);

    await user.click(screen.getByRole("button", { name: /산책 시작/ }));

    await waitFor(() => expect(screen.getByText(/동작 센서 허용이 없어/)).toBeTruthy());
    expect(screen.getAllByText(/걸음수 직접 보정.*실제 걸음수를 넣어 주세요/).length).toBeGreaterThan(0);

    walkFor(10, 9000);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(stored().activeWalk?.sensorSteps).toBe(0);
  });

  it("허용 전에 시작한 산책은 카드의 허용 버튼으로 이어서 세요", async () => {
    const user = userEvent.setup();
    let calls = 0;
    class FakeDeviceMotionEvent extends Event {
      static requestPermission = async () => {
        calls += 1;
        return "granted";
      };
    }
    (window as { DeviceMotionEvent?: unknown }).DeviceMotionEvent = FakeDeviceMotionEvent;
    seed({ activeWalk: runningWalk(10 * MINUTE) });
    render(<App />);

    const allow = screen.getByRole("button", { name: "동작 센서 허용하고 걸음 세기" });
    walkFor(5, 1000);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(stored().activeWalk?.sensorSteps).toBe(0);

    await user.click(allow);
    await waitFor(() => expect(calls).toBe(1));

    walkFor(10, 3000);
    await waitForSteps(10);
  });

  it("동작 센서가 없는 환경에서는 직접 보정을 안내해요", async () => {
    const user = userEvent.setup();
    (window as { DeviceMotionEvent?: unknown }).DeviceMotionEvent = undefined;
    render(<App />);

    await user.click(screen.getByRole("button", { name: /산책 시작/ }));

    await waitFor(() => expect(screen.getAllByText(/동작 센서를 쓸 수 없어요/).length).toBeGreaterThan(0));
    expect(stored().activeWalk?.sensorSteps).toBe(0);
    // 산책 자체는 시작되고 시간은 재요.
    expect(screen.getByText("산책 중")).toBeTruthy();
    expect(screen.getByRole("timer")).toBeTruthy();
  });
});

describe("센서 이벤트 읽기", () => {
  it("중력 포함 값을 먼저 쓰고, 없으면 중력 없는 값을 써요", () => {
    const withGravity = new Event("devicemotion");
    Object.defineProperty(withGravity, "accelerationIncludingGravity", {
      value: { x: 0.5, y: 1.5, z: 9.7 },
    });
    Object.defineProperty(withGravity, "acceleration", { value: { x: 1, y: 1, z: 1 } });
    Object.defineProperty(withGravity, "timeStamp", { value: 1234 });
    expect(readMotionSample(withGravity)).toMatchObject({
      x: 0.5,
      y: 1.5,
      z: 9.7,
      t: 1234,
      includesGravity: true,
    });

    const linear = new Event("devicemotion");
    Object.defineProperty(linear, "accelerationIncludingGravity", { value: null });
    Object.defineProperty(linear, "acceleration", { value: { x: 0, y: 0, z: 2.4 } });
    Object.defineProperty(linear, "timeStamp", { value: 99 });
    expect(readMotionSample(linear)).toMatchObject({ z: 2.4, t: 99, includesGravity: false });
  });

  it("센서 값이 비어 있으면(허용 전 0,0,0 포함) 샘플을 만들지 않아요", () => {
    const event = new Event("devicemotion");
    Object.defineProperty(event, "accelerationIncludingGravity", { value: { x: 0, y: 0, z: 0 } });
    expect(readMotionSample(event)).toBeNull();

    const empty = new Event("devicemotion");
    expect(readMotionSample(empty)).toBeNull();
  });
});
