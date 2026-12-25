/** 서비스 기능 노출 설정. */
export const FEATURE_FLAGS = {
  /** 설정에서 Google Drive 날짜별 백업·복구를 다시 노출한다. */
  driveBackupSettings: true,
  /** Google OAuth 심사 기간에는 비구독자도 Google Calendar·Tasks를 연결하고 조회할 수 있다. */
  googleCalendarFreeDuringReview: true,
  /** RevenueCat 연결과 구독 메뉴. */
  proSubscriptions: true,
  /** 유료 필름의 적용·저장·공유는 Pro. 원본·따뜻한 필름·흑백 감성·크림톤과 수동 보정은 무료다. */
  proPolaroidExport: true,
  proIllustrationPacks: true,
  proAiUpgrade: false,
  /** AI 사진 탭과 생성·복구·알림·서버 요청을 함께 제어한다. 일반 사진과 추천은 별도다. */
  heroAiCameraTab: false,
  /** 종료된 AI 추천의 자동 요청과 일정 구독. 하루 준비 알림은 독립적으로 동작한다. */
  dailyRecommendations: false,
  archiveTab: false,
  /** 기존 스토리 탭은 사용하지 않는다. */
  pokitStory: false,
  /** 메이트 기능·데이터는 유지하고 주인공 화면의 가방 진입 버튼을 임시로 숨긴다. */
  mateShortcut: false,
  /** 오늘 화면의 원형·기본 리스트 보기를 임시로 숨긴다. */
  circularRoutineLayout: false,
  basicRoutineListLayout: false,
  /** 오늘 화면의 날짜 헤더 줄을 임시로 숨긴다. */
  dailyPlanDateHeader: false,
  /**
   * 하루 시작·마무리 시간 설정과 종료 시각 기반 추가 제한.
   * 화면·저장·계산 코드는 유지하고, false면 시간 제한 게이트와 프리패치가 꺼진다.
   */
  dailyRhythmWindow: false,
  /** 잠금화면 메모는 기능·저장 내용을 유지하고 상단 진입 아이콘만 임시로 숨긴다. */
  quickMemoShortcut: false,
  /** 오늘 노트는 기능·저장 내용을 유지하고 상단 진입 아이콘만 임시로 숨긴다. */
  dayNoteShortcut: false,
  /** 루틴 템플릿은 기능과 데이터를 보존한 채 탭을 숨긴다. */
  routineTemplates: false,
  /** 오늘의 한 줄은 데이터·설정을 보존한 채 임시로 숨긴다. */
  dailyQuote: false,
  /**
   * 카드 루틴 시간 표시·편집을 임시로 끈다.
   * 스케줄 데이터·모달·콜백 코드는 유지하고, 카드 UI만 가린다.
   */
  cardRoutineTimeEdit: false,
  /**
   * 하단 「오늘의 주인공」(루틴 관리) 탭을 임시로 숨긴다.
   * FixedRoutinePage·카탈로그·저장 데이터는 유지한다.
   */
  routinesManageTab: false,
};
