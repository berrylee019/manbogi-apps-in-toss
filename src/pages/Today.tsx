import { useEffect, useMemo, useRef, useState } from "react";
import { Donut } from "../components/Donut";
import { NumberSheet } from "../components/NumberSheet";
import { ConfirmDialog, Sheet } from "../components/Sheet";
import { INTERSTITIAL_BADGE, INTERSTITIAL_NOTICE } from "../ads/adConfig";
import { courseLabel, totalsOn, walksOn } from "../domain/stats";
import {
  LONG_WALK_NOTICE_MS,
  MAX_MANUAL_MINUTES,
  MAX_MANUAL_STEPS,
  MIN_SAVE_ELAPSED_MS,
  createWalkRecord,
  distanceMeters,
  elapsedMsOf,
  estimateCalories,
  formatClock,
  minutesFromSteps,
  minutesOf,
  totalSteps,
} from "../domain/walk";
import {
  MAX_GOAL_STEPS,
  MIN_GOAL_STEPS,
  type AppState,
  type WalkRecord,
} from "../domain/types";
import { addDays, clockLabel, dateKey, koreanDate } from "../lib/date";
import {
  formatDistanceShort,
  formatKcal,
  formatKm,
  formatMinutes,
  formatNumber,
  makeId,
  parseDigits,
} from "../lib/format";
import { scheduleReviewOnce, trackEvent } from "../analytics/tossGrowth";
import type { StepSensorApi } from "../lib/motionSensor";

/** 걸음수 구간 — 지표에는 걸음수 원본 대신 구간만 남겨요. */
function stepsBucket(steps: number): string {
  if (steps < 1000) return "under_1k";
  if (steps < 3000) return "1k_3k";
  if (steps < 6000) return "3k_6k";
  if (steps < 10000) return "6k_10k";
  return "over_10k";
}

interface TodayProps {
  state: AppState;
  now: Date;
  update: (fn: (prev: AppState) => AppState) => void;
  notify: (message: string, undo?: () => void) => void;
  /** 산책을 저장했을 때 (App이 전면 광고를 시도해요) */
  onWalkSaved: () => void;
  /** 동작 센서 연결 상태 (걸음 세기·iOS 허용 창) */
  motion: StepSensorApi;
}

