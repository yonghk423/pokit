import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cachedPhotoPreview, forgetPhotoPreview, photoPreview } from '../lib/heroPhotoPreview';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { useCalendarWidgetImageReady, useCalendarWidgetTrackPhoto } from '../model/calendarWidgetRenderReady';

export const calendarPhotoCornerRadius = 2.25;
export const calendarPhotoFrame = {
  borderRadius: 3,
  backgroundColor: '#fff9e9',
  shadowColor: '#251c14',
  shadowOpacity: 0.24,
  shadowRadius: 2.5,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};

const displayed = new Set<string>();

/** Keep decoded photos cached; returning to a tab must not replay a fade from white. */
export const HeroCalendarPhoto = memo(function HeroCalendarPhoto({ uri, contain = false }: { uri: string; contain?: boolean }) {
  const [displayedUri, setDisplayedUri] = useState(() => displayed.has(uri) ? uri : '');
  const needsPreview = uri.startsWith('file://') && /\/(hero-photos|hero-ai|calendar-covers|drive-backups)\//.test(uri);
  const [preview, setPreview] = useState<{ original: string; source: string } | null>(() => {
    const source = cachedPhotoPreview(uri);
    return source ? { original: uri, source } : null;
  });
  useEffect(() => {
    if (!needsPreview) return;
    let active = true;
    void photoPreview(uri).then(source => {
      if (active) setPreview({ original: uri, source });
    });
    return () => { active = false; };
  }, [uri, needsPreview]);
  const source = needsPreview ? (preview?.original === uri ? preview.source : cachedPhotoPreview(uri)) : uri;
  const imageReady = useCalendarWidgetImageReady();
  const trackPhoto = useCalendarWidgetTrackPhoto();
  const finishWidgetPhoto = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => {
    finishWidgetPhoto.current = trackPhoto?.();
    return () => { finishWidgetPhoto.current?.(); finishWidgetPhoto.current = undefined; };
  }, [uri, trackPhoto]);
  const onDisplay = useCallback(() => {
    displayed.add(uri);
    if (displayed.size > 256) displayed.delete(displayed.values().next().value!);
    setDisplayedUri(uri);
    finishWidgetPhoto.current?.();
    imageReady?.();
  }, [uri, imageReady]);
  return <View style={{ flex: 1, width: '100%', height: '100%', overflow: 'hidden', borderRadius: calendarPhotoCornerRadius, backgroundColor: '#FFFFFF' }}>
    {displayedUri !== uri ? <View testID="calendar-photo-skeleton" pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#ECECEC' }]}><View style={{ position: 'absolute', top: '25%', left: '15%', width: '70%', height: '50%', backgroundColor: '#F5F5F5' }} /></View> : null}
    {source && <Image source={{ uri: source }} contentFit={contain ? 'contain' : 'cover'} cachePolicy="memory-disk" transition={0} priority="high" recyclingKey={uri} style={StyleSheet.absoluteFill} onDisplay={onDisplay} onError={() => {
      forgetPhotoPreview(uri);
      displayed.delete(uri);
      if (source !== uri) setPreview({ original: uri, source: uri });
      else finishWidgetPhoto.current?.();
    }} />}
  </View>;
});
