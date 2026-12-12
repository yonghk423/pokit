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
});
