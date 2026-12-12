import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { ThemedText } from '@shared/ui/themed-text';
import { SettingsAccordionBody, SettingsRowIcon, SettingsSection, buildSettingsPalette, settingsChromeStyles as chrome } from '../../pages/settings/lib/settingsChrome';
import { useTranslation } from '@shared/lib/i18n';
import { useAppleCalendar } from './appleCalendar';
import { useGoogleCalendar } from './googleCalendar';
import { GoogleCalendarSection } from './GoogleCalendarSection';
import { AppleCalendarSection } from './AppleCalendarSection';

export function CalendarConnectionsSection({ isDark, initialOpen = false }: { isDark: boolean; initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  const { locale } = useTranslation();
  const apple = useAppleCalendar(state => !state.disconnected && state.ids.length > 0);
  const google = useGoogleCalendar(state => Boolean(state.email));
  const connected = { ko: '연결됨', en: 'connected', ja: '接続済み', 'zh-TW': '已連結' }[locale];
  const summary = [apple && `Apple ${connected}`, google && `Google ${connected}`].filter(Boolean).join(' · ');
  const p = buildSettingsPalette(isDark);
  if (Platform.OS === 'android') return <SettingsSection border={p.border} surface={p.surface} isDark={isDark}><GoogleCalendarSection isDark={isDark} /></SettingsSection>;
  if (Platform.OS !== 'ios') return null;
  return <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(value => !value)}
        style={chrome.item}>
        <View style={chrome.itemLeft}>
          <SettingsRowIcon name="calendar" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
          <View collapsable={false} style={chrome.itemTextWrap}>
            <ThemedText style={[chrome.itemTitle, { color: p.title }]}>{translateUiText("Apple · Google 캘린더 연결")}</ThemedText>
            <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{summary || translateUiText("일정과 오늘의 기록을 함께 봐요")}</ThemedText>
          </View>
        </View>
        <ThemedText style={{ color: p.desc }}>{open ? '−' : '+'}</ThemedText>
      </Pressable>
      <SettingsAccordionBody open={open}>
        <AppleCalendarSection isDark={isDark} />
        <View pointerEvents="none" style={{ marginHorizontal: 14 }}>
          <Svg accessible={false} width="100%" height={3} viewBox="0 0 300 3" preserveAspectRatio="none">
            <Path
              d="M0 1.6 Q15 0.7 37 1.0 T82 0.9 Q106 0.5 133 0.9 T181 1.1 Q211 0.7 232 0.9 T273 0.8 Q289 0.8 300 1.3 Q284 1.8 272 1.9 T232 2.1 Q211 1.8 181 2.3 T133 2.0 Q108 1.7 82 2.2 T37 2.0 Q14 2.2 0 1.6 Z"
              fill={p.title}
              fillOpacity={0.72}
            />
          </Svg>
        </View>
        <GoogleCalendarSection isDark={isDark} />
      </SettingsAccordionBody>
    </View>
  </SettingsSection>;
}
