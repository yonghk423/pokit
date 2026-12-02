export type Exhibition = {
  title: string;
  venue: string;
  area: string;
  start: string;
  end: string;
  admission: string;
  url: string | null;
  imageUrl?: string;
  source: 'seoul' | 'culture';
};
