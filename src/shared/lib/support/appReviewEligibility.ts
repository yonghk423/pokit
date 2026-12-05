/** 처음 연 시각부터 이 시간이 지나면 평가 창을 요청한다. */
export const APP_REVIEW_MIN_USE_MS = 24 * 60 * 60 * 1000;

export type AppReviewPromptRecord = {
  firstOpenedAt: string;
  requestedAt?: string;
};

/** 로컬 캘린더 `YYYY-MM-DD`. 히스토리 dateKey와 같은 기준이다. */
export function localCalendarDateKey(nowMs: number): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function hasPriorCalendarDayUse(dateKeys: readonly string[], todayKey: string): boolean {
  return dateKeys.some((key) => key < todayKey && /^\d{4}-\d{2}-\d{2}$/.test(key));
}

/**
 * 이전 실행이 기록돼 있거나 기존 이용 기간 조건을 충족하면 시스템 평가를 요청한다.
 * 이미 요청한 기록이 있으면 건너뛴다.
 */
export function decideAppReviewPrompt(input: {
  record: AppReviewPromptRecord | null;
  nowMs: number;
  todayKey: string;
  priorDayUse: boolean;
}): { record: AppReviewPromptRecord; request: boolean } {
  const parsed = input.record?.firstOpenedAt ? Date.parse(input.record.firstOpenedAt) : Number.NaN;
  const hasPreviousLaunch = Number.isFinite(parsed);
  const firstOpenedAt = hasPreviousLaunch
    ? input.record!.firstOpenedAt
    : new Date(input.nowMs).toISOString();

  const kept: AppReviewPromptRecord = input.record?.requestedAt
    ? { firstOpenedAt, requestedAt: input.record.requestedAt }
    : { firstOpenedAt };

  if (kept.requestedAt) {
    return { record: kept, request: false };
  }

  const elapsed = input.nowMs - Date.parse(firstOpenedAt);
  const usedLongEnough = input.priorDayUse || elapsed >= APP_REVIEW_MIN_USE_MS;
  if (!hasPreviousLaunch && !usedLongEnough) {
    return { record: kept, request: false };
  }

  return {
    record: { firstOpenedAt, requestedAt: new Date(input.nowMs).toISOString() },
    request: true,
  };
}
