const dayMs = 86400000;
export function chartWeek(now: Date) {
  // Allow the Tuesday publication to complete before switching at Wednesday 00:00 UTC.
  const date = new Date(now.getTime() - 3 * dayMs);
  return new Date(date.getTime() - date.getUTCDay() * dayMs).toISOString().slice(0, 10);
}

