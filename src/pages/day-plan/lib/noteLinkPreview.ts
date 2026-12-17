import { parse } from 'parse5';
import { fetch } from 'expo/fetch';
import { webAddress, type LinkPreview } from '../model/noteLinks';

const MAX_HEAD_BYTES = 192 * 1024;

// Only inspect static head elements. No WebView, scripts, cookies or preview service.
export function readLinkPreview(html: string, page: string): LinkPreview {
  const root = parse(html).childNodes.find(node => 'tagName' in node && node.tagName === 'html');
  if (!root || !('childNodes' in root)) return {};
  const head = root.childNodes.find(node => 'tagName' in node && node.tagName === 'head');
  if (!head || !('childNodes' in head)) return {};
  const fields = new Map<string, string>();
  let base = page;
  for (const node of head.childNodes) {
    if (!('tagName' in node)) continue;
    const attr = (key: string) => node.attrs.find(item => item.name === key)?.value.trim();
    if (node.tagName === 'title') {
      const text = node.childNodes[0];
      if (text && 'value' in text) fields.set('title', text.value.trim());
    }
    if (node.tagName === 'base') base = webAddress(attr('href') ?? '', page)?.href ?? page;
    if (node.tagName !== 'meta') continue;
    const name = (attr('property') || attr('name'))?.toLowerCase();
    const content = attr('content');
    if (name && content && !fields.has(name)) fields.set(name, content);
  }
  const first = (...names: string[]) => names.map(name => fields.get(name)).find(Boolean)?.replace(/\s+/g, ' ');
  const image = first('og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src');
  return {
    title: first('og:title', 'twitter:title', 'title', 'og:site_name')?.slice(0, 240),
    description: first('og:description', 'twitter:description', 'description')?.slice(0, 600),
    image: image ? webAddress(image, base)?.href : undefined,
  };
}

export async function fetchLinkPreview(url: string, signal: AbortSignal): Promise<LinkPreview> {
  if (signal.aborted || !webAddress(url)) return {};
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort);
  const timer = setTimeout(abort, 8000);
  try {
    const response = await fetch(url, {
      credentials: 'omit', signal: controller.signal, headers: { Accept: 'text/html, application/xhtml+xml', 'User-Agent': 'Daylight/1.0 (Link Preview)' },
    });
    if (!response.ok || !response.body || !/html/i.test(response.headers.get('content-type') ?? '')) return {};
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let html = '';
    let remaining = MAX_HEAD_BYTES;
    while (remaining > 0) {
      const { value, done } = await reader.read();
      if (done) break;
      html += decoder.decode(value.subarray(0, remaining), { stream: true });
      remaining -= value.byteLength;
      const end = html.search(/<\/head\s*>/i);
      if (end >= 0) return readLinkPreview(html.slice(0, end), response.url || url);
    }
    return readLinkPreview(html + decoder.decode(), response.url || url);
  } catch {
    return {};
  } finally {
    signal.removeEventListener('abort', abort);
    clearTimeout(timer);
    abort();
  }
}
