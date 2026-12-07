import type { ReactNode } from 'react';
import { View } from 'react-native';

export function CalendarAgendaReveal({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  return <View style={collapsed ? { height: 0, overflow: 'hidden' } : undefined}
    pointerEvents={collapsed ? 'none' : 'auto'}
    accessibilityElementsHidden={collapsed} importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}>
    <View collapsable={false}>{children}</View>
  </View>;
}
