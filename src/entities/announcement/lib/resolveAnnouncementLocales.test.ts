import { resolveAnnouncementLocales, toAnnouncementLocale } from './resolveAnnouncementLocales';

describe('resolveAnnouncementLocales', () => {
  it('returns preferred then en for ko/ja', () => {
    expect(resolveAnnouncementLocales('ko')).toEqual(['ko', 'en']);
    expect(resolveAnnouncementLocales('ja')).toEqual(['ja', 'en']);
  });

  it('returns only en for en', () => {
    expect(resolveAnnouncementLocales('en')).toEqual(['en']);
  });

  it('prefers Traditional Chinese announcements and falls back to English', () => {
    expect(toAnnouncementLocale('zh-TW')).toBe('zh-TW');
    expect(resolveAnnouncementLocales('zh-TW')).toEqual(['zh-TW', 'en']);
    expect(toAnnouncementLocale('ko')).toBe('ko');
  });
});
