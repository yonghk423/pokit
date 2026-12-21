import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import type { Announcement } from '@entities/announcement';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { useTranslation } from '@shared/lib/i18n';
import { AppModal } from '@shared/ui/app-modal';
import { EditorPaperFrame, editorPaper } from '@shared/ui/editor-paper';
import { PaperGrain } from '@shared/ui/paper-grain';
import { ThemedText } from '@shared/ui/themed-text';

const ink = '#5C5448';

function PaperRule() {
  return (
    <Svg accessible={false} width="100%" height={3} viewBox="0 0 400 3" preserveAspectRatio="none">
      <Path d="M0 1.3 Q108 0.5 206 1.7 T400 1" fill="none" stroke={ink}
        strokeOpacity={0.24} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
    </Svg>
  );
}

function NoticeParagraph({ text }: { text: string }) {
  const [lineCount, setLineCount] = useState(1);
  const bullet = text.startsWith('• ');
  return (
    <View style={styles.paragraph}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Array.from({ length: lineCount }, (_, index) => (
          <View key={index} style={styles.line}><PaperRule /></View>
        ))}
      </View>
      {bullet && <ThemedText accessible={false} style={styles.body}>• </ThemedText>}
      <ThemedText
        style={[styles.body, styles.copy]}
        lineBreakStrategyIOS="hangul-word"
        textBreakStrategy="balanced"
        onTextLayout={({ nativeEvent }) => setLineCount(nativeEvent.lines.length)}>
        {bullet ? text.slice(2) : text}
      </ThemedText>
    </View>
  );
}

type Props = {
  announcement: Announcement;
  publishedAt: string;
  onClose: () => void;
};

export function AnnouncementDetailModal({ announcement, publishedAt, onClose }: Props) {
  const { t } = useTranslation();
  const { title, body, linkUrl } = announcement;
  return (
    <AppModal nativeAnimation="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.backdrop}>
        <PaperGrain opacity={0.22} />
        <View style={styles.card} accessibilityViewIsModal onAccessibilityEscape={onClose}>
          <EditorPaperFrame card ink={ink} paper="#EFE6DACC" />
          <View style={styles.header}>
            <ThemedText accessibilityRole="header" style={styles.heading}>{t('announcements.title')}</ThemedText>
            <View style={styles.dateFrame}>
              <EditorPaperFrame ink={ink} />
              <ThemedText style={styles.date}>{publishedAt}</ThemedText>
            </View>
          </View>
          <ScrollView style={styles.content} bounces={false}>
            <ThemedText accessibilityRole="header" lineBreakStrategyIOS="hangul-word" style={styles.title}>
              {title}
            </ThemedText>
            <PaperRule />
            <View style={styles.paragraphs}>
              {body.split(/\r?\n/).map((text, index) => <NoticeParagraph key={index} text={text} />)}
            </View>
          </ScrollView>
          <View style={[editorPaper.footerActions, styles.footer]}>
            {linkUrl ? (
              <Pressable accessibilityRole="link" style={editorPaper.footerButton}
                onPress={() => { tapHaptic(); void Linking.openURL(linkUrl); }}>
                <EditorPaperFrame ink={ink} />
                <ThemedText style={[editorPaper.footerLabel, { color: ink }]}>{t('announcements.openLink')}</ThemedText>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" style={editorPaper.footerButton}
              onPress={() => { tapHaptic(); onClose(); }}>
              <EditorPaperFrame ink="#29483E" paper="#D2EDDF" />
              <ThemedText style={[editorPaper.footerLabel, editorPaper.saveLabel]}>{t('common.confirm')}</ThemedText>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8DED2', padding: 18 },
  card: { width: '100%', maxWidth: 458, maxHeight: '100%', paddingHorizontal: 18, paddingTop: 17, paddingBottom: 21 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heading: { color: ink, fontSize: 18, lineHeight: 25 },
  dateFrame: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, marginLeft: 'auto' },
  date: { color: ink, fontSize: 14, lineHeight: 20 },
  content: { flexGrow: 0, flexShrink: 1, marginTop: 8 },
  title: { color: ink, fontSize: 18, lineHeight: 30, letterSpacing: -0.15 },
  paragraphs: { marginTop: 5 },
  paragraph: { flexDirection: 'row' },
  line: { flex: 1, justifyContent: 'flex-end' },
  body: { color: ink, fontSize: 16, lineHeight: 27 },
  copy: { flex: 1 },
  footer: { marginTop: 14, justifyContent: 'flex-end', maxWidth: '100%' },
});
