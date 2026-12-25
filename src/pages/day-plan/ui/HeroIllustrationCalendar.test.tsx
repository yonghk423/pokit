import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { CALENDAR_ARTWORK_SIZES } from '../lib/illustrationCalendarGeometry';
import { HeroIllustrationCalendar, illustrationMonthCells, illustrationCellFrame } from './HeroIllustrationCalendar';
jest.mock('./usePremiumPackPaywall', () => ({ usePremiumPackPaywall: () => ({ modal: null }) }));
jest.mock('../ui/IllustrationPlanner', () => ({ IllustrationPlanner: () => null }));
jest.mock('../ui/CalendarRangePlans', () => ({ DateInk: () => null }));
jest.mock('react-native-purchases', () => ({ __esModule: true, default: {} }));
jest.mock('@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker', () => ({ NativeHhmmWheelPicker: () => null }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  FadeInDown: { duration: () => ({ withInitialValues: () => ({ reduceMotion: () => undefined }) }) },
  ReduceMotion: { System: 'system' },
}));
jest.mock('@features/subscriptions', () => ({ useSubscriptionStore: () => false, selectCanTestProStoreItems: () => false }));
jest.mock('../lib/illustrationCalendarAssets', () => ({ getLoadedIllustrationCalendarAssets: () => ({ background: 'file:///background.webp', paper: 'file:///paper.webp', leaf: 'file:///leaf.webp' }), loadIllustrationCalendarAssets: jest.fn(async () => ({ background: 'file:///background.webp', paper: 'file:///paper.webp', leaf: 'file:///leaf.webp' })) }));
it('places November 1 on Sunday and keeps the last Monday in the sixth week', () => {
  const cells = illustrationMonthCells(new Date(2026, 10, 1));
  expect(cells.slice(0, 6)).toEqual(Array(6).fill(null));
  expect(cells[6]?.getDate()).toBe(1);
  expect(cells[35]?.getDate()).toBe(30);
  expect(cells.filter(Boolean)).toHaveLength(30);
});
it('includes leap day without leaking adjacent months', () => {
  const cells = illustrationMonthCells(new Date(2028, 1, 1));
  expect(cells.filter(Boolean)).toHaveLength(29);
  expect(cells.filter(Boolean).every(date => date?.getMonth() === 1)).toBe(true);
});
it('opens the actual date and navigates months from the illustrated controls', () => {
  const select = jest.fn(), move = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroIllustrationCalendar width={390} height={720} month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} diaries={[]} onSelectDate={select} onMoveMonth={move} />); });
  try {
    act(() => tree.root.findAllByProps({ testID: 'illustration-calendar-day-2026-11-09' })[0].props.onPress());
    expect(select).toHaveBeenCalledWith('2026-11-09');
    act(() => tree.root.findAllByProps({ accessibilityLabel: '다음 달' })[0].props.onPress());
    expect(move).toHaveBeenCalledWith(1);
  } finally { act(() => tree.unmount()); }
});

