export function parseAppleBookEdition(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 'books.apple.com' ||
        url.username || url.password || url.port) return null;
    const match = url.pathname.match(/^\/([a-z]{2})\/book\/(?:[^/]+\/)?id([1-9]\d*)\/?$/i);
    if (!match) return null;
    const itemId = Number(match[2]);
    if (!Number.isSafeInteger(itemId)) return null;
    return { country: match[1].toUpperCase(), itemId, link: url.origin + url.pathname };
  } catch {
    return null;
  }
}

export type AppleBookEdition = NonNullable<ReturnType<typeof parseAppleBookEdition>>;

// Apple sends a small rendition in artworkUrl100. Keep the saved URL as a fallback.
export function preferredAppleBookCover(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.mzstatic.com') ||
        url.username || url.password || url.port) return value;
    return value.replace(/\/(?:0x\d+|100x100)bb\.(?:png|jpe?g)(?=$|[?#])/i, '/600x600bb.jpg');
  } catch {
    return value;
  }
}
