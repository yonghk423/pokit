import { Redirect, useLocalSearchParams } from 'expo-router';
import { Platform } from 'react-native';
import { StorageItemsPage } from '../src/pages/settings/ui/StorageItemsPage';

export default function StorageItemsRoute() {
  const { category: requested } = useLocalSearchParams<{ category?: string }>();
  const category = requested === 'props' ? 'diary' : requested;
  if (Platform.OS === 'web' || (category !== 'photos' && category !== 'calendars' &&
    category !== 'illustrationCalendars' && category !== 'diary')) {
    return <Redirect href="/storage-settings" />;
  }
  return <StorageItemsPage key={category} category={category} />;
}
