import { Image } from 'expo-image';
import { uuid } from 'expo-modules-core';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { t, type AppLocale } from '@shared/lib/i18n';
import { AppModal } from '@shared/ui/app-modal';
import { HanddrawnControl } from '@shared/ui/icon-symbol/handdrawnControls';
import { ThemedText } from '@shared/ui/themed-text';
import countries from '../lib/inquiryCountries.json';
import { ageGroups, inquiry, type InquiryProfile, type InquiryMessage } from '../lib/settingsInquiry';

const ink = '#345D50';
function Label({ children, strong = false }: { children: React.ReactNode; strong?: boolean }) {
  return <ThemedText lightColor={ink} darkColor={ink} style={strong ? styles.title : styles.label}>{children}</ThemedText>;
}

const blankProfile: InquiryProfile = { age: '', country: '', gender: '' };
const aliases: Record<string, string> = { KR: '한국', US: 'usa', GB: 'uk' };
function normalizeCountry(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
}

function ProfileFields({ locale, value, onChange }: {
  locale: AppLocale; value: InquiryProfile; onChange: (profile: InquiryProfile) => void;
}) {
  const [open, setOpen] = useState<keyof InquiryProfile | null>(null);
  const [search, setSearch] = useState('');
  const names: Record<string, string> = countries[locale];
  const skip = t('settings.chatSkip', locale);
  const query = normalizeCountry(search);
  const searchHint = t('settings.chatSearch', locale);
  const options = useMemo(() => {
    if (open !== 'country') return [];
    const entries = Object.entries(names);
    if (!query) return [['', skip], ...entries];
    const matches = entries.filter(([code, name]) =>
      code.toLowerCase() === query || aliases[code] === query ||
      normalizeCountry(name).includes(query) ||
      normalizeCountry(countries.en[code as keyof typeof countries.en]).includes(query));
    return matches.sort(([a], [b]) => Number(b.toLowerCase() === query) - Number(a.toLowerCase() === query));
  }, [names, open, query, skip]);
  function select(profile: InquiryProfile) {
    onChange(profile);
    setOpen(null);
    setSearch('');
  }
  function genderLabel(gender: InquiryProfile['gender']) {
    return gender ? t(gender === 'female' ? 'settings.chatFemale' : 'settings.chatMale', locale) : '—';
  }
  function field(key: 'age' | 'gender', title: string, display: string) {
    return <Pressable testID={'chat-' + key} accessibilityRole="button"
      accessibilityLabel={title + ', ' + display} accessibilityState={{ expanded: open === key }}
      style={styles.column}
      onPress={() => { setSearch(''); setOpen(open === key ? null : key); }}>
      <Label>{title}</Label>
      <View style={styles.field}><Label>{display}</Label><Label>⌄</Label></View>
    </Pressable>;
  }
  return <View style={styles.profile}>
    <View style={styles.wide}>
      <Label>{t('settings.chatCountry', locale)}</Label>
      {open === 'country' ? <View style={[styles.field, styles.searchField]}>
        <HanddrawnControl name="magnifyingglass" size={18} color={ink} />
        <TextInput testID="chat-search" accessibilityLabel={searchHint} autoFocus autoCorrect={false} autoCapitalize="none"
          returnKeyType="search" placeholder={searchHint} placeholderTextColor="#647A71"
          value={search} onChangeText={setSearch} style={styles.search}
          onSubmitEditing={() => {
            if (options.length === 1) select({ ...value, country: options[0][0] });
          }} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.cancel', locale)}
          style={styles.cancel} onPress={() => { setSearch(''); setOpen(null); }}>
          <Label>×</Label>
        </Pressable>
      </View> : <Pressable testID="chat-country" accessibilityRole="button"
        accessibilityLabel={[t('settings.chatCountry', locale), names[value.country], searchHint].filter(Boolean).join(', ')}
        style={[styles.field, styles.searchField]} onPress={() => setOpen('country')}>
        <HanddrawnControl name="magnifyingglass" size={18} color={ink} />
        <View style={styles.searchValue}><Label>{names[value.country] || searchHint}</Label></View>
        <Label>⌄</Label>
      </Pressable>}
    </View>
    {open === 'country' && <>
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={styles.list} key={query}>
        {!options.length && <Label>{t('settings.chatNoCountry', locale)}</Label>}
        {options.map(([country, name]) => <Pressable key={country} testID={'country-' + country}
          accessibilityRole="button" accessibilityState={{ selected: value.country === country }}
          onPress={() => select({ ...value, country })} style={[styles.option, value.country === country && styles.highlight]}>
          <Label>{name}</Label>
        </Pressable>)}
      </ScrollView>
    </>}
    <View style={styles.fields}>
      {field('gender', t('settings.chatGender', locale), genderLabel(value.gender))}
      {field('age', t('settings.chatAge', locale), value.age || skip)}
    </View>
    {open === 'age' && <View style={styles.options}>
      {(['', ...ageGroups] as const).map(age => <Pressable key={age} testID={'age-' + age} accessibilityRole="button"
        accessibilityState={{ selected: value.age === age }} onPress={() => select({ ...value, age })}
        style={[styles.option, value.age === age && styles.highlight]}><Label>{age || skip}</Label></Pressable>)}
    </View>}
    {open === 'gender' && <View style={styles.options}>
      {(['', 'female', 'male'] as const).map(gender => <Pressable key={gender} testID={'gender-' + gender} accessibilityRole="button"
        accessibilityState={{ selected: value.gender === gender }} onPress={() => select({ ...value, gender })}
        style={[styles.option, value.gender === gender && styles.highlight]}><Label>{genderLabel(gender)}</Label></Pressable>)}
    </View>}
  </View>;
}

