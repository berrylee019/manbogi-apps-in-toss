import { describe, expect, it } from "vitest";
import {
  STEP_DETECTOR_DEFAULTS,
  StepDetector,
  accelerationMagnitude,
  type MotionSample,
} from "../src/domain/stepSensor";

/** 초당 샘플 수 (실제 devicemotion은 보통 30~60Hz) */
const HZ = 50;
const DT_MS = 1000 / HZ;

interface WalkingOptions {
  /** 걷는 시간(초) */
  seconds: number;
  /** 초당 걸음 수 (보통 1.6~2.2) */
  stepsPerSecond?: number;
  /** 위아래 출렁임 크기 (m/s²) */
  amplitude?: number;
  /** 잡음 크기 (m/s²) */
  noise?: number;
  startAt?: number;
}

/** 걷는 동안의 가속도 신호를 만들어요 (중력 포함) */
function walkingSamples({
  seconds,
  stepsPerSecond = 1.9,
  amplitude = 3.2,
  noise = 0.15,
  startAt = 0,
}: WalkingOptions): { samples: MotionSample[]; expectedSteps: number } {
  const samples: MotionSample[] = [];
  const count = Math.round(seconds * HZ);
  let seed = 12345;
  const rand = () => {
    // 재현 가능한 잡음 (간단한 LCG)
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648 - 0.5;
  };
  for (let i = 0; i < count; i += 1) {
    const t = startAt + i * DT_MS;
    const phase = 2 * Math.PI * stepsPerSecond * (t / 1000);
    const z = 9.8 + amplitude * Math.sin(phase) + noise * rand();
    const y = 1.2 * Math.sin(phase + Math.PI / 3) + noise * rand();
    const x = 0.4 * Math.sin(phase + Math.PI / 2) + noise * rand();
    samples.push({ x, y, z, t });
  }
  return { samples, expectedSteps: Math.round(seconds * stepsPerSecond) };
}

/** 서 있을 때의 신호 (중력 + 아주 작은 잡음) */
function standingSamples(seconds: number, noise = 0.05): MotionSample[] {
  const samples: MotionSample[] = [];
  const count = Math.round(seconds * HZ);
  let seed = 777;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648 - 0.5;
  };
  for (let i = 0; i < count; i += 1) {
    const t = i * DT_MS;
    samples.push({ x: noise * rand(), y: noise * rand(), z: 9.8 + noise * rand(), t });
  }
  return samples;
}

function run(samples: MotionSample[], detector = new StepDetector()): number {
  let steps = 0;
  for (const sample of samples) steps = detector.push(sample);
  return steps;
}

