import { StorePrice } from './StorePrice';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ThemedText } from '@shared/ui/themed-text';
import { StoreAppliedLabel } from './StoreAppliedLabel';

export function StoreProductContent({ title, itemId, access, status, applied = false, ink = '#242321', appliedMarkID, children }: {
  title: string;
  itemId?: string;
  access: string;
  status?: string;
  applied?: boolean;
  ink?: string;
  appliedMarkID?: string;
  children: ReactNode;
}) {
  return <>
    <View style={styles.caption}>
      <View style={styles.title}>
        {applied && <View testID={appliedMarkID} pointerEvents="none" style={styles.mark}>
          <Svg accessible={false} width="100%" height={8} viewBox="0 0 100 8" preserveAspectRatio="none">
            <Path d="M1 3L6 2L33 2.5L58 1.5L82 1.7L98 1L100 3.6L98.5 6L78 6.4L49 6.1L23 7L3 7.3L0 5.8Z" fill="#A9DCC7" />
          </Svg>
        </View>}
        <ThemedText numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.label, { color: ink }]}>{title}</ThemedText>
      </View>
    </View>
    {children}
    <View style={styles.status}>
      {access === 'paid' && itemId && !status && !applied ? <StorePrice id={itemId} ink={ink} /> : applied && access === 'paid' ? null :
        <ThemedText numberOfLines={1} style={[styles.access, { color: ink }]}>{applied ? access + ' ·' : status ?? access}</ThemedText>}
      {applied && <StoreAppliedLabel ink={ink} style={styles.access} />}
    </View>
  </>;
}

const styles = StyleSheet.create({
  status: { alignSelf: 'stretch', minHeight: 23, marginHorizontal: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  access: { fontSize: 10, lineHeight: 15, flexShrink: 1 },
  caption: { alignSelf: 'stretch', marginHorizontal: 4, paddingVertical: 2, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  title: { maxWidth: '100%' },
  mark: { position: 'absolute', left: -3, right: -3, bottom: 0 },
  label: { fontSize: 13, lineHeight: 16, textAlign: 'center' },
});
