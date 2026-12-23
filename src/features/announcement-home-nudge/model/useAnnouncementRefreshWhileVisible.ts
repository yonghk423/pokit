import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { prepareAnnouncementSummaries } from '@entities/announcement';

type Refresh = () => void | Promise<void>;
const visibleReaders = new Set<Refresh>();

/** Keep one lifecycle listener even when the user backgrounds the app on a different tab. */
export function useAnnouncementRefreshOnAppOpen(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    void prepareAnnouncementSummaries();
    let backgrounded = AppState.currentState === 'background';
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') backgrounded = true;
      // Ignore transient inactive states such as iOS permission dialogs.
      if (state !== 'active' || !backgrounded) return;
      backgrounded = false;
      void prepareAnnouncementSummaries({ resume: true });
      for (const refresh of visibleReaders) void refresh();
    });
    return () => subscription.remove();
  }, [ready]);
}

/** Screen changes recheck read state without starting another network request. */
export function useAnnouncementRefreshWhileVisible(refresh: Refresh) {
  useFocusEffect(
    useCallback(() => {
      visibleReaders.add(refresh);
      void refresh();
      return () => { visibleReaders.delete(refresh); };
    }, [refresh]),
  );
}
