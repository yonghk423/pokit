import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { AppAlert } from '@shared/lib/app-alert';
import { useTranslation } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';
import { AssistantMark } from './AssistantMark';
import { RecommendationSkeleton } from './RecommendationSkeleton';
import type { useMusicChart } from './musicChart';

const ink = '#FFFFFF';
const divider = '#66666A';

function MusicThumbnail({ uri }: { uri: string }) {
  const [loading, setLoading] = useState(true);

  return (
    <View style={styles.cover}>
      {loading && <RecommendationSkeleton testID="music-thumbnail-skeleton" style={styles.coverPlaceholder} animate={false} />}
      <Image source={{ uri }}
        style={[
          styles.coverImage,
          /\/(?:hqdefault|default)\.jpg(?:\?|$)/.test(uri) ? styles.cropLetterboxedArtwork : styles.cropArtwork,
        ]}
        accessible={false} contentFit="cover" transition={150}
        onDisplay={() => setLoading(false)} onError={() => setLoading(false)} />
    </View>
  );
}

export function MusicRecommendationGallery({ music, onClose }: { music: ReturnType<typeof useMusicChart>; onClose: () => void }) {
  const { t } = useTranslation();
  const { chart, failed, retry } = music;
  const picks = chart?.picks ?? [];

  function openYouTube(url: string) {
    void Linking.openURL(url).catch(() => AppAlert.alert(t('assistant.name'), t('alert.retry')));
  }

  return (
    <ScrollView style={styles.gallery} showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <AssistantMark badge showBackground={false} color={ink} />
        {picks.length > 0 && (
          <Pressable accessibilityRole="link" accessibilityLabel="YouTube" style={styles.brand}
            onPress={() => openYouTube('https://www.youtube.com/')}>
            <Image source={require('./youtube-logo.png')} style={styles.logo} contentFit="contain" accessible={false} />
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.close} onPress={onClose}>
          <ThemedText style={styles.arrowLabel}>×</ThemedText>
        </Pressable>
      </View>
      {picks.length > 0 ? <View style={styles.trackList}>
        {picks.map(pick => (
          <Pressable key={pick.id} accessibilityRole="link"
            accessibilityLabel={`${pick.title}, ${pick.channel}, ${t('assistant.musicYouTubeOpen')}`}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            onPress={() => openYouTube(`https://www.youtube.com/watch?v=${pick.id}`)}>
            <MusicThumbnail key={pick.thumbnail} uri={pick.thumbnail} />
            <View style={styles.details}>
              <ThemedText accessibilityLabel={pick.channel} numberOfLines={1} ellipsizeMode="tail" style={styles.muted}>{pick.channel}</ThemedText>
              <View style={styles.titleArea}>
                <ThemedText accessibilityLabel={pick.title} numberOfLines={3} ellipsizeMode="tail" style={styles.title}>{pick.title}</ThemedText>
              </View>
            </View>
          </Pressable>
        ))}
      </View> : failed ? <>
        <ThemedText accessibilityLiveRegion="polite" style={styles.muted}>{t('assistant.musicLoadError')}</ThemedText>
        <Pressable accessibilityRole="button" onPress={retry} style={styles.listen}>
          <ThemedText style={styles.listenLabel}>{t('common.retry')}</ThemedText>
        </Pressable>
      </> : chart ? <ThemedText style={styles.muted}>{t('assistant.empty')}</ThemedText> : <>
        <View style={styles.card}>
          <RecommendationSkeleton testID="music-cover-skeleton" style={styles.cover} animate={false} />
        </View>
        <ThemedText accessibilityLiveRegion="polite" style={styles.muted}>{t('assistant.plansUpdating')}</ThemedText>
      </>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  gallery: { flexShrink: 1 },
  content: { gap: 12, paddingVertical: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { marginLeft: 'auto', paddingHorizontal: 8, minHeight: 44, justifyContent: 'center' },
  logo: { width: 100, height: 34 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  trackList: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: divider },
  card: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: divider, paddingVertical: 7, flexDirection: 'row', gap: 12 },
  pressed: { backgroundColor: '#29292B' },
  cover: { width: '48%', aspectRatio: 1.5, alignSelf: 'flex-start', overflow: 'hidden', backgroundColor: '#282829' },
  coverPlaceholder: { ...StyleSheet.absoluteFill, backgroundColor: '#444447' },
  coverImage: { width: '100%', height: '100%' },
  // Center-crop the square artwork in a 16:9 video frame to fill the 3:2 cell.
  cropArtwork: { transform: [{ scale: 3 / 2 }] },
  // The default and high variants add letterboxing around that frame.
  cropLetterboxedArtwork: { transform: [{ scale: 16 / 9 }] },
  details: { flex: 1, minWidth: 0, gap: 2 },
  titleArea: { flex: 1, justifyContent: 'center', paddingVertical: 4 },
  title: { color: ink, fontSize: 18, lineHeight: 21, textAlign: 'center' },
  muted: { color: '#DDDDDD', fontSize: 13, lineHeight: 17 },
  arrowLabel: { color: ink, fontSize: 24 },
  listen: { minHeight: 44, justifyContent: 'center' },
  listenLabel: { color: '#B9E4CD', fontSize: 15 },
});
