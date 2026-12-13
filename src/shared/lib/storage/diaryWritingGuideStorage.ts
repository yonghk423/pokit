import { hasExistingDiaryUser, HERO_CARD_EDIT_HINT_KEY } from './heroCardEditHintStorage';
import { localStorageClient } from './localStorageClient';

const key = 'pokit:diary-writing-guide:v1';
const agendaKey = 'pokit:agenda-guide:v1';

export function isAgendaGuidePending() {
  return localStorageClient.getItemRaw(agendaKey) === 'pending';
}

export function finishAgendaGuide() {
  if (!isAgendaGuidePending()) return false;
  localStorageClient.setItemRaw(agendaKey, 'done');
  return true;
}

const listeners = new Set<() => void>();

function saveStep(step: 'clip' | 'dice' | 'done') {
  localStorageClient.setItemRaw(key, step);
  listeners.forEach(listener => listener());
}

/** Check account history before the app writes its first-run defaults. */
export function initializeDiaryWritingGuide() {
  if (localStorageClient.getItemRaw(key) !== null) return;
  const existingUser = localStorageClient.getItemRaw(HERO_CARD_EDIT_HINT_KEY) !== null || hasExistingDiaryUser();
  if (!existingUser) localStorageClient.setItemRaw(agendaKey, 'pending');
  saveStep(existingUser ? 'done' : 'clip');
}

export function readDiaryWritingGuide() {
  const step = localStorageClient.getItemRaw(key);
  return step === 'clip' || step === 'dice' ? step : 'done';
}

export function subscribeDiaryWritingGuide(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function finishDiaryWritingGuideStep(step: 'clip' | 'dice') {
  if (readDiaryWritingGuide() === step) saveStep(step === 'clip' ? 'dice' : 'done');
}
