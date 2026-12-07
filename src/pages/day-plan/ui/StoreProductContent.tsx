import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ThemedText } from '@shared/ui/themed-text';
import { StoreAppliedLabel } from './StoreAppliedLabel';

export function StoreProductContent({ title, access, status = access, applied = false, ink = '#242321', appliedMarkID, children }: {
  title: string;
  access: string;
  status?: string;
  applied?: boolean;
  ink?: string;
  appliedMarkID?: string;
  children: ReactNode;
}) {
  return <>
    <View style={styles.status}>
      <ThemedText numberOfLines={1} style={[styles.access, { color: ink }]}>{applied ? access + ' ·' : status}</ThemedText>
      {applied && <StoreAppliedLabel ink={ink} style={styles.access} />}
    </View>
    {children}
    <View style={styles.caption}>
      <View style={styles.title}>
        {applied && <View testID={appliedMarkID} pointerEvents="none" style={styles.mark}>
          <Svg accessible={false} width="100%" height={8} viewBox="0 0 100 8" preserveAspectRatio="none">
            <Path d="M1 3L6 2L33 2.5L58 1.5L82 1.7L98 1L100 3.6L98.5 6L78 6.4L49 6.1L23 7L3 7.3L0 5.8Z" fill="#A9DCC7" />
          </Svg>
        </View>}
        <ThemedText numberOfLines={2} style={[styles.label, { color: ink }]}>{title}</ThemedText>
      </View>
    </View>
  </>;
}

const styles = StyleSheet.create({
  status: { alignSelf: 'stretch', minHeight: 23, marginHorizontal: 5, flexDirection: 'row', alignItems: 'center' },
  access: { fontSize: 10, lineHeight: 15, flexShrink: 1 },
  caption: { alignSelf: 'stretch', marginHorizontal: 4, paddingVertical: 3, minHeight: 32, alignItems: 'center' },
  title: { maxWidth: '100%' },
  mark: { position: 'absolute', left: -3, right: -3, bottom: 0 },
  label: { fontSize: 13, lineHeight: 16, textAlign: 'center' },
});
