import { Alert, Platform } from 'react-native';
import Purchases from 'react-native-purchases';
import { hasRestorablePurchases, ownsItem, unlockItem } from './itemPurchase';
import { calendarItem, downloadItem, itemProduct } from '../../../../supabase/functions/_shared/itemProduct';

const mockState = {
  isConfigured: true, isHydrated: true, customerInfo: { entitlements: { active: {} } },
  refreshItemProducts: jest.fn(), itemProducts: null as Set<string> | null,
  refreshCustomerInfo: jest.fn(async () => ({})), applyCustomerInfo: jest.fn(info => { mockState.customerInfo = info; }),
};
jest.mock('./subscriptionDiagnostics', () => ({ reportSubscriptionIssue: jest.fn() }));
jest.mock('../model/subscriptionStore', () => ({
  useSubscriptionStore: { getState: () => mockState },
}));
jest.mock('react-native-purchases', () => ({
  __esModule: true, PRODUCT_CATEGORY: { NON_SUBSCRIPTION: 'NON_SUBSCRIPTION' },
  default: { getProducts: jest.fn(), purchaseStoreProduct: jest.fn() },
}));
const product = { title: 'Rose', identifier: itemProduct('film-rose'), price: 500, currencyCode: 'KRW',
  priceString: '₩500', productCategory: 'NON_SUBSCRIPTION', productType: 'NON_CONSUMABLE' };
beforeEach(() => {
  jest.clearAllMocks();
  mockState.itemProducts = null;
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  mockState.customerInfo = { entitlements: { active: {} } };
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.[1]?.onPress?.());
});
afterEach(() => { jest.restoreAllMocks(); });
it.each(['monthly', 'yearly', 'lifetime'])('does not unlock any item from %s', async productIdentifier => {
  mockState.customerInfo = { entitlements: { active: { daylight_pro: { productIdentifier, isActive: true } } } };
  expect(ownsItem(mockState as never, 'film-rose')).toBe(false);
  expect(hasRestorablePurchases(mockState as never)).toBe(false);
  mockState.itemProducts = new Set([productIdentifier]);
  expect(hasRestorablePurchases(mockState as never)).toBe(false);
  jest.mocked(Purchases.getProducts).mockResolvedValue([product as never]);
  jest.mocked(Alert.alert).mockImplementationOnce((_t, _m, buttons) => buttons?.[0].onPress?.());
  expect(await unlockItem('film-rose')).toBe(false);
  expect(Alert.alert).toHaveBeenCalledWith('Rose', expect.stringContaining('₩500'), expect.any(Array));
});
it('reopens the same purchased item without requesting a price or another payment', async () => {
  mockState.itemProducts = new Set([product.identifier]);
  for (let i = 0; i < 10; i++) expect(await unlockItem('film-rose')).toBe(true);
  expect(Purchases.getProducts).not.toHaveBeenCalled();
  expect(Purchases.purchaseStoreProduct).not.toHaveBeenCalled();
  expect(Alert.alert).not.toHaveBeenCalled();
});
it('buys once and unlocks only the matching item', async () => {
  const sku = product.identifier;
  jest.mocked(Purchases.getProducts).mockResolvedValue([product as never]);
  jest.mocked(Purchases.purchaseStoreProduct).mockResolvedValue({
    customerInfo: { entitlements: { active: { [sku]: { productIdentifier: sku } } } },
  } as never);
  expect(await unlockItem('film-rose')).toBe(true);
  expect(await unlockItem('film-rose')).toBe(true);
  expect(Purchases.purchaseStoreProduct).toHaveBeenCalledTimes(1);
  expect(ownsItem(mockState as never, 'film-noir')).toBe(false);
});
it('resolves the purchase from StoreKit when RevenueCat has no mapped item entitlement', async () => {
  mockState.itemProducts = new Set();
  jest.mocked(Purchases.getProducts).mockResolvedValue([product as never]);
  jest.mocked(Purchases.purchaseStoreProduct).mockResolvedValue({
    customerInfo: { entitlements: { active: {} } },
  } as never);
  mockState.refreshItemProducts.mockImplementationOnce(async () => {
    mockState.itemProducts = new Set([product.identifier]);
  });
  expect(await unlockItem('film-rose')).toBe(true);
  expect(mockState.refreshItemProducts).toHaveBeenCalledTimes(1);
  expect(hasRestorablePurchases(mockState as never)).toBe(true);
  expect(ownsItem(mockState as never, 'film-noir')).toBe(false);
  expect(await unlockItem('film-rose')).toBe(true);
  expect(Purchases.purchaseStoreProduct).toHaveBeenCalledTimes(1);
});
it('does not unlock a pending transaction until the matching StoreKit item appears', async () => {
  mockState.itemProducts = new Set();
  jest.mocked(Purchases.getProducts).mockResolvedValue([product as never]);
  jest.mocked(Purchases.purchaseStoreProduct).mockResolvedValue({
    customerInfo: { entitlements: { active: {} }, allPurchasedProductIdentifiers: [product.identifier] },
  } as never);
  expect(await unlockItem('film-rose')).toBe(false);
  expect(hasRestorablePurchases(mockState as never)).toBe(false);
  expect(ownsItem(mockState as never, 'film-rose')).toBe(false);
});
it.each([{ price: 1100 }, { productType: 'CONSUMABLE' }, { identifier: 'monthly' }])('rejects invalid store data %j', async override => {
  jest.mocked(Purchases.getProducts).mockResolvedValue([{ ...product, ...override } as never]);
  expect(await unlockItem('film-rose')).toBe(false);
  expect(Purchases.purchaseStoreProduct).not.toHaveBeenCalled();
});
it.each(['season-spring','season-summer','season-autumn','season-winter'])('maps %s artwork and design to one SKU', pack => {
  expect(downloadItem('calendar-theme', { themeId: pack + '-01-art', id: 'other' })).toBe('pack-' + pack);
  expect(calendarItem(pack + '-01')).toBe('pack-' + pack);
});

