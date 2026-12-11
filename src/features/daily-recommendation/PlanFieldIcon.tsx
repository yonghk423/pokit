import Svg, { Path } from 'react-native-svg';
import type { PlanField } from '../../../supabase/functions/daily-recommendation/planCardTypes';

const sketches = {
  laptop: 'M4 15 5 5Q12 4 20 5L20 15Z M4 15 2 19Q12 20 22 18L20 15 M10 17h4',
  plate: 'M4 3v5q1 3 3 0V3 M5.5 3v17 M19 3q-4 5-3 10l3-1v8 M10 8q4-2 5 1 M10 16q2 1 4 0',
  cup: 'M3 9q6-1 13 0l-1 6q-1 4-6 3-4 0-5-4Z M16 10q6-2 5 2-1 3-5 3 M3 21q8 1 15-1 M7 6q-2-2 0-4 M11 6q2-2 1-4',
  talk: 'M3 5q5-2 12 0l-1 8-5 1-4 3 1-4-3-1Z M16 8l5 1-1 8-2 1 1 3-5-3-4-1',
  checklist: 'M6 5l4-1 1-2 4 1 1 2 3 1-1 15-14-1Z M7 10l2 2 4-5 M8 16l7-1',
  weights: 'M3 9l3-1 1 9-3 1Z M7 6l3-1 2 14-3 1Z M11 11l4-1 M12 14l4-1 M15 4l3-1 2 14-3 1Z M19 6l2-1 2 9-3 1',
  pin: 'M12 21Q3 13 5 8q1-5 7-5 7 0 7 6 0 5-7 12Z M9 9q0-3 3-3 4 0 3 4-1 3-4 2-2-1-2-3Z',
  film: 'M3 9l17-1 1 12-17 1Z M3 9 2 5l17-4 1 5Z M7 4l2 3 M13 3l2 3 M9 12l5 2-5 3Z',
  ticket: 'M2 8l17-5 3 5q-4 2-1 5l1 3-17 5-1-4q3-2 0-4Z M14 7l1 2 M16 12l1 2',
  clock: 'M12 3q8-1 9 8t-8 10q-9 0-10-9t9-9Z M11 6l1 7 5 2',
  route: 'M3 18q-1-3 2-4 4 0 3 3 0 4-3 3Z M8 16q8 1 7-4t4-4 M16 5l5-2-1 6Z',
  cloud: 'M5 17q-5-3 0-7 1-6 7-4 4 0 5 5 6-1 5 4-1 4-8 3Z',
  rise: 'M2 18q9-1 20 0 M6 16a6 6 0 0 1 12 0 M12 9V2m-3 3 3-3 3 3 M3 11l2 1m14-1 2-2',
  set: 'M2 18q9-1 20 0 M6 16a6 6 0 0 1 12 0 M12 2v6m-3-3 3 3 3-3 M3 11l2 1m14-1 2-2',
  flag: 'M5 21 6 3q5-3 8 0 3 2 7-1l-2 9q-3 2-6 0-4-2-8 0',
  calendar: 'M3 6l17-1 1 15-18 1Z M7 3v5m9-6 1 5 M4 10l15-1 M7 14h2m4-1h2',
  link: 'M10 8l3-4q4-3 7 0t-1 7l-3 2 M14 16l-3 4q-4 3-7-1t1-7l3-2 M8 15l8-8',
  gift: 'M3 10l18-1v4L3 14Z M5 14v7l14-1v-7 M11 9l1 12 M11 9Q3 8 6 4q3-2 5 5 0-7 4-7 5 1-4 7Z',
  note: 'M5 3l14 1-1 17-14-1Z M8 8l8 1 M8 12l7 1 M8 16l4 1',
  cross: 'M5 4l14 1-1 16-14-1Z M8 9l7 7m0-8-7 8',
} as const;

const byField = {
  workspace:'laptop', meal:'plate', cafe:'cup', meeting_place:'talk', next_step:'checklist',
  facility:'weights', film:'film', screening:'ticket', outing:'pin', venue:'pin', pickup_location:'pin',
  route:'route', access:'route', transit:'route', departure:'flag', arrival:'pin', weather:'cloud',
  sunrise:'rise', sunset:'set', hours:'clock', start_time:'flag', pickup_time:'clock', assembly:'pin',
  booking_window:'calendar', event_schedule:'calendar', registration:'checklist', admission:'ticket',
  booking_page:'ticket', cancellation:'cross', check_in:'clock', notice:'note', service:'note',
  connection:'link', saved_link:'link', gift:'gift', candidate:'pin', constraint:'checklist',
} satisfies Record<PlanField, keyof typeof sketches>;

export function PlanFieldIcon({ field, color }: { field: PlanField; color: string }) {
  return <Svg accessible={false} width={18} height={18} viewBox="0 0 24 24">
    <Path d={sketches[byField[field]]} fill="none" stroke={color} strokeWidth={1.45} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}
