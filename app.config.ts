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
    plugins: [
      ...(config.plugins ?? []),
      ['@react-native-google-signin/google-signin', { iosUrlScheme: iosClientId.split('.').reverse().join('.') }],
    ],
  };
};
