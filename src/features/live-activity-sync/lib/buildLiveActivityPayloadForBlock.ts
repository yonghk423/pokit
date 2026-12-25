import {
  filterDayPlanFlowBlocks,
  formatMinuteOfDayKo,
  blockDurationSec,
  formatBlockTimeRange,
  getLocalDateKey,
  isPriorityCompoundBlockTitle,
  normalizeReadingLiveActivityConfig,
  parseNumberedFlowLines,
  parseQuickMemoChecklist,
  quickMemoPlainBody,
  resolveBlockCategoryKey,
  resolveCategoryKeyFromLabel,
 useDayPlanRuntimeStore, useDayPlanStore } from '@entities/day-plan';
import { t } from '@shared/lib/i18n';
import {
  colorHexUsesLightInk,
  DEFAULT_QUICK_MEMO_FONT_SIZE_PT,
  getPostItFaceColorPreset,
  loadGoalDetailCategoryConfig,
  loadPostItFaceColorIdForGroup,
  loadPostItInkColorIdForGroup,
  loadQuickMemoLockPrefs,
  QUICK_MEMO_POST_IT_INK_KEY,
  QUICK_MEMO_POST_IT_KEY,
  resolvePostItInkHex,
} from '@shared/lib/storage';

import type {
  PokitLiveActivityChecklistRow,
  PokitLiveActivityPayload,
  PokitLiveActivityStatus,
  QuickMemoLiveActivityContent,
} from '../model/types';

/** App Group에 복사된 잠금화면 메모 사진 상대 경로 */
export const QUICK_MEMO_LA_PHOTO_RELATIVE_PATH = 'quick-memo/photo.jpg';

function normalizeCategoryLabel(label: string): string {
  return label === '사용쟈' ? '사용자' : label;
}

function formatChecklistTime(minutes: number): string {
  const ko = formatMinuteOfDayKo(minutes);
  return ko.replace(/^오전\s*/, '').replace(/^오후\s*/, '');
}

