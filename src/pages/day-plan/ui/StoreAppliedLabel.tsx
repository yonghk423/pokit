import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { ThemedText } from '@shared/ui/themed-text';

export function StoreAppliedLabel({ ink, style }: { ink: string; style?: StyleProp<TextStyle> }) {
  return <View style={styles.label}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg accessible={false} width="100%" height="100%" viewBox="0 0 80 24" preserveAspectRatio="none">
        <Path d="M72 6C62 0 26 1 12 5C1 8 0 15 8 19C21 25 60 24 73 18C81 14 80 8 68 5" fill="none" stroke={ink} strokeWidth={1.15} strokeLinecap="round" opacity={0.85} />
      </Svg>
    </View>
    <ThemedText numberOfLines={1} style={[style, { color: ink }]}>{translateUiText('적용 중')}</ThemedText>
  </View>;
}

const styles = StyleSheet.create({
  label: { alignSelf: 'center', paddingHorizontal: 7, paddingVertical: 2 },
});