it.each([[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [844, 390]])('keeps all themed date frames on the same artwork coordinates at %s × %s', (width, height) => {
  for (const theme of ['01-rush-hour-commute', '02-office-presentation', '03-spilled-coffee-report', '04-lunch-rooftop', '05-proud-promotion']) {
    for (let slot = 0; slot < 42; slot++) {
      const actual = illustrationCellFrame(theme, slot, width, height);
      const reference = illustrationCellFrame(theme, slot, 910, 1730);
      expect(actual.left / width).toBeCloseTo(reference.left / 910);
      expect(actual.top / height).toBeCloseTo(reference.top / 1730);
      expect(actual.left).toBeGreaterThanOrEqual(0);
      expect(actual.top).toBeGreaterThanOrEqual(0);
      expect(actual.left + actual.width).toBeLessThanOrEqual(width + 0.01);
      expect(actual.top + actual.height).toBeLessThanOrEqual(height + 0.01);
    }
  }
});
it('separates month, weekdays and six date rows in the revised artwork', () => {
  const { CALENDAR_ARTWORK_LAYOUTS } = jest.requireActual('../lib/illustrationCalendarLayouts');
  for (const layout of Object.values(CALENDAR_ARTWORK_LAYOUTS) as any[]) {
    expect(layout.month[1] + layout.month[3]).toBeLessThanOrEqual(layout.weekdays[1] + .002);
    expect(layout.weekdays[1] + layout.weekdays[3]).toBeLessThanOrEqual(layout.grid[1] + .002);
    expect(layout.sourceRows).toHaveLength(7);
  }
});

it.each([[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [844, 390]])('keeps date coordinates attached to the cover-scaled artwork at %s × %s', async (width, height) => {
  const { StyleSheet } = jest.requireActual('react-native');
  const bottomInset = 110;
  for (const themeId of ['01-rush-hour-commute', '02-office-presentation', '03-spilled-coffee-report', '04-lunch-rooftop', '05-proud-promotion']) {
    let tree!: ReactTestRenderer;
    await act(async () => { tree = create(<HeroIllustrationCalendar themeId={themeId} width={width} height={height} bottomInset={bottomInset} month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} diaries={[]} onSelectDate={jest.fn()} />); });
    try {
      const date = tree.root.findAllByProps({ testID: 'illustration-calendar-day-2026-11-30' })[0];
      const frame = StyleSheet.flatten(date.props.style({ pressed: false }));
      const { fitCalendarArtwork } = jest.requireActual('../lib/illustrationCalendarGeometry');
      const artwork = fitCalendarArtwork(themeId, width, height, 0, bottomInset);
      expect(frame.top + frame.height).toBeLessThanOrEqual(artwork.height);
    } finally { act(() => tree.unmount()); }
  }
});

it.each(['06-angry-email', '50-winter-bus-wait'])('renders downloaded theme %s without a missing layout crash', async themeId => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroIllustrationCalendar themeId={themeId} width={390} height={720} month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} diaries={[]} onSelectDate={jest.fn()} />); });
  expect(tree.root.findAllByProps({ testID: 'illustration-calendar-day-2026-11-09' }).length).toBeGreaterThan(0);
  for (let slot = 0; slot < 42; slot++) {
    expect(Object.values(illustrationCellFrame(themeId, slot, 390, 720)).every(Number.isFinite)).toBe(true);
  }
  act(() => tree.unmount());
});

it.each(['01-rush-hour-commute', '04-lunch-rooftop'])('marks linked event dates on %s without marking empty days', async themeId => {
  let tree!: ReactTestRenderer;
  const select = jest.fn();
  await act(async () => { tree = create(<HeroIllustrationCalendar themeId={themeId} width={390} height={844} month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} selectedDate="2026-11-10" diaries={[]} eventDates={['2026-11-09']} onSelectDate={select} />); });
  expect(tree.root.findByProps({ testID: 'illustration-calendar-day-2026-11-09' }).props.accessibilityState.selected).toBe(false);
  expect(tree.root.findByProps({ testID: 'illustration-calendar-day-2026-11-10' }).props.accessibilityState.selected).toBe(true);
  expect(tree.root.findAllByProps({ testID: 'illustration-event-ring-2026-11-09' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'illustration-event-ring-2026-11-10' })).toHaveLength(0);
  act(() => tree.root.findAllByProps({ testID: 'illustration-calendar-day-2026-11-09' })[0].props.onPress());
  expect(select).toHaveBeenCalledWith('2026-11-09');
  act(() => tree.unmount());
});

it.each(Object.keys(CALENDAR_ARTWORK_SIZES))(
  'renders and opens an event date with a photo on %s',
  async themeId => {
    const select = jest.fn();
    let tree!: ReactTestRenderer;
    const diaries = [{ id: 'test', title: 'test', date: '2026-11-09', characterId: 'test', createdAt: 0, updatedAt: 0, scenes: [{ id: 'scene', artworkUri: 'file:///test-photo.jpg' }] }] as any;
    await act(async () => { tree = create(<HeroIllustrationCalendar themeId={themeId} width={375} height={667} topInset={20} bottomInset={90} month={new Date(2026,10,1)} today={new Date(2026,10,9)} diaries={diaries} eventDates={['2026-11-09']} onSelectDate={select} />); });
    try {
      const eventMarker = themeId.startsWith('poster-collection-') ? 'dot' : 'ring';
      expect(tree.root.findAllByProps({ testID: `illustration-event-${eventMarker}-2026-11-09` }).length).toBeGreaterThan(0);
      expect(tree.root.findAllByProps({ testID: 'illustration-calendar-polaroid-2026-11-09' }).length).toBeGreaterThan(0);
      act(() => tree.root.findAllByProps({ testID: 'illustration-calendar-day-2026-11-09' })[0].props.onPress());
      expect(select).toHaveBeenCalledWith('2026-11-09');
    } finally { act(() => tree.unmount()); }
  },
);

