const languages = { ko: 'Korean (everyday polite 해요체)', en: 'English', ja: 'Japanese', 'zh-TW': 'Traditional Chinese as used in Taiwan' } as const;
export type RecommendationLocale = keyof typeof languages;

export function parseLocale(value: unknown): RecommendationLocale {
  if (value === undefined) return 'ko';
  if (value === 'ko' || value === 'en' || value === 'ja' || value === 'zh-TW') return value;
  throw Error('invalid_locale');
}

export function languageInstruction(locale: RecommendationLocale) {
  return 'Write every generated title and reason in natural, friendly ' + languages[locale] + ', regardless of the language of the inputs. Preserve official names and verbatim evidence fields.';
}
