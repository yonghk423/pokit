import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

type PurchaseProof = { getOwnedItemProducts?: () => Promise<string[]> };

export async function currentItemProducts(): Promise<ReadonlySet<string> | null> {
  if (Platform.OS !== 'ios') return null;
  const proof = requireOptionalNativeModule<PurchaseProof>('DaylightPurchaseProof');
  if (!proof?.getOwnedItemProducts) return null;
  const products = await proof.getOwnedItemProducts();
  return new Set(products.filter(sku => sku.startsWith('daylight.item.')));
}
