import template from '../../../../docs/design/photo-diary/city-calendar-template.json';
import type { CalendarArtworkLayout, CalendarRegion } from './illustrationCalendarLayouts';

const size = [template.size[0], template.size[1]] as const;
function normalize(region: number[]): CalendarRegion {
  return [region[0] / size[0], region[1] / size[1], region[2] / size[0], region[3] / size[1]];
}
const grid = normalize(template.grid);
const geometry = {
  size,
  month: normalize(template.month),
  weekdays: normalize(template.weekdays),
  grid,
  sourceRows: Array.from({ length: template.dateRows + 1 }, (_, row) => grid[1] + grid[3] * row / template.dateRows),
};
const checksums = {
  "poster-collection-01-record-shop": {
    "sha256": "8599a86fdc6a0c06a82ba3121e4ebf3e708938024a82cb30f196808cacadefa6",
    "md5": "450b1b52ff4e64da23b3ee120f787e00"
  },
  "poster-collection-02-greenhouse": {
    "sha256": "47ff3e8cf12d47a4901ded8b3c1694a240d88df1faf99d786e8994310d753a9c",
    "md5": "52ba0153bdaacf861ae4b7262b0f1382"
  },
  "poster-collection-03-bakery": {
    "sha256": "1f296462a86329c670acd4c650a5ece7d9511a11fa0036488bfc8cc2dcb10c32",
    "md5": "964fa8eed7d83f01d8475a93874e89c5"
  },
  "poster-collection-04-seaside-post-office": {
    "sha256": "02bf60991d353d14b8953dcab6734425cf896e7432d88602b4485d65e7d432e7",
    "md5": "887159ca62a44400e6ffb1829a5a1e3f"
  },
  "poster-collection-05-observatory": {
    "sha256": "d2600bd4ed13e968efdcb658d0912da0f8c47e52026635f4f06dd76586a23743",
    "md5": "59203009071e4118a5e1babb416ad389"
  },
  "poster-collection-06-rainy-kyoto": {
    "sha256": "4355aa3da85c2ff9c91fb3e2b14604c701ec13c396350d1475706d07324ed576",
    "md5": "eb5ce4575184b3c2696a519ea5073fc3"
  },
  "poster-collection-07-pottery-studio": {
    "sha256": "9c4dc59635f49767393a4d90b98c3985fdf5bb14da69000b3043a525ce47c4b2",
    "md5": "1a6c4842e6e52d674486d6760994c153"
  },
  "poster-collection-08-film-studio": {
    "sha256": "e6619803e4c33fb570c2ab86b8663015ef63a9a3c7525805e9254fa586335d05",
    "md5": "0abe8c83f195b13d0e1450d5bc87db04"
  },
  "poster-collection-09-forest-cabin": {
    "sha256": "0e85f470ae0a206ca150da1759eb868b2b97e657a72f15a84560cf7b6ca7ff2d",
    "md5": "1a38e7beec9e63363be638011bc1cb63"
  },
  "poster-collection-10-cherry-soda-diner": {
    "sha256": "105bdf0af2676834a391d17f806971e8b79b66edb1364c250fce99f3bbedc66c",
    "md5": "44095e0b299ec28c94d1c674ab240799"
  }
};
export const POSTER_COLLECTION_LAYOUTS: Record<string, CalendarArtworkLayout> = Object.fromEntries(
  Object.entries(checksums).map(([id, hashes]) => [id, { ...geometry, ...hashes }]),
);
