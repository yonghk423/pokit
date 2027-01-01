import { AppState, Platform, Text } from 'react-native';
import Purchases from 'react-native-purchases';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { StoreProductContent } from './StoreProductContent';

jest.mock('@features/subscriptions/model/subscriptionStore', () => ({
  useSubscriptionStore: (read: (state: object) => unknown) => read({ isConfigured: true, isHydrated: true }),
}));
jest.mock('react-native-purchases', () => ({
  __esModule: true, PRODUCT_CATEGORY: { NON_SUBSCRIPTION: 'NON_SUBSCRIPTION' }, default: { getProducts: jest.fn() },
}));
jest.mock('@shared/lib/i18n', () => ({ t: (key: string) => key }));
const product = { identifier: 'daylight.item.film_rose', priceString: '₩500', price: 500, currencyCode: 'KRW',
  productType: 'NON_CONSUMABLE', productCategory: 'NON_SUBSCRIPTION' };
const card = (id: string, status?: string, access = 'paid') =>
  <StoreProductContent title={id} itemId={id} access={access} status={status}>
    <Text>preview</Text>
  </StoreProductContent>;
let tree: ReactTestRenderer;
const labels = () => tree.root.findAllByType(Text).map(node => node.props.children);
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const flush = async () => { await act(async () => { jest.advanceTimersByTime(25); }); };

it('shows title, preview, then the exact storefront price next to a coin and updates on return', async () => {
  const events = jest.spyOn(AppState, 'addEventListener');
  jest.mocked(Purchases.getProducts).mockResolvedValueOnce([product as never])
    .mockResolvedValueOnce([{ ...product, currencyCode: 'USD', price: 0.29, priceString: '$0.29' } as never]);
  act(() => { tree = create(card('film-rose')); });
  await flush();
  expect(labels()).toEqual(['film-rose', 'preview', '₩500']);
  expect(tree.root.findByProps({ testID: 'store-price-film-rose' }).findByProps({ testID: 'store-coin' })).toBeTruthy();
  const onChange = events.mock.calls.find(([event]) => event === 'change')![1];
  act(() => onChange('active'));
  await flush();
  expect(labels()).toEqual(['film-rose', 'preview', '$0.29']);
});
it('batches visible SKUs, deduplicates and never prices free or owned items', async () => {
  jest.mocked(Purchases.getProducts).mockResolvedValueOnce([product as never]);
  act(() => { tree = create(<>{card('film-rose')}{card('film-rose')}{card('film-noir')}
    {card('pack-poster-collection', undefined, '무료')}{card('film-old', '보유 중')}</>); });
  await flush();
  expect(Purchases.getProducts).toHaveBeenCalledTimes(1);
  expect(Purchases.getProducts).toHaveBeenCalledWith(['daylight.item.film_rose', 'daylight.item.film_noir'], 'NON_SUBSCRIPTION');
  expect(labels().filter(value => value === '₩500')).toHaveLength(2);
  expect(labels()).toEqual(expect.arrayContaining(['item.checkPrice', '무료', '보유 중']));
});
it.each([{ price: 1100 }, { priceString: ' ' }, { productType: 'CONSUMABLE' }, { identifier: 'monthly' }])(
  'never estimates a price when store data is invalid %j', async override => {
    jest.mocked(Purchases.getProducts).mockResolvedValueOnce([{ ...product, ...override } as never]);
    act(() => { tree = create(card('film-rose')); });
    await flush();
    expect(labels()).toEqual(['film-rose', 'preview', 'item.checkPrice']);
  });
