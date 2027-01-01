import { diaryItemSize } from '../model/diaryItemSize';
import type { ReactNode } from 'react';
import { StoreShelfRows } from './StoreShelf';
import { matchesStoreAccess, type StoreAccessFilter } from '../model/storeAccessFilter';
import { BASIC_STORE_THUMBNAILS } from '../lib/basicStoreThumbnails';
import { useTranslation } from '@shared/lib/i18n';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { resetDiaryItem } from '../model/resetDiaryItem';
import { HeroPolaroidSurface, HeroPhotoEmulsion } from './HeroPolaroidSurface';
import { StoreItemThumbnail } from './DiaryItemImage';
import { Pressable, View } from 'react-native';
import { StoreProductContent } from './StoreProductContent';
import { applyTheme, categoryNames, useDiaryTheme, type ThemeSlot } from '../model/diaryTheme';
import { proDiaryCatalog } from '../model/proDiaryCatalog';
import { handdrawnDiaryCatalog, handdrawnDiaryTitle } from '../model/handdrawnDiaryCatalog';
import { classicDiaryCatalog } from '../model/classicDiaryCatalog';

function TrashPreview({ empty, filled }: { empty: number; filled: number }) {
  return <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
    {[empty, filled].map((source, index) => <StoreItemThumbnail key={index} source={source}
      size={diaryItemSize.trash} style={{ flex: 1, maxWidth: diaryItemSize.trash.width }} />)}
  </View>;
}

export function DiaryThemeGallery({ before, after, category, ink, choose, status, itemWidth, accessFilter = 'all' }: {
  before?: ReactNode; after?: ReactNode;
  accessFilter?: StoreAccessFilter; itemWidth?: number; category: ThemeSlot; ko: boolean; ink: string;
  choose: (id: string, pro: boolean, apply: () => void) => Promise<void>;
  status: (id: string) => string | undefined;
}) {
  const { locale, t } = useTranslation();
  const active = useDiaryTheme(category);
  const free = translateUiText('무료');
  const clearSelection = () => resetDiaryItem(category);
  const handdrawnItems = handdrawnDiaryCatalog
    .filter(item => item.category === category && matchesStoreAccess(accessFilter, item.pro))
    .sort((a, b) => Number(b.id.startsWith('handdrawn-camera-')) - Number(a.id.startsWith('handdrawn-camera-')));
  const renderHanddrawn = (item: (typeof handdrawnItems)[number]) => {
    const selected = active?.id === item.id;
    const title = handdrawnDiaryTitle(item, locale);
    return <Pressable key={item.id} testID={'diary-item-' + item.id} accessibilityRole="button" accessibilityLabel={item.pro ? title + ', ' + (status(item.id) ?? t('item.paid')) : title} accessibilityState={{ selected }}
      onPress={() => selected ? clearSelection() : void choose(item.id, item.pro, () => applyTheme(item, category))}
      style={{ width: itemWidth ?? '33.33%', alignItems: 'center', padding: 6 }}>
      <StoreProductContent itemId={item.id} title={title} access={item.pro ? 'paid' : free} status={status(item.id)} applied={selected} ink={ink}>
        {item.filledPreview !== undefined
          ? <TrashPreview empty={item.preview} filled={item.filledPreview} />
          : <StoreItemThumbnail source={item.preview} size={diaryItemSize[category]} />}
      </StoreProductContent>
    </Pressable>;
  };
  return <StoreShelfRows gap={category === 'trash' ? 8 : 12}>
    {category === 'photoWall' && before}
    {handdrawnItems.filter(item => !item.pro).map(renderHanddrawn)}
    {category !== 'photoWall' && before}
    {classicDiaryCatalog.filter(item => item.category === category && matchesStoreAccess(accessFilter, false)).map(item => {
      const selected = active?.id === item.id;
      const title = locale === 'en' ? item.titleEn : item.title;
      return <Pressable key={item.id} testID={'diary-item-' + item.id} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ selected }} onPress={() => selected ? clearSelection() : void choose(item.id, false, () => applyTheme(item, category))} style={{ width: itemWidth ?? '33.33%', alignItems: 'center', padding: 6, marginBottom: 16 }}>
        <StoreProductContent title={title} access={free} applied={selected} ink={ink}>
        {item.id === 'classic-frame' ? <View style={{ width: '85%', height: 58, alignItems: 'center' }}>
          <View testID="classic-frame-preview" style={{ width: 44, height: 53, paddingHorizontal: 3, paddingTop: 3, paddingBottom: 12, shadowColor: '#302C24', shadowOpacity: 0.16, shadowRadius: 3, shadowOffset: { width: 0, height: 2 } }}>
            <HeroPolaroidSurface storeThumbnail />
            <View style={{ flex: 1, backgroundColor: '#DADBD6' }}><HeroPhotoEmulsion /></View>
          </View>
        </View> : <StoreItemThumbnail source={BASIC_STORE_THUMBNAILS[item.id] ?? item.preview} size={diaryItemSize[category]} />}
        </StoreProductContent>
      </Pressable>;
    })}
    {handdrawnItems.filter(item => item.pro).map(renderHanddrawn)}
    {proDiaryCatalog.filter(item => item.category === category && matchesStoreAccess(accessFilter, true)).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)).map(item => {
      const selected = active?.id === item.id;
      const title = locale === 'en' ? item.titleEn : item.title;
      const label = item.id.startsWith('decor-')
        ? title + ' ' + (locale === 'en' ? category === 'camera' ? 'Camera' : category === 'trash' ? 'Bin' : categoryNames[category][1] : translateUiText(categoryNames[category][0]))
        : title;
      return <Pressable key={item.id} testID={'diary-item-' + item.id} accessibilityRole="button" accessibilityLabel={label + ', ' + (status(item.id) ?? t('item.paid'))} accessibilityState={{ selected }} onPress={() => selected ? clearSelection() : void choose(item.id, true, () => applyTheme(item, category))} style={{ width: itemWidth ?? '33.33%', alignItems: 'center', padding: 6, marginBottom: 16 }}>
        <StoreProductContent itemId={item.id} title={label} access="paid" status={status(item.id)} applied={selected} ink={ink}>
        {item.category === 'trash'
          ? <TrashPreview empty={item.preview} filled={item.filledPreview} />
          : <StoreItemThumbnail source={item.preview} size={diaryItemSize[category]} />}
        </StoreProductContent>
      </Pressable>;
    })}
    {after}
  </StoreShelfRows>;
}
