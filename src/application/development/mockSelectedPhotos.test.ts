import { buildCalendarMockDiaries } from './mockCalendarData';

jest.mock('expo-file-system/legacy', () => ({ documentDirectory: 'file:///mock/Documents/' }));

it('uses development photo fixtures in mock diaries', () => {
  const scenes = buildCalendarMockDiaries('ko', '2026-11-19').flatMap(diary => diary.scenes);
  expect(scenes.length).toBeGreaterThan(0);
  expect(scenes.every(scene => scene.artworkUri?.includes('/hero-photos/selected-unsplash-v2-'))).toBe(true);
});

it.each([['2026-11-19', 30], ['2027-02-01', 28], ['2028-02-01', 29]])(
  'fills every date of the preview month %s, including future dates', (date, count) => {
    const month = String(date).slice(0, 7);
    const diaries = buildCalendarMockDiaries('ko', String(date));
    const dates = new Set(diaries.filter(diary => diary.id.startsWith(`mock-calendar:ko:${month}-`))
      .map(diary => diary.id.split(':')[2]));
    expect([...dates].sort()).toEqual(Array.from({ length: Number(count) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`));
  },
);
