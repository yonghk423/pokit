const dayMs = 86_400_000;
const koreaOffsetMs = 9 * 3_600_000;
export const netflixDailyCount = 2;
export const netflixWeeklyCount = 7 * netflixDailyCount;

export function chartWeek(now: Date) {
  // Switch at Wednesday 00:00 UTC (09:00 in Korea).
  const date = new Date(now.getTime() - 3 * dayMs);
  return new Date(date.getTime() - date.getUTCDay() * dayMs).toISOString().slice(0, 10);
}

export function netflixDayIndex(now: Date, week: string) {
  const koreaToday = Math.floor((now.getTime() + koreaOffsetMs) / dayMs);
  const firstDay = Date.parse(week) / dayMs + 3;
  // Before Wednesday 09:00, Tuesday's pair stays visible.
  return Math.min(6, Math.max(0, koreaToday - firstDay));
}

export function nextNetflixChange(now: Date, week: string) {
  const nextMidnight = (Math.floor((now.getTime() + koreaOffsetMs) / dayMs) + 1) * dayMs - koreaOffsetMs;
  return Math.min(nextMidnight, Date.parse(week) + 10 * dayMs);
}
