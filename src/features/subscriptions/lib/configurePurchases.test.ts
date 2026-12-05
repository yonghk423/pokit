import AsyncStorage from '@react-native-async-storage/async-storage';
import Purchases from 'react-native-purchases';
import { Platform } from 'react-native';
import { configurePurchases, isPurchasesConfigured, resetPurchasesConfiguredForTests } from './configurePurchases';
const mockConfig = { enabled: true, key: 'appl_test' as string | null };
jest.mock('@shared/config/revenueCat', () => ({ get REVENUECAT_ENABLED() { return mockConfig.enabled; }, getRevenueCatApiKey: () => mockConfig.key }));
jest.mock('@shared/lib/supabase/heroAiAuth', () => { throw new Error('Subscription must not import Supabase auth'); });
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn() },
}));
let mockReleaseType = 1;
jest.mock('expo-application', () => ({
  ApplicationReleaseType: { APP_STORE: 5 },
  getIosApplicationReleaseTypeAsync: async () => mockReleaseType,
}));
let mockIsDevice = true;
jest.mock('expo-device', () => ({ get isDevice() { return mockIsDevice; } }));
jest.mock('react-native-purchases', () => ({ __esModule: true, default: {
  configure: jest.fn(), setLogLevel: jest.fn(), setLogHandler: jest.fn(), isAnonymous: jest.fn(), logOut: jest.fn(),
  setAttributes: jest.fn().mockResolvedValue(undefined), syncAttributesAndOfferingsIfNeeded: jest.fn(),
}, LOG_LEVEL: { DEBUG: 'DEBUG' } }));
beforeEach(() => { resetPurchasesConfiguredForTests(); jest.clearAllMocks(); mockConfig.enabled = true; mockConfig.key = 'appl_test'; Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true }); jest.mocked(Purchases.isAnonymous).mockResolvedValue(true); });
beforeEach(() => { mockIsDevice = true; mockReleaseType = 1; jest.mocked(AsyncStorage.getItem).mockResolvedValue(null); });
it('configures without a custom user ID and reuses the anonymous identity', async () => {
  expect(await configurePurchases()).toBe(true);
  expect(await configurePurchases()).toBe(true);
  expect(Purchases.configure).toHaveBeenCalledTimes(1);
  expect(Purchases.configure).toHaveBeenCalledWith({ apiKey: 'appl_test' });
  expect(Purchases.logOut).not.toHaveBeenCalled();
  expect(Purchases.setAttributes).not.toHaveBeenCalled();
});
it('marks an iOS store distribution on a physical device', async () => {
  mockReleaseType = 5;
  await configurePurchases();
  expect(Purchases.setAttributes).toHaveBeenCalledWith({ test_environment: 'ios_store_device' });
});
it('persists a TEST_ simulator ID, tags it, and reuses it on restart', async () => {
  mockIsDevice = false;
  expect(await configurePurchases()).toBe(true);
  const [key, id] = jest.mocked(AsyncStorage.setItem).mock.calls[0];
  expect(id).toMatch(/^TEST_/);
  expect(Purchases.configure).toHaveBeenCalledWith({ apiKey: 'appl_test', appUserID: id });
  expect(Purchases.logOut).not.toHaveBeenCalled();
  expect(Purchases.setAttributes).toHaveBeenCalledWith({ test_environment: 'simulator' });
  expect(Purchases.syncAttributesAndOfferingsIfNeeded).toHaveBeenCalledTimes(1);

  resetPurchasesConfiguredForTests();
  jest.mocked(AsyncStorage.getItem).mockResolvedValue(id);
  expect(await configurePurchases()).toBe(true);
  expect(AsyncStorage.getItem).toHaveBeenLastCalledWith(key);
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
  expect(Purchases.configure).toHaveBeenLastCalledWith({ apiKey: 'appl_test', appUserID: id });
});
it('reuses a stored legacy simulator ID with existing test entitlements', async () => {
  mockIsDevice = false;
  const legacyId = '$RCAnonymousID:0123456789abcdef0123456789abcdef';
  jest.mocked(AsyncStorage.getItem).mockResolvedValue(legacyId);

  expect(await configurePurchases()).toBe(true);
  expect(Purchases.configure).toHaveBeenCalledWith({ apiKey: 'appl_test', appUserID: legacyId });
  expect(Purchases.setAttributes).toHaveBeenCalledWith({ test_environment: 'simulator' });
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  expect(Purchases.logOut).not.toHaveBeenCalled();
});
it('migrates an old identified installation to anonymous once', async () => {
  jest.mocked(Purchases.isAnonymous).mockResolvedValue(false);
  expect(await configurePurchases()).toBe(true);
  expect(Purchases.logOut).toHaveBeenCalledTimes(1);
});
it('disables purchase actions when disabled or missing a key', async () => {
  mockConfig.enabled = false; expect(await configurePurchases()).toBe(false);
  mockConfig.enabled = true; mockConfig.key = null; expect(await configurePurchases()).toBe(false);
  expect(isPurchasesConfigured()).toBe(false); expect(Purchases.configure).not.toHaveBeenCalled();
});
it('coalesces concurrent startup calls without changing identity twice', async () => {
  await Promise.all([configurePurchases(), configurePurchases(), configurePurchases()]);
  expect(Purchases.configure).toHaveBeenCalledTimes(1);
  expect(Purchases.isAnonymous).toHaveBeenCalledTimes(1);
});
it('retries failed identity migration without reconfiguring the SDK', async () => {
  jest.mocked(Purchases.isAnonymous).mockRejectedValueOnce(new Error('unavailable'));
  expect(await configurePurchases()).toBe(false);
  expect(isPurchasesConfigured()).toBe(false);
  expect(await configurePurchases()).toBe(true);
  expect(Purchases.configure).toHaveBeenCalledTimes(1);
});
