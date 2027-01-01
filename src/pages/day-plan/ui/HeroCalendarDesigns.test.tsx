import { StyleSheet, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { CalendarPaper, HeroCalendarDesigns, calendarPaperDays } from './HeroCalendarDesigns';
import { FreePhotoCalendarPaper } from './FreePhotoCalendarPaper';
import { PHOTO_CALENDARS } from '../model/freePhotoCalendars';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';

jest.mock('../lib/illustrationCalendarAssets', () => ({ downloadIllustrationCalendarAssets: jest.fn() }));
jest.mock('@features/subscriptions/lib/itemPurchase', () => ({
  ownsItem: () => jest.requireMock('@features/subscriptions').selectCanTestProStoreItems(),
  unlockItem: jest.fn(async () => false),
}));
jest.mock('@features/subscriptions', () => ({
  useSubscriptionStore: Object.assign(jest.fn(() => false), { getState: () => ({}) }),
  selectCanTestProStoreItems: jest.fn(() => false),
}));
jest.mock('@features/subscriptions/lib/downloadClient', () => ({ invokeDownload: jest.fn() }));

jest.mock('@features/subscriptions/model/subscriptionStore', () => ({ useSubscriptionStore: () => false, selectIsPro: () => false }));
jest.mock('../lib/storeArtwork', () => ({ useStoreArtwork: () => ({ artwork: { board: 1 } }) }));
jest.mock('../lib/calendarStoreDownload', () => ({
  installedPaper: () => ({ paper: '#fff', edge: '#ddd', revision: 1 }),
  installPaper: jest.fn(async () => {}), diaryImages: () => undefined,
  installDiaryItem: jest.fn(async () => {}), storeDownloadErrorMessage: () => 'download error',
}));
jest.mock('./WeatherSummary', () => ({ WeatherSummary: () => null, getCalendarWeatherReport: () => null }));
jest.mock('./IllustrationPlanner', () => ({ IllustrationPlanner: () => null }));
jest.mock('./CalendarRangePlans', () => ({ DateInk: () => null }));
jest.mock('./usePremiumPackPaywall', () => ({ usePremiumPackPaywall: () => ({ present: async () => 'cancelled', modal: null }) }));
jest.mock('@shared/lib/storage/localStorageClient', () => ({ localStorageClient: { getJson: jest.fn(), setJson: jest.fn() } }));
beforeEach(() => {
  const data = new Map();
  jest.mocked(localStorageClient.getJson).mockImplementation(key => data.get(key) ?? null);
  jest.mocked(localStorageClient.setJson).mockImplementation((key, value) => { data.set(key, value); });
});

it('defaults to the basic cream calendar without a saved choice and respects a saved kitten calendar', () => {
  const { applyHeroCalendarDesign, readHeroCalendarDesign } = jest.requireActual('../model/heroCalendarDesign');
  expect(readHeroCalendarDesign()).toBe('basic-cream');
  applyHeroCalendarDesign('cream-kitten');
  expect(readHeroCalendarDesign()).toBe('cream-kitten');
});

it('lists Basic Calendar in Daylight Village and keeps the other designs in the designs collection', () => {
  const month = new Date(2026, 11, 1);
  const props = { embedded: true, month, today: month, diaries: [], onSelectDate: jest.fn() };
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCalendarDesigns {...props} collection="designs" />); });
  try {
    const items = () => [...new Set(tree.root.findAll(node => node.props.testID?.startsWith('calendar-store-item-'))
      .map(node => node.props.testID))];
    expect(items()).toContain('calendar-store-item-pink-puppy');
    expect(items()).not.toContain('calendar-store-item-basic-cream');
    expect(items()).not.toContain('calendar-store-item-daylight-cafe');
    act(() => tree.update(<HeroCalendarDesigns {...props} collection="village" />));
    expect(items()).toEqual(['calendar-store-item-basic-cream', 'calendar-store-item-daylight-cafe', 'calendar-store-item-daylight-cafe-winter']);
    const { width, height } = tree.root.findByProps({ testID: 'basic-cream-store-preview' }).props.style;
    expect(tree.root.findByProps({ testID: 'cafe-preview' }).props.style).toMatchObject({ width, height, overflow: 'hidden' });
    const winter = tree.root.findByProps({ testID: 'calendar-store-item-daylight-cafe-winter' });
    expect(winter.props.accessibilityLabel).toContain('따뜻한 겨울 너와');
    expect(winter.findByProps({ testID: 'winter-cafe-preview' }).props.style).toMatchObject({ width, height });
    expect(winter.findAllByProps({ testID: 'cafe-scene' })).toHaveLength(0);
    expect(winter.findByProps({ testID: 'winter-cafe-preview-image' }).props.source)
      .toBe(require('../../../../assets/illustration-store-previews/daylight-cafe-winter.webp'));
    expect(winter.findByProps({ testID: 'illustration-thumbnail-day-31' })).toBeTruthy();
    const preview = tree.root.findByProps({ testID: 'cafe-preview' });
    const parts = preview.findAll(node => ['cafe-lamps', 'illustration-thumbnail-calendar', 'cafe-scene'].includes(node.props.testID));
    expect([...new Set(parts.map(node => node.props.testID))]).toEqual(['cafe-lamps', 'illustration-thumbnail-calendar', 'cafe-scene']);
    act(() => tree.update(<HeroCalendarDesigns {...props} collection="village" accessFilter="pro" />));
    expect(items()).toEqual(['calendar-store-item-daylight-cafe', 'calendar-store-item-daylight-cafe-winter']);
    act(() => tree.update(<HeroCalendarDesigns {...props} collection="village" accessFilter="free" />));
    expect(items()).toEqual(['calendar-store-item-basic-cream']);
  } finally {
    act(() => tree.unmount());
  }
});

