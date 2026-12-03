import { POSTER_COLLECTION_THEMES } from './posterCollectionThemes';
import type { HeroCalendarDesign } from './heroCalendarDesign';

export type WidgetArtwork = {
  source: number; ink: string; badge?: string; eventRing?: string; headingHeight?: number;
  /** Vertical focal point for the short header cropped from this widget illustration. */
  compactFocusY?: number;
};

const artwork = {
  'bold': { source: require('../../../../assets/widget-calendars/general/bold.webp'), ink: '#151b19' },
  'cream-kitten': { source: require('../../../../assets/widget-calendars/general/cream-kitten.webp'), ink: '#382f2c' },
  'daylight-cassette': { source: require('../../../../assets/widget-calendars/general/daylight-cassette.webp'), ink: '#123345' },
  'ivory-paper': { source: require('../../../../assets/widget-calendars/general/ivory-paper.webp'), ink: '#4c3a30' },
  'kissing-shadows': { source: require('../../../../assets/widget-calendars/general/kissing-shadows.webp'), ink: '#362613' },
  'kraft-clip': { source: require('../../../../assets/widget-calendars/general/kraft-clip.webp'), ink: '#4b3424' },
  'lemon-slice': { source: require('../../../../assets/widget-calendars/general/lemon-slice.webp'), ink: '#3f2c10' },
  'mint-sneakers': { source: require('../../../../assets/widget-calendars/general/mint-sneakers.webp'), ink: '#233d38' },
  'mono-cafe': { source: require('../../../../assets/widget-calendars/general/mono-cafe.webp'), ink: '#fff9ee', badge: '#362937', eventRing: '#ffd8a6' },
  'pink-puppy': { source: require('../../../../assets/widget-calendars/general/pink-puppy.webp'), ink: '#492435' },
  'pink-vinyl': { source: require('../../../../assets/widget-calendars/general/pink-vinyl.webp'), ink: '#fff8ef', badge: '#362937', eventRing: '#ffd8a6' },
  'soft-mint': { source: require('../../../../assets/widget-calendars/general/soft-mint.webp'), ink: '#20483f' },
  'spiral-plan': { source: require('../../../../assets/widget-calendars/general/spiral-plan.webp'), ink: '#242722' },
  'sunshine-yellow': { source: require('../../../../assets/widget-calendars/general/sunshine-yellow.webp'), ink: '#392b12' },
  'weather': { source: require('../../../../assets/widget-calendars/general/weather.webp'), ink: '#193649' },
  'city': { source: require('../../../../assets/widget-calendars/illustration/city.webp'), ink: '#302820', headingHeight: 168, compactFocusY: .11 },
  'citypop-retro': { source: require('../../../../assets/widget-calendars/illustration/citypop-retro.webp'), ink: '#33243b', badge: '#ffede3', eventRing: '#9e2b3d', compactFocusY: .27 },
  'everyday': { source: require('../../../../assets/widget-calendars/illustration/everyday.webp'), ink: '#242220', compactFocusY: .23 },
  'season-autumn': { source: require('../../../../assets/widget-calendars/illustration/season-autumn.webp'), ink: '#4d2821', compactFocusY: .18 },
  'season-spring': { source: require('../../../../assets/widget-calendars/illustration/season-spring.webp'), ink: '#373941', compactFocusY: .23 },
  'season-summer': { source: require('../../../../assets/widget-calendars/illustration/season-summer.webp'), ink: '#173e47', compactFocusY: .25 },
  'season-winter': { source: require('../../../../assets/widget-calendars/illustration/season-winter.webp'), ink: '#243a56', compactFocusY: .21 },
  'textured-watercolor': { source: require('../../../../assets/widget-calendars/illustration/textured-watercolor.webp'), ink: '#2c4055', compactFocusY: .21 },
  'warm-sepia': { source: require('../../../../assets/widget-calendars/illustration/warm-sepia.webp'), ink: '#4c3627', compactFocusY: .22 },
} satisfies Record<string, WidgetArtwork>;

const posterWidgetSources = {
  'poster-collection-01': require('../../../../assets/widget-calendars/illustration/poster-collection/01-record-shop.webp'),
  'poster-collection-02': require('../../../../assets/widget-calendars/illustration/poster-collection/02-greenhouse.webp'),
  'poster-collection-03': require('../../../../assets/widget-calendars/illustration/poster-collection/03-bakery.webp'),
  'poster-collection-04': require('../../../../assets/widget-calendars/illustration/poster-collection/04-seaside-post-office.webp'),
  'poster-collection-05': require('../../../../assets/widget-calendars/illustration/poster-collection/05-observatory.webp'),
  'poster-collection-06': require('../../../../assets/widget-calendars/illustration/poster-collection/06-rainy-kyoto.webp'),
  'poster-collection-07': require('../../../../assets/widget-calendars/illustration/poster-collection/07-pottery-studio.webp'),
  'poster-collection-08': require('../../../../assets/widget-calendars/illustration/poster-collection/08-film-studio.webp'),
  'poster-collection-09': require('../../../../assets/widget-calendars/illustration/poster-collection/09-forest-cabin.webp'),
  'poster-collection-10': require('../../../../assets/widget-calendars/illustration/poster-collection/10-cherry-soda-diner.webp'),
} satisfies Record<typeof POSTER_COLLECTION_THEMES[number]['design'], number>;

const posterWidgets = new Map<string, WidgetArtwork>(POSTER_COLLECTION_THEMES.map(theme => [
  theme.design,
  { source: posterWidgetSources[theme.design], ink: theme.ink, compactFocusY: .22 },
]));

// Numbered store designs share one widget illustration per collection.
const collectionKeys: Record<string, keyof typeof artwork> = {
  'city-animation': 'city',
  'city-animation-everyday': 'everyday',
  'warm-sepia-open-panel': 'warm-sepia',
};

export function largeWidgetArtwork(design: HeroCalendarDesign): WidgetArtwork | undefined {
  const poster = posterWidgets.get(design);
  if (poster) return poster;
  if (design === 'illustration') return artwork.city;
  const collection = design.replace(/-\d+$/, '');
  const key = collectionKeys[collection] ?? collection;
  return Object.prototype.hasOwnProperty.call(artwork, key) ? artwork[key as keyof typeof artwork] : undefined;
}
