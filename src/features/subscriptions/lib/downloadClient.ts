import { downloadItem, itemProduct } from '../../../../supabase/functions/_shared/itemProduct';
import { isDevice } from 'expo-device';
import Purchases from 'react-native-purchases';
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { getSupabasePublishableKey, getSupabaseUrl } from '@shared/config/supabase';

type ProofModule = { getSignedTransactions(product: string): Promise<string[]> };
/** Both environments require StoreKit proof for the requested item. */
export async function invokeDownload(name: string, options: { body: Record<string, unknown>; includePurchaseProof?: boolean }) {
  const url = getSupabaseUrl(), key = getSupabasePublishableKey();
  if (!url || !key) throw new Error('download_unavailable');
  const native = options.includePurchaseProof !== false && Platform.OS === 'ios' ? requireOptionalNativeModule<ProofModule>('DaylightPurchaseProof') : null;
  const signedTransactions = native ? await native.getSignedTransactions(itemProduct(downloadItem(name, options.body))) : [];
  const localTest = __DEV__ && Platform.OS === 'ios' && !!process.env.EXPO_PUBLIC_SIMULATOR_DOWNLOAD_TOKEN;
  const localDeviceCustomers = (process.env.EXPO_PUBLIC_LOCAL_TEST_CUSTOMER_IDS ?? '').split(',').map(id => id.trim()).filter(Boolean);
  const registeredTestDevice = localTest && (!isDevice ||
    (localDeviceCustomers.length > 0 && localDeviceCustomers.includes(await Purchases.getAppUserID())));
  const suffix = registeredTestDevice || process.env.EXPO_PUBLIC_DOWNLOAD_ENVIRONMENT === 'Sandbox' ? '-sandbox' : '';
  const response = await fetch(`${url}/functions/v1/${name}${suffix}`, {
    method: 'POST', signal: AbortSignal.timeout(20000), headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...options.body, signedTransactions }),
  });
  const data = await response.json();
  if (__DEV__ && Platform.OS === 'ios' && isDevice) {
    console.info('[store-download]', {
      endpoint: name + suffix, status: response.status, error: data?.error,
      registeredTestDevice,
      appleProofCount: signedTransactions.length,
    });
  }
  return response.ok ? { data, error: null } : { data: null, error: { context: { json: async () => data } } };
}
