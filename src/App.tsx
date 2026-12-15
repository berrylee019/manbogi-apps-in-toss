import { useCallback, useEffect, useRef, useState } from "react";
import { SafeArea } from "@apps-in-toss/web-framework";
import { AdBanner } from "./components/AdBanner";
import { TabBar, type TabId } from "./components/TabBar";
import { Toast } from "./components/Toast";
import { AD_GROUP_IDS, BANNER_SLOT_HEIGHT } from "./ads/adConfig";
import { useFullScreenAd } from "./ads/useFullScreenAd";
import { useAppStore } from "./state/store";
import { useStepSensor } from "./lib/motionSensor";
import { Today } from "./pages/Today";
import { History } from "./pages/History";
import { Badges } from "./pages/Badges";
import { Settings } from "./pages/Settings";

/** Safe Area 값을 못 읽는 환경(일반 브라우저)에서 쓸 기본 하단 여백 */
const BASE_BOTTOM_INSET = 16;
/** 탭 바 높이 */
const TABBAR_HEIGHT = 62;

interface ToastState {
  id: number;
  message: string;
  undo?: () => void;
}

/** 산책 중에는 1초마다, 평소에는 30초마다 시각을 갱신해요 */
function useNow(fast: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = window.setInterval(tick, fast ? 1000 : 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fast]);
  return now;
}

export function App() {
  const { state, update, reset, saveFailed } = useAppStore();
  const running = Boolean(state.activeWalk?.running);
  const now = useNow(running);
  const [tab, setTab] = useState<TabId>("today");
  const [bottomInset, setBottomInset] = useState(BASE_BOTTOM_INSET);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // 전면 광고: '산책 완료하고 저장하기'에서만, 3분 쿨다운으로 조용히 노출해요.
  const { show: showInterstitial } = useFullScreenAd({ adGroupId: AD_GROUP_IDS.interstitial });

  // 걸음은 앱이 켜져 있는 동안 계속 세요. (다른 탭을 보고 있어도 걸음이 끊기지 않게 App에서 연결해요)
  const addSensorSteps = useCallback(
    (steps: number) => {
      if (!Number.isFinite(steps) || steps <= 0) return;
      update((prev) =>
        prev.activeWalk
          ? {
              ...prev,
              activeWalk: {
                ...prev.activeWalk,
                sensorSteps: Math.max(0, Math.round(prev.activeWalk.sensorSteps) + Math.round(steps)),
              },
            }
          : prev,
      );
    },
    [update],
  );
  const motion = useStepSensor(Boolean(state.activeWalk?.running), addSensorSteps);

  const notify = useCallback((message: string, undo?: () => void) => {
    setToast({ id: Date.now(), message, undo });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.undo ? 6000 : 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // 탭을 바꿀 때만 맨 위로 올려요. (처음 열 때는 이미 맨 위이고,
  // 산책 중에는 타이머 카드로 스크롤한 위치를 그대로 둬요)
  const lastTab = useRef<TabId>(tab);
  useEffect(() => {
    if (lastTab.current === tab) return;
    lastTab.current = tab;
    window.scrollTo(0, 0);
  }, [tab]);

  // 앱인토스 SDK 3.x SafeArea 하단 여백 적용 (일반 브라우저 fallback 포함)
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    try {
      const current = SafeArea.get();
      if (current && typeof current.bottom === "number" && Number.isFinite(current.bottom)) {
        setBottomInset(Math.max(BASE_BOTTOM_INSET, current.bottom));
      }
      if (typeof SafeArea.subscribe === "function") {
        unsubscribe = SafeArea.subscribe({
          onEvent: (insets) => {
            if (insets && typeof insets.bottom === "number" && Number.isFinite(insets.bottom)) {
              setBottomInset(Math.max(BASE_BOTTOM_INSET, insets.bottom));
            }
          },
        });
      }
    } catch {
      setBottomInset(BASE_BOTTOM_INSET);
    }
    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, []);

  const onWalkSaved = useCallback(() => {
    // 기록을 먼저 반영하고, 화면이 갱신된 뒤에 광고를 시도해요. (실패해도 앱은 그대로)
    window.setTimeout(() => showInterstitial(), 500);
  }, [showInterstitial]);

  const contentPadding = bottomInset + TABBAR_HEIGHT + (bannerVisible ? BANNER_SLOT_HEIGHT : 0) + 28;

  return (
    <>
      <div className="app-shell" style={{ paddingBottom: contentPadding }}>
        {tab === "today" && (
          <Today
            state={state}
            now={now}
            update={update}
            notify={notify}
            onWalkSaved={onWalkSaved}
            motion={motion}
          />
        )}
        {tab === "history" && <History state={state} now={now} update={update} notify={notify} />}
        {tab === "badges" && <Badges state={state} />}
        {tab === "settings" && (
          <Settings state={state} update={update} reset={reset} notify={notify} saveFailed={saveFailed} />
        )}
      </div>

      <div className="bottom-stack" style={{ paddingBottom: bottomInset }}>
        <AdBanner onVisibilityChange={setBannerVisible} />
        <TabBar active={tab} onChange={setTab} />
      </div>

      {toast && (
        <div className="toast-layer" style={{ bottom: contentPadding - 8 }}>
          <Toast
            message={toast.message}
            actionLabel={toast.undo ? "되돌리기" : undefined}
            onAction={toast.undo}
            onClose={() => setToast(null)}
          />
        </div>
      )}
    </>
  );
}
