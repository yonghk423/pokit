// A plain cafe outing, a date, a celebration, or a meal keeps its existing rule.
export function isWorkPlaceCandidate(title: string) {
  if (/생일|생신|기념일|데이트|식사|회식|birthday|anniversary|\bdate\b|誕生日|記念日|デート|生日|紀念日|約會/i.test(title)) return false;
  return /작업|공부|업무|근무|(?:^|[\s,·(]|에서)일(?:$|[\s,·)!?.]|하[기러는면서다]|할|해요)|\b(?:work|working|study|studying)\b|勉強|作業|仕事|工作|讀書|自習/i.test(title);
}

export function isUpcomingWorkPlan(title: string, date: string, today: string) {
  return date >= today && isWorkPlaceCandidate(title);
}
