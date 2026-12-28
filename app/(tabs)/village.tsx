// @refresh reset
// After a code edit, remount the WebView so it can repeat the bridge handshake.
import { isVillageProvider, socialReader, villageLogin, villageLogout } from '@shared/lib/supabase/villageSocial';
import { villageDeploymentCheck } from '@pages/pokit-story/config/villageDeployment';
import {
  VILLAGE_DOCUMENT_START,
  villageDocumentScript,
  villageGuestScript,
} from '@pages/pokit-story/config/initialBookRequest';
import type { LibrarySelection } from '@pages/pokit-story/config/librarySelection';
import {
  useVillageAccount,
  hasPendingCleanup,
  accountCopy,
  deviceDrafts,
} from '@pages/pokit-story/config/villageAccount';
import { VillageBookPicker } from '@pages/pokit-story/ui/VillageBookPicker';
import { VillageGuide } from '@pages/pokit-story/ui/ReadingGuide';
import { usePreloadedVisit, VillageSurface } from '@pages/pokit-story/ui/VillagePreload';
import { forgetVillageVisits, recordVillageVisit } from '@pages/pokit-story/config/villageUsage';
import { draftStore } from '@pages/pokit-story/config/villageDrafts';
import { SUPPORTED_APP_LOCALES, type AppLocale } from '@shared/lib/i18n/model/locale';
import { Redirect, useIsFocused, useNavigation, useRouter } from 'expo-router';
import { uuid } from 'expo-modules-core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  StyleSheet,
  Button,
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
import { resolveVillageUrl, VILLAGE_ENABLED, VILLAGE_INITIAL_CONTENT } from '@pages/pokit-story/config/pokitStoryUrl';
import { initialWebViewPaint } from '@shared/ui/web-view/initialWebViewPaint';
import { VILLAGE_PAPER_COLOR } from '@pages/pokit-story/config/villageTheme';
import {
  isVillageBookUrl,
  publicBook,
  request,
  saveBook,
  villageTransfer,
} from '@pages/pokit-story/config/village';
import {
  currentVillageUser,
  getVillageAuthClient,
} from '@shared/lib/supabase/villageAuth';

const languageKey = 'pokit:village:locale';
const supportedLocale = (value: unknown) =>
  SUPPORTED_APP_LOCALES.find((locale) => locale === value);

