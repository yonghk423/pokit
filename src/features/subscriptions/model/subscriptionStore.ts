import Purchases, { type CustomerInfo, PURCHASES_ERROR_CODE } from 'react-native-purchases';
import { create } from 'zustand';
import { FEATURE_FLAGS } from '@shared/config/featureFlags';

import { configurePurchases, isPurchasesConfigured, onPurchasesCustomerReady } from '../lib/configurePurchases';
import { getActiveProEntitlement, isProEntitlementActive } from '../lib/entitlement';
import { purchaseErrorCode, reportSubscriptionIssue } from '../lib/subscriptionDiagnostics';

type SubscriptionState = {
  isConfigured: boolean;
  isHydrated: boolean;
  customerInfo: CustomerInfo | null;
  lastError: string | null;
  /** SDK configure + 최초 CustomerInfo 로드 */
  hydrate: () => Promise<void>;
  refreshCustomerInfo: () => Promise<CustomerInfo | null>;
  applyCustomerInfo: (info: CustomerInfo | null) => void;
};

let customerInfoListenerAttached = false;
let pendingRefresh: Promise<CustomerInfo | null> | undefined;
let customerRevision = 0;
const retryDelays = [1000, 3000];

function canRetryLookup(error: unknown) {
  const code = purchaseErrorCode(error);
  return code === PURCHASES_ERROR_CODE.NETWORK_ERROR ||
    code === PURCHASES_ERROR_CODE.OFFLINE_CONNECTION_ERROR ||
    code === PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR ||
    code === PURCHASES_ERROR_CODE.UNKNOWN_BACKEND_ERROR;
}

// A purchase, restore or listener update takes precedence over a slower read.
// Only repeat the read, never configure, change identity or replay a transaction.
async function readCustomerInfo(get: () => SubscriptionState, setError: (message: string) => void) {
  const revision = customerRevision;
  for (let attempt = 0; ; attempt++) {
    if (revision !== customerRevision) return get().customerInfo;
    let info: CustomerInfo;
    try {
      info = await Purchases.getCustomerInfo();
    } catch (error) {
      if (revision !== customerRevision) return get().customerInfo;
      if (attempt < retryDelays.length && canRetryLookup(error)) {
        await new Promise(resolve => setTimeout(resolve, retryDelays[attempt]));
        continue;
      }
      reportSubscriptionIssue(get().customerInfo ? 'CustomerRefresh' : 'CustomerLookup', error, attempt + 1);
      const message = error && typeof error === 'object' && 'message' in error
        ? String(error.message) : '구독 정보를 불러오지 못했어요.';
      setError(message);
      console.warn('[subscriptions] getCustomerInfo failed', purchaseErrorCode(error));
      return null;
    }
    if (revision === customerRevision) get().applyCustomerInfo(info);
    return get().customerInfo;
  }
}

export const useSubscriptionStore = create<SubscriptionState>((set, get) => ({
  isConfigured: false,
  isHydrated: false,
  customerInfo: null,
  lastError: null,

  applyCustomerInfo: (info) => {
    customerRevision++;
    set({ customerInfo: info, lastError: null });
  },

  refreshCustomerInfo: () => {
    if (!isPurchasesConfigured()) {
      return Promise.resolve(null);
    }
    if (!pendingRefresh) {
      pendingRefresh = readCustomerInfo(get, lastError => set({ lastError }))
        .then(info => {
          if (info) onPurchasesCustomerReady();
          return info;
        })
        .finally(() => { pendingRefresh = undefined; });
    }
    return pendingRefresh;
  },

  hydrate: async () => {
    try {
      const ok = await configurePurchases();
      set({ isConfigured: ok });

      if (!ok) {
        set({ customerInfo: null });
        return;
      }

      if (!customerInfoListenerAttached) {
        Purchases.addCustomerInfoUpdateListener((info) => {
          get().applyCustomerInfo(info);
        });
        customerInfoListenerAttached = true;
      }

      await get().refreshCustomerInfo();
    } catch (error) {
      reportSubscriptionIssue('Configure', error);
      const message =
        error && typeof error === 'object' && 'message' in error
          ? String(error.message)
          : '구독 정보를 불러오지 못했어요.';
      set({ isConfigured: false, customerInfo: null, lastError: message });
      console.warn('[subscriptions] hydrate failed', error);
    } finally {
      set({ isHydrated: true });
    }
  },
}));

export function selectIsPro(state: SubscriptionState): boolean {
  if (!FEATURE_FLAGS.proSubscriptions) return true;
  return isProEntitlementActive(state.customerInfo);
}

export function selectCanTestProStoreItems(state: SubscriptionState): boolean {
  return selectIsPro(state);
}

export function selectProExpirationDate(state: SubscriptionState): string | null {
  return getActiveProEntitlement(state.customerInfo)?.expirationDate ?? null;
}
