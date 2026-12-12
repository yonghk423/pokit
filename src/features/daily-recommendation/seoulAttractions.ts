import type { AssistantPick } from './requestDailyRecommendation';
import { naverPlaceSearchUrl } from '../../../supabase/functions/daily-recommendation/naverPlaceLink';

const suggestions = [
  ['경복궁', '종로구', '궁궐의 전각과 넓은 마당을 따라 걸어보세요.'],
  ['서울숲', '성동구', '숲길과 잔디밭이 이어지는 공원에서 산책해 보세요.'],
  ['석촌호수', '송파구', '호숫가 산책로를 따라 도심 풍경을 즐겨보세요.'],
  ['선유도공원', '영등포구', '한강 한가운데 자리한 섬 정원을 둘러보세요.'],
  ['서대문자연사박물관', '서대문구', '지구와 생명의 역사를 담은 전시를 만나보세요.'],
  ['국립중앙박물관', '용산구', '시대별 전시실을 걸으며 우리 문화유산을 살펴보세요.'],
];

export function seoulDistrict(address: string) {
  return address.match(/(?:^|\s)([가-힣]+구)(?=\s|$)/)?.[1];
}

// Keep verified daily picks, and fill missing districts for older one-place responses.
export function seoulAttractions(daily: AssistantPick[], day: string): AssistantPick[] {
  const offset = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000) % suggestions.length;
  const districts = new Set<string>();
  const picks: AssistantPick[] = [];
  for (const pick of daily) {
    if (pick.category !== 'nearby_place' || !/^서울(?:특별시)?\s/.test(pick.nearbyArea ?? '')) continue;
    const district = seoulDistrict(pick.nearbyArea);
    if (district && !districts.has(district)) {
      districts.add(district);
      picks.push(pick);
      if (picks.length === 3) return picks;
    }
  }
  for (const [name, district, reason] of [...suggestions.slice(offset), ...suggestions.slice(0, offset)]) {
    if (districts.has(district)) continue;
    const url = naverPlaceSearchUrl(name);
    if (!url) continue;
    districts.add(district);
    picks.push({ category: 'nearby_place', name, reason, nearbyArea: '서울 ' + district, url });
    if (picks.length === 3) break;
  }
  return picks;
}
