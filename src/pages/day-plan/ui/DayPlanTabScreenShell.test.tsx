import { useContext, useLayoutEffect, type ReactElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { DayPlanTabScreenShell } from './DayPlanTabScreenShell';
import { DayPlanComposerKeyboardContext, DayPlanHeaderCenterActionsContext, DayPlanWeatherActionsContext, useDayPlanHeaderActions } from '../model/dayPlanHeaderActions';
import { applyHeroCalendarDesign, readHeroCalendarDesign, setCalendarBackdropVisible } from '../model/heroCalendarDesign';
import { DayPlanLayoutModeTabs } from './DayPlanLayoutModeTabs';
import { palette } from '../lib/dayPlanPalette';
import { PlanModeSwitch } from './PlanModeSwitch';

let mockSafeTop = 0;
let mockWeatherAvailable = true;
let mockPlanMode = 'priority';
let mockSegments = ['(tabs)', 'day-plan'];
jest.mock('@features/subscriptions', () => ({
  useSubscriptionStore: Object.assign(
    (select: (state: object) => unknown) => select({ itemProducts: new Set(['daylight.item.jet_black']) }),
    { getState: () => ({ itemProducts: new Set(['daylight.item.jet_black']) }) },
  ),
}));
jest.mock('@features/subscriptions/lib/downloadClient', () => ({ invokeDownload: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }), useSegments: () => mockSegments, useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: mockSafeTop }) }));
jest.mock('@entities/day-plan', () => ({ consumePendingWidgetPlanMode: jest.fn(async () => null), useDayPlanDraftStore: (selector: (state: unknown) => unknown) => selector({ planMode: mockPlanMode, setPlanMode: jest.fn() }) }));
jest.mock('@shared/lib/hooks/use-color-scheme', () => ({ useColorScheme: () => 'light' }));
jest.mock('@shared/lib/i18n/hooks/useTranslation', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@shared/ui/handdrawn-frame', () => ({ HanddrawnFrame: () => null }));
jest.mock('@shared/ui/paper-grain', () => ({ PaperGrain: () => null }));
jest.mock('@shared/ui/header-icon', () => ({ HeaderIcon: () => null }));
jest.mock('./WeatherSummary', () => ({ WeatherSummary: () => {
  const { useTutorialGuideLayer } = jest.requireActual('@shared/ui/tutorial-guide-layer');
  const NativeView = jest.requireActual('react-native').View;
  const guideOwner = useTutorialGuideLayer();
  return mockWeatherAvailable ? <NativeView testID="weather-guide-owner" guideOwner={guideOwner} style={{ height: 28 }} /> : null;
} }));
jest.mock('./SettingsTopBarButton', () => ({ SettingsTopBarButton: () => {
  const NativeView = jest.requireActual('react-native').View;
  return <NativeView testID="fixed-settings" />;
} }));

function RegisterActions({ onPress }: { onPress: () => void }) {
  const register = useDayPlanHeaderActions();
  useLayoutEffect(() => {
    register?.(<Pressable testID="layout-control" onPress={onPress} />);
    return () => register?.(null);
  }, [register, onPress]);
  return <View testID="daily-content" />;
}

it('hosts daily layout controls in the settings row and hides them in other modes', async () => {
  mockPlanMode = 'priority';
  const onPress = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<DayPlanTabScreenShell><RegisterActions onPress={onPress} /></DayPlanTabScreenShell>); });
  const host = tree.root.findAll(node => node.props.testID === 'day-plan-header-layout-actions')[0];
  expect(host).toBeDefined();
  expect(tree.root.findAll(node => node.props.accessibilityLabel === 'planMode.quickMemo')).toHaveLength(0);
  // There are other plan-mode controls, so locate the registered action by its stable ID.
  const action = tree.root.findAll(node => node.props.testID === 'layout-control' && typeof node.props.onPress === 'function')[0];
  act(() => action.props.onPress());
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(tree.root.findAllByType(View).some(node => node.props.testID === 'fixed-settings')).toBe(true);
  mockPlanMode = 'quickMemo';
  await act(async () => tree.update(<DayPlanTabScreenShell><RegisterActions onPress={onPress} /></DayPlanTabScreenShell>));
  expect(tree.root.findAll(node => node.props.testID === 'layout-control')).toHaveLength(0);
  expect(tree.root.findAllByType(View).some(node => node.props.testID === 'fixed-settings')).toBe(true);
  act(() => tree.unmount());
});

