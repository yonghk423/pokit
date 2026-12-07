import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

const logos = {
  apple: require('../../../assets/header-icons/calendar-provider-apple.webp'),
  google: require('../../../assets/header-icons/calendar-provider-google.webp'),
};

export function CalendarProviderIcon({ provider, tintColor }: {
  provider: keyof typeof logos;
  tintColor?: string;
}) {
  return <View style={styles.slot}>
    <Image source={logos[provider]} style={styles.logo} contentFit="contain" tintColor={tintColor} accessible={false} />
  </View>;
}

const styles = StyleSheet.create({
  slot: { width: 32, alignItems: 'center' },
  logo: { width: 22, height: 22 },
});
