import { nativeBuildVersion } from 'expo-application';
import { getNativeAppVersion } from '../app-version/nativeAppVersion';
import { hasExistingAppData, localStorageClient } from './localStorageClient';

// Keep one key across releases. A new build must never enroll an earlier installation.
export const FIRST_INSTALL_GUIDES_KEY = 'pokit:first-install-guides:v1';
const currentBuild = () => `${getNativeAppVersion() ?? 'unknown'}:${nativeBuildVersion ?? ''}`;
const shownKey = 'pokit:first-install-guides-shown:v1';
export type FirstInstallGuide = 'library' | 'village' | 'notes' | 'plans' | 'period' | 'quickAdd' | 'connect' |
  'clip' | 'dice' | 'agenda' | 'photo' | 'edit' | 'info-diary' | 'info-ai' | 'info-character';

// A temporary focus change should not dismiss an in-progress guide. On the next
// launch, skip even the steps that were visible when the user left the app.
let previouslyShown = new Set<FirstInstallGuide>();

function readShown() {
  const shown = localStorageClient.getJson<FirstInstallGuide[]>(shownKey);
  return Array.isArray(shown) ? shown : [];
}

export function recordGuideShown(guide: FirstInstallGuide) {
  if (!firstInstallGuidesEnabled()) return;
  const shown = readShown();
  if (!shown.includes(guide)) localStorageClient.setJson(shownKey, [...shown, guide]);
}

export function wasGuideShownBeforeLaunch(guide: FirstInstallGuide) {
  return previouslyShown.has(guide);
}

/** For single-visit guides, also exclude earlier visits during this launch. */
export function canStartGuide(guide: FirstInstallGuide) {
  return firstInstallGuidesEnabled() && !readShown().includes(guide);
}

export function firstInstallGuidesEnabled() {
  return localStorageClient.getItemRaw(FIRST_INSTALL_GUIDES_KEY) === currentBuild();
}

export function disableFirstInstallGuides() {
  localStorageClient.setItemRaw(FIRST_INSTALL_GUIDES_KEY, 'skipped');
}

/** Called after hydration and before any first-run defaults or guide states are written. */
export function initializeFirstInstallGuides() {
  const saved = localStorageClient.getItemRaw(FIRST_INSTALL_GUIDES_KEY);
  const build = currentBuild();
  if (saved === build) {
    previouslyShown = new Set(readShown());
    return true;
  }
  if (saved === null && !hasExistingAppData()) {
    previouslyShown.clear();
    localStorageClient.setItemRaw(FIRST_INSTALL_GUIDES_KEY, build);
    return true;
  }
  if (saved !== 'skipped') disableFirstInstallGuides();
  return false;
}
