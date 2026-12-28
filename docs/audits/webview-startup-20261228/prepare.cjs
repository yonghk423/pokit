const fs = require('node:fs');
const ts = require('typescript');
const { execFileSync } = require('node:child_process');
const dir = 'tmp/webview-speed-1228';
fs.mkdirSync(dir, {recursive: true});
const pairs = Number(process.argv[2] || 10);
if (!Number.isInteger(pairs) || pairs < 1) throw Error('Pass a positive pair count');
function compile(source, fileName) {
  return ts.transpileModule(source, {
    fileName,
    compilerOptions: {jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext},
  }).outputText;
}
for (const [name, path, hash] of [
  ['Village', 'app/(tabs)/village.tsx', '314b6d8fee86f0eb7ee9e2987e9a7cc43e7b3c41'],
  ['Library', 'src/shared/ui/web-view/WebViewScreen.tsx', 'b230d2cef0bcede8f23c7a9f88035c04b85c832b'],
]) {
  // Reconstruct the previous, already unified UI in the benchmark directory only.
  const input = dir + '/' + name + '.before';
  fs.copyFileSync(path, input);
  execFileSync('patch', ['-f', '-s', input], {
    input: fs.readFileSync(require.resolve('./' + name + '.patch')),
  });
  if (execFileSync('git', ['hash-object', input], {encoding: 'utf8'}).trim() !== hash) throw Error(input);
  for (const version of ['before', 'after']) {
    const source = fs.readFileSync(version === 'before' ? input : path, 'utf8')
      .replace("from 'react-native-webview'", "from './probe'")
      .replace("from 'expo-router'", "from './probe'")
      .replace("from '@shared/lib/supabase/villageAuth'", "from './probe'")
      .replace(/\bhasPendingCleanup\(\)/g, 'false')
      .replace("from '@shared/lib/i18n'", "from './probe'")
      .replace("from '@pages/pokit-story/ui/PokitStoryWebViewProgressLoader'", "from './probe'")
      .replace('if (!VILLAGE_ENABLED)', 'if (false)')
      .replace("from './initialWebViewPaint'", "from '@shared/ui/web-view/initialWebViewPaint'");
    fs.writeFileSync(dir + '/' + name + version + '.js', compile(source, name + '.tsx'));
  }
}
const picker = fs.readFileSync('src/pages/pokit-story/ui/LibraryPicker.tsx','utf8');
const search = picker.slice(picker.indexOf('function initialSearchScript'), picker.indexOf('// Mount one picker'));
fs.writeFileSync(dir + '/search.js', compile("import { POKIT_STORY_URL } from '@pages/pokit-story/config/pokitStoryUrl';\nexport " + search, 'search.ts'));
for (const name of ['index','probe']) {
  const template = fs.readFileSync(require.resolve('./' + name + '.jsx.in'), 'utf8');
  fs.writeFileSync(dir + '/' + name + '.jsx',template.replace('i<10', 'i<'+pairs));
}
