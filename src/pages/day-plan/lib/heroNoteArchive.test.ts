import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { deleteNoteArchiveMonth, loadNoteArchive, loadOtherStoryDays } from './heroNoteArchive';

jest.mock('@shared/lib/storage/localStorageClient', () => ({ localStorageClient: { removeItem: jest.fn(), listKeys: jest.fn(), getJson: jest.fn(), getItemRaw: jest.fn() } }));
function storage(values: Record<string, unknown>) {
  jest.mocked(localStorageClient.listKeys).mockReturnValue(Object.keys(values));
  jest.mocked(localStorageClient.getItemRaw).mockImplementation(key => typeof values[key] === 'string' ? values[key] as string : null);
  jest.mocked(localStorageClient.getJson).mockImplementation(key => values[key] ?? null);
}
it('groups existing daily and monthly documents, deduplicates inline mirrors and sorts newest first', () => {
  storage({
    'pokit:canvas-note:2026-11-18': 'Legacy mirror',
    'pokit:canvas-note:2026-11-18:inline': { text: 'New story', icons: [] },
    'pokit:canvas-note:2026-11-18:colors': { pen: '#333' },
    'pokit:canvas-note:2026-11-01': 'First day',
    'pokit:monthly-album-note:2026-11:inline': { text: 'Monthly story', icons: [] },
    'pokit:canvas-note:2025-12-31': 'Last year',
  });
  const groups = loadNoteArchive();
  expect(groups.map(group => group.month)).toEqual(['2026-11', '2025-12']);
  expect(groups[0].entries.map(note => [note.date, note.monthly])).toEqual([['2026-11-01', true], ['2026-11-18', false], ['2026-11-01', false]]);
});
it('ignores cleared documents, metadata and invalid dates while retaining illustration-only notes', () => {
  storage({
    'pokit:canvas-note:2026-11-18': 'Stale legacy text',
    'pokit:canvas-note:2026-11-18:inline': { text: '  ', icons: [] },
    'pokit:canvas-note:2026-11-19:colors': { paper: '#FFF' },
    'pokit:canvas-note:2026-02-30': 'Invalid date',
    'pokit:canvas-note:2026-13-01': 'Invalid month',
    'pokit:monthly-album-note:2026-11-01': 'Wrong date shape',
    'pokit:canvas-note:2026-11-20:illustrations': ['star'],
    'pokit:canvas-note:2026-11-21:inline': { text: '\uFFFC', icons: ['star'] },
  });
  expect(loadNoteArchive()[0].entries.map(note => note.date)).toEqual(['2026-11-21', '2026-11-20']);
});
it('rereads storage so edits and deletions are reflected without migrating notes', () => {
  storage({ 'pokit:canvas-note:2026-11-18': 'Hello' });
  expect(loadNoteArchive()).toHaveLength(1);
  storage({ 'pokit:canvas-note:2026-11-18': '' });
  expect(loadNoteArchive()).toEqual([]);
});

it('deletes all note representations for one month without deleting photos, events or adjacent months', () => {
  const removed = [
    'pokit:monthly-album-note:2026-11',
    'pokit:monthly-album-note:2026-11:inline',
    'pokit:monthly-album-note:2026-11:colors',
    'pokit:canvas-note:2026-11-18',
    'pokit:canvas-note:2026-11-18:inline',
    'pokit:canvas-note:2026-11-18:illustrations',
  ];
  const kept = ['pokit:monthly-album-note:2026-12:inline', 'pokit:canvas-note:2026-10-31',
    'pokit:canvas-events:2026-11-18', 'pokit:photo:2026-11-18', 'pokit:monthly-mini-memo:2026-11'];
  storage(Object.fromEntries([...removed, ...kept].map(key => [key, 'saved'])));
  jest.mocked(localStorageClient.removeItem).mockClear();
  deleteNoteArchiveMonth('2026-11');
  expect(jest.mocked(localStorageClient.removeItem).mock.calls.map(([key]) => key)).toEqual(removed);
});
it('rejects invalid month deletion scopes', () => {
  jest.mocked(localStorageClient.removeItem).mockClear();
  for (const month of ['', '2026', '2026-1', '2026-13']) deleteNoteArchiveMonth(month);
  expect(localStorageClient.removeItem).not.toHaveBeenCalled();
});

it('reads daily stories in the selected month, with the nearest previous entry first', () => {
  storage({
    'pokit:canvas-note:2026-12-10': 'Editing',
    'pokit:canvas-note:2026-12-09': 'Stale mirror',
    'pokit:canvas-note:2026-12-09:inline': { text: 'Inline \uFFFC', icons: ['tea'] },
    'pokit:canvas-note:2026-12-08:illustrations': ['star'],
    'pokit:canvas-note:2026-12-07': 'Removed',
    'pokit:canvas-note:2026-12-07:inline': { text: '', icons: [] },
    'pokit:canvas-note:2026-12-11': 'Next day',
    'pokit:canvas-note:2025-12-09': 'Last year',
    'pokit:monthly-album-note:2026-12': 'Separate notebook',
  });
  expect(loadOtherStoryDays('2026-12-10')).toEqual([
    { date: '2026-12-09', text: 'Inline \uFFFC', icons: ['tea'] },
    { date: '2026-12-08', text: '\uFFFC', icons: ['star'] },
    { date: '2026-12-11', text: 'Next day', icons: [] },
  ]);
});
