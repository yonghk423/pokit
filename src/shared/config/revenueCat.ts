import { FEATURE_FLAGS } from '@shared/config/featureFlags';
/**
 * 기존 구독 관리를 위한 권한 이름이다. 스토어의 개별 상품은
 * 공통 itemProduct 매핑으로 조회하고 해당 상품의 구매만 인정한다.
 *
 * API 키는 EXPO_PUBLIC_REVENUECAT_* 환경 변수를 우선한다.
 * 개발·배포 모두 앱 SDK 키를 사용하며 키가 없으면 설정을 건너뛴다.
 */

export const REVENUECAT_ENTITLEMENT_PRO = 'daylight_pro' as const;

/** 개발 빌드는 연동하며, 배포 빌드는 판매 준비 후 명시적으로 활성화한다. */
export const REVENUECAT_ENABLED = FEATURE_FLAGS.proSubscriptions && (__DEV__ || process.env.EXPO_PUBLIC_REVENUECAT_ENABLED === 'true');

/** Development uses the real app SDK key too; StoreKit Sandbox handles test purchases. */
export function getRevenueCatApiKey(platform: string): string | null {
  const key = (platform === 'ios' ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY :
    platform === 'android' ? process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY : undefined)?.trim()
    || process.env.EXPO_PUBLIC_REVENUECAT_API_KEY?.trim();
  if (platform === 'ios') return key?.startsWith('appl_') ? key : null;
  if (platform === 'android') return key?.startsWith('goog_') ? key : null;
  return null;
}
