const documents = new Set([
  '면접예상질문', '면접답변', '이력서', '자소서', '자기소개서', '경력기술서', '지원동기',
  '포트폴리오', '입사지원서', '과제', '리포트', '레포트', '논문', '논문초안',
  '참고문헌', '연구계획서', '설문데이터', '발표자료', '보고서', '기획서', '제안서',
  '회의록', '견적서', '엑셀자료', '업무일지', 'ppt', '이메일답장', '계약서',
  '블로그글', '원고', '소설초안', '뉴스레터', '대본', '에세이', '번역문',
  '사업계획서', '시장조사자료', '홍보문구', '광고카피', '독서기록', '독후감', '일기',
  '가계부', '올해목표', '한달회고', '할일목록',
]);
const documentAction = /(?:을|를)?(?:다시)?(?:보강|보완|수정|업데이트|첨삭|작성|쓰기|읽기|다듬기|정리|검토|만들기|마무리|퇴고|편집|완성|준비)$/u;

// Match the whole phrase so a device purchase or a book club isn't a solo session.
const hobbyPhrases = [
  /^(?:(?:노트북|태블릿|아이패드)(?:으로|로))?(?:웹서핑|인터넷서핑|필기|드로잉|그림그리기)$/u,
  /^(?:밀린|읽던|새로산)?(?:책|소설|에세이|전자책|만화책|만화|웹툰|웹소설|잡지|시집|동화책|원서)(?:을|를)?(?:읽기|읽으러가기|읽어야지|읽을거야|보기|정주행)$/u,
  /^(?:(?:좋은문장|시|책|소설|명언)필사|필사|책구절옮겨쓰기|명언따라쓰기|만년필로글쓰기)$/u,
  /^(?:손글씨|캘리그라피|글씨체|영어필기체|드로잉|크로키)연습$/u,
  /^(?:바탕화면|노션|다이어리|플래너|독서노트|사진앨범|인생네컷)꾸미기$/u,
  /^(?:노트북파일|북마크|스티커|사진|사진첩|폰사진|여행사진|여행기록|플리|플레이리스트|영화리스트)정리$/u,
  /^(?:다꾸|낙서|아이패드드로잉|인물스케치|컬러링북색칠|(?:그림|캐릭터|색연필로|이모티콘)그리기)$/u,
  /^(?:뜨개질|(?:코바늘|대바늘|목도리|수세미)뜨기|자수놓기|십자수|종이접기)$/u,
  /^(?:스크랩북|키링|책갈피|포토북|사진콜라주|플레이리스트|플리|읽고싶은책목록)만들기$/u,
  /^(?:(?:스도쿠|가로세로낱말퍼즐|네모로직|체스퍼즐|바둑사활문제|암호퍼즐)풀기|십자말풀이|틀린그림찾기|미로찾기|큐브맞추기)$/u,
  /^(?:여행사진고르기|사진에글귀넣기|웹소설구상|캐릭터설정짜기)$/u,
  /^(?:불렛저널|감사일기|여행일기|한줄일기|시|짧은글|단편소설|팬픽|편지|엽서|영화감상문|노랫말)(?:을|를)?쓰기$/u,
  /^(?:(?:이어폰으로)?(?:음악|노래|팟캐스트|오디오북)듣기|좋아하는노래모으기|새앨범감상|가사해석)$/u,
];

// A submission reminder alone needs no workspace. Reviewing openings or
// preparing a document before submitting it is still a desk session.
function isApplicationSession(text: string) {
  if (!/(?:이력서|자소서|자기소개서|경력기술서|지원서|포트폴리오)/u.test(text)) return false;
  if (!/(?:제출|지원|접수|보내기|전송)(?:까지|완료하기|해두기)?$/u.test(text)) return false;
  // Keep fixed locations, group activities, negations and other outings in
  // the full classifier. A deadline describing the posting is not a cancellation.
  if (/에서|집공|재택|자택|사무실|예약|카페|도서관|방문|현장|대면|직접제출|우편|회의|상담|피드백|같이|함께|모임|참석|취소|보류|안하기|하지않|안(?:할|하|해|제출)|말고|포기|식사|점심|저녁|면접장|준비물/u.test(text)) return false;
  const review = /(?:공고|채용정보|채용요강|구인정보)(?:를|을)?(?:다시)?(?:확인|검토|검색|정리|찾기|살펴보|체크)/u;
  const editing = /(?:이력서|자소서|자기소개서|경력기술서|지원서|포트폴리오)(?:를|을)?(?:다시|최종)?(?:준비|작성|보강|보완|수정|정리|검토|다듬|완성|마무리|업데이트|고치|쓰)/u;
  return review.test(text) || editing.test(text);
}

// Only override a generic model decision for a complete, standalone activity.
// Longer titles can contain bookings, negations or several different plans.
export function isStandaloneDeskTask(title: string) {
  const text = title.normalize('NFKC').toLowerCase().replace(/\s+/gu, '').replace(/[.!~]+$/u, '');
  if (/^(?:노트북|아이패드|태블릿)(?:을|를)?(?:하기|하다|하러가기|할거야|해야지|좀하기)$/u.test(text)) return true;
  const task = text.replace(/(?:하기|할거야|해야지|미리미리)$/u, '');
  if (isApplicationSession(task) || hobbyPhrases.some(pattern => pattern.test(task))) return true;
  return /^(?:기술면접|면접|시험|중간고사|기말고사|1분자기소개)(?:을|를)?(?:미리미리|미리)?(?:준비|대비|연습)$/u.test(task)
    || (documentAction.test(task) && documents.has(task.replace(documentAction, '')))
    || /^(?:(?:토익|알고리즘|수학)?(?:기출)?문제(?:풀기|풀이)|오답노트정리|영어단어암기|한국사복습|자격증공부|과제|독서|글쓰기|코딩)$/u.test(task)
    || /^(?:코드리뷰|버그수정|테스트코드작성|(?:api|데이터베이스)설계|코드리팩토링|sql쿼리작성|(?:오류원인|실험결과|매출데이터|경쟁사)분석)$/u.test(task)
    || /^(?:시안수정|(?:로고|배너)디자인|와이어프레임만들기|(?:썸네일|카드뉴스|상세페이지)제작|사진보정|영상편집|자막수정|스토리보드작성|아이콘그리기)$/u.test(task)
    || /^(?:(?:콘텐츠|서비스)기획|(?:마케팅전략|사업아이템)구상|(?:여행|주간)계획(?:짜기|세우기))$/u.test(task);
}

// Strong signals for a solo session, even if the model only returns preparation advice.
export function isSoloWorkSession(title: string) {
  // Whole activities take precedence over substrings like 데이트 in 업데이트 and 회의 in 회의록.
  if (isStandaloneDeskTask(title)) return true;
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
  if (/생일|생신|기념일|(?<!업)데이트|식사|회식|birthday|anniversary|\bdate\b|誕生日|記念日|デート|生日|紀念日|約會/i.test(title)) return false;
  return isSoloWorkSession(title) || /작업|공부|업무|근무|(?:^|[\s,·(]|에서)일(?:$|[\s,·)!?.]|하[기러는면서다]|할|해요)|\b(?:work|working|study|studying)\b|勉強|作業|仕事|工作|讀書|自習/i.test(title);
}

export function isUpcomingWorkPlan(title: string, date: string, today: string) {
  return date >= today && isWorkPlaceCandidate(title);
}
