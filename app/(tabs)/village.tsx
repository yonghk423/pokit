import { Redirect, useIsFocused, useNavigation, useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { uuid } from 'expo-modules-core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Button,
  FlatList,
  Modal,
  Pressable,
  Text,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { PokitStoryWebViewProgressLoader } from '@pages/pokit-story/ui/PokitStoryWebViewProgressLoader';
import { WebView } from 'react-native-webview';
import {
  libraryBooksKey as key,
  type Book,
} from '@entities/day-plan/lib/libraryBooks';
import { localStorageClient as store } from '@shared/lib/storage/localStorageClient';
import { useTranslation } from '@shared/lib/i18n';
import { resolveVillageUrl } from '@pages/pokit-story/config/pokitStoryUrl';
import {
  publicBook,
  request,
  saveBook,
} from '@pages/pokit-story/config/village';
import {
  getHeroAiAuthClient,
  getHeroAiAccessToken,
} from '@shared/lib/supabase/heroAiAuth';

export default function Village() {
  const { locale } = useTranslation();
  const [attempt, retry] = useState(0);
  if (!__DEV__) return <Redirect href="/library" />;
  return (
    <Visit
      key={locale + attempt}
      uri={resolveVillageUrl()}
      locale={locale}
      retry={() => retry((a) => a + 1)}
    />
  );
}
function Visit({
  uri,
  locale,
  retry,
}: {
  uri: string;
  locale: string;
  retry: () => void;
}) {
  const focused = useIsFocused();
  const navigation = useNavigation();
  const router = useRouter(),
    inset = useSafeAreaInsets();
  const web = useRef<WebView>(null);
  const [viewId] = useState(() => uuid.v4());
  const [month] = useState(() => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  });
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [progress, setProgress] = useState(0);
  const [picker, setPicker] = useState<{ id: string; books: Book[] }>();
  const loaded = useRef(false),
    started = useRef(false),
    active = useRef(false);
  const saving = useRef(false);
  const cache = useRef(new Map<string, string>());

  const ko = locale === 'ko';
  const complete = progress === 100;
  useEffect(() => {
    if (status !== 'loading') return;
    // Keep the timeout fixed across progress updates. Let the final fill finish before revealing the page.
    const timer = setTimeout(
      () => setStatus(complete ? 'ready' : 'error'),
      complete ? 240 : 18000,
    );
    return () => clearTimeout(timer);
  }, [status, complete]);
  const send = useCallback(
    (action: string, id: string, payload: object) => {
      if (!loaded.current) return;
      const msg = JSON.stringify({
        type: 'daylight.notes.' + action + '.v1',
        viewId,
        requestId: id,
        payload,
      });
      cache.current.set(id, msg);
      web.current?.postMessage(msg);
    },
    [viewId],
  );
  useEffect(
    () => () => {
      loaded.current = false;
      active.current = false;
    },
    [],
  );
  useEffect(
    () =>
      navigation.addListener('blur', () => {
        if (picker) {
          send('picked', picker.id, { result: 'cancelled' });
          setPicker(undefined);
        }
      }),
    [navigation, picker, send],
  );
  function leave() {
    router.replace('/library');
  }
  async function receive(raw: string) {
    if (!loaded.current) return;
    const m = request(raw, viewId);
    if (!m) return;
    const { action, id, payload } = m;
    const old = cache.current.get(id);
    if (old) {
      web.current?.postMessage(old);
      return;
    }
    if (action === 'ready') {
      if (started.current) return;
      started.current = true;
      try {
        let code: string;
        if (
          uri.startsWith('https:') ||
          (__DEV__ && process.env.EXPO_PUBLIC_VILLAGE_LOCAL_AUTH === 'supabase')
        ) {
          await getHeroAiAccessToken();
          const result = await getHeroAiAuthClient().rpc(
            'issue_village_ticket',
            { document_id: viewId },
          );
          if (result.error || typeof result.data !== 'string') throw Error();
          code = result.data;
        } else {
          const storageKey = 'daylight.village.local-reader';
          let identity = await SecureStore.getItemAsync(storageKey);
          if (!identity) {
            identity = uuid.v4();
            await SecureStore.setItemAsync(storageKey, identity);
          }
          const ticket = await fetch('http://127.0.0.1:3117/ticket', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identity, doc: viewId }),
          });
          if (!ticket.ok) throw Error();
          code = await ticket.json();
        }
        if (!loaded.current) return;
        setProgress(92);
        send('init', id, { code, locale, month, mode: 'feed' });
      } catch {
        setStatus('error');
      }
      return;
    }
    if (!started.current) return;
    if (action === 'failed') {
      setStatus('error');
      return;
    }
    if (action === 'connected') {
      active.current = true;
      setProgress(100);
      return;
    }
    if (!focused || !active.current || picker || saving.current) return;
    if (action === 'pick') {
      const books = store.getJson<Book[]>(key);
      setPicker({
        id,
        books: Array.isArray(books)
          ? books.filter((b) => b && publicBook(b))
          : [],
      });
    } else if (action === 'save') {
      saving.current = true;
      const result = await saveBook(
        payload,
        month,
        () => store.getItemRaw(key),
        (value) => store.setItemConfirmed(key, value),
      );
      saving.current = false;
      send('saved', id, { result });
    } else if (action === 'close') leave();
  }
  function finish(book?: Book) {
    if (picker)
      send(
        'picked',
        picker.id,
        book
          ? { result: 'selected', selection: publicBook(book) }
          : { result: 'cancelled' },
      );
    setPicker(undefined);
  }
  return (
    <View
      style={{
        flex: 1,
        paddingTop: inset.top,
        paddingBottom: inset.bottom + 76,
        backgroundColor: '#faf7ef',
      }}
    >
      {status === 'error' ? (
        <View style={{ marginTop: 100 }}>
          <Text style={{ textAlign: 'center' }}>
            {ko ? '마을에 연결할 수 없어요' : 'Village is unavailable'}
          </Text>
          <Button title={ko ? '다시 시도' : 'Retry'} onPress={retry} />
        </View>
      ) : (
        <>
          <WebView
            ref={web}
            source={{ uri }}
            incognito
            sharedCookiesEnabled={false}
            thirdPartyCookiesEnabled={false}
            allowsLinkPreview={false}
            javaScriptCanOpenWindowsAutomatically={false}
            style={{ backgroundColor: '#faf7ef' }}
            originWhitelist={['*']}
            onOpenWindow={() => {}}
            onShouldStartLoadWithRequest={(r) =>
              r.url === uri && r.isTopFrame && !started.current
            }
            onLoadProgress={({ nativeEvent }) => {
              if (!loaded.current) {
                const next = Math.round(nativeEvent.progress * 80);
                setProgress((current) => Math.max(current, next));
              }
            }}
            onLoadStart={() => {
              loaded.current = false;
              if (started.current) setStatus('error');
            }}
            onLoad={({ nativeEvent: e }) => {
              if (e.url !== uri) {
                setStatus('error');
                return;
              }
              loaded.current = true;
              setProgress((current) => Math.max(current, 80));
              web.current?.injectJavaScript(
                "window.dispatchEvent(new Event('village-loaded'));true;",
              );
            }}
            onError={() => setStatus('error')}
            onHttpError={() => setStatus('error')}
            onContentProcessDidTerminate={() => setStatus('error')}
            onMessage={({ nativeEvent: e }) => {
              if (e.url === uri) void receive(e.data);
            }}
          />
          {status === 'loading' && (
            <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
              <PokitStoryWebViewProgressLoader library pastel progress={progress} />
            </View>
          )}
        </>
      )}
      <Modal
        visible={!!picker}
        presentationStyle="pageSheet"
        onRequestClose={() => finish()}
      >
        <SafeAreaView style={{ flex: 1, padding: 20 }}>
          <Button title={ko ? '취소' : 'Cancel'} onPress={() => finish()} />
          <FlatList
            data={picker?.books ?? []}
            keyExtractor={(b) => b.id}
            ListEmptyComponent={
              <Text>
                {ko
                  ? '서재에 YES24 또는 Apple Books 책을 먼저 담아 주세요.'
                  : 'Add a YES24 or Apple Books title in Library first.'}
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                style={{ paddingVertical: 18 }}
                onPress={() => finish(item)}
              >
                <Text style={{ fontSize: 18 }}>{item.title}</Text>
                <Text>{item.author}</Text>
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}
