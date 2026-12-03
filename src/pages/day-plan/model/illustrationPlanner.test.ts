import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { fitPlannerPhoto, plannerWeeks, shiftPlannerDate, shiftPlannerMonth, weekPlanBands } from './illustrationPlanner';

const sunday = new Date(2026, 10, 29, 12);
const plan = (id: string, start: string, end: string) => ({ id, name: id, start, end, color: '#ACCCDE' });

it.each([
  ['2026-12-03', 1, '2027-01-03'], ['2027-01-03', -1, '2026-12-03'],
  ['2027-01-31', 1, '2027-02-28'], ['2028-03-31', -1, '2028-02-29'],
])('moves %s by %i calendar months to %s', (start, delta, expected) => {
  expect(getLocalDateKey(shiftPlannerMonth(new Date(start + 'T12:00:00'), Number(delta)))).toBe(expected);
});

it.each([1, 7, 14, 21, 28] as const)('pages %i local dates without gaps or repeated dates', period => {
  const anchor = new Date(2026, 11, 31, 12);
  const current = plannerWeeks(anchor, period).flat();
  const next = plannerWeeks(shiftPlannerDate(anchor, period), period).flat();
  expect(current).toHaveLength(period);
  expect(current[0].getDay()).toBe(period === 1 ? anchor.getDay() : 1);
  expect(getLocalDateKey(shiftPlannerDate(current[period - 1], 1))).toBe(getLocalDateKey(next[0]));
});
it('draws a continuous stripe from 23 through 29 even when two shorter plans overlap on the 26th', () => {
  const [week, nextWeek] = plannerWeeks(sunday, 14);
  const plans = [plan('long', '2026-11-23', '2026-11-29'), plan('short', '2026-11-26', '2026-11-26'),
    plan('cross', '2026-11-26', '2026-12-01'), { ...plan('hidden', '2026-11-23', '2026-12-01'), visibleOnCalendar: false }];
  const { bands, lanes } = weekPlanBands(plans, week);
  expect(lanes).toBe(3);
  expect(bands.map(({ plan, first, end }) => [plan.id, first, end])).toEqual([['long', 0, 7], ['cross', 3, 7], ['short', 3, 4]]);
  expect(weekPlanBands(plans, nextWeek).bands.map(({ first, end }) => [first, end])).toEqual([[0, 2]]);
});

it.each([1, 2, 3, 4])('fits photos in %i weeks on small and large cards', weeks => {
  for (const height of [220, 290, 480]) {
    for (let photoWeeks = 1; photoWeeks <= weeks; photoWeeks++) {
      const size = fitPlannerPhoto(46, height, 22, weeks, photoWeeks, 23);
      const grid = 22 + weeks * 4 + (weeks - photoWeeks) * 42 + photoWeeks * Math.max(42, size + 32);
      expect(size).toBeGreaterThanOrEqual(12);
      expect(size).toBeLessThanOrEqual(46);
      expect(grid).toBeLessThanOrEqual(height);
    }
  }
});

it('retains scrollable day rows when the viewport cannot fit even the minimum thumbnails', () => {
  expect(fitPlannerPhoto(46, 140, 22, 4, 4, 23)).toBe(12);
});
