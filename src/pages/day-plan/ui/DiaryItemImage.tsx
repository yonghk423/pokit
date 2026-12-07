import { Image, type ImageProps } from 'expo-image';
import { View, type StyleProp, type ViewStyle } from 'react-native';

/** Decode to the rendered view and use the app's bounded Expo caches. */
export function DiaryItemImage(props: ImageProps) {
  return <Image cachePolicy="memory-disk" transition={0} useAppleWebpCodec={false}
    allowDownscaling contentFit="contain" {...props} />;
}

/** Cast the preview's transparent silhouette onto the store paper. */
export function StoreItemThumbnail({ source, size, style }: { source: number; size?: { width: number; height: number }; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width: '100%', height: 58, alignItems: 'center', justifyContent: 'center' }, style]}>
    <DiaryItemImage source={source} style={{
      width: size?.width ?? '85%', maxWidth: '100%', height: size?.height ?? '100%',
      shadowColor: '#49382B', shadowOpacity: 0.24, shadowRadius: 3, shadowOffset: { width: 0, height: 3 },
    }} />
  </View>;
}