it('builds Monday-first leap months and year boundaries without duplicate dates', () => {
  const leap = calendarPaperDays(new Date(2024, 1, 15));
  expect(leap[0].getDay()).toBe(1);
  expect(leap.filter(day => day.getMonth() === 1)).toHaveLength(29);
  const january = calendarPaperDays(new Date(2027, 0, 1));
  expect(january[0].getFullYear()).toBe(2026);
  expect(new Set(january.map(day => day.getTime())).size).toBe(january.length);
});

it.each(['bold', 'grid', 'photo'] as const)('opens a date with one press in %s', design => {
  const onSelectDate = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<CalendarPaper design={design} month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} diaries={[]} onSelectDate={onSelectDate} />); });
  act(() => tree.root.findByProps({ testID: 'calendar-paper-day-2026-11-09' }).props.onPress());
  expect(onSelectDate).toHaveBeenCalledWith('2026-11-09');
  act(() => tree.unmount());
});

it('opens a diary without creating a second highlight on the monthly paper', () => {
  const onSelectDate = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<CalendarPaper design="soft-mint" month={new Date(2026, 10, 1)} today={new Date(2026, 10, 12)} diaries={[]} onSelectDate={onSelectDate} />); });
  try {
    const cell = (date: string) => tree.root.findByProps({ accessibilityLabel: date });
    const hasRing = (date: string) => cell(date).findAllByType(View).some(view =>
      StyleSheet.flatten(view.props.style)?.borderWidth === 1);
    act(() => cell('2026-11-13').props.onPress());
    expect(onSelectDate).toHaveBeenCalledWith('2026-11-13');
    expect(hasRing('2026-11-12')).toBe(true);
    expect(hasRing('2026-11-13')).toBe(false);
  } finally {
    act(() => tree.unmount());
  }
});

it('applies and persists the selected free design', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCalendarDesigns month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} diaries={[]} onSelectDate={jest.fn()} />); });
  const button = tree.root.findByProps({ accessibilityLabel: 'Photo Paper, 무료, 한 장의 사진을 담은 달력' });
  const basicCard = tree.root.findAllByProps({ testID: 'calendar-store-item-basic-cream' })[0];
  const titleMark = { testID: 'calendar-store-applied-title-mark' };
  expect(basicCard.findAllByProps(titleMark).length).toBeGreaterThan(0);
  expect(button.findAllByProps(titleMark)).toHaveLength(0);
  act(() => { void button.props.onPress(); });
  expect(localStorageClient.setJson).toHaveBeenCalledWith('pokit:calendar-design', 'photo');
  expect(button.props.accessibilityState.selected).toBe(true);
  expect(button.findAllByProps(titleMark).length).toBeGreaterThan(0);
  expect(basicCard.findAllByProps(titleMark)).toHaveLength(0);
  expect(tree.root.findAllByType(CalendarPaper).map(paper => paper.props.design)).toContain('cream-kitten');
  expect(tree.root.findAllByType(CalendarPaper).every(paper => paper.props.miniature)).toBe(true);
  expect(tree.root.findAllByType(CalendarPaper).every(paper => paper.props.layoutWidth > 0)).toBe(true);
  act(() => tree.unmount());
});

