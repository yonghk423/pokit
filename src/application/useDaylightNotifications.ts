import { reminderId } from '@features/daily-reminder/reminder';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';

export function useDaylightNotifications(enabled: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    let live = true;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const notifications = require('expo-notifications') as typeof import('expo-notifications');
      notifications.setNotificationHandler({
        handleNotification: async notification => {
          const show = notification.request.content.data?.type !== 'hero-ai-complete';
          return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
        },
      });
      let handled: string | undefined;
      const open = (response: import('expo-notifications').NotificationResponse) => {
        if (!live || response.notification.request.content.data?.type !== reminderId) return;
        // A repeating notification reuses its request ID; each day's delivery has a new date.
        const delivery = response.notification.request.identifier + ':' + response.notification.date;
        if (handled === delivery) return;
        router.navigate({ pathname: '/(tabs)', params: { dailyReminder: delivery } });
        handled = delivery;
        void notifications.clearLastNotificationResponseAsync().catch(() => undefined);
      };
      const sub = notifications.addNotificationResponseReceivedListener(open);
      void notifications.getLastNotificationResponseAsync().then(last => { if (last) open(last); }).catch(() => undefined);
      return () => { live = false; sub.remove(); };
    } catch { return; }
  }, [enabled, router]);
}
