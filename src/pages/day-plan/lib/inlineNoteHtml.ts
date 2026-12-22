import { noteColorStyles, noteIllustrationInsets } from './noteIllustrationStyle';

export type InlineNoteDocument = { text: string; icons: string[] };

export const writingPromptUnderlineViewBox = '0 0 100 8';
export const writingPromptUnderlinePath =
  'M0 3.8 C10 2.8 26 4.6 43 4.9 C64 5.3 85 4.7 100 0.8 C94 3.9 81 6.1 65 6.7 C39 7.7 14 5.4 0 3.8 Z';

const illustrationStyles = Array.from(noteIllustrationInsets, ([id, [top, bottom]]) =>
  `img[data-id="${id}"],img[data-id="color:${id}"]{clip-path:inset(${top}% 0 ${bottom}%);}`
).join('');
const colorStyles = Array.from(noteColorStyles, ([id, { scale, saturation }]) => {
  const size = scale ? `transform:scale(${scale});` : '';
  const tone = saturation ? `filter:saturate(${saturation});` : '';
  return `img[data-id="${id}"]{${size}${tone}}`;
}).join('');

/** Local-only editor. Documents contain plain text and ordered image IDs, never stored HTML. */
export const inlineNoteHtml = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>
${illustrationStyles}
${colorStyles}
html,body{margin:0;padding:0;background:transparent;height:100%;}body{font:17px/25px diary,sans-serif;}#editor{outline:none;white-space:pre-wrap;overflow-wrap:anywhere;min-height:100%;box-sizing:border-box;padding:0 0 24px;}img{width:1em;height:1em;object-fit:contain;vertical-align:-.12em;}*{-webkit-tap-highlight-color:transparent;}
#editor[data-empty="true"]:not(:focus)::before{content:attr(data-placeholder);opacity:.55;pointer-events:none;display:block;transition:opacity 220ms ease-out;}
#editor[data-dice="true"][data-empty="true"]:not(:focus)::before{padding-right:56px;min-height:44px;}
#editor[data-empty="true"][data-prompt-fading="true"]:not(:focus)::before{opacity:0;transition-duration:120ms;}
#editor[data-underlined="true"][data-empty="true"]:not(:focus)::before{width:fit-content;max-width:100%;box-sizing:border-box;padding:0 0 4px;min-height:0;background-image:var(--prompt-line);background-size:100% 4px;background-position:left bottom;background-repeat:no-repeat;opacity:1;color:color-mix(in srgb,currentColor 55%,transparent);}
#editor[data-underlined="true"][data-dice="true"]::before{max-width:calc(100% - 56px)!important;}
#editor[data-underlined="true"][data-dice="true"][data-empty="true"]:not(:focus)::before{padding-bottom:7px;background-size:100% 7px;}
#editor[data-underlined="true"][data-prompt-fading="true"][data-empty="true"]:not(:focus)::before{opacity:0;}
@media(prefers-reduced-motion:reduce){#editor[data-empty="true"]:not(:focus)::before{transition:none;}}
</style></head><body><div id="editor" role="textbox" aria-multiline="true"></div><style id="font"></style><script>
const editor=document.getElementById('editor');let savedRange=null,promptTimer=null;
const post=(type,extra={})=>window.ReactNativeWebView.postMessage(JSON.stringify({type,...extra}));
// WebKit leaves <br> or empty blocks after editing; CSS :empty misses those.
function syncEmpty(){editor.dataset.empty=String(!editor.textContent.trim()&&!editor.querySelectorAll('img').length);}
let lastHeight=0;
function reportHeight(){const range=document.createRange();range.selectNodeContents(editor);const height=Math.ceil(Math.max(26,(range.getBoundingClientRect?.().height??26))+24);if(height!==lastHeight){lastHeight=height;post('height',{height});}}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>reportHeight()).observe(editor);
function serialize(){
 reportHeight();
 syncEmpty();
 const clone=editor.cloneNode(true),icons=[];
 clone.querySelectorAll('img').forEach(image=>{icons.push(image.dataset.id);image.replaceWith(document.createTextNode('\\uFFFC'));});
 clone.removeAttribute('id');clone.contentEditable='false';clone.style.cssText='position:absolute;left:-10000px;white-space:pre-wrap;';document.body.appendChild(clone);
 const text=clone.innerText;clone.remove();post('change',{document:{text,icons}});
}
document.addEventListener('selectionchange',()=>{const selection=window.getSelection();if(selection.rangeCount&&editor.contains(selection.anchorNode))savedRange=selection.getRangeAt(0).cloneRange();});
function reportFocus(){post('focus',{focused:document.activeElement===editor});}
editor.addEventListener('focus',reportFocus);
editor.addEventListener('blur',()=>{syncEmpty();post('focus',{focused:false});});
// A tap on blank space (including the placeholder row) must focus the editor
// in the same WebKit user gesture, just like a tap directly on its text.
function focusFromTap(event){
 if(editor.contentEditable==='true'&&document.activeElement!==editor){
  // Opening the native editing layout moves this element during touchend.
  // Do not let WebKit's default tap handling replace the focus/selection after it moves.
  event.preventDefault();
  editor.focus();
  const selection=window.getSelection(),range=document.createRange();
  range.selectNodeContents(editor);range.collapse(false);
  selection.removeAllRanges();selection.addRange(range);
 }
 reportFocus();
}
editor.addEventListener('touchend',focusFromTap,{passive:false});
editor.addEventListener('click',focusFromTap);
editor.addEventListener('input',serialize);
editor.addEventListener('paste',event=>{event.preventDefault();document.execCommand('insertText',false,event.clipboardData.getData('text/plain'));});
function image(id,uri){const img=document.createElement('img');img.dataset.id=id;img.alt='';if(uri)img.src=uri;img.draggable=false;return img;}
window.note={
 reportFocus,
 placeholder(value){
  clearTimeout(promptTimer);
  const apply=()=>{editor.dataset.placeholder=value.text;editor.dataset.dice=String(!!value.dice);editor.setAttribute('aria-label',value.text);editor.dataset.promptFading='false';};
  const reduceMotion=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(value.animate&&!reduceMotion&&editor.dataset.empty==='true'&&document.activeElement!==editor){
   editor.dataset.promptFading='true';promptTimer=setTimeout(apply,120);
  }else apply();
 },
 focus(){
  editor.focus();
  const selection=window.getSelection();
  if(!selection.rangeCount||!editor.contains(selection.anchorNode)){
   const range=document.createRange();range.selectNodeContents(editor);range.collapse(false);
   selection.removeAllRanges();selection.addRange(range);
  }
  reportFocus();
 },
 style(value){
  editor.dataset.underlined=String(!!value.promptColor);
  if(value.promptColor){
   const shape=value.dice
    ? '<path d="${writingPromptUnderlinePath}" fill="'+value.promptColor+'"/>'
    : '<path d="M2 3 Q52 0 98 2" fill="none" stroke="'+value.promptColor+'" stroke-width="2" stroke-linecap="round"/>';
   const viewBox=value.dice?'${writingPromptUnderlineViewBox}':'0 0 100 4';
   const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+viewBox+'" preserveAspectRatio="none">'+shape+'</svg>';
   editor.style.setProperty('--prompt-line','url("data:image/svg+xml,'+encodeURIComponent(svg)+'")');
  }
  editor.style.paddingBottom=(24+(value.bottomInset??0))+'px';
  editor.style.textDecoration=value.completed?'line-through':'none';editor.style.color=value.ink;editor.style.fontSize=value.size+'px';editor.style.lineHeight=value.lineHeight+'px';editor.style.backgroundImage=value.ruleColor?'repeating-linear-gradient(to bottom,transparent 0,transparent '+(value.lineHeight-1)+'px,'+value.ruleColor+' '+(value.lineHeight-1)+'px,'+value.ruleColor+' '+value.lineHeight+'px)':'none';},
 font(uri){document.getElementById('font').textContent='@font-face{font-family:diary;src:url('+uri+');}';},
 images(values){editor.querySelectorAll('img').forEach(img=>{const uri=values[img.dataset.id];if(uri&&img.getAttribute('src')!==uri)img.src=uri;});},
 async initialize(value){
  this.style(value);this.placeholder({text:value.placeholder,dice:value.dice});
  const fragment=document.createDocumentFragment();
  let index=0;value.document.text.split('\\uFFFC').forEach((part,i)=>{if(i){const id=value.document.icons[index++];if(id)fragment.appendChild(image(id,value.images[id]));}fragment.appendChild(document.createTextNode(part));});
  editor.replaceChildren(fragment);syncEmpty();editor.contentEditable='true';
  if(value.fontUri){this.font(value.fontUri);try{await document.fonts.load('17px diary');}catch(e){}}
  requestAnimationFrame(()=>requestAnimationFrame(()=>post('initialized')));
 },
 insert(value){
  const selection=window.getSelection();
  let range=selection.rangeCount && editor.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : savedRange;
  editor.focus();
  if(!range||!editor.contains(range.startContainer)){range=document.createRange();range.selectNodeContents(editor);range.collapse(false);}
  range.deleteContents();const img=image(value.id,value.uri);range.insertNode(img);range.setStartAfter(img);range.collapse(true);selection.removeAllRanges();selection.addRange(range);savedRange=range.cloneRange();img.scrollIntoView({block:'nearest'});serialize();post('inserted',{id:value.id});
 },
 blur(){editor.blur();},
 scrollToTop(){window.scrollTo({top:0,behavior:'smooth'});document.documentElement.scrollTop=0;document.body.scrollTop=0;}
};post('ready');
</script></body></html>`;
