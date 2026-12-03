import { deviceEvents } from '@features/apple-calendar/appleCalendar';
import { saveCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { localCalendarEntries } from './localInputs';

jest.mock('@features/apple-calendar/appleCalendar', () => ({
  deviceEvents: jest.fn(), useAppleCalendar: { getState: () => ({ ids: ['work'] }) },
}));

it('collects only the target Monday–Sunday, including the first visible day of a multi-day event', async () => {
  const dates = ['2026-12-27', '2026-12-28', '2027-01-03', '2027-01-04'];
  for (const date of dates) saveCanvasEvents(date, [{ id: date, title: date }]);
  jest.mocked(deviceEvents).mockResolvedValue([{
    id: 'holiday', calendarId: 'work', title: 'Holiday', allDay: true,
    startDate: new Date(2026, 11, 25), endDate: new Date(2026, 11, 30),
  }, {
    id: 'previous', calendarId: 'work', title: 'Ends at Monday midnight',
    startDate: new Date(2026, 11, 27), endDate: new Date(2026, 11, 28),
  }, {
    id: 'next', calendarId: 'work', title: 'Starts next Monday',
    startDate: new Date(2027, 0, 4), endDate: new Date(2027, 0, 4),
  }]);
  try {
    const entries = await localCalendarEntries(new Date(2027, 0, 1, 20));
    expect(deviceEvents).toHaveBeenCalledWith(['work'], new Date(2026, 11, 28), new Date(2027, 0, 4));
    expect(entries.map(e => [e.date, e.title])).toEqual([
      ['2026-12-28', '2026-12-28'], ['2026-12-28', 'Holiday'], ['2027-01-03', '2027-01-03'],
    ]);
  } finally {
    for (const date of dates) saveCanvasEvents(date, []);
  }
});