it('matches App Store identifiers for individual calendars and seasonal packs', () => {
  expect(itemProduct('daylight-cafe')).toBe('daylight.item.daylight_cafe');
  expect(itemProduct('daylight-cafe-winter')).toBe('daylight.item.daylight_cafe_winter');
  expect(itemProduct(calendarItem('season-winter-01-snow-walk'))).toBe('daylight.item.pack_season_winter');
  expect(calendarItem('poster-collection-01')).not.toMatch(/^pack-/);
});
it('recognizes verified StoreKit items without granting other content or relying on a past purchase', async () => {
  const sku = product.identifier;
  mockState.itemProducts = new Set([sku]);
  expect(hasRestorablePurchases(mockState as never)).toBe(true);
  expect(await unlockItem('film-rose')).toBe(true);
  expect(Purchases.getProducts).not.toHaveBeenCalled();
  expect(ownsItem(mockState as never, 'film-noir')).toBe(false);
  mockState.customerInfo = { entitlements: { active: { [sku]: { productIdentifier: sku } } } };
  mockState.itemProducts = new Set();
  expect(ownsItem(mockState as never, 'film-rose')).toBe(false);
  expect(hasRestorablePurchases(mockState as never)).toBe(false);
});
it('confirms the actual storefront amount and allows cancellation before payment', async () => {
  jest.mocked(Purchases.getProducts).mockResolvedValue([{ ...product, currencyCode: 'USD', price: 0.49, priceString: '$0.49' } as never]);
  jest.mocked(Alert.alert).mockImplementationOnce((_t, _m, buttons) => buttons?.[0].onPress?.());
  expect(await unlockItem('film-rose')).toBe(false);
  expect(Alert.alert).toHaveBeenCalledWith(product.title, expect.stringContaining('$0.49'), expect.any(Array));
  expect(Purchases.purchaseStoreProduct).not.toHaveBeenCalled();
});
it('leaves the item locked without a failure alert when the store sheet is cancelled', async () => {
  mockState.itemProducts = new Set();
  jest.mocked(Purchases.getProducts).mockResolvedValueOnce([product as never]);
  jest.mocked(Purchases.purchaseStoreProduct).mockRejectedValueOnce({ userCancelled: true });
  expect(await unlockItem('film-rose')).toBe(false);
  expect(Purchases.purchaseStoreProduct).toHaveBeenCalledWith(product);
  expect(Alert.alert).toHaveBeenCalledTimes(1);
  expect(mockState.applyCustomerInfo).not.toHaveBeenCalled();
  expect(hasRestorablePurchases(mockState as never)).toBe(false);
  expect(ownsItem(mockState as never, 'film-rose')).toBe(false);
});
