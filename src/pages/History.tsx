import { useMemo, useState } from "react";
import {
  courseLabel,
  currentStreak,
  dailySteps,
  goalDaysTotal,
  groupByDate,
  monthSummary,
  sumTotals,
  weekSummary,
  walksBetween,
} from "../domain/stats";
import type { AppState, WalkRecord } from "../domain/types";
import { clockLabel, dateKey, shortDate, weekdayLabel } from "../lib/date";
import { formatDistanceShort, formatKm, formatMinutes, formatNumber } from "../lib/format";

interface HistoryProps {
  state: AppState;
  now: Date;
  update: (fn: (prev: AppState) => AppState) => void;
  notify: (message: string, undo?: () => void) => void;
}

type Range = "week" | "month" | "all";

/** 기록 탭 — 이번 주/이번 달 요약, 요일별 막대, 기록 목록 */
export function History({ state, now, update, notify }: HistoryProps) {
  const [range, setRange] = useState<Range>("week");
  const todayKey = dateKey(now);

  const week = useMemo(() => weekSummary(state.walks, todayKey, state.goalSteps), [state.walks, todayKey, state.goalSteps]);
  const month = useMemo(() => monthSummary(state.walks, todayKey, state.goalSteps), [state.walks, todayKey, state.goalSteps]);
  const all = useMemo(
    () => ({
      from: "0000-01-01",
      to: "9999-12-31",
      totals: sumTotals(state.walks),
      goalDays: goalDaysTotal(state.walks, state.goalSteps),
    }),
    [state.walks, state.goalSteps],
  );
  const view = range === "week" ? week : range === "month" ? month : all;

  const groups = useMemo(
    () => groupByDate(walksBetween(state.walks, view.from, view.to)),
    [state.walks, view.from, view.to],
  );
  const streak = useMemo(() => currentStreak(state.walks, todayKey), [state.walks, todayKey]);
  const daily = useMemo(() => dailySteps(state.walks), [state.walks]);

  const chartMax = Math.max(state.goalSteps, ...week.days.map((day) => daily.get(day) ?? 0), 1);

  const deleteWalk = (walk: WalkRecord) => {
    update((prev) => ({ ...prev, walks: prev.walks.filter((item) => item.id !== walk.id) }));
    notify("산책 기록을 지웠어요", () =>
      update((prev) => ({ ...prev, walks: [walk, ...prev.walks] })),
    );
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>산책 기록</h1>
        <p>이번 주와 이번 달에 얼마나 걸었는지 모아 봐요.</p>
      </header>

      <div className="chip-row range-row" role="group" aria-label="기간 선택">
        <button
          type="button"
          className={`chip ${range === "week" ? "is-selected" : ""}`}
          aria-pressed={range === "week"}
          onClick={() => setRange("week")}
        >
          이번 주
        </button>
        <button
          type="button"
          className={`chip ${range === "month" ? "is-selected" : ""}`}
          aria-pressed={range === "month"}
          onClick={() => setRange("month")}
        >
          이번 달
        </button>
        <button
          type="button"
          className={`chip ${range === "all" ? "is-selected" : ""}`}
          aria-pressed={range === "all"}
          onClick={() => setRange("all")}
        >
          전체
        </button>
      </div>

      <section
        className="summary-grid"
        aria-label={range === "week" ? "이번 주 요약" : range === "month" ? "이번 달 요약" : "전체 요약"}
      >
        <div className="summary-card">
          <span className="summary-label">총 걸음수</span>
          <b className="summary-amount">
            {formatNumber(view.totals.steps)}
            <i>보</i>
          </b>
        </div>
        <div className="summary-card">
          <span className="summary-label">총 거리</span>
          <b className="summary-amount">
            {formatKm(view.totals.meters)}
            <i>km</i>
          </b>
        </div>
        <div className="summary-card">
          <span className="summary-label">총 시간</span>
          <b className="summary-amount is-text">{formatMinutes(view.totals.minutes)}</b>
        </div>
        <div className="summary-card">
          <span className="summary-label">연속 산책일</span>
          <b className="summary-amount">
            {streak}
            <i>일</i>
          </b>
        </div>
      </section>

      <p className="page-note">
        {range === "week"
          ? `이번 주 ${formatNumber(week.totals.count)}번 걸었고, 목표(${formatNumber(state.goalSteps)}보)를 채운 날은 ${week.goalDays}일이에요.`
          : range === "month"
            ? `이번 달 ${formatNumber(month.totals.count)}번 걸었고, 목표(${formatNumber(state.goalSteps)}보)를 채운 날은 ${month.goalDays}일이에요.`
            : `지금까지 ${formatNumber(all.totals.count)}번 걸었고, 목표(${formatNumber(state.goalSteps)}보)를 채운 날은 ${all.goalDays}일이에요.`}
      </p>

      {range === "week" && (
        <section className="card chart-card" aria-label="요일별 걸음수">
          <div className="chart-head">
            <h2>요일별 걸음수</h2>
            <span className="section-hint">목표 {formatNumber(state.goalSteps)}보</span>
          </div>
          <div className="bar-chart">
            {week.days.map((day) => {
              const steps = daily.get(day) ?? 0;
              const height = Math.max(steps > 0 ? 6 : 0, Math.round((steps / chartMax) * 100));
              const reached = steps >= state.goalSteps;
              const isToday = day === todayKey;
              return (
                <div className={`bar-col ${isToday ? "is-today" : ""}`} key={day}>
                  <span className="bar-value" aria-hidden="true">
                    {steps > 0 ? formatNumber(steps) : ""}
                  </span>
                  <span
                    className={`bar ${reached ? "is-reached" : ""}`}
                    style={{ height: `${height}%` }}
                    role="img"
                    aria-label={`${shortDate(day)} ${formatNumber(steps)}보${reached ? ", 목표 달성" : ""}`}
                  />
                  <span className="bar-label">{weekdayLabel(day)}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>{range === "week" ? "이번 주 기록" : range === "month" ? "이번 달 기록" : "전체 기록"}</h2>
          <span className="section-hint">{groups.length > 0 ? `${view.totals.count}건` : "아직 없어요"}</span>
        </div>

        {groups.length === 0 ? (
          <div className="card empty-card">
            <p>이 기간에는 기록이 없어요.</p>
            <p className="empty-sub">오늘 산책 탭에서 산책을 시작하거나 직접 기록을 남겨 보세요.</p>
          </div>
        ) : (
          <div className="day-list">
            {groups.map((group) => (
              <div className="day-group" key={group.date}>
                <div className="day-head">
                  <b>{shortDate(group.date)}</b>
                  <span>
                    {formatNumber(group.totals.steps)}보 · {formatKm(group.totals.meters)}km · {formatMinutes(group.totals.minutes)}
                  </span>
                </div>
                <ul className="record-list">
                  {group.walks.map((walk) => (
                    <li key={walk.id} className="record-row">
                      <span className="record-time" aria-hidden="true">
                        {clockLabel(walk.startedAt)}
                      </span>
                      <span className="record-main">
                        <b>{courseLabel(walk)}</b>
                        <em>
                          {formatNumber(walk.steps)}보 · {formatDistanceShort(walk.distanceM)} ·{" "}
                          {formatMinutes(walk.minutes)} · {formatNumber(walk.calories)}kcal
                        </em>
                      </span>
                      <button
                        type="button"
                        className="record-delete"
                        onClick={() => deleteWalk(walk)}
                        aria-label={`${shortDate(walk.date)} ${courseLabel(walk)} 기록 삭제`}
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
