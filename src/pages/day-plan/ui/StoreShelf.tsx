import { Children, type ReactNode } from 'react';
import { View } from 'react-native';

export function StoreShelf({ ink = '#242321' }: { ink?: string }) {
  return <View pointerEvents="none" accessible={false} style={{ height: 6, marginHorizontal: 3, borderBottomWidth: 2, borderColor: ink }} />;
}

export function StoreShelfRows({ children, columns = 3, gap = 12, ink }: { children: ReactNode; columns?: number; gap?: number; ink: string }) {
  const items = Children.toArray(children);
  return <>{Array.from({ length: Math.ceil(items.length / columns) }, (_, row) =>
    <View key={row} style={{ width: '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', columnGap: gap }}>{items.slice(row * columns, (row + 1) * columns)}</View>
      <StoreShelf ink={ink} />
    </View>
  )}</>;
}