it('renders photo and visible paper thumbnails at the same size as the basic calendar', () => {
  let tree!: ReactTestRenderer;
  const month = new Date(2026, 11, 1);
  act(() => { tree = create(<HeroCalendarDesigns month={month} today={month} diaries={[]} onSelectDate={jest.fn()} />); });
  try {
    const basic = tree.root.findAllByProps({ testID: 'basic-cream-store-preview' })[0].props.style;
    const thumbnails = tree.root.findAllByType(FreePhotoCalendarPaper);
    expect(thumbnails).toHaveLength(PHOTO_CALENDARS.length);
    for (const { props: thumbnail } of thumbnails) {
      expect(thumbnail.width).toBe(basic.width);
      expect(thumbnail.height).toBe(basic.height);
    }
    const standardPapers = tree.root.findAllByProps({ testID: 'calendar-paper' });
    const premiumPapers = tree.root.findAllByProps({ testID: 'premium-calendar-store-paper' });
    expect(standardPapers.length).toBeGreaterThan(0);
    expect(premiumPapers.length).toBeGreaterThan(0);
    for (const { props: paper } of standardPapers) {
      expect(Object.assign({}, ...paper.style).height).toBe(basic.height);
    }
    for (const { props: paper } of premiumPapers) {
      expect(paper.style).toMatchObject({ width: basic.width, height: basic.height });
    }
  } finally {
    act(() => tree.unmount());
  }
});

it.each(['bold', 'grid', 'photo'] as const)('always displays saved photos on their dates in %s', design => {
  let tree!: ReactTestRenderer;
  const diaries = [{ id: 'photo-day', title: 'Diary', date: '2026-11-09', createdAt: 1, updatedAt: 1, characterId: 'protagonist-1', scenes: [{ id: 'photo', image: '05-work', title: 'Memory', memo: 'Saved writing', artworkUri: 'file:///saved.jpg' }] }] as any;
  act(() => { tree = create(<CalendarPaper design={design} month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} diaries={diaries} />); });
  expect(tree.root.findAllByProps({ testID: 'calendar-paper-photo-2026-11-09' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'calendar-paper-photo-2026-11-10' })).toHaveLength(0);
  act(() => tree.unmount());
});

it('marks linked event dates without replacing diary navigation', () => {
  const onSelectDate = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<CalendarPaper design="bold" month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} diaries={[]} eventDates={['2026-11-09']} onSelectDate={onSelectDate} />); });
  expect(tree.root.findAllByProps({ testID: 'calendar-event-ring-2026-11-09' }).length).toBeGreaterThan(0);
  act(() => tree.root.findAllByProps({ testID: 'calendar-paper-day-2026-11-09' })[0].props.onPress());
  expect(onSelectDate).toHaveBeenCalledWith('2026-11-09');
  act(() => tree.unmount());
});

it('renders clipboard photos with a loading placeholder and preserves date taps', () => {
  let tree!: ReactTestRenderer;
  const onSelectDate = jest.fn();
  const diaries = [{ id: 'photo-day', date: '2026-11-09', createdAt: 1, updatedAt: 1, scenes: [{ id: 'photo', artworkUri: 'file:///saved.jpg' }] }] as any;
  act(() => { tree = create(<CalendarPaper design="clipboard" month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} diaries={diaries} onSelectDate={onSelectDate} />); });
  expect(tree.root.findAllByProps({ testID: 'clipboard-photo-2026-11-09' }).length).toBeGreaterThan(0);
  const photoFrame = tree.root.findAllByProps({ testID: 'clipboard-photo-2026-11-09' })[0].props.style;
  expect(photoFrame.position).toBe('absolute');
  expect(photoFrame.width).toBeGreaterThan(0);
  expect(photoFrame.height).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'calendar-photo-skeleton' }).length).toBeGreaterThan(0);
  act(() => tree.root.findAllByProps({ testID: 'clipboard-day-2026-11-09' })[0].props.onPress());
  expect(onSelectDate).toHaveBeenCalledWith('2026-11-09');
  const image = tree.root.findAll(node => node.props.source?.uri === 'file:///saved.jpg' && !!node.props.onDisplay)[0];
  act(() => image.props.onDisplay());
  expect(tree.root.findAllByProps({ testID: 'calendar-photo-skeleton' })).toHaveLength(0);
  act(() => tree.unmount());
});

