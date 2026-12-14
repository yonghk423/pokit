const DAY_MS = 24 * 60 * 60 * 1000;
export const APP_REVIEW_MIN_USE_MS = DAY_MS;
export const APP_REVIEW_REPEAT_INTERVAL_MS = 30 * DAY_MS;

export type AppReviewPromptRecord = {
  firstOpenedAt: string;
  /** 시스템이 요청을 오류 없이 처리한 마지막 시각. 실제 표시 여부는 알 수 없다. */
  requestedAt?: string;
};

export function decideAppReviewPrompt({ record, nowMs }: {
  record: AppReviewPromptRecord | null;
  nowMs: number;
}): { record: AppReviewPromptRecord; request: boolean } {
  if (!record) {
    return { record: { firstOpenedAt: new Date(nowMs).toISOString() }, request: false };
  }

  const firstEligibleAt = Date.parse(record.firstOpenedAt) + APP_REVIEW_MIN_USE_MS;
  const nextEligibleAt = record.requestedAt
    ? Math.max(firstEligibleAt, Date.parse(record.requestedAt) + APP_REVIEW_REPEAT_INTERVAL_MS)
    : firstEligibleAt;
  if (!Number.isFinite(nowMs) || !Number.isFinite(nextEligibleAt) || nowMs < nextEligibleAt) {
    return { record, request: false };
  }

  return {
    record: { ...record, requestedAt: new Date(nowMs).toISOString() },
    request: true,
  };
}
