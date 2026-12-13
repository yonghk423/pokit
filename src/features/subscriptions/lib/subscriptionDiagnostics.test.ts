import { recordError } from '@react-native-firebase/crashlytics';
import { Platform } from 'react-native';
import { PURCHASES_ERROR_CODE as RC } from 'react-native-purchases';

import { postSlackCrashAlert } from '@shared/lib/crashlytics';

import { reportSubscriptionIssue } from './subscriptionDiagnostics';

jest.mock('react-native-purchases', () => jest.requireActual('react-native-purchases/dist/errors'));
jest.mock('@shared/lib/crashlytics/slackCrashAlert', () => ({ postSlackCrashAlert: jest.fn() }));
jest.mock('@react-native-firebase/crashlytics', () => ({
  getCrashlytics: jest.fn(() => 'crashlytics'),
  setCrashlyticsCollectionEnabled: jest.fn(),
  recordError: jest.fn(),
}));

const originalDev = __DEV__;
const originalOS = Platform.OS;
beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(globalThis, { __DEV__: false });
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
});
afterEach(() => {
  Object.assign(globalThis, { __DEV__: originalDev });
  Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
});

it('only passes a sanitized, non-fatal diagnostic to Firebase and never sends it to Slack', async () => {
  const original = Object.assign(new Error('receipt data'), {
    code: RC.NETWORK_ERROR, userInfo: { appUserID: 'private customer' },
  });
  reportSubscriptionIssue('Restore', original);
  await new Promise(resolve => setImmediate(resolve));
  expect(recordError).toHaveBeenCalledTimes(1);
  const [, diagnostic, name] = jest.mocked(recordError).mock.calls[0];
  expect(name).toBe('RevenueCatRestore');
  expect(diagnostic.message).toBe('RevenueCatRestore code=10 attempts=1');
  expect(diagnostic.stack).not.toContain('receipt data');
  expect(diagnostic).not.toHaveProperty('userInfo');
  expect(postSlackCrashAlert).not.toHaveBeenCalled();
});

it('does not report cancellations or development failures', async () => {
  reportSubscriptionIssue('Purchase', { code: RC.PURCHASE_CANCELLED_ERROR });
  reportSubscriptionIssue('Purchase', { userCancelled: true });
  Object.assign(globalThis, { __DEV__: true });
  reportSubscriptionIssue('Configure', new Error('debug only'));
  await new Promise(resolve => setImmediate(resolve));
  expect(recordError).not.toHaveBeenCalled();
  expect(postSlackCrashAlert).not.toHaveBeenCalled();
});
