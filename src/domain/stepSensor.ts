/**
 * 가속도 센서(DeviceMotionEvent)로 걸음을 세는 계산 (기기 안에서만 동작해요)
 *
 * 원리
 * - 가속도 크기 |a| = √(x² + y² + z²) 는 서 있을 때 중력(약 9.8 m/s²)만큼 나와요.
 * - 저역통과(low-pass) 필터로 중력 기저선을 따라가며 빼면, 걷는 동안의 출렁임(선형 가속도)만 남아요.
 * - 그 값이 위로 임계치를 넘는 순간을 한 걸음으로 세고, 다시 아래로 내려와야 다음 걸음을 세요
 *   (히스테리시스). 두 걸음 사이 최소 간격(기본 300ms)을 두어 손떨림·미세 진동은 걸러요.
 *
 * 이 파일은 DOM 없이 순수 계산만 해서 테스트에서 그대로 쓸 수 있어요.
 */

/** 센서 샘플 한 개 */
export interface MotionSample {
  x: number;
  y: number;
  z: number;
  /** 샘플 시각(ms) */
  t: number;
  /**
   * 이 값에 중력 성분이 들어 있는지.
   * `accelerationIncludingGravity`는 true(기본), 중력이 빠진 `acceleration`은 false로 넣어요.
   */
  includesGravity?: boolean;
}

export interface StepDetectorOptions {
  /** 중력 기저선이 따라가는 속도 (Hz). 낮을수록 천천히 따라가요. */
  gravityCutoffHz?: number;
  /** 걸음으로 인정하는 위쪽 임계치 (m/s²) */
  peakThreshold?: number;
  /** 다음 걸음을 세려면 이 값 아래로 내려와야 해요 (m/s²) */
  releaseThreshold?: number;
  /** 두 걸음 사이 최소 간격 (ms) — 미세 진동·손떨림을 걸러요 */
  minStepIntervalMs?: number;
  /** 샘플 간격이 이보다 벌어지면 중력 기저선을 새로 잡아요 (ms) */
  resetGapMs?: number;
}

export const STEP_DETECTOR_DEFAULTS = {
  gravityCutoffHz: 0.5,
  peakThreshold: 1.1,
  releaseThreshold: 0.5,
  minStepIntervalMs: 300,
  resetGapMs: 1000,
} as const;

type ResolvedOptions = { -readonly [K in keyof typeof STEP_DETECTOR_DEFAULTS]: number };

/** 샘플 간격이 벌어져도 중력 기저선이 한 번에 튀지 않게 하는 계수 상한 */
const MAX_GRAVITY_ALPHA = 0.35;

function resolveOptions(options: StepDetectorOptions): ResolvedOptions {
  const resolved = { ...STEP_DETECTOR_DEFAULTS } as ResolvedOptions;
  for (const key of Object.keys(STEP_DETECTOR_DEFAULTS) as (keyof ResolvedOptions)[]) {
    const value = options[key];
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      resolved[key] = value;
    }
  }
  return resolved;
}

/** 걸음 감지기 — 같은 인스턴스에 샘플을 차례로 넣으면 누적 걸음수를 돌려줘요 */
export class StepDetector {
  private readonly options: ResolvedOptions;
  private gravity: number | null = null;
  private lastSampleAt: number | null = null;
  private lastStepAt = Number.NEGATIVE_INFINITY;
  /** 다음 걸음을 셀 준비가 됐는지 (위쪽 피크를 한 번 세면 다시 내려와야 해요) */
  private armed = false;
  private steps = 0;

  constructor(options: StepDetectorOptions = {}) {
    this.options = resolveOptions(options);
  }

  /** 지금까지 센 누적 걸음수 */
  get value(): number {
    return this.steps;
  }

  /** 누적 걸음수를 0으로 되돌려요 (일시정지·다시 시작할 때) */
  reset(): void {
    this.gravity = null;
    this.lastSampleAt = null;
    this.lastStepAt = Number.NEGATIVE_INFINITY;
    this.armed = false;
    this.steps = 0;
  }

  /** 샘플 하나를 넣고 누적 걸음수를 돌려줘요 */
  push(sample: MotionSample): number {
    const { x, y, z, t } = sample;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(t)) {
      return this.steps;
    }

    const magnitude = Math.sqrt(x * x + y * y + z * z);
    const dt = this.lastSampleAt === null ? 0 : t - this.lastSampleAt;
    if (dt < 0) return this.steps; // 시각이 뒤로 가는 샘플은 건너뛰어요.
    this.lastSampleAt = t;

    // 중력이 빠진 값(acceleration)이면 기저선 없이 크기 자체를 선형 가속도로 봐요.
    const includesGravity = sample.includesGravity !== false;
    let linear: number;

    if (!includesGravity) {
      linear = magnitude;
    } else {
      if (this.gravity === null || dt > this.options.resetGapMs) {
        // 처음 값이거나 샘플이 오래 끊겼으면 지금 값을 중력 기저선으로 새로 잡아요.
        this.gravity = magnitude;
        this.armed = false;
        return this.steps;
      }
      // 저역통과 필터: 중력 기저선을 천천히 따라가요.
      // 샘플 간격이 벌어져도 기저선이 한 번에 튀지 않게 계수에 상한을 둬요.
      const rawAlpha =
        dt > 0 ? 1 - Math.exp(-2 * Math.PI * this.options.gravityCutoffHz * (dt / 1000)) : 0.05;
      const alpha = Math.min(MAX_GRAVITY_ALPHA, Math.max(0, rawAlpha));
      this.gravity += alpha * (magnitude - this.gravity);
      linear = magnitude - this.gravity;
    }

    if (linear > this.options.peakThreshold) {
      // 위로 넘는 순간 = 걸음 후보. 최소 간격을 지키고, 내려온 뒤(armed)에만 세요.
      if (this.armed && t - this.lastStepAt >= this.options.minStepIntervalMs) {
        this.steps += 1;
        this.lastStepAt = t;
        this.armed = false;
      }
    } else if (linear < this.options.releaseThreshold) {
      this.armed = true;
    }

    return this.steps;
  }
}

/** 가속도 벡터의 크기 (m/s²) */
export function accelerationMagnitude(x: number, y: number, z: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return 0;
  return Math.sqrt(x * x + y * y + z * z);
}
