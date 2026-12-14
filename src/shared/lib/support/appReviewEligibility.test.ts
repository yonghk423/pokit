import { decideAppReviewPrompt } from './appReviewEligibility';

const firstOpenedAt = '2026-12-14T23:59:00.000+09:00';
const firstOpen = Date.parse(firstOpenedAt);
const oneDay = 24 * 60 * 60 * 1000;

describe('decideAppReviewPrompt', () => {
  it('records the first open without asking', () => {
    expect(decideAppReviewPrompt({ record: null, nowMs: firstOpen })).toEqual({
      record: { firstOpenedAt: new Date(firstOpen).toISOString() },
      request: false,
    });
  });

  it.each([-1, 0, 60_000, oneDay - 1])('waits after %i ms even across midnight', elapsed => {
    const record = { firstOpenedAt };
    expect(decideAppReviewPrompt({ record, nowMs: firstOpen + elapsed })).toEqual({
      record,
      request: false,
    });
  });

  it.each([oneDay, 3 * oneDay])('asks on a return after %i ms', elapsed => {
    const nowMs = firstOpen + elapsed;
    expect(decideAppReviewPrompt({ record: { firstOpenedAt }, nowMs })).toEqual({
      record: { firstOpenedAt, requestedAt: new Date(nowMs).toISOString() },
      request: true,
    });
  });

  it('honors requests made by earlier versions before the 24-hour threshold', () => {
    const record = { firstOpenedAt, requestedAt: new Date(firstOpen + 60_000).toISOString() };
    expect(decideAppReviewPrompt({ record, nowMs: firstOpen + 2 * oneDay })).toEqual({
      record,
      request: false,
    });
  });

  it('waits a full 30 days from the last request, even when the first request was late', () => {
    const lastRequest = firstOpen + 8 * oneDay;
    const record = { firstOpenedAt, requestedAt: new Date(lastRequest).toISOString() };
    const nextRequest = lastRequest + 30 * oneDay;
    expect(decideAppReviewPrompt({ record, nowMs: nextRequest - 1 })).toEqual({
      record,
      request: false,
    });
    expect(decideAppReviewPrompt({ record, nowMs: nextRequest })).toEqual({
      record: { firstOpenedAt, requestedAt: new Date(nextRequest).toISOString() },
      request: true,
    });
  });
});
