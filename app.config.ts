import googleOAuth from './src/shared/config/googleOAuth.json';
import type { ConfigContext, ExpoConfig } from 'expo/config';
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || googleOAuth.iosClientId;
  return {
    ...config,
    name: config.name ?? 'Daylight',
    slug: config.slug ?? 'pokit',
    plugins: [
      ...(config.plugins ?? []),
      ...(iosClientId ? [[ '@react-native-google-signin/google-signin', { iosUrlScheme: iosClientId.split('.').reverse().join('.') } ] as [string, Record<string, string>]] : []),
    ],
  };
};
