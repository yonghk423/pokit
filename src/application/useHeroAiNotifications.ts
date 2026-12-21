import { reminderId } from '@features/daily-recommendation/reminder';
import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';

export function useHeroAiNotifications(enabled: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    let live = true;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const notifications = require('expo-notifications') as typeof import('expo-notifications');
      notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
      let handled: string | undefined;
      const open = (response: import('expo-notifications').NotificationResponse) => {
        const data = response.notification.request.content.data;
        if (!live) return;
        // A repeating notification reuses its request ID; each day's delivery has a new date.
        const delivery = response.notification.request.identifier + ':' + response.notification.date;
        if (handled === delivery) return;
        if (data?.type === reminderId) {
          router.navigate({ pathname: '/(tabs)', params: { assistantReminder: delivery } });
        } else if (FEATURE_FLAGS.heroAiCameraTab && data?.type === 'hero-ai-complete' && typeof data.jobId === 'string' && /^hero-[a-zA-Z0-9-]+$/.test(data.jobId)) {
          router.push({ pathname: '/(tabs)', params: { generationJob: data.jobId } });
        } else return;
        handled = delivery;
        void notifications.clearLastNotificationResponseAsync().catch(() => undefined);
      };
      const sub = notifications.addNotificationResponseReceivedListener(open);
      void notifications.getLastNotificationResponseAsync().then(last => { if (last) open(last); }).catch(() => undefined);
      return () => { live = false; sub.remove(); };
    } catch { return; }
  }, [enabled, router]);
}
