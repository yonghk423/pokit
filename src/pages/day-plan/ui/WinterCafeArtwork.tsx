import { Image } from 'expo-image';
import { View } from 'react-native';
import { CALENDAR_ARTWORK_LAYOUTS } from '../lib/illustrationCalendarLayouts';
import { WINTER_CAFE } from '../model/winterCafe';

const [sourceWidth, sourceHeight] = CALENDAR_ARTWORK_LAYOUTS[WINTER_CAFE].size;

// Fit the lamps and the seated couple independently. Only the empty wall
// between them needs to change height on different portrait displays.
export function WinterCafeArtwork({ uri, width, height, bottomInset }: {
  uri: string; width: number; height: number; bottomInset: number;
}) {
  const scale = Math.min(width / sourceWidth, height / 1740);
  const floor = Math.max(224 * scale, Math.min(bottomInset, height * .13));
  const sceneTop = height - floor - 935 * scale;
  const lamps = 349 * scale;
  function slice(start: number, end: number, top: number, size: number) {
    const yScale = size / (end - start);
    return <View style={{ position: 'absolute', top, width, height: size, overflow: 'hidden' }}>
      <Image accessible={false} source={{ uri }} contentFit="fill" transition={0} cachePolicy="memory"
        style={{ position: 'absolute', width, height: sourceHeight * yScale, top: -start * yScale }} />
    </View>;
  }
  return <View testID="winter-cafe-artwork" pointerEvents="none" style={{ position: 'absolute', width, height }}>
    {slice(0, 349, 0, lamps)}
    {slice(349, 737, lamps, sceneTop - lamps)}
    {slice(737, 1672, sceneTop, 935 * scale)}
    {slice(1672, sourceHeight, height - floor, floor)}
  </View>;
}