it('keeps diary and cards available while hiding paused daily layouts', async () => {
  const onCards = jest.fn();
  const onCircle = jest.fn();
  const onList = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<DayPlanLayoutModeTabs mode="bag" c={palette(false)} isDark={false} showCircularTimetable onSelectMode={onList} onSelectCards={onCards} onSelectCircular={onCircle} onSelectComic={jest.fn()} cardsActive />); });
  const tabs = tree.root.findAll(node => typeof node.type === 'string' && node.props.accessibilityRole === 'tab');
  expect(tabs).toHaveLength(2);
  expect(onCircle).not.toHaveBeenCalled();
  expect(onList).not.toHaveBeenCalled();
  // Selected cards remain selected when re-pressed; the other tab is the diary.
  expect(tabs[1].props.accessibilityState.selected).toBe(true);
  act(() => tree.unmount());
});


it.each(['day-plan', 'comic-day'])('keeps %s header ownership while another tab becomes active', async tabName => {
  mockPlanMode = 'priority';
  mockSegments = ['(tabs)', tabName];
  const onPress = jest.fn();
  let tree!: ReactTestRenderer;
  const render = () => <DayPlanTabScreenShell tabName={tabName}><RegisterActions onPress={onPress} /></DayPlanTabScreenShell>;
  await act(async () => { tree = create(render()); });
  expect(tree.root.findByType(PlanModeSwitch).props.fixedMiddle).toBe(tabName === 'comic-day');
  mockSegments = ['(tabs)', tabName === 'comic-day' ? 'day-plan' : 'comic-day'];
  await act(async () => { tree.update(render()); });
  expect(tree.root.findByType(PlanModeSwitch).props.fixedMiddle).toBe(tabName === 'comic-day');
  expect(tree.root.findByType(PlanModeSwitch).props.middle).not.toBeNull();
  act(() => { tree.unmount(); });
  mockSegments = ['(tabs)', 'day-plan'];
});


it.each(['bold', 'basic-cream', 'jet-black'] as const)('keeps the %s header steady as weather loads and fails', async design => {
  const previousDesign = readHeroCalendarDesign();
  act(() => applyHeroCalendarDesign(design));
  mockWeatherAvailable = false;
  mockPlanMode = 'priority';
  let tree!: ReactTestRenderer;
  const render = (withTitle: boolean) => <DayPlanTabScreenShell tabName="comic-day">{withTitle ? <RegisterActions onPress={jest.fn()} /> : <View />}</DayPlanTabScreenShell>;
  await act(async () => { tree = create(render(false)); });
  const dimensions = () => ({
    header: StyleSheet.flatten(tree.root.findAllByProps({ testID: 'comic-header-trailing' })[0].props.style).minHeight,
    weather: StyleSheet.flatten(tree.root.findAllByProps({ testID: 'comic-header-weather-slot' })[0].props.style),
    lamps: StyleSheet.flatten(tree.root.findAllByProps({ testID: 'village-art-lamps' })[0]?.props.style),
    cloud: StyleSheet.flatten(tree.root.findAllByProps({ testID: 'village-art-cloud' })[0]?.props.style),
  });
  const reserved = dimensions();
  if (design === 'bold') {
    expect(reserved.weather.minHeight).toBeGreaterThanOrEqual(28);
    expect(reserved.header).toBe(46 + reserved.weather.minHeight);
  } else {
    expect(reserved).toMatchObject({ header: 44, weather: { minHeight: 44 } });
  }
  if (design === 'basic-cream') {
    const { leading, fitTrailing } = tree.root.findByType(PlanModeSwitch).props;
    expect(StyleSheet.flatten((leading as ReactElement<{ style: ViewStyle }>).props.style).marginStart).toBeLessThan(0);
    expect(fitTrailing).toBe(true);
    expect(reserved.weather.minWidth).toBeGreaterThan(0);
    expect(reserved.weather.maxWidth).toBeGreaterThan(reserved.weather.minWidth);
    expect(reserved.lamps).toMatchObject({ position: 'absolute', left: 0, right: '21%', height: 38 });
    expect(reserved.cloud).toMatchObject({ position: 'absolute', right: 0, width: '16%', overflow: 'hidden' });
    expect(tree.root.findAllByType(View).filter(node => node.props.testID === 'village-art-cloud')).toHaveLength(1);
  } else {
    expect(reserved.lamps).toBeUndefined();
    expect(reserved.cloud).toBeUndefined();
  }
  mockWeatherAvailable = true;
  await act(async () => tree.update(render(true)));
  expect(tree.root.findAllByProps({ testID: 'weather-guide-owner' }).length).toBeGreaterThan(0);
  expect(dimensions()).toEqual(reserved);
  mockWeatherAvailable = false;
  await act(async () => tree.update(render(true)));
  expect(tree.root.findAllByProps({ testID: 'weather-guide-owner' })).toHaveLength(0);
  expect(dimensions()).toEqual(reserved);
  act(() => { tree.unmount(); applyHeroCalendarDesign(previousDesign); });
  mockWeatherAvailable = true;
});

