import { View } from 'react-native';
import { useItemPrice } from '@features/subscriptions/lib/useItemPrice';
import { ThemedText } from '@shared/ui/themed-text';
import { t } from '@shared/lib/i18n';
import { StoreCoin } from './StoreCoin';

export function StorePrice({ id, ink = '#242321', compact = false }: {
  id: string; ink?: string; compact?: boolean;
}) {
  const price = useItemPrice(id);
  return <View testID={'store-price-' + id} style={{
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: compact ? 2 : 4, maxWidth: '100%', minHeight: compact ? 16 : 21,
  }}>
    <StoreCoin size={compact ? 13 : 18} />
    <ThemedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}
      style={{ color: ink, fontSize: compact ? 10 : 13, lineHeight: compact ? 14 : 18, flexShrink: 1 }}>
      {price === undefined ? '…' : price ?? t('item.checkPrice')}
    </ThemedText>
  </View>;
}
