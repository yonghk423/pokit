import { Platform } from 'react-native';
import { firstInstallGuidesEnabled, initializeFirstInstallGuides, wasGuideShownBeforeLaunch } from './firstInstallGuides';
import { localStorageClient } from './localStorageClient';

const key = 'pokit:diary-writing-guide:v1';
const photoKey = 'pokit:photo-add-guide:v1';
const agendaKey = 'pokit:agenda-guide:v1';
const panelKeys = {
  notes: 'pokit:calendar-notes-opened-v1',
  plans: 'pokit:calendar-plans-opened-v1',
} as const;
const calendarIntroKey = 'pokit:calendar-intro:v2';
export type CalendarIntroStep = 'period' | 'quickAdd' | 'connect';
type CalendarPanel = keyof typeof panelKeys;

export function isCalendarPanelOpened(panel: CalendarPanel) {
  return firstInstallGuidesEnabled() && !!localStorageClient.getItemRaw(panelKeys[panel]);
}

export function readCalendarGuide(): CalendarPanel | CalendarIntroStep | undefined {
  if (!firstInstallGuidesEnabled()) return undefined;
  const notes = localStorageClient.getItemRaw(panelKeys.notes);
  const plans = localStorageClient.getItemRaw(panelKeys.plans);
  if (!notes && !wasGuideShownBeforeLaunch('notes')) return 'notes';
  if (!plans && !wasGuideShownBeforeLaunch('plans')) return 'plans';
  // Seeing a swipe hint does not count as actually opening the panel.
  if (!notes || !plans) return undefined;
  const step = localStorageClient.getItemRaw(calendarIntroKey);
  if (step === 'done') return undefined;
  return step === 'quickAdd' || step === 'connect' ? step : 'period';
}

export function markCalendarPanelOpened(panel: CalendarPanel) {
  if (!firstInstallGuidesEnabled() || localStorageClient.getItemRaw(panelKeys[panel])) return;
  localStorageClient.setItemRaw(panelKeys[panel], 'opened');
  listeners.forEach(listener => listener());
}

export function readCalendarIntro(): CalendarIntroStep | undefined {
  const step = readCalendarGuide();
  return step === 'notes' || step === 'plans' ? undefined : step;
}

export function finishCalendarIntroStep(step: CalendarIntroStep) {
  if (readCalendarIntro() !== step) return;
  const canConnect = Platform.OS === 'ios' || Platform.OS === 'android';
  const next = step === 'period' ? 'quickAdd' : step === 'quickAdd' && canConnect ? 'connect' : 'done';
  localStorageClient.setItemRaw(calendarIntroKey, next);
  listeners.forEach(listener => listener());
}

export function isAgendaGuidePending() {
  return firstInstallGuidesEnabled() && !wasGuideShownBeforeLaunch('agenda') && localStorageClient.getItemRaw(agendaKey) === 'pending';
}

export function finishAgendaGuide() {
  if (!isAgendaGuidePending()) return false;
  localStorageClient.setItemRaw(agendaKey, 'done');
  return true;
}

const listeners = new Set<() => void>();

export function isPhotoGuidePending() {
  return firstInstallGuidesEnabled() && !wasGuideShownBeforeLaunch('photo') && localStorageClient.getItemRaw(photoKey) === 'pending';
}

export function finishPhotoGuide() {
  // Opening the album early also counts, even before the hint is unlocked.
  if (!firstInstallGuidesEnabled() || localStorageClient.getItemRaw(photoKey) === 'done') return;
  localStorageClient.setItemRaw(photoKey, 'done');
  listeners.forEach(listener => listener());
}

function saveStep(step: 'clip' | 'dice' | 'done') {
  localStorageClient.setItemRaw(key, step);
  listeners.forEach(listener => listener());
}

/** Check account history before the app writes its first-run defaults. */
export function initializeDiaryWritingGuide() {
  if (!initializeFirstInstallGuides()) return;
  const intro = readCalendarIntro();
  if (intro && wasGuideShownBeforeLaunch(intro)) finishCalendarIntroStep(intro);
  if (localStorageClient.getItemRaw(key) !== null) return;
  localStorageClient.setItemRaw(agendaKey, 'pending');
  saveStep('clip');
}

export function readDiaryWritingGuide() {
  if (!firstInstallGuidesEnabled()) return 'done';
  const step = localStorageClient.getItemRaw(key);
  return (step === 'clip' || step === 'dice') && !wasGuideShownBeforeLaunch(step) ? step : 'done';
}

export function subscribeDiaryWritingGuide(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function finishDiaryWritingGuideStep(step: 'clip' | 'dice') {
  // A previously shown hint no longer renders, but its action still unlocks the next step.
  if (!firstInstallGuidesEnabled() || localStorageClient.getItemRaw(key) !== step) return;
  if (step === 'clip') {
    saveStep('dice');
    return;
  }
  const unlockPhoto = localStorageClient.getItemRaw(photoKey) === null;
  if (unlockPhoto) localStorageClient.setItemRaw(photoKey, 'pending');
  saveStep('done');
  if (unlockPhoto) return 'photo';
}
