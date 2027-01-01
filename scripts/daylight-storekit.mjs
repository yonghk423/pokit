import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const csv = new URL('../docs/development/daylight-item-products.csv', import.meta.url);
const destination = new URL('../ios/StoreKit/Daylight.storekit', import.meta.url);
const products = readFileSync(csv, 'utf8').trim().split(/\r?\n/).slice(1).map((line, index) => {
  const [, productID, type, displayPrice, ko, en, ...extra] = line.split(',');
  assert.match(productID, /^daylight\.item\.[a-z0-9_]+$/);
  assert(!productID.includes('poster') && ko && en && !extra.length);
  assert.equal(type, 'Non-Consumable');
  assert.equal(displayPrice, '500');
  return {
    displayPrice, familyShareable: false, internalID: String(100001 + index),
    localizations: [
      { description: '한 번 구매하면 계속 사용할 수 있어요.', displayName: ko, locale: 'ko' },
      { description: 'Unlock this item with a one-time purchase.', displayName: en, locale: 'en_US' },
    ],
    productID, referenceName: en, type: 'NonConsumable',
  };
});
assert.equal(products.length, 215);
assert.equal(new Set(products.map(item => item.productID)).size, products.length);
const config = {
  identifier: '0DAD892A-1D6D-44F3-A6A2-41054BDD6999',
  nonRenewingSubscriptions: [],
  products,
  settings: { _failTransactionsEnabled: false, _locale: 'ko_KR', _storefront: 'KOR', _storeKitErrors: [] },
  subscriptionGroups: [],
  version: { major: 3, minor: 0 },
};
if (process.argv[2] === '--write') {
  writeFileSync(destination, JSON.stringify(config, null, 2) + '\n');
} else {
  assert.deepEqual(JSON.parse(readFileSync(destination, 'utf8')), config, 'Regenerate with --write');
}
console.log('Daylight StoreKit: ' + products.length + ' non-consumable items, KRW 500 each');
