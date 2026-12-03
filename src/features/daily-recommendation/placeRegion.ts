import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { koreanExhibitionRegion } from '../../../supabase/functions/daily-recommendation/exhibitionRegion';
import { assistantLocationChoiceKey } from './cache';
import { readExhibitionRegion } from './exhibitions';

export function readGeneralPlaceRegion(locale: string) {
  if (localStorageClient.getJson<boolean>(assistantLocationChoiceKey) !== true) return '';
  const key = 'pokit:diary-assistant:general-place-region';
  const saved = localStorageClient.getJson<string>(key);
  const region = koreanExhibitionRegion(saved ?? readExhibitionRegion(locale)) ?? '';
  if (region && !saved) localStorageClient.setJson(key, region);
  return region;
}
