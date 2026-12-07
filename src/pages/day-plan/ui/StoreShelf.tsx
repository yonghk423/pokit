import { Children, type ReactNode } from 'react';
import { View } from 'react-native';

export function StoreShelfRows({ children, columns = 3, gap = 12 }: { children: ReactNode; columns?: number; gap?: number }) {
  const items = Children.toArray(children);
  return <>{Array.from({ length: Math.ceil(items.length / columns) }, (_, row) =>
    <View key={row} style={{ width: '100%', paddingBottom: 7 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', columnGap: gap }}>{items.slice(row * columns, (row + 1) * columns)}</View>
    </View>
  )}</>;
}
