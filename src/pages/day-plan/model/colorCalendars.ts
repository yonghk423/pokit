export const colorCalendars = [
  { id: 'jet-black', name: 'Jet Black', paper: '#161717', rule: '#555450', ink: '#EEE6D8', accent: '#BAA57B' },
  { id: 'mallard-green', name: 'Mallard Green', paper: '#183B35', rule: '#50665A', ink: '#EEE6D8', accent: '#BAA57B' },
  { id: 'oxblood', name: 'Oxblood', paper: '#481F29', rule: '#78505A', ink: '#EEE6D8', accent: '#BAA57B' },
  { id: 'prussian-blue', name: 'Prussian Blue', paper: '#153653', rule: '#51687A', ink: '#EEE6D8', accent: '#BAA57B' },
] as const;
export type ColorCalendar = typeof colorCalendars[number]['id'];
export const colorCalendar = (id: string | null | undefined) => colorCalendars.find(item => item.id === id);
export const isPlainCalendar = (id: string | null | undefined): id is ColorCalendar | 'basic-cream' => id === 'basic-cream' || !!colorCalendar(id);
