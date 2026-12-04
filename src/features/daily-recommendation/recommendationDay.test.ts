import { recommendationDay } from './recommendationDay';

it('uses the new local date from the first launch after midnight', () => {
  expect(recommendationDay(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
  expect(recommendationDay(new Date(2027, 0, 1, 0))).toBe('2027-01-01');
});
