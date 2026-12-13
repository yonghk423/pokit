import { LOG_LEVEL, type LogHandler } from 'react-native-purchases';

// iOS can post ATT consent while the first anonymous customer is still being
// created. Only group the diagnostics for that specific attributes response.
// A receipt, restore or customer lookup failure must retain its original level.
export function createPurchasesDevelopmentLog(simulator: boolean) {
  let starting = true;
  let missingSubscriber = false;
  let groupUntil = 0;

  const log: LogHandler = (level, message) => {
    if (message.includes('API request failed:') || message.includes('API request completed:')) {
      groupUntil = 0;
      if (starting && !missingSubscriber && /POST '\/v1\/subscribers\/[^/']+\/attributes' \(404\)/.test(message)) {
        missingSubscriber = true;
        groupUntil = Date.now() + 1000;
        console.warn('[RevenueCat] Initial subscriber attributes returned 404. Will retry once after customer lookup.');
      }
    }

    // The SDK includes the complete signed transaction at DEBUG level.
    const safe = message.replace(/(Posting (?:JWS token|(?:StoreKit 2 )?receipt) \(source:[^\n]*?\))[: ]?[\s\S]*/, '$1 [redacted]')
      .replace(/\$RCAnonymousID:[a-f0-9]{32}/gi, '[anonymous]');
    const output = `[RevenueCat] ${safe}`;
    const storeKitDiagnostic = simulator && (message.includes('StoreKitInternalError.noAccount')
      || message.includes("Couldn't find previous transactions or an AppTransaction")
      || message.includes('There was a problem with the App Store.'));
    if (storeKitDiagnostic) console.info(output);
    else if (level === LOG_LEVEL.ERROR && Date.now() < groupUntil &&
      (message.endsWith('There was an unknown backend error. The subscriber was not found.')
        || message.includes('Error when syncing subscriber attributes. Details:'))) console.debug(output);
    else if (level === LOG_LEVEL.ERROR) console.error(output);
    else if (level === LOG_LEVEL.WARN) console.warn(output);
    else if (level === LOG_LEVEL.INFO) console.info(output);
    else console.debug(output);
  };

  return {
    log,
    finishStartup() {
      starting = false;
      groupUntil = 0;
      return missingSubscriber;
    },
  };
}
