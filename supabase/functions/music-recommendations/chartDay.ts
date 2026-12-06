export const dailyMusicPickCount = 7;
export const dailyMusicPolicyVersion = 5;
export const genrePolicyVersion = 7;

const musicTimeZones = {
  ko: 'Asia/Seoul',
  ja: 'Asia/Tokyo',
  'zh-TW': 'Asia/Taipei',
  en: 'America/New_York',
} as const;

export function musicChartDay(locale: keyof typeof musicTimeZones, date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: musicTimeZones[locale] }).format(date);
}
