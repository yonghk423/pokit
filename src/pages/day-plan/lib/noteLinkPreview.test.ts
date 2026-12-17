import { addressFromPaste, normalizedLink, validNoteLinks, webAddress, youtubeThumbnailURL } from '../model/noteLinks';
import { fetchLinkPreview, readLinkPreview } from './noteLinkPreview';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

it('extracts one pasted web link and keeps ambiguous or unsupported captions editable', () => {
  const url = 'https://link.coupang.com/a/example?ref=12&key=abc';
  expect(addressFromPaste('추천 상품\n텀블러 (' + url + ')')).toBe(url);
  const multiple = `${url} https://site.test/other`;
  expect(addressFromPaste(multiple)).toBe(multiple);
  expect(addressFromPaste('Product https://a:b@site.test')).toBe('Product https://a:b@site.test');
});

it('derives video thumbnails for shared links with tracking parameters and skips unrelated pages', () => {
  for (const url of [
    'https://youtu.be/A-bcdEf_123?si=test',
    'https://m.youtube.com/watch?t=15&v=A-bcdEf_123',
    'https://www.youtube.com/shorts/A-bcdEf_123',
    'https://youtube.com/live/A-bcdEf_123?feature=share',
  ]) {
    expect(youtubeThumbnailURL(webAddress(url))).toBe('https://i.ytimg.com/vi/A-bcdEf_123/hqdefault.jpg');
  }
  expect(youtubeThumbnailURL(webAddress('https://notyoutube.com/watch?v=A-bcdEf_123'))).toBeUndefined();
  expect(youtubeThumbnailURL(webAddress('https://youtube.com/playlist?list=A-bcdEf_123'))).toBeUndefined();
  expect(youtubeThumbnailURL(webAddress('https://youtu.be/invalid'))).toBeUndefined();
});

it('extracts Open Graph metadata and resolves the image relative to the final page', () => {
  expect(readLinkPreview(`<head>
    <title>Fallback</title><meta content="우아한 &amp; 테크" property="og:title">
    <meta property='og:image' content='../card.png'>
    <meta NAME="description" content="a &quot;quote&quot; > b">
    <script>const tag = '<meta property="og:description" content="ignored">'</script>
    </head>`, 'https://example.com/posts/42/')).toEqual({
    title: '우아한 & 테크', description: 'a "quote" > b', image: 'https://example.com/posts/card.png',
  });
});

it('handles fallback tags, rejects file paths and disallows credential URLs', () => {
  expect(readLinkPreview('<title>Page</title><meta name="twitter:description" content="Info"><meta property="og:image" content="file:///test">', 'https://site.test'))
    .toEqual({ title: 'Page', description: 'Info', image: undefined });
  expect(normalizedLink(' www.example.com ')).toBe('https://www.example.com/');
  for (const url of ['javascript:alert(1)', 'data:text/html,x', 'file:///private', 'https://name:key@example.com', 'not a URL']) {
    expect(normalizedLink(url)).toBeUndefined();
    expect(validNoteLinks([{ url }])).toBe(false);
  }
});

it('stops after the head and returns a usable fallback on network failure', async () => {
  const { fetch } = jest.requireMock('expo/fetch');
  const read = jest.fn().mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('<head><title>Link</title></head>') });
  fetch.mockResolvedValueOnce({ ok: true, headers: { get: () => 'text/html' }, body: { getReader: () => ({ read }) } });
  const signal = new AbortController().signal;
  expect(await fetchLinkPreview('https://site.test/', signal)).toMatchObject({ title: 'Link' });
  expect(read).toHaveBeenCalledTimes(1);
  fetch.mockRejectedValueOnce(new Error('offline'));
  expect(await fetchLinkPreview('https://site.test/', signal)).toEqual({});
});
