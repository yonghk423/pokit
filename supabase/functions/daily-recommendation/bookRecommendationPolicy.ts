const namedExam = /토익|토플|아이엘츠|텝스|수능|토픽\s*(?:시험|기출|한국어)|\b(?:TOEIC|TOEFL|IELTS|TEPS|JLPT|HSK|GMAT|LSAT|MCAT|USMLE|NCLEX|Duolingo English Test)\b/iu;
const testPrep = /수험서|문제집|기출\s*(?:문제|문항)|모의\s*고사|검정고시|(?:공무원|자격증|공인중개사)\s*(?:시험|기출|기본서|필기|실기)|過去問|模擬試験|試験対策|受験対策|問題集|題庫|考古題|模擬試題|考試用書|多益|托福|雅思|\b(?:exam prep(?:aration)?|test prep(?:aration)?|practice tests?|exam study guide|(?:SAT|ACT|GRE|GED|AP|CPA|CFA|PMP)\s+(?:exam|prep|study guide))\b/iu;

export function isExamPrepBook(title: unknown): boolean {
  if (typeof title !== 'string') return false;
  const normalized = title.normalize('NFKC');
  return namedExam.test(normalized) || testPrep.test(normalized);
}

export function isExcludedBookRecommendation(pick: {
  category?: unknown;
  source?: unknown;
  name?: unknown;
} | null | undefined): boolean {
  return (pick?.category === 'season_book' ||
    (pick?.category === 'next_book' && pick.source !== 'shelf')) && isExamPrepBook(pick.name);
}
