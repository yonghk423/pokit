import { measureCalendarViewport } from './heroCalendarBackgroundTestUtils';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Image } from 'expo-image';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { copyAsync } from 'expo-file-system/legacy';
import { setCalendarPhotosHidden } from '@shared/lib/calendarLayoutPreferences';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { newComicScene } from '../lib/heroDayStorage';
import { updateCalendarWidget } from '../model/calendarWidgetSnapshot';
import { CalendarNotesHint } from './CalendarNotesHint';
import { HeroCalendarBackground } from './HeroCalendarBackground';
import { CalendarPaper, HeroCalendarDesigns } from './HeroCalendarDesigns';

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), UIImagePickerPresentationStyle: { FULL_SCREEN: 'fullScreen' } }));
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///documents/',
  makeDirectoryAsync: jest.fn(async () => {}),
  copyAsync: jest.fn(async () => {}),
  deleteAsync: jest.fn(async () => {}),
}));

it('applies a collection choice to the live calendar and restores it on remount with working dates', async () => {
  const onSelectDate = jest.fn();
  const common = { today: new Date(2026, 10, 9), month: new Date(2026, 10, 1), diaries: [], onSelectDate };
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<><HeroCalendarDesigns {...common} /><HeroCalendarBackground date={common.today} month={common.month} diaries={[]} isDark={false} onSelectDate={onSelectDate} /></>); });
  try {
    await act(async () => { await tree.root.findByProps({ testID: 'calendar-store-item-photo' }).props.onPress(); });
    await measureCalendarViewport(tree, 375, 580);
    const live = tree.root.findAllByType(CalendarPaper).find(paper => !paper.props.miniature)!;
    expect(live.props.design).toBe('photo');
    act(() => live.findByProps({ testID: 'calendar-paper-day-2026-11-09' }).props.onPress());
    expect(onSelectDate).toHaveBeenCalledWith('2026-11-09');
    act(() => tree.unmount());
    act(() => { tree = create(<HeroCalendarBackground date={common.today} month={common.month} diaries={[]} isDark={false} onSelectDate={onSelectDate} />); });
    await measureCalendarViewport(tree, 375, 580);
    expect(tree.root.findByType(CalendarPaper).props.design).toBe('photo');
    expect(tree.root.findByType(CalendarPaper).props.layoutWidth).toBe(375);
  } finally { act(() => tree.unmount()); }
});

it('starts with an empty cover and saves only the user-selected monthly photo', async () => {
  localStorageClient.setJson('pokit:calendar-design', 'photo');
  localStorageClient.setItemRaw('pokit:calendar-notes-opened-v1', 'opened');
  jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///picked.jpg', width: 1000, height: 1200 }] });
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroCalendarBackground date={new Date(2026, 10, 9)} month={new Date(2026, 10, 1)} isDark={false} diaries={[]} onSelectDate={jest.fn()} />); });
  try {
    await measureCalendarViewport(tree, 320, 460);
    expect(tree.root.findByType(CalendarPaper).props.layoutHeight).toBe(460);
    expect(tree.root.findAllByProps({ testID: 'calendar-cover-image' })).toHaveLength(0);
    await act(async () => { tree.root.findByProps({ testID: 'calendar-cover-picker' }).props.onPress(); });
    expect(launchImageLibraryAsync).toHaveBeenCalledTimes(1);
    const saved = localStorageClient.getJson('pokit:calendar-cover:2026-11');
    expect(saved).toMatch(/^file:\/\/\/documents\/calendar-covers\/2026-11-\d+\.jpg$/);
    expect(copyAsync).toHaveBeenCalledWith({ from: 'file:///picked.jpg', to: saved });
    const cover = tree.root.findByProps({ testID: 'calendar-cover-image' });
    expect(cover.findByType(Image).props.source.uri).toBe(saved);
    jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
    await act(async () => { tree.root.findByProps({ testID: 'calendar-cover-picker' }).props.onPress(); });
    expect(copyAsync).toHaveBeenCalledTimes(1);
    expect(localStorageClient.getJson('pokit:calendar-cover:2026-11')).toBe(saved);
  } finally { act(() => tree.unmount()); }
});

it.each([[320, 460], [430, 800], [740, 300]])('fits the default design in a %s by %s canvas on its first measured render', async (width, height) => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCalendarBackground date={new Date(2026, 10, 9)} month={new Date(2026, 10, 1)} isDark={false} diaries={[]} onSelectDate={jest.fn()} />); });
  try {
    expect(tree.root.findAllByType(CalendarPaper)).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'hero-calendar-applied-design' }).props.style.marginTop).toBeGreaterThanOrEqual(8);
    await measureCalendarViewport(tree, width, height);
    const paper = tree.root.findByType(CalendarPaper);
    expect(paper.props.design).toBe('basic-cream');
    expect(paper.props.layoutWidth).toBe(width);
    expect(paper.props.layoutHeight).toBe(height - 44);
    act(() => tree.root.findByType(CalendarNotesHint).props.onOpen());
    expect(tree.root.findByType(CalendarPaper).props.layoutHeight).toBe(height);
  } finally { act(() => tree.unmount()); }
});

it('keeps month navigation inside the selected calendar design', async () => {
  const previous = jest.fn(), next = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCalendarBackground date={new Date(2026, 10, 9)} month={new Date(2026, 10, 1)} isDark={false} diaries={[]} onSelectDate={jest.fn()} onPreviousMonth={previous} onNextMonth={next} />); });
  try {
    await measureCalendarViewport(tree, 375, 580);
    const paper = tree.root.findByType(CalendarPaper);
    expect(paper.props.hideMonthHeading).not.toBe(true);
    act(() => paper.findByProps({ accessibilityLabel: '이전 달' }).props.onPress());
    act(() => paper.findByProps({ accessibilityLabel: '다음 달' }).props.onPress());
    expect(previous).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
  } finally { act(() => tree.unmount()); }
});

it('hides only main calendar thumbnails while preserving records and restoring photos when enabled', async () => {
  const diaries = [{ id: 'record', title: 'Diary', date: '2026-11-09', createdAt: 1, updatedAt: 1, characterId: 'protagonist-1', scenes: [{ ...newComicScene('Title'), memo: 'Writing', artworkUri: 'file:///photo.jpg' }] }];
  let tree!: ReactTestRenderer;
  act(() => { setCalendarPhotosHidden(false); tree = create(<HeroCalendarBackground date={new Date(2026, 10, 9)} month={new Date(2026, 10, 1)} isDark={false} diaries={diaries} onSelectDate={jest.fn()} />); });
  try {
    await measureCalendarViewport(tree, 375, 580);
    expect(tree.root.findByType(CalendarPaper).props.diaries[0].scenes[0].artworkUri).toBe('file:///photo.jpg');
    act(() => setCalendarPhotosHidden(true));
    const displayed = tree.root.findByType(CalendarPaper).props.diaries;
    expect(displayed[0].scenes[0].artworkUri).toBeUndefined();
    expect(displayed[0].scenes[0].memo).toBe('Writing');
    expect(updateCalendarWidget).toHaveBeenLastCalledWith(expect.objectContaining({ diaries }));
    expect(diaries[0].scenes[0].artworkUri).toBe('file:///photo.jpg');
    act(() => setCalendarPhotosHidden(false));
    expect(tree.root.findByType(CalendarPaper).props.diaries).toBe(diaries);
  } finally { act(() => { tree.unmount(); setCalendarPhotosHidden(false); }); }
});