it('does not show the old right-hand date, even across midnight', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 9, 29, 23, 59, 59));
  mockWeatherAvailable = false;
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<DayPlanTabScreenShell tabName="comic-day"><View /></DayPlanTabScreenShell>); });
    expect(tree.root.findAllByProps({ testID: 'comic-header-today' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'weather-guide-owner' })).toHaveLength(0);
    act(() => jest.advanceTimersByTime(1500));
    expect(tree.root.findAllByProps({ testID: 'comic-header-today' })).toHaveLength(0);
    act(() => tree.unmount());
  } finally { mockWeatherAvailable = true; jest.useRealTimers(); }
});

it('reclaims header space only while the comic composer keyboard is open', async () => {
 function ComposerKeyboard({open}:{open:boolean}) {
  const setOpen=useContext(DayPlanComposerKeyboardContext);
  useLayoutEffect(()=>{setOpen?.(open);return()=>setOpen?.(false);},[open,setOpen]);
  return <View testID="composer-content"/>;
 }
 let tree!:ReactTestRenderer;
 await act(async()=>{tree=create(<DayPlanTabScreenShell tabName="comic-day"><ComposerKeyboard open/></DayPlanTabScreenShell>);});
 const header=()=>tree.root.findAllByProps({testID:'day-plan-shell-header'})[0];
 expect(StyleSheet.flatten(header().props.style).display).toBe('none');
 expect(tree.root.findAllByProps({testID:'composer-content'}).length).toBeGreaterThan(0);
 await act(async()=>tree.update(<DayPlanTabScreenShell tabName="comic-day"><ComposerKeyboard open={false}/></DayPlanTabScreenShell>));
 expect(StyleSheet.flatten(header().props.style).display).not.toBe('none');
 await act(async()=>tree.update(<DayPlanTabScreenShell tabName="day-plan"><ComposerKeyboard open/></DayPlanTabScreenShell>));
 expect(StyleSheet.flatten(header().props.style).display).not.toBe('none');
 act(()=>tree.unmount());
});

it('reserves equal button widths around the flexible diary month', async () => {
  function RegisterHeader() {
    const registerMenu = useDayPlanHeaderActions();
    const registerCenter = useContext(DayPlanHeaderCenterActionsContext);
    useLayoutEffect(() => {
      registerMenu?.(<View testID="aligned-menu" style={{ height: 44 }} />);
      registerCenter?.(<View testID="aligned-today" style={{ height: 44 }} />);
      return () => { registerMenu?.(null); registerCenter?.(null); };
    }, [registerMenu, registerCenter]);
    return null;
  }
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<DayPlanTabScreenShell tabName="comic-day"><RegisterHeader /></DayPlanTabScreenShell>); });
  const row = tree.root.findAllByProps({ testID: 'day-plan-header-row' })[0];
  expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
  const center = row.findAllByProps({ testID: 'day-plan-header-center-actions' })[0];
  const centerStyle = StyleSheet.flatten(center.props.style);
  expect(centerStyle).toMatchObject({ flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', alignSelf: 'flex-start', justifyContent: 'center' });
  expect(center.findAllByProps({ testID: 'aligned-today' }).length).toBeGreaterThan(0);
  expect(row.findAllByProps({ testID: 'aligned-menu' }).length).toBeGreaterThan(0);
  expect(row.findAllByProps({ testID: 'fixed-settings' }).length).toBeGreaterThan(0);
  expect(centerStyle.position).toBeUndefined();
  const slots = row.props.children.filter((child: ReactElement | undefined) => child?.type === View);
  expect(slots).toHaveLength(3);
  expect(slots[1].props.testID).toBe('day-plan-header-center-actions');
  expect(StyleSheet.flatten(slots[0].props.style)).toMatchObject({ width: 44, alignSelf: 'flex-start' });
  expect(StyleSheet.flatten(slots[2].props.style)).toMatchObject({ width: 44, marginLeft: 0 });
  act(() => tree.unmount());
});

