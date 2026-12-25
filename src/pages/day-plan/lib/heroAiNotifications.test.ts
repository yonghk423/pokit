import { heroAiNotificationTarget, prepareHeroAiNotification } from './heroAiNotifications';
import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
jest.mock('expo-device', () => ({ isDevice: true }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { eas: { projectId: 'test-project' } } } } }));
jest.mock('@shared/lib/i18n', () => ({ getAppLocale: () => 'ko' }));
jest.mock('expo-notifications', () => ({ getPermissionsAsync: jest.fn(), requestPermissionsAsync: jest.fn(), getExpoPushTokenAsync: jest.fn() }));
beforeEach(() => { jest.clearAllMocks(); Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true }); });
afterEach(() => { jest.restoreAllMocks(); });
it('skips notification permissions and push registration while photo AI is disabled', async () => {
  expect(FEATURE_FLAGS.heroAiCameraTab).toBe(false);
  await expect(prepareHeroAiNotification()).resolves.toBeUndefined();
  expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
  expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
});
it('registers an allowed physical device with the project and locale', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as never);
  jest.mocked(Notifications.getExpoPushTokenAsync).mockResolvedValue({ data: 'ExponentPushToken[device]' } as never);
  const value = await prepareHeroAiNotification();
  expect(Notifications.getPermissionsAsync).toHaveBeenCalled();
  expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalled();
  expect(value).toEqual({ token: 'ExponentPushToken[device]', locale: 'ko' });
  expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'test-project' });
});
it('does not block generation when permission is denied or registration fails', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: false } as never);
  await expect(prepareHeroAiNotification()).resolves.toBeUndefined();
  expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
  jest.mocked(Notifications.getPermissionsAsync).mockRejectedValueOnce(new Error('native unavailable'));
  await expect(prepareHeroAiNotification()).resolves.toBeUndefined();
});
it('skips simulator push registration', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  Object.defineProperty(jest.requireMock('expo-device'), 'isDevice', { value: false, configurable: true });
  await expect(prepareHeroAiNotification()).resolves.toBeUndefined();
  expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
  Object.defineProperty(jest.requireMock('expo-device'), 'isDevice', { value: true, configurable: true });
});

it('keeps the archived photo route disabled and validates job IDs', () => {
  const data = { type: 'hero-ai-complete', jobId: 'hero-test-123' };
  expect(heroAiNotificationTarget(data)).toBeUndefined();
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  expect(heroAiNotificationTarget({ ...data, jobId: 'invalid' })).toBeUndefined();
  expect(heroAiNotificationTarget(data)).toEqual({ pathname: '/(tabs)', params: { generationJob: data.jobId } });
});
