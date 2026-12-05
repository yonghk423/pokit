import { Redirect } from 'expo-router';
import { Platform } from 'react-native';
import { StorageSettingsPage } from '../src/pages/settings/ui/StorageSettingsPage';

export default function StorageSettingsRoute() {
  return Platform.OS === 'web' ? <Redirect href="/settings" /> : <StorageSettingsPage />;
}
