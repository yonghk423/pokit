import type { AppLocale } from '@shared/lib/i18n/model/locale';
import { resolveDaylightLibraryUrl, resolveVillageUrl } from './pokitStoryUrl';

export const VILLAGE_DOCUMENT_START = 'daylight.notes.document.v1';

// Only signal the app here. The authenticated v1 handshake still starts at ready.
// Let WebKit paint once before loading the large Korean face. Starting it in
// the load handler itself delayed the first frame by ~260 ms on the simulator.
export function villageDocumentScript(locale: AppLocale) {
  return `(() => {
    if (window !== window.top || location.href !== ${JSON.stringify(resolveVillageUrl())}) return;
    window.ReactNativeWebView.postMessage(${JSON.stringify(VILLAGE_DOCUMENT_START)});
    ${locale === 'ko' ? `window.addEventListener('load', () => requestAnimationFrame(() => {
      for (const face of document.fonts) {
        if (face.family === 'VillageBooks' && face.status === 'unloaded') face.load().catch(() => {});
      }
    }), { once: true });` : ''}
  })(); true;`;
}

// WebKit sent two network requests with rel=preload as=fetch. Share the actual
// promise once, inside this document only. Never adapt a Request, a mutation,
// a request with headers, a different credential mode or a later page.
function firstGet(page: string, path: string, query: Record<string, string> | null) {
  const guest = !query;
  return `(() => {
    if (window !== window.top || location.href.split('#')[0] !== ${JSON.stringify(page)}) return;
    ${guest ? '' : "if (document.readyState === 'complete') return;"}
    const url = ${JSON.stringify(path)}${query ? " + '?' + new URLSearchParams(" + JSON.stringify(query) + ")" : ''};
    const original = window.fetch;
    const controller = new AbortController();
    const abort = () => controller.abort();
    let available = true;
    function release() {
      available = false;
      clearTimeout(expiry);
      window.removeEventListener('pagehide', cancel);
      if (window.fetch === take) window.fetch = original;
    }
    function cancel() {
      release();
      abort();
    }
    function take(input, options) {
      if (!available || input !== url || !options || Object.getPrototypeOf(options) !== Object.prototype ||
          options.method || options.headers || options.body ||
          ${guest ? "options.credentials !== 'omit' || options.cache !== 'default' ||" : ''}
          Object.keys(options).some(k => !${guest ? "['signal','cache','credentials']" : "['signal']"}.includes(k))) {
        return original.apply(window, arguments);
      }
      release();
      const signal = options.signal;
      if (signal?.aborted) abort();
      else signal?.addEventListener('abort', abort, { once: true });
      return pending.then(response => {
        if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
        return response || original.call(window, input, options);
      });
    }
    const expiry = setTimeout(cancel, 8000);
    window.addEventListener('pagehide', cancel, { once: true });
    const pending = original.call(window, url, {
      ${guest ? "credentials: 'omit'," : ''} signal: controller.signal
    }).catch(() => null);
    window.fetch = take;
  })(); true;`;
}

export const villageGuestScript = firstGet(resolveVillageUrl(), '/api/library-notes/v1/posts', null);

export function librarySearchScript(locale: AppLocale, value: string) {
  const query = value.trim().slice(0, 100).trim();
  if (!query) return;
  const page = resolveDaylightLibraryUrl(locale) + '&picker=1';
  return locale === 'ko'
    ? firstGet(page, '/api/pokitstory-books', { operation: 'search', query, page: '1' })
    : firstGet(page, '/api/library-books', { locale, query, page: '1' });
}
