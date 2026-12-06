// Search local listings using the administrative names printed in their addresses.
// iOS can return a Korean ward name and an unrelated romanization for the block.
const tokyoWards = [
  ['지요다', '千代田'], ['주오', '中央'], ['미나토', '港'], ['신주쿠', '新宿'], ['분쿄', '文京'],
  ['다이토', '台東'], ['스미다', '墨田'], ['고토', '江東'], ['시나가와', '品川'], ['메구로', '目黒'],
  ['오타', '大田'], ['세타가야', '世田谷'], ['시부야', '渋谷'], ['나카노', '中野'], ['스기나미', '杉並'],
  ['도시마', '豊島'], ['기타', '北'], ['아라카와', '荒川'], ['이타바시', '板橋'], ['네리마', '練馬'],
  ['아다치', '足立'], ['가쓰시카', '葛飾'], ['에도가와', '江戸川'],
];
const taipeiDistricts = [
  ['신이', '信義'], ['다안', '大安'], ['중정', '中正'], ['완화', '萬華'], ['다퉁', '大同'], ['중산', '中山'],
  ['쑹산', '松山'], ['네이후', '內湖'], ['난강', '南港'], ['원산', '文山'], ['스린', '士林'], ['베이터우', '北投'],
];

export function foodSearchArea(area: string) {
  if (/(?:뉴욕|New York|NYC)/i.test(area)) {
    const boroughs = [
      [/맨해튼|맨하탄|Manhattan/i, 'Manhattan'], [/브루클린|Brooklyn/i, 'Brooklyn'],
      [/퀸스|Queens/i, 'Queens'], [/브롱크스|Bronx/i, 'Bronx'],
      [/스태튼.?아일랜드|Staten Island/i, 'Staten Island'],
    ] as const;
    for (const [pattern, borough] of boroughs) {
      if (pattern.test(area)) return ['New York', borough, area.match(/\b\d{5}\b/)?.[0]].filter(Boolean).join(' ');
    }
  }
  const tokyo = /도쿄|東京/.test(area);
  if (!tokyo && !/타이베이|타이페이|[台臺]北/.test(area)) return area;
  const tokens = area.split(/\s+/);
  for (const [korean, native] of tokyo ? tokyoWards : taipeiDistricts) {
    const district = native + (tokyo ? '区' : '區');
    if (tokens.includes(korean + '구') || area.includes(district)) {
      return (tokyo ? '東京 ' : '台北市 ') + district;
    }
  }
  return area;
}
