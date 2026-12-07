import { diaryItemSize } from '../model/diaryItemSize';
import { DiaryItemImage } from './DiaryItemImage';
import { View, StyleSheet, type ImageStyle } from 'react-native';
import { useDiaryTheme, type ThemeSlot } from '../model/diaryTheme';
export function ProDiaryDecoration({slot, style}: {slot: ThemeSlot; style: ImageStyle}) {
  const item = useDiaryTheme(slot);
  if (!item) return null;
  return <View accessible={false} pointerEvents="none" style={StyleSheet.absoluteFill}>
    <DiaryItemImage source={item.source} contentFit="contain" style={[{ position: 'absolute' }, style]} />
  </View>;
}
export function PhotoDecorations() {
  return <>
    <ProDiaryDecoration slot="corner" style={{ top: 0, left: 0, ...diaryItemSize.corner }} />
    <ProDiaryDecoration slot="pin" style={{ top: 0, left: '42%', ...diaryItemSize.pin }} />
    <ProDiaryDecoration slot="charm" style={{ bottom: 0, right: 0, ...diaryItemSize.charm }} />
  </>;
}
