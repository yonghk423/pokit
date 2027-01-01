import Purchases, { type CustomerInfo, PURCHASES_ERROR_CODE as RC } from 'react-native-purchases';
import { isPurchasesConfigured, onPurchasesCustomerReady } from '../lib/configurePurchases';
import { currentItemProducts } from '../lib/storeKitItems';
import { Platform } from 'react-native';
import { recordCrashlyticsError } from '@shared/lib/crashlytics';
import { selectIsPro, selectProExpirationDate, useSubscriptionStore } from './subscriptionStore';
import { hasRestorablePurchases, ownsItem } from '../lib/itemPurchase';

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-purchases/dist/errors'),
  default: { getCustomerInfo: jest.fn() },
}));
jest.mock('@shared/lib/crashlytics', () => ({ recordCrashlyticsError: jest.fn() }));
jest.mock('expo-device', () => ({ isDevice: false }));
jest.mock('../lib/configurePurchases', () => ({ configurePurchases: jest.fn(), isPurchasesConfigured: jest.fn(), onPurchasesCustomerReady: jest.fn() }));
jest.mock('../lib/storeKitItems', () => ({ currentItemProducts: jest.fn(async () => null) }));

const originalDev = __DEV__;
const originalOS = Platform.OS;
afterEach(() => {
  Object.assign(globalThis, { __DEV__: originalDev });
  Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
  jest.requireMock('expo-device').isDevice = false;
});
it('ignores a late StoreKit read that predates a refund or restore', async () => {
  const before = useSubscriptionStore.getState();
  const sku = 'daylight.item.film_rose';
  let finish!: (ids: Set<string>) => void;
  const old = new Promise<Set<string>>(resolve => { finish = resolve; });
  jest.mocked(currentItemProducts).mockReturnValueOnce(old).mockResolvedValueOnce(new Set());
  try {
    useSubscriptionStore.setState({ itemProducts: new Set([sku]) });
    const first = before.refreshItemProducts();
    await before.refreshItemProducts();
    finish(new Set([sku]));
    await first;
    expect(useSubscriptionStore.getState().itemProducts).toEqual(new Set());
  } finally {
    useSubscriptionStore.setState(before);
  }
});

it.each([
  [true, 'ios', false, false],
  [true, 'ios', true, false],
  [false, 'ios', false, false],
  [false, 'ios', true, false],
  [true, 'web', false, false],
  [true, 'android', false, false],
])('requires actual entitlements on all devices (%s, %s, device=%s)', (dev, os, device, expected) => {
  Object.assign(globalThis, { __DEV__: dev });
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  jest.requireMock('expo-device').isDevice = device;
  const state = { ...useSubscriptionStore.getState(), customerInfo: null };
  expect(selectIsPro(state)).toBe(expected);
  expect(ownsItem(state, 'film-rose')).toBe(false);
  expect(hasRestorablePurchases(state)).toBe(false);
  expect(selectProExpirationDate(state)).toBeNull();
  expect(state.customerInfo).toBeNull();
});

it('keeps the previous entitlement during a failed refresh and waits for CustomerInfo before syncing', async () => {
  const before = useSubscriptionStore.getState();
  const account = { entitlements: { active: { daylight_pro: { isActive: true } } } } as unknown as CustomerInfo;
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.mocked(isPurchasesConfigured).mockReturnValue(true);
  jest.mocked(Purchases.getCustomerInfo).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(account);
  try {
    before.applyCustomerInfo(account);
    expect(await before.refreshCustomerInfo()).toBeNull();
    expect(useSubscriptionStore.getState().lastError).toBe('offline');
    expect(selectIsPro(useSubscriptionStore.getState())).toBe(true);
    expect(onPurchasesCustomerReady).not.toHaveBeenCalled();
    expect(await before.refreshCustomerInfo()).toBe(account);
    expect(useSubscriptionStore.getState().lastError).toBeNull();
    expect(onPurchasesCustomerReady).toHaveBeenCalledTimes(1);
  } finally {
    useSubscriptionStore.setState(before);
    warn.mockRestore();
  }
});

