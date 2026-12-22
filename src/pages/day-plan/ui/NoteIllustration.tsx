import { Image } from 'expo-image';
import { Image as InlineImage, View } from 'react-native';
import { FilterImage } from 'react-native-svg/filter-image';
import { noteColorStyles, noteIllustrationInsets } from '../lib/noteIllustrationStyle';
import { noteSources, useRecentIllustration } from '../model/noteIllustrations';

export function NoteIllustration({ id, size = 28, inlineSource }: {
  id: string; size?: number; inlineSource?: number;
}) {
  const insets = noteIllustrationInsets.get(id.startsWith('color:') ? id.slice(6) : id);
  const top = insets ? size * insets[0] / 100 : 0;
  const { scale, saturation } = noteColorStyles.get(id) ?? {};
  const style = { width: size, height: size, top: -top, transform: scale ? [{ scale }] : undefined };
  const source = inlineSource ?? noteSources[id];
  let image;
  if (saturation) {
    image = <FilterImage source={source} resizeMode="contain" style={style}
      filters={[{ name: 'feColorMatrix', type: 'saturate', values: [saturation] }]} />;
  } else {
    image = inlineSource !== undefined
      ? <InlineImage source={source} style={style} />
      : <Image source={source} contentFit="contain" style={style} />;
  }
  if (!insets) return image;
  return <View style={{ width: size, height: size }}>
    <View style={{ position: 'absolute', left: 0, right: 0, top, bottom: size * insets[1] / 100, overflow: 'hidden' }}>
      {image}
    </View>
  </View>;
}

export function RecentNoteIllustration() {
  const id = useRecentIllustration();
  return <NoteIllustration id={id} />;
}
