import { openBrowserAsync } from 'expo-web-browser';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { RetroFlatColors } from '@shared/config/retroFlat';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { useThemeColor } from '@shared/lib/hooks/use-theme-color';
import { useTranslation } from '@shared/lib/i18n';
import { BrutalConfirmButton } from '@shared/ui/brutal-confirm-button';
import { ThemedText } from '@shared/ui/themed-text';
import { ThemedView } from '@shared/ui/themed-view';
import { initialWebViewPaint, type InitialWebContent } from './initialWebViewPaint';

type Props = {
  uri: string;
  topInset?: boolean;
  allowedHostSuffixes?: readonly string[];
  onMessage?: (data: unknown, senderUrl: string) => void;
  injectedJavaScript?: string;
  injectedJavaScriptBeforeContentLoaded?: string;
  canNavigateWithinHost?: (url: string) => boolean;
  /** 기본 true — 스토리 WebView 등에서 당겨서 새로고침 */
  pullToRefreshEnabled?: boolean;
  /** 첫 로딩 중 표시 UI — progress 0~100 */
  renderInitialLoading?: (progress: number) => ReactNode;
  /** Keep the first overlay through client rendering on pages that have their own loader. */
  initialContent?: InitialWebContent;
  /** 첫 로딩 오버레이가 보이거나 사라질 때 */
  onInitialLoadingChange?: (loading: boolean) => void;
  style?: StyleProp<ViewStyle>;
};

function isAllowedHost(url: string, allowedHostSuffixes: readonly string[]): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return allowedHostSuffixes.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`),
    );
  } catch {
    return false;
  }
}

function shouldOpenExternally(url: string): boolean {
  return url.startsWith('mailto:') || url.startsWith('tel:');
}

export function WebViewScreen({
  uri,
  topInset = true,
  allowedHostSuffixes = [],
  onMessage,
  injectedJavaScript,
  injectedJavaScriptBeforeContentLoaded,
  canNavigateWithinHost,
  pullToRefreshEnabled = true,
  renderInitialLoading,
  initialContent,
  onInitialLoadingChange,
  style,
}: Props) {
  const { t } = useTranslation();
  const webViewRef = useRef<WebView>(null);
  const nextPaint = useRef(0);
  const paintRequest = useRef<string | null>(null);
  const [loadProgress, setLoadProgress] = useState(0);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [hasError, setHasError] = useState(false);
  const backgroundColor = useThemeColor({}, 'background');
  const tintColor = useThemeColor({}, 'tint');
  const isDark = useColorScheme() === 'dark';
  const tone = isDark ? RetroFlatColors.dark : RetroFlatColors.light;

  const handleRetry = useCallback(() => {
    setHasError(false);
    paintRequest.current = null;
    setHasLoadedOnce(false);
    setLoadProgress(0);
    webViewRef.current?.reload();
  }, []);

  const handleShouldStartLoadWithRequest = useCallback(
    (request: { url: string }) => {
      const { url } = request;

      if (shouldOpenExternally(url)) {
        void Linking.openURL(url);
        return false;
      }

      if (allowedHostSuffixes.length === 0 || isAllowedHost(url, allowedHostSuffixes)) {
        if (!canNavigateWithinHost || canNavigateWithinHost(url)) return true;
      }

      void openBrowserAsync(url);
      return false;
    },
    [allowedHostSuffixes, canNavigateWithinHost],
  );

  const initialLoading = !hasError && !hasLoadedOnce;
  useEffect(() => {
    onInitialLoadingChange?.(initialLoading);
  }, [initialLoading, onInitialLoadingChange]);

  useEffect(() => {
    if (!initialContent || !initialLoading) return;
    const timer = setTimeout(() => setHasError(true), 18000);
    return () => clearTimeout(timer);
  }, [initialContent, initialLoading]);

  const handleLoad = () => {
    if (!initialContent || hasLoadedOnce) {
      setHasLoadedOnce(true);
      return;
    }
    setLoadProgress(96);
    const message = { type: 'daylight.webview.painted.v1', requestId: ++nextPaint.current };
    paintRequest.current = JSON.stringify(message);
    webViewRef.current?.injectJavaScript(initialWebViewPaint(initialContent, message));
  };

  const handleMessage = useCallback(
    (event: { nativeEvent: { data: string; url: string } }) => {
      if (paintRequest.current === event.nativeEvent.data) {
        paintRequest.current = null;
        setHasLoadedOnce(true);
        return;
      }
      if (!onMessage) return;
      try {
        const parsed = JSON.parse(event.nativeEvent.data);
        onMessage(parsed, event.nativeEvent.url);
      } catch {
        /* invalid JSON — ignore */
      }
    },
    [onMessage],
  );

  return (
    <ThemedView style={[styles.container, style]}>
      <SafeAreaView style={styles.safeArea} edges={topInset ? ['top'] : []}>
        {hasError ? (
          <View style={[styles.errorContainer, { backgroundColor: tone.bg }]}>
            <ThemedText style={[styles.errorTitle, { color: tone.text }]}>
              {t('webView.errorTitle')}
            </ThemedText>
            <ThemedText style={[styles.errorBody, { color: tone.textMuted }]}>
              {t('webView.errorBody')}
            </ThemedText>
            <BrutalConfirmButton
              label={t('common.retry')}
              accessibilityLabel={t('common.retry')}
              onPress={() => { tapHaptic(); handleRetry(); }}
            />
          </View>
        ) : (
          <WebView
            ref={webViewRef}
            autoManageStatusBarEnabled={false}
            source={{ uri }}
            style={[styles.webView, { backgroundColor }]}
            originWhitelist={['https://*', 'http://*']}
            pullToRefreshEnabled={pullToRefreshEnabled}
            onLoadStart={() => {
              paintRequest.current = null;
              setHasError(false);
            }}
            onLoadProgress={({ nativeEvent }) => {
              const next = Math.round(nativeEvent.progress * (initialContent ? 90 : 100));
              setLoadProgress((prev) => Math.max(prev, next));
            }}
            onLoad={handleLoad}
            onError={() => setHasError(true)}
            onHttpError={() => setHasError(true)}
            onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
            onMessage={onMessage || initialContent ? handleMessage : undefined}
            injectedJavaScript={injectedJavaScript}
            injectedJavaScriptBeforeContentLoaded={injectedJavaScriptBeforeContentLoaded}
            startInLoadingState={!renderInitialLoading}
            allowsBackForwardNavigationGestures
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
          />
        )}

        {initialLoading ? (
          <View
            style={
              renderInitialLoading ? styles.loadingOverlayFill : styles.loadingOverlayCentered
            }
            pointerEvents={initialContent ? 'auto' : 'none'}
            accessibilityViewIsModal={!!initialContent}>
            {renderInitialLoading ? (
              renderInitialLoading(loadProgress)
            ) : (
              <ActivityIndicator size="large" color={tintColor} />
            )}
          </View>
        ) : null}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  webView: {
    flex: 1,
  },
  loadingOverlayFill: {
    ...StyleSheet.absoluteFill,
  },
  loadingOverlayCentered: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  errorTitle: {
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  errorBody: {
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
});
