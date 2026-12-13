import type { ReactNode } from "react";

interface DonutProps {
  /** 0 ~ 1 */
  ratio: number;
  size?: number;
  stroke?: number;
  /** 진행 막대 색 */
  color?: string;
  children?: ReactNode;
  /** 화면 낭독기를 위한 설명 */
  label: string;
}

/**
 * 오늘 목표 달성률 도넛이에요. (SVG, 외부 라이브러리 없이 그려요)
 * 목표를 넘겨도 100%에서 멈춰요.
 */
export function Donut({ ratio, size = 156, stroke = 15, color = "#12B76A", children, label }: DonutProps) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * clamped;

  return (
    <div className="donut" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#EDF1F5" strokeWidth={stroke} />
        {clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference - dash}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: "stroke-dasharray 320ms ease" }}
          />
        )}
      </svg>
      <div className="donut-center">{children}</div>
    </div>
  );
}
