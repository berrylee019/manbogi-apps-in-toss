import { BADGE_NOTICE, GRADES, GRADE_NOTICE, computeBadges, gradeProgress } from "../domain/achievements";
import { totalSteps } from "../domain/stats";
import type { AppState } from "../domain/types";
import { formatNumber } from "../lib/format";

interface BadgesProps {
  state: AppState;
}

/** 배지 탭 — 누적 걸음수 등급과 성취 배지 */
export function Badges({ state }: BadgesProps) {
  const total = totalSteps(state.walks);
  const progress = gradeProgress(total);
  const badges = computeBadges(state);
  const unlocked = badges.filter((badge) => badge.unlocked).length;

  return (
    <div className="page">
      <header className="page-head">
        <h1>산책 배지</h1>
        <p>걸은 기록이 쌓이면 등급과 배지가 열려요.</p>
      </header>

      <section className="card grade-card" aria-label="산책 등급">
        <p className="grade-label">누적 걸음수</p>
        <p className="grade-total">
          <strong>{formatNumber(total)}</strong>보
        </p>
        <div className="grade-current">
          <span className="grade-emoji" aria-hidden="true">
            {progress.current.emoji}
          </span>
          <span className="grade-name">{progress.current.name}</span>
          <span className="pill grade-count">
            배지 {unlocked}/{badges.length}
          </span>
        </div>
        <div
          className="progress-bar grade-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress.percent}
          aria-label="다음 등급까지 진행률"
        >
          <span style={{ width: `${progress.percent}%` }} />
        </div>
        <p className="grade-next">
          {progress.next
            ? `다음 등급 ${progress.next.name}까지 ${formatNumber(progress.toNextSteps)}보`
            : "가장 높은 등급이에요. 우리 동네를 다 걸었어요!"}
        </p>
        <p className="grade-notice">{GRADE_NOTICE}</p>
      </section>

      <section className="section" aria-label="등급 단계">
        <div className="section-head">
          <h2>산책 등급 4단계</h2>
          <span className="section-hint">누적 걸음수 기준</span>
        </div>
        <ul className="grade-list">
          {GRADES.map((grade) => {
            const reached = total >= grade.minSteps;
            const isCurrent = grade.id === progress.current.id;
            return (
              <li key={grade.id} className={`grade-row ${reached ? "is-reached" : ""} ${isCurrent ? "is-current" : ""}`}>
                <span className="grade-row-emoji" aria-hidden="true">
                  {grade.emoji}
                </span>
                <span className="grade-row-main">
                  <b>{grade.name}</b>
                  <em>{grade.tagline}</em>
                </span>
                <span className="grade-row-steps">
                  {grade.minSteps === 0 ? "시작" : `${formatNumber(grade.minSteps)}보`}
                  {reached && <span className="grade-check" aria-label="달성"> ✓</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="section" aria-label="성취 배지">
        <div className="section-head">
          <h2>배지 {badges.length}종</h2>
          <span className="section-hint">
            {unlocked}개 열림
          </span>
        </div>
        <p className="badge-notice">{BADGE_NOTICE}</p>
        <ul className="badge-grid">
          {badges.map((badge) => (
            <li key={badge.id} className={`badge-card ${badge.unlocked ? "is-unlocked" : ""}`}>
              <span className="badge-emoji" aria-hidden="true">
                {badge.unlocked ? badge.emoji : "🔒"}
              </span>
              <span className="badge-title">{badge.title}</span>
              <span className="badge-desc">{badge.description}</span>
              {badge.unlocked ? (
                <span className="badge-state is-open">달성</span>
              ) : (
                <span className="badge-progress">
                  {formatNumber(badge.progress.current)} / {formatNumber(badge.progress.target)}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
