export const exhibitionRegions = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
const longNames: Record<string, string> = {
  충청북도: '충북', 충청남도: '충남', 전북특별자치도: '전북', 전라북도: '전북',
  전라남도: '전남', 경상북도: '경북', 경상남도: '경남',
};

export function koreanExhibitionRegion(area: string) {
  const first = area.split(/\s+/)[0];
  return longNames[first] ?? exhibitionRegions.find(city =>
    first === city || new RegExp('^' + city + '(?:특별자치[시도]|특별시|광역시|도)$').test(first)
  );
}