it.each(['bold', 'photo'] as const)('fits %s preview dates inside all seven columns at small widths', design => {
  for (const width of [72, 96, 120]) {
    let tree!: ReactTestRenderer;
    act(() => { tree = create(<CalendarPaper design={design} month={new Date(2026, 10, 1)} today={new Date(2026, 10, 11)} diaries={[]} miniature layoutWidth={width} layoutHeight={width * 540 / 330} />); });
    const dates = tree.root.findAll(node => typeof node.props.testID === 'string' && node.props.testID.startsWith('calendar-preview-date-') && node.props.style?.fontSize);
    expect(dates.length).toBeGreaterThan(0);
    for (const date of dates) {
      const columnWidth = (width - 38 * width / 330) / 7;
      expect(date.props.style.fontSize * 1.5).toBeLessThan(columnWidth);
      expect(date.props.allowFontScaling).toBe(false);
      expect(date.props.numberOfLines).toBe(1);
    }
    act(() => tree.unmount());
  }
});


it('offers a weather calendar and persists it across reads', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCalendarDesigns month={new Date(2026, 10, 1)} today={new Date(2026, 10, 13)} diaries={[]} onSelectDate={jest.fn()} />); });
  const card = tree.root.findByProps({ accessibilityLabel: 'Weather Calendar, 무료 · 적용하기, 현재 날씨와 날짜를 함께 보는 달력' });
  act(() => { void card.props.onPress(); });
  expect(localStorageClient.setJson).toHaveBeenCalledWith('pokit:calendar-design', 'weather');
  expect(jest.requireActual('../model/heroCalendarDesign').readHeroCalendarDesign()).toBe('weather');
  act(() => tree.unmount());
});

it('loads current weather only on the applied weather calendar', () => {
  const { WeatherSummary } = jest.requireMock('./WeatherSummary');
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<CalendarPaper design="weather" month={new Date(2026, 10, 1)} today={new Date(2026, 10, 13)} diaries={[]} onSelectDate={jest.fn()} />); });
  expect(tree.root.findAllByType(WeatherSummary)).toHaveLength(1);
  expect(tree.root.findAllByProps({ testID: 'calendar-paper-day-2026-11-13' }).length).toBeGreaterThan(0);
  act(() => tree.update(<CalendarPaper design="weather" miniature month={new Date(2026, 10, 1)} today={new Date(2026, 10, 13)} diaries={[]} />));
  expect(tree.root.findAllByType(WeatherSummary)).toHaveLength(0);
  act(() => tree.unmount());
});

// The sync layer removes artwork URIs when the calendar layout hides photos.
it.each(['bold', 'grid', 'photo', 'clipboard', 'weather'] as const)('keeps hidden photo records in both %s widget sizes', design => {
  const { HeroCalendarPhoto } = jest.requireActual('./HeroCalendarPhoto');
  const diaries = [{ id: 'photo-day', date: '2026-11-09', createdAt: 1, scenes: [{ id: 'photo' }] }] as any;
  for (const widgetSize of ['small', 'large'] as const) {
    let tree!: ReactTestRenderer;
    act(() => { tree = create(<CalendarPaper design={design} widgetSize={widgetSize} layoutWidth={330} layoutHeight={widgetSize === 'small' ? 330 : 346} month={new Date(2026, 10, 1)} today={new Date(2026, 10, 9)} diaries={diaries} eventDates={['2026-11-09']} />); });
    expect(tree.root.findAllByType(HeroCalendarPhoto)).toHaveLength(0);
    if (design === 'clipboard') {
      const { HeroClipboardCalendar } = jest.requireActual('./HeroClipboardCalendar');
      const calendar = tree.root.findByType(HeroClipboardCalendar);
      expect(calendar.props.photos).toEqual({});
      expect(calendar.props.recordDates).toContain('2026-11-09');
    }
    expect(tree.root.findAll(node => node.props.source?.uri === 'file:///saved.jpg')).toHaveLength(0);
    if (design !== 'clipboard') expect(tree.root.findAllByProps({ testID: 'calendar-paper-day-2026-11-09' }).length).toBeGreaterThan(0);
    act(() => tree.unmount());
  }
});

