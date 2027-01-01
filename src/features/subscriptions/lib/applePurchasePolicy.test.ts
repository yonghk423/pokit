import { authorizeApplePurchase, authorizeApplePurchaseWithReviewSupport, isActiveDaylightPurchase } from '../../../../supabase/functions/_shared/applePurchasePolicy';
import { SignedDataVerifier, Environment } from '@apple/app-store-server-library';
import { appleRootG3 } from '../../../../supabase/functions/_shared/appleRoot';
const sku = 'daylight.item.film_rose';
const valid = { bundleId: 'com.yonghee.pokit', environment: 'Production', transactionId: '123', originalTransactionId: '100', productId: sku, type: 'Non-Consumable' };
it('keeps Sandbox and Production purchases isolated', () => {
  const sandbox = { ...valid, environment: 'Sandbox' };
  expect(isActiveDaylightPurchase(sandbox, 'Sandbox', sku)).toBe(true);
  expect(isActiveDaylightPurchase(sandbox, 'Production', sku)).toBe(false);
  expect(isActiveDaylightPurchase(valid, 'Sandbox', sku)).toBe(false);
});
it.each([
  { bundleId: 'other' }, { environment: 'Sandbox' }, { productId: 'fake' },
  { type: 'Consumable' }, { revocationDate: 1 }, { isUpgraded: true }, { transactionId: undefined },
])('rejects invalid purchase %j', change => expect(isActiveDaylightPurchase({ ...valid, ...change }, 'Production', sku)).toBe(false));
it.each(['monthly', 'yearly', 'lifetime'])('never treats %s as an item purchase', async productId => {
  for (const environment of ['Production', 'Sandbox']) {
    const legacy = { ...valid, environment, productId, expiresDate: Date.now() + 60000,
      type: productId === 'lifetime' ? 'Non-Consumable' : 'Auto-Renewable Subscription' };
    const latest = jest.fn();
    expect(await authorizeApplePurchase(['old'], environment, async () => legacy, latest, sku)).toBe(false);
    expect(isActiveDaylightPurchase(legacy, environment, productId)).toBe(false);
    expect(latest).not.toHaveBeenCalled();
  }
});
it('checks latest revocation even for a valid older proof', async () => {
  const verify = jest.fn().mockResolvedValueOnce(valid).mockResolvedValueOnce({ ...valid, revocationDate: 1 });
  expect(await authorizeApplePurchase(['old'], 'Production', verify, async () => 'latest', sku)).toBe(false);
});
it('rejects a mismatched transaction from the latest lookup', async () => {
  const verify = jest.fn().mockResolvedValueOnce(valid).mockResolvedValueOnce({ ...valid, transactionId: 'other' });
  expect(await authorizeApplePurchase(['old'], 'Production', verify, async () => 'latest', sku)).toBe(false);
});
it('rechecks the same non-consumable on every download and stops after a refund', async () => {
  const latest = jest.fn(async () => 'latest');
  const verify = jest.fn(async (proof: string) =>
    proof === 'refunded' ? { ...valid, revocationDate: Date.now() } : valid);
  const download = () => authorizeApplePurchase(['proof'], 'Production', verify, latest, sku);
  for (let i = 0; i < 10; i++) expect(await download()).toBe(true);
  latest.mockResolvedValueOnce('refunded');
  expect(await download()).toBe(false);
  expect(latest).toHaveBeenCalledTimes(11);
});
it('fails closed when Apple is unavailable', async () => {
  await expect(authorizeApplePurchase(['proof'], 'Production', async () => valid, async () => { throw new Error('offline'); }, sku)).rejects.toThrow('offline');
});
it('rejects forged JWS using the actual Apple verifier', async () => {
  const verifier = new SignedDataVerifier([Buffer.from(appleRootG3, 'base64')], false, Environment.PRODUCTION, 'com.yonghee.pokit', 6762331629);
  await expect(verifier.verifyAndDecodeTransaction('eyJhbGciOiJFUzI1NiJ9.eyJwcm9kdWN0SWQiOiJtb250aGx5In0.fake')).rejects.toThrow();
});
it('rejects missing or excessive proofs before verification', async () => {
  const verify = jest.fn();
  for (const proofs of [null, [], Array(9).fill('x'), ['x'.repeat(24001)]]) expect(await authorizeApplePurchase(proofs, 'Production', verify, async () => '', sku)).toBe(false);
  expect(verify).not.toHaveBeenCalled();
});

it('reports retryable verification failures as unavailable instead of no purchase', async () => {
  const failure = Object.assign(new Error('OCSP unavailable'), { retryable: true });
  await expect(authorizeApplePurchase(['proof'], 'Production', async () => { throw failure; }, async () => 'unused', sku)).rejects.toBe(failure);
});

