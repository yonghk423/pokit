import { deleteNoteArchiveMonth } from '../lib/heroNoteArchive';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppAlert } from '@shared/lib/app-alert';
import { HeroHistoryPackets } from './HeroHistoryPackets';
import { SettingsIconButton } from './SettingsIconButton';
jest.mock('../lib/heroNoteArchive', () => ({ deleteNoteArchiveMonth: jest.fn() }));
jest.mock('react-native-purchases', () => ({ __esModule: true, default: {} }));
jest.mock('react-native-purchases-ui', () => ({}));
jest.mock('../model/heroTrashBinStyle', () => ({ useHeroTrashBinStyle: () => 'mesh' }));
jest.mock('../model/diaryTheme', () => ({ useDiaryTheme: () => undefined }));
jest.mock('./HeroCanvasNote', () => ({ HeroCanvasNote: () => null }));
jest.mock('./HeroNoteArchive', () => ({ HeroNoteArchive: 'NoteArchive' }));
jest.mock('@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker', () => ({ NativeHhmmWheelPicker: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockSettingsPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: mockSettingsPush }),
}));
jest.mock('./HeroDayBoard', () => ({ ComicDayBoard: 'SceneDeck' }));
jest.mock('./HeroHistorySceneDetail', () => ({ HeroHistorySceneDetail: () => <>{jest.requireActual('react').createElement(jest.requireActual('react-native').View, { testID: 'history-scene-detail' })}</> }));
jest.mock('@shared/ui/app-modal', () => ({ AppModal: jest.requireActual('react-native').Modal }));

it('opens settings from both archive tabs', () => {
  mockSettingsPush.mockClear();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroHistoryPackets diaries={[]} onCreate={jest.fn()} onDeleteMany={jest.fn()} onUpdateScene={jest.fn()} />); });
  const openSettings = () => {
    const button = tree.root.findByType(SettingsIconButton).findAll(node => node.props.accessibilityRole === 'button' && typeof node.props.onPress === 'function')[0];
    expect(button).toBeDefined();
    act(() => button!.props.onPress());
  };
  try {
    openSettings();
    act(() => tree.root.findAllByProps({ testID: 'archive-tab-notes' })[0].props.onPress());
    openSettings();
    expect(mockSettingsPush.mock.calls).toEqual([['/settings'], ['/settings']]);
  } finally { act(() => tree.unmount()); }
});

it('keeps a month intact until deletion is confirmed and deletes only its records', () => {
  const alert = jest.spyOn(AppAlert, 'alert').mockImplementation(() => {});
  const remove = jest.fn();
  const diaries = ['one', 'two'].map((id, index) => ({ id, title: id, characterId: 'protagonist-1', scenes: [], createdAt: new Date(2026, 10, 6 + index, 12).getTime(), updatedAt: 0 }));
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroHistoryPackets diaries={diaries} onCreate={jest.fn()} onDeleteMany={remove} onUpdateScene={jest.fn()} />); });
  try {
    act(() => tree.root.findAllByProps({ testID: 'history-selection-toggle' })[0].props.onPress());
    act(() => tree.root.findAll(node => typeof node.props.accessibilityLabel === 'string' && node.props.accessibilityLabel.startsWith('NOVEMBER 2026,') && typeof node.props.onPress === 'function')[0].props.onPress());
    act(() => tree.root.findAllByProps({ testID: 'history-delete-selected' })[0].props.onPress());
    expect(remove).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2]!;
    act(() => buttons.find(b => b.style === 'cancel')?.onPress?.());
    expect(remove).not.toHaveBeenCalled();
    act(() => buttons.find(b => b.style === 'destructive')?.onPress?.());
    expect(remove).toHaveBeenCalledWith(['one', 'two']);
  } finally { act(() => tree.unmount()); alert.mockRestore(); }
});

