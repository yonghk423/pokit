import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';

export const POSTER_COLLECTION_ID = 'poster-collection';
export const POSTER_COLLECTION_REVISION = 'poster-collection-v1';
export const posterCollectionFolder = (documents: string | null) => `${documents}calendar-themes/${POSTER_COLLECTION_REVISION}/`;
export const POSTER_COLLECTION_THEMES = [
  { design: 'poster-collection-01', themeId: 'poster-collection-01-record-shop', get title() { return translateUiText('밤의 레코드 숍'); }, ink: '#342C38', accent: '#A43D4A', mark: 'M2 15 Q16 31 30 15 M4 19 Q16 31 28 19', markFill: 'none' },
  { design: 'poster-collection-02', themeId: 'poster-collection-02-greenhouse', get title() { return translateUiText('유리 온실'); }, ink: '#263D2F', accent: '#52784B', mark: 'M3 21 Q16 28 28 19 Q23 14 19 22', markFill: 'none' },
  { design: 'poster-collection-03', themeId: 'poster-collection-03-bakery', get title() { return translateUiText('아침 베이커리'); }, ink: '#422C22', accent: '#AE4132', mark: 'M5 4 L27 3 L28 25 L5 26 Z M8 22 L24 21', markFill: 'none' },
  { design: 'poster-collection-04', themeId: 'poster-collection-04-seaside-post-office', get title() { return translateUiText('바닷가 우체국'); }, ink: '#233B3B', accent: '#386E74', mark: 'M2 9 V4 H8 M24 4 H30 V9 M2 19 V24 H8 M24 24 H30 V19', markFill: 'none' },
  { design: 'poster-collection-05', themeId: 'poster-collection-05-observatory', get title() { return translateUiText('자정 천문대'); }, ink: '#28334A', accent: '#626D93', mark: 'M26 12 A5 5 0 1 0 31 19 A5 5 0 0 1 26 12 Z M28 6 H31 M29.5 4.5 V7.5', markFill: 'none' },
  { design: 'poster-collection-06', themeId: 'poster-collection-06-rainy-kyoto', get title() { return translateUiText('비 오는 교토 골목'); }, ink: '#423747', accent: '#795D83', mark: 'M2 12 Q3 5 9 7 Q15 3 21 7 Q30 4 29 13 Q34 20 26 23 Q19 21 15 24 Q10 21 4 24 Z', markFill: '#E8D7EB' },
  { design: 'poster-collection-07', themeId: 'poster-collection-07-pottery-studio', get title() { return translateUiText('도자기 작업실'); }, ink: '#443229', accent: '#4A6490', mark: 'M29 15 C29 1 3 1 3 15 C3 28 26 28 29 18 M8 24 Q19 29 26 22', markFill: 'none' },
  { design: 'poster-collection-08', themeId: 'poster-collection-08-film-studio', get title() { return translateUiText('필름 사진관'); }, ink: '#363C2E', accent: '#6A7656', mark: 'M1 4 H31 V25 H1 Z M5 8 V11 M5 17 V20 M27 8 V11 M27 17 V20', markFill: 'none' },
  { design: 'poster-collection-09', themeId: 'poster-collection-09-forest-cabin', get title() { return translateUiText('북쪽 숲의 오두막'); }, ink: '#253843', accent: '#4C7583', mark: 'M2 22 L8 20 L15 23 L22 20 L30 22 M7 25 L13 24 L20 26 L25 24', markFill: 'none' },
  { design: 'poster-collection-10', themeId: 'poster-collection-10-cherry-soda-diner', get title() { return translateUiText('체리 소다 다이너'); }, ink: '#3F3541', accent: '#A14258', mark: 'M10 5 H22 A9 9 0 0 1 22 23 H10 A9 9 0 0 1 10 5 Z', markFill: '#F7DCD5' },
] as const;

const posterThemes = new Map<string, typeof POSTER_COLLECTION_THEMES[number]>(
  POSTER_COLLECTION_THEMES.map(theme => [theme.themeId, theme]),
);
export const posterCollectionTheme = (themeId: string) => posterThemes.get(themeId);
