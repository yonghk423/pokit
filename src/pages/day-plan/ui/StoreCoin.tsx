import { Image } from 'react-native';
import { t } from '@shared/lib/i18n';

const coins = require('../../../../assets/control-illustrations/store-coins.png');

export function StoreCoin({ size = 18 }: { size?: number }) {
  return (
    <Image
      testID="store-coin"
      source={coins}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessibilityRole="image"
      accessibilityLabel={t('item.paid')}
    />
  );
}
