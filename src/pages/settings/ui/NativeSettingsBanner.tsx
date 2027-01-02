import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import mobileAds, {
  AdsConsent, AdsConsentPrivacyOptionsRequirementStatus, BannerAd, BannerAdSize, TestIds,
} from 'react-native-google-mobile-ads';

import { useTranslation } from '@shared/lib/i18n/hooks/useTranslation';

type Consent = Awaited<ReturnType<typeof AdsConsent.gatherConsent>>;

// UMP determines which regional choices apply. Keep the privacy entry point
// available even when the ad SDK cannot initialize or a banner fails to load.
async function prepareAds(consent: Promise<Consent>) {
  const info = await consent;
  if (info.canRequestAds) {
    try {
      await mobileAds().initialize();
    } catch {
      return { ...info, canRequestAds: false };
    }
  }
  return info;
}

let preparation: ReturnType<typeof prepareAds> | undefined;

export function NativeSettingsBanner({ unitId }: { unitId?: string }) {
  const { t } = useTranslation();
  const [info, setInfo] = useState<Consent>();
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let live = true;
    const current = preparation ??= prepareAds(AdsConsent.gatherConsent());
    current.then(result => {
      if (live) setInfo(result);
    }).catch(() => {
      if (preparation === current) preparation = undefined;
    });
    return () => { live = false; };
  }, []);

  const privacy = info?.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
  const show = info?.canRequestAds && !failed && !editing;
  if (!show && !privacy) return null;

  async function editPrivacy() {
    setEditing(true);
    try {
      // A fresh ad request must use the updated consent and opt-out signals.
      preparation = prepareAds(AdsConsent.showPrivacyOptionsForm());
      setInfo(await preparation);
      setFailed(false);
    } catch {
      preparation = undefined;
      setFailed(true);
      Alert.alert(t('settings.adPrivacy'), t('settings.adPrivacyError'));
    } finally {
      setEditing(false);
    }
  }

  return (
    <View style={{ alignItems: 'center', paddingVertical: 24, gap: 12 }}>
      {show && (
        <BannerAd
          unitId={(__DEV__ || process.env.EXPO_PUBLIC_DOWNLOAD_ENVIRONMENT === 'Sandbox') ? TestIds.BANNER : unitId!}
          size={BannerAdSize.BANNER}
          requestOptions={{ requestNonPersonalizedAdsOnly: true }}
          onAdFailedToLoad={() => setFailed(true)}
        />
      )}
      {privacy && (
        <Pressable accessibilityRole="button" disabled={editing} onPress={editPrivacy} hitSlop={10}>
          <Text style={{ color: '#67877D', padding: 12 }}>{t('settings.adPrivacy')}</Text>
        </Pressable>
      )}
    </View>
  );
}
