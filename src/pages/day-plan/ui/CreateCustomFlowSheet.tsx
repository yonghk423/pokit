import { useDraftReset } from '@shared/lib/hooks/useDraftReset';
import { useServiceTutorial } from '../../welcome-intro/model/serviceTutorial';
import { ServiceTutorialTarget } from '../../welcome-intro/ui/ServiceTutorialTarget';
import { ServiceTutorialCoach } from '../../welcome-intro/ui/ServiceTutorialCoach';
import { AppModal as Modal } from '@shared/ui/app-modal';
import * as Haptics from 'expo-haptics';
import { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  buildTemplateSetupConfig,
  isSpineBlockScheduleWithinPriorityWindow,
  listCustomFlowTemplateCatalogEntries,
  normalizeCustomFlowDetailConfig,
  resolveSpinePriorityWindow,
  ROUTINE_SUMMARY_MAX,
  type CustomFlowTemplateKey,
} from '@entities/day-plan';
import { RoutineTemplatePreviewBody } from '@pages/goal-detail-settings/ui/RoutineTemplatePreviewBody';
import { RetroFlatColors } from '@shared/config/retroFlat';
import { PrimaryColor } from '@shared/config/theme';
import { useTranslation } from '@shared/lib/i18n/hooks/useTranslation';
import {
  DEFAULT_CUSTOM_FLOW_ACCENT_COLOR,
  DEFAULT_CUSTOM_FLOW_GROUP_KEY,
  DEFAULT_CUSTOM_FLOW_ICON,
  type CustomFlowIconOption,
  type DayMealSlot,
  type DayMealSlotSchedule,
} from '@shared/lib/storage';
import { BrutalConfirmButton } from '@shared/ui/brutal-confirm-button';
import { CustomFlowAppearancePicker } from '@shared/ui/custom-flow-appearance-picker';
import { HanddrawnFrame } from '@shared/ui/handdrawn-frame';
import { IconSymbol } from '@shared/ui/icon-symbol';
import { PaperGrain } from '@shared/ui/paper-grain';
import { UiSurfacePresentationProvider } from '@shared/ui/presentation';
import { ThemedText } from '@shared/ui/themed-text';
import { ThemedTextInput } from '@shared/ui/themed-text-input';
import { CatalogRowSpineTimePanel } from './CatalogRowSpineTimePanel';
import { DayMealSlotTargetChips } from './DayMealSlotTargetChips';

const NAME_MAX = 24;
const PENCIL_LIGHT = '#9BA491';
const PENCIL_DARK = '#A3AE9C';

export type CreateCustomFlowSpineSchedule = {
  startMinutes: number;
  endMinutes: number;
  endsNextCalendarDay?: boolean;
};

/** 루틴 추가 흐름에서 현재 레이아웃에 바로 담기 위한 배치 설정 */
export type CreateCustomFlowPlacement =
  | {
      mode: 'sections';
      initialMealSlot: DayMealSlot;
      mealSlotSchedule: DayMealSlotSchedule;
    }
  | {
      mode: 'spine';
      priorityStart: string;
      priorityEnd: string;
      initialStartMinutes: number;
      initialEndMinutes: number;
      initialEndsNextCalendarDay?: boolean;
    };

type Props = {
  visible: boolean;
  onClose: () => void;
  onCreate: (input: {
    name: string;
    groupKey: string;
    icon: CustomFlowIconOption;
    accentColor: string;
    templateKey: CustomFlowTemplateKey;
    summary?: string;
    templateDataConfig?: unknown;
    /** 시간대 모드 — 담을 구간 */
    mealSlot?: DayMealSlot;
    /** 타임라인 모드 — 시작·종료 */
    schedule?: CreateCustomFlowSpineSchedule;
  }) => void;
  initialGroupKey?: string;
  initialTemplateKey?: CustomFlowTemplateKey;
  /** 루틴 추가(시간대·타임라인)에서 열릴 때만 전달 */
  placement?: CreateCustomFlowPlacement | null;
  isDark: boolean;
  ink: string;
  muted: string;
  line: string;
  surface: string;
};

type SheetStep = 'basics' | 'template';

