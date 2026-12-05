// Common artist credits from the supported charts, including solo releases and featured credits.
const distinctive = [
  'BTS', '방탄소년단', 'Jung Kook', 'Jungkook', '정국', 'Jimin', '지민', 'J-Hope', '제이홉', 'Agust D', '슈가',
  'BIGBANG', '빅뱅', 'G-DRAGON', 'GDRAGON', '지드래곤', 'TAEYANG', 'DAESUNG', '대성',
  'BLACKPINK', '블랙핑크', 'JENNIE', '제니', 'JISOO', 'ROSÉ', '로제', 'LALISA',
  'Stray Kids', '스트레이 키즈', 'SEVENTEEN', '세븐틴', 'TXT', '투모로우바이투게더', 'TOMORROW X TOGETHER',
  'ENHYPEN', '엔하이픈', 'ATEEZ', '에이티즈', 'aespa', '에스파', 'NCT', 'WayV', 'RIIZE', '라이즈',
  'BOYNEXTDOOR', '보이넥스트도어', 'ZEROBASEONE', '제로베이스원', 'CORTIS', '코르티스', 'TWS', '투어스',
  'NewJeans', '뉴진스', 'LE SSERAFIM', '르세라핌', 'ILLIT', '아일릿', 'BABYMONSTER', '베이비몬스터',
  'ITZY', 'NMIXX', '엔믹스', 'Red Velvet', '레드벨벳', 'OH MY GIRL', '오마이걸',
  'G-IDLE', '전소연', 'KISS OF LIFE', '키스오브라이프', 'tripleS', '트리플에스',
  'Hearts2Hearts', '하츠투하츠', 'KATSEYE', '캣츠아이', 'XG', 'NiziU', '니쥬', 'NEXZ',
  'AHOF', '아홉', 'KickFlip', '킥플립', 'MEOVV', '미야오', 'izna', '이즈나',
  'MONSTA X', '몬스타엑스', 'GOT7', '갓세븐', 'SHINee', '샤이니', 'Super Junior', '슈퍼주니어',
  'Girls Generation', '소녀시대', '2NE1', '투애니원', 'MAMAMOO', '마마무', 'Apink', '에이핑크',
  'BTOB', '비투비', '위너', 'iKON', 'PENTAGON', 'TO1',
  '청하', '권은비', '최예나', '이채연', '장원영', '안유진', '김채원', '백현', 'BAEKHYUN',
  'TAEMIN', '태민', 'TAEYEON', '태연', 'SUNMI', '선미', 'HWASA', '화사',
  '유아', '은하', '비비지', 'VIVIZ', '여자친구', 'GFRIEND', 'fromis_9', '프로미스나인',
  'WOODZ', '우즈', '조승연', 'UNIQ', 'Wanna One', '워너원', 'IZ*ONE', '아이즈원', 'I.O.I', '아이오아이',
  'Block B', '블락비', 'ZICO', '지코', '송민호', '강다니엘',
  'SixTONES', 'timelesz', 'Snow Man', 'King & Prince', 'なにわ男子', 'Travis Japan',
  'Hey! Say! JUMP', 'Kis-My-Ft2', 'Number_i', 'BE:FIRST', '&TEAM', 'INI', 'JO1', 'ME:I', 'IS:SUE',
  'AKB48', 'SKE48', 'NMB48', 'HKT48', 'STU48', 'NGT48', '乃木坂46', '櫻坂46', '日向坂46',
  'ももいろクローバーZ', 'モーニング娘', '超ときめき宣伝部', 'FRUITS ZIPPER', 'CANDY TUNE',
  'CUTIE STREET', '=LOVE', '≠ME', '≒JOY', 'SWEET STEADY', '台風少年團', '時代少年團', 'TFBOYS',
  '王俊凱', '王源', '易烊千璽', '飛輪海', '威神V',
];

const creditOnly = [
  'V', '뷔', 'Jin', '진', 'RM', 'SUGA', '리사', 'Lia', 'Kai', 'EXO', '엑소',
  '있지', '아이들', '지수', '미연', '아이콘', 'WENDY', '슬기',
  'Do Kyung Soo', 'D.O.', '디오', 'CHEN', 'SEHUN', 'SUHO', 'Joy', '조이', 'Irene', '아이린',
  'TWICE', '트와이스', 'NAYEON', '나연', 'JIHYO', '지효', 'MISAMO', 'IVE', '아이브',
  'Winner', 'T.O.P', '탑', '태양', 'HIGHLIGHT', '하이라이트', 'ARASHI', '嵐', 'X1', '엑스원',
];

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[_’']/g, ' ').replace(/\s+/g, ' ').trim();
}

const normalizedCredits = new Set([...distinctive, ...creditOnly].map(normalize));
const escapedNames = distinctive.map(name => normalize(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const nameInText = new RegExp(`(?<![\\p{L}\\p{N}])(?:${escapedNames.join('|')})(?![\\p{L}\\p{N}])`, 'u');
const creditPrefix = /^(?:feat(?:uring)?\.?|ft\.?|with|prod(?:uced by)?\.?|피처링)\s+/u;
const officialChannel = /\s*(?:-\s*topic|official(?:\s+(?:channel|music))?|vevo|公式)\s*$/u;

export function isIdolMusic(title: string, channel: string): boolean {
  const normalizedChannel = normalize(channel);
  const normalizedTitle = normalize(title);
  if (normalizedChannel === 'hana official' || /^LISA(?:\s*-\s*Topic|\s+Official)?$/u.test(channel.trim()) ||
      normalizedCredits.has(normalizedChannel.replace(officialChannel, '')) ||
      nameInText.test(normalizedChannel) || nameInText.test(normalizedTitle)) return true;

  const leadingCredit = normalizedTitle.split(/\s+[-–—|:]\s+/u, 1)[0];
  if (normalizedCredits.has(leadingCredit) || /^#/.test(leadingCredit) && normalizedCredits.has(leadingCredit.slice(1).trim())) {
    return true;
  }
  // Short names such as V, Jin and IVE need a credit marker to avoid common-word matches.
  const credits = normalizedTitle.matchAll(/(?:\b(?:feat(?:uring)?\.?|ft\.?|with|prod\.?|produced by)|피처링)\s+([^()[\]{}|]+)/gu);
  for (const match of credits) {
    const names = match[1].split(/\s*(?:[,/&+]|\band\b)\s*/u);
    if (names.some(name => normalizedCredits.has(name.trim().replace(creditPrefix, '')))) return true;
  }
  return false;
}
