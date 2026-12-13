const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** 로컬 날짜 기준 YYYY-MM-DD */
export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 로컬 날짜 기준 YYYY-MM */
export function monthKeyOf(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1);
}

/** 달력 기준으로 fromKey에서 n일 뒤(음수면 앞) */
export function addDays(key: string, n: number): string {
  const base = parseDateKey(key);
  return dateKey(new Date(base.getFullYear(), base.getMonth(), base.getDate() + n));
}

/** 달력 기준 두 날짜 사이의 일수 (toKey - fromKey). 서머타임 영향 없음 */
export function diffDays(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
}

export function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  return `${y}년 ${m}월`;
}

/** "12월 13일 (일)" */
export function koreanDate(key: string): string {
  const d = parseDateKey(key);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
}

/** "12.13 (일)" */
export function shortDate(key: string): string {
  const d = parseDateKey(key);
  return `${d.getMonth() + 1}.${d.getDate()} (${WEEKDAYS[d.getDay()]})`;
}

/** "12.13" */
export function dotDate(key: string): string {
  const d = parseDateKey(key);
  return `${d.getMonth() + 1}.${d.getDate()}`;
}

/** 요일 한 글자 */
export function weekdayLabel(key: string): string {
  return WEEKDAYS[parseDateKey(key).getDay()];
}

/** "오전 8:05" */
export function clockLabel(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  const m = d.getMinutes();
  const meridiem = h < 12 ? "오전" : "오후";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${meridiem} ${hour12}:${pad(m)}`;
}

/** 그 주 월요일 (한국 기준 주 시작 = 월요일) */
export function weekStartKey(key: string): string {
  const d = parseDateKey(key);
  const day = d.getDay(); // 0=일
  const back = day === 0 ? 6 : day - 1;
  return addDays(key, -back);
}

/** 월~일 7일 키 */
export function weekDaysOf(key: string): string[] {
  const start = weekStartKey(key);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** 최근 n일 키 (오래된 날 → 오늘) */
export function lastDays(todayKey: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(todayKey, i - (n - 1)));
}

/** 그 달 1일 ~ 말일 */
export function monthRange(monthKey: string): { from: string; to: string } {
  const [y, m] = monthKey.split("-").map(Number);
  const first = `${y}-${pad(m)}-01`;
  const last = dateKey(new Date(y, m, 0));
  return { from: first, to: last };
}
