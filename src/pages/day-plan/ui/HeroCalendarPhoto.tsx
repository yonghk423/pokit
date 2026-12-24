import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cachedPhotoPreview, forgetPhotoPreview, photoPreview } from '../lib/heroPhotoPreview';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { useCalendarWidgetImageReady, useCalendarWidgetTrackPhoto } from '../model/calendarWidgetRenderReady';

export const calendarPhotoCornerRadius = 2.25;
export const calendarPhotoFrame = {
  borderRadius: 3,
  backgroundColor: 'transparent',
  shadowColor: '#251c14',
  shadowOpacity: 0.24,
  shadowRadius: 2.5,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};

const styles = StyleSheet.create({
  photo: { flex: 1, width: '100%', height: '100%', overflow: 'hidden', borderRadius: calendarPhotoCornerRadius },
  skeleton: { ...StyleSheet.absoluteFill, opacity: 0.1 },
});

const displayed = new Set<string>();
type PhotoStatus = 'returning' | 'loading' | 'settled';
type Props = { uri: string; contain?: boolean; skeletonColor?: string };

export const HeroCalendarPhoto = memo(function HeroCalendarPhoto(props: Props) {
  return <CalendarPhotoContent key={props.uri} {...props} />;
});

function CalendarPhotoContent({ uri, contain = false, skeletonColor = '#52483E' }: Props) {
  const needsPreview = uri.startsWith('file://') && /\/(hero-photos|hero-ai|calendar-covers|drive-backups)\//.test(uri);
  const [source, setSource] = useState(() => needsPreview ? cachedPhotoPreview(uri) : uri);
  // A cached path alone doesn't mean the user has seen the photo yet.
  const [status, setStatus] = useState<PhotoStatus>(() => source && displayed.has(uri) ? 'returning' : 'loading');
  useEffect(() => {
    if (!needsPreview || source) return;
    let active = true;
    void photoPreview(uri).then(preview => {
      if (active) setSource(preview);
    });
    return () => { active = false; };
  }, [uri, needsPreview, source]);
  useEffect(() => {
    // Avoid flashing a skeleton on tab switches unless decoding stalls.
    if (status !== 'returning') return;
    const timer = setTimeout(() => setStatus(current => current === 'returning' ? 'loading' : current), 120);
    return () => clearTimeout(timer);
  }, [status]);
  const imageReady = useCalendarWidgetImageReady();
  const trackPhoto = useCalendarWidgetTrackPhoto();
  const finishWidgetPhoto = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => {
    finishWidgetPhoto.current = trackPhoto?.();
    return () => { finishWidgetPhoto.current?.(); finishWidgetPhoto.current = undefined; };
  }, [uri, trackPhoto]);
  const onDisplay = useCallback(() => {
    if (!imageReady) {
      displayed.add(uri);
      if (displayed.size > 256) displayed.delete(displayed.values().next().value!);
    }
    setStatus('settled');
    finishWidgetPhoto.current?.();
    imageReady?.();
  }, [uri, imageReady]);
  return <View style={styles.photo}>
    {status === 'loading' && <View testID="calendar-photo-skeleton" pointerEvents="none" style={[styles.skeleton, { backgroundColor: skeletonColor }]} />}
    {source && <Image source={{ uri: source }} contentFit={contain ? 'contain' : 'cover'} cachePolicy="memory-disk" transition={0} priority="high" recyclingKey={uri} style={StyleSheet.absoluteFill} onDisplay={onDisplay} onError={() => {
      forgetPhotoPreview(uri);
      displayed.delete(uri);
      if (source !== uri) {
        setStatus('loading');
        setSource(uri);
      } else {
        setStatus('settled');
        finishWidgetPhoto.current?.();
      }
    }} />}
  </View>;
}
