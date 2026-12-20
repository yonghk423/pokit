import { localStorageClient } from './localStorageClient';
import { firstInstallGuidesEnabled, wasGuideShownBeforeLaunch } from './firstInstallGuides';

export const HERO_CARD_EDIT_HINT_KEY = 'pokit:hero-card-edit-hint:v1';
const listeners = new Set<() => void>();

/** Run after the diary guide has classified this installation. */
export function initializeHeroCardEditHint() {
  if (localStorageClient.getItemRaw(HERO_CARD_EDIT_HINT_KEY) !== null) return;
  localStorageClient.setItemRaw(HERO_CARD_EDIT_HINT_KEY, firstInstallGuidesEnabled() ? 'pending' : 'done');
  listeners.forEach(listener => listener());
}
export const isHeroCardEditHintPending = () => firstInstallGuidesEnabled() && !wasGuideShownBeforeLaunch('edit')
  && localStorageClient.getItemRaw(HERO_CARD_EDIT_HINT_KEY) === 'pending';
export function subscribeHeroCardEditHint(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function completeHeroCardEditHint() {
  localStorageClient.setItemRaw(HERO_CARD_EDIT_HINT_KEY, 'done');
  listeners.forEach(listener => listener());
}
