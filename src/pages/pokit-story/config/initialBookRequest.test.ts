import { URLSearchParams } from 'node:url';
import { librarySearchScript, villageDocumentScript, villageGuestScript, VILLAGE_DOCUMENT_START } from './initialBookRequest';
import { resolveDaylightLibraryUrl, resolveVillageUrl } from './pokitStoryUrl';

const feed = '/api/library-notes/v1/posts';
const guest = { credentials: 'omit', cache: 'default' };
const page = resolveVillageUrl();

function run(script: string, href = page, child = false, failFirst = false) {
  const events = new Map<string, () => void>();
  const result = { ok: true };
  const original = jest.fn(async (_url: unknown, _options: object) => result);
  if (failFirst) original.mockRejectedValueOnce(Error('offline'));
  const face = { family: 'VillageBooks', status: 'unloaded', load: jest.fn(async () => {}) };
  const postMessage = jest.fn();
  const win = {
    top: null as object | null,
    fetch: original,
    addEventListener: (name: string, fn: () => void) => events.set(name, fn),
    removeEventListener: (name: string) => events.delete(name),
    ReactNativeWebView: { postMessage },
  };
  if (!child) win.top = win;
  new Function('window', 'location', 'document', 'URLSearchParams', 'requestAnimationFrame', script)(
    win, { href }, { fonts: [face] }, URLSearchParams, (frame: () => void) => frame(),
  );
  return { win, events, original, result, face, postMessage };
}

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('only the exact top-level Village document announces startup and warms Korean type', () => {
  const ko = villageDocumentScript('ko');
  const { postMessage, face, events } = run(ko);
  expect(postMessage).toHaveBeenCalledWith(VILLAGE_DOCUMENT_START);
  expect(face.load).not.toHaveBeenCalled();
  events.get('load')!();
  expect(face.load).toHaveBeenCalledTimes(1);
  expect(run(villageDocumentScript('en')).events.has('load')).toBe(false);
  expect(run(ko, page, true).postMessage).not.toHaveBeenCalled();
  expect(run(villageGuestScript, page + '/other').original).not.toHaveBeenCalled();
  expect(run(villageGuestScript, 'https://example.com/app/village').original).not.toHaveBeenCalled();
  expect(ko.length + villageGuestScript.length).toBeLessThan(8192);
});

test('shares just the first anonymous GET, never a different request or session', async () => {
  const { win, original, result } = run(villageGuestScript);
  expect(original).toHaveBeenCalledWith(feed, expect.objectContaining({credentials: 'omit'}));
  for (const [input, options] of [
    [feed + '?before=abc', guest],
    [feed, { ...guest, method: 'POST' }],
    [feed, { ...guest, headers: {} }],
    [feed, { ...guest, credentials: 'same-origin' }],
    [feed, { ...guest, cache: 'reload' }],
    [{ url: feed }, guest],
  ] as const) {
    await win.fetch(input, options);
    expect(original).toHaveBeenLastCalledWith(input, options);
  }
  const before = original.mock.calls.length;
  expect(await win.fetch(feed, guest)).toBe(result);
  expect(original).toHaveBeenCalledTimes(before);
  expect(win.fetch).toBe(original);
  await win.fetch(feed, guest);
  expect(original).toHaveBeenCalledTimes(before + 1);
});

test('discard an unused request on navigation or timeout', () => {
  for (const manual of [true, false]) {
    const { win, original, events } = run(villageGuestScript);
    if (manual) events.get('pagehide')!();
    else jest.advanceTimersByTime(8000);
    expect(win.fetch).toBe(original);
    expect((original.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true);
  }
});

test('a network failure allows the regular request, while a server response is returned once', async () => {
  const failed = run(villageGuestScript, page, false, true);
  expect(await failed.win.fetch(feed, guest)).toBe(failed.result);
  expect(failed.original).toHaveBeenCalledTimes(2);
  expect(failed.win.fetch).toBe(failed.original);
  const blocked = run(villageGuestScript);
  blocked.result.ok = false;
  expect(await blocked.win.fetch(feed, guest)).toBe(blocked.result);
  expect(blocked.original).toHaveBeenCalledTimes(1);
});

test('different titles and subsequent pages are never replaced by the first results', async () => {
  const uri = resolveDaylightLibraryUrl('ko') + '&picker=1';
  const { win, original } = run(librarySearchScript('ko', 'A')!, uri);
  await win.fetch('/api/pokitstory-books?operation=search&query=B&page=1', {});
  await win.fetch('/api/pokitstory-books?operation=search&query=A&page=2', {});
  expect(original).toHaveBeenCalledTimes(3);
  await win.fetch('/api/pokitstory-books?operation=search&query=A&page=1', {});
  expect(original).toHaveBeenCalledTimes(3);
  expect(win.fetch).toBe(original);
});

test.each(['ko','en','ja','zh-TW'] as const)('search is limited to the intended picker, locale and first page (%s)', async locale => {
  const query = '설국 & 100% + ?';
  const script = librarySearchScript(locale, ' '+query+' ')!;
  const uri = resolveDaylightLibraryUrl(locale);
  expect(run(script, uri).original).not.toHaveBeenCalled();
  const { win, original } = run(script, uri + '&picker=1#library-search');
  const endpoint = locale === 'ko'
    ? '/api/pokitstory-books?' + new URLSearchParams({operation:'search',query,page:'1'})
    : '/api/library-books?' + new URLSearchParams({locale,query,page:'1'});
  const controller = new AbortController();
  const request = win.fetch(endpoint, {signal: controller.signal});
  controller.abort();
  await expect(request).rejects.toBeDefined();
  expect(win.fetch).toBe(original);
  expect(original).toHaveBeenCalledTimes(1);
  expect(original.mock.calls[0][0]).toBe(endpoint);
  expect((original.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true);
  expect(librarySearchScript(locale, ' ')).toBeUndefined();
});
