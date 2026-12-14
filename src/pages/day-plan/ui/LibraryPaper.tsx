import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const paper = require('../../../../assets/textures/library-review-paper.webp');

export function LibraryPaper({ punched = false }: { punched?: boolean }) {
  return punched
    ? <Image source={paper} style={StyleSheet.absoluteFill} contentFit="fill" accessible={false} pointerEvents="none" />
    : <View pointerEvents="none" style={styles.crop}>
        <Image source={paper} style={styles.texture} contentFit="cover" accessible={false} />
      </View>;
}

// Keep the top quarter (holes and tape) at its natural height even in a six-week month.
export function CalendarSheet() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.top}>
        <Image source={paper} style={styles.binding} contentFit="fill" accessible={false} />
      </View>
      <View style={styles.body}>
        <Image source={paper} style={styles.lowerSheet} contentFit="fill" accessible={false} />
      </View>
    </View>
  );
}

export function MarkerStroke({ onDark = false }: { onDark?: boolean }) {
  return (
    <View style={styles.highlight} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 100 10" preserveAspectRatio="none">
        <Path d="M1 3 Q38 0 99 2 L100 9 Q63 7 0 10 Z" fill="#A8C99D" fillOpacity={onDark ? 0.28 : 0.65} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { height: 64, overflow: 'hidden' },
  binding: { width: '100%', height: '400%' },
  body: { flex: 1, overflow: 'hidden' },
  lowerSheet: { ...StyleSheet.absoluteFill, top: '-33.333%' },
  // Show only the unprinted middle when tinting a paper slip or a button.
  crop: { ...StyleSheet.absoluteFill, overflow: 'hidden', borderRadius: 4, mixBlendMode: 'multiply' },
  texture: { position: 'absolute', left: '-6%', right: '-6%', top: '-50%', bottom: '-30%' },
  highlight: { position: 'absolute', left: -4, right: -4, bottom: 3, height: 8 },
});
