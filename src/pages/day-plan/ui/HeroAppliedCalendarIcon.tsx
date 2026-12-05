import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { resolveAppFontFamily, useEffectiveAppFontId } from '@shared/lib/ui-font';

/** Lettering fits inside the existing 44pt touch target, even on narrow phones. */
export const HeroAppliedCalendarIcon = memo(function HeroAppliedCalendarIcon() {
  const fontId = useEffectiveAppFontId();
  const fontFamily = resolveAppFontFamily(fontId, '400');
  return <View pointerEvents="none" accessible={false} style={styles.root}>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} allowFontScaling={false} style={[styles.label, { fontFamily, fontWeight: '400' }]}>CALENDAR</Text>
    <Svg testID="calendar-return-arrow" width={20} height={8} viewBox="0 0 20 8" style={styles.arrow}>
      <Path
        d="M1.2 3.4C2.5 2.5 3.8 1.3 5.1.6c.6-.3 1.1.2.7.7L3.5 3.3c4.4-.3 12.5-.2 15.4.7.5.2.4.5 0 .5-4.9.4-10.9.3-15.4.1l2.2 1.9c.4.4 0 1-.5.8C3.7 6.5 2.5 5.6 1.2 4.5c-.5-.4-.5-.8 0-1.1Z"
        fill="#393C34"
      />
    </Svg>
  </View>;
});

const styles = StyleSheet.create({
  root: { width: 44, maxWidth: '100%', height: 32, justifyContent: 'center', alignItems: 'center' },
  // The parent button supplies the localized accessibility label. Treat this as
  // an icon: use the selected family without app or system font-size scaling.
  label: { width: '100%', color: '#393C34', fontSize: 8.5, lineHeight: 12, letterSpacing: 0.25, textAlign: 'center', flexShrink: 1 },
  arrow: { marginTop: 3 },
});