export default function Village() {
  const { locale: appLocale } = useTranslation();
  const [preference, setPreference] = useState(() =>
    supportedLocale(store.getItemRaw(languageKey)),
  );
  const locale = preference ?? appLocale;
  const [visits, setVisits] = useState([0]);
  const nextVisit = useRef(0);
  const navigation = useNavigation();
  useEffect(() => navigation.addListener('blur', () => {
    setVisits(current => current.length > 1 ? [current[0]] : current);
  }), [navigation]);
  const state = useVillageAccount((s) => s.status);
  if (!VILLAGE_ENABLED) return <Redirect href="/library" />;
  if (state !== 'active')
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: VILLAGE_PAPER_COLOR }}>
        <Text style={{ textAlign: 'center' }}>
          {accountCopy[locale][state]}
        </Text>
        {state === 'deleted' && (
          <Button
            title={accountCopy[locale].start}
            onPress={() => useVillageAccount.setState({ status: 'active' })}
          />
        )}
      </SafeAreaView>
    );
  return (
    <View style={{ flex: 1, backgroundColor: VILLAGE_PAPER_COLOR }}>
      {visits.map((id, index) => {
        const pending = index === 1;
        const retained = !pending && visits.length > 1;
        return (
          <View
            key={`village:${appLocale}:${id}`}
            style={[StyleSheet.absoluteFill, { zIndex: pending ? 0 : 1 }]}
            pointerEvents={pending || retained ? 'none' : 'auto'}
            accessibilityElementsHidden={pending}
          >
            <Visit
              uri={resolveVillageUrl()}
              locale={locale}
              onLanguageChange={(next) => {
                setPreference(next);
                store.setItemRaw(languageKey, next);
              }}
              pending={pending}
              retained={retained}
              onReplacement={(success) => {
                setVisits(current => current[1] === id
                  ? [success ? id : current[0]]
                  : current);
              }}
              retry={(replaceVisible) => {
                const next = ++nextVisit.current;
                setVisits(current => {
                  if (current[0] !== id || current.length > 1) return current;
                  return replaceVisible ? [id, next] : [next];
                });
              }}
            />
          </View>
        );
      })}
    </View>
  );
}
function Visit({
  uri,
  locale,
  onLanguageChange,
  pending,
  retained,
  onReplacement,
  retry,
}: {
  uri: string;
  locale: AppLocale;
  onLanguageChange: (locale: AppLocale) => void;
  pending: boolean;
  retained: boolean;
  onReplacement: (success: boolean) => void;
  retry: (replaceVisible: boolean) => void;
}) {
  const focused = useIsFocused();
  const layer = usePreloadedVisit(focused, pending);
  const waitingForVisit = useRef(!!layer);
  const navigation = useNavigation();
  const router = useRouter(),
    inset = useSafeAreaInsets();
  const web = useRef<WebView>(null);
  const paintRequest = useRef<string | undefined>(undefined);
  const [viewId] = useState(() => uuid.v4());
  const preparation = useRef<Promise<{ account: string; code: string } | undefined> | null>(null);
  const month = () => {
    if (villageTransfer.month) return villageTransfer.month;
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  };
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [progress, setProgress] = useState(0);
  const [picker, setPicker] = useState<{
    id: string;
    books: LibrarySelection[];
    reason: 'empty' | 'samples' | 'other';
  }>();
  const loaded = useRef(false),
    started = useRef(false),
    active = useRef(false);
  const saving = useRef(false);
  const cache = useRef(new Map<string, string>());

  const [unavailable, tryAgain] = {
    ko: ['마을에 연결할 수 없어요', '다시 시도'],
    en: ['Village is unavailable', 'Retry'],
    ja: ['Villageに接続できません', '再試行'],
    'zh-TW': ['無法連線至 Village', '重試'],
  }[locale];
  const [editing, setEditing] = useState(false);
  const [enteredWithBook, setEnteredWithBook] = useState(false);
  const owner = useRef('');
  const renewing = useRef(false);
  const member = useRef(false);
  const authenticating = useRef(false);
  const feedVisible = !retained && !pending && focused && status === 'ready' && !editing && !picker;
  const drafts = useRef<ReturnType<typeof draftStore> | null>(null);
  const saved = useRef(new Map<string, string>());
  const selected = useRef('');
  const editAccess = useRef<Promise<string> | null>(null);
  async function ownedEdition(postId: string): Promise<string> {
    const user = await currentVillageUser();
    if (!socialReader(user) || user?.id !== owner.current) return '';
    const client = getVillageAuthClient();
    const { data, error } = await client.rpc('village_edit_edition', {
      post_id: postId,
    });
    return !error && typeof data === 'string' ? data : '';
  }
  const handled = useRef(new Set<string>());
  useEffect(() => {
    if (focused && !pending && status === 'ready') recordVillageVisit();
  }, [focused, pending, status]);
  useEffect(() => {
    if (!waitingForVisit.current) return;
    if (!focused) {
      if (status === 'error') layer?.stop();
      return;
    }
    waitingForVisit.current = false;
    if (loaded.current) {
      // Ask the page to repeat its ready message now that the user entered.
      web.current?.injectJavaScript("window.dispatchEvent(new Event('village-loaded'));true;");
    }
  }, [focused, layer, status]);
  useEffect(() => {
    if (waitingForVisit.current) return;
    navigation.setOptions({
      tabBarStyle: { display: editing && status === 'ready' ? 'none' : 'flex' },
    });
  }, [editing, status, navigation, focused]);
  useEffect(() => {
    if (pending && status === 'error') onReplacement(false);
  }, [pending, status, onReplacement]);
  useEffect(() => {
    if (status !== 'loading' || waitingForVisit.current) return;
    const timer = setTimeout(() => setStatus('error'), 18000);
    return () => clearTimeout(timer);
  }, [status, focused]);
  const send = useCallback(
    (action: string, id: string, payload: object) => {
      if (!loaded.current) return;
      const msg = JSON.stringify({
        type: 'daylight.notes.' + action + '.v1',
        viewId,
        requestId: id,
        payload,
      });
      if (cache.current.size >= 80)
        cache.current.delete(cache.current.keys().next().value!);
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
  const resume = useCallback(() => {
    if (!active.current) return;
    // Keep the feed tutorial out of login and compose while the web page
    // handles a selection, including after the one-shot transfer is cleared.
    setEnteredWithBook(!!villageTransfer.compose);
    if (!member.current) {
      send('resume', uuid.v4(), { loginRequired: !!villageTransfer.compose, month: month() });
      return;
    }
    const selection = villageTransfer.compose;
    if (selection) {
      selected.current = selection.source + ':' + selection.book.itemId;
      villageTransfer.compose = undefined;
    }
    send('resume', uuid.v4(), { selection, month: month() });
  }, [send]);
  const checkId = useRef<string | undefined>(undefined);
  function refreshVillage() {
    checkId.current = undefined;
    if (!feedVisible || authenticating.current || saving.current || renewing.current || villageTransfer.compose) return;
    retry(true);
  }
  const checkDeployment = useCallback(() => {
    if (!active.current || !loaded.current || authenticating.current || saving.current || renewing.current) return;
    const id = uuid.v4();
    checkId.current = id;
    web.current?.injectJavaScript(villageDeploymentCheck(viewId, id));
  }, [viewId]);
  useEffect(() => {
    if (!focused) {
      if (layer && active.current) send('pause', uuid.v4(), {});
      return;
    }
    // The initial document already came from the server. Only check a retained tab.
    if (!villageTransfer.compose) checkDeployment();
    resume();
    return () => { checkId.current = undefined; };
  }, [focused, resume, checkDeployment, send, layer]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && active.current && focused)
        send('pause', uuid.v4(), {});
    });
    return () => sub.remove();
  }, [focused, send]);
  function leave() {
    villageTransfer.compose = undefined;
    router.navigate('/library');
  }
  async function issueTicket() {
    const result = await getVillageAuthClient().rpc('issue_village_ticket', { document_id: viewId });
    if (result.error || typeof result.data !== 'string' || result.data === 'guest') throw Error();
    return result.data;
  }
  async function prepareVisit() {
    if (await hasPendingCleanup()) return;
    const user = await currentVillageUser();
    if (!web.current || started.current) return;
    if (!user || !socialReader(user)) {
      web.current.injectJavaScript(villageGuestScript);
      return;
    }
    // Keep the ticket in this native view until ready and recheck the account.
    return { account: user.id, code: await issueTicket() };
  }
  async function receive(raw: string) {
    // Speculation is limited to the public document and its static assets.
    // No account access, feed, ticket, presence or compose until actual focus.
    if (waitingForVisit.current) return;
    if (raw === VILLAGE_DOCUMENT_START) {
      if (!started.current) preparation.current ??= prepareVisit().catch(() => undefined);
      return;
    }
    if (!loaded.current) return;
    const m = request(raw, viewId);
    if (!m) return;
    const { action, id, payload } = m;
    const old = cache.current.get(id);
    if (old) {
      web.current?.postMessage(old);
      return;
    }
    if (action === 'ready' || action === 'renew') {
      if (
        action === 'ready'
          ? started.current
          : !active.current || renewing.current || !focused
      )
        return;
      renewing.current = true;
      started.current = true;
      if (action === 'ready') setProgress(86);
      try {
        const prepared = action === 'ready' ? await preparation.current : undefined;
        preparation.current = null;
        if (!loaded.current) return;
        if (await hasPendingCleanup()) {
          useVillageAccount.setState({ status: 'cleanup' });
          return;
        }
        const user = await currentVillageUser();
        const account = user?.id ?? '';
        if (action === 'renew' && (!member.current || !socialReader(user) || account !== owner.current))
          throw Error();
        if (!user || !socialReader(user)) {
          owner.current = '';
          send('init', id, {
            guest: true, locale, month: month(),
            features: ['support', 'language', 'social', 'authAck'],
          });
          return;
        }
        const code = prepared?.account === account ? prepared.code : await issueTicket();
        if (!loaded.current) return;
        owner.current = account;
        if (action === 'renew') {
          send('ticket', id, { code });
          return;
        }
        member.current = true;
        drafts.current = draftStore(deviceDrafts, account, locale);
        setProgress((current) => Math.max(current, 92));
        send('init', id, {
          code,
          locale,
          month: month(),
          mode: 'feed',
          features: ['social', 'support', 'draft', 'renew', 'reveal', 'editing', 'language'],
        });
      } catch {
        if (action === 'ready') {
          // A failed session restore must not block public reading or silently replace it.
          send('init', id, { guest: true, locale, features: ['support', 'language'] });
        } else retry(false);
      } finally {
        renewing.current = false;
      }
      return;
    }
    if (!started.current) return;
    if (action === 'failed') {
      setStatus('error');
      return;
    }
    if (action === 'connected') {
      if (active.current || paintRequest.current) return;
      // Session readiness precedes the web page removing its full-screen loader.
      paintRequest.current = id;
      setProgress(96);
      web.current?.injectJavaScript(initialWebViewPaint(VILLAGE_INITIAL_CONTENT, {
        type: 'daylight.notes.painted.v1', viewId, requestId: id, payload: {},
      }));
      return;
    }
    if (action === 'painted' && paintRequest.current === id) {
      paintRequest.current = undefined;
      if (pending) onReplacement(true);
      active.current = true;
      setStatus('ready');
      setProgress(100);
      if (focused) resume();
      else send('pause', uuid.v4(), {});
      return;
    }
    if (!active.current) return;
    if (action === 'login' || action === 'logout') {
      if (!focused || picker || pending || retained || editing || saving.current || authenticating.current ||
          renewing.current || (action === 'login' ? member.current || !isVillageProvider(payload.provider) : !member.current)) {
        send('authResult', id, { result: 'failed' });
        return;
      }
      authenticating.current = true;
      if (action === 'login') send('authPending', id, {});
      try {
        const result = action === 'login'
          ? await villageLogin(payload.provider)
          : await villageLogout(owner.current);
        if (!loaded.current) return;
        send('authResult', id, { result });
        if (result === 'ok') {
          active.current = false;
          if (action === 'logout') {
            forgetVillageVisits();
            villageTransfer.compose = undefined;
            villageTransfer.reveal = undefined;
            villageTransfer.returnToBook = undefined;
          }
          retry(false);
        }
      } catch {
        send('authResult', id, { result: 'failed' });
      } finally { authenticating.current = false; }
      return;
    }
    if (authenticating.current) return;
    if (!member.current && !['language','support','close','refresh','backResult'].includes(action)) return;
    if (action === 'draft') {
      if (handled.current.has(id)) return;
      handled.current.add(id);
      try {
        const access = editAccess.current;
        const edition = selected.current || (access && (await access));
        if (
          !drafts.current ||
          !edition ||
          payload.edition !== edition ||
          access !== editAccess.current ||
          !active.current
        )
          throw Error();
        const value = await drafts.current(
          edition,
          payload.operation,
          payload.value,
        );
        send('draftResult', id, { result: 'ok', value });
      } catch {
        send('draftResult', id, { result: 'storage_error' });
      } finally {
        handled.current.delete(id);
      }
      return;
    }
    if (!focused || picker) return;
    if (action === 'refresh') {
      if (id !== checkId.current) return;
      refreshVillage();
      return;
    }
    if (action === 'language') {
      const next = supportedLocale(payload.locale);
      if (next && next !== locale) onLanguageChange(next);
      return;
    }
    if (saving.current) return;
    if (action === 'support') {
      await Linking.openURL('mailto:pokit.app.help@gmail.com').catch(
        () => undefined,
      );
      return;
    }
    if (action === 'editing') {
      // Keep an open draft in its original language when only the UI changes.
      if (payload.open === true)
        drafts.current = draftStore(deviceDrafts, owner.current, locale);
      if (
        payload.open === true &&
        /^[1-9]\d{0,18}$/.test(payload.postId) &&
        typeof payload.edition === 'string'
      ) {
        if (selected.current !== payload.edition) {
          selected.current = '';
          editAccess.current = ownedEdition(payload.postId).catch(() => '');
        }
      }
      if (!payload.open) {
        selected.current = '';
        editAccess.current = null;
      }
      setEditing(payload.open === true);
      return;
    }
    if (action === 'reveal') {
      const book = saved.current.get(payload.requestId);
      if (book) {
        villageTransfer.reveal = book;
        leave();
      }
      return;
    }
    if (action === 'pick') {
      const stored = store.getJson<Book[]>(key);
      const books = Array.isArray(stored) ? stored : [];
      const selections = books.flatMap((book) => {
        const selection = book && publicBook(book);
        return selection ? [selection] : [];
      });
      setPicker({
        id,
        books: selections,
        reason: !books.length
          ? 'empty'
          : books.every((book) => book?.id?.startsWith?.('mock-book:'))
            ? 'samples'
            : 'other',
      });
    } else if (action === 'save') {
      saving.current = true;
      const result = await saveBook(
        payload,
        month(),
        () => store.getItemRaw(key),
        (value) => store.setItemConfirmed(key, value),
      );
      saving.current = false;
      if (result === 'added' || result === 'exists')
        saved.current.set(id, payload.source + ':' + payload.book.itemId);
      send('saved', id, { result });
    } else if (action === 'close') {
      if (payload.library === 'browse') {
        if (editing || pending || retained || saving.current || renewing.current) return;
        villageTransfer.picker = { section: 'browse', locale };
      }
      leave();
    }
  }
  function finish(selection?: LibrarySelection) {
    if (selection) selected.current = selection.source + ':' + selection.book.itemId;
    if (picker)
      send(
        'picked',
        picker.id,
        selection
          ? { result: 'selected', selection }
          : { result: 'cancelled' },
      );
    setPicker(undefined);
  }
  return (
    <View
      style={{
        flex: 1,
        paddingTop: inset.top,
        // The tab bar occupies its own row and already includes the safe area.
        paddingBottom: editing && status === 'ready' ? inset.bottom : 0,
        backgroundColor: VILLAGE_PAPER_COLOR,
      }}
    >
      {status === 'error' ? (
        <View style={{ marginTop: 100 }}>
          <Text style={{ textAlign: 'center' }}>{unavailable}</Text>
          <Button title={tryAgain} onPress={() => retry(false)} />
        </View>
      ) : (
        <>
          <VillageSurface layer={layer} visible={focused && status === 'ready'}
            interactive={!retained} editing={editing}>
          <WebView
            ref={web}
            source={{ uri }}
            injectedJavaScriptBeforeContentLoaded={villageDocumentScript(locale)}
            incognito
            sharedCookiesEnabled={false}
            thirdPartyCookiesEnabled={false}
            allowsLinkPreview={false}
            javaScriptCanOpenWindowsAutomatically={false}
            containerStyle={{ backgroundColor: VILLAGE_PAPER_COLOR }}
            style={{ backgroundColor: VILLAGE_PAPER_COLOR }}
            originWhitelist={['*']}
            onOpenWindow={() => {}}
            pullToRefreshEnabled={feedVisible}
            onShouldStartLoadWithRequest={(request) => {
              if (!request.isTopFrame) return false;
              if (request.url !== uri) {
                if (
                  request.navigationType === 'click' && focused && active.current &&
                  !picker && !pending && !retained && isVillageBookUrl(request.url)
                ) {
                  void Linking.openURL(request.url).catch(() => undefined);
                }
                return false;
              }
              if (!started.current) return true;
              // A reload needs a new view ID and session ticket.
              if (request.navigationType === 'reload') refreshVillage();
              return false;
            }}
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
              if (waitingForVisit.current) return;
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
          {feedVisible && !enteredWithBook && !villageTransfer.compose && <VillageGuide locale={locale} />}
          </VillageSurface>
          {focused && !pending && status === 'loading' && (
            <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
              <PokitStoryWebViewProgressLoader progress={progress} />
            </View>
          )}
        </>
      )}
      {picker && (
        <VillageBookPicker
          books={picker.books}
          reason={picker.reason}
          locale={locale}
          onClose={() => finish()}
          onSelect={finish}
          onSearch={() => {
            finish();
            villageTransfer.picker = { section: 'search', locale };
            leave();
          }}
        />
      )}
    </View>
  );
}
