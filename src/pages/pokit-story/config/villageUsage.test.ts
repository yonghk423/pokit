let mockHistory: unknown;
jest.mock('@shared/lib/storage/localStorageClient', () => ({
  localStorageClient: {
    getJson: () => mockHistory,
    setItemRaw: (_: string, json: string) => { mockHistory = JSON.parse(json); },
    removeItem: () => { mockHistory = null; },
  },
}));

const now = 1_800_000_000_000;
function boot(): typeof import('./villageUsage') {
  jest.resetModules();
  return jest.requireActual('./villageUsage');
}

beforeEach(() => {
  mockHistory = null;
  jest.useFakeTimers().setSystemTime(now);
});
afterEach(() => { jest.useRealTimers(); });

test('two foreground visits across launches earn one attempt, never a refresh or reselect', () => {
  const first = boot();
  expect(first.canPreloadVillage()).toBe(false);
  first.recordVillageVisit();
  jest.advanceTimersByTime(1000);
  first.recordVillageVisit();
  expect(mockHistory).toEqual([now]);
  const second = boot();
  expect(second.takeVillagePreload()).toBe(false);
  second.recordVillageVisit();
  expect(second.canPreloadVillage()).toBe(false);
  const third = boot();
  expect(third.takeVillagePreload()).toBe(true);
  expect(third.takeVillagePreload()).toBe(false);
  expect(boot().canPreloadVillage()).toBe(false);
});

test('an actual visit after preload renews the next opportunity, clearing history removes it', () => {
  mockHistory = [now - 2000, now - 1000];
  const visit = boot();
  expect(visit.takeVillagePreload()).toBe(true);
  visit.recordVillageVisit();
  expect(mockHistory).toEqual([now - 1000, now]);
  const next = boot();
  expect(next.canPreloadVillage()).toBe(true);
  next.forgetVillageVisits();
  expect(boot().canPreloadVillage()).toBe(false);
});

test.each([
  { history: [now - 7 * 86400000, now] },
  { history: [now, now + 1] },
  { history: [now, now] },
  { history: [now, now - 1] },
  { history: ['unknown', now] },
  { history: {} },
])('does not warm expired, future, or invalid history $history', ({ history }) => {
  mockHistory = history;
  expect(boot().takeVillagePreload()).toBe(false);
});
