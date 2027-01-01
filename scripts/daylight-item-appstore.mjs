// Node 24+. The default mode only checks the local catalog. Remote writes are
// create-only, limited to missing Daylight items, never subscriptions or reviews.
import assert from 'node:assert/strict';
import { sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { itemProduct } from '../supabase/functions/_shared/itemProduct.ts';

const appId = '6762331629';
const prefix = 'daylight.item.';
const rows = readFileSync(new URL('../docs/development/daylight-item-products.csv', import.meta.url), 'utf8')
  .trim().split(/\r?\n/).slice(1).map(line => {
    const [category, sku, type, price, ko, en, ...extra] = line.split(',');
    assert.equal(extra.length, 0);
    assert.match(sku, /^daylight\.item\.[a-z0-9_]+$/);
    assert.equal(itemProduct(sku.slice(prefix.length).replaceAll('_', '-')), sku);
    assert(!sku.includes('poster'));
    assert.equal(type, 'Non-Consumable');
    assert.equal(price, '500');
    for (const name of [ko, en]) assert(name && name.length <= 30, name);
    return { category, sku, price: Number(price), ko, en };
  });
assert.equal(rows.length, 215);
for (const field of ['sku', 'ko', 'en']) assert.equal(new Set(rows.map(row => row[field])).size, rows.length);
const mode = process.argv[2] || '--check';
assert(['--check', '--audit', '--register'].includes(mode));
const filter = process.argv[3];
const targets = rows.filter(row => !filter || row.sku === filter);
assert(targets.length > 0);
console.log('Validated', rows.length, 'items. Selected', targets.length);
if (mode === '--check') process.exit(0);

const issuer = process.env.ASC_ISSUER_ID;
const file = process.env.ASC_KEY_FILE;
assert(issuer && file, 'Set ASC_ISSUER_ID and ASC_KEY_FILE');
const kid = file.match(/AuthKey_(\w+)\.p8$/)?.[1];
assert(kid);
const key = readFileSync(file);
const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = encode({ alg: 'ES256', kid, typ: 'JWT' }) + '.' +
    encode({ iss: issuer, iat: now - 10, exp: now + 600, aud: 'appstoreconnect-v1' });
  return unsigned + '.' + sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}
async function api(path, body, optional = false) {
  if (body) assert.equal(mode, '--register');
  const url = new URL(path, 'https://api.appstoreconnect.apple.com/');
  assert.equal(url.origin, 'https://api.appstoreconnect.apple.com');
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, { method: body ? 'POST' : 'GET', redirect: 'error',
      headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body), signal: AbortSignal.timeout(45000) });
    if (r.status === 404 && optional) return null;
    if (attempt < 3 && (r.status === 429 || (!body && r.status >= 500))) {
      const backoff = r.status === 429 ? 30000 : 2000;
      await delay(Math.max(backoff * 2 ** attempt, Number(r.headers.get('retry-after')) * 1000 || 0));
      continue;
    }
    const json = await r.json();
    if (!r.ok) throw Error(url.pathname + ' ' + r.status + ' ' + JSON.stringify(json.errors).slice(0, 650));
    return json;
  }
}
async function list(path) {
  const items = [];
  while (path) {
    const page = await api(path);
    items.push(...page.data);
    path = page.links?.next;
  }
  return items;
}
const rel = (type, id) => ({ data: { type, id } });
const app = 'v1/apps/' + appId;
assert.equal((await api(app)).data.attributes.bundleId, 'com.yonghee.pokit');
const territories = (await list('v2/appAvailabilities/' + appId + '/territoryAvailabilities?limit=200&include=territory'))
  .filter(t => t.attributes.available).map(t => t.relationships.territory.data);
