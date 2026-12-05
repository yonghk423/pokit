import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { NativeModules, Platform, StyleSheet, Text } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import { CalendarWidgetHost, HeroCalendarWidgetSync } from './HeroCalendarWidgetSync';
import { updateCalendarWidget, updateCalendarWidgetAfterPhotoDeletion } from '../model/calendarWidgetSnapshot';
import type { ComicDiary } from '../lib/heroDiaryStorage';
import { LargeWidgetCalendar } from './LargeWidgetCalendar';
import { CalendarPaper } from './HeroCalendarDesigns';
import { setCalendarPhotosHidden } from '@shared/lib/calendarLayoutPreferences';
jest.mock('../lib/calendarStoreDownload', () => ({ diaryImages: {} }));
jest.mock('./HeroCalendarDesigns', () => ({ CalendarPaper: () => null }));
jest.mock('../model/heroCalendarDesign', () => ({ CITY_CALENDAR_THEMES: [], useHeroCalendarCover: () => null }));
jest.mock('./WeatherSummary', () => ({ getCalendarWeatherReport: () => null }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(async () => 'file:///widget.png'), releaseCapture: jest.fn() }));
const props = { design: 'photo' as const, month: new Date(2026, 10, 1), today: new Date(2026, 10, 10), diaries: [], eventDates: ['2026-11-10'] };
let tree: ReactTestRenderer | undefined;
const originalOS = Platform.OS;
beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' }); });
afterEach(() => { if (tree) act(() => tree!.unmount()); tree = undefined; delete NativeModules.PokitWidgetSync; Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS }); jest.clearAllTimers(); jest.useRealTimers(); });
it('renders the selected design with diary dates and copies the image before releasing it', async () => {
  const sync = jest.fn(async () => undefined);
  NativeModules.PokitWidgetSync = { syncCalendarWidgetImage: sync };
  act(() => { tree = create(<HeroCalendarWidgetSync {...props} />); });
  expect(tree!.root.findAllByType(CalendarPaper)[0].props).toEqual(expect.objectContaining({ design: 'photo', month: props.month, eventDates: props.eventDates }));
  await act(async () => { jest.advanceTimersByTime(400); });
  expect(captureRef).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ useRenderInContext: true }));
  expect(sync).toHaveBeenCalledWith('file:///widget.png', '2026-11');
  expect(releaseCapture).toHaveBeenCalledWith('file:///widget.png');
  expect(sync.mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(releaseCapture).mock.invocationCallOrder[0]);
});
it('does not attempt capture in a build without the native bridge', async () => {
  act(() => { tree = create(<HeroCalendarWidgetSync {...props} />); });
  await act(async () => { jest.advanceTimersByTime(4000); });
  expect(tree!.toJSON()).toBeNull();
  expect(captureRef).not.toHaveBeenCalled();
});
it('cancels pending renders when the calendar closes', async () => {
  NativeModules.PokitWidgetSync = { syncCalendarWidgetImage: jest.fn() };
  act(() => { tree = create(<HeroCalendarWidgetSync {...props} />); });
  act(() => tree!.unmount()); tree = undefined;
  await act(async () => { jest.advanceTimersByTime(4000); });
  expect(captureRef).not.toHaveBeenCalled();
});

it('captures a settled calendar once and refreshes when its content changes', async () => {
  NativeModules.PokitWidgetSync = { syncCalendarWidgetImage: jest.fn(async () => undefined) };
  act(() => { tree = create(<HeroCalendarWidgetSync {...props} />); });
  await act(async () => { jest.advanceTimersByTime(400); });
  await act(async () => { jest.advanceTimersByTime(4000); });
  expect(captureRef).toHaveBeenCalledTimes(1);
  act(() => { tree!.update(<HeroCalendarWidgetSync {...props} eventDates={['2026-11-11']} />); });
  await act(async () => { jest.advanceTimersByTime(400); });
  expect(captureRef).toHaveBeenCalledTimes(2);
});

it('prepares only the large calendar', () => {
  NativeModules.PokitWidgetSync = { syncCalendarWidgetImageForFamily: jest.fn() };
  act(() => { tree = create(<HeroCalendarWidgetSync {...props} />); });
  const calendars = tree!.root.findAllByType(CalendarPaper);
  expect(calendars.map(calendar => calendar.props.widgetSize)).toEqual(['large']);
  expect(calendars.map(calendar => calendar.props.layoutHeight)).toEqual([346]);
});

it('replaces the large widget snapshot when the photo visibility preference changes', async () => {
  const diaries = [{ id: 'record', date: '2026-11-09', scenes: [{ id: 'photo', artworkUri: 'file:///saved.jpg' }] }] as any;
  const sync = jest.fn(async () => undefined);
  NativeModules.PokitWidgetSync = { syncCalendarWidgetImageForFamily: sync };
  act(() => { setCalendarPhotosHidden(false); tree = create(<HeroCalendarWidgetSync {...props} design="poster-collection-02" diaries={diaries} eventDates={['2026-11-09']} />); });
  try {
    await act(async () => { jest.advanceTimersByTime(400); });
    expect(sync).not.toHaveBeenCalled();
    act(() => { tree!.root.findByProps({ testID: 'large-widget-background' }).props.onDisplay(); });
    await act(async () => { jest.advanceTimersByTime(400); });
    expect(sync).toHaveBeenCalledTimes(1);
    expect(tree!.root.findByProps({ testID: 'widget-photo-2026-11-09' })).toBeDefined();
    expect(tree!.root.findByProps({ testID: 'widget-event-2026-11-09' })).toBeDefined();
    act(() => setCalendarPhotosHidden(true));
    expect(tree!.root.findByType(LargeWidgetCalendar).props.diaries[0].scenes[0].artworkUri).toBeUndefined();
    expect(tree!.root.findAllByProps({ testID: 'widget-photo-2026-11-09' })).toHaveLength(0);
    expect(tree!.root.findByProps({ testID: 'widget-record-2026-11-09' })).toBeDefined();
    expect(tree!.root.findByProps({ testID: 'widget-event-2026-11-09' })).toBeDefined();
    await act(async () => { jest.advanceTimersByTime(400); });
    expect(sync.mock.calls.slice(1)).toEqual([
      ['file:///widget.png', '2026-11', 'large'],
    ]);
    expect(diaries[0].scenes[0].artworkUri).toBe('file:///saved.jpg');
    act(() => setCalendarPhotosHidden(false));
    expect(tree!.root.findByType(LargeWidgetCalendar).props.diaries[0].scenes[0].artworkUri).toBe('file:///saved.jpg');
    await act(async () => { jest.advanceTimersByTime(400); });
    expect(sync).toHaveBeenCalledTimes(3);
    expect(tree!.root.findByProps({ testID: 'widget-photo-2026-11-09' })).toBeDefined();
  } finally { act(() => setCalendarPhotosHidden(false)); }
});