export function buildLiveActivityChecklistRows(input: {
  focusBlockId: string;
  status: PokitLiveActivityStatus;
}): {
  checklistTitle: string;
  checklistCountLabel: string;
  checklistRows: PokitLiveActivityChecklistRow[];
  checklistSummaryLine1: string;
  checklistSummaryLine2: string;
} {
  const { focusBlockId, status } = input;
  const plan = useDayPlanStore.getState();
  const ordered = [...filterDayPlanFlowBlocks(plan.blocks)].sort((a, b) =>
    a.startMinutes !== b.startMinutes ? a.startMinutes - b.startMinutes : a.order - b.order,
  );

  const completed = new Set(plan.completedBlockIds);
  const skipped = new Set(plan.skippedBlockIds);

  const done = new Set<string>([...completed, ...skipped]);
  const remainingBlocks = ordered.filter((b) => !done.has(b.id));
  const completedCount = completed.size;
  const skippedCount = skipped.size;
  const remainingCount = remainingBlocks.length;

  const titleOneLine = (t: string) => (t ?? '').trim().split('\n')[0].trim();
  const topRemainingTitles = remainingBlocks
    .slice(0, 3)
    .map((b) => {
      const t = titleOneLine(b.title ?? '');
      return t.length > 0 ? t : '오늘의 주인공';
    });
  const topRemainingTitlesStr = topRemainingTitles.join(', ');
  const extra = remainingCount > topRemainingTitles.length ? remainingCount - topRemainingTitles.length : 0;

  const checklistSummaryLine1 = `완료 ${completedCount}개 · 건너뜀 ${skippedCount}개 · 남은 ${remainingCount}개`;
  const checklistSummaryLine2 =
    remainingCount === 0
      ? '오늘 남은 오늘의 주인공이 없어요'
      : `남은 오늘의 주인공: ${topRemainingTitlesStr}${extra > 0 ? ` 외 ${extra}개` : ''}`;

  const savedHighlight = plan.liveActivityChecklistFocusBlockId;
  let highlightId =
    typeof savedHighlight === 'string' && ordered.some((b) => b.id === savedHighlight)
      ? savedHighlight
      : null;
  if (
    highlightId &&
    (completed.has(highlightId) || skipped.has(highlightId))
  ) {
    highlightId = null;
  }

  const sessionFocusIndex = ordered.findIndex((block) => block.id === focusBlockId);
  const safeSessionFocusIndex = sessionFocusIndex >= 0 ? sessionFocusIndex : 0;
  /** 체크리스트에서 `진행 중`으로 표시할 블록: 사용자 지정(highlight) 우선, 없으면 세션 블록. */
  const rowCurrentId = highlightId ?? focusBlockId;

  /**
   * 잠금화면 허용 높이만큼 최대한 많이 보여주기 위해 페이로드는 넉넉히 내려준다.
   * 실제로 잘리는 것은 iOS Widget 뷰가 담당한다(`ViewThatFits` + `prefix(maxListLines)` + `…`).
   * 너무 큰 payload는 ActivityKit 전송 한도를 넘길 수 있어 넉넉하되 상한은 둔다.
   */
  const maxVisible = 20;
  let visible: typeof ordered;
  if (ordered.length <= maxVisible) {
    visible = ordered;
  } else {
    let windowStart = ordered.findIndex((b) => b.id === rowCurrentId);
    if (windowStart < 0) windowStart = safeSessionFocusIndex;
    windowStart = Math.min(windowStart, Math.max(0, ordered.length - maxVisible));
    visible = ordered.slice(windowStart, windowStart + maxVisible);
  }

  const checklistRows: PokitLiveActivityChecklistRow[] = [];
  for (const block of visible) {
    let parentState: PokitLiveActivityChecklistRow['state'] = 'upcoming';
    if (completed.has(block.id)) {
      parentState = 'completed';
    } else if (skipped.has(block.id)) {
      parentState = 'skipped';
    } else if (block.id === focusBlockId && status === 'finished') {
      parentState = 'completed';
    } else if (block.id === rowCurrentId) {
      parentState = 'current';
    }

    const compoundLines = parseNumberedFlowLines(block.title);
    const isCompound = isPriorityCompoundBlockTitle(block.title);

    if (isCompound) {
      compoundLines.forEach((lineTitle, idx) => {
        const t = (lineTitle ?? '').trim();
        const title = t.length > 0 ? t : '오늘의 주인공';
        let state: PokitLiveActivityChecklistRow['state'] = parentState;
        if (parentState === 'current' && idx > 0) {
          state = 'upcoming';
        }
        checklistRows.push({
          blockId: `${block.id}__la${idx}`,
          title,
          /** 본문 줄 단위 표시는 잠금화면에서 시각 없이 쌓음(헤더 구간으로 충분). */
          timeLabel: '',
          state,
        });
      });
    } else {
      const firstLine = block.title.split(/\r?\n/)[0]?.trim() ?? '';
      const rowTitle = firstLine.length > 0 ? firstLine : '오늘의 주인공';
      checklistRows.push({
        blockId: block.id,
        title: rowTitle,
        timeLabel: formatChecklistTime(block.startMinutes),
        state: parentState,
      });
    }
  }

  return {
    checklistTitle: '오늘의 주인공 목록',
    checklistCountLabel: `${checklistRows.length}개`,
    checklistRows,
    checklistSummaryLine1,
    checklistSummaryLine2,
  };
}

function quickMemoStatusLabel(status: PokitLiveActivityStatus): string {
  switch (status) {
    case 'finished':
      return t('session.complete');
    case 'paused':
      return t('session.paused');
    case 'standby':
      return t('session.waitingToStart');
    default:
      return t('liveActivity.statusInProgress');
  }
}

/**
 * 일정·타임라인 기준 Live Activity 페이로드 조립 (세션 화면의 일시정지는 별도).
 */