it('opens scene detail inside history and keeps its card browser mounted', () => {
  const { newComicScene } = jest.requireActual('../lib/heroDayStorage');
  const scene = { ...newComicScene(''), title: '기록', memo: '메모', image: '01-wakeup' };
  const diary = { id: 'past', title: '지난 기록', characterId: 'protagonist-1', scenes: [scene], createdAt: new Date(2026, 10, 6, 12).getTime(), updatedAt: 0 };
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroHistoryPackets diaries={[diary]} onCreate={jest.fn()} onDeleteMany={jest.fn()} onUpdateScene={jest.fn()} />); });
  try {
    act(() => tree.root.findAll(node => typeof node.props.accessibilityLabel === 'string' && node.props.accessibilityLabel.startsWith('NOVEMBER 2026,') && typeof node.props.onPress === 'function')[0].props.onPress());
    const deck = tree.root.findByType('SceneDeck' as never);
    expect(deck.props.syncMainState).toBe(false);
    expect(deck.props.presentationOverride).toBeUndefined();
    act(() => deck.props.onOpen(`past:${scene.id}`));
    expect(tree.root.findAllByProps({ testID: 'history-scene-detail' }).length).toBeGreaterThan(0);
    expect(tree.root.findByType('SceneDeck' as never)).toBeTruthy();
  } finally { act(() => tree.unmount()); }
});

it('combines different dates and protagonists into one photo list for the month', () => {
  const { newComicScene } = jest.requireActual('../lib/heroDayStorage');
  const createdAt = new Date(2026, 10, 10, 12).getTime();
  const diaries = ['protagonist-1', 'protagonist-2', 'protagonist-3'].map((characterId, index) => ({ id: `diary-${index}`, title: `Record ${index}`, characterId, scenes: [{ ...newComicScene(`Photo ${index}`), image: '01-wakeup' }], createdAt: createdAt + index * 86400000, updatedAt: createdAt }));
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroHistoryPackets diaries={diaries} onCreate={jest.fn()} onDeleteMany={jest.fn()} onUpdateScene={jest.fn()} />); });
  try {
    act(() => tree.root.findAll(node => node.props.accessibilityLabel === 'NOVEMBER 2026, 3 entries' && typeof node.props.onPress === 'function')[0].props.onPress());
    const deck = tree.root.findByType('SceneDeck' as never);
    expect(deck.props.items).toHaveLength(3);
    expect(deck.props.overviewOpen).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'history-header-toggle-date-grid' })).toHaveLength(0);
    expect(tree.root.findByType('SceneDeck' as never).props.presentationOverride).toBeUndefined();
    expect(deck.props.items.map((item: { key: string }) => item.key)).toEqual(diaries.map(diary => `${diary.id}:${diary.scenes[0].id}`));
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Record 1' })).toHaveLength(0);
  } finally { act(() => tree.unmount()); }
});

it('shows monthly packets within a year and moves a full year with the header arrows', () => {
  const diaries = ['2026-11-01', '2026-10-08', '2025-11-02'].map((date, index) => ({ id: String(index), title: date, date, characterId: 'protagonist-1', scenes: [], createdAt: new Date(`${date}T12:00:00`).getTime(), updatedAt: 0 }));
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroHistoryPackets diaries={diaries} onCreate={jest.fn()} onDeleteMany={jest.fn()} onUpdateScene={jest.fn()} />); });
  const packets = () => tree.root.findAll(node => typeof node.props.accessibilityLabel === 'string' && node.props.accessibilityLabel.endsWith(', 0 entries') && typeof node.props.onPress === 'function').map(node => node.props.accessibilityLabel);
  expect(packets()).toEqual(['NOVEMBER 2026, 0 entries', 'OCTOBER 2026, 0 entries']);
  act(() => tree.root.findAllByProps({ testID: 'history-previous-year' })[0].props.onPress());
  expect(packets()).toEqual(['NOVEMBER 2025, 0 entries']);
  act(() => tree.root.findAllByProps({ testID: 'history-next-year' })[0].props.onPress());
  expect(packets()).toEqual(['NOVEMBER 2026, 0 entries', 'OCTOBER 2026, 0 entries']);
  act(() => tree.unmount());
});

