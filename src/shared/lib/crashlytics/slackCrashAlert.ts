import { Platform } from 'react-native';

import { getSupabasePublishableKey, getSupabaseUrl } from '@shared/config/supabase';
import { getDisplayedAppVersionLabel } from '@shared/lib/support';
import { withTimeout } from '@shared/lib/withTimeout';

export type SlackCrashAlertKind = 'fatal_js' | 'non_fatal_js' | 'previous_execution' | 'recorded';

const errorTypes = new Set([
  'Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError',
  'EvalError', 'AggregateError', 'AbortError', 'NetworkError',
]);

// Never send a raw message, stack, user identifier or caller-supplied title.
// Crashlytics remains the source of diagnostic details.
export async function postSlackCrashAlert(input: {
  kind: SlackCrashAlertKind;
  errorName?: string;
}): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    const url = getSupabaseUrl();
    const apikey = getSupabasePublishableKey();
    if (!url || !apikey) return false;

    const label = getDisplayedAppVersionLabel();
    const version = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(label) ? label : 'unknown';
    const errorType = input.errorName && errorTypes.has(input.errorName)
      ? input.errorName : 'Other';
    const controller = new AbortController();
    const request = fetch(url + '/functions/v1/daylight-crash-alert', {
      method: 'POST',
      headers: { apikey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: input.kind, version, errorType }),
      redirect: 'error',
      signal: controller.signal,
    });
    const response = await withTimeout(request, 8000, controller);
    return response.ok;
  } catch {
    // Do not recursively report a failure in the crash reporter.
    return false;
  }
}
