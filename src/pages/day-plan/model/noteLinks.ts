export type LinkPreview = { title?: string; description?: string; image?: string };
export type NoteLink = { url: string; memo?: string; sharedTitle?: string; preview?: LinkPreview };

export function webAddress(input: string, base?: string): URL | undefined {
  if (!input || input.length > 8192 || (!base && !/^https?:\/\//i.test(input))) return;
  try {
    const parsed = new URL(input, base);
    if (/^https?:$/.test(parsed.protocol) && parsed.hostname && !parsed.username && !parsed.password && parsed.href.length <= 8192) return parsed;
  } catch { /* Ignore malformed metadata and incomplete user input. */ }
}

export function normalizedLink(input: string) {
  const value = input.trim();
  if (/\s/.test(value)) return;
  const address = webAddress(/^www\./i.test(value) ? 'https://' + value : value);
  return address?.href;
}

/** Show the extracted address before saving a pasted share caption. */
export function addressFromPaste(text: string): string {
  if (!/\s/.test(text.trim())) return text;
  const matches = text.match(/https?:\/\/[^\s<>"“”]+/gi);
  if (matches?.length !== 1) return text;
  let address = matches[0].replace(/[.,!。，」』]+$/u, '');
  if (address.endsWith(')') && !address.includes('(')) address = address.slice(0, -1);
  return webAddress(address) ? address : text;
}

export function youtubeThumbnailURL(address: URL | undefined): string | undefined {
  if (!address) return;
  const { hostname, pathname, searchParams } = address;
  const [route, value] = pathname.split('/').filter(Boolean);
  let id: string | null | undefined;
  if (hostname === 'youtu.be' || hostname === 'www.youtu.be') {
    id = route;
  } else if (hostname === 'youtube.com' || hostname.endsWith('.youtube.com')) {
    if (route === 'watch') id = searchParams.get('v');
    else if (['shorts', 'live', 'embed'].includes(route)) id = value;
  }
  if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

export function validNoteLinks(links: NoteLink[]) {
  return Array.isArray(links) && links.every(link => {
    if (!link || typeof link.url !== 'string' || !webAddress(link.url)) return false;
    const p = link.preview;
    return (link.memo === undefined || typeof link.memo === 'string')
      && (link.sharedTitle === undefined || typeof link.sharedTitle === 'string')
      && (p === undefined || (p && typeof p === 'object' && !Array.isArray(p)
        && (p.title === undefined || typeof p.title === 'string')
        && (p.description === undefined || typeof p.description === 'string')
        && (p.image === undefined || (typeof p.image === 'string' && !!webAddress(p.image)))));
  }) && new Set(links.map(link => link.url)).size === links.length;
}