describe('App Review purchase verification', () => {
  const mismatch = new Error('verified_environment_mismatch');
  const factory = (transaction = { ...valid, environment: 'Sandbox' }) => {
    const production = { verify: jest.fn(async (_proof: string) => { throw mismatch; }), latest: jest.fn(async () => 'production-latest') };
    const sandbox = { verify: jest.fn(async (_proof: string) => transaction), latest: jest.fn(async () => 'sandbox-latest') };
    return { production, sandbox, get: jest.fn((environment: string) => environment === 'Production' ? production : sandbox) };
  };
  it('supports a signed Sandbox review purchase on the production route', async () => {
    const deps = factory();
    expect(await authorizeApplePurchaseWithReviewSupport(['proof'], 'Production', true, deps.get, e => e === mismatch, sku)).toBe(true);
    expect(deps.sandbox.latest).toHaveBeenCalledWith('123');
    expect(deps.sandbox.verify).toHaveBeenLastCalledWith('sandbox-latest');
    expect(deps.production.latest).not.toHaveBeenCalled();
  });
  it('keeps real production purchases on the production API', async () => {
    const production = { verify: jest.fn(async () => valid), latest: jest.fn(async () => 'production-latest') };
    const get = jest.fn(() => production);
    expect(await authorizeApplePurchaseWithReviewSupport(['proof'], 'Production', true, get, () => false, sku)).toBe(true);
    expect(production.latest).toHaveBeenCalledWith('123');
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('Production');
  });
  it.each(['forged signature', 'wrong bundle', 'OCSP unavailable'])('never retries Sandbox for %s', async message => {
    const get = jest.fn(() => ({ verify: async () => { throw new Error(message); }, latest: async () => '' }));
    expect(await authorizeApplePurchaseWithReviewSupport(['forged'], 'Production', true, get, e => e === mismatch, sku)).toBe(false);
    expect(get.mock.calls).toHaveLength(1);
  });
  it('does not upgrade the sandbox-only route to production', async () => {
    const deps = factory();
    expect(await authorizeApplePurchaseWithReviewSupport(['proof'], 'Sandbox', false, () => deps.production, e => e === mismatch, sku)).toBe(false);
    expect(deps.sandbox.verify).not.toHaveBeenCalled();
  });
  it.each([{ type: 'Consumable' }, { revocationDate: 1 }, { bundleId: 'other' }, { environment: 'Xcode' }])('rejects invalid review purchases %j', async change => {
    const deps = factory({ ...valid, environment: 'Sandbox', ...change });
    expect(await authorizeApplePurchaseWithReviewSupport(['proof'], 'Production', true, deps.get, e => e === mismatch, sku)).toBe(false);
    expect(deps.sandbox.latest).not.toHaveBeenCalled();
  });
  it('rejects latest Sandbox transactions with a different environment', async () => {
    const deps = factory();
    deps.sandbox.verify.mockResolvedValueOnce({ ...valid, environment: 'Sandbox' }).mockResolvedValueOnce(valid);
    expect(await authorizeApplePurchaseWithReviewSupport(['proof'], 'Production', true, deps.get, e => e === mismatch, sku)).toBe(false);
  });
  it('denies unbounded input before selecting an environment', async () => {
    const deps = factory();
    for (const proofs of [[], Array(9).fill('x'), ['x'.repeat(24001)]]) {
      expect(await authorizeApplePurchaseWithReviewSupport(proofs, 'Production', true, deps.get, () => true, sku)).toBe(false);
    }
    expect(deps.get).not.toHaveBeenCalled();
  });
});

it('rejects a review purchase revoked in the latest Apple response', async () => {
  const mismatch = new Error('environment');
  const sandbox = { ...valid, environment: 'Sandbox' };
  let calls = 0;
  const get = (environment: string) => ({
    verify: async () => { if (environment === 'Production') throw mismatch; return ++calls === 1 ? sandbox : { ...sandbox, revocationDate: 1 }; },
    latest: async () => 'latest',
  });
  expect(await authorizeApplePurchaseWithReviewSupport(['proof'], 'Production', true, get, e => e === mismatch, sku)).toBe(false);
});
it('propagates temporary Sandbox verification failure instead of granting access', async () => {
  const mismatch = new Error('environment');
  const outage = Object.assign(new Error('OCSP'), { retryable: true });
  await expect(authorizeApplePurchaseWithReviewSupport(['proof'], 'Production', true, environment => ({
    verify: async () => { throw environment === 'Production' ? mismatch : outage; },
    latest: async () => '',
  }), e => e === mismatch, sku)).rejects.toBe(outage);
});

it('accepts only the requested non-consumable and checks refunds on the latest transaction', async () => {
  const product = 'daylight.item.pack_season_spring';
  const purchase = { ...valid, productId: product, type: 'Non-Consumable' };
  const check = (expected: string, latest = {}) => authorizeApplePurchaseWithReviewSupport(
    ['proof'], 'Production', false, () => ({
      verify: async proof => proof === 'proof' ? purchase : { ...purchase, ...latest },
      latest: async () => 'latest',
    }), () => false, expected);
  expect(await check(product)).toBe(true);
  expect(await check('daylight.item.pack_season_summer')).toBe(false);
  expect(await check(product, { revocationDate: Date.now() })).toBe(false);
  expect(await check(product, { productId: 'lifetime' })).toBe(false);
});
