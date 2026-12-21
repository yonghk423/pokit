export const WINTER_CAFE = 'daylight-cafe-winter';
export const WINTER_CAFE_TITLE = '따뜻한 겨울 너와';

export function isCafeCalendar(id?: string): id is 'daylight-cafe' | typeof WINTER_CAFE {
  return id === 'daylight-cafe' || id === WINTER_CAFE;
}

export const winterCafeColors = {
  paper: '#0B111E',
  ink: '#FFF8E8',
  accent: '#FFCB7C',
  lit: '#FFE4AB',
  rule: '#635749',
} as const;
