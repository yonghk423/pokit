import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { rangePlansKey, reachesPlanLimit, type CalendarPlan } from '@pages/day-plan/model/calendarRangePlans';
import { readCanvasEvents, saveCanvasEvents, type CanvasEvent } from '@pages/day-plan/model/heroCanvasEvents';

export function seedEnglishSchedule(today: string) {
  const week = buildWeekCalendarRow(new Date(today + 'T12:00:00')).map(getLocalDateKey);
  const monday = week[0];
  const month = today.slice(0, 7);
  const marker = `pokit:mock-english-schedule-v2:${month}:${monday}`;
  if (localStorageClient.getItemRaw(marker)) return false;

  const earlier = week[1] === today ? week[0] : week[1];
  const weekend = week[5] === today ? week[6] : week[5];
  const samples: { date: string; key: string; title: string; time: string; important?: boolean }[] = [
    { date: earlier, key: 'cafe', time: '10:30', title: 'Coffee with Mia at Juniper and a look through her winter photo prints' },
    { date: today, key: 'bookshop', time: '11:30', important: true, title: 'Pick up Mia’s mystery novel at Maple Books and ask for the blue gift wrap' },
    { date: today, key: 'cake', time: '16:00', important: true, title: 'Collect Mia’s lemon cake from Alder Bakery and ask for six candles on the side' },
    { date: weekend, key: 'photo-walk', time: '10:00', important: true, title: 'Meet June at the old footbridge for a riverside photo walk to the market' },
    { date: week[6], key: 'dinner', time: '18:30', important: true, title: 'Celebrate Mia’s birthday at the window table and bring the cake and card' },
  ];
  const oldSamples = [
    { date: week[1], title: 'Coffee with Mia', time: '10:30' },
    { date: week[3], title: 'Pick up a birthday cake', time: '16:00' },
    { date: week[5], title: 'Bookshop visit', time: '14:00' },
    { date: week[6], title: 'Dinner with family', time: '18:30' },
  ];
  for (const date of week) {
    const existing = readCanvasEvents(date);
    const prefix = `mock-calendar-event:en:${date}`;
    const newEvents: CanvasEvent[] = samples.filter(sample => sample.date === date).map(({ key, title, time, important }) => {
      const id = `${prefix}:${key}`;
      const saved = existing.find(event => event.id === id);
      return { important, ...saved, id, title, time };
    });
    const retained = existing.filter(event => event.id !== prefix && !event.id.startsWith(prefix + ':') &&
      !oldSamples.some(sample => sample.date === date && sample.title === event.title && sample.time === event.time));
    if (newEvents.length || retained.length !== existing.length) saveCanvasEvents(date, [...retained, ...newEvents]);
  }

  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  const dateInMonth = (day: number) => `${month}-${String(day).padStart(2, '0')}`;
  const storedPlans = localStorageClient.getJson<CalendarPlan[]>(rangePlansKey) ?? [];
  const plans = storedPlans.filter(plan => !/^mock-plan:en:\d{4}-\d{2}-\d{2}:/.test(plan.id) ||
    plan.start.slice(0, 7) > month || plan.end.slice(0, 7) < month);
  const ranges = [
    { key: 'sketches', name: 'Finish the winter sketchbook', start: 1, end: 10, color: '#C6D6A5' },
    { key: 'birthday', name: 'Mia’s birthday weekend', start: 11, end: 13, color: '#E4B3AD' },
    { key: 'photos', name: 'One winter photo a day', start: 12, end: 17, color: '#ACCCDE' },
    { key: 'gifts', name: 'Wrap gifts and mail holiday cards', start: 18, end: 24, color: '#D0BCE1' },
    { key: 'year-end', name: 'Make a year-end photo album', start: 25, end: lastDay, color: '#E8CE97' },
  ];
  for (const { key, name, start, end, color } of ranges) {
    const id = `mock-plan:en:${month}:${key}`;
    if (plans.some(plan => plan.id === id)) continue;
    const draft = { id, name, start: dateInMonth(start), end: dateInMonth(end), color };
    plans.push({ ...draft, visibleOnCalendar: !reachesPlanLimit(plans, draft) });
  }
  localStorageClient.setJson(rangePlansKey, plans);
  localStorageClient.setItemRaw(marker, 'seeded');
  return true;
}
