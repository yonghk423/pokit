import { useEffect, useRef, useState, type Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useAppFontSizeScale, useEffectiveAppFontId } from '@shared/lib/ui-font';
import { assetDataUri, fontSources } from './heroInlineAssets';

import { ThemedText } from '@shared/ui/themed-text';
import { InlineStoryText } from './InlineStoryText';
import { inlineNoteHtml, type InlineNoteDocument } from '../lib/inlineNoteHtml';

const source = { html: inlineNoteHtml.replace('</body>', `
  <style>html,body{height:auto}#editor{min-height:44px;padding:0}img{width:28px;height:28px;vertical-align:middle;margin-right:3px}</style>
  <script>
    new ResizeObserver(()=>post('height',{height:editor.offsetHeight})).observe(editor);
    editor.addEventListener('beforeinput',e=>{
      if(e.data && editor.innerText.length-getSelection().toString().length+e.data.length>120)e.preventDefault();
    });
  </script></body>`) };

type EventTitleProps = {
  webRef: Ref<WebView>; initialText: string; ids: string[]; sources: Record<string, number>; ink: string; promptColor?: string; hint: string;
  label: string; onFocus: () => void; onText: (text: InlineNoteDocument) => void;
};

export function EventTitleField({ editing, ...props }: EventTitleProps & { editing: boolean }) {
  if (editing) return <EventTitleEditor {...props} />;
  return <Pressable testID="hero-event-title-preview" accessibilityRole="button" accessibilityLabel={props.label}
    onPress={props.onFocus} style={{ minHeight: 48, alignItems: 'flex-start' }}>
    {props.initialText || props.ids.length
      ? <InlineStoryText document={{ text: props.initialText, icons: props.ids }} ink={props.ink} sources={props.sources} />
      : <View style={{ borderBottomWidth: 2, borderBottomColor: props.promptColor }}>
        <ThemedText style={{ color: props.ink, opacity: 0.55, fontSize: 17, lineHeight: 28 }}>{props.hint}</ThemedText>
      </View>}
  </Pressable>;
}

function EventTitleEditor({ webRef, initialText, ids, sources, ink, promptColor, hint, onFocus, onText }: EventTitleProps) {
  const web = useRef<WebView>(null);
  const initialDocument = useRef({text: initialText, icons: ids});
  const initialized = useRef(false);
  const [ready, setReady] = useState(false);
  const [height, setHeight] = useState(48);
  const fontId = useEffectiveAppFontId();
  const scale = useAppFontSizeScale();
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const fontSource = fontSources[fontId as keyof typeof fontSources];
    void Promise.all([
      Promise.all(ids.filter(id => sources[id]).map(id => assetDataUri(sources[id]).catch(() => ''))),
      fontSource ? assetDataUri(fontSource).catch(() => '') : '',
    ]).then(([images, font]) => {
      if (!active) return;
      const imagesById = Object.fromEntries(ids.map((id,index) => [id,images[index]]));
      const send = (method: string, value: unknown) => web.current?.injectJavaScript('window.note.'+method+'('+JSON.stringify(value)+');true;');
      const style = {promptColor, ink, size: 17 * scale, lineHeight: Math.max(28,25 * scale)};
      if (!initialized.current) {
        initialized.current = true;
        send('initialize', {...style, document:initialDocument.current, images:imagesById, fontUri:font, placeholder:hint});
      } else if (initialized.current) {
        send('style',style);
        send('images',imagesById);
      }
    });
    return () => { active = false; };
  }, [ready, ids, sources, ink, promptColor, hint, fontId, scale]);
  return <View style={{height: Math.min(180, Math.max(48,height))}}>
    <WebView ref={node => { web.current=node; if(typeof webRef==='function') webRef(node); else if(webRef) webRef.current=node; }}
      testID="hero-event-title" source={source} originWhitelist={['*']} keyboardDisplayRequiresUserAction={false} hideKeyboardAccessoryView
      style={[StyleSheet.absoluteFill,{backgroundColor:'transparent'}]} onLoadEnd={()=>setReady(true)}
      onMessage={({nativeEvent})=>{
        const message=JSON.parse(nativeEvent.data);
        if(message.type==='height') setHeight(Math.ceil(message.height));
        else if(message.type==='initialized') web.current?.injectJavaScript('window.note.focus();true;');
        else if(message.type==='change') onText(message.document);
        else if(message.type==='focus' && message.focused) onFocus();
      }} />
  </View>;
}
