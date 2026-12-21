import { View } from 'react-native';
import { Image } from 'expo-image';
import { WINTER_CAFE, winterCafeColors } from '../model/winterCafe';
import { CafeArtwork, cafePaper } from './CafeArtwork';
import { IllustrationCalendarThumbnailOverlay } from './IllustrationCalendarThumbnailOverlay';

const source = require('../../../../assets/illustration-store-previews/daylight-cafe.webp');
const winterSource = require('../../../../assets/illustration-store-previews/daylight-cafe-winter.webp');

export function CafeCalendarPreview({ width, height, month, winter }: { width: number; height: number; month: Date; winter?: boolean }) {
  if (winter) {
    return <View testID="winter-cafe-preview" style={{ width, height, backgroundColor: winterCafeColors.paper, overflow: 'hidden' }}>
      <Image testID="winter-cafe-preview-image" source={winterSource} contentFit="fill" style={{ width, height }} />
      <View style={{ position: 'absolute', top: height * .125, width, height: height * .39 }}>
        <IllustrationCalendarThumbnailOverlay themeId={WINTER_CAFE} month={month} width={width} height={height * .39} />
      </View>
    </View>;
  }
  const calendarHeight = height * 0.5;
  return <View testID="cafe-preview" style={{ width, height, backgroundColor: cafePaper, overflow: 'hidden' }}>
    <CafeArtwork source={source} width={width} height={height * 0.06} lamps />
    <View style={{ width, height: calendarHeight, overflow: 'hidden' }}>
      <IllustrationCalendarThumbnailOverlay themeId="daylight-cafe" month={month} width={width} height={calendarHeight} />
    </View>
    <CafeArtwork source={source} width={width} height={height * 0.44} />
  </View>;
}
