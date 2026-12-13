import { useCallback, useEffect, useRef } from "react";
import { Ads } from "@apps-in-toss/web-framework";
import { INTERSTITIAL_COOLDOWN_MS, readAdErrorCode } from "./adConfig";
import { createInterstitialGate, shouldBlockInterstitial } from "./interstitialGate";

interface UseFullScreenAdOptions {
  /** 전면형 광고 그룹 ID */
  adGroupId: string;
  /** 전면 광고 재노출 최소 간격 (기본 3분) */
  cooldownMs?: number;
}

/**
 * 전면형 광고를 "보여줄 수 있을 때만, 조용히" 노출하는 훅이에요.
 *
 * - `show()`는 예외를 던지거나 앱 흐름을 기다리게 하지 않아요. (fire-and-forget)
 *   광고가 없거나 실패해도 포인트 적립·기록은 그대로 진행돼요.
 * - 지원하지 않는 환경(일반 브라우저, 낮은 토스 앱 버전)에서는 아무 일도 하지 않아요.
 * - `1005`(광고가 제한된 지면)를 받으면 그 세션에서는 더 이상 시도하지 않아요.
 * - `1003`(재고 부족)·네트워크 오류·`failedToShow`는 쿨다운이 지난 뒤에만 다시 시도해요.
 */
export function useFullScreenAd({ adGroupId, cooldownMs = INTERSTITIAL_COOLDOWN_MS }: UseFullScreenAdOptions) {
  const gateRef = useRef(createInterstitialGate(cooldownMs));
  const inFlightRef = useRef(false);
  const cleanupsRef = useRef<Array<() => void>>([]);

  const releaseAll = useCallback(() => {
    const pending = cleanupsRef.current;
    cleanupsRef.current = [];
    pending.forEach((cleanup) => {
      try {
        cleanup();
      } catch {
        // 해제 중 오류는 무시
      }
    });
  }, []);

  useEffect(() => releaseAll, [releaseAll]);

  const show = useCallback(() => {
    const gate = gateRef.current;
    if (inFlightRef.current || !gate.canAttempt(Date.now())) return;

    let supported = false;
    try {
      supported = Ads.loadFullScreenAd.isSupported() && Ads.showFullScreenAd.isSupported();
    } catch {
      supported = false;
    }
    if (!supported) {
      gate.block();
      return;
    }

    gate.markAttempt(Date.now());
    inFlightRef.current = true;
    releaseAll();

    let settled = false;
    let showing = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      inFlightRef.current = false;
      releaseAll();
    };

    const handleError = (error: unknown) => {
      if (shouldBlockInterstitial(error)) {
        // 광고 운영 정책상 송출이 제한된 지면: 이 세션에서는 다시 요청하지 않아요.
        gate.block();
      }
      console.warn("[ads] 전면 광고를 노출하지 못했어요. 앱 기능은 그대로 동작해요.", readAdErrorCode(error) ?? error);
      finish();
    };

    const showLoadedAd = () => {
      if (settled || showing) return;
      showing = true;
      try {
        const unsubscribeShow = Ads.showFullScreenAd({
          options: { adGroupId },
          onEvent: (event) => {
            if (event.type === "failedToShow") {
              finish();
              return;
            }
            if (event.type === "dismissed" || event.type === "clicked") {
              finish();
            }
          },
          onError: handleError,
        });
        cleanupsRef.current.push(unsubscribeShow);
      } catch (error) {
        handleError(error);
      }
    };

    try {
      const unsubscribeLoad = Ads.loadFullScreenAd({
        options: { adGroupId },
        onEvent: (event) => {
          if (settled) return;
          if (event.type === "loaded") showLoadedAd();
        },
        onError: handleError,
      });
      cleanupsRef.current.push(unsubscribeLoad);
    } catch (error) {
      handleError(error);
    }

    // 이벤트가 끝내 오지 않아도 다음 노출이 영구히 막히지 않도록 안전장치를 둬요.
    if (!settled) {
      const safetyTimer = window.setTimeout(finish, 90 * 1000);
      cleanupsRef.current.push(() => window.clearTimeout(safetyTimer));
    }
  }, [adGroupId, releaseAll]);

  return { show };
}
