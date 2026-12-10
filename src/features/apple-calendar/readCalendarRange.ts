import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { t } from '@shared/lib/i18n/model/translate';
import { calendarError, deviceEvents } from './appleCalendar';
import { googleEvents } from './googleCalendar';
import { googleTasks } from './googleTasks';
import { calendarSourceLabel } from './calendarSourceLabel';
import type { DeviceEvent } from './calendarDates';

export async function readCalendarRange(start: Date, end: Date, ids: string[], email: string | null, includeTasks: boolean, ko: boolean) {
  const [device, google, tasks] = await Promise.allSettled([
    ids.length ? deviceEvents(ids, start, end) : Promise.resolve([] as DeviceEvent[]),
    email ? googleEvents(email, start, end) : Promise.resolve([] as DeviceEvent[]),
    includeTasks && email ? googleTasks(email, start, end) : Promise.resolve([] as DeviceEvent[]),
  ]);
  const remote = google.status === 'fulfilled' ? google.value : [];
  const identity = (event: DeviceEvent) => JSON.stringify([event.title, +new Date(event.startDate), +new Date(event.endDate)]);
  const remoteKeys = new Set(remote.map(identity));
  const local = device.status === 'fulfilled' ? device.value.filter(event =>
    calendarSourceLabel(event.sourceName, event.sourceType, false) !== 'Google Calendar' || !remoteKeys.has(identity(event))) : [];
  const error = google.status === 'rejected' ? (translateUiText("Google 일정을 불러오지 못했어요. Google 계정 연결을 확인해주세요."))
    : tasks.status === 'rejected' ? t('settings.googleCalendar.tasksError')
    : device.status === 'rejected' ? calendarError(device.reason, ko) : '';
  return { events: [...remote, ...local, ...(tasks.status === 'fulfilled' ? tasks.value : [])], error };
}