describe('release customer lookup', () => {
  const pro = { entitlements: { active: { daylight_pro: {} } } } as unknown as CustomerInfo;
  const free = { entitlements: { active: {} } } as unknown as CustomerInfo;
  const lookup = jest.mocked(Purchases.getCustomerInfo);
  const network = { code: RC.NETWORK_ERROR, message: 'unreachable', userInfo: { receipt: 'private' } };
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    Object.assign(globalThis, { __DEV__: false });
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    jest.mocked(isPurchasesConfigured).mockReturnValue(true);
    lookup.mockReset();
    useSubscriptionStore.setState({ customerInfo: null, lastError: null });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    useSubscriptionStore.setState({ customerInfo: null, lastError: null });
  });

  it('combines concurrent reads, backs off twice, and recovers without reporting a failure', async () => {
    lookup.mockRejectedValueOnce(network).mockRejectedValueOnce({ code: RC.UNKNOWN_BACKEND_ERROR })
      .mockResolvedValueOnce(pro);
    const { refreshCustomerInfo } = useSubscriptionStore.getState();
    const first = refreshCustomerInfo();
    expect(refreshCustomerInfo()).toBe(first);
    await jest.advanceTimersByTimeAsync(999);
    expect(lookup).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(3000);
    expect(lookup).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(1);
    expect(await first).toBe(pro);
    expect(lookup).toHaveBeenCalledTimes(3);
    expect(recordCrashlyticsError).not.toHaveBeenCalled();
    expect(onPurchasesCustomerReady).toHaveBeenCalledTimes(1);
    expect(selectIsPro(useSubscriptionStore.getState())).toBe(true);
  });

  it.each([false, true])('reports only the final failure and preserves prior access (prior Pro=%s)', async prior => {
    const state = useSubscriptionStore.getState();
    if (prior) state.applyCustomerInfo(pro);
    lookup.mockRejectedValue(network);
    const request = state.refreshCustomerInfo();
    await jest.advanceTimersByTimeAsync(4000);
    expect(await request).toBeNull();
    expect(lookup).toHaveBeenCalledTimes(3);
    expect(selectIsPro(useSubscriptionStore.getState())).toBe(prior);
    expect(recordCrashlyticsError).toHaveBeenCalledTimes(1);
    const name = prior ? 'RevenueCatCustomerRefresh' : 'RevenueCatCustomerLookup';
    expect(recordCrashlyticsError).toHaveBeenCalledWith(
      new Error(`${name} code=10 attempts=3`), name, { notifySlack: false },
    );
    lookup.mockResolvedValueOnce(free);
    expect(await state.refreshCustomerInfo()).toBe(free);
    expect(selectIsPro(useSubscriptionStore.getState())).toBe(false);
    expect(useSubscriptionStore.getState().lastError).toBeNull();
  });

  it('does not retry invalid credentials or grant access while unverified', async () => {
    lookup.mockRejectedValue({ code: RC.INVALID_CREDENTIALS_ERROR });
    await useSubscriptionStore.getState().refreshCustomerInfo();
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(selectIsPro(useSubscriptionStore.getState())).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('stops a delayed retry when a purchase or restore supplied fresh customer info', async () => {
    lookup.mockRejectedValue(network);
    const state = useSubscriptionStore.getState();
    const request = state.refreshCustomerInfo();
    await jest.advanceTimersByTimeAsync(100);
    state.applyCustomerInfo(pro);
    await jest.advanceTimersByTimeAsync(900);
    expect(await request).toBe(pro);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(recordCrashlyticsError).not.toHaveBeenCalled();
  });

  it('does not overwrite a newer entitlement with a late result', async () => {
    lookup.mockResolvedValueOnce(free);
    const state = useSubscriptionStore.getState();
    const request = state.refreshCustomerInfo();
    state.applyCustomerInfo(pro);
    expect(await request).toBe(pro);
    expect(selectIsPro(useSubscriptionStore.getState())).toBe(true);
  });
});
