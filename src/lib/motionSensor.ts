/**
 * 휴대폰 동작 센서(DeviceMotionEvent) 연결
 *
 * - 안드로이드·일반 브라우저: 별도 허용 없이 `devicemotion` 이벤트가 와요.
 * - iOS(사파리·웹뷰): `DeviceMotionEvent.requestPermission()` 으로 **사용자 조작(버튼 누름) 안에서**
 *   허용을 받아야 이벤트가 와요. 그래서 '산책 시작'을 누른 그 자리에서 바로 요청해요.
 * - 세는 일은 `StepDetector`가 하고, 여기서는 이벤트 연결·허용·화면 갱신만 맡아요.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { StepDetector, type MotionSample } from "../domain/stepSensor";

/** 동작 센서 허용 상태 */
export type MotionPermission = "unknown" | "granted" | "denied" | "unsupported";

/** 센서에서 센 걸음수를 앱 상태에 반영하는 주기 (ms) — 걸음마다 저장하지 않게 묶어서 넘겨요 */
export const STEP_FLUSH_INTERVAL_MS = 400;

interface Vector3Like {
  x?: number | null;
  y?: number | null;
  z?: number | null;
}

interface DeviceMotionEventLike {
  accelerationIncludingGravity?: Vector3Like | null;
  acceleration?: Vector3Like | null;
  timeStamp?: number;
}

interface DeviceMotionEventCtorLike {
  requestPermission?: () => Promise<string>;
  prototype?: unknown;
}

function readCtor(): DeviceMotionEventCtorLike | null {
  const ctor = (globalThis as { DeviceMotionEvent?: unknown }).DeviceMotionEvent;
  if (ctor == null) return null;
  if (typeof ctor === "function" || typeof ctor === "object") return ctor as DeviceMotionEventCtorLike;
  return null;
}

/** 이 기기·브라우저가 동작 센서를 지원하는지 */
export function isMotionSensorSupported(): boolean {
  return readCtor() !== null;
}

/** iOS처럼 `requestPermission()` 으로 허용을 받아야 하는 환경인지 */
export function needsMotionPermission(): boolean {
  const ctor = readCtor();
  return typeof ctor?.requestPermission === "function";
}

function initialPermission(): MotionPermission {
  if (!isMotionSensorSupported()) return "unsupported";
  return needsMotionPermission() ? "unknown" : "granted";
}

/**
 * 동작 센서 허용을 요청해요. **버튼 클릭처럼 사용자 조작 안에서 바로** 불러야 해요.
 * 허용 창이 없는 환경(안드로이드 등)은 그대로 "granted"예요.
 */
export async function requestMotionPermission(): Promise<MotionPermission> {
  const ctor = readCtor();
  if (!ctor) return "unsupported";
  if (typeof ctor.requestPermission !== "function") return "granted";
  try {
    const result = await ctor.requestPermission();
    return result === "granted" ? "granted" : "denied";
  } catch {
    // 사용자가 닫았거나 웹뷰가 막은 경우
    return "denied";
  }
}

function validVector(vector: Vector3Like | null | undefined): { x: number; y: number; z: number } | null {
  if (!vector) return null;
  const { x, y, z } = vector;
  if (typeof x !== "number" || typeof y !== "number" || typeof z !== "number") return null;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  // 허용 전·센서 미지원 기기에서는 0,0,0 이 올 수 있어요. 그건 신호가 없어요.
  if (x === 0 && y === 0 && z === 0) return null;
  return { x, y, z };
}

/** `devicemotion` 이벤트 → 걸음 감지기에 넣을 샘플 (중력 포함 값을 먼저 써요) */
export function readMotionSample(event: Event): MotionSample | null {
  const ev = event as unknown as DeviceMotionEventLike;
  const withGravity = validVector(ev.accelerationIncludingGravity);
  const linear = withGravity ? null : validVector(ev.acceleration);
  const vector = withGravity ?? linear;
  if (!vector) return null;
  const rawTime = ev.timeStamp;
  const t =
    typeof rawTime === "number" && Number.isFinite(rawTime) && rawTime > 0 ? rawTime : Date.now();
  return { x: vector.x, y: vector.y, z: vector.z, t, includesGravity: withGravity !== null };
}

export interface StepSensorApi {
  /** 동작 센서 허용 상태 */
  permission: MotionPermission;
  /** 센서를 쓸 수 있는 기기인지 */
  supported: boolean;
  /** iOS 허용 창을 띄워요 (사용자 조작 안에서 호출) */
  requestPermission: () => Promise<MotionPermission>;
  /** 아직 앱 상태에 넣지 않은 걸음수를 바로 반영하고, 반영한 수를 돌려줘요 */
  flushSteps: () => number;
}

/**
 * 산책 중일 때 동작 센서를 연결해 걸음수를 세요.
 * @param counting 지금 걸음을 세는 중인지 (산책 중 + 달리는 중 + 허용됨)
 * @param onAdd 센 걸음수를 앱 상태에 더하는 함수
 */
export function useStepSensor(counting: boolean, onAdd: (steps: number) => void): StepSensorApi {
  const [permission, setPermission] = useState<MotionPermission>(initialPermission);
  const onAddRef = useRef(onAdd);
  const pendingRef = useRef(0);

  useEffect(() => {
    onAddRef.current = onAdd;
  }, [onAdd]);

  const flushSteps = useCallback((): number => {
    const pending = pendingRef.current;
    if (pending <= 0) return 0;
    pendingRef.current = 0;
    onAddRef.current(pending);
    return pending;
  }, []);

  const requestPermission = useCallback(async (): Promise<MotionPermission> => {
    const next = await requestMotionPermission();
    setPermission(next);
    return next;
  }, []);

  useEffect(() => {
    if (!counting || permission !== "granted") return;
    const detector = new StepDetector();
    const handler = (event: Event) => {
      const sample = readMotionSample(event);
      if (!sample) return;
      const before = detector.value;
      const after = detector.push(sample);
      if (after > before) pendingRef.current += after - before;
    };
    window.addEventListener("devicemotion", handler);
    const timer = window.setInterval(flushSteps, STEP_FLUSH_INTERVAL_MS);
    return () => {
      window.removeEventListener("devicemotion", handler);
      window.clearInterval(timer);
      // 멈추거나 산책이 끝날 때 남은 걸음을 잃지 않게 마지막으로 반영해요.
      flushSteps();
    };
  }, [counting, permission, flushSteps]);

  return {
    permission,
    supported: permission !== "unsupported",
    requestPermission,
    flushSteps,
  };
}
