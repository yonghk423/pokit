import { changeBookOptions, changeReadingDay, currentBookPage, datedBookUpdate, importRoutineLibrary, precedingPage, readingTotals } from './libraryReadingLog';
import type { Book } from './libraryBooks';

const book: Book = { id: 'yes24:123', title: 'Book', author: 'Author', cover: '', review: 'My review', totalPages: 197 };
const first = '2026-11-03';
const last = '2026-11-28';

it('adds both books’ pages but counts a shared date once across month and year boundaries', () => {
  const other = { ...book, id: 'other' };
  let a = changeReadingDay(book, first, { startPage: 30, targetPage: 45 });
  a = changeReadingDay(a, '2026-10-31', { startPage: 0, targetPage: 30 });
  const b = changeReadingDay(other, first, { startPage: 10, targetPage: 20 });
  expect(readingTotals([a,b], '2026-11')).toEqual({ pages: 25, days: 1, average: 25 });
  expect(readingTotals([a,b], '2026')).toEqual({ pages: 55, days: 2, average: 28 });
  expect(precedingPage(a, first)).toBe(30);
});

it('keeps memos with their dates and recomputes progress after correcting or deleting a log', () => {
  const a = changeReadingDay(book, first, { startPage: 20, targetPage: 38, memo: 'First' });
  const b = changeReadingDay(a, last, { startPage: 38, targetPage: 44, memo: 'Next' });
  const corrected = changeReadingDay(b, last, { startPage: 38, targetPage: 40, memo: 'Edited' });
  expect(corrected.reading?.days[first].memo).toBe('First');
  expect(currentBookPage(corrected)).toBe(40);
  expect(currentBookPage(changeReadingDay(corrected, last, null))).toBe(38);
  expect(corrected.review).toBe('My review');
});

it('imports legacy page logs into matching editions once and keeps manually entered titles distinct', () => {
  const old = { books: [
    { id: 'old1', title: 'Book', yes24: { itemId: 123, link: 'https://www.yes24.com/book', totalPages: 197 }, pageLogs: { [first]: { startPage: 1, targetPage: 19 } }, targetPage: 19 },
    { id: 'old2', title: 'Book', status: 'want', startPage: 1, targetPage: 1, memo: 'Different copy' },
  ] };
  const now = new Date(2026, 10, 28);
  const imported = importRoutineLibrary([book], old, now);
  expect(imported).toHaveLength(2);
  expect(currentBookPage(imported[0])).toBe(19);
  expect(imported[0].review).toBe('My review');
  expect(imported[1].review).toBe('Different copy');
  expect(importRoutineLibrary(imported, old, now)).toBe(imported);
});

it('restores reading status after correcting completion and the original status after deleting progress', () => {
  const done = changeReadingDay(book, first, { startPage: 0, targetPage: 197 });
  expect(done.reading?.status).toBe('done');
  const corrected = changeReadingDay(done, first, { startPage: 0, targetPage: 8 });
  expect(corrected.reading?.status).toBe('reading');
  expect(changeReadingDay(corrected, first, null).reading?.status).toBe('want');
});

it('preserves an explicitly completed book after deleting its log', () => {
  const manual: Book = { ...book, reading: { status: 'done', days: {} } };
  const logged = changeReadingDay(manual, first, { startPage: 0, targetPage: 5 });
  expect(changeReadingDay(logged, first, null).reading?.status).toBe('done');
});

it('moves an existing continuation after editing the previous day without changing its amount or memo', () => {
  const initial = changeReadingDay(book, first, { startPage: 0, targetPage: 25 });
  const continued = changeReadingDay(initial, last, { startPage: 25, targetPage: 35, memo: 'Next' });
  const updated = changeReadingDay(continued, first, { startPage: 0, targetPage: 30 });
  expect(updated.reading?.days[last]).toEqual({ startPage: 30, targetPage: 40, memo: 'Next' });
  expect(currentBookPage(updated)).toBe(40);
  expect(readingTotals([updated], '2026-11')).toEqual({ pages: 40, days: 2, average: 20 });
});

it('does not advance or complete the book when only a note was recorded', () => {
  const started = changeReadingDay(book, first, { startPage: 0, targetPage: 25 });
  const note = changeReadingDay(started, last, { startPage: 197, targetPage: 197, memo: 'Look this up' });
  expect(currentBookPage(note)).toBe(25);
  expect(note.reading?.status).toBe('reading');
  expect(note.reading?.days[last].memo).toBe('Look this up');
  expect(readingTotals([note], '2026-11')).toEqual({ pages: 25, days: 1, average: 25 });
});

it('ignores stale page numbers from older notes without rewriting the stored data', () => {
  const oldNote = { startPage: 197, targetPage: 197, memo: 'note' };
  const legacy: Book = { ...book, reading: { status: 'reading', days: {
    [first]: { startPage: 0, targetPage: 25 }, [last]: oldNote,
  } } };
  expect(currentBookPage(legacy)).toBe(25);
  expect(precedingPage(legacy, '2026-12-01')).toBe(25);
  expect(oldNote.targetPage).toBe(197);
});

it('deleting a log with an independent start does not zero out the starting position of its continuation', () => {
  const a = changeReadingDay(book, first, { startPage: 50, targetPage: 70 });
  const b = changeReadingDay(a, last, { startPage: 70, targetPage: 80, memo: 'Next' });
  expect(changeReadingDay(b, first, null).reading?.days[last]).toEqual({ startPage: 50, targetPage: 60, memo: 'Next' });
});

it('reconciles automatic completion dates when a page count is supplied and corrected', () => {
  const a = changeReadingDay({ ...book, totalPages: undefined }, first, { startPage: 0, targetPage: 197 });
  const b = datedBookUpdate(a, changeBookOptions(a, 197), 100);
  expect(b.reading?.status).toBe('done');
  expect(b.completedAt).toBe(100);
  const edited = datedBookUpdate(b, changeReadingDay(b, last, { startPage: 197, targetPage: 197, memo: 'Afterword' }), 200);
  expect(edited.completedAt).toBe(100);
  const longer = datedBookUpdate(edited, changeBookOptions(edited, 210), 300);
  expect(longer.reading?.status).toBe('reading');
  expect(longer.completedAt).toBeUndefined();
  const manual = datedBookUpdate(longer, changeBookOptions(longer, 210, 'done'), 400);
  expect(changeBookOptions(manual, 220).reading?.status).toBe('done');
  expect(manual.completedAt).toBe(400);
});

it('keeps an independent reading session intact when backfilling through a note', () => {
  const a = changeReadingDay(book, first, { startPage: 0, targetPage: 10 });
  const b = changeReadingDay(a, '2026-11-07', { startPage: 10, targetPage: 10, memo: 'idea' });
  const c = changeReadingDay(b, last, { startPage: 80, targetPage: 90 });
  const d = changeReadingDay(c, first, { startPage: 0, targetPage: 15 });
  expect(d.reading?.days['2026-11-07']).toEqual({ startPage: 15, targetPage: 15, memo: 'idea' });
  expect(d.reading?.days[last]).toEqual(c.reading?.days[last]);
  expect(readingTotals([d], '2026-11')).toEqual({ pages: 25, days: 2, average: 13 });
});
