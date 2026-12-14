import { View } from 'react-native';
import { CafeArtwork, cafePaper } from './CafeArtwork';
import { IllustrationCalendarThumbnailOverlay } from './IllustrationCalendarThumbnailOverlay';

const source = require('../../../../assets/illustration-store-previews/daylight-cafe.webp');

export function CafeCalendarPreview({ width, height, month }: { width: number; height: number; month: Date }) {
  const calendarHeight = height * 0.5;
  return <View testID="cafe-preview" style={{ width, height, backgroundColor: cafePaper, overflow: 'hidden' }}>
    <CafeArtwork source={source} width={width} height={height * 0.06} lamps />
    <View style={{ width, height: calendarHeight, overflow: 'hidden' }}>
      <IllustrationCalendarThumbnailOverlay themeId="daylight-cafe" month={month} width={width} height={calendarHeight} />
    </View>
    <CafeArtwork source={source} width={width} height={height * 0.44} />
  </View>;
}
