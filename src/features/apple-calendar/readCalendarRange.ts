import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { t } from '@shared/lib/i18n/model/translate';
import { withTimeout } from '@shared/lib/withTimeout';
import { calendarError, deviceEvents } from './appleCalendar';
import { googleEvents } from './googleCalendar';
import { googleTasks } from './googleTasks';
import { calendarSourceLabel } from './calendarSourceLabel';
import type { DeviceEvent } from './calendarDates';

type Sources = { device: DeviceEvent[]; google: DeviceEvent[]; tasks: DeviceEvent[] };

function mergeEvents({ device, google, tasks }: Sources) {
  const identity = (event: DeviceEvent) => JSON.stringify([event.title, +new Date(event.startDate), +new Date(event.endDate)]);
  const remoteKeys = new Set(google.map(identity));
  const local = device.filter(event =>
    calendarSourceLabel(event.sourceName, event.sourceType, false) !== 'Google Calendar' || !remoteKeys.has(identity(event)));
  return [...google, ...local, ...tasks];
}

export async function readCalendarRange(start: Date, end: Date, ids: string[], email: string | null,
  includeTasks: boolean, ko: boolean, onProgress?: (events: DeviceEvent[]) => void) {
  const sources: Sources = { device: [], google: [], tasks: [] };
  let remaining = 0;
  async function read(source: keyof Sources, load: (signal: AbortSignal) => Promise<DeviceEvent[]>) {
    remaining++;
    const controller = new AbortController();
    try {
      sources[source] = await withTimeout(load(controller.signal), 15000, controller);
    } finally {
      remaining--;
    }
    // Never wait for an unrelated provider to show usable events on first launch.
    if (remaining && sources[source].length) onProgress?.(mergeEvents(sources));
  }

  const [device, google, tasks] = await Promise.allSettled([
    ids.length ? read('device', () => deviceEvents(ids, start, end)) : undefined,
    email ? read('google', signal => googleEvents(email, start, end, signal)) : undefined,
    includeTasks && email ? read('tasks', signal => googleTasks(email, start, end, signal)) : undefined,
  ]);
  const error = google.status === 'rejected' ? translateUiText("Google 일정을 불러오지 못했어요. Google 계정 연결을 확인해주세요.")
    : tasks.status === 'rejected' ? t('settings.googleCalendar.tasksError')
    : device.status === 'rejected' ? calendarError(device.reason, ko) : '';
  return { events: mergeEvents(sources), error };
}
