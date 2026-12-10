import { deviceEvents } from '@features/apple-calendar/appleCalendar';
import { googleEvents, useGoogleCalendar } from '@features/apple-calendar/googleCalendar';
import { googleTasks } from '@features/apple-calendar/googleTasks';
import { linkedCalendarEntries } from './localInputs';

jest.mock('@features/apple-calendar/calendarProAccess', () => ({ hasCalendarProAccess: () => true, hasGoogleCalendarAccess: () => true }));
jest.mock('@features/apple-calendar/googleCalendar', () => ({ googleEvents: jest.fn(), useGoogleCalendar: { getState: jest.fn(() => ({ email: null })) } }));
jest.mock('@features/apple-calendar/googleTasks', () => ({ googleTasks: jest.fn() }));
jest.mock('@features/apple-calendar/appleCalendar', () => ({
  deviceEvents: jest.fn(), useAppleCalendar: { getState: () => ({ ids: ['work'] }) },
}));

it('collects only the target Monday–Sunday, including the first visible day of a multi-day event', async () => {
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
  const entries = await linkedCalendarEntries(new Date(2027, 0, 1, 20));
  expect(deviceEvents).toHaveBeenCalledWith(['work'], new Date(2026, 11, 28), new Date(2027, 0, 4));
  expect(entries.map(e => [e.date, e.title])).toEqual([['2026-12-28', 'Holiday']]);
});

it('prepares a Google event and task once when the same meeting is synced to the device', async () => {
  const email = 'user@example.com';
  jest.spyOn(useGoogleCalendar, 'getState').mockReturnValue({email, tasksEmail: email});
  const meeting = { id: 'a', calendarId: 'google', sourceName: 'Google', title: '화상 회의', location: '온라인',
    url: 'https://meet.google.com/sample', startDate: new Date(2026, 11, 29, 12), endDate: new Date(2026, 11, 29, 13) };
  jest.mocked(googleEvents).mockResolvedValue([meeting]);
  jest.mocked(deviceEvents).mockResolvedValue([{...meeting, id: 'copy'}]);
  jest.mocked(googleTasks).mockResolvedValue([{...meeting, id:'task', title: '신청서 제출', url: undefined}]);
  const entries = await linkedCalendarEntries(new Date(2026, 11, 30));
  expect(entries.map(entry => entry.title)).toEqual(['화상 회의', '신청서 제출']);
  expect(entries[0]).toMatchObject({location:'온라인', time:'12:00', savedUrl:meeting.url});
});
