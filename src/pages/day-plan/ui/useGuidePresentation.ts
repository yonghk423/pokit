import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAppPresentationReady } from '@shared/lib/app-presentation';
import { recordGuideShown, type FirstInstallGuide } from '@shared/lib/storage/firstInstallGuides';

/** Do not count guides that only mounted behind the splash or while backgrounded. */
export function useGuidePresentation(guide?: FirstInstallGuide) {
  const ready = useAppPresentationReady();
  useEffect(() => {
    if (!ready || !guide) return;
    if (AppState.currentState === 'active' || AppState.currentState === null) {
      recordGuideShown(guide);
      return;
    }
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') recordGuideShown(guide);
    });
    return () => subscription.remove();
  }, [guide, ready]);
}
