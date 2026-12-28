const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');

const dir = 'tmp/loading-1228';
fs.mkdirSync(dir, { recursive: true });
for (const version of ['before', 'after']) {
  for (const [name, path] of [
    ['Village', 'app/(tabs)/village.tsx'],
    ['Library', 'src/shared/ui/web-view/WebViewScreen.tsx'],
  ]) {
    const source = version === 'before'
      ? execFileSync('git', ['show', 'e6de11bd:' + path], { encoding: 'utf8' })
      : fs.readFileSync(path, 'utf8');
    const instrumented = source
      .replace("from 'react-native-webview'", "from './probe'")
      .replace("from 'expo-router'", "from './probe'")
      .replace("from '@shared/lib/supabase/villageAuth'", "from './probe'")
      .replace("from '@shared/lib/i18n'", "from './probe'")
      .replace("from '@pages/pokit-story/ui/PokitStoryWebViewProgressLoader'", "from './probe'")
      .replace('if (!VILLAGE_ENABLED)', 'if (false)')
      .replace("from './initialWebViewPaint'", "from '@shared/ui/web-view/initialWebViewPaint'");
    const {outputText} = ts.transpileModule(instrumented, {
      fileName: name + '.tsx',
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    });
    fs.writeFileSync(dir + '/' + name + version + '.js', outputText);
  }
}
for (const name of ['index', 'probe']) {
  fs.copyFileSync(require.resolve('./' + name + '.jsx.in'), dir + '/' + name + '.jsx');
}