export function CreateCustomFlowSheet({
  visible,
  onClose,
  onCreate,
  initialGroupKey,
  initialTemplateKey,
  placement = null,
  isDark,
  ink,
  muted,
  line,
  surface,
}: Props) {
  const { t, locale } = useTranslation();
  const insets = useSafeAreaInsets();
  const templateOptions = useMemo(
    () =>
      listCustomFlowTemplateCatalogEntries(locale).map((entry) => ({
        key: entry.key,
        title: entry.label,
        summary: entry.summary,
        icon: entry.icon,
      })),
    [locale],
  );

  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState<CustomFlowIconOption>(DEFAULT_CUSTOM_FLOW_ICON);
  const [step, setStep] = useState<SheetStep>('basics');
  const [selectedTemplateKey, setSelectedTemplateKey] =
    useState<CustomFlowTemplateKey>('checklist');
  const [templateSetupConfig, setTemplateSetupConfig] = useState(() =>
    buildTemplateSetupConfig('checklist'),
  );
  const [summary, setSummary] = useState('');
  const [appearancePickerEpoch, setAppearancePickerEpoch] = useState(0);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [selectedMealSlot, setSelectedMealSlot] = useState<DayMealSlot>('morning');
  const [spineSchedule, setSpineSchedule] = useState<CreateCustomFlowSpineSchedule>({
    startMinutes: 9 * 60,
    endMinutes: 10 * 60,
    endsNextCalendarDay: false,
  });
  const sheetWasVisibleRef = useRef(false);
  const placementRef = useRef(placement);
  useLayoutEffect(() => {
    placementRef.current = placement;
  });

  useDraftReset([visible], () => { if (!visible) setKeyboardInset(0); }, { onMount: false });
  useEffect(() => {
    if (!visible) {
      return;
    }
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardInset(event.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardInset(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      sheetWasVisibleRef.current = false;
      return;
    }
    const justOpened = !sheetWasVisibleRef.current;
    sheetWasVisibleRef.current = true;
    if (!justOpened) return;

    setName('');
    setSelectedIcon(DEFAULT_CUSTOM_FLOW_ICON);
    setStep('basics');
    setSelectedTemplateKey(initialTemplateKey ?? 'checklist');
    setTemplateSetupConfig(buildTemplateSetupConfig(initialTemplateKey ?? 'checklist'));
    setSummary('');
    setAppearancePickerEpoch((n) => n + 1);
    const currentPlacement = placementRef.current;
    if (currentPlacement?.mode === 'sections') {
      setSelectedMealSlot(currentPlacement.initialMealSlot);
    } else if (currentPlacement?.mode === 'spine') {
      setSpineSchedule({
        startMinutes: currentPlacement.initialStartMinutes,
        endMinutes: currentPlacement.initialEndMinutes,
        endsNextCalendarDay: Boolean(currentPlacement.initialEndsNextCalendarDay),
      });
    }
  }, [visible, initialTemplateKey]);

  const spineScheduleValid = useMemo(() => {
    if (placement?.mode !== 'spine') return true;
    const window = resolveSpinePriorityWindow(placement.priorityStart, placement.priorityEnd);
    if (!window) return false;
    return isSpineBlockScheduleWithinPriorityWindow(
      {
        startMinutes: spineSchedule.startMinutes,
        endMinutes: spineSchedule.endMinutes,
        endsNextCalendarDay: Boolean(spineSchedule.endsNextCalendarDay),
      },
      window,
    );
  }, [placement, spineSchedule]);

  const trimmedName = name.trim();
  const placementReady =
    placement == null ||
    placement.mode === 'sections' ||
    (placement.mode === 'spine' && spineScheduleValid);
  const canProceedBasics = trimmedName.length > 0 && placementReady;
  const canCreate = canProceedBasics && selectedTemplateKey.length > 0;

  const inputFaceBg = isDark ? RetroFlatColors.dark.surfaceAlt : '#FFFFFF';
  const pencil = isDark ? PENCIL_DARK : PENCIL_LIGHT;

  const handleCreate = () => {
    if (!canCreate) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onCreate({
      name: trimmedName.trim(),
      groupKey: initialGroupKey?.trim() || DEFAULT_CUSTOM_FLOW_GROUP_KEY,
      icon: selectedIcon,
      accentColor: DEFAULT_CUSTOM_FLOW_ACCENT_COLOR,
      templateKey: selectedTemplateKey,
      summary: summary.trim(),
      templateDataConfig: templateSetupConfig,
      ...(placement?.mode === 'sections' ? { mealSlot: selectedMealSlot } : {}),
      ...(placement?.mode === 'spine'
        ? {
            schedule: {
              startMinutes: spineSchedule.startMinutes,
              endMinutes: spineSchedule.endMinutes,
              ...(spineSchedule.endsNextCalendarDay ? { endsNextCalendarDay: true as const } : {}),
            },
          }
        : {}),
    });
  };

  const handleNextStep = () => {
    if (!canProceedBasics) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setStep('template');
    useServiceTutorial.getState().advance('rhythmForm', 'rhythmTemplate');
  };

  const handleBackStep = () => {
    void Haptics.selectionAsync();
    setStep('basics');
    useServiceTutorial.getState().advance('rhythmTemplate', 'rhythmForm');
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: surface }]}>
        <PaperGrain opacity={0.35} />
        <View style={[styles.header, { paddingTop: 14 }]}>
          <ServiceTutorialTarget steps={['rhythmForm', 'rhythmTemplate']} spotlight={false}>
          <View style={styles.headerLeading}>
            {step === 'template' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.back')}
                onPress={handleBackStep}
                hitSlop={10}
                style={styles.headerBackBtn}>
                <IconSymbol name="chevron.left" size={18} color={ink} />
              </Pressable>
            ) : (
              <View style={styles.headerBackBtn} />
            )}
          </View>
          </ServiceTutorialTarget>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
            hitSlop={10}
            style={styles.headerClose}>
            <IconSymbol name="xmark" size={20} color={muted} />
          </Pressable>
        </View>

        <ServiceTutorialCoach steps={['rhythmForm', 'rhythmTemplate']} onEnd={onClose} onSkipStep={() => { if (useServiceTutorial.getState().step === 'rhythmTemplate') { if (!name.trim()) setName(t('dayPlan.addRoutine')); setStep('template'); } else { onCreate({ name: name.trim() || t('dayPlan.addRoutine'), groupKey: initialGroupKey?.trim() || DEFAULT_CUSTOM_FLOW_GROUP_KEY, icon: selectedIcon, accentColor: DEFAULT_CUSTOM_FLOW_ACCENT_COLOR, templateKey: selectedTemplateKey || 'memo', summary: summary.trim(), templateDataConfig: templateSetupConfig }); onClose(); } }} />
        <ServiceTutorialTarget steps={['rhythmForm', 'rhythmTemplate']} spotlight={false} style={{ flex: 1 }}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            keyboardInset > 0 && { paddingBottom: keyboardInset + 24 },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}>
          {step === 'basics' ? (
            <View style={styles.basicsFace}>
              <View style={styles.sectionInner}>
                <ThemedText style={[styles.fieldLabel, { color: ink }]}>{t('createFlow.nameLabel')}</ThemedText>
                <ServiceTutorialTarget steps={!name.trim() ? ['rhythmForm'] : []}><View style={[styles.inputShell, { backgroundColor: inputFaceBg }]}>
                  <PaperGrain opacity={0.22} />
                  <HanddrawnFrame color={pencil} />
                  <ThemedTextInput
                    value={name}
                    onChangeText={(v) => setName(v.slice(0, NAME_MAX))}
                    accessibilityLabel={t('createFlow.nameLabel')}
                    placeholder={t('appearance.namePlaceholder')}
                    placeholderTextColor={isDark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.28)'}
                    maxLength={NAME_MAX}
                    returnKeyType="done"
                    multiline={false}
                    style={[styles.input, { color: ink }]}
                  />
                </View></ServiceTutorialTarget>
              </View>

              <View style={[styles.sectionInner, styles.sectionInnerFollow]}>
                <CustomFlowAppearancePicker
                  key={`create-appearance-${appearancePickerEpoch}`}
                  icon={selectedIcon}
                  onChangeIcon={setSelectedIcon}
                  previewLabel={trimmedName}
                  hint=""
                  isDark={isDark}
                  ink={ink}
                  muted={muted}
                  line={line}
                />
              </View>

              {placement?.mode === 'sections' ? (
                <View style={[styles.sectionInner, styles.sectionInnerFollow]}>
                  <DayMealSlotTargetChips
                    selectedSlot={selectedMealSlot}
                    schedule={placement.mealSlotSchedule}
                    isDark={isDark}
                    ink={ink}
                    muted={muted}
                    line={line}
                    onSelectSlot={setSelectedMealSlot}
                  />
                </View>
              ) : null}

              {placement?.mode === 'spine' ? (
                <View style={[styles.sectionInner, styles.sectionInnerFollow]}>
                  <ThemedText style={[styles.fieldLabel, { color: ink }]}>{t('createFlow.timelineTime')}</ThemedText>
                  <ThemedText style={[styles.fieldHint, { color: muted }]}>
                    {t('createFlow.timelineTimeHint')}
                  </ThemedText>
                  <CatalogRowSpineTimePanel
                    startMinutes={spineSchedule.startMinutes}
                    endMinutes={spineSchedule.endMinutes}
                    endsNextCalendarDay={Boolean(spineSchedule.endsNextCalendarDay)}
                    ink={ink}
                    muted={muted}
                    line={line}
                    isDark={isDark}
                    priorityStart={placement.priorityStart}
                    priorityEnd={placement.priorityEnd}
                    onScheduleChange={(startMinutes, endMinutes, endsNextCalendarDay) =>
                      setSpineSchedule({
                        startMinutes,
                        endMinutes,
                        endsNextCalendarDay,
                      })
                    }
                    contentInsetLeft={0}
                  />
                  {!spineScheduleValid ? (
                    <ThemedText style={[styles.fieldHint, { color: muted, marginTop: 8 }]}>
                      {t('createFlow.outsideWindow')}
                    </ThemedText>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : (
            <>
              <View style={styles.namePreviewNote}>
                <ThemedText style={[styles.fieldHint, { color: muted }]}>
                  {t('createFlow.newRoutineTag')}
                </ThemedText>
                <ThemedText style={[styles.routineNamePreview, { color: ink }]}>
                  {trimmedName}
                </ThemedText>
              </View>

              <View style={styles.summaryField}>
                <ThemedText style={[styles.summaryLabel, { color: muted }]}>
                  {t('createFlow.summary')}
                </ThemedText>
                <ThemedTextInput
                  value={summary}
                  onChangeText={setSummary}
                  placeholder={t('createFlow.summaryPlaceholder')}
                  placeholderTextColor={isDark ? 'rgba(255,255,255,0.34)' : 'rgba(0,0,0,0.32)'}
                  accessibilityLabel={t('createFlow.summary')}
                  style={[
                    styles.summaryInputNote,
                    { color: ink, borderBottomColor: line },
                  ]}
                  maxLength={ROUTINE_SUMMARY_MAX}
                  multiline
                  textAlignVertical="top"
                />
              </View>

              <View style={styles.templateSection}>
                <ThemedText style={[styles.setupSectionTitle, { color: ink }]}>
                  {t('createFlow.templatePick')}
                </ThemedText>
                <ThemedText style={[styles.setupSectionHint, { color: muted }]}>
                  {t('createFlow.templatePickHint')}
                </ThemedText>
                <View style={styles.templateList}>
                {templateOptions.map((opt) => {
                  const selected = selectedTemplateKey === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={opt.title}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setSelectedTemplateKey(opt.key);
                        setTemplateSetupConfig(buildTemplateSetupConfig(opt.key));
                      }}
                      style={({ pressed }) => [
                        styles.templateRow,
                        {
                          borderLeftColor: selected ? ink : 'transparent',
                          backgroundColor: selected
                            ? isDark
                              ? 'rgba(168, 218, 220, 0.18)'
                              : 'rgba(168, 218, 220, 0.32)'
                            : 'transparent',
                        },
                        pressed && { opacity: 0.7 },
                      ]}>
                      <IconSymbol name={opt.icon} size={17} color={ink} />
                      <View style={styles.templateCardText}>
                        <ThemedText
                          style={[
                            styles.templateTitle,
                            { color: ink },
                            selected && styles.templateTitleSelected,
                          ]}>
                          {opt.title}
                        </ThemedText>
                        <ThemedText style={[styles.templateDesc, { color: muted }]}>
                          {opt.summary}
                        </ThemedText>
                      </View>
                      {selected ? (
                        <ThemedText style={[styles.templateSelectMark, { color: ink }]}>
                          ✓
                        </ThemedText>
                      ) : (
                        <View style={styles.templateSelectMarkSpacer} />
                      )}
                    </Pressable>
                  );
                })}
                </View>
              </View>

              <View style={[styles.setupSection, { borderTopColor: line }]}>
                <ThemedText style={[styles.setupSectionTitle, { color: ink }]}>
                  {t('createFlow.detailSetup')}
                </ThemedText>
                <ThemedText style={[styles.setupSectionHint, { color: muted }]}>
                  {t('createFlow.detailSetupHint')}
                </ThemedText>
                <UiSurfacePresentationProvider value="note">
                  <RoutineTemplatePreviewBody
                    templateKey={selectedTemplateKey}
                    config={templateSetupConfig}
                    onChange={(next) => {
                      setTemplateSetupConfig(
                        normalizeCustomFlowDetailConfig(selectedTemplateKey, next),
                      );
                    }}
                    previewMode
                    theme={{
                      ink,
                      muted,
                      line,
                      surface: 'transparent',
                      accent: PrimaryColor.rgb,
                    }}
                  />
                </UiSurfacePresentationProvider>
              </View>

              <ThemedText style={[styles.templateNote, { color: muted }]}>
                {t('createFlow.templateWarning')}
              </ThemedText>
            </>
          )}
        </ScrollView>
        </ServiceTutorialTarget>

        <ServiceTutorialTarget steps={['rhythmForm', 'rhythmTemplate']} spotlight={false}>
        <View
          style={[
            styles.footer,
            {
              paddingBottom:
                keyboardInset > 0 ? keyboardInset + 12 : Math.max(insets.bottom, 12),
            },
          ]}>
          {step === 'basics' ? (
            <ServiceTutorialTarget steps={canProceedBasics ? ['rhythmForm'] : []}><BrutalConfirmButton
              label={t('common.next')}
              accessibilityLabel={t('common.next')}
              align="stretch"
              disabled={!canProceedBasics}
              onPress={handleNextStep}
            /></ServiceTutorialTarget>
          ) : (
            <ServiceTutorialTarget steps={canCreate ? ['rhythmTemplate'] : []}><BrutalConfirmButton
              label={t('createFlow.create')}
              accessibilityLabel={t('createFlow.create')}
              align="stretch"
              disabled={!canCreate}
              onPress={handleCreate}
            /></ServiceTutorialTarget>
          )}
        </View>
        </ServiceTutorialTarget>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  headerLeading: {
    width: 28,
  },
  headerBackBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerClose: {
    marginRight: 4,
    padding: 4,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 12,
    overflow: 'visible',
  },
  basicsFace: {
    borderRadius: 0,
    overflow: 'hidden',
  },
  sectionInner: {
    padding: 14,
    gap: 10,
  },
  sectionInnerFollow: {},
  fieldLabel: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  fieldHint: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    marginTop: -4,
  },
  inputShell: {
    position: 'relative',
    overflow: 'hidden',
  },
  input: {
    borderWidth: 0,
    borderRadius: 0,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
    paddingVertical: 0,
    zIndex: 1,
    ...(Platform.OS === 'android'
      ? { textAlignVertical: 'center' as const, includeFontPadding: false }
      : {}),
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  routineNamePreview: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  namePreviewNote: {
    gap: 4,
    paddingVertical: 2,
  },
  summaryField: {
    gap: 6,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  summaryInput: {
    minHeight: 88,
    borderWidth: 2,
    borderRadius: 0,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500',
  },
  summaryInputNote: {
    minHeight: 48,
    paddingHorizontal: 2,
    paddingTop: 8,
    paddingBottom: 10,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: -0.1,
    borderBottomWidth: 1,
  },
  templateList: {
    gap: 4,
  },
  templateSection: {
    gap: 8,
    marginTop: 8,
  },
  setupSection: {
    gap: 8,
    marginTop: 4,
    paddingTop: 14,
    borderTopWidth: 1.5,
  },
  setupSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  setupSectionHint: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    marginBottom: 2,
  },
  templateCard: {
    borderWidth: 2,
    padding: 14,
    gap: 10,
  },
  templateRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 11,
    paddingRight: 10,
    paddingLeft: 10,
    borderLeftWidth: 2,
  },
  templateCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  templateIconBox: {
    width: 34,
    height: 34,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateCardText: {
    flex: 1,
    gap: 3,
  },
  templateTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  templateTitleSelected: {
    textDecorationLine: 'underline',
  },
  templateDesc: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  templateSelectMark: {
    fontSize: 15,
    fontWeight: '700',
    minWidth: 16,
    textAlign: 'right',
    marginTop: 1,
  },
  templateSelectMarkSpacer: {
    width: 16,
    marginTop: 1,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  templateNote: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
    paddingHorizontal: 2,
  },
});
