import { useState } from "react";
import { NumberSheet } from "../components/NumberSheet";
import { ConfirmDialog } from "../components/Sheet";
import { HomeScreenShareCard } from "../components/HomeScreenShareCard";
import { AD_GROUP_IDS, INTERSTITIAL_COOLDOWN_MS, isLiveAdGroupId } from "../ads/adConfig";
import {
  APP_DISPLAY_NAME,
  MAX_GOAL_STEPS,
  MAX_STRIDE_CM,
  MAX_WEIGHT_KG,
  MIN_GOAL_STEPS,
  MIN_STRIDE_CM,
  MIN_WEIGHT_KG,
  type AppState,
} from "../domain/types";
import { formatKm, formatNumber } from "../lib/format";
import { distanceMeters } from "../domain/walk";

interface SettingsProps {
  state: AppState;
  update: (fn: (prev: AppState) => AppState) => void;
  reset: () => void;
  notify: (message: string, undo?: () => void) => void;
  saveFailed: boolean;
}

type SheetKind = "goal" | "stride" | "weight" | null;

/** 설정 탭 — 목표 걸음수, 보폭·체중, 데이터 안내, 초기화 */
export function Settings({ state, update, reset, notify, saveFailed }: SettingsProps) {
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const cooldownMinutes = Math.round(INTERSTITIAL_COOLDOWN_MS / 60_000);
  const liveAdIds = isLiveAdGroupId(AD_GROUP_IDS.banner) && isLiveAdGroupId(AD_GROUP_IDS.interstitial);

  const saveGoal = (value: number) => {
    update((prev) => ({ ...prev, goalSteps: value }));
    setSheet(null);
    notify(`하루 목표를 ${formatNumber(value)}보로 정했어요`);
  };

  const saveStride = (value: number) => {
    update((prev) => ({ ...prev, strideCm: value }));
    setSheet(null);
    notify(`보폭을 ${value}cm로 바꿨어요`);
  };

  const saveWeight = (value: number) => {
    update((prev) => ({ ...prev, weightKg: value }));
    setSheet(null);
    notify(`체중을 ${value}kg로 바꿨어요`);
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>설정</h1>
        <p>목표 걸음수와 내 걸음 기준을 맞춰 두면 기록이 더 정확해져요.</p>
      </header>

      <section className="card setting-card" aria-label="산책 목표">
        <div className="setting-row">
          <div className="setting-text">
            <b>하루 목표 걸음수</b>
            <span className="setting-value">{formatNumber(state.goalSteps)}보</span>
            <em>
              3,000 ~ 20,000보 · 약 {formatKm(distanceMeters(state.goalSteps, state.strideCm))}km
            </em>
          </div>
          <button type="button" className="btn btn-soft btn-small" onClick={() => setSheet("goal")}>
            변경
          </button>
        </div>

        <div className="setting-row">
          <div className="setting-text">
            <b>보폭</b>
            <span className="setting-value">{state.strideCm}cm</span>
            <em>보통 성인은 65~75cm예요 · 걸음수를 거리로 바꿔요</em>
          </div>
          <button type="button" className="btn btn-soft btn-small" onClick={() => setSheet("stride")}>
            변경
          </button>
        </div>

        <div className="setting-row">
          <div className="setting-text">
            <b>체중</b>
            <span className="setting-value">{state.weightKg}kg</span>
            <em>칼로리 추정에만 쓰고, 서버로 보내지 않아요</em>
          </div>
          <button type="button" className="btn btn-soft btn-small" onClick={() => setSheet("weight")}>
            변경
          </button>
        </div>

        <p className="setting-footnote">
          바꾼 설정은 새로 저장하는 기록부터 적용돼요. 이미 저장된 기록은 그때의 보폭·체중으로 남아 있어요.
        </p>
      </section>

      <section className="card info-card" aria-label="계산 방법">
        <h2 className="info-title">이렇게 계산해요</h2>
        <ul className="info-list">
          <li>거리 = 걸음수 × 보폭 (지금 {state.strideCm}cm)</li>
          <li>칼로리 = 걷기 강도(MET) × 3.5 × 체중({state.weightKg}kg) ÷ 200 × 분</li>
          <li>실시간 산책은 휴대폰의 가속도 센서로 걸음을 세고, 필요하면 걸음수를 직접 보정할 수 있어요.</li>
          <li>화면을 켜 둔 동안에만 걸음이 세어져요. 아이폰은 처음 시작할 때 동작 센서 허용 창이 한 번 뜰 수 있어요.</li>
        </ul>
      </section>

      <section className="card info-card" aria-label="광고 안내">
        <h2 className="info-title">광고 안내</h2>
        <ul className="info-list">
          <li>탭 바 위에 배너 광고가 표시될 수 있어요.</li>
          <li>전면 광고는 산책을 저장할 때만, {cooldownMinutes}분에 한 번 표시될 수 있어요. 저장 전에 화면에 안내해 드려요.</li>
          <li>광고가 표시되지 않아도 산책 기록과 배지는 그대로 저장돼요.</li>
          <li>배너 광고가 보일 때는 기록이 가리지 않도록 화면 아래에 여백을 비워 둬요.</li>
        </ul>
        {!liveAdIds && (
          <p className="setting-footnote">광고 그룹 ID 설정을 확인해 주세요. 지금 값으로는 광고가 표시되지 않을 수 있어요.</p>
        )}
      </section>

      <section className="card info-card" aria-label="데이터 저장 안내">
        <h2 className="info-title">기록은 어디에 저장되나요?</h2>
        <ul className="info-list">
          <li>산책 기록과 설정은 이 기기 브라우저 저장소(localStorage)에만 저장돼요.</li>
          <li>서버로 보내지 않고, 앱을 지우면 기록도 함께 사라져요.</li>
          <li>동작 센서는 걸음을 세는 데만 쓰고, 센서 값은 서버로 보내지 않아요.</li>
          <li>카메라·위치는 쓰지 않아요.</li>
        </ul>
        {saveFailed && <p className="sheet-warn">저장 공간이 부족해 기록을 저장하지 못했어요. 브라우저 저장 공간을 비워 주세요.</p>}
      </section>

      <section className="card info-card" aria-label="기록 초기화">
        <h2 className="info-title">기록 초기화</h2>
        <p className="info-text">모든 산책 기록과 배지 진행이 사라지고, 목표·보폭·체중은 처음 값으로 돌아가요.</p>
        <button type="button" className="btn btn-danger-soft btn-block" onClick={() => setResetOpen(true)}>
          기록 초기화
        </button>
      </section>

      <section className="card info-card" aria-label="앱 정보">
        <h2 className="info-title">앱 정보</h2>
        <div className="info-row">
          <span>앱 이름</span>
          <b>{APP_DISPLAY_NAME}</b>
        </div>
        <div className="info-row">
          <span>버전</span>
          <b>1.0.0</b>
        </div>
        <div className="info-row">
          <span>만든 곳</span>
          <b>앱인토스 비게임</b>
        </div>
        <p className="info-note">
          이 앱은 무료 도구예요. 결제·포인트·쿠폰 같은 리워드 기능은 없고, 산책 기록과 성취 배지만 제공해요.
        </p>
      </section>

      {/* 홈 화면 추가·공유 안내: 설정 화면 맨 아래에 두는 카드예요. (자동 팝업 아님) */}
      <HomeScreenShareCard />

      <NumberSheet
        open={sheet === "goal"}
        title="하루 목표 걸음수"
        description="목표를 바꾸면 오늘 도넛과 배지 기준이 함께 바뀌어요."
        unit="보"
        min={MIN_GOAL_STEPS}
        max={MAX_GOAL_STEPS}
        value={state.goalSteps}
        presets={[3000, 5000, 6000, 8000, 10_000]}
        hint={(value) => `약 ${formatKm(distanceMeters(value, state.strideCm))}km · ${formatNumber(value)}보`}
        onClose={() => setSheet(null)}
        onSave={saveGoal}
        saveLabel={(value) => `${formatNumber(value)}보로 정하기`}
      />

      <NumberSheet
        open={sheet === "stride"}
        title="보폭"
        description="걸음수를 거리로 바꿀 때 써요. 줄자 없이 대략 정해도 괜찮아요."
        unit="cm"
        min={MIN_STRIDE_CM}
        max={MAX_STRIDE_CM}
        value={state.strideCm}
        presets={[60, 65, 70, 75, 80]}
        hint={(value) => `10,000보면 약 ${formatKm(distanceMeters(10_000, value))}km 예요`}
        onClose={() => setSheet(null)}
        onSave={saveStride}
        saveLabel={(value) => `${value}cm로 정하기`}
      />

      <NumberSheet
        open={sheet === "weight"}
        title="체중"
        description="칼로리 추정에만 쓰고, 기기 밖으로 보내지 않아요."
        unit="kg"
        min={MIN_WEIGHT_KG}
        max={MAX_WEIGHT_KG}
        value={state.weightKg}
        presets={[50, 60, 65, 70, 80]}
        hint={(value) => `1시간 산책 칼로리 추정에 쓰여요 (${value}kg 기준)`}
        onClose={() => setSheet(null)}
        onSave={saveWeight}
        saveLabel={(value) => `${value}kg로 정하기`}
      />

      <ConfirmDialog
        open={resetOpen}
        title="기록을 모두 지울까요?"
        message={
          state.activeWalk
            ? "진행 중인 산책과 모든 산책 기록·배지 진행이 사라지고, 목표 걸음수·보폭·체중은 처음 값으로 돌아가요. 되돌릴 수 없어요."
            : "산책 기록·배지 진행이 모두 사라지고, 목표 걸음수·보폭·체중은 처음 값으로 돌아가요. 되돌릴 수 없어요."
        }
        confirmLabel="모두 지우기"
        cancelLabel="취소"
        tone="danger"
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          reset();
          setResetOpen(false);
          notify("기록을 모두 지웠어요");
        }}
      />
    </div>
  );
}
