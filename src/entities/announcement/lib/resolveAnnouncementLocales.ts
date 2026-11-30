import type { AnnouncementLocale } from '../model/types';

/** 공지 테이블에 등록되지 않은 앱 언어는 영어 공지를 본다. */
export function toAnnouncementLocale(locale: string): AnnouncementLocale {
  if (locale === 'ko' || locale === 'ja' || locale === 'zh-TW') return locale;
  return 'en';
}

/** 앱 로케일에 맞는 공지 locale. 없으면 en으로 폴백. */
export function resolveAnnouncementLocales(preferred: AnnouncementLocale): AnnouncementLocale[] {
  if (preferred === 'en') return ['en'];
  return [preferred, 'en'];
}
