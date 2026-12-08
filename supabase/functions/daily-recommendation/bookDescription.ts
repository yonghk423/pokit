const namedEntities: Record<string, string> = {
  amp: '&', apos: "'", gt: '>', hellip: '…', ldquo: '“', lsquo: '‘',
  lt: '<', mdash: '—', nbsp: ' ', ndash: '–', quot: '"', rdquo: '”', rsquo: '’',
};

export function cleanBookDescription(raw: string): string {
  return raw
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
      if (!code.startsWith('#')) {
        const decoded = namedEntities[code.toLowerCase()];
        return typeof decoded === 'string' ? decoded : entity;
      }
      const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
        ? String.fromCodePoint(point) : entity;
    })
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?(?:br|p|div|li|ul|ol|h[1-6])\b[^>]*>/gi, ' ')
    .replace(/<\/?[a-z][\w:-]*(?:\s+[^<>]*)?\s*\/?>/gi, '')
    .replace(/<\/?(?:b|i|em|strong|span|br|p|div)(?:\s+[^<>]*)?$/i, '')
    .replace(/\*{2,}|_{2,}/g, '')
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.!?,]|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}