it('starts an upload for the day picked in the open month, including days without an entry', () => {
  const onCreate = jest.fn();
  const diary = { id: 'one', date: '2026-11-18', title: '', characterId: 'protagonist-1', scenes: [], createdAt: 1, updatedAt: 1 };
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroHistoryPackets diaries={[diary]} onCreate={onCreate} onDeleteMany={jest.fn()} onUpdateScene={jest.fn()} />); });
  try {
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'NOVEMBER 2026, 0 entries' })[0].props.onPress());
    act(() => tree.root.findByType('SceneDeck' as never).props.onAdd());
    act(() => tree.root.findAllByProps({ testID: 'polaroid-date-day-7' })[0].props.onPress());
    expect(onCreate).toHaveBeenCalledWith('2026-11-07');
  } finally { act(() => tree.unmount()); }
});


it('switches between photos and notes while preserving the selected year', () => {
  let tree!: ReactTestRenderer;
  const diaries = [{ id: 'past', title: 'Past', date: '2025-11-01', characterId: 'protagonist-1', scenes: [], createdAt: 1, updatedAt: 1 }];
  act(() => { tree = create(<HeroHistoryPackets diaries={diaries} onCreate={jest.fn()} onDeleteMany={jest.fn()} onUpdateScene={jest.fn()} />); });
  try {
    act(() => tree.root.findAllByProps({ testID: 'archive-tab-notes' })[0].props.onPress());
    expect(tree.root.findByType('NoteArchive' as never).props.year).toBe(2025);
    expect(tree.root.findAllByProps({ testID: 'history-selection-toggle' }).length).toBeGreaterThan(0);
    act(() => tree.root.findAllByProps({ testID: 'history-next-year' })[0].props.onPress());
    expect(tree.root.findByType('NoteArchive' as never).props.year).toBe(2026);
    act(() => tree.root.findAllByProps({ testID: 'archive-tab-photo' })[0].props.onPress());
    expect(tree.root.findAllByType('NoteArchive' as never)).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'history-selection-toggle' }).length).toBeGreaterThan(0);
  } finally { act(() => tree.unmount()); }
});

it('selects multiple notebooks and deletes them together only after confirmation', () => {
  const alert = jest.spyOn(AppAlert, 'alert').mockImplementation(() => {});
  const removePhotos = jest.fn();
  const diaries = [{ id: 'one', date: '2026-11-18', title: '', characterId: 'protagonist-1', scenes: [], createdAt: 1, updatedAt: 1 }];
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroHistoryPackets diaries={diaries} onCreate={jest.fn()} onDeleteMany={removePhotos} onUpdateScene={jest.fn()} />); });
  try {
    act(() => tree.root.findAllByProps({ testID: 'archive-tab-notes' })[0].props.onPress());
    act(() => tree.root.findAllByProps({ testID: 'history-selection-toggle' })[0].props.onPress());
    const archive = () => tree.root.findByType('NoteArchive' as never);
    expect(archive().props.selecting).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'history-delete-selected' })[0].props.disabled).toBe(true);
    act(() => archive().props.onToggleMonth('2026-11'));
    act(() => archive().props.onToggleMonth('2026-10'));
    act(() => archive().props.onToggleMonth('2026-09'));
    act(() => archive().props.onToggleMonth('2026-09'));
    expect(archive().props.selectedMonths).toEqual(['2026-11', '2026-10']);
    act(() => tree.root.findAllByProps({ testID: 'history-delete-selected' })[0].props.onPress());
    expect(deleteNoteArchiveMonth).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2]!;
    act(() => buttons.find(b => b.style === 'cancel')?.onPress?.());
    expect(deleteNoteArchiveMonth).not.toHaveBeenCalled();
    act(() => buttons.find(b => b.style === 'destructive')?.onPress?.());
    expect(jest.mocked(deleteNoteArchiveMonth).mock.calls.map(([month]) => month)).toEqual(['2026-11', '2026-10']);
    expect(removePhotos).not.toHaveBeenCalled();
    expect(archive().props.selecting).toBe(false);
    expect(archive().props.selectedMonths).toEqual([]);
  } finally { act(() => tree.unmount()); alert.mockRestore(); }
});