export function buildLiveActivityPayloadForBlock(input: {
  blockId: string;
  status: PokitLiveActivityStatus;
  /** status === `paused` 일 때만 사용 */
  pausedRemainingSeconds?: number | null;
  checklist?: ReturnType<typeof buildLiveActivityChecklistRows>;
}): PokitLiveActivityPayload | null {
  const { blockId, status, pausedRemainingSeconds = null } = input;

  const plan = useDayPlanStore.getState();
  const block = plan.blocks.find((b) => b.id === blockId);
  if (!block) return null;

  const isQuickMemoOrigin = block.blockOrigin === 'quickMemo';
  const numberedLines = parseNumberedFlowLines(block.title);
  const isQuickMemoBlock = isQuickMemoOrigin && (numberedLines.length >= 1 || (block.title?.trim().length ?? 0) > 0);

  const runtime = useDayPlanRuntimeStore.getState();
  let timing = runtime.timelineByBlockId[blockId];
  const dayMismatch = runtime.sessionDateKey !== plan.dateKey;
  if (!timing || dayMismatch) {
    runtime.buildTimelineFromBlocks({ dateKey: plan.dateKey, blocks: plan.blocks });
    timing = useDayPlanRuntimeStore.getState().timelineByBlockId[blockId];
  }
  if (!timing && !isQuickMemoBlock) return null;

  const categoryLabel = normalizeCategoryLabel(block.category ?? '');
  const categoryKey =
    resolveBlockCategoryKey({ ...block, category: categoryLabel }) ??
    resolveCategoryKeyFromLabel(categoryLabel);
  const title = block.title?.trim() ?? '';
  const readingDataConfig =
    categoryKey === 'reading'
      ? normalizeReadingLiveActivityConfig(loadGoalDetailCategoryConfig('reading'))
      : null;

  if (
    !isQuickMemoBlock &&
    (block.blockOrigin === 'prioritySession' || isPriorityCompoundBlockTitle(block.title))
  ) {
    return null;
  }

  const totalSec = isQuickMemoBlock ? 0 : Math.round(blockDurationSec(block));

  const startsAtIso =
    !isQuickMemoBlock && status === 'standby' && timing
      ? new Date(timing.startAtMs).toISOString()
      : null;

  let endsAtIso: string | null = null;
  if (isQuickMemoBlock) {
    endsAtIso = null;
  } else if (status === 'paused') {
    endsAtIso = null;
  } else if (timing) {
    endsAtIso = new Date(timing.endAtMs).toISOString();
  }

  const checklist = input.checklist ?? buildLiveActivityChecklistRows({
    focusBlockId: block.id,
    status,
  });

  const quickMemoFaceId = loadPostItFaceColorIdForGroup(QUICK_MEMO_POST_IT_KEY);
  const quickMemoFace = getPostItFaceColorPreset(quickMemoFaceId);
  const quickMemoFaceHex = quickMemoFace.light;
  const quickMemoInkHex = resolvePostItInkHex(
    loadPostItInkColorIdForGroup(QUICK_MEMO_POST_IT_INK_KEY),
    quickMemoFaceId,
    false,
  );
  const quickMemoPrefs = loadQuickMemoLockPrefs();
  const quickMemoBodyText = isQuickMemoBlock
    ? quickMemoPlainBody(parseQuickMemoChecklist(title)) ||
      (numberedLines.length > 0 ? numberedLines.join('\n') : title)
    : '';
  const quickMemoLive: QuickMemoLiveActivityContent | null = isQuickMemoBlock
    ? {
        bodyText: quickMemoBodyText,
        statusLabel: quickMemoStatusLabel(status),
        titleLabel: t('liveActivity.quickMemoTitle'),
        faceHex: quickMemoFaceHex,
        inkHex: quickMemoInkHex,
        usesLightInk: colorHexUsesLightInk(quickMemoFaceHex),
        checklistItems: [],
        fontSizePt: quickMemoPrefs.fontSizePt ?? DEFAULT_QUICK_MEMO_FONT_SIZE_PT,
        photoRelativePath: quickMemoPrefs.photoUri ? QUICK_MEMO_LA_PHOTO_RELATIVE_PATH : null,
        showCalendar: quickMemoPrefs.showCalendar === true,
        calendarDateKey: plan.dateKey || getLocalDateKey(),
      }
    : null;

  const planMode = quickMemoLive != null ? 'quickMemo' : 'time';
  const readingForLa = planMode === 'quickMemo' ? null : readingDataConfig;

  return {
    blockId: block.id,
    title,
    category: categoryLabel,
    categoryKey,
    timeRangeLabel: formatBlockTimeRange(block),
    totalSeconds: totalSec,
    pausedRemainingSeconds:
      isQuickMemoBlock ? null : status === 'paused' ? pausedRemainingSeconds : null,
    endsAtIso,
    startsAtIso,
    status,
    readingDataConfig: readingForLa,
    checklistTitle: checklist.checklistTitle,
    checklistCountLabel: checklist.checklistCountLabel,
    checklistRows: checklist.checklistRows,
    checklistSummaryLine1: checklist.checklistSummaryLine1,
    checklistSummaryLine2: checklist.checklistSummaryLine2,
    planMode,
    priorityLive: null,
    quickMemoLive,
  };
}
