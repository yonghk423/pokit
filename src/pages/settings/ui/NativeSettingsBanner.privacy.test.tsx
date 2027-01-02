import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useAppLocaleStore } from '@shared/lib/i18n/model/localeStore';
import { NativeSettingsBanner } from './NativeSettingsBanner';

const mockInitialize = jest.fn();
const mockConsent = jest.fn();
const mockOptions = jest.fn();
jest.mock('react-native-google-mobile-ads', () => ({
  __esModule: true,
  default: () => ({ initialize: mockInitialize }),
  AdsConsent: {
    gatherConsent: () => mockConsent(),
    showPrivacyOptionsForm: () => mockOptions(),
  },
  AdsConsentPrivacyOptionsRequirementStatus: { REQUIRED: 'REQUIRED' },
  BannerAd: 'AdBanner', BannerAdSize: { BANNER: 'BANNER' }, TestIds: { BANNER: 'test-only' },
}));

it('honors regional privacy choices, including after a failed load and a subsequent withdrawal', async () => {
  const blocked = { privacyOptionsRequirementStatus: 'REQUIRED', canRequestAds: false };
  const allowed = { ...blocked, canRequestAds: true };
  mockConsent.mockResolvedValue(blocked);
  mockOptions.mockResolvedValueOnce(allowed).mockResolvedValueOnce(allowed).mockResolvedValueOnce(blocked);
  let tree!: ReactTestRenderer;
  const banners = () => tree.root.findAllByType('AdBanner' as never);
  const edit = () => act(async () => {
    const button = tree.root.findAllByProps({ accessibilityRole: 'button' }).find(node => node.props.onPress);
    expect(button).toBeDefined();
    await button!.props.onPress();
  });
  const { locale, setLocale } = useAppLocaleStore.getState();
  try {
    await act(async () => { tree = create(<NativeSettingsBanner unitId="live" />); });
    expect(mockInitialize).not.toHaveBeenCalled();
    expect(banners()).toHaveLength(0);
    for (const [language, label] of [
      ['ko', '광고 개인정보 설정'], ['en', 'Ad privacy settings'],
      ['ja', '広告のプライバシー設定'], ['zh-TW', '廣告隱私權設定'],
    ] as const) {
      act(() => { setLocale(language); });
      expect(JSON.stringify(tree.toJSON())).toContain(label);
    }
    await edit();
    expect(banners()[0].props.requestOptions.requestNonPersonalizedAdsOnly).toBe(true);
    act(() => banners()[0].props.onAdFailedToLoad());
    expect(banners()).toHaveLength(0);
    await edit();
    expect(banners()[0].props.unitId).toBe('test-only');
    await edit();
    expect(banners()).toHaveLength(0);
    expect(mockOptions).toHaveBeenCalledTimes(3);
    expect(mockInitialize).toHaveBeenCalledTimes(2);
    act(() => tree.unmount());
    await act(async () => { tree = create(<NativeSettingsBanner unitId="live" />); });
    expect(banners()).toHaveLength(0);
    expect(mockConsent).toHaveBeenCalledTimes(1);
  } finally {
    act(() => { tree?.unmount(); setLocale(locale); });
  }
});
