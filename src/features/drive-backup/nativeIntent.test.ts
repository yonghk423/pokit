import googleOAuth from '../../shared/config/googleOAuth.json';
import { redirectSystemPath } from '../../../app/+native-intent';
it('keeps an active Google callback out of navigation and strips callback parameters on cold launch', () => {
  const path = `${googleOAuth.iosClientId.split('.').reverse().join('.')}:/oauthredirect?code=private-code`;
  expect(redirectSystemPath({ path, initial: false })).toBeNull();
  expect(redirectSystemPath({ path, initial: true })).toBe('/settings');
});
it('preserves normal app links and does not match a different Google client', () => {
  expect(redirectSystemPath({ path: 'pokit://settings', initial: false })).toBe('pokit://settings');
  expect(redirectSystemPath({ path: 'com.googleusercontent.apps.other:/oauthredirect', initial: false })).toBe('com.googleusercontent.apps.other:/oauthredirect');
  expect(redirectSystemPath({ path: null, initial: true })).toBeNull();
});

it.each([true, false])('opens widget links directly in the calendar tab (initial=%s)', initial => {
  expect(redirectSystemPath({ path: 'pokit://comic-day?calendarWidget=1', initial })).toBe('/(tabs)?calendarWidget=1');
  expect(redirectSystemPath({ path: '/comic-day?calendarWidget=1', initial })).toBe('/(tabs)?calendarWidget=1');
});
