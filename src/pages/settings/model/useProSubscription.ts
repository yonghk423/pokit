import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import { REVENUECAT_ENABLED } from '@shared/config/revenueCat';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';
import { getActiveProEntitlement, manageSubscription, restorePurchases, isProEntitlementActive, useSubscriptionStore } from '@features/subscriptions';
import { reportSubscriptionIssue } from '@features/subscriptions/lib/subscriptionDiagnostics';

export type ProPlan = 'monthly' | 'yearly';
async function refreshAfterManagement(enabled: boolean) {
  if (!enabled) return;
  try {
    await Purchases.invalidateCustomerInfoCache();
  } catch {
    // Still attempt the normal refresh when cache invalidation is unavailable.
  }
  await useSubscriptionStore.getState().refreshCustomerInfo();
}
export function useProSubscription(storeItems = false) {
  const enabled = FEATURE_FLAGS.proSubscriptions || (storeItems && REVENUECAT_ENABLED);
  const [packages, setPackages] = useState<Partial<Record<ProPlan, PurchasesPackage>>>({});
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(true);
  const isPro = useSubscriptionStore(state => isProEntitlementActive(state.customerInfo));
  const customerInfo = useSubscriptionStore(s => s.customerInfo);
  const entitlement = getActiveProEntitlement(customerInfo);
  const currentPlan = (['monthly', 'yearly'] as const).find(key => {
    const product = packages[key]?.product;
    if (!product || !entitlement) return false;
    const [id, basePlan] = product.identifier.split(':');
    return id === entitlement.productIdentifier && (!basePlan || basePlan === entitlement.productPlanIdentifier);
  }) ?? null;
  const load = useCallback(async (fromForeground = false) => {
    if (!enabled) { setStatus('unavailable'); return; }
    if (lock.current) return;
    lock.current = true;
    try {
      const currentState = useSubscriptionStore.getState();
      if (fromForeground && currentState.isConfigured) await refreshAfterManagement(enabled);
      else await currentState.hydrate();
      if (mounted.current) setStatus('loading');
      const state = useSubscriptionStore.getState();
      if (!state.isConfigured) {
        if (mounted.current) { setPackages({}); setStatus('unavailable'); }
        return;
      }
      if (!state.customerInfo) {
        // Keep retry and restore available without offering a possible second purchase.
        if (mounted.current) { setPackages({}); setStatus('error'); }
        return;
      }
      const { current } = await Purchases.getOfferings();
      if (mounted.current) {
        setPackages({ monthly: current?.monthly ?? undefined, yearly: current?.annual ?? undefined });
        setStatus(current?.monthly || current?.annual ? 'ready' : 'unavailable');
      }
    } catch (error) {
      reportSubscriptionIssue('Offerings', error);
      if (mounted.current) { setPackages({}); setStatus('error'); }
    } finally { lock.current = false; }
  }, [enabled]);
  useEffect(() => {
    mounted.current = true;
    void Promise.resolve().then(() => {
      if (mounted.current) return load();
    });
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') {
        // Account/storefront changes can also change product currency and price.
        void load(true);
      }
    });
    return () => { mounted.current = false; listener.remove(); };
  }, [load, enabled]);

  const transact = async (plan?: ProPlan): Promise<'active' | 'none' | 'cancelled' | 'error' | 'unavailable'> => {
    if (!enabled) return 'unavailable';
    if (lock.current) return 'cancelled';
    // Existing subscribers change plans in the purchasing store, never through a second new purchase.
    const state = useSubscriptionStore.getState();
    if (!state.isConfigured) return 'unavailable';
    if (plan && (!state.customerInfo || isProEntitlementActive(state.customerInfo))) return 'unavailable';
    lock.current = true;
    setBusy(true);
    try {
      if (plan) {
        if (!packages[plan]) return 'unavailable';
        const result = await Purchases.purchasePackage(packages[plan]!);
        useSubscriptionStore.getState().applyCustomerInfo(result.customerInfo);
      } else {
        const result = await restorePurchases();
        if (!result.ok) return result.reason === 'skipped' ? 'unavailable' : 'error';
        useSubscriptionStore.getState().applyCustomerInfo(result.customerInfo);
      }
      return isProEntitlementActive(useSubscriptionStore.getState().customerInfo) ? 'active' : 'none';
    } catch (error) {
      if (error && typeof error === 'object' && 'userCancelled' in error && error.userCancelled) return 'cancelled';
      reportSubscriptionIssue(plan ? 'Purchase' : 'Restore', error);
      return 'error';
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const manage = async () => {
    if (!enabled || lock.current) return 'unavailable' as const;
    lock.current = true;
    setBusy(true);
    try {
      const result = await manageSubscription(useSubscriptionStore.getState().customerInfo);
      if (result === 'opened') await refreshAfterManagement(enabled);
      return result;
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return { packages, status, busy, isPro, entitlement, currentPlan, reload: load, transact, manage };
}
