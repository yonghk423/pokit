import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { useTranslation } from '@shared/lib/i18n';

export type SettingsIconProps = {
  compact?: boolean;
  backdropInk?: { color: string; outlineColor?: string };
};

export function SettingsIconButton({ compact = false, backdropInk }: SettingsIconProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const isDark = useColorScheme() === 'dark';
  const iconColor = backdropInk?.color ?? (isDark ? '#FAFAFA' : '#000000');
  const outlineColor = backdropInk?.outlineColor;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('settings.title')}
      hitSlop={compact ? { left: 9, right: 9 } : undefined}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push('/settings');
      }}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <View pointerEvents="none" style={[styles.dots, compact && styles.compact]}>
        {[0, 1, 2].map(dot => <View key={dot} style={[styles.dot, { backgroundColor: iconColor }, outlineColor && { borderWidth: 1, borderColor: outlineColor }]} />)}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { position: 'relative', marginRight: 1, marginBottom: 1 },
  pressed: { transform: [{ translateY: 1 }] },
  dots: { width: 44, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  compact: { width: 26, gap: 3 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
});
