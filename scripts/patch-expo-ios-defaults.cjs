// Apply the project's npm iOS defaults to a bare local "npx expo run:ios" too.
const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const expoPackage = require.resolve('expo/package.json');
const launcher = path.resolve(path.dirname(expoPackage), require(expoPackage).bin.expo);
const original = fs.readFileSync(launcher, 'utf8');
const marker = '// Pokit local iOS defaults';

if (!original.includes(marker)) {
  const entry = "require('@expo/cli');";
  if (!original.includes(entry)) {
    throw new Error('Expo CLI launcher changed. Review the local iOS defaults patch.');
  }
  // Only redirect an optionless run from this checkout. npm's script supplies
  // explicit flags, so the delegated command reaches Expo directly.
  const rootFromLauncher = path.relative(path.dirname(launcher), projectRoot);
  const replacement = `${marker}
if (process.argv.length === 3 && process.argv[2] === 'run:ios' &&
    process.cwd() === require('node:path').resolve(__dirname, ${JSON.stringify(rootFromLauncher)})) {
  const result = require('node:child_process').spawnSync('npm', ['run', 'ios'], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} else {
  ${entry}
}`;
  fs.writeFileSync(launcher, original.replace(entry, replacement));
}
