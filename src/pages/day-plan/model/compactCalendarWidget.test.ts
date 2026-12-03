import { compactCalendarWidgetDayKeys, compactCalendarWidgetTheme } from './compactCalendarWidget';
import { FREE_PHOTO_CALENDARS, PRO_PHOTO_CALENDARS } from './freePhotoCalendars';
import { CITY_ANIMATION_THEMES, CITY_CALENDAR_THEMES } from './heroCalendarDesign';
import { largeWidgetArtwork } from './largeWidgetArtwork';
import { premiumCalendarItems, type PremiumPaper } from './premiumCalendarPapers';

jest.mock('@features/subscriptions', () => ({
  useSubscriptionStore: () => false,
  selectCanTestProStoreItems: () => false,
}));
jest.mock('../lib/calendarStoreDownload', () => ({ diaryImages: () => undefined }));

it('starts on Monday and spans four weeks across the year boundary', () => {
  const keys = compactCalendarWidgetDayKeys(new Date(2027, 0, 1, 12));
  expect(keys).toHaveLength(28);
  expect(keys.slice(0, 7)).toEqual([
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
    '2027-01-01', '2027-01-02', '2027-01-03',
  ]);
  expect(keys[27]).toBe('2027-01-24');
  expect(compactCalendarWidgetDayKeys(new Date(2027, 0, 4, 12))[0]).toBe('2027-01-04');
});

it('maps every illustration, including City Animation, to the same dedicated art as the large widget', () => {
  expect(CITY_ANIMATION_THEMES).toHaveLength(50);
  for (const theme of CITY_CALENDAR_THEMES) {
    const widget = compactCalendarWidgetTheme(theme.design);
    expect(widget.design).toBe(theme.design);
    const large = largeWidgetArtwork(theme.design);
    expect(large).toBeDefined();
    expect(widget.asset).toBe(large?.source);
    expect(widget.focusY).toBe(large?.compactFocusY);
    expect(widget.presentation).toBe('scene');
    expect(widget.focusY).toBeGreaterThan(0);
    expect(widget.focusY).toBeLessThanOrEqual(0.36);
  }
  expect(compactCalendarWidgetTheme('illustration').asset).toBe(largeWidgetArtwork('illustration')?.source);
});

it('uses the corresponding photo thumbnail and provides colors for the entire paper catalog', () => {
  for (const theme of [...FREE_PHOTO_CALENDARS, ...PRO_PHOTO_CALENDARS]) {
    const widget = compactCalendarWidgetTheme(theme.id);
    expect(widget.presentation).toBe('scene');
    expect(widget.asset).toBeDefined();
  }
  const papers = premiumCalendarItems.map(theme => theme.id as PremiumPaper);
  for (const design of [...papers, 'bold', 'photo', 'weather', 'grid', 'clipboard'] as const) {
    const theme = compactCalendarWidgetTheme(design);
    expect(theme.design).toBe(design);
    expect(theme.paper).toMatch(/^#[0-9a-f]{6}$/i);
    expect(theme.ink).toMatch(/^#[0-9a-f]{6}$/i);
  }
  expect(compactCalendarWidgetTheme('kraft-clip').presentation).toBe('clip');
  expect(compactCalendarWidgetTheme('photo').presentation).toBe('photo');
  for (const design of ['bold', 'spiral-plan', 'ivory-paper', 'soft-mint', 'weather'] as const) {
    expect(compactCalendarWidgetTheme(design).asset).toBeDefined();
  }
});
