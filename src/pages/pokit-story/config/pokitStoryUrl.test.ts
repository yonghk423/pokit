import { resolvePokitStoryUrl } from './pokitStoryUrl';

describe('resolvePokitStoryUrl', () => {
  it('opens the Korean locale path', () => {
    expect(resolvePokitStoryUrl('ko')).toBe('https://www.pokitstory.com/ko/app/yourday-story?pokit_app=1');
  });

  it('opens the English locale path', () => {
    expect(resolvePokitStoryUrl('en')).toBe('https://www.pokitstory.com/en/app/yourday-story?pokit_app=1');
  });

  it('opens the Japanese locale path', () => {
    expect(resolvePokitStoryUrl('ja')).toBe('https://www.pokitstory.com/ja/app/yourday-story?pokit_app=1');
  });
});

describe('iOS Village origin', () => {
  it.each([true, false])('pins the production deployment for __DEV__=%s', (isDev) => {
    const old = { ...process.env };
    const dev = __DEV__;
    try {
      Object.assign(global, { __DEV__: isDev });
      process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://wvvtyaxsedpqiscogrwk.supabase.co';
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-key';
      process.env.EXPO_PUBLIC_VILLAGE_ORIGIN = 'http://localhost:3107';
      delete process.env.EXPO_PUBLIC_VILLAGE_ENABLED;
      jest.isolateModules(() => {
        const config = jest.requireActual('./pokitStoryUrl');
        expect(config.resolveVillageUrl()).toBe('https://www.pokitstory.com/app/village');
        expect(config.VILLAGE_ENABLED).toBe(true);
      });
      process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:56321';
      jest.isolateModules(() => expect(jest.requireActual('./pokitStoryUrl').VILLAGE_ENABLED).toBe(false));
    } finally {
      Object.assign(global, { __DEV__: dev });
      process.env = old;
    }
  });
});
