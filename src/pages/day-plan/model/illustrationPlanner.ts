import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import type { CalendarPlan } from './calendarRangePlans';
import type { CalendarIntroStep } from '@shared/lib/storage/diaryWritingGuideStorage';

export const plannerPeriods = [
  { days: 1, label: '1D' }, { days: 7, label: '1W' }, { days: 14, label: '2W' },
  { days: 21, label: '3W' }, { days: 28, label: '4W' },
] as const;
export type PlannerPeriod = typeof plannerPeriods[number]['days'];
export type RenderCalendarRange = (width: number, ink: string) => React.ReactNode;
export type PlannerControls = {
  agendaTheme?: { paper: string; ink: string; rule: string; accent: string };
  agendaSummaryTheme?: { paper?: string; ink: string; rule: string; accent: string };
  agendaActionsTheme?: { paper: string; ink: string; rule: string; accent: string };
  layoutKey?: string;
  onQuickEditorActive?: (active: boolean) => void;
  calendarIntro?: CalendarIntroStep;
  agendaCollapsed?: boolean;
  linkedAgendaLoading?: boolean;
  googleWeekStart?: number;
  onToggleAgenda?: () => void;
  period: PlannerPeriod;
  selectedDate: string;
  onMovePeriod?: (delta: number) => void;
  onPeriodChange: (period: PlannerPeriod, focusDate: string) => void;
  onOpenEvents: (date: string, tab?: 'calendar') => void;
};

export function shiftPlannerDate(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

export function shiftPlannerMonth(date: Date, months: number) {
  const month = date.getMonth() + months;
  const lastDay = new Date(date.getFullYear(), month + 1, 0).getDate();
  return new Date(date.getFullYear(), month, Math.min(date.getDate(), lastDay), 12);
}

export function plannerWeeks(anchor: Date, period: PlannerPeriod) {
  if (period === 1) return [[anchor]];
  return Array.from({ length: period / 7 }, (_, index) => buildWeekCalendarRow(shiftPlannerDate(anchor, index * 7)));
}

export function formatPlannerAgendaRange(days: Date[]) {
  const start = days[0];
  const end = days[days.length - 1];
  const monthDay = (date: Date) => `${date.getMonth() + 1}/${date.getDate()}`;
  if (start === end) return monthDay(start);
  const crossesYear = start.getFullYear() !== end.getFullYear();
  const format = (date: Date) => crossesYear ? `${date.getFullYear()}/${monthDay(date)}` : monthDay(date);
  return `${format(start)}–${format(end)}`;
}

// Each week has 4 points of vertical margin. A day needs its number,
// the event-dot space (7), and bottom padding (2) before the thumbnail.
export function fitPlannerPhoto(preferred: number, bodyHeight: number, weekdayHeight: number,
  weeks: number, photoWeeks: number, numberHeight: number) {
  if (!bodyHeight || !weekdayHeight || !photoWeeks) return preferred;
  const available = bodyHeight - weekdayHeight - weeks * 4 - (weeks - photoWeeks) * 42;
  return Math.min(preferred, Math.max(12, Math.floor(available / photoWeeks - numberHeight - 9)));
}

/** Give overlapping plans separate stripes. One stripe spans all its visible days in this row. */
export function weekPlanBands(plans: CalendarPlan[], days: Date[]) {
  const keys = days.map(getLocalDateKey);
  const laneEnds: number[] = [];
  const bands = plans.filter(plan => plan.visibleOnCalendar !== false && plan.start <= keys[keys.length - 1] && plan.end >= keys[0])
    .sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id))
    .map(plan => {
      const first = keys.findIndex(key => key >= plan.start);
      const after = keys.findIndex(key => key > plan.end);
      const end = after < 0 ? days.length : after;
      const available = laneEnds.findIndex(value => value <= first);
      const lane = available < 0 ? laneEnds.length : available;
      laneEnds[lane] = end;
      return { plan, first, end, lane };
    });
  return { bands, lanes: laneEnds.length };
}
