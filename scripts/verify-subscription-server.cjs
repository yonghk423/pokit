// Runs the actual Edge Function handlers with isolated Apple verification and storage fixtures.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
let checks = 0;
const assetPaths = new Map();
function recordAssets(bucket, paths) { for (const objectPath of paths) assetPaths.set(`${bucket}/${objectPath}`, { bucket, path: objectPath }); }
const compiled = new Map();
function compile(file) {
  if (!compiled.has(file)) compiled.set(file, ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText);
  return compiled.get(file);
}
function readData(file, key) {
  const exports = {};
  vm.runInNewContext(compile(path.resolve(file)), { exports });
  return key ? exports[key] : Object.values(exports)[0];
}
async function run(name, body, scenario, expected, item) {
  let handler, storageCalls = 0, lookups = 0;
  const admin = {
    storage: { from: bucket => ({
      list: async () => { storageCalls++; return { data: [{ name: 'p7-1.webp' }] }; },
      download: async () => { storageCalls++; return { data: { text: async () => '{}', arrayBuffer: async () => new ArrayBuffer(1) } }; },
      createSignedUrl: async objectPath => { storageCalls++; recordAssets(bucket, [objectPath]); return { data: { signedUrl: 'https://example.test/file' } }; },
      createSignedUrls: async paths => { storageCalls++; recordAssets(bucket, paths); return { data: paths.map(() => ({ signedUrl: 'https://example.test/file' })) }; },
    }) },
  };
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file);
    const mod = { exports: {} }; cache.set(file, mod.exports);
    const code = compile(file);
    vm.runInNewContext(code, {
      exports: mod.exports, module: mod, Request, Response, AbortSignal, console, btoa,
      fetch: async () => { throw new Error('Unexpected network call in isolated handler test'); },
      Deno: { serve: fn => { handler = fn; }, env: { get: () => 'fixture' } },
      require: id => {
        if (id.endsWith('/applePurchaseAccess.ts')) {
          const check = environment => async (proofs, sku) => {
            assert.equal(sku, 'daylight.item.' + item.replaceAll('-', '_'), name + ' must derive the product from the asset');
            lookups++;
            assert.deepEqual(proofs, ['signed-fixture']);
            assert.equal(environment, name.endsWith('-sandbox') ? 'Sandbox' : 'Production');
            if (scenario === 'active') return null;
            if (scenario === 'unavailable') return { status: 503, error: 'subscription_verification_unavailable' };
            return { status: 403, error: 'subscription_required' };
          };
          return { checkApplePurchaseAccess: check('Production'), checkSandboxPurchaseAccess: check('Sandbox') };
        }
        return id.startsWith('npm:') ? { createClient: () => admin } : load(path.resolve(path.dirname(file), id));
      },
    }, { filename: file });
    return mod.exports;
  }
  load(path.resolve('supabase/functions', name, 'index.ts'));
  const response = await handler(new Request('https://example.test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, product: 'lifetime', productId: 'daylight.item.unrelated', signedTransactions: ['signed-fixture'], userId: 'forged-user', isPro: true }) }));
  assert.equal(response.status, expected, `${name} ${scenario}: ${await response.clone().text()}`);
  if (expected !== 200) assert.equal(storageCalls, 0, `${name}: must not access storage before authorization`);
  if (scenario === 'free') assert.equal(lookups, 0);
  else assert.equal(lookups, 1);
  checks++;
}
(async () => {
  const catalog = new Map(fs.readFileSync('docs/development/daylight-item-products.csv', 'utf8')
    .trim().split(/\r?\n/).slice(1).map(line => {
      const [category, product, type, price] = line.split(',');
      assert.equal(type, 'Non-Consumable');
      assert.equal(price, '500');
      assert.match(product, /^daylight\.item\.[a-z0-9_]+$/);
      return [product.slice('daylight.item.'.length).replaceAll('_', '-'), category];
    }));
  assert.equal(catalog.size, 215);
  const handdrawn = readData('supabase/functions/calendar-store/handdrawnDiaryAssets.ts', 'handdrawnDiaryAssets');
  const paid = [], free = [];
  for (const [id, category] of catalog) {
    if (category === 'film' || category === 'illustration') continue;
    if (id.startsWith('daylight-cafe')) {
      paid.push(['calendar-theme', { themeId: id, revision: id + '-v1' }, id]);
    } else {
      for (const endpoint of ['store-download', 'calendar-store']) paid.push([endpoint, { id, format: 2 }, id]);
    }
  }
  for (const id of readData('supabase/functions/calendar-store/proDiaryIds.ts')) assert(catalog.has(id), id);
  for (const [id, asset] of handdrawn) {
    assert.equal(catalog.has(id), asset.pro, id);
    if (!asset.pro) free.push(['store-download', { id, format: 2 }]);
  }
  for (const [file, version, pack] of [
    ['posterCollectionFiles','poster-collection-v1'],
    ['seasonCollectionFiles'], ['seasonWinterFiles','season-winter-v2','season-winter'],
    ['texturedWatercolorFiles','textured-watercolor-v2'], ['everydayCinemaFiles','everyday-cinema-v2'],
    ['warmSepiaFiles','warm-sepia-open-panel-v2'], ['citypopRetroFiles','citypop-retro-v1'],
  ]) {
    for (const [themeId, value] of Object.entries(readData(`supabase/functions/calendar-theme/${file}.ts`))) {
      const group = file === 'seasonCollectionFiles' ? 'season-' + value.season : pack;
      const revision = themeId === 'textured-watercolor-01-fly-kite' ? 'textured-watercolor-v1' : version ?? group + '-v1';
      if (group) paid.push(['calendar-theme', { themeId, revision }, 'pack-' + group]);
      else free.push(['calendar-theme', { themeId, revision }]);
    }
  }
  assert.deepEqual(new Set(paid.map(entry => entry[2])), new Set([...catalog].filter(([, category]) => category !== 'film').map(([id]) => id)));
  paid.push(['character-pack', { action: 'download' }, 'protagonist-7'],
    ['calendar-artwork-download', { styleId: 'textured-watercolor' }, 'textured-watercolor']);
  free.push(['calendar-store', { id: 'weather' }], ['character-pack', { action: 'preview' }],
    ['calendar-theme', { themeId: '01-rush-hour-commute' }]);
  for (const suffix of ['', '-sandbox']) {
    for (const [name, body, id] of paid) {
      for (const [scenario, expected] of [['denied',403], ['unavailable',503], ['active',200]]) {
        await run(name + suffix, body, scenario, expected, id);
      }
    }
    for (const [name, body] of free) await run(name + suffix, body, 'free', 200);
  }
  console.log(`${checks} server authorization checks passed`);
  const manifestIndex = process.argv.indexOf('--asset-manifest');
  if (manifestIndex >= 0) {
    assert(process.argv[manifestIndex + 1], 'manifest output path required');
    fs.writeFileSync(process.argv[manifestIndex + 1], JSON.stringify([...assetPaths.values()], null, 2) + '\n');
    console.log(`${assetPaths.size} unique fixture-resolved asset paths recorded (not a live storage check)`);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
