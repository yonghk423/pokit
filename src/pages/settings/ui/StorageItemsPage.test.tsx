import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppAlert } from '@shared/lib/app-alert';
import { readStorageItems, type StorageItem } from '../lib/storageItems';
import { deleteStorageSelection } from '../lib/removeStorageItems';
import { StorageItemsPage } from './StorageItemsPage';

jest.mock('expo-router', () => ({
  useRouter: () => ({}),
  useFocusEffect: (callback: () => void) => jest.requireActual('react').useEffect(callback, [callback]),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../lib/storageItems', () => ({ readStorageItems: jest.fn() }));
jest.mock('../lib/removeStorageItems', () => ({ deleteStorageSelection: jest.fn() }));
jest.mock('../lib/storageUsage', () => ({ formatStorageBytes: (bytes: number) => String(bytes) }));
jest.mock('../lib/settingsPen', () => ({ SettingsPenIcon: () => null }));
jest.mock('@shared/lib/app-alert', () => ({ AppAlert: { alert: jest.fn() } }));

it('names the selected series, honors cancel and keeps the other season visible after confirmation', async () => {
  const spring: StorageItem = { id: 'pack:season-spring', pack: 'season-spring', name: 'season-spring',
    type: 'illustrations', title: '봄', bytes: 300, modified: 1, paths: [] };
  const summer: StorageItem = { ...spring, id: 'pack:season-summer', pack: 'season-summer', name: 'season-summer', title: '여름' };
  jest.mocked(readStorageItems).mockResolvedValue([spring, summer]);
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(<StorageItemsPage category="illustrationCalendars" />); });
  try {
    expect(screen.root.findAllByProps({ testID: 'storage-select-all' })).toHaveLength(0);
    expect(screen.root.findAllByProps({ accessibilityRole: 'checkbox' })).toHaveLength(0);
    const clear = screen.root.findByProps({ testID: 'delete-illustration-season-spring' });
    const confirmation = () => jest.mocked(AppAlert.alert).mock.calls.at(-1)![2]!;
    act(() => clear.props.onPress());
    expect(jest.mocked(AppAlert.alert).mock.calls.at(-1)![0]).toContain(spring.title);
    act(() => confirmation().find(button => button.style === 'cancel')?.onPress?.());
    expect(deleteStorageSelection).not.toHaveBeenCalled();
    act(() => clear.props.onPress());
    jest.mocked(readStorageItems).mockResolvedValueOnce([summer]);
    await act(async () => { confirmation().find(button => button.style === 'destructive')!.onPress?.(); });
    expect(deleteStorageSelection).toHaveBeenCalledWith('illustrationCalendars', new Set([spring.id]));
    expect(screen.root.findAllByProps({ testID: 'delete-illustration-season-spring' })).toHaveLength(0);
    expect(screen.root.findByProps({ testID: 'delete-illustration-season-summer' })).toBeDefined();
  } finally { act(() => screen.unmount()); }
});
