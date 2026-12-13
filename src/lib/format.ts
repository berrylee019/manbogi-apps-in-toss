/** 숫자·거리·시간 표시 형식 */

/** 1,234,567 처럼 천 단위 쉼표 */
export function formatNumber(n: number): string {
  const safe = Number.isFinite(n) ? Math.round(n) : 0;
  return safe.toLocaleString("ko-KR");
}

/** 미터 → "2.84" (km, 소수 둘째 자리) */
export function formatKm(meters: number): string {
  const safe = Number.isFinite(meters) && meters > 0 ? meters : 0;
  return (safe / 1000).toFixed(2);
}

/** 미터 → "2.8km" / "320m" (짧은 목록용) */
export function formatDistanceShort(meters: number): string {
  const safe = Number.isFinite(meters) && meters > 0 ? meters : 0;
  if (safe < 1000) return `${Math.round(safe)}m`;
  return `${(safe / 1000).toFixed(1)}km`;
}

/** 분 → "36분" / "1시간 5분" */
export function formatMinutes(minutes: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(minutes) ? minutes : 0));
  if (safe < 60) return `${safe}분`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

/** "132" (kcal) */
export function formatKcal(kcal: number): string {
  return formatNumber(Math.max(0, Number.isFinite(kcal) ? kcal : 0));
}

/** 입력 문자열에서 숫자만 남겨 정수로 */
export function parseDigits(text: string, max = 999_999): number {
  const digits = text.replace(/[^0-9]/g, "").slice(0, 7);
  if (!digits) return 0;
  return Math.min(max, Number(digits));
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}
