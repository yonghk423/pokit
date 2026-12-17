// Strong signals for a solo session, even if the model only returns preparation advice.
export function isSoloWorkSession(title: string) {
  const text = title.normalize('NFKC').replace(/\s+/gu, '');
  if (/집에서|집공|집콕|자택|재택|사무실|회사에서|온라인|비대면|원격|화상|예약|취소|안하기|하지않|모임|회의|피드백|같이|함께|스터디그룹|현장|공사|농작업|수업|강의|학원|참석|응시|제출|마감|면접장|준비물|데이트|생일|식사|회식/u.test(text)) return false;
  if (/\b(?:at home|office|online|remote|cancelled|meeting|class|feedback)\b/i.test(title)) return false;
  const preparation = /(?:면접|시험)(?:을|를)?(?:미리미리|미리)?(?:준비|대비|연습)/u.test(text);
  const writing = /(?:이력서|자기소개서|자소서|포트폴리오|과제|기획서|보고서)(?:을|를)?(?:작성|쓰기|쓰자|쓰러|써야|수정|정리|제작|만들기|준비|다듬기|하기|완성)/u.test(text);
  const promotion = /(?:홍보|마케팅)(?:하기|작업|준비|글작성|콘텐츠제작|할거야)?[.!]*$/u.test(text)
    && !/행사|부스|거리홍보|방문|배포|촬영|공연/u.test(text);
  const study = /(?:공부|작업|업무)(?:하기|할거야|하러가기)?[.!]*$/u.test(text)
    || /^(?:일하기|일하러가기|work|study|studying)[.!]*$/iu.test(text);
  return preparation || writing || promotion || study || /^(?:독서|글쓰기|코딩|과제)(?:하기|할거야)?[.!]*$/u.test(text)
    || /\b(?:interview (?:prep(?:aration)?|practice)|(?:write|writing|edit|editing|update|updating) (?:my |a )?(?:resume|cv|cover letter)|exam prep(?:aration)?)\b/i.test(title);
}

// A plain cafe outing, a date, a celebration, or a meal keeps its existing rule.
export function isWorkPlaceCandidate(title: string) {
  if (/생일|생신|기념일|데이트|식사|회식|birthday|anniversary|\bdate\b|誕生日|記念日|デート|生日|紀念日|約會/i.test(title)) return false;
  return isSoloWorkSession(title) || /작업|공부|업무|근무|(?:^|[\s,·(]|에서)일(?:$|[\s,·)!?.]|하[기러는면서다]|할|해요)|\b(?:work|working|study|studying)\b|勉強|作業|仕事|工作|讀書|自習/i.test(title);
}

export function isUpcomingWorkPlan(title: string, date: string, today: string) {
  return date >= today && isWorkPlaceCandidate(title);
}
