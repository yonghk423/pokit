import { Platform, TurboModuleRegistry } from 'react-native';

export function SettingsBanner() {
  if (Platform.OS !== 'ios' || !TurboModuleRegistry.get('RNGoogleMobileAdsModule')) return null;
  const unitId = process.env.EXPO_PUBLIC_ADMOB_SETTINGS_BANNER_IOS;
  if (!__DEV__ && (!unitId || !process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID)) return null;
  const { NativeSettingsBanner } = require('./NativeSettingsBanner') as typeof import('./NativeSettingsBanner');
  return <NativeSettingsBanner unitId={unitId} />;
}
