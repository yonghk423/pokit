import { DayPlanTabFocusContext } from '../model/dayPlanTabFocus';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Alert, AppState } from 'react-native';
import * as Location from 'expo-location';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { syncWeatherToWidget } from '../lib/weatherWidgetSync';

const weatherLocationChoiceKey = 'pokit:weather-location-opt-in';
const assistantLocationChoiceKey = 'pokit:diary-assistant:location-consent';
const weatherSnapshotKey = 'pokit:weather-snapshot:v1';

jest.mock('expo-location', () => ({ Accuracy: { Low: 2 }, getForegroundPermissionsAsync: jest.fn(), requestForegroundPermissionsAsync: jest.fn(), getProviderStatusAsync: jest.fn(), watchPositionAsync: jest.fn() }));
jest.mock('@shared/lib/i18n', () => ({ t: (key: string) => key, useTranslation: () => ({ locale: 'ko' }) }));
jest.mock('@shared/lib/time/useTodayDate', () => ({ useTodayDate: () => new Date(2026, 10, 2) }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/pen-frame', () => ({ PenFrame: () => null }));
jest.mock('@shared/lib/haptics/tapHaptic', () => ({ tapHaptic: jest.fn() }));
jest.mock('../lib/weatherWidgetSync', () => ({ syncWeatherToWidget: jest.fn() }));
jest.mock('../../welcome-intro/ui/ServiceTutorialTarget', () => ({ ServiceTutorialTarget: jest.requireActual('react-native').View }));
jest.mock('../../welcome-intro/ui/ServiceTutorialCoach', () => ({ ServiceTutorialCoach: () => null }));
jest.mock('../../welcome-intro/model/serviceTutorial', () => ({ useServiceTutorial: () => false }));

it.each(['summary', 'toolbar'] as const)('keeps the %s blank without data, refreshes cities and clears weather when permission is revoked', async presentation => {
  jest.useFakeTimers();
  const previousKey = process.env.EXPO_PUBLIC_OPENWEATHER_API_KEY;
  process.env.EXPO_PUBLIC_OPENWEATHER_API_KEY = 'weather-test-key';
  // Load after setting the bundle configuration, without using a real credential.
  const { WeatherSummary, getCalendarWeatherReport } = jest.requireActual<typeof import('./WeatherSummary')>('./WeatherSummary');
  let appStateChanged!: (state: 'active' | 'background') => void;
  const subscription = jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    appStateChanged = listener;
    return { remove: jest.fn() };
  });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.[1]?.onPress?.());
  const originalFetch = global.fetch;
  const fetchWeather = jest.fn().mockImplementation(async (url: string) => {
    const busan = url.includes('lat=35.18');
    return { ok: true, json: async () => url.includes('/geo/') ? [{ name: busan ? 'Busan' : 'Seoul' }] : ({ main: { temp: busan ? 18 : 16 }, weather: [{ description: 'clear sky', icon: '01d' }] }) };
  });
  global.fetch = fetchWeather;
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: false } as never);
  jest.mocked(Location.getProviderStatusAsync).mockResolvedValue({ locationServicesEnabled: true } as never);
  let onPosition!: Location.LocationCallback;
  jest.mocked(Location.watchPositionAsync).mockImplementation(async (_options, callback) => {
    onPosition = callback;
    return { remove: jest.fn() };
  });
  const locate = (latitude: number, longitude: number, timestamp = Date.now()) => act(async () => {
    onPosition({ timestamp, coords: { latitude, longitude } } as Location.LocationObject);
  });
  let tree!: ReactTestRenderer;
  const render = (focused: boolean) => <DayPlanTabFocusContext.Provider value={focused}>
    <WeatherSummary ink="#222" muted="#888" presentation={presentation} />
  </DayPlanTabFocusContext.Provider>;
  try {
    localStorageClient.setJson(assistantLocationChoiceKey, false);
    await act(async () => { tree = create(render(true)); });
    await act(async () => { jest.advanceTimersByTime(0); });
    expect(tree.toJSON()).toBeNull();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith('weather.locationTitle', 'weather.locationPrompt', expect.any(Array));
    expect(localStorageClient.getJson(weatherLocationChoiceKey)).toBe(true);
    expect(localStorageClient.getJson(assistantLocationChoiceKey)).toBe(false);
    await act(async () => { tree.update(render(false)); });
    jest.mocked(Location.getForegroundPermissionsAsync).mockClear();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: true } as never);
    await act(async () => { appStateChanged('active'); });
    expect(Location.getForegroundPermissionsAsync).not.toHaveBeenCalled();
    await act(async () => { tree.update(render(true)); });
    expect(tree.toJSON()).toBeNull();
    await locate(37.54, 127.06);
    expect(tree.root.findAllByProps({ testID: 'weather-retry' })).toHaveLength(0);
    expect(JSON.stringify(tree.toJSON())).toContain('16°'); 
    const label = tree.root.findByProps({ testID: 'weather-summary-label' });
    expect(label.props.numberOfLines).toBe(presentation === 'toolbar' ? 1 : undefined);
    expect(label.props.children).toBe('16° · Seoul');

    await act(async () => { tree.unmount(); });
    await act(async () => { tree = create(render(true)); });
    await act(async () => { jest.advanceTimersByTime(0); });
    expect(tree.root.findByProps({ testID: 'weather-summary-label' }).props.children).toBe('16° · Seoul');
    await locate(37.54, 127.06, Date.now() - 60_000);
    expect(fetchWeather).toHaveBeenCalledTimes(2);
    await locate(35.18, 129.08);
    expect(tree.root.findByProps({ testID: 'weather-summary-label' }).props.children).toBe('18° · Busan');

    await act(async () => { appStateChanged('background'); appStateChanged('active'); });
    await locate(35.18, 129.08);
    expect(fetchWeather).toHaveBeenCalledTimes(4);

    fetchWeather.mockRejectedValue(new Error('offline'));
    await act(async () => { appStateChanged('active'); });
    await locate(36, 128);
    expect(tree.root.findByProps({ testID: 'weather-summary-label' }).props.children).toBe('18° · Busan');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: false } as never);
    await act(async () => { appStateChanged('active'); });
    expect(tree.toJSON()).toBeNull();
    expect(getCalendarWeatherReport()).toBeNull();
    expect(localStorageClient.getJson(weatherSnapshotKey)).toBeNull();
    expect(syncWeatherToWidget).toHaveBeenLastCalledWith(null);
  } finally {
    act(() => tree?.unmount());
    global.fetch = originalFetch;
    subscription.mockRestore();
    alert.mockRestore();
    localStorageClient.removeItem(assistantLocationChoiceKey);
    localStorageClient.removeItem(weatherLocationChoiceKey);
    localStorageClient.removeItem(weatherSnapshotKey);
    if (previousKey === undefined) delete process.env.EXPO_PUBLIC_OPENWEATHER_API_KEY;
    else process.env.EXPO_PUBLIC_OPENWEATHER_API_KEY = previousKey;
    jest.useRealTimers();
  }
});