it('restores the default calendar when the selected illustration files are missing', async () => {
  const { loadIllustrationCalendarAssets } = jest.requireMock('../lib/illustrationCalendarAssets');
  const { applyHeroCalendarDesign, readHeroCalendarDesign } = jest.requireActual('../model/heroCalendarDesign');
  applyHeroCalendarDesign('city-animation-04');
  (loadIllustrationCalendarAssets as jest.Mock).mockRejectedValueOnce(new Error('theme_not_downloaded'));
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<HeroIllustrationCalendar themeId="04-lunch-rooftop" width={390} height={844} month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} diaries={[]} onSelectDate={jest.fn()} />); });
    expect(readHeroCalendarDesign()).toBe('basic-cream');
    expect(tree.root.findAllByProps({ testID: 'illustration-calendar-artwork' })).toHaveLength(0);
  } finally { act(() => tree?.unmount()); }
});

it('shows the diary photo and event indicator together on the in-app illustration calendar', async () => {
  const diaries = [{ id: 'photo-day', date: '2026-11-09', createdAt: 1, scenes: [{ id: 'photo', artworkUri: 'file:///saved.jpg' }] }] as any;
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<HeroIllustrationCalendar width={330} height={330}
      month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} diaries={diaries}
      eventDates={['2026-11-09']} onSelectDate={jest.fn()} />);
  });
  try {
    expect(tree.root.findAllByProps({ testID: 'illustration-calendar-polaroid-2026-11-09' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'illustration-event-ring-2026-11-09' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'illustration-calendar-day-2026-11-09' })[0].props.accessibilityLabel).toContain('기록 있음');
  } finally { act(() => tree.unmount()); }
});

it('renders a poster date mark and an event dot on the same tappable date', () => {
  let tree!: ReactTestRenderer;
  const select = jest.fn();
  act(() => {
    tree = create(<HeroIllustrationCalendar themeId="poster-collection-02-greenhouse" width={320} height={568}
      bottomInset={100} month={new Date(2026, 11, 1)} today={new Date(2026, 11, 3)} diaries={[]}
      selectedDate="2026-12-04" eventDates={['2026-12-03']} onSelectDate={select} />);
  });
  try {
    const day = (date: string) => tree.root.findByProps({ testID: `illustration-calendar-day-${date}` });
    expect(day('2026-12-03').findAllByProps({ testID: 'poster-calendar-selected-date' }).length).toBeGreaterThan(0);
    expect(day('2026-12-04').findAllByProps({ testID: 'poster-calendar-selected-date' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'illustration-event-dot-2026-12-03' }).length).toBeGreaterThan(0);
    act(() => tree.root.findAllByProps({ testID: 'illustration-calendar-day-2026-12-03' })[0].props.onPress());
    expect(select).toHaveBeenCalledWith('2026-12-03');
  } finally {
    act(() => tree.unmount());
  }
});

it('gives every seasonal range planner the space between the header and bottom tabs', async () => {
  const { CALENDAR_ARTWORK_LAYOUTS } = jest.requireActual('../lib/illustrationCalendarLayouts');
  const seasons = Object.keys(CALENDAR_ARTWORK_LAYOUTS).filter(id => id.startsWith('season-'));
  expect(seasons.length).toBeGreaterThanOrEqual(20);
  const month = new Date(2026, 11, 1);
  for (const themeId of seasons) {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(<HeroIllustrationCalendar themeId={themeId} width={320} height={568}
        topInset={24} bottomInset={96} month={month} today={month} diaries={[]}
        planner={{ period: 28, selectedDate: '2026-12-01', onPeriodChange: jest.fn(), onOpenEvents: jest.fn() }}
        onSelectDate={jest.fn()} onMoveMonth={jest.fn()} />);
    });
    try {
      expect(tree.root.findByProps({ testID: 'illustration-planner-viewport' }).props.style)
        .toEqual({ position: 'absolute', top: 24, bottom: 100, left: 16, right: 16 });
    } finally { act(() => tree.unmount()); }
  }
});

