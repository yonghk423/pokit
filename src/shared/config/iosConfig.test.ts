import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import plist from '@expo/plist';

import { expo } from '../../../app.json';
import { version } from '../../../package.json';
import { iosClientId } from './googleOAuth.json';

// iOS is checked in. EAS doesn't prebuild it. Replace Expo Doctor's directory
// heuristic with checks against the native files shipped by this project.
const path = (file: string) => resolve(__dirname, '../../..', file);
const read = (file: string) => readFileSync(path(file), 'utf8');
const info = plist.parse(read('ios/Pokit/Info.plist'));
const project = read('ios/Pokit.xcodeproj/project.pbxproj');

it('ships the same version, build number and bundle ID in Expo and Xcode', () => {
  expect(expo.version).toBe(version);
  expect(info.CFBundleShortVersionString).toBe(version);
  expect(info.CFBundleVersion).toBe(expo.ios.buildNumber);
  const settings = (key: string) =>
    [...project.matchAll(new RegExp(key + ' = ([^;]+);', 'g'))].map(match => match[1]);
  expect(new Set(settings('MARKETING_VERSION'))).toEqual(new Set([version]));
  expect(new Set(settings('CURRENT_PROJECT_VERSION'))).toEqual(new Set([expo.ios.buildNumber]));
  expect(settings('PRODUCT_BUNDLE_IDENTIFIER')).toContain(expo.ios.bundleIdentifier);
});

it('keeps native sign-in and callback schemes in sync with the app', () => {
  const entitlements = plist.parse(read('ios/Pokit/Pokit.entitlements'));
  expect(entitlements['com.apple.developer.applesignin']?.includes('Default')).toBe(expo.ios.usesAppleSignIn);
  expect(info.GIDClientID).toBe(iosClientId);
  const schemes = info.CFBundleURLTypes.flatMap((item: { CFBundleURLSchemes: string[] }) => item.CFBundleURLSchemes);
  expect(schemes).toEqual(expect.arrayContaining([expo.scheme, iosClientId.split('.').reverse().join('.')]));
});

it('keeps the localizations, privacy settings and presentation settings in sync', () => {
  const { LSApplicationQueriesSchemes, ...expected } = expo.ios.infoPlist;
  expect(info).toMatchObject(expected);
  expect(info.LSApplicationQueriesSchemes).toEqual(expect.arrayContaining(LSApplicationQueriesSchemes));
  expect(info.CFBundleDisplayName).toBe(expo.name);
  expect(info.UIRequiresFullScreen).toBe(expo.ios.requireFullScreen);
  expect(info.UIUserInterfaceStyle.toLowerCase()).toBe(expo.userInterfaceStyle);
  expect(info.CFBundleLocalizations).toEqual(Object.keys(expo.locales));
  for (const locale of Object.keys(expo.locales)) {
    expect(existsSync(path('ios/Pokit/' + locale + '.lproj/InfoPlist.strings'))).toBe(true);
  }
});
