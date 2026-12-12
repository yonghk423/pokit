import { Redirect } from 'expo-router';
import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import { NativeTabContent } from '@shared/ui/native-tab-content';
import { HeroDiaryHistoryPage } from '../../src/pages/day-plan/ui/HeroDiaryHistoryPage';

export default function HistoryTabScreen() {
  if (!FEATURE_FLAGS.archiveTab) return <Redirect href="/(tabs)" />;
  return <NativeTabContent chromeColor="transparent"><HeroDiaryHistoryPage /></NativeTabContent>;
}
