import { loadHistoryDailyStats, saveHistoryDailyStats, clearHistoryStorage } from './historyStorage';
import { setDevelopmentStorageProfile } from './localStorageClient';

it('isolates demo history writes and clears from personal daily stats', () => {
  const personal = { dateKey: '2026-12-20', focusMinutes: 0, completedFlowCount: 1,
    sessionCount: 1, completionRate: 1, categoryMinutes: {}, categoryCompletions: { reading: 1 } };
  saveHistoryDailyStats([personal]);
  try {
    setDevelopmentStorageProfile('ko');
    saveHistoryDailyStats([{ ...personal, dateKey: '2026-12-21' }]);
    expect(loadHistoryDailyStats().map(row => row.dateKey)).toEqual(['2026-12-21']);
    clearHistoryStorage();
    expect(loadHistoryDailyStats()).toEqual([]);
  } finally {
    setDevelopmentStorageProfile(null);
  }
  expect(loadHistoryDailyStats().map(row => row.dateKey)).toEqual([personal.dateKey]);
});
