import { requireOptionalNativeModule } from 'expo-modules-core';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import { loadAppReviewPrompt, saveAppReviewPrompt } from '@shared/lib/storage/appReviewPromptStorage';

import { decideAppReviewPrompt } from './appReviewEligibility';

type ExpoStoreReviewNative = {
  isAvailableAsync?: () => Promise<boolean>;
  requestReview?: () => Promise<void>;
};

/**
 * `expo-store-review`를 직접 import하면 네이티브 모듈이 없는 개발 빌드에서
 * 시작 시점에 예외가 난다. 모듈이 있을 때만 시스템 평가 창을 연다.
 */
export async function requestSystemAppReview(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const native = requireOptionalNativeModule<ExpoStoreReviewNative>('ExpoStoreReview');
  if (!native?.requestReview) return false;
  try {
    if (native.isAvailableAsync && !(await native.isAvailableAsync())) return false;
    if (AppState.currentState !== 'active') return false;
    await native.requestReview();
    return true;
  } catch {
    return false;
  }
}

/** 첫 화면이 준비된 뒤 시작한다. 알림 센터 등으로 인한 일시적 inactive 상태는 복귀로 세지 않는다. */
export function startAppReviewChecks() {
  if (Platform.OS === 'web') return;
  let awaitingEntry = true;
  function onStateChange(state: AppStateStatus) {
    if (state === 'background') awaitingEntry = true;
    if (state !== 'active' || !awaitingEntry) return;
    awaitingEntry = false;
    void requestAppReviewIfDue();
  }

  const subscription = AppState.addEventListener('change', onStateChange);
  onStateChange(AppState.currentState);
  return () => subscription.remove();
}

/** 진행 중인 요청만 공유하고, 다음 복귀 때는 경과 시간을 다시 확인한다. */
let reviewDueCheck: Promise<void> | null = null;

export function requestAppReviewIfDue(nowMs = Date.now()): Promise<void> {
  reviewDueCheck ??= runAppReviewIfDue(nowMs).finally(() => {
    reviewDueCheck = null;
  });
  return reviewDueCheck;
}

async function runAppReviewIfDue(nowMs: number): Promise<void> {
  try {
    const existing = loadAppReviewPrompt();
    const decision = decideAppReviewPrompt({ record: existing, nowMs });
    if (!decision.request) {
      if (!existing) saveAppReviewPrompt(decision.record);
      return;
    }
    if (await requestSystemAppReview()) saveAppReviewPrompt(decision.record);
  } catch {
    // 평가 창 실패가 앱 시작을 막지 않게 한다.
  }
}
