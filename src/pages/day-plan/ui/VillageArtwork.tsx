import { memo } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, View, type ViewStyle } from 'react-native';

const art = {
  lamps: require('../../../../assets/basic-cream-village/lamps.webp'),
  street: require('../../../../assets/basic-cream-village/street-postcard.webp'),
  crate: require('../../../../assets/basic-cream-village/book-crate.webp'),
};

/** Both image dimensions must be explicit so bundled artwork never uses its intrinsic layout size. */
export function VillageArtwork({ part, frame }: { part: keyof typeof art; frame: ViewStyle }) {
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    testID={`village-art-${part}`} style={[frame, styles.layer]}>
    <Image accessible={false} source={art[part]} contentFit="contain" contentPosition={part === 'street' ? 'bottom' : 'center'}
      transition={0} style={styles.image} />
  </View>;
}

/** Keep both decorations inside the space between the buttons and weather. */
export function VillageLamps() {
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={styles.lampStrip}>
    <VillageArtwork part="lamps" frame={{ left: 0, right: '21%', top: 3, height: 38 }} />
    <View testID="village-art-cloud" style={styles.cloud}>
      <Image source={art.lamps} accessible={false} transition={0} contentFit="fill" style={styles.cloudSource} />
    </View>
  </View>;
}

/** Calendar paper coordinates only. Changing the planner range never remounts or resizes this layer. */
export const VillageStreetBackground = memo(function VillageStreetBackground({ width, height }: { width: number; height: number }) {
  const streetWidth = Math.max(0, Math.min(width - 32, 440, height * 0.2 * 915 / 268));
  return <VillageArtwork part="street" frame={{
    width: streetWidth, height: streetWidth * 268 / 915, left: (width - streetWidth) / 2,
    bottom: Math.min(52, height * 0.12),
  }} />;
});

const styles = StyleSheet.create({
  layer: { position: 'absolute', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  lampStrip: { position: 'absolute', left: 0, right: 0, top: 0, height: 44, maxWidth: 274, overflow: 'hidden' },
  cloud: { position: 'absolute', right: 0, top: 10, width: '16%', maxWidth: 34, aspectRatio: 66 / 22, overflow: 'hidden' },
  // Reuse the small cloud at (430, 4), 66 × 22 in the 678 × 100 lamp illustration.
  cloudSource: {
    position: 'absolute', left: `${-430 / 66 * 100}%`, top: `${-4 / 22 * 100}%`,
    width: `${678 / 66 * 100}%`, height: `${100 / 22 * 100}%`,
  },
});
