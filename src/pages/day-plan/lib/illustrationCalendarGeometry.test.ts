import { CALENDAR_ARTWORK_LAYOUTS, CALENDAR_GRID_LAYOUTS } from './illustrationCalendarLayouts';
import { CALENDAR_ARTWORK_SIZES, fitCalendarArtwork, calendarCellContents } from './illustrationCalendarGeometry';
import { illustrationCellFrame, illustrationMonthCells } from '../ui/HeroIllustrationCalendar';
jest.mock('../ui/IllustrationPlanner', () => ({ IllustrationPlanner: () => null }));
jest.mock('@features/subscriptions', () => ({ useSubscriptionStore: () => false, selectCanTestProStoreItems: () => false }));
jest.mock('../ui/HeroCalendarDesigns', () => ({}));
jest.mock('./calendarStoreDownload', () => ({}));
jest.mock('../ui/CalendarRangePlans', () => ({ DateInk: () => null }));
jest.mock('./illustrationCalendarAssets', () => ({}));

it('uses the registered artwork size and date grid for every selectable illustration', () => {
  const { CITY_CALENDAR_THEMES } = jest.requireActual('../model/heroCalendarDesign');
  const ids = CITY_CALENDAR_THEMES.map((theme: { themeId: string }) => theme.themeId).sort();
  expect(Object.keys(CALENDAR_ARTWORK_SIZES).sort()).toEqual(ids);
  expect(Object.keys(CALENDAR_GRID_LAYOUTS).sort()).toEqual(ids);
  for (const id of ids) {
    expect(CALENDAR_ARTWORK_SIZES[id]).toEqual(CALENDAR_ARTWORK_LAYOUTS[id].size);
    expect(CALENDAR_GRID_LAYOUTS[id]).toEqual(CALENDAR_ARTWORK_LAYOUTS[id].grid);
  }
});
it.each([[320,568,20,90],[375,667,20,90],[375,812,44,110],[390,844,59,110],[393,852,59,110],[430,932,59,110],[440,956,62,110]])('fills the screen while keeping all downloaded calendar grids above the tab bar: %s × %s', (width,height,top,bottom) => {
  for (const [theme, [sw,sh]] of Object.entries(CALENDAR_ARTWORK_SIZES)) {
    const frame = fitCalendarArtwork(theme,width,height,top,bottom);
    if (theme.startsWith('poster-collection-')) {
      expect(frame).toMatchObject({ width, left: 0, top: 0 });
      expect(frame.height).toBeLessThanOrEqual(height);
    } else if (theme.startsWith('season-winter-')) {
      expect(frame).toEqual({ width, height, left: 0, top: 0 });
    } else {
      expect(frame.width / frame.height).toBeCloseTo(sw / sh, 8);
    }
    expect(frame.left).toBeLessThanOrEqual(.001);
    expect(frame.left+frame.width).toBeGreaterThanOrEqual(width-.001);
    expect(frame.top).toBeLessThanOrEqual(.001);
    if (!theme.startsWith('poster-collection-')) expect(frame.top+frame.height).toBeGreaterThanOrEqual(height-.001);
    for (const region of ['month', 'weekdays', 'grid'] as const) {
      const [x,y,w,h] = CALENDAR_ARTWORK_LAYOUTS[theme][region];
      expect(frame.left+x*frame.width).toBeGreaterThanOrEqual(-.05);
      expect(frame.left+(x+w)*frame.width).toBeLessThanOrEqual(width+.05);
      expect(frame.top+y*frame.height).toBeGreaterThanOrEqual(top+8-.05);
      expect(frame.top+(y+h)*frame.height).toBeLessThanOrEqual(height-bottom-8+.05);
    }
    const cells = Array.from({length:42},(_,slot)=>illustrationCellFrame(theme,slot,frame.width,frame.height));
    cells.forEach((cell,i)=>{
      const content = calendarCellContents(cell.width, cell.height);
      expect(content.photoTop).toBeGreaterThan(content.numberTop);
      expect(content.photoTop).toBeLessThan(content.numberTop+content.numberHeight);
      expect(content.photoWidth).toBeLessThan(cell.width);
      expect(content.photoTop+content.photoHeight).toBeLessThan(cell.height);
      expect(cell.width).toBeGreaterThan(0);
      expect(cell.height).toBeGreaterThan(0);
      expect(cell.left+cell.width).toBeLessThanOrEqual(frame.width+.001);
      expect(cell.top+cell.height).toBeLessThanOrEqual(frame.height+.001);
      if(i<35) expect(cell.top+cell.height).toBeLessThanOrEqual(cells[i+7].top+.001);
    });
  }
});
it('keeps every date in its correct Monday-first column for all months, including leap years',()=>{
  for(let y=2026;y<=2032;y++) for(let m=0;m<12;m++) {
    const cells=illustrationMonthCells(new Date(y,m,1));
    expect(cells.filter(Boolean)).toHaveLength(new Date(y,m+1,0).getDate());
    cells.forEach((date,slot)=>{if(date) expect(slot%7).toBe((date.getDay()+6)%7);});
  }
});

it('defines a text color for every heading, weekday and date on every artwork', () => {
  const { CALENDAR_CONTRAST } = jest.requireActual('./illustrationCalendarContrast');
  expect(Object.keys(CALENDAR_CONTRAST).sort()).toEqual(Object.keys(CALENDAR_ARTWORK_SIZES).sort());
  for (const [id, palette] of Object.entries(CALENDAR_CONTRAST) as [string, { dates: string[]; weekdays: string[]; title: string }][]) {
    expect(palette.dates).toHaveLength(42);
    expect(palette.weekdays).toHaveLength(7);
    const colors = [...palette.dates, ...palette.weekdays, palette.title];
    if (id.startsWith('poster-collection-')) {
      expect(colors.every(color => /^#[0-9A-Fa-f]{6}$/.test(color))).toBe(true);
    } else {
      expect(colors.every(color => ['#28231D', '#FFF8E8', '#000000'].includes(color))).toBe(true);
    }
  }
  expect(CALENDAR_CONTRAST['49-winter-snow-play'].dates).toContain('#28231D');
  expect(CALENDAR_CONTRAST['33-exam-results-joy'].dates).toContain('#FFF8E8');
});

it('enlarges photos behind dates without changing number placement or crossing cell edges', () => {
  for (const width of [30, 40, 55, 70]) for (const height of [30, 45, 60, 85]) {
    const content = calendarCellContents(width, height);
    const inset = Math.min(width, height) * .06;
    expect(content.numberTop).toBe(inset);
    expect(content.numberSize).toBe(Math.min(width * .40, height * .40, 26));
    expect(content.numberHeight).toBe(content.numberSize * 1.18);
    expect(content.photoTop).toBeLessThan(content.numberTop + content.numberHeight);
    expect(content.photoTop).toBeGreaterThan(content.numberTop);
    expect(content.photoTop + content.photoHeight).toBeLessThan(height);
    expect(content.photoWidth).toBeLessThan(width);
    expect(content.photoHeight).toBeGreaterThan(0);
  }
});