/** 오늘 산책 탭 — 목표 도넛, 실시간 타이머, 직접 기록 */
export function Today({ state, now, update, notify, onWalkSaved, motion }: TodayProps) {
  const todayKey = dateKey(now);
  const todayWalks = useMemo(() => walksOn(state.walks, todayKey), [state.walks, todayKey]);
  const totals = useMemo(() => totalsOn(state.walks, todayKey), [state.walks, todayKey]);

  const walkCardRef = useRef<HTMLElement | null>(null);
  const hadActiveWalk = useRef(false);

  const [goalOpen, setGoalOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [correctOpen, setCorrectOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const goal = state.goalSteps;
  const ratio = goal > 0 ? totals.steps / goal : 0;
  const percent = Math.round(Math.min(1, ratio) * 100);
  const remain = Math.max(0, goal - totals.steps);

  const active = state.activeWalk;
  const nowMs = now.getTime();
  const elapsed = active ? elapsedMsOf(active, nowMs) : 0;
  const sensorBlocked = motion.permission === "denied" || motion.permission === "unsupported";
  // 걸음수는 시간이 아니라 휴대폰 동작 센서로 센 값 + 직접 보정이에요.
  const liveSteps = active ? totalSteps(active.sensorSteps, active.extraSteps) : 0;
  const liveDistance = distanceMeters(liveSteps, state.strideCm);
  // 실시간 칼로리는 초 단위 경과를 그대로 써서, 시작 직후 0kcal로 보이게 해요.
  const liveCalories = active
    ? estimateCalories(liveSteps, Math.max(1 / 60, elapsed / 60_000), state.weightKg)
    : 0;

  // 산책을 시작하면 타이머 카드가 화면 가운데로 오게 해서 저장 버튼이 가려지지 않게 해요.
  useEffect(() => {
    const wasActive = hadActiveWalk.current;
    hadActiveWalk.current = Boolean(active);
    if (!active || wasActive) return;
    const card = walkCardRef.current;
    if (card && typeof card.scrollIntoView === "function") {
      try {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch {
        // 스크롤을 지원하지 않는 환경은 그냥 둬요.
      }
    }
  }, [active]);

  const startWalk = () => {
    const startedAt = Date.now();
    update((prev) => ({
      ...prev,
      activeWalk: {
        startedAt,
        segmentStartedAt: startedAt,
        accumulatedMs: 0,
        running: true,
        sensorSteps: 0,
        extraSteps: 0,
        course: "",
      },
    }));
    // 아이폰은 버튼을 누른 이 자리(사용자 조작)에서만 동작 센서 허용 창을 띄울 수 있어요.
    void askForMotionSensor();
  };

  /** 동작 센서 허용을 요청하고, 안 될 때는 화면에서 쓸 수 있는 방법을 안내해요 */
  const askForMotionSensor = async () => {
    const result = await motion.requestPermission();
    if (result === "denied") {
      notify("동작 센서 허용이 없어 걸음수를 자동으로 세지 못해요. 걸음수 직접 보정으로 실제 걸음수를 넣어 주세요");
    } else if (result === "unsupported") {
      notify("이 기기에서는 동작 센서를 쓸 수 없어요. 시간은 재고 걸음수는 직접 보정으로 넣어 주세요");
    }
  };

  const pauseWalk = () => {
    // 멈추기 전에 센 걸음을 마지막으로 반영해요.
    motion.flushSteps();
    update((prev) => {
      if (!prev.activeWalk) return prev;
      const paused = elapsedMsOf(prev.activeWalk, Date.now());
      return { ...prev, activeWalk: { ...prev.activeWalk, accumulatedMs: paused, running: false } };
    });
  };

  const resumeWalk = () => {
    update((prev) =>
      prev.activeWalk
        ? { ...prev, activeWalk: { ...prev.activeWalk, segmentStartedAt: Date.now(), running: true } }
        : prev,
    );
  };

  const editCourse = (course: string) => {
    update((prev) =>
      prev.activeWalk ? { ...prev, activeWalk: { ...prev.activeWalk, course: course.slice(0, 40) } } : prev,
    );
  };

  const completeWalk = () => {
    if (!active) return;
    const t = Date.now();
    const total = elapsedMsOf(active, t);
    if (total < MIN_SAVE_ELAPSED_MS) {
      notify("10초가 지나야 저장할 수 있어요. 그만두려면 아래 산책 취소를 눌러 주세요");
      return;
    }
    // 아직 반영되지 않은 걸음을 더한 뒤 저장해요.
    const pending = motion.flushSteps();
    const steps = totalSteps(active.sensorSteps + pending, active.extraSteps);
    const minutes = minutesOf(total);
    const record = createWalkRecord({
      id: makeId("walk"),
      date: dateKey(new Date(t)),
      startedAt: active.startedAt,
      steps,
      minutes,
      course: active.course,
      strideCm: state.strideCm,
      weightKg: state.weightKg,
      source: "timer",
    });
    update((prev) => ({ ...prev, walks: [record, ...prev.walks], activeWalk: null }));
    notify(`🚶 ${formatMinutes(minutes)} 산책 저장했어요 · ${formatNumber(steps)}보`);
    // 핵심 지표: 산책 한 건이 저장된 것만 남겨요. (걸음수 원본·코스 이름은 보내지 않아요)
    trackEvent("walk_recorded", { steps_bucket: stepsBucket(steps), source: "timer" });
    // 리뷰 요청은 전면 광고가 뜨는 이 순간을 피해 잠깐 뒤에, 세션에 한 번만 시도해요.
    scheduleReviewOnce("walk_recorded");
    onWalkSaved();
  };

  const cancelWalk = () => {
    update((prev) => ({ ...prev, activeWalk: null }));
    setCancelOpen(false);
    notify("산책을 취소했어요");
  };

  const correctSteps = (actual: number) => {
    if (!active) return;
    const pending = motion.flushSteps();
    const base = totalSteps(active.sensorSteps + pending, 0);
    update((prev) =>
      prev.activeWalk ? { ...prev, activeWalk: { ...prev.activeWalk, extraSteps: actual - base } } : prev,
    );
    setCorrectOpen(false);
    notify(`걸음수를 ${formatNumber(actual)}보로 맞췄어요`);
  };

  const saveManual = (input: { steps: number; minutes: number; course: string; date: string }) => {
    const startedAt =
      input.date === todayKey ? Date.now() : new Date(`${input.date}T12:00:00`).getTime();
    const record = createWalkRecord({
      id: makeId("walk"),
      date: input.date,
      startedAt,
      steps: input.steps,
      minutes: input.minutes,
      course: input.course,
      strideCm: state.strideCm,
      weightKg: state.weightKg,
      source: "manual",
    });
    update((prev) => ({ ...prev, walks: [record, ...prev.walks] }));
    setManualOpen(false);
    notify(`✏️ ${formatNumber(record.steps)}보 산책을 기록했어요`);
    // 직접 입력 저장도 같은 핵심 지표로 남겨요. (이 지점에는 전면 광고가 없어요)
    trackEvent("walk_recorded", { steps_bucket: stepsBucket(record.steps), source: "manual" });
    scheduleReviewOnce("walk_recorded");
  };

  const deleteWalk = (walk: WalkRecord) => {
    update((prev) => ({ ...prev, walks: prev.walks.filter((item) => item.id !== walk.id) }));
    notify("산책 기록을 지웠어요", () =>
      update((prev) => ({ ...prev, walks: [walk, ...prev.walks] })),
    );
  };

  return (
    <div className="page">
      <header className="greeting">
        <p className="greeting-date">{koreanDate(todayKey)}</p>
        <h1>오늘도 동네 한 바퀴</h1>
        <p className="greeting-sub">
          {totals.count === 0
            ? "첫 산책을 시작해 볼까요?"
            : remain > 0
              ? `목표까지 ${formatNumber(remain)}보 남았어요`
              : "🎉 오늘 목표를 채웠어요!"}
        </p>
      </header>

      <section className="card goal-card" aria-label="오늘 산책 목표">
        <div className="donut-wrap">
          <Donut ratio={ratio} label={`오늘 목표 달성률 ${percent}퍼센트`}>
            <strong className="donut-percent">{percent}%</strong>
            <span className="donut-caption">달성</span>
          </Donut>
        </div>
        <div className="goal-info">
          <p className="card-label">오늘 걸음수</p>
          <p className="goal-amount">
            <strong>{formatNumber(totals.steps)}</strong>보
          </p>
          <p className="goal-target">목표 {formatNumber(goal)}보</p>
          <p className={`goal-message ${remain === 0 ? "done" : ""}`}>
            {remain === 0 ? "목표를 채웠어요 🎉" : `남은 걸음 ${formatNumber(remain)}보`}
          </p>
          <button type="button" className="btn btn-soft btn-small" onClick={() => setGoalOpen(true)}>
            목표 변경
          </button>
        </div>
      </section>

      <section className="stat-grid" aria-label="오늘 산책 요약">
        <div className="stat-card">
          <span className="stat-label">거리</span>
          <b className="stat-value">
            {formatKm(totals.meters)}
            <i>km</i>
          </b>
        </div>
        <div className="stat-card">
          <span className="stat-label">시간</span>
          <b className="stat-value is-text">{formatMinutes(totals.minutes)}</b>
        </div>
        <div className="stat-card">
          <span className="stat-label">칼로리</span>
          <b className="stat-value">
            {formatKcal(totals.calories)}
            <i>kcal</i>
          </b>
        </div>
        <div className="stat-card">
          <span className="stat-label">산책</span>
          <b className="stat-value">
            {totals.count}
            <i>회</i>
          </b>
        </div>
      </section>

      <section
        ref={walkCardRef}
        className={`card walk-card ${active ? "is-live" : ""}`}
        aria-label="실시간 산책 타이머"
      >
        {!active ? (
          <>
            <div className="walk-head">
              <h2 className="walk-title">실시간 산책</h2>
              <span className="walk-hint">휴대폰 센서로 걸음 세기</span>
            </div>
            <p className="walk-desc">
              산책을 시작하고 <b>화면을 켜 둔 채로</b> 걸으면, 휴대폰의 가속도 센서가 걸음을 세어 드려요.
              거리·칼로리도 바로 보여 드리고, 다 걷고 나면 저장해 주세요.
            </p>
            <ul className="walk-tips">
              <li>
                걸음은 <b>화면을 켜 둔 동안에만</b> 세어져요. 앱을 닫거나 화면이 꺼지면 걸음도 멈춰요.
              </li>
              <li>
                <b>아이폰</b>은 처음 시작할 때 <b>동작 센서 허용 창</b>이 한 번 뜰 수 있어요. ‘허용’을 눌러 주세요.
              </li>
            </ul>
            <button type="button" className="btn btn-primary btn-block btn-lg" onClick={startWalk}>
              <span aria-hidden="true">🚶</span> 산책 시작
            </button>
          </>
        ) : (
          <>
            <div className="walk-head">
              <span className={`live-dot ${active.running ? "is-on" : ""}`} aria-hidden="true" />
              <h2 className="walk-title">{active.running ? "산책 중" : "잠시 멈춤"}</h2>
              <span className="walk-hint">{active.running ? "걸음을 세고 있어요" : "다시 걷기를 눌러 이어서"}</span>
            </div>

            <div className="timer-live">
              <p className="timer-clock" role="timer" aria-label="산책 시간">
                {formatClock(elapsed)}
              </p>
              <div className="timer-stats">
                <div>
                  <span>걸음수</span>
                  <b>{formatNumber(liveSteps)}</b>
                </div>
                <div>
                  <span>거리</span>
                  <b>
                    {formatKm(liveDistance)}
                    <i>km</i>
                  </b>
                </div>
                <div>
                  <span>칼로리</span>
                  <b>
                    {formatKcal(liveCalories)}
                    <i>kcal</i>
                  </b>
                </div>
              </div>
              {elapsed >= LONG_WALK_NOTICE_MS && (
                <p className="timer-warn">
                  3시간이 넘었어요. 계속 걷는 중이 아니라면 걸음수를 보정하거나 저장해 주세요.
                </p>
              )}
            </div>

            {sensorBlocked ? (
              <p className="timer-warn">
                {motion.permission === "denied"
                  ? "동작 센서 허용이 꺼져 있어 걸음수가 자동으로 세어지지 않아요. ‘걸음수 직접 보정’으로 실제 걸음수를 넣어 주세요."
                  : "이 기기에서는 동작 센서를 쓸 수 없어요. 시간은 재고 있고, ‘걸음수 직접 보정’으로 실제 걸음수를 넣어 주세요."}
              </p>
            ) : motion.permission === "unknown" ? (
              // 아이폰에서 아직 허용을 받지 않은 상태(앱을 다시 켰을 때 등)
              <button type="button" className="btn btn-soft btn-block" onClick={() => void askForMotionSensor()}>
                동작 센서 허용하고 걸음 세기
              </button>
            ) : (
              <p className="walk-note">
                {active.running
                  ? "화면을 켜 둔 채로 걸어야 걸음이 세어져요. 잠깐 멈추려면 ‘일시정지’를 눌러 주세요."
                  : "일시정지 중이라 걸음을 세지 않아요. 다시 걷기 시작하면 그때부터 이어서 세요."}
              </p>
            )}

            <label className="field-group compact">
              <span className="field-label">코스 메모 (선택)</span>
              <input
                className="text-input"
                value={active.course}
                maxLength={40}
                placeholder="예: 미사호수공원 한 바퀴"
                aria-label="코스 메모"
                onChange={(event) => editCourse(event.target.value)}
              />
            </label>

            <div className="timer-actions">
              <button type="button" className="btn btn-ghost" onClick={active.running ? pauseWalk : resumeWalk}>
                {active.running ? "일시정지" : "계속 걷기"}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  motion.flushSteps();
                  setCorrectOpen(true);
                }}
              >
                걸음수 직접 보정
              </button>
            </div>

            <p className="ad-notice">[광고 안내] {INTERSTITIAL_NOTICE}</p>
            <button type="button" className="btn btn-primary btn-block" onClick={completeWalk}>
              산책 완료하고 저장하기
              <span className="ad-badge">{INTERSTITIAL_BADGE}</span>
            </button>
            <button type="button" className="link-button quit" onClick={() => setCancelOpen(true)}>
              산책 취소
            </button>
          </>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>오늘 산책 기록</h2>
          <span className="section-hint">{totals.count > 0 ? `${totals.count}회` : "아직 없어요"}</span>
        </div>

        {todayWalks.length === 0 ? (
          <div className="card empty-card">
            <p>오늘 기록이 아직 없어요.</p>
            <p className="empty-sub">산책을 시작하거나, 걷고 난 뒤 기록을 직접 남겨 보세요.</p>
          </div>
        ) : (
          <ul className="record-list">
            {todayWalks.map((walk) => (
              <li key={walk.id} className="record-row">
                <span className="record-time" aria-hidden="true">
                  {clockLabel(walk.startedAt)}
                </span>
                <span className="record-main">
                  <b>{courseLabel(walk)}</b>
                  <em>
                    {formatNumber(walk.steps)}보 · {formatDistanceShort(walk.distanceM)} ·{" "}
                    {formatMinutes(walk.minutes)}
                  </em>
                </span>
                <button
                  type="button"
                  className="record-delete"
                  onClick={() => deleteWalk(walk)}
                  aria-label={`${courseLabel(walk)} 기록 삭제`}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}

        <button type="button" className="btn btn-soft btn-block" onClick={() => setManualOpen(true)}>
          + 걸음수·산책 직접 기록
        </button>
      </section>

      <NumberSheet
        open={goalOpen}
        title="하루 목표 걸음수"
        description="바꾸면 오늘 도넛과 배지 기준에 바로 반영돼요."
        unit="보"
        min={MIN_GOAL_STEPS}
        max={MAX_GOAL_STEPS}
        value={goal}
        presets={[3000, 6000, 8000, 10_000]}
        hint={(value) => `하루 ${formatNumber(value)}보면 약 ${formatKm(distanceMeters(value, state.strideCm))}km 예요`}
        onClose={() => setGoalOpen(false)}
        onSave={(value) => {
          update((prev) => ({ ...prev, goalSteps: value }));
          setGoalOpen(false);
          notify(`하루 목표를 ${formatNumber(value)}보로 정했어요`);
        }}
        saveLabel={(value) => `${formatNumber(value)}보로 정하기`}
      />

      <ManualWalkSheet
        open={manualOpen}
        todayKey={todayKey}
        strideCm={state.strideCm}
        weightKg={state.weightKg}
        onClose={() => setManualOpen(false)}
        onSave={saveManual}
      />

      <StepCorrectSheet
        open={correctOpen}
        estimated={liveSteps}
        onClose={() => setCorrectOpen(false)}
        onSave={correctSteps}
      />

      <ConfirmDialog
        open={cancelOpen}
        title="산책을 취소할까요?"
        message="지금까지 잰 시간과 걸음수는 저장되지 않아요. 기록으로 남기려면 저장을 눌러 주세요."
        confirmLabel="취소하고 그만두기"
        cancelLabel="계속 걷기"
        tone="danger"
        onCancel={() => setCancelOpen(false)}
        onConfirm={cancelWalk}
      />
    </div>
  );
}

interface ManualWalkSheetProps {
  open: boolean;
  todayKey: string;
  strideCm: number;
  weightKg: number;
  onClose: () => void;
  onSave: (input: { steps: number; minutes: number; course: string; date: string }) => void;
}

/** 걷고 난 뒤 시간·걸음수·코스만 바로 남기는 시트 */
function ManualWalkSheet({ open, todayKey, strideCm, weightKg, onClose, onSave }: ManualWalkSheetProps) {
  const [stepsText, setStepsText] = useState("");
  const [minutesText, setMinutesText] = useState("");
  const [course, setCourse] = useState("");
  const [dateChoice, setDateChoice] = useState<"today" | "yesterday" | "other">("today");
  const [otherDate, setOtherDate] = useState(addDays(todayKey, -2));

  useEffect(() => {
    if (!open) return;
    setStepsText("");
    setMinutesText("");
    setCourse("");
    setDateChoice("today");
    setOtherDate(addDays(todayKey, -2));
  }, [open, todayKey]);

  const yesterdayKey = addDays(todayKey, -1);
  const date = dateChoice === "today" ? todayKey : dateChoice === "yesterday" ? yesterdayKey : otherDate;

  const steps = parseDigits(stepsText, MAX_MANUAL_STEPS);
  const typedMinutes = parseDigits(minutesText, MAX_MANUAL_MINUTES);
  const minutes = typedMinutes > 0 ? typedMinutes : minutesFromSteps(steps);
  const valid = steps > 0;
  const distance = distanceMeters(steps, strideCm);
  const calories = estimateCalories(steps, minutes, weightKg);

  return (
    <Sheet
      open={open}
      title="걸음수·산책 직접 기록"
      description="걷고 난 뒤 걸음수만 알면 바로 남길 수 있어요."
      onClose={onClose}
      footer={
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={!valid}
          onClick={() => onSave({ steps, minutes, course, date })}
        >
          {valid ? `${formatNumber(steps)}보 기록 저장하기` : "걸음수를 입력해 주세요"}
        </button>
      }
    >
      <label className="field-group">
        <span className="field-label">걸음수</span>
        <span className="amount-input">
          <input
            inputMode="numeric"
            autoComplete="off"
            value={stepsText}
            aria-label="걸음수"
            placeholder="예: 4200"
            onChange={(event) => setStepsText(event.target.value)}
          />
          <span className="amount-unit">보</span>
        </span>
      </label>

      <label className="field-group">
        <span className="field-label">산책 시간 (선택)</span>
        <span className="amount-input">
          <input
            inputMode="numeric"
            autoComplete="off"
            value={minutesText}
            aria-label="산책 시간(분)"
            placeholder="비우면 걸음수로 계산해요"
            onChange={(event) => setMinutesText(event.target.value)}
          />
          <span className="amount-unit">분</span>
        </span>
        <span className="field-hint">
          {steps > 0 ? `${formatNumber(steps)}보는 약 ${formatMinutes(minutes)}이에요` : "걸음수를 넣으면 산책 시간을 함께 계산해요"}
        </span>
      </label>

      <label className="field-group">
        <span className="field-label">코스 메모 (선택)</span>
        <input
          className="text-input"
          value={course}
          maxLength={40}
          placeholder="예: 미사호수공원 한 바퀴"
          aria-label="코스 메모"
          onChange={(event) => setCourse(event.target.value)}
        />
      </label>

      <div className="field-group">
        <span className="field-label">산책 날짜</span>
        <div className="chip-row">
          {(
            [
              { id: "today", label: "오늘" },
              { id: "yesterday", label: "어제" },
              { id: "other", label: "그 전" },
            ] as const
          ).map((choice) => (
            <button
              key={choice.id}
              type="button"
              className={`chip ${dateChoice === choice.id ? "is-selected" : ""}`}
              aria-pressed={dateChoice === choice.id}
              onClick={() => setDateChoice(choice.id)}
            >
              {choice.label}
            </button>
          ))}
        </div>
        {dateChoice === "other" && (
          <input
            type="date"
            className="text-input"
            value={otherDate}
            min={addDays(todayKey, -365)}
            max={todayKey}
            aria-label="산책 날짜 직접 선택"
            onChange={(event) => setOtherDate(event.target.value || addDays(todayKey, -2))}
          />
        )}
        <span className="field-hint">{koreanDate(date)} 기록으로 남아요</span>
      </div>

      <div className="estimate-card" aria-label="기록 미리보기">
        <div>
          <span>거리</span>
          <strong>
            {formatKm(distance)}
            <i>km</i>
          </strong>
        </div>
        <div>
          <span>칼로리</span>
          <strong>
            {formatKcal(calories)}
            <i>kcal</i>
          </strong>
        </div>
      </div>
    </Sheet>
  );
}

interface StepCorrectSheetProps {
  open: boolean;
  estimated: number;
  onClose: () => void;
  onSave: (actual: number) => void;
}

/** 실시간으로 센 걸음수를 실제 걸음수에 맞추는 시트 */
function StepCorrectSheet({ open, estimated, onClose, onSave }: StepCorrectSheetProps) {
  const [text, setText] = useState("");

  useEffect(() => {
    if (open) setText(String(estimated));
  }, [open, estimated]);

  const actual = parseDigits(text, MAX_MANUAL_STEPS);
  const valid = actual > 0;

  return (
    <Sheet
      open={open}
      title="걸음수 직접 보정"
      description="지금까지 센 걸음수를 실제 걸음수로 맞춰요."
      onClose={onClose}
      footer={
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={!valid}
          onClick={() => onSave(actual)}
        >
          {valid ? `${formatNumber(actual)}보로 맞추기` : "걸음수를 입력해 주세요"}
        </button>
      }
    >
      <label className="field-group">
        <span className="field-label">실제 걸음수</span>
        <span className="amount-input">
          <input
            inputMode="numeric"
            autoComplete="off"
            value={text}
            aria-label="실제 걸음수"
            onChange={(event) => setText(event.target.value)}
          />
          <span className="amount-unit">보</span>
        </span>
        <span className="field-hint">
          지금 센 걸음은 {formatNumber(estimated)}보예요. 맞춰 두면 그 뒤로 센 걸음이 그 위에 더해져요.
        </span>
      </label>
    </Sheet>
  );
}