it('uses the selected monthly cover in Photo Paper and leaves an unselected month empty', () => {
  localStorageClient.setJson('pokit:calendar-cover:2026-11', 'file:///user-cover.jpg');
  const props = { design: 'photo', widgetSize: 'large', layoutWidth: 330, layoutHeight: 346, today: new Date(2026, 10, 25) } as const;
  const render = (month: Date) => <CalendarPaper {...props} diaries={[]} month={month} />;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(render(new Date(2026, 10, 1))); });
  expect(tree.root.findByProps({ testID: 'calendar-cover-image' }).findAll(node => node.props.source?.uri === 'file:///user-cover.jpg').length).toBeGreaterThan(0);
  act(() => { tree.update(render(new Date(2026, 11, 1))); });
  expect(tree.root.findAllByProps({ testID: 'calendar-cover-image' })).toHaveLength(0);
  act(() => tree.unmount());
});

it.each([['daylight-cafe', 'Daylight Café'], ['daylight-cafe-winter', '따뜻한 겨울 너와']])('keeps %s as an individual purchase and the default calendar free', async (id, title) => {
  const { isProCalendarDesign, readHeroCalendarDesign } = jest.requireActual('../model/heroCalendarDesign');
  expect(isProCalendarDesign(id)).toBe(true);
  expect(isProCalendarDesign('basic-cream')).toBe(false);
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<HeroCalendarDesigns month={new Date()} today={new Date()} diaries={[]} onSelectDate={jest.fn()} />);
  });
  const item = tree.root.findByProps({ testID: 'calendar-store-item-' + id });
  expect(item.props.accessibilityLabel).toContain(title + ', 유료');
  expect(item.findAllByProps({ testID: 'store-coin' }).length).toBeGreaterThan(0);
  await act(async () => { await item.props.onPress(); });
  expect(jest.requireMock('../lib/illustrationCalendarAssets').downloadIllustrationCalendarAssets).not.toHaveBeenCalled();
  expect(readHeroCalendarDesign()).toBe('basic-cream');
  act(() => tree.unmount());
});

it.each(['daylight-cafe', 'daylight-cafe-winter'])('applies %s from the Pro store using the illustration file alone', async id => {
  const { useSubscriptionStore, selectCanTestProStoreItems } = jest.requireMock('@features/subscriptions');
  const { downloadIllustrationCalendarAssets } = jest.requireMock('../lib/illustrationCalendarAssets');
  const { installDiaryItem, installPaper } = jest.requireMock('../lib/calendarStoreDownload');
  useSubscriptionStore.mockReturnValue(true);
  selectCanTestProStoreItems.mockReturnValue(true);
  jest.clearAllMocks();
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(<HeroCalendarDesigns collection="village" month={new Date()} today={new Date()} diaries={[]} onSelectDate={jest.fn()} />);
    });
    const card = () => tree.root.findByProps({ testID: 'calendar-store-item-' + id });
    await act(async () => { await card().props.onPress(); });
    expect(downloadIllustrationCalendarAssets).toHaveBeenCalledWith(id, expect.any(Function));
    expect(installDiaryItem).not.toHaveBeenCalled();
    expect(installPaper).not.toHaveBeenCalled();
    expect(card().props.accessibilityState.selected).toBe(true);
    expect(localStorageClient.setJson).toHaveBeenCalledWith('pokit:calendar-design', id);
  } finally {
    act(() => tree?.unmount());
    useSubscriptionStore.mockReturnValue(false);
    selectCanTestProStoreItems.mockReturnValue(false);
  }
});
