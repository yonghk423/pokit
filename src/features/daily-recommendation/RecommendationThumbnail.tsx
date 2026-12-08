import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import { openWebLink } from '@shared/lib/url/openWebLink';
import { ThemedText } from '@shared/ui/themed-text';
import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import { RecommendationSkeleton } from './RecommendationSkeleton';

type PhotoRequest = { kind: 'product'; url: string } | { kind: 'place'; name: string; area: string } | { kind: 'book'; url: string; name: string };
type Photo = { imageUrl: string; sourceUrl?: string; authors?: { name: string; url?: string }[] };

export function RecommendationThumbnail({ url, fallbackUrl, request, portrait, showPlaceholder, locale, ink }: {
  url?: string; fallbackUrl?: string; request?: PhotoRequest; portrait?: boolean; showPlaceholder?: boolean; locale: string; ink: string;
}) {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [failed, setFailed] = useState<string>();
  const [displayed, setDisplayed] = useState<string>();
  const [lookupComplete, setLookupComplete] = useState(false);
  const directUrl = isPublicRecommendationUrl(url) ? url : undefined;
  const kind = request?.kind;
  const detailUrl = request && 'url' in request ? request.url : undefined;
  const name = request && 'name' in request ? request.name : undefined;
  const area = request?.kind === 'place' ? request.area : undefined;

  useEffect(() => {
    if (directUrl || !kind) return;
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    void (async () => {
      const token = await getHeroAiAccessToken();
      if (!active) return;
      const { data } = await getHeroAiAuthClient().functions.invoke<{ photo: Photo | null }>('daily-recommendation', {
        signal: controller.signal,
        headers: { Authorization: 'Bearer ' + token },
        body: { mode: 'recommendation_photo', locale, kind, url: detailUrl, name, area },
      });
      if (active && isPublicRecommendationUrl(data?.photo?.imageUrl)) setPhoto(data!.photo);
    })().catch(() => undefined).finally(() => {
      clearTimeout(timeout);
      if (active) setLookupComplete(true);
    });
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [directUrl, locale, kind, detailUrl, name, area]);

  const primary = directUrl ?? photo?.imageUrl;
  const uri = failed && failed === primary ? fallbackUrl : primary;
  const hasImage = isPublicRecommendationUrl(uri) && uri !== failed;
  const loading = showPlaceholder && (hasImage
    ? displayed !== uri
    : !primary && kind === 'book' && !lookupComplete);
  if (!hasImage && !loading) return null;

  return <View style={[styles.container, portrait && styles.bookContainer]}>
    <View style={[styles.image, portrait && styles.portrait]}>
      {loading && <RecommendationSkeleton testID="recommendation-cover-skeleton"
        style={[styles.placeholder, { backgroundColor: ink + '26' }]}>
        <View style={[styles.placeholderLine, { backgroundColor: ink + '30' }]} />
        <View style={[styles.placeholderLine, { backgroundColor: ink + '24', width: '60%' }]} />
      </RecommendationSkeleton>}
      {hasImage && <Image key={uri} accessible={false} source={{ uri }} contentFit={portrait ? 'contain' : 'cover'}
        cachePolicy={kind === 'place' || kind === 'product' ? 'none' : 'memory-disk'} transition={160}
        onLoad={() => setDisplayed(uri)} onError={() => setFailed(uri)}
        style={StyleSheet.absoluteFill} />}
    </View>
    {isPublicRecommendationUrl(photo?.sourceUrl) && <Pressable accessibilityRole="link" hitSlop={5}
      onPress={() => void openWebLink(photo.sourceUrl!)}><ThemedText style={[styles.credit, { color: ink }]}>Google Maps</ThemedText></Pressable>}
    {photo?.authors?.map(author => isPublicRecommendationUrl(author.url) ?
      <Pressable key={author.name + author.url} accessibilityRole="link" hitSlop={5}
        onPress={() => void openWebLink(author.url!)}><ThemedText style={[styles.credit, { color: ink }]}>{author.name}</ThemedText></Pressable> :
      <ThemedText key={author.name} style={[styles.credit, { color: ink }]}>{author.name}</ThemedText>)}
  </View>;
}

const styles = StyleSheet.create({
  container: { width: 76, flexShrink: 0, alignItems: 'flex-end', gap: 4 },
  bookContainer: { width: 120, alignSelf: 'center' },
  image: { width: 76, height: 76, borderRadius: 8, overflow: 'hidden' },
  placeholder: { ...StyleSheet.absoluteFill, paddingHorizontal: 12, paddingTop: 26, gap: 7 },
  placeholderLine: { height: 5, borderRadius: 3 },
  portrait: { width: 120, height: 166 },
  credit: { fontSize: 10, lineHeight: 14, textAlign: 'right', textDecorationLine: 'underline' },
});
