import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { initializeDiaryWritingGuide } from '@shared/lib/storage/diaryWritingGuideStorage';
import { AgendaGuideEnabled, CalendarAgendaToggleButton } from './CalendarAgendaToggle';

jest.mock('@shared/lib/i18n', () => ({ t: (key: string) => key, useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));

it('keeps the guide pending through time, swipes and restarts until tapped', () => {
  jest.useFakeTimers();
  initializeDiaryWritingGuide();
  const onToggle = jest.fn();
  const render = (enabled: boolean) => <AgendaGuideEnabled.Provider value={enabled}>
    <CalendarAgendaToggleButton color="#222" control={{ collapsed: false, onToggle }} />
  </AgendaGuideEnabled.Provider>;
  let tree!: ReactTestRenderer;
  const visible = () => tree.root.findAllByProps({ testID: 'calendar-agenda-guide' }).length > 0;
  try {
    act(() => { tree = create(render(false)); });
    act(() => { jest.advanceTimersByTime(1000); });
    expect(visible()).toBe(false);
    act(() => tree.update(render(true)));
    act(() => { jest.advanceTimersByTime(700); });
    expect(visible()).toBe(true);
    act(() => { jest.advanceTimersByTime(15000); });
    expect(visible()).toBe(true);
    act(() => tree.update(render(false)));
    expect(visible()).toBe(false);
    act(() => tree.update(render(true)));
    act(() => { jest.advanceTimersByTime(700); });
    expect(visible()).toBe(true);
    act(() => tree.unmount());
    initializeDiaryWritingGuide();
    act(() => { tree = create(render(true)); });
    act(() => { jest.advanceTimersByTime(700); });
    expect(visible()).toBe(true);
    expect(onToggle).not.toHaveBeenCalled();
    act(() => tree.root.findByProps({ testID: 'planner-agenda-toggle' }).props.onPress());
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(visible()).toBe(false);
    act(() => tree.unmount());
    initializeDiaryWritingGuide();
    act(() => { tree = create(render(true)); });
    act(() => { jest.advanceTimersByTime(1000); });
    expect(visible()).toBe(false);
  } finally {
    act(() => tree.unmount());
    jest.useRealTimers();
    localStorageClient.removeItem('pokit:agenda-guide:v1');
    localStorageClient.removeItem('pokit:diary-writing-guide:v1');
  }
});
