import type { ReadingBookStatus } from './readingLiveActivityConfig';
import type { ReadingPageDayLog } from './readingPageLog';

export type LibraryReadingDay = ReadingPageDayLog & { memo?: string };
export type LibraryReadingRecord = {
  status: ReadingBookStatus;
  statusBeforeProgress?: ReadingBookStatus;
  days: Record<string, LibraryReadingDay>;
  /** Reading position imported from records without a dated log. */
  previousPage?: number;
};

export const libraryBooksKey = 'pokit:library:books';
export type Placement = { x: number; y: number; angle: number };
export type Book = {
  id: string;
  tutorial?: true;
  title: string;
  author: string;
  cover: string;
  link?: string;
  review?: string;
  reading?: LibraryReadingRecord;
  totalPages?: number;
  addedMonth?: string;
  aligned?: boolean;
  placement?: Placement;
  completedAt?: number;
  updatedAt?: number;
};
