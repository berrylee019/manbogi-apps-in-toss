import { describe, expect, it } from "vitest";
import {
  AD_ERROR_LIMITED_PLACEMENT,
  AD_ERROR_NO_FILL,
  AD_GROUP_IDS,
  INTERSTITIAL_BADGE,
  INTERSTITIAL_COOLDOWN_MS,
  INTERSTITIAL_NOTICE,
  TEST_AD_GROUP_IDS,
  isTestAdGroupId,
  readAdErrorCode,
} from "../src/ads/adConfig";
import { createInterstitialGate, shouldBlockInterstitial } from "../src/ads/interstitialGate";

const MINUTE = 60 * 1000;

describe("광고 그룹 ID", () => {
  it("지금은 테스트 광고 ID로 동작해요", () => {
    expect(AD_GROUP_IDS.banner).toBe(TEST_AD_GROUP_IDS.banner);
    expect(AD_GROUP_IDS.interstitial).toBe(TEST_AD_GROUP_IDS.interstitial);
    expect(isTestAdGroupId(AD_GROUP_IDS.banner)).toBe(true);
    expect(isTestAdGroupId("ait.v2.live.abc")).toBe(false);
  });

  it("전면 광고 안내 문구와 배지가 준비되어 있어요", () => {
    expect(INTERSTITIAL_NOTICE).toContain("광고");
    expect(INTERSTITIAL_NOTICE).toContain("저장하면");
    expect(INTERSTITIAL_BADGE).toBe("광고 안내");
  });
});

describe("전면 광고 쿨다운", () => {
  it("3분이 지나야 다시 노출해요", () => {
    const gate = createInterstitialGate(INTERSTITIAL_COOLDOWN_MS);
    const t0 = 1_000_000;
    expect(gate.canAttempt(t0)).toBe(true);
    gate.markAttempt(t0);
    expect(gate.canAttempt(t0 + 1)).toBe(false);
    expect(gate.canAttempt(t0 + 2 * MINUTE)).toBe(false);
    expect(gate.canAttempt(t0 + INTERSTITIAL_COOLDOWN_MS - 1)).toBe(false);
    expect(gate.canAttempt(t0 + INTERSTITIAL_COOLDOWN_MS)).toBe(true);
  });

  it("1005(제한된 지면)를 받으면 세션 동안 다시 시도하지 않아요", () => {
    const gate = createInterstitialGate(INTERSTITIAL_COOLDOWN_MS);
    gate.block();
    expect(gate.isBlocked()).toBe(true);
    expect(gate.canAttempt(Number.MAX_SAFE_INTEGER)).toBe(false);
  });
});

describe("광고 예외 처리", () => {
  it("1005만 세션 차단 대상이에요", () => {
    expect(shouldBlockInterstitial({ code: AD_ERROR_LIMITED_PLACEMENT })).toBe(true);
    expect(shouldBlockInterstitial({ code: AD_ERROR_NO_FILL })).toBe(false);
    expect(shouldBlockInterstitial({ code: 500 })).toBe(false);
    expect(shouldBlockInterstitial(new Error("network"))).toBe(false);
    expect(shouldBlockInterstitial(null)).toBe(false);
    expect(shouldBlockInterstitial(undefined)).toBe(false);
  });

  it("숫자 코드만 광고 에러 코드로 읽어요", () => {
    expect(readAdErrorCode({ code: 1003 })).toBe(1003);
    expect(readAdErrorCode({ code: "1003" })).toBeUndefined();
    expect(readAdErrorCode({ error: { code: 1005 } })).toBeUndefined();
    expect(readAdErrorCode(new Error("boom"))).toBeUndefined();
  });
});
