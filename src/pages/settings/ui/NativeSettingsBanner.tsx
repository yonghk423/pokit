import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import mobileAds, {
  AdsConsent, AdsConsentPrivacyOptionsRequirementStatus, BannerAd, BannerAdSize, TestIds,
} from 'react-native-google-mobile-ads';

async function prepareAds() {
  const info = await AdsConsent.gatherConsent();
  if (info.canRequestAds) await mobileAds().initialize();
  return info;
}

let preparation: ReturnType<typeof prepareAds> | undefined;

export function NativeSettingsBanner({ unitId }: { unitId?: string }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof prepareAds>>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    preparation ??= prepareAds();
    preparation.then(result => { if (live) setInfo(result); }).catch(() => { preparation = undefined; });
    return () => { live = false; };
  }, []);
  const privacy = info?.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
  const show = info?.canRequestAds && !failed;
  if (!show && !privacy) return null;
  return <View style={{ alignItems: 'center', paddingVertical: 24, gap: 12 }}>
    {show && <BannerAd unitId={(__DEV__ || process.env.EXPO_PUBLIC_DOWNLOAD_ENVIRONMENT === 'Sandbox') ? TestIds.BANNER : unitId!}
      size={BannerAdSize.BANNER} requestOptions={{ requestNonPersonalizedAdsOnly: true }}
      onAdFailedToLoad={() => setFailed(true)} />}
    {privacy && <Pressable accessibilityRole="button" onPress={async () => {
      try {
        const next = await AdsConsent.showPrivacyOptionsForm();
        if (next.canRequestAds) await mobileAds().initialize();
        preparation = Promise.resolve(next);
        setInfo(next);
      } catch { setFailed(true); }
    }}><Text style={{ color: '#67877D', padding: 12 }}>광고 개인정보 설정</Text></Pressable>}
  </View>;
}
