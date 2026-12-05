import { Asset } from 'expo-asset';
import { useEffect, useMemo } from 'react';
import { AppState, NativeModules, Platform } from 'react-native';
import { useDeviceEvents } from '@features/apple-calendar/useDeviceEvents';
import { useAppLocaleStore } from '@shared/lib/i18n';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { compactCalendarWidgetDays, compactCalendarWidgetTheme } from '../model/compactCalendarWidget';
import { usePlannerEvents } from '../model/linkedEventStars';
import { useHeroCalendarCover, type HeroCalendarDesign } from '../model/heroCalendarDesign';

type Props = { design: HeroCalendarDesign; today: Date };
type Sync = (json: string, artworkUri: string) => void;

export function CompactCalendarWidgetSync(props: Props) {
  const native = NativeModules.PokitWidgetSync as { syncCompactCalendarWidget?: Sync } | undefined;
  if (Platform.OS !== 'ios' || !native?.syncCompactCalendarWidget) return null;
  return <WidgetData {...props} sync={native.syncCompactCalendarWidget} />;
}

function WidgetData({ design, today, sync }: Props & { sync: Sync }) {
  const locale = useAppLocaleStore(state => state.locale);
  const year = today.getFullYear(), month = today.getMonth();
  const dateKey = getLocalDateKey(today);
  const days = useMemo(() => compactCalendarWidgetDays(new Date(dateKey + 'T12:00:00')), [dateKey]);
  const { events, refresh } = useDeviceEvents(year, month, locale === 'ko', true, true);
  const { agenda } = usePlannerEvents(days, events, true);
  const { asset, ...theme } = compactCalendarWidgetTheme(design);
  const cover = useHeroCalendarCover(dateKey.slice(0, 7));
  const photoCover = design === 'photo' ? cover : undefined;
  const payload = JSON.stringify({
    ...theme, locale,
    events: agenda.map(({ date, event }) => ({
      id: event.id, date, title: event.title.trim(), time: event.time, important: !!event.important,
    })),
  });

  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => listener.remove();
  }, [refresh]);

  useEffect(() => {
    let active = true;
    async function publish() {
      let uri = '';
      if (photoCover) {
        uri = photoCover;
      } else if (typeof asset === 'string') {
        uri = asset;
      } else if (asset !== undefined) {
        try {
          uri = (await Asset.fromModule(asset).downloadAsync()).localUri ?? '';
        } catch {
          // Keep the selected theme's colors if the image is unavailable.
        }
      }
      if (active) sync(payload, uri);
    }
    void publish();
    return () => { active = false; };
  }, [payload, asset, photoCover, sync]);

  return null;
}
