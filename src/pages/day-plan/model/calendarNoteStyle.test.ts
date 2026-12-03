import { calendarNoteStyle } from './calendarNoteStyle';
import { POSTER_COLLECTION_THEMES } from './posterCollectionThemes';

it('gives each poster its own stationery with ink and accents matching the calendar', () => {
  const styles = POSTER_COLLECTION_THEMES.map(theme => {
    const note = calendarNoteStyle(theme.design);
    expect(note).toMatchObject({ id: theme.design, ink: theme.ink, accent: theme.accent });
    expect(note.headerPaper).not.toBe(note.paper);
    return note;
  });

  for (const field of ['paper', 'headerPaper', 'rule'] as const) {
    expect(new Set(styles.map(style => style[field])).size).toBe(POSTER_COLLECTION_THEMES.length);
  }
});
