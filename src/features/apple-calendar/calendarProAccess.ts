import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import { selectIsPro, useSubscriptionStore } from '@features/subscriptions/model/subscriptionStore';

export function hasCalendarProAccess() {
  // Apple device calendar access is included in the free tier.
  return true;
}

export function canUseGoogleCalendar(isPro: boolean) {
  return FEATURE_FLAGS.googleCalendarFreeDuringReview || isPro;
}

export function hasGoogleCalendarAccess() {
  return canUseGoogleCalendar(selectIsPro(useSubscriptionStore.getState()));
}
