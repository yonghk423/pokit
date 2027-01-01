import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { NativeSettingsBanner } from './NativeSettingsBanner';

const mockInitialize = jest.fn();
const mockConsent = jest.fn();
jest.mock('react-native-google-mobile-ads', () => ({
  __esModule: true, default: () => ({ initialize: mockInitialize }),
  AdsConsent: { gatherConsent: () => mockConsent() },
  AdsConsentPrivacyOptionsRequirementStatus: { REQUIRED: 'REQUIRED' },
  BannerAd: 'AdBanner', BannerAdSize: { BANNER: 'BANNER' }, TestIds: { BANNER: 'test-only' },
}));
it('requests only a test banner in development after consent', async () => {
  mockConsent.mockResolvedValue({ canRequestAds: true });
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<NativeSettingsBanner unitId="live" />); });
  expect(mockInitialize).toHaveBeenCalledTimes(1);
  const banner = tree.root.findByType('AdBanner' as never);
  expect(banner.props.unitId).toBe('test-only');
  expect(banner.props.requestOptions.requestNonPersonalizedAdsOnly).toBe(true);
  act(() => banner.props.onAdFailedToLoad());
  expect(tree.toJSON()).toBeNull();
  act(() => tree.unmount());
});
