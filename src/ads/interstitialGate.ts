import { AD_ERROR_LIMITED_PLACEMENT, readAdErrorCode } from "./adConfig";

/**
 * 전면형 광고를 "언제 시도해도 되는지"만 판단하는 순수 로직이에요. (SDK를 몰라요)
 *
 * - 같은 사람에게 3분 안에 다시 노출하지 않도록 쿨다운을 둬요.
 * - `1005`(광고가 제한된 지면)를 받으면 그 세션에서는 더 이상 시도하지 않아요.
 * - `1003`(재고 부족)·네트워크 오류·failedToShow는 쿨다운만 적용하고, 쿨다운이 지나면 다시 시도해요.
 */
export interface InterstitialGate {
  canAttempt: (now: number) => boolean;
  markAttempt: (now: number) => void;
  block: () => void;
  isBlocked: () => boolean;
}

export function createInterstitialGate(cooldownMs: number): InterstitialGate {
  let lastAttemptAt = Number.NEGATIVE_INFINITY;
  let blocked = false;
  return {
    canAttempt(now) {
      return !blocked && now - lastAttemptAt >= cooldownMs;
    },
    markAttempt(now) {
      lastAttemptAt = now;
    },
    block() {
      blocked = true;
    },
    isBlocked() {
      return blocked;
    },
  };
}

/** 이 에러를 받은 뒤에도 다시 시도해도 되는지 알려 줘요. */
export function shouldBlockInterstitial(error: unknown): boolean {
  return readAdErrorCode(error) === AD_ERROR_LIMITED_PLACEMENT;
}