it('hides the home header for the camera tab even when the keyboard is closed', async () => {
  const React = jest.requireActual('react') as typeof import('react');
  const { HeroCharacterPickerActionProvider, HeroCharacterPickerActionContext } = jest.requireActual('../model/heroCharacterPickerAction');
  function CameraSelection() {
    const { setPhotoActive } = React.useContext(HeroCharacterPickerActionContext) as { setPhotoActive: (active: boolean) => void };
    React.useLayoutEffect(() => { setPhotoActive(true); }, [setPhotoActive]);
    return <View />;
  }
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroCharacterPickerActionProvider><DayPlanTabScreenShell tabName="comic-day"><CameraSelection /></DayPlanTabScreenShell></HeroCharacterPickerActionProvider>); });
  try {
    const header = tree.root.findAllByProps({ testID: 'day-plan-shell-header' })[0];
    expect(StyleSheet.flatten(header.props.style).display).toBe('none');
    expect(header.props.accessibilityElementsHidden).toBe(true);
  } finally { act(() => tree.unmount()); }
});

it('keeps calendar collection controls below the notch in normal layout flow', async () => {
  mockSafeTop = 59;
  mockSegments = ['(tabs)', 'calendar'];
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<DayPlanTabScreenShell tabName="calendar"><View testID="calendar-collection" /></DayPlanTabScreenShell>); });
  try {
    const header = tree.root.findAllByProps({ testID: 'day-plan-shell-header' })[0];
    expect(StyleSheet.flatten(header.props.style).position).not.toBe('absolute');
    expect(StyleSheet.flatten(header.parent!.props.style).paddingTop).toBe(59);
  } finally { act(() => tree.unmount()); mockSafeTop = 0; mockSegments = ['(tabs)', 'day-plan']; }
});

it.each(['bold', 'basic-cream', 'jet-black'] as const)('shows weather on the %s main calendar and removes it when entering a diary', async design => {
  const previousDesign = readHeroCalendarDesign();
  mockWeatherAvailable = true;
  mockSegments = ['(tabs)'];
  act(() => { applyHeroCalendarDesign(design); setCalendarBackdropVisible(true); });
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<DayPlanTabScreenShell tabName="comic-day"><View /></DayPlanTabScreenShell>); });
  try {
    expect(tree.root.findAllByProps({ testID: 'comic-header-weather-slot' }).length).toBeGreaterThan(0);
    act(() => setCalendarBackdropVisible(false));
    expect(tree.root.findAllByProps({ testID: 'comic-header-weather-slot' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'weather-guide-owner' })).toHaveLength(0);
    act(() => setCalendarBackdropVisible(true));
    expect(tree.root.findAllByProps({ testID: 'weather-guide-owner' }).length).toBeGreaterThan(0);
  } finally {
    act(() => { tree.unmount(); applyHeroCalendarDesign(previousDesign); setCalendarBackdropVisible(true); });
  }
});

it('keeps only the calendar return action visible over the diary while recording', async () => {
  const back = jest.fn();
  function Recording({ open }: { open: boolean }) {
    const setOpen = useContext(DayPlanComposerKeyboardContext);
    const setActions = useContext(DayPlanWeatherActionsContext);
    useLayoutEffect(() => {
      setOpen?.(open);
      setActions?.(<Pressable testID="recording-calendar-back" onPress={back} />);
      return () => { setOpen?.(false); setActions?.(null); };
    }, [open, setOpen, setActions]);
    return <View />;
  }
  act(() => setCalendarBackdropVisible(false));
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<DayPlanTabScreenShell tabName="comic-day"><Recording open /></DayPlanTabScreenShell>); });
  try {
    const overlay = tree.root.findAllByProps({ testID: 'diary-recording-return' })[0];
    expect(overlay).toBeDefined();
    act(() => overlay.findAllByProps({ testID: 'recording-calendar-back' })[0].props.onPress());
    expect(back).toHaveBeenCalledTimes(1);
    expect(tree.root.findAllByProps({ testID: 'weather-guide-owner' })).toHaveLength(0);
    await act(async () => tree.update(<DayPlanTabScreenShell tabName="comic-day"><Recording open={false} /></DayPlanTabScreenShell>));
    expect(tree.root.findAllByProps({ testID: 'diary-recording-return' })).toHaveLength(0);
  } finally { act(() => tree.unmount()); act(() => setCalendarBackdropVisible(true)); }
});