assert(territories.some(t => t.id === 'KOR'));
const existing = new Map((await list(app + '/inAppPurchasesV2?limit=200')).map(i => [i.attributes.productId, i]));
console.log('Existing products:', existing.size, 'App territories:', territories.length);
function details({ category, sku }) {
  if (category === 'film') return ['Open a diary photo and choose Film. Apply the selected filter.', 'Use this film on your diary photos.', '다이어리 사진에 이 필름을 계속 사용할 수 있어요.'];
  if (category === 'illustration') return ['Go to Store > Illustrations > Seasons. Select the matching seasonal pack.', 'Use all calendars in this seasonal pack.', '이 계절 팩에 담긴 모든 달력을 사용할 수 있어요.'];
  if (category === 'calendar') return [sku.startsWith(prefix + 'daylight_cafe') ? 'Go to Store > Daylight Village.' : 'Go to Store > Calendar Designs.', 'Use this calendar in your photo diary.', '이 달력을 사진 다이어리에 계속 사용할 수 있어요.'];
  return ['Go to Store > Diary and select the matching decoration category.', 'Use this decoration in your diary.', '이 소품으로 다이어리를 꾸밀 수 있어요.'];
}
async function sync(row) {
  const { sku, ko, en, price } = row;
  let product = existing.get(sku);
  const create = mode === '--register';
  const [where, english, korean] = details(row);
  const fresh = !product;
  if (fresh && !create) throw Error('Missing product ' + sku);
  if (fresh) {
    product = (await api('v2/inAppPurchases', { data: {
      type: 'inAppPurchases', attributes: { productId: sku, name: en, inAppPurchaseType: 'NON_CONSUMABLE',
        reviewNote: where + ' Select ' + en + '. The gold coin marks a one-time purchase. Restore Purchases is in Settings.' },
      relationships: { app: rel('apps', appId) },
    } })).data;
  }
  assert.equal(product.attributes.productId, sku);
  assert.equal(product.attributes.inAppPurchaseType, 'NON_CONSUMABLE');
  const id = product.id, base = 'v2/inAppPurchases/' + id;
  const iap = rel('inAppPurchases', id);
  const locals = fresh ? [] : await list(base + '/inAppPurchaseLocalizations');
  for (const [locale, name, description] of [['en-US', en, english], ['ko', ko, korean]]) {
    const existingLocale = locals.find(l => l.attributes.locale === locale);
    if (existingLocale) {
      assert.equal(existingLocale.attributes.name, name);
      assert.equal(existingLocale.attributes.description, description);
      continue;
    }
    assert(create, 'Missing localization ' + locale);
    await api('v1/inAppPurchaseLocalizations', { data: {
      type: 'inAppPurchaseLocalizations', attributes: { locale, name, description },
      relationships: { inAppPurchaseV2: iap },
    } });
  }
  const schedule = fresh ? null : await api(base + '/iapPriceSchedule', undefined, true);
  if (!schedule) {
    assert(create, 'Missing price');
    const points = (await api(base + '/pricePoints?filter[territory]=KOR&limit=20')).data;
    const point = points.find(p => Number(p.attributes.customerPrice) === price);
    assert(point, 'Expected KRW price not available');
    const priceRef = { type: 'inAppPurchasePrices', id: '${price}' };
    await api('v1/inAppPurchasePriceSchedules', {
      data: { type: 'inAppPurchasePriceSchedules', relationships: {
        inAppPurchase: iap, baseTerritory: rel('territories', 'KOR'), manualPrices: { data: [priceRef] },
      } },
      included: [{ ...priceRef, attributes: { startDate: null }, relationships: {
        inAppPurchaseV2: iap, inAppPurchasePricePoint: rel('inAppPurchasePricePoints', point.id),
      } }],
    });
  } else {
    const manual = await api('v1/inAppPurchasePriceSchedules/' + schedule.data.id + '/manualPrices?include=inAppPurchasePricePoint,territory&limit=200');
    const entry = manual.data.find(p => p.relationships.territory.data.id === 'KOR' && !p.attributes.endDate);
    const point = manual.included?.find(p => p.id === entry?.relationships.inAppPurchasePricePoint.data.id);
    assert.equal(Number(point?.attributes.customerPrice), price, 'Unexpected price');
  }
  const availability = fresh ? null : await api(base + '/inAppPurchaseAvailability', undefined, true);
  if (!availability) {
    assert(create, 'Missing availability');
    await api('v1/inAppPurchaseAvailabilities', { data: {
      type: 'inAppPurchaseAvailabilities', attributes: { availableInNewTerritories: true },
      relationships: { inAppPurchase: iap, availableTerritories: { data: territories } },
    } });
  } else {
    const available = new Set((await list('v1/inAppPurchaseAvailabilities/' + availability.data.id + '/availableTerritories?limit=200')).map(t => t.id));
    assert.equal(available.size, territories.length);
    assert(territories.every(t => available.has(t.id)), 'Missing territories');
  }
  console.log(sku, id, fresh ? 'CREATED' : product.attributes.state);
}
let stopped = false;
async function worker() {
  while (!stopped && targets.length) {
    const row = targets.shift();
    try { await sync(row); }
    catch (error) {
      stopped = true;
      console.error(row.sku, error.message);
      process.exitCode = 1;
    }
  }
}
await Promise.all(Array.from({length: 3}, worker));
