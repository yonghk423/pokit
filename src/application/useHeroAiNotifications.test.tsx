import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import * as Notifications from 'expo-notifications';
import { useHeroAiNotifications } from './useHeroAiNotifications';
import { FEATURE_FLAGS } from '@shared/config/featureFlags';
const mockPush = jest.fn();
const mockRouter = { push: mockPush, navigate: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('expo-notifications', () => ({ setNotificationHandler: jest.fn(), addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })), getLastNotificationResponseAsync: jest.fn().mockResolvedValue(null), clearLastNotificationResponseAsync: jest.fn().mockResolvedValue(undefined) }));
function Listener() { useHeroAiNotifications(true); return null; }
beforeEach(() => { jest.clearAllMocks(); });
afterEach(() => { jest.restoreAllMocks(); });
it('ignores old photo notifications without reopening the camera', async () => {
  const response = { notification: { request: { identifier: 'legacy', content: { data: { type: 'hero-ai-complete', jobId: 'hero-test-123' } } } } };
  jest.mocked(Notifications.getLastNotificationResponseAsync).mockResolvedValueOnce(response as never);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<Listener />); });
  try {
    act(() => jest.mocked(Notifications.addNotificationResponseReceivedListener).mock.calls[0][0](response as never));
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  } finally { act(() => tree.unmount()); }
});
it('opens the completed job on cold start and ignores duplicate responses', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  const response = { notification: { request: { identifier: 'notice-one', content: { data: { type: 'hero-ai-complete', jobId: 'hero-test-123' } } } } };
  jest.mocked(Notifications.getLastNotificationResponseAsync).mockResolvedValueOnce(response as never);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<Listener />); });
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)', params: { generationJob: 'hero-test-123' } });
  const listener = jest.mocked(Notifications.addNotificationResponseReceivedListener).mock.calls[0][0];
  act(() => listener(response as never));
  expect(mockPush).toHaveBeenCalledTimes(1);
  act(() => listener({ notification: { request: { identifier: 'other', content: { data: { type: 'other' } } } } } as never));
  expect(mockPush).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
  expect(jest.mocked(Notifications.addNotificationResponseReceivedListener).mock.results[0].value.remove).toHaveBeenCalled();
});

it('routes a cold start and each later daily reminder to home once without a recommendation request', async () => {
  const response = (date: number) => ({ notification: { date, request: { identifier: 'diary-assistant-daily', content: { data: { type: 'diary-assistant-daily' } } } } }) as never;
  jest.mocked(Notifications.getLastNotificationResponseAsync).mockResolvedValueOnce(response(1));
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<Listener />); });
  const listener = jest.mocked(Notifications.addNotificationResponseReceivedListener).mock.calls.at(-1)![0];
  act(() => { listener(response(1)); listener(response(86401)); });
  expect(mockRouter.navigate.mock.calls).toEqual([
    [{ pathname: '/(tabs)', params: { dailyReminder: 'diary-assistant-daily:1' } }],
    [{ pathname: '/(tabs)', params: { dailyReminder: 'diary-assistant-daily:86401' } }],
  ]);
  expect(mockPush).not.toHaveBeenCalled();
  expect(Notifications.clearLastNotificationResponseAsync).toHaveBeenCalledTimes(2);
  act(() => tree.unmount());
});
