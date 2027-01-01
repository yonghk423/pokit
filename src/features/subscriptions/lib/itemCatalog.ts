import Purchases, { PRODUCT_CATEGORY, type PurchasesStoreProduct } from 'react-native-purchases';

// The shelf and the payment prompt must agree on what can be sold.
export function invalidItem(product: PurchasesStoreProduct | undefined) {
  if (!product) return 'MissingProduct';
  if (product.productCategory !== PRODUCT_CATEGORY.NON_SUBSCRIPTION ||
      product.productType !== 'NON_CONSUMABLE') return 'WrongProductType';
  if (!product.priceString?.trim() || !product.currencyCode?.trim() ||
      !Number.isFinite(product.price) || product.price <= 0 ||
      (product.currencyCode === 'KRW' && product.price !== 500)) return 'InvalidPrice';
  return null;
}

export async function readItemPrices(skus: string[]) {
  const products = await Purchases.getProducts(skus, PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  const prices = new Map<string, string>();
  for (const product of products) {
    if (skus.includes(product.identifier) && !invalidItem(product)) {
      prices.set(product.identifier, product.priceString);
    }
  }
  return prices;
}
