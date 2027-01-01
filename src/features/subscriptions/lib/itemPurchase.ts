import Purchases, { PRODUCT_CATEGORY } from 'react-native-purchases';
import { Alert, Platform } from 'react-native';
import { itemProduct } from '../../../../supabase/functions/_shared/itemProduct';
import { useSubscriptionStore } from '../model/subscriptionStore';
import { invalidItem } from './itemCatalog';
import { reportSubscriptionIssue } from './subscriptionDiagnostics';
import { t } from '@shared/lib/i18n/model/translate';

type State = ReturnType<typeof useSubscriptionStore.getState>;
export function ownsItem(state: State, id: string) {
  const sku = itemProduct(id);
  return state.itemProducts?.has(sku) ??
    state.customerInfo?.entitlements.active[sku]?.productIdentifier === sku;
}

export function hasRestorablePurchases(state: State) {
  return state.itemProducts ? [...state.itemProducts].some(sku => sku.startsWith('daylight.item.')) :
    Object.entries(state.customerInfo?.entitlements.active ?? {}).some(([sku, right]) =>
      sku.startsWith('daylight.item.') && right.productIdentifier === sku);
}

let busy = false;
export async function unlockItem(id: string): Promise<boolean> {
  const state = useSubscriptionStore.getState;
  if (ownsItem(state(), id)) return true;
  if (busy) return false;
  busy = true;
  try {
    if (!state().isHydrated) await state().hydrate();
    if (!state().isConfigured || Platform.OS !== 'ios') throw new Error('Unavailable');
    const info = await state().refreshCustomerInfo();
    if (ownsItem(state(), id)) return true;
    if (!info) throw new Error('Cannot verify current purchases');
    const sku = itemProduct(id);
    const products = await Purchases.getProducts([sku], PRODUCT_CATEGORY.NON_SUBSCRIPTION);
    const product = products.find(p => p.identifier === sku);
    const reason = invalidItem(product);
    if (!product || reason) {
      reportSubscriptionIssue(reason ?? 'MissingProduct');
      if (__DEV__) console.warn('[item-purchase]', reason, sku);
      Alert.alert(t('item.unavailable'), t('item.retry'));
      return false;
    }
    const confirmed = await new Promise<boolean>(resolve => Alert.alert(product.title,
      t('item.confirm', { price: product.priceString }), [
        { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('item.buy'), onPress: () => resolve(true) },
      ]));
    if (!confirmed) return false;
    if (ownsItem(state(), id)) return true;
    const { customerInfo } = await Purchases.purchaseStoreProduct(product);
    state().applyCustomerInfo(customerInfo);
    await state().refreshItemProducts();
    if (!ownsItem(state(), id)) {
      Alert.alert(t('item.pending'), t('item.restore'));
      return false;
    }
    return true;
  } catch (error) {
    if (!(error as { userCancelled?: boolean })?.userCancelled) {
      reportSubscriptionIssue('Purchase', error);
      Alert.alert(t('item.failed'), t('item.restore'));
    }
    return false;
  } finally {
    busy = false;
  }
}