describe("가속도 센서 걸음 감지", () => {
  it("가만히 있으면 걸음이 0이에요", () => {
    expect(run(standingSamples(30))).toBe(0);
  });

  it("걷는 신호는 걸은 만큼 세요", () => {
    const { samples, expectedSteps } = walkingSamples({ seconds: 30, stepsPerSecond: 1.9 });
    const steps = run(samples);
    expect(steps).toBeGreaterThan(expectedSteps * 0.8);
    expect(steps).toBeLessThan(expectedSteps * 1.1);
  });

  it("빠르게 걸어도 걸음 수가 비슷하게 나와요", () => {
    const slow = run(walkingSamples({ seconds: 20, stepsPerSecond: 1.5 }).samples);
    const fast = run(walkingSamples({ seconds: 20, stepsPerSecond: 2.4 }).samples);
    expect(slow).toBeGreaterThan(20 * 1.5 * 0.8);
    expect(fast).toBeGreaterThan(20 * 2.4 * 0.8);
    expect(fast).toBeGreaterThan(slow);
  });

  it("손떨림·미세 진동(작은 흔들림)은 걸음으로 세지 않아요", () => {
    const samples: MotionSample[] = [];
    const count = 20 * HZ;
    for (let i = 0; i < count; i += 1) {
      const t = i * DT_MS;
      const phase = 2 * Math.PI * 8 * (t / 1000); // 초당 8번 떠는 손떨림
      samples.push({ x: 0.5 * Math.sin(phase), y: 0.5 * Math.cos(phase), z: 9.8 + 0.5 * Math.sin(phase), t });
    }
    expect(run(samples)).toBe(0);
  });

  it("아주 짧은 간격의 두 피크는 한 걸음으로 봐요 (디바운스)", () => {
    const detector = new StepDetector();
    const samples: MotionSample[] = [{ x: 0, y: 0, z: 9.8, t: 0 }];
    // 0.1초 사이에 두 번 크게 튀어도 한 걸음만
    samples.push({ x: 0, y: 0, z: 13.5, t: 100 });
    samples.push({ x: 0, y: 0, z: 9.8, t: 150 });
    samples.push({ x: 0, y: 0, z: 13.5, t: 200 });
    samples.push({ x: 0, y: 0, z: 9.8, t: 250 });
    expect(run(samples, detector)).toBe(1);
  });

  it("최소 간격(기본 300ms)보다 벌어진 걸음은 따로 세요", () => {
    const detector = new StepDetector();
    const samples: MotionSample[] = [];
    // 먼저 서 있는 상태로 기저선을 잡고 걸음 준비(armed)를 해 둬요.
    for (let i = 0; i < 10; i += 1) samples.push({ x: 0, y: 0, z: 9.8, t: i * DT_MS });
    let t = 500;
    const peak = () => {
      samples.push({ x: 0, y: 0, z: 13.5, t });
      samples.push({ x: 0, y: 0, z: 9.8, t: t + 40 });
      t += 60;
    };
    peak(); // 500ms — 첫 걸음
    t = 700;
    peak(); // 700ms — 200ms 뒤라 세지 않아요 (디바운스)
    t = 1100;
    peak(); // 1100ms — 600ms 뒤라 따로 세요

    expect(run(samples, detector)).toBe(2);
    expect(STEP_DETECTOR_DEFAULTS.minStepIntervalMs).toBe(300);
  });

  it("샘플이 끊겼다 이어져도 없는 걸음을 만들지 않아요", () => {
    const detector = new StepDetector();
    const first = walkingSamples({ seconds: 5 }).samples;
    const beforeGap = run(first, detector);
    // 3초 동안 센서 이벤트가 없다가 다시 걷기 시작
    const last = first[first.length - 1];
    const rest: MotionSample[] = [
      { x: 0, y: 0, z: 9.8, t: last.t + 3000 },
      { x: 0, y: 0, z: 9.8, t: last.t + 3100 },
    ];
    run(rest, detector);
    const resumed = walkingSamples({ seconds: 5, startAt: last.t + 3200 }).samples;
    const afterResume = run(resumed, detector);
    expect(afterResume - beforeGap).toBeGreaterThan(5);
    expect(afterResume - beforeGap).toBeLessThanOrEqual(12);
  });

  it("중력이 빠진 acceleration 값도 셀 수 있어요", () => {
    const samples: MotionSample[] = [];
    const count = 20 * HZ;
    for (let i = 0; i < count; i += 1) {
      const t = i * DT_MS;
      const phase = 2 * Math.PI * 1.9 * (t / 1000);
      samples.push({
        x: 0,
        y: 0,
        z: 3.2 * Math.sin(phase),
        t,
        includesGravity: false,
      });
    }
    const steps = run(samples);
    expect(steps).toBeGreaterThan(20 * 1.9 * 0.8);
  });

  it("reset하면 누적 걸음수가 0으로 돌아가요", () => {
    const detector = new StepDetector();
    expect(run(walkingSamples({ seconds: 5 }).samples, detector)).toBeGreaterThan(5);
    detector.reset();
    expect(detector.value).toBe(0);
  });

  it("숫자가 아닌 값·시각이 뒤로 가는 샘플은 무시해요", () => {
    const detector = new StepDetector();
    expect(detector.push({ x: Number.NaN, y: 0, z: 9.8, t: 0 })).toBe(0);
    expect(detector.push({ x: 0, y: 0, z: 9.8, t: 100 })).toBe(0);
    expect(detector.push({ x: 0, y: 0, z: 13.5, t: 50 })).toBe(0);
  });

  it("가속도 크기를 계산해요", () => {
    expect(accelerationMagnitude(0, 0, 9.8)).toBeCloseTo(9.8, 5);
    expect(accelerationMagnitude(3, 4, 0)).toBe(5);
    expect(accelerationMagnitude(Number.NaN, 0, 0)).toBe(0);
  });

  it("임계치는 옵션으로 바꿀 수 있어요", () => {
    const sensitive = new StepDetector({ peakThreshold: 0.5, releaseThreshold: 0.2 });
    const samples = walkingSamples({ seconds: 10, amplitude: 0.8, noise: 0.05 }).samples;
    expect(run(samples, sensitive)).toBeGreaterThan(5);
    expect(run(samples, new StepDetector())).toBe(0);
  });
});