it.each([[320, 568, 72], [393, 852, 112], [440, 956, 116]])('keeps café artwork behind the full planner at %i × %i', async (width, height, topInset) => {
  const month = new Date(2026, 11, 1);
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<HeroIllustrationCalendar themeId="daylight-cafe" width={width} height={height}
      topInset={topInset} bottomInset={96} month={month} today={month} diaries={[]}
      planner={{ period: 28, selectedDate: '2026-12-01', onPeriodChange: jest.fn(), onOpenEvents: jest.fn() }}
      onSelectDate={jest.fn()} onMoveMonth={jest.fn()} />);
  });
  try {
    const planner = tree.root.findByProps({ testID: 'illustration-planner-viewport' }).props.style;
    const footer = tree.root.findByProps({ testID: 'cafe-footer' }).props.style;
    const scene = tree.root.findByProps({ testID: 'cafe-scene' });
    const image = scene.findByProps({ resizeMode: 'contain' }).props.style;
    expect(image.width / image.height).toBeCloseTo(830 / 1896, 6);
    expect(scene.props.style.width).toBeCloseTo(width, 6);
    expect(scene.props.style.height).toBeCloseTo(footer.height);
    expect(planner.top).toBe(topInset);
    expect(footer.height).toBeGreaterThan(0);
    expect(planner.bottom).toBe(100);
    expect(footer.position).toBe('absolute');
    expect(tree.root.findByProps({ testID: 'cafe-footer' }).props.pointerEvents).toBe('none');
    expect(footer.bottom).toBeGreaterThanOrEqual(96);
  } finally { act(() => tree.unmount()); }
});

it.each([1, 7, 14, 21, 28] as const)('uses the full safe area for the café agenda at %i days', async period => {
  const month = new Date(2026, 11, 1);
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<HeroIllustrationCalendar themeId="daylight-cafe" width={393} height={852}
      topInset={112} bottomInset={96} month={month} today={month} diaries={[]}
      planner={{ period, selectedDate: '2026-12-01', onPeriodChange: jest.fn(), onOpenEvents: jest.fn() }}
      onSelectDate={jest.fn()} onMoveMonth={jest.fn()} />);
  });
  try {
    expect(tree.root.findByProps({ testID: 'illustration-planner-viewport' }).props.style.bottom).toBe(100);
    const planner = tree.root.findByProps({ cafe: true });
    const frame = tree.root.findByProps({ testID: 'cafe-footer' }).props.style;
    expect(frame.height).toBeCloseTo(393 * 662 / 651);
    act(() => planner.props.onCafeSpace(125));
    expect(tree.root.findByProps({ testID: 'cafe-footer' }).props.style).toEqual(frame);
    expect(tree.root.findByProps({ testID: 'cafe-scene' }).props.style.width).toBeCloseTo(393);
    expect(tree.root.findByProps({ testID: 'illustration-planner-viewport' }).props.style.bottom).toBe(100);
  } finally { act(() => tree.unmount()); }
});

it.each([[320, 568], [375, 667], [375, 812], [390, 844], [393, 852], [430, 932], [440, 956]])(
  'keeps the winter café scene and shoes above navigation on %i × %i', async (width, height) => {
    const month = new Date(2026, 11, 21);
    const bottomInset = height < 700 ? 68 : 94;
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(<HeroIllustrationCalendar themeId="daylight-cafe-winter" width={width} height={height}
        topInset={106} bottomInset={bottomInset} month={month} today={month} diaries={[]}
        planner={{ period: 14, selectedDate: '2026-12-21', onPeriodChange: jest.fn(), onOpenEvents: jest.fn() }}
        onSelectDate={jest.fn()} onMoveMonth={jest.fn()} />);
    });
    try {
      const artwork = tree.root.findByProps({ testID: 'winter-cafe-artwork' });
      const slices = artwork.findAll(node => node.props.style?.overflow === 'hidden' && node.props.style?.position === 'absolute' && typeof node.type === 'string');
      let y = 0;
      expect(slices).toHaveLength(4);
      for (const slice of slices) {
        expect(slice.props.style.width).toBe(width);
        expect(slice.props.style.top).toBeCloseTo(y);
        expect(slice.props.style.height).toBeGreaterThan(0);
        y += slice.props.style.height;
      }
      expect(y).toBeCloseTo(height);
      expect(slices[3].props.style.height).toBeGreaterThan(bottomInset);
      expect(tree.root.findByProps({ winterCafe: true }).props.cafe).toBe(false);
      expect(tree.root.findByProps({ testID: 'illustration-planner-viewport' }).props.style.top).toBe(106);
    } finally { act(() => tree.unmount()); }
  });
