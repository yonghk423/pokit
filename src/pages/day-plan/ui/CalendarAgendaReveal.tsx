import type { ReactNode } from 'react';
import { View } from 'react-native';

export function CalendarAgendaReveal({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  return <View style={collapsed ? { height: 0, overflow: 'hidden' } : undefined}
    pointerEvents={collapsed ? 'none' : 'auto'}
    accessibilityElementsHidden={collapsed} importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}>
    <View collapsable={false} style={collapsed ? { position: 'absolute', top: 0, left: 0, right: 0 } : { flexShrink: 0 }}>{children}</View>
  </View>;
}
