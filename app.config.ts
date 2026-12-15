import googleOAuth from './src/shared/config/googleOAuth.json';
import type { ConfigContext, ExpoConfig } from 'expo/config';
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosClientId = googleOAuth.iosClientId;
  return {
    ...config,
    name: config.name ?? 'Daylight',
    slug: config.slug ?? 'pokit',
    ios: {
      ...config.ios,
      infoPlist: { ...config.ios?.infoPlist, GIDClientID: iosClientId },
    },
    android: {
      ...config.android,
      adaptiveIcon: { ...config.android?.adaptiveIcon, foregroundImage: config.icon },
    },
    plugins: [
      ...(config.plugins ?? []),
      ['expo-notifications', { icon: config.icon, color: '#000000', defaultChannel: 'default' }],
      ['@react-native-google-signin/google-signin', { iosUrlScheme: iosClientId.split('.').reverse().join('.') }],
    ],
  };
};
