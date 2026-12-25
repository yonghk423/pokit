import AsyncStorage from '@react-native-async-storage/async-storage';
import Purchases, { LOG_LEVEL } from 'react-native-purchases';
import { Platform } from 'react-native';
import { recordCrashlyticsError } from '@shared/lib/crashlytics';
import { configurePurchases, isPurchasesConfigured, onPurchasesCustomerReady, resetPurchasesConfiguredForTests } from './configurePurchases';
const mockConfig = { enabled: true, key: 'appl_test' as string | null };
jest.mock('@shared/config/revenueCat', () => ({ get REVENUECAT_ENABLED() { return mockConfig.enabled; }, getRevenueCatApiKey: () => mockConfig.key }));
jest.mock('@shared/lib/supabase/villageAuth', () => { throw new Error('Subscription must not import Supabase auth'); });
jest.mock('@shared/lib/crashlytics', () => ({ recordCrashlyticsError: jest.fn() }));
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
jest.mock('react-native-purchases', () => ({ __esModule: true, ...jest.requireActual('react-native-purchases/dist/errors'), default: {
  configure: jest.fn(), setLogLevel: jest.fn(), setLogHandler: jest.fn(), isAnonymous: jest.fn(), logOut: jest.fn(),
  setAttributes: jest.fn().mockResolvedValue(undefined), syncAttributesAndOfferingsIfNeeded: jest.fn(),
}, LOG_LEVEL: { DEBUG: 'DEBUG', INFO: 'INFO', WARN: 'WARN', ERROR: 'ERROR' } }));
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
  expect(Purchases.setAttributes).not.toHaveBeenCalled();
  onPurchasesCustomerReady();
  await Promise.resolve();
  expect(Purchases.setAttributes).toHaveBeenCalledWith({ test_environment: 'ios_store_device' });
});
it('persists a TEST_ simulator ID, tags it, and reuses it on restart', async () => {
  mockIsDevice = false;
  expect(await configurePurchases()).toBe(true);
  const [key, id] = jest.mocked(AsyncStorage.setItem).mock.calls[0];
  expect(id).toMatch(/^TEST_/);
  expect(Purchases.configure).toHaveBeenCalledWith({ apiKey: 'appl_test', appUserID: id });
  expect(Purchases.logOut).not.toHaveBeenCalled();
  expect(Purchases.setAttributes).not.toHaveBeenCalled();
  onPurchasesCustomerReady();
  await Promise.resolve();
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
  expect(Purchases.setAttributes).not.toHaveBeenCalled();
  onPurchasesCustomerReady();
  await Promise.resolve();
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

describe('iOS release diagnostics', () => {
  const wasDev = __DEV__;
  beforeEach(() => {
    jest.useFakeTimers();
    Object.assign(globalThis, { __DEV__: false });
    mockReleaseType = 5;
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    Object.assign(globalThis, { __DEV__: wasDev });
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('keeps the SDK identity across launches and ignores all simulator IDs and app accounts', async () => {
    jest.mocked(AsyncStorage.getItem).mockResolvedValue('TEST_should_never_be_used');
    for (let launch = 0; launch < 2; launch++) {
      resetPurchasesConfiguredForTests();
      expect(await configurePurchases()).toBe(true);
      expect(Purchases.configure).toHaveBeenNthCalledWith(launch + 1, { apiKey: 'appl_test' });
    }
    expect(Purchases.logOut).not.toHaveBeenCalled();
    expect(Purchases.setLogLevel).not.toHaveBeenCalled();
    expect(AsyncStorage.getItem).not.toHaveBeenCalled();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  it('reports native sync errors without posting raw data or changing customer identity', async () => {
    await configurePurchases();
    const log = jest.mocked(Purchases.setLogHandler).mock.calls[0][0];
    const details = 'Error when syncing subscriber attributes. Details: user@example.com receipt=private';
    log(LOG_LEVEL.ERROR, 'The subscriber was not found.');
    log(LOG_LEVEL.ERROR, details);
    log(LOG_LEVEL.ERROR, 'The subscriber was not found.');
    log(LOG_LEVEL.ERROR, details);
    log(LOG_LEVEL.ERROR, 'Purchase was cancelled.');
    expect(recordCrashlyticsError).toHaveBeenCalledTimes(2);
    const reports = jest.mocked(recordCrashlyticsError).mock.calls;
    expect(reports.map(([, name]) => name)).toEqual(['RevenueCatSubscriberMissing', 'RevenueCatAttributes']);
    for (const [diagnostic, name, options] of reports) {
      expect((diagnostic as Error).message).toBe(`${name} code=unknown attempts=1`);
      expect(options?.notifySlack).toBe(false);
    }
    jest.advanceTimersByTime(300000);
    log(LOG_LEVEL.ERROR, details);
    expect(recordCrashlyticsError).toHaveBeenCalledTimes(3);
    expect(Purchases.configure).toHaveBeenCalledTimes(1);
    expect(Purchases.logOut).not.toHaveBeenCalled();
  });

  it('does not let an optional environment failure break configuration', async () => {
    jest.mocked(Purchases.setAttributes).mockRejectedValueOnce({ code: 'sensitive', message: 'private' });
    await configurePurchases();
    onPurchasesCustomerReady();
    await jest.advanceTimersByTimeAsync(0);
    expect(isPurchasesConfigured()).toBe(true);
    expect(recordCrashlyticsError).toHaveBeenCalledWith(
      new Error('RevenueCatEnvironmentSync code=unknown attempts=1'),
      'RevenueCatEnvironmentSync', { notifySlack: false },
    );
  });
});

describe('physical iPhone startup diagnostics', () => {
  const missing = '😿‼️ There was an unknown backend error. The subscriber was not found.';
  const syncError = '😿‼️ Error when syncing subscriber attributes. Details: BackendError 0';
  const attributes404 = "ℹ️ API request failed: POST '/v1/subscribers/example/attributes' (404)";
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'debug').mockImplementation(() => {});
  });
  afterEach(() => { jest.restoreAllMocks(); });

  it('groups a startup attribute 404 and asks for one retry after CustomerInfo', async () => {
    await configurePurchases();
    const log = jest.mocked(Purchases.setLogHandler).mock.calls[0][0];
    log(LOG_LEVEL.DEBUG, attributes404);
    log(LOG_LEVEL.ERROR, missing);
    log(LOG_LEVEL.ERROR, syncError);
    log(LOG_LEVEL.ERROR, missing);
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(recordCrashlyticsError).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
    expect(Purchases.syncAttributesAndOfferingsIfNeeded).not.toHaveBeenCalled();
    onPurchasesCustomerReady();
    onPurchasesCustomerReady();
    await Promise.resolve();
    expect(Purchases.setAttributes).not.toHaveBeenCalled();
    expect(Purchases.syncAttributesAndOfferingsIfNeeded).toHaveBeenCalledTimes(1);
    log(LOG_LEVEL.DEBUG, attributes404);
    log(LOG_LEVEL.ERROR, missing);
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it('keeps receipt, purchase, and unrelated subscriber errors visible', async () => {
    await configurePurchases();
    const log = jest.mocked(Purchases.setLogHandler).mock.calls[0][0];
    log(LOG_LEVEL.ERROR, missing);
    log(LOG_LEVEL.DEBUG, attributes404);
    log(LOG_LEVEL.ERROR, 'Purchase failed');
    log(LOG_LEVEL.DEBUG, "API request failed: POST '/v1/receipts' (404)");
    log(LOG_LEVEL.ERROR, missing);
    expect(console.error).toHaveBeenCalledTimes(3);
  });

  it('redacts signed transactions and does not force sync on a normal launch', async () => {
    await configurePurchases();
    const log = jest.mocked(Purchases.setLogHandler).mock.calls[0][0];
    log(LOG_LEVEL.DEBUG, "PostReceiptDataOperation: Posting JWS token (source: 'queue'):\neyJheader.payload.signature");
    expect(console.debug).toHaveBeenCalledWith(expect.stringContaining('[redacted]'));
    expect(console.debug).not.toHaveBeenCalledWith(expect.stringContaining('payload'));
    onPurchasesCustomerReady();
    await Promise.resolve();
    expect(Purchases.syncAttributesAndOfferingsIfNeeded).not.toHaveBeenCalled();
  });
});
