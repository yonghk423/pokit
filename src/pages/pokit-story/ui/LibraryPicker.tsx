import { PokitStoryWebViewProgressLoader } from './PokitStoryWebViewProgressLoader';
import { useRef } from 'react';
import { Platform, View } from 'react-native';
import { AppModal } from '@shared/ui/app-modal';
import { WebViewScreen } from '@shared/ui/web-view';
import { useTranslation, type AppLocale } from '@shared/lib/i18n';
import { LIBRARY_INITIAL_CONTENT, POKIT_STORY_URL, resolveDaylightLibraryUrl } from '../config/pokitStoryUrl';
import { librarySearchScript } from '../config/initialBookRequest';

import { parseSelection, type LibrarySelection } from '../config/librarySelection';
export type { LibrarySelection } from '../config/librarySelection';

function initialSearchScript(query: string) {
  return `(() => {
    if (location.origin !== ${JSON.stringify(POKIT_STORY_URL)} ||
        !/^\\/(ko|en|ja|zh-TW)\\/app\\/library\\/?$/.test(location.pathname)) return;
    const query = ${JSON.stringify(query.trim().slice(0, 100))};
    if (!query) return;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    let attempts = 0;
    function start() {
      const input = document.getElementById('library-search');
      if (input instanceof HTMLInputElement && input.form && setValue) {
        if (input.value && input.value !== query) return;
        const submit = input.form.querySelector('button[type="submit"]');
        if (submit && !submit.disabled) {
          input.form.requestSubmit(submit);
          return;
        }
        setValue.call(input, query);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (++attempts < 25) setTimeout(start, 120);
    }
    start();
  })(); true;`;
}

// Mount one picker per presentation so duplicate selection events are consumed only once.
export function LibraryPicker({ section, initialLocale, initialQuery, onSelect, onClose }: {
  initialLocale?: AppLocale;
  section: 'search' | 'categories' | 'browse'; initialQuery?: string; onSelect: (selection: LibrarySelection) => void; onClose: () => void;
}) {
  const { locale } = useTranslation();
  const consumed = useRef(false);
  const language = initialLocale ?? locale;
  const uri = resolveDaylightLibraryUrl(language) + '&picker=1' + (section === 'browse' ? '' : '#library-' + section);
  return <AppModal visible nativeAnimation="slide" presentationStyle="pageSheet" allowSwipeDismissal onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: '#F8F7F4' }}>
      {Platform.OS === 'ios' && <View accessible={false} style={{ alignSelf: 'center', width: 32, height: 4, borderRadius: 2, backgroundColor: '#C9C5BF', marginVertical: 4 }} />}
      <WebViewScreen
      initialContent={LIBRARY_INITIAL_CONTENT}
      injectedJavaScriptBeforeContentLoaded={initialQuery ? librarySearchScript(language, initialQuery) : undefined}
      injectedJavaScript={initialQuery ? initialSearchScript(initialQuery) : undefined}
      renderInitialLoading={progress => <PokitStoryWebViewProgressLoader progress={progress} />}
      uri={uri} topInset={Platform.OS !== 'ios'} pullToRefreshEnabled={section === 'browse'} allowedHostSuffixes={['www.pokitstory.com']} onMessage={(data, sender) => {
        if (consumed.current) return;
        const url = new URL(sender);
        if (url.origin !== POKIT_STORY_URL || !/^\/(ko|en|ja|zh-TW)\/app\/library\/?$/.test(url.pathname)) return;
        const selection = parseSelection(data);
        if (!selection) return;
        consumed.current = true;
        onSelect(selection);
        onClose();
      }} />
    </View>
  </AppModal>;
}