function Feedback({ locale, onSent }: { locale: AppLocale; onSent: () => void }) {
  const [messages, setMessages] = useState<InquiryMessage[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'sending' | 'error'>('loading');
  const [draft, setDraft] = useState('');
  const [profile, setProfile] = useState(blankProfile);
  const pending = useRef<{ id: string; body: string } | null>(null);
  const request = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const load = useCallback(async function refresh(reset = false) {
    clearTimeout(timer.current);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const history = await inquiry(reset ? 'DELETE' : 'GET', undefined, controller.signal);
      if (controller.signal.aborted) return;
      if (reset) {
        setDraft('');
        setProfile(blankProfile);
        pending.current = null;
      }
      setMessages(history);
      setState('ready');
      if (history.length) timer.current = setTimeout(refresh, 15000);
    } catch {
      if (!controller.signal.aborted) setState('error');
    }
  }, []);
  useEffect(() => {
    void load();
    return () => { clearTimeout(timer.current); request.current?.abort(); };
  }, [load]);

  const first = messages.length === 0;
  const canSend = state === 'ready' && !!draft.trim();
  async function send() {
    if (!canSend) return;
    clearTimeout(timer.current);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setState('sending');
    try {
      const body = draft.trim();
      if (pending.current?.body !== body) pending.current = { body, id: uuid.v4() };
      await inquiry('POST', { ...pending.current, locale, profile: first ? profile : undefined }, controller.signal);
      if (controller.signal.aborted) return;
      pending.current = null;
      onSent();
    } catch {
      if (!controller.signal.aborted) setState('error');
    }
  }
  function reset() {
    Alert.alert(t('settings.chatReset', locale), t('settings.chatConfirm', locale), [
      { text: t('common.cancel', locale), style: 'cancel' },
      { text: t('settings.chatReset', locale), onPress: () => { setState('loading'); void load(true); } },
    ]);
  }
  return <View style={styles.body}>
    {messages.map(m => <View key={m.id} style={[styles.message, m.sender === 'visitor' && styles.mine]}><Label>{m.body}</Label></View>)}
    {state === 'loading' && <ActivityIndicator color={ink} />}
    {state === 'error' && <Pressable testID="chat-retry" accessibilityRole="button" onPress={() => { setState('loading'); void load(); }}>
      <Label>{t('settings.chatError', locale)} {t('common.retry', locale)}</Label>
    </Pressable>}
    {first && <View pointerEvents={state === 'sending' ? 'none' : 'auto'}>
      <ProfileFields locale={locale} value={profile} onChange={setProfile} />
    </View>}
    <View style={styles.composer}>
      <TextInput testID="chat-input" style={styles.input} multiline maxLength={1000} value={draft} editable={state !== 'sending'}
        placeholderTextColor="#647A71" placeholder={t('settings.chatPlaceholder', locale)} onChangeText={setDraft} />
      <Pressable testID="chat-send" accessibilityRole="button" disabled={!canSend} onPress={send} style={[styles.send, canSend && styles.active]}>
        {state === 'sending' ? <ActivityIndicator color={ink} /> :
          <ThemedText lightColor={canSend ? 'white' : ink} darkColor={canSend ? 'white' : ink}>{t('settings.chatSend', locale)}</ThemedText>}
      </Pressable>
    </View>
    {!first && <Pressable accessibilityRole="button" disabled={state !== 'ready'} style={styles.row} onPress={reset}><Label>{t('settings.chatReset', locale)}</Label></Pressable>}
  </View>;
}

function FeedbackThanks({ locale, onClose }: { locale: AppLocale; onClose: () => void }) {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    const timer = setTimeout(() => close(), 2000);
    return () => clearTimeout(timer);
  }, []);
  return <View testID="chat-thanks" style={styles.header} accessible accessibilityRole="alert"
    accessibilityLiveRegion="polite" accessibilityLabel={t('settings.chatThanks', locale)}>
    <Image source={require('../../../../assets/tutorial-guide/library-wave.webp')} contentFit="contain" contentPosition="bottom" style={styles.wave} />
    <View style={styles.receipt}><Label>✓ {t('settings.chatSent', locale)}</Label></View>
    <Label strong>{t('settings.chatThanks', locale)}</Label>
  </View>;
}

