const fs=require('node:fs');
const ts=require('typescript');
const dir='tmp/vtab-suite';
fs.mkdirSync(dir,{recursive:true});
function copy(name,path,changes){
  let src=fs.readFileSync(path,'utf8');
  for(const [from,to] of changes){
    if(!src.includes(from)) throw Error(from);
    src=src.replace(from,to)
  }
  src="import { mark, trip, schedule, inspect, tap, pre, Place, Host, barSize } from './record';\n"+src;
  fs.writeFileSync(dir+'/'+name+'.jsx',ts.transpileModule(src,{fileName:name+'.tsx',compilerOptions:{
    jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext
  }}).outputText);
}
copy('layout','app/(tabs)/_layout.tsx',[
  ['</Tabs>', '</Tabs>{pre && <Host/>}'],
  ['import { DayPlanCustomTabBar, DayPlanTabBridgeProvider }', "import { DayPlanCustomTabBar } from './bar';\nimport { DayPlanTabBridgeProvider }"]
]);
copy('bar','src/pages/day-plan/ui/DayPlanCustomTabBar.tsx',[
  ['const height = e.nativeEvent.layout.height;', 'const height = e.nativeEvent.layout.height;barSize(height);'],
  ['const focusedRoute = state.routes[state.index]?.name;',`const focusedRoute = state.routes[state.index]?.name;
  useEffect(() => schedule(navigation),[]);
  useEffect(() => {mark('route',focusedRoute);},[focusedRoute]);`],
  ['onPress={() => {',`onPressIn={e=>tap('in',tab.route,e.nativeEvent.timestamp)}
                onPress={e => {
                  tap('press',tab.route,e.nativeEvent.timestamp);`],
]);
const bar=dir+'/bar.jsx';
fs.writeFileSync(bar,fs.readFileSync(bar,'utf8')
  .replaceAll("from './","from '@pages/day-plan/ui/").replaceAll("from '../model/","from '@pages/day-plan/model/")
  .replaceAll("from '@pages/day-plan/ui/record'","from './record'").replaceAll("../../../../assets/","../../assets/"));
copy('village','app/(tabs)/village.tsx',[
  ["const [progress, setProgress] = useState(0);",`const [progress, setProgress] = useState(0);
  useEffect(()=>{mark('mount',viewId);return ()=>mark('unmount',viewId)},[]);
  useEffect(()=>{mark('state',[status,focused,viewId]);},[status,focused]);
  useEffect(()=>{
    if(!focused || status!=='ready') return;
    return inspect(web,viewId);
  },[status,focused]);`],
  ["if (raw === VILLAGE_DOCUMENT_START) {", "if (raw === VILLAGE_DOCUMENT_START) {mark('doc');"],
  ["const { action, id, payload } = m;", "const { action, id, payload } = m; if(['ready','connected','painted'].includes(action)) mark(action, viewId);"],
  ["web.current.injectJavaScript(villageGuestScript);","mark('guestRequest'); web.current.injectJavaScript(villageGuestScript);"],
  ["if (action === 'ready') {\n          // A failed", "if (action === 'ready') {\n          mark('authFallback');\n          // A failed"],
  ["if (e.url === uri) void receive(e.data);", "if (e.url === uri && !trip(e.data,viewId)) void receive(e.data);"],
  ['<WebView\n            ref={web}', '<Panel visible={focused && status === "ready"}><WebView\n            ref={web}'],
  ['{!pending && status', '</Panel>{!pending && status'],
  ['function Visit({', 'function Panel({visible,children}) {return pre ? <Place visible={visible}>{children}</Place> : children;}\nfunction Visit({'],
  ['setProgress(100);\n      resume();', 'setProgress(100);\n      if(focused) resume(); else send("pause",uuid.v4(),{});'],
]);
for (const name of ['record','index']) fs.copyFileSync(require.resolve('./'+name+'.jsx.in'),dir+'/'+name+'.jsx');
