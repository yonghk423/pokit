import { strict as assert } from 'node:assert';
import { checkApplePurchaseAccess, checkSandboxPurchaseAccess } from './applePurchaseAccess.ts';
const sku = 'daylight.item.film_rose';
Deno.test('missing purchase proof is denied without server credentials', async () => {
  for (const check of [checkApplePurchaseAccess, checkSandboxPurchaseAccess]) {
    assert.deepEqual(await check([], sku), { status: 403, error: 'subscription_required' });
  }
});
Deno.test('unconfigured verification fails closed', async () => {
  Deno.env.delete('APPLE_IAP_PRIVATE_KEY');
  assert.deepEqual(await checkApplePurchaseAccess(['untrusted'], sku), { status: 503, error: 'subscription_verification_unavailable' });
});