export function SettingsChatSheet({ locale, onClose }: { locale: AppLocale; onClose: () => void }) {
  const [page, setPage] = useState<'home' | 'about' | 'feedback' | 'sent'>('home');
  const back = () => page === 'home' || page === 'sent' ? onClose() : setPage('home');
  return <AppModal visible transparent nativeAnimation="fade" onRequestClose={back}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={styles.panel} accessibilityViewIsModal>
        {page === 'sent' ? <FeedbackThanks locale={locale} onClose={onClose} /> :
        <ScrollView key={page} keyboardShouldPersistTaps="handled" bounces={false}>
          <View style={styles.header}>
            <Image source={require('../../../../assets/tutorial-guide/library-wave.webp')} contentFit="contain" contentPosition="bottom" style={styles.wave} />
            {page !== 'home' && <Pressable accessibilityRole="button" onPress={back} style={styles.back}><Label>‹ {t('common.back', locale)}</Label></Pressable>}
            {page === 'home' && <Label>{t('settings.chatHelper', locale)}</Label>}
            <Label strong>{t(page === 'home' ? 'settings.chatWelcome' : page === 'about' ? 'settings.chatAbout' : 'settings.chatFeedback', locale)}</Label>
          </View>
          {page === 'home' ? <View style={styles.body}>
            <Pressable testID="chat-about" accessibilityRole="button" style={styles.row} onPress={() => setPage('about')}>
              <Label>☼　{t('settings.chatAbout', locale)}</Label><Label>›</Label>
            </Pressable>
            <Pressable testID="chat-feedback" accessibilityRole="button" style={[styles.row, styles.highlight]} onPress={() => setPage('feedback')}>
              <Label>•••　{t('settings.chatFeedback', locale)}</Label><Label>›</Label>
            </Pressable>
          </View> : page === 'about' ? <View style={styles.answer}><Label>{t('settings.chatAnswer', locale)}</Label></View> : <Feedback locale={locale} onSent={() => setPage('sent')} />}
        </ScrollView>}
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.close', locale)} onPress={onClose} style={styles.close}><Label strong>×</Label></Pressable>
      </View>
    </KeyboardAvoidingView>
  </AppModal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#203F382E', paddingHorizontal: 14 },
  panel: { width: '100%', maxWidth: 410, maxHeight: '84%', borderRadius: 24, overflow: 'hidden', backgroundColor: '#F7FBF7' },
  header: { minHeight: 132, justifyContent: 'center', paddingLeft: 20, paddingRight: '37%', paddingVertical: 15, backgroundColor: '#FFF5DC', gap: 6 },
  receipt: { alignSelf: 'flex-start', borderRadius: 18, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: '#FFDC83' },
  wave: { position: 'absolute', right: 12, bottom: 0, width: '31%', height: 108 },
  title: { fontSize: 21, lineHeight: 28, fontWeight: '700' },
  label: { fontSize: 16, lineHeight: 23, flexShrink: 1 },
  close: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  back: { minHeight: 44, justifyContent: 'center' },
  body: { padding: 12, gap: 8 },
  answer: { padding: 22 },
  row: { minHeight: 52, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 15 },
  highlight: { backgroundColor: '#D9F2E7' },
  fields: { flexDirection: 'row', gap: 8 },
  profile: { gap: 8 },
  wide: { gap: 4 },
  column: { flex: 1, gap: 4 },
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, borderWidth: 1, borderColor: '#B6D6C9', borderRadius: 12, backgroundColor: 'white', padding: 10 },
  options: { flexDirection: 'row', flexWrap: 'wrap' },
  option: { padding: 10, minHeight: 44, borderRadius: 10 },
  list: { maxHeight: 155 },
  searchField: { paddingVertical: 0, gap: 8 },
  searchValue: { flex: 1, paddingVertical: 8 },
  search: { flex: 1, minHeight: 44, padding: 0, color: ink, fontSize: 16 },
  cancel: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, borderColor: '#B6D6C9', borderWidth: 1, borderRadius: 16, backgroundColor: 'white', padding: 8, marginTop: 4 },
  send: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 24, backgroundColor: '#C6F5EC' },
  active: { backgroundColor: '#387263' },
  message: { padding: 10, borderRadius: 12, maxWidth: '88%', alignSelf: 'flex-start', backgroundColor: '#E3F2EB' },
  mine: { alignSelf: 'flex-end', backgroundColor: '#FFF0C9' },
  input: { flex: 1, minHeight: 52, maxHeight: 130, padding: 4, color: ink, fontSize: 16, textAlignVertical: 'top' },
});
