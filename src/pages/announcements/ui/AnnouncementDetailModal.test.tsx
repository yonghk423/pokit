import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Linking } from 'react-native';
import type { Announcement } from '@entities/announcement';
import { AppModal } from '@shared/ui/app-modal';
import { ThemedText } from '@shared/ui/themed-text';
import { AnnouncementDetailModal } from './AnnouncementDetailModal';

jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@shared/lib/haptics/tapHaptic', () => ({ tapHaptic: jest.fn() }));
jest.mock('@shared/ui/app-modal', () => ({ AppModal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/paper-grain', () => ({ PaperGrain: () => null }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));

const announcement: Announcement = {
  id: 'release', title: 'Daylight update', locale: 'ko', priority: 'important',
  body: '첫 문단\r\n• 두 번째 항목', linkUrl: null, publishedAt: '2026-12-21T00:00:00Z', expiresAt: null,
};
const date = '2026년 12월 21일';

it('shows the date without a priority label and closes from Confirm or system back', () => {
  const onClose = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<AnnouncementDetailModal announcement={announcement} publishedAt={date} onClose={onClose} />);
  });
  expect(tree.root.findAllByType(ThemedText).map(node => node.props.children)).toEqual([
    'announcements.title', date, announcement.title, '첫 문단', '• ', '두 번째 항목', 'common.confirm',
  ]);
  act(() => tree.root.findByProps({ accessibilityRole: 'button' }).props.onPress());
  act(() => tree.root.findByType(AppModal).props.onRequestClose());
  expect(onClose).toHaveBeenCalledTimes(2);
  act(() => tree.unmount());
});

it('keeps the optional announcement link separate from the close action', () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  const linkUrl = 'https://example.com/update';
  const onClose = jest.fn();
  let tree!: ReactTestRenderer;
  try {
    act(() => {
      tree = create(<AnnouncementDetailModal announcement={{ ...announcement, linkUrl }} publishedAt={date} onClose={onClose} />);
    });
    act(() => tree.root.findByProps({ accessibilityRole: 'link' }).props.onPress());
    expect(open).toHaveBeenCalledWith(linkUrl);
    expect(onClose).not.toHaveBeenCalled();
  } finally {
    open.mockRestore();
    act(() => tree.unmount());
  }
});
