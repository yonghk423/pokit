import { Platform } from 'react-native';
import type { AppLocale } from '@shared/lib/i18n';

/** POKIT 공식 웹사이트 (WebView 탭 기본 오리진) */
export const POKIT_STORY_URL = 'https://www.pokitstory.com';

/** WebView 내에서 그대로 열 허용 도메인 */
export const POKIT_STORY_ALLOWED_HOST_SUFFIXES = ['pokitstory.com'] as const;

// The web reader keeps the full-screen book visible through layout and font loading.
// Inline book indicators (search, pagination) must not block the first screen.
const bookLoader = '[data-book-loading="fullscreen"]';
export const LIBRARY_INITIAL_CONTENT = { content: 'main.library-page', loading: bookLoader };
export const VILLAGE_INITIAL_CONTENT = { content: 'main[aria-busy="false"]', loading: bookLoader };

/** Open only the dedicated Your Day diary and notes section in the app story tab. */
export function resolvePokitStoryUrl(locale: AppLocale): string {
  const webLocale = locale === 'ko' ? 'ko' : locale === 'ja' ? 'ja' : 'en';
  return `${POKIT_STORY_URL}/${webLocale}/app/yourday-story?pokit_app=1`;
}

/** Open the public Daylight Library page from the native book shelf. */
export function resolveDaylightLibraryUrl(locale: AppLocale): string {
  return `${POKIT_STORY_URL}/${locale}/app/library?pokit_app=1`;
}

export const VILLAGE_PROJECT_URL = 'https://wvvtyaxsedpqiscogrwk.supabase.co';
export const VILLAGE_ENABLED = Platform.OS === 'ios' && (
  process.env.EXPO_PUBLIC_VILLAGE_ENABLED !== '0' &&
  process.env.EXPO_PUBLIC_SUPABASE_URL === VILLAGE_PROJECT_URL &&
  !!process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
);

export function resolveVillageUrl() {
  return POKIT_STORY_URL + '/app/village';
}
