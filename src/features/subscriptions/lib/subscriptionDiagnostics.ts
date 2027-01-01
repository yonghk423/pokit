import { Platform } from 'react-native';
import { LOG_LEVEL, type LogHandler, PURCHASES_ERROR_CODE } from 'react-native-purchases';

import { recordCrashlyticsError } from '@shared/lib/crashlytics';

type Stage = 'Configure' | 'CustomerLookup' | 'CustomerRefresh' | 'Attributes'
  | 'SubscriberMissing' | 'EnvironmentSync' | 'Offerings' | 'Purchase' | 'Restore'
  | 'StoreKitItems' | 'MissingProduct' | 'WrongProductType' | 'InvalidPrice';

const lastReport = new Map<string, number>();
const reportInterval = 5 * 60 * 1000;

export function purchaseErrorCode(error: unknown): PURCHASES_ERROR_CODE | undefined {
  if (!error || typeof error !== 'object' || !('code' in error)) return;
  if (typeof error.code !== 'string' && typeof error.code !== 'number') return;
  const code = String(error.code) as PURCHASES_ERROR_CODE;
  return Object.values(PURCHASES_ERROR_CODE).includes(code) ? code : undefined;
}

// Never forward native errors, userInfo, receipts, customer IDs or the original stack.
export function reportSubscriptionIssue(stage: Stage, error?: unknown, attempts = 1): void {
  if (__DEV__ || Platform.OS !== 'ios') return;
  const code = purchaseErrorCode(error);
  if (code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR ||
      (error && typeof error === 'object' && 'userCancelled' in error && error.userCancelled)) return;

  const name = `RevenueCat${stage}`;
  const key = `${name}/${code ?? 'unknown'}`;
  const now = Date.now();
  const last = lastReport.get(key);
  if (last !== undefined && now - last < reportInterval) return;
  lastReport.set(key, now);
  const diagnostic = new Error(`${name} code=${code ?? 'unknown'} attempts=${attempts}`);
  void recordCrashlyticsError(diagnostic, name, { notifySlack: false });
}

// Native automatic sync can fail even when the JS offerings promise resolves.
// The SDK's diagnostic strings are only used for reporting, never for access decisions.
export const purchasesReleaseLog: LogHandler = (level, message) => {
  if (level === LOG_LEVEL.ERROR) {
    if (message.includes('Error when syncing subscriber attributes')) {
      reportSubscriptionIssue('Attributes');
      console.error('[RevenueCat] Error when syncing subscriber attributes.');
    } else if (message.includes('The subscriber was not found.')) {
      reportSubscriptionIssue('SubscriberMissing');
      console.error('[RevenueCat] The subscriber was not found.');
    } else {
      console.error(`[RevenueCat] ${message}`);
    }
  } else if (level === LOG_LEVEL.WARN) {
    console.warn(`[RevenueCat] ${message}`);
  }
};
