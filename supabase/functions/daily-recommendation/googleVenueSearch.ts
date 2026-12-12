export function googleVenueSearch(name: string): string {
  return 'https://www.google.com/search?q=' + encodeURIComponent(name.trim());
}
