// Usage: node scripts/verify-ios-store-archive.cjs /path/to/Daylight.xcarchive
// Inspect the signed output. The native AdMob app ID alone cannot enable a banner.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { expo } = require('../app.json');
const { env } = require('../eas.json').build.production;

const archive = process.argv[2];
assert(archive?.endsWith('.xcarchive'), 'Pass the release .xcarchive path');
const app = join(archive, 'Products/Applications/POKIT.app');
function plist(dir) {
  return JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', join(dir, 'Info.plist')], { encoding: 'utf8' }));
}
const info = plist(app);
const bundle = readFileSync(join(app, 'main.jsbundle'));
assert.equal(info.CFBundleIdentifier, expo.ios.bundleIdentifier);
assert.equal(info.GADApplicationIdentifier, env.EXPO_PUBLIC_ADMOB_IOS_APP_ID);
assert.equal(info.GADDelayAppMeasurementInit, true);
const unit = env.EXPO_PUBLIC_ADMOB_SETTINGS_BANNER_IOS;
assert(unit && bundle.includes(unit), 'Production settings banner ID missing from main.jsbundle');
assert.equal(unit.split('/')[0], info.GADApplicationIdentifier.split('~')[0]);
for (const marker of ['RNGoogleMobileAdsModule', 'item.checkPrice', 'getOwnedItemProducts', 'daylight.item.']) {
  assert(bundle.includes(marker), 'Missing bundle marker ' + marker);
}
assert(readFileSync(join(app, info.CFBundleExecutable)).includes('getOwnedItemProducts'), 'Missing native purchase module');
const plugins = join(app, 'PlugIns');
const extensions = readdirSync(plugins).filter(file => file.endsWith('.appex'));
for (const target of [info, ...extensions.map(file => plist(join(plugins, file)))]) {
  assert.equal(target.CFBundleShortVersionString, expo.version, target.CFBundleIdentifier);
  assert.equal(target.CFBundleVersion, expo.ios.buildNumber, target.CFBundleIdentifier);
}
execFileSync('codesign', ['--verify', '--deep', '--strict', app]);
console.log(`Verified ${expo.version} (${expo.ios.buildNumber}), ${extensions.length} extensions, signing, AdMob IDs and store modules.`);
