import { Image, View } from 'react-native';
import { CALENDAR_ARTWORK_LAYOUTS } from '../lib/illustrationCalendarLayouts';

const [sourceWidth, sourceHeight] = CALENDAR_ARTWORK_LAYOUTS['daylight-cafe'].size;
export const cafePaper = '#FCF6EF';

// The installed v1 WebP contains both illustrations. Clip the original pixels
// separately so the live calendar can sit between them without a new download.
export function CafeArtwork({ source, width, height, lamps = false }: {
  source: number | { uri: string }; width: number; height: number; lamps?: boolean;
}) {
  // Café ink spans x=81..731 and y=124..777 in the 830px original.
  // Trim only blank paper and fit both axes with one scale.
  const [left, top, cropWidth, cropHeight] = lamps
    ? [0, 0, sourceWidth, 90]
    : [81, 120, 651, 662];
  const scale = Math.min(width / cropWidth, height / cropHeight);
  if (scale <= 0) return null;
  return <View testID={lamps ? 'cafe-lamps' : 'cafe-scene'} pointerEvents="none"
    style={{ width: cropWidth * scale, height: cropHeight * scale, overflow: 'hidden', alignSelf: 'center' }}>
    <Image accessible={false} source={source} resizeMode="contain"
      style={{ position: 'absolute', left: -left * scale, top: -top * scale,
        width: sourceWidth * scale, height: sourceHeight * scale }} />
  </View>;
}
