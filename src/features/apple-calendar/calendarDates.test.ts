import { calendarDaySections, eventsOnDay, type DeviceEvent } from './calendarDates';
const event = (startDate: Date, endDate: Date, allDay = false): DeviceEvent => ({ id: 'event', calendarId: 'calendar', title: 'Plan', startDate, endDate, allDay });
it('keeps multi-day events on each overlapping date and excludes the midnight end date', () => {
  const value = event(new Date(2026, 10, 8), new Date(2026, 10, 10), true);
  expect(eventsOnDay([value], new Date(2026, 10, 8))).toEqual([value]);
  expect(eventsOnDay([value], new Date(2026, 10, 9))).toEqual([value]);
  expect(eventsOnDay([value], new Date(2026, 10, 10))).toEqual([]);
});
it('includes overnight and zero-duration events on the correct local dates', () => {
  const overnight = event(new Date(2026, 10, 8, 23), new Date(2026, 10, 9, 2));
  const instant = event(new Date(2026, 10, 9, 12), new Date(2026, 10, 9, 12));
  expect(eventsOnDay([overnight, instant], new Date(2026, 10, 9))).toEqual([overnight, instant]);
  expect(eventsOnDay([overnight, instant], new Date(2026, 10, 10))).toEqual([]);
});
it('sorts all-day events before timed events without mutating the input', () => {
  const timed = event(new Date(2026, 10, 9, 8), new Date(2026, 10, 9, 9));
  const allDay = event(new Date(2026, 10, 9), new Date(2026, 10, 10), true);
  const input = [timed, allDay];
  expect(eventsOnDay(input, new Date(2026, 10, 9))).toEqual([allDay, timed]);
  expect(input).toEqual([timed, allDay]);
});

it('groups a leap month by local day, clipping spans at the month and exclusive midnight boundaries', () => {
  const february = new Date(2028, 1, 1), march = new Date(2028, 2, 1);
  const fromJanuary = event(new Date(2028, 0, 31), new Date(2028, 1, 3), true);
  const toMarch = event(new Date(2028, 1, 28, 21), new Date(2028, 2, 2, 7));
  const instant = event(february, february);
  const ended = event(new Date(2028, 0, 30), february, true);
  const nextMonth = event(march, march);
  const sections = calendarDaySections([instant, toMarch, nextMonth, ended, fromJanuary], february, march);
  expect(sections.map(({ key, data }) => [key, data])).toEqual([
    ['2028-02-01', [fromJanuary, instant]],
    ['2028-02-02', [fromJanuary]],
    ['2028-02-28', [toMarch]],
    ['2028-02-29', [toMarch]],
  ]);
});
