export function normalizePlanSearchQuery(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const query = value.normalize('NFKC').trim().replace(/ +/g, ' ');
  return query.length >= 2 && query.length <= 80 && /^[\p{L}\p{M} ]+$/u.test(query) ? query : null;
}
