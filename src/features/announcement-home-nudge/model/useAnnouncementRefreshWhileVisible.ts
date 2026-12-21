import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';

/** Recheck today's cache and local read state on focus or foreground entry. */
export function useAnnouncementRefreshWhileVisible(refresh: () => void | Promise<void>) {
  useFocusEffect(
    useCallback(() => {
      void refresh();
      const subscription = AppState.addEventListener('change', state => {
        if (state === 'active') void refresh();
      });
      return () => subscription.remove();
    }, [refresh]),
  );
}
