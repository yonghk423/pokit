import { Children, useLayoutEffect, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

export function StoreShelfRows({ children, columns = 3, gap = 12 }: { children: ReactNode; columns?: number; gap?: number }) {
  const items = Children.toArray(children);
  return <>{Array.from({ length: Math.ceil(items.length / columns) }, (_, row) =>
    <View key={row} style={{ width: '100%', paddingBottom: 7 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', columnGap: gap }}>{items.slice(row * columns, (row + 1) * columns)}</View>
    </View>
  )}</>;
}

// Mount each shelf on first visit. Keep its scroll position and native previews
// across calendar switches, but release them when leaving the calendar section.
export function CalendarShelf({ active, children }: { active: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(active);
  useLayoutEffect(() => { if (active) setVisited(true); }, [active]);
  if (!active && !visited) return null;
  return <ScrollView testID={active ? 'store-product-list' : undefined}
    style={{ flex: 1, display: active ? 'flex' : 'none' }}
    contentContainerStyle={{ paddingTop: 8, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
    {children}
  </ScrollView>;
}