it('waits for the newly selected collection before replacing the large snapshot', async () => {
  const sync = jest.fn();
  NativeModules.PokitWidgetSync = { syncCalendarWidgetImageForFamily: sync };
  act(() => { tree = create(<HeroCalendarWidgetSync {...props} design="season-summer-01" />); });
  const background = () => tree!.root.findByProps({ testID: 'large-widget-background' });
  act(() => background().props.onDisplay());
  act(() => { tree!.update(<HeroCalendarWidgetSync {...props} design="city-animation-everyday-01" />); });
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(sync).not.toHaveBeenCalled();
  act(() => background().props.onDisplay());
  await act(async () => { jest.advanceTimersByTime(400); });
  expect(sync).toHaveBeenCalledTimes(1);
  expect(tree!.root.findByProps({ testID: 'widget-event-2026-11-10' })).toBeDefined();
  expect(tree!.root.findByProps({ testID: 'widget-date-2026-11-30' })).toBeDefined();
});

it.each(['mint-sneakers', 'ivory-paper', 'bold'] as const)('uses English weekdays and translucent year ink for %s', design => {
  NativeModules.PokitWidgetSync = { syncCalendarWidgetImageForFamily: jest.fn() };
  act(() => { tree = create(<HeroCalendarWidgetSync {...props} design={design} />); });
  const labels = tree!.root.findAllByType(Text);
  const values = labels.map(label => label.props.children);
  expect(values.filter(value => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].includes(value))).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  const year = labels.find(label => label.props.children === 2026);
  expect(StyleSheet.flatten(year?.props.style).color).toMatch(/99$/);
  if (design === 'bold') expect(values).toContain('Nov');
});

it('updates the watercolor widget heading when the displayed month changes', () => {
  NativeModules.PokitWidgetSync = { syncCalendarWidgetImageForFamily: jest.fn() };
  act(() => { tree = create(<HeroCalendarWidgetSync {...props} design="textured-watercolor-01" />); });
  const heading = () => tree!.root.findByProps({ numberOfLines: 1 }).props.children.props.children;
  expect(heading()).toEqual([expect.objectContaining({ props: expect.objectContaining({ children: 2026 }) }), ' Nov']);
  act(() => { tree!.update(<HeroCalendarWidgetSync {...props} design="textured-watercolor-01" month={new Date(2027, 0, 1)} />); });
  expect(heading()).toEqual([expect.objectContaining({ props: expect.objectContaining({ children: 2027 }) }), ' Jan']);
});

it('publishes a photo deletion from the root host without reopening the calendar', async () => {
  const red = { id: 'red', date: '2026-11-08', scenes: [{ artworkUri: 'file:///red.jpg' }] };
  const blue = { id: 'blue', date: '2026-11-11', scenes: [{ artworkUri: 'file:///blue.jpg' }] };
  const diaries = [red, blue] as unknown as ComicDiary[];
  const sync = jest.fn(async () => undefined);
  NativeModules.PokitWidgetSync = { syncCalendarWidgetImageForFamily: sync };
  act(() => {
    updateCalendarWidget({ ...props, design: 'bold', diaries });
    tree = create(<CalendarWidgetHost />);
  });
  act(() => tree!.root.findByProps({ testID: 'large-widget-background' }).props.onDisplay());
  expect(tree!.root.findByProps({ testID: 'widget-photo-2026-11-08' })).toBeDefined();
  let finished = false;
  let updated: Promise<void>;
  act(() => {
    updated = updateCalendarWidgetAfterPhotoDeletion([
      { ...red, scenes: [{ artworkUri: undefined }] }, blue,
    ] as unknown as ComicDiary[], 'bold').then(() => { finished = true; });
  });
  await act(async () => { jest.advanceTimersByTime(400); });
  expect(finished).toBe(false);
  expect(sync).not.toHaveBeenCalled();
  expect(tree!.root.findAllByProps({ testID: 'widget-photo-2026-11-08' })).toHaveLength(0);
  const retained = tree!.root.findByProps({ testID: 'widget-photo-2026-11-11' });
  act(() => retained.findAll(node => node.props.source?.uri === 'file:///blue.jpg' && typeof node.props.onDisplay === 'function')[0].props.onDisplay());
  await act(async () => { jest.advanceTimersByTime(400); await updated!; });
  expect(finished).toBe(true);
  expect(sync).toHaveBeenCalledWith('file:///widget.png', '2026-11', 'large');
  expect(tree!.root.findByProps({ testID: 'widget-photo-2026-11-11' })).toBeDefined();
});
