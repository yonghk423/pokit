import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApplicationReleaseType, getIosApplicationReleaseTypeAsync } from 'expo-application';
import { isDevice } from 'expo-device';
import { Platform } from 'react-native';
import Purchases, { LOG_LEVEL } from 'react-native-purchases';

import { getRevenueCatApiKey, REVENUECAT_ENABLED } from '@shared/config/revenueCat';

let configured = false;
let configuring: Promise<boolean> | null = null;
let sdkInitialized = false;

const simulatorUserIdKey = 'revenuecat.simulatorAppUserId';

async function getSimulatorAppUserId(): Promise<string> {
  const storedId = await AsyncStorage.getItem(simulatorUserIdKey);
  // A simulator can keep an existing anonymous ID that holds test entitlements.
  if (storedId && /^(?:TEST_[a-z0-9_]+|\$RCAnonymousID:[a-f0-9]{32})$/i.test(storedId)) {
    return storedId;
  }

  const id = `TEST_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  await AsyncStorage.setItem(simulatorUserIdKey, id);
  return id;
}

async function syncExecutionEnvironment(): Promise<void> {
  let environment: string;
  if (!isDevice) {
    environment = 'simulator';
  } else if (Platform.OS === 'ios' &&
    await getIosApplicationReleaseTypeAsync() === ApplicationReleaseType.APP_STORE) {
    environment = 'ios_store_device';
  } else {
    return;
  }
  await Purchases.setAttributes({ test_environment: environment });
  await Purchases.syncAttributesAndOfferingsIfNeeded();
}

/** 앱 기동 시 1회. 웹·키 없음은 no-op. */
async function initializePurchases(): Promise<boolean> {
  if (!REVENUECAT_ENABLED) return false;
  if (configured) return true;
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return false;
  }

  const apiKey = getRevenueCatApiKey(Platform.OS);
  if (!apiKey) {
    console.warn('[subscriptions] RevenueCat API key missing; skip configure');
    return false;
  }

  try {
    if (__DEV__) {
      if (Platform.OS === 'ios' && !isDevice) {
        Purchases.setLogHandler((level, message) => {
          const storeKitDiagnostic = message.includes('StoreKitInternalError.noAccount')
            || message.includes("Couldn't find previous transactions or an AppTransaction")
            || message.includes('There was a problem with the App Store.');
          const output = `[RevenueCat] ${message}`;
          if (storeKitDiagnostic) console.info(output);
          else if (level === LOG_LEVEL.ERROR) console.error(output);
          else if (level === LOG_LEVEL.WARN) console.warn(output);
          else console.debug(output);
        });
      }
      Purchases.setLogLevel(LOG_LEVEL.DEBUG);
    }
    if (!sdkInitialized) {
      const options = isDevice ? { apiKey } : { apiKey, appUserID: await getSimulatorAppUserId() };
      Purchases.configure(options);
      sdkInitialized = true;
    }
    // Migrate old identified device installs to SDK-managed anonymous customers.
    if (isDevice && !(await Purchases.isAnonymous())) await Purchases.logOut();
    void syncExecutionEnvironment().catch(error =>
      console.warn('[subscriptions] execution environment sync failed', error),
    );
    configured = true;
    return true;
  } catch (error) {
    console.warn('[subscriptions] Purchases.configure failed', error);
    return false;
  }
}

export function configurePurchases(): Promise<boolean> {
  if (configured) return Promise.resolve(true);
  if (!configuring) configuring = initializePurchases().finally(() => { configuring = null; });
  return configuring;
}

export function isPurchasesConfigured(): boolean {
  return REVENUECAT_ENABLED && configured;
}

/** 테스트용 */
export function resetPurchasesConfiguredForTests(): void {
  configured = false;
  configuring = null;
  sdkInitialized = false;
}
