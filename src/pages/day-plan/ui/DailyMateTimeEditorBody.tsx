import { useDraftReset } from '@shared/lib/hooks/useDraftReset';
import { ComicEndDateChoice } from './HeroEndDateChoice';
import { ComicRhythmTimeLayout } from './HeroMateTimeLayout';
import { AppAlert as Alert } from '@shared/lib/app-alert';
import { PaperGrain } from '@shared/ui/paper-grain';
import { HanddrawnFrame } from '@shared/ui/handdrawn-frame';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useLayoutEffect, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { addDaysToLocalDateKey, parseHHmmToMinutes } from '@entities/day-plan';
import {
  RetroFlatColors,
  cityPopFont,
} from '@shared/config/retroFlat';
import { BrutalConfirmButton } from '@shared/ui/brutal-confirm-button';
import { CityPopCardShell } from '@shared/ui/city-pop-card-shell';
import { NativeHhmmWheelPicker } from '@shared/ui/native-hhmm-wheel-picker';
import { ScrapTapeLabel } from '@shared/ui/scrap-tape-label';
import { SmoothSegmentedControl } from '@shared/ui/smooth-segmented-control';
import { ThemedText } from '@shared/ui/themed-text';
import {
  DAY_BALANCE_SOFT_SHADOW_OFFSET,
  DayBalanceOcean,
  DayCycleDial,
  SnappedTimePickerField,
  dayBalanceSegmentPalette,
  dayBalanceSoftShadow,
  dayBalanceTimeFieldPalette,
} from '@widgets/daily-mate-time-field';

import { useMeasuredAccordion } from '@shared/lib/hooks';
import {
  formatDateKeyCompact,
  formatHhmmClock,
  splitDateKeyCompact,
  useTranslation,
} from '@shared/lib/i18n';
import { dailyRhythmOnboardingAssets } from '../lib/dailyMateOnboardingAssets';
import { endsOnNextCalendarDay, isInvalidSameDayEnd, isOvernightHhmmRange } from '../lib/dayPlanEditorShared';
import type { DayPlanPalette } from '../lib/dayPlanPalette';

type PickerTarget = 'start' | 'end' | null;

const HERO_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const HERO_RISE_PX = 10;
const HERO_FADE_MS = 560;
const BREATHE_MS = 2600;

/** opacity + 살짝 상승 — entering layout 애니보다 부드럽게 */
function SmoothFadeRise({
  delayMs,
  style,
  children,
}: {
  delayMs: number;
  style?: object;
  children: ReactNode;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    progress.value = withDelay(
      delayMs,
      withTiming(1, { duration: HERO_FADE_MS, easing: HERO_EASE }),
    );
  }, [delayMs, progress]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * HERO_RISE_PX }],
  }));

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

/** 등장 후 계속 — 아주 약한 opacity·상하 호흡 (스케일 바운스 없음) */
function SoftBreathe({
  delayMs = 0,
  amplitudePx = 2.5,
  opacityMin = 0.82,
  style,
  children,
}: {
  delayMs?: number;
  amplitudePx?: number;
  opacityMin?: number;
  style?: object;
  children: ReactNode;
}) {
  const wave = useSharedValue(0);

  useEffect(() => {
    wave.value = 0;
    wave.value = withDelay(
      delayMs,
      withRepeat(
        withTiming(1, { duration: BREATHE_MS, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
  }, [delayMs, wave]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacityMin + wave.value * (1 - opacityMin),
    transform: [{ translateY: -wave.value * amplitudePx }],
  }));

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

/** 편집을 마친 순간 요약을 도장처럼 짧게 강조해 최종 확인을 유도한다. */
function FinalReviewCue({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  const scale = useSharedValue(1);
  const lift = useSharedValue(0);
  const tilt = useSharedValue(0);

  useEffect(() => {
    if (!active) return;

    scale.value = 0.96;
    lift.value = 8;
    tilt.value = -1.2;
    scale.value = withSequence(
      withTiming(1.035, { duration: 180, easing: HERO_EASE }),
      withTiming(0.99, { duration: 100, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) }),
    );
    lift.value = withTiming(0, { duration: 220, easing: HERO_EASE });
    tilt.value = withSequence(
      withTiming(0.8, { duration: 150, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 190, easing: Easing.out(Easing.quad) }),
    );
  }, [active, lift, scale, tilt]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: lift.value },
      { scale: scale.value },
      { rotate: `${tilt.value}deg` },
    ],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
}

/** 온보딩 히어로 카피 — 킥커 → 제목 단어 → 서브 등장 후, 제목·서브는 부드럽게 루프 */
function OnboardingHeroCopy({
  kickerWords,
  title,
  subtitle,
  titleColor,
  mutedColor,
}: {
  kickerWords: readonly string[];
  title: string;
  subtitle: string;
  titleColor: string;
  mutedColor: string;
}) {
  const titleParts = useMemo(() => {
    const tokens = title.trim().split(/\s+/).filter(Boolean);
    return tokens.length > 0 ? tokens : [title];
  }, [title]);

  const kickerStart = 40;
  const kickerStep = 70;
  const titleStart = kickerStart + kickerWords.length * kickerStep + 40;
  const titleStep = 85;
  const subtitleDelay = titleStart + titleParts.length * titleStep + 80;
  const titleBreatheDelay = titleStart + Math.max(0, titleParts.length - 1) * titleStep + HERO_FADE_MS;
  const subtitleBreatheDelay = subtitleDelay + HERO_FADE_MS;

  return (
    <View style={styles.onboardHeroCopy}>
      <View style={styles.kickerRow}>
        {kickerWords.map((word, i) => (
          <SmoothFadeRise key={`${word}-${i}`} delayMs={kickerStart + i * kickerStep}>
            <ThemedText
              style={[styles.kickerWord, { color: mutedColor }, cityPopFont('700')]}
              lightColor={mutedColor}
              darkColor={mutedColor}>
              {word}
            </ThemedText>
          </SmoothFadeRise>
        ))}
      </View>

      <SoftBreathe delayMs={titleBreatheDelay} amplitudePx={2.5} opacityMin={0.84}>
        <View
          style={styles.onboardTitleWrap}
          accessible
          accessibilityRole="header"
          accessibilityLabel={title}>
          <View style={styles.onboardTitleRow} accessibilityElementsHidden>
            {titleParts.map((part, i) => (
              <SmoothFadeRise key={`${part}-${i}`} delayMs={titleStart + i * titleStep}>
                <ThemedText
                  style={[styles.onboardTitle, { color: titleColor }, cityPopFont('800')]}
                  lightColor={titleColor}
                  darkColor={titleColor}>
                  {part}
                  {i < titleParts.length - 1 ? ' ' : ''}
                </ThemedText>
              </SmoothFadeRise>
            ))}
          </View>
        </View>
      </SoftBreathe>

      <SoftBreathe delayMs={subtitleBreatheDelay} amplitudePx={2} opacityMin={0.8}>
        <SmoothFadeRise delayMs={subtitleDelay}>
          <ThemedText
            style={[styles.onboardSubtitle, { color: titleColor }, cityPopFont('800')]}
            lightColor={titleColor}
            darkColor={titleColor}>
            {subtitle}
          </ThemedText>
        </SmoothFadeRise>
      </SoftBreathe>
    </View>
  );
}

function initialEndDateTargetFromRange(rangeLo?: string, rangeHi?: string): 'today' | 'nextDay' {
  if (rangeLo && rangeHi && rangeHi > rangeLo) return 'nextDay';
  return 'today';
}

function SolidShadowFace({
  borderColor: _borderColor,
  shadowColor,
  backgroundColor,
  style,
  shellStyle,
  children,
  shadowSize = DAY_BALANCE_SOFT_SHADOW_OFFSET,
}: {
  /** @deprecated 외곽선 없음 — API 호환용 */
  borderColor?: string;
  shadowColor: string;
  backgroundColor: string;
  style?: object;
  shellStyle?: object;
  children: ReactNode;
  shadowSize?: number;
}) {
  return (
    <View
      style={[
        styles.shadowShell,
        { marginRight: shadowSize, marginBottom: shadowSize },
        shellStyle,
      ]}>
      <View
        pointerEvents="none"
        style={[
          styles.shadowBlock,
          {
            backgroundColor: shadowColor,
            transform: [{ translateX: shadowSize }, { translateY: shadowSize }],
          },
        ]}
      />
      <View style={[styles.shadowFace, { backgroundColor }, style]}><PaperGrain />{children}<HanddrawnFrame color="rgba(35,35,35,0.45)" /></View>
    </View>
  );
}

function OnboardingTimeRow({
  label,
  hint,
  valueHhmm,
  onChangeHhmm,
  expanded,
  onToggleExpand,
  isDark,
  thumb,
  dateParts,
  mapMidnightToEndOfDay,
  role,
}: {
  label: string;
  hint: string;
  valueHhmm: string;
  onChangeHhmm: (next: string) => void;
  expanded: boolean;
  onToggleExpand: () => void;
  isDark: boolean;
  thumb: ImageSourcePropType;
  dateParts: { month: string; day: string } | null;
  mapMidnightToEndOfDay?: boolean;
  role: 'start' | 'end';
}) {
  const { t, locale } = useTranslation();
  const ink = isDark ? RetroFlatColors.dark : RetroFlatColors.light;
  const ocean = dayBalanceTimeFieldPalette(isDark, role);
  const dateCaption =
    dateParts != null ? `${dateParts.month} ${dateParts.day}`.replace(/\s+/g, ' ').trim() : null;
  const accordion = useMeasuredAccordion(expanded);
  const pillBg = ocean.pillBg;
  const pillFg = ocean.pillInk;

  return (
    <View style={[styles.onboardTimeBlock, {
      backgroundColor: isDark ? ink.surfaceAlt : role === 'start' ? DayBalanceOcean.skyWash : DayBalanceOcean.amberWash,
      borderLeftColor: isDark ? DayBalanceOcean.sky : role === 'start' ? DayBalanceOcean.sky : '#A6A29B',
    }]} >
      <PaperGrain opacity={0.24} />
      <Pressable
        onPress={() => {
          void Haptics.selectionAsync();
          onToggleExpand();
        }}
        style={({ pressed }) => [
          styles.onboardTimeRow,
          pressed && { transform: [{ translateY: 1 }] },
        ]}>
        <Image source={thumb} style={styles.thumbFace} contentFit="contain" useAppleWebpCodec={false} cachePolicy="memory-disk" transition={0} />

        <View style={styles.onboardTimeCopy}>
          <ThemedText
            style={[styles.onboardTimeLabel, { color: ocean.label }, cityPopFont('800')]}
            lightColor={ocean.label}
            darkColor={ocean.label}>
            {label}
          </ThemedText>
          <ThemedText
            style={[styles.onboardTimeHint, { color: ocean.hint }, cityPopFont('700')]}
            lightColor={ocean.hint}
            darkColor={ocean.hint}
            numberOfLines={2}>
            {hint}
          </ThemedText>
        </View>

        <View style={styles.onboardTimeRight}>
          {dateCaption ? (
            <ThemedText
              style={[styles.dateInline, { color: ocean.date }, cityPopFont('700')]}
              lightColor={ocean.date}
              darkColor={ocean.date}
              numberOfLines={1}>
              {dateCaption}
            </ThemedText>
          ) : null}
          <SolidShadowFace
            borderColor={ocean.border}
            shadowColor={ocean.shadow}
            backgroundColor={pillBg}
            shadowSize={expanded ? 0 : DAY_BALANCE_SOFT_SHADOW_OFFSET}
            style={styles.timePillFace}>
            <ThemedText
              style={[styles.timePillText, { color: pillFg }, cityPopFont('800')]}
              lightColor={pillFg}
              darkColor={pillFg}>
              {formatHhmmClock(valueHhmm, locale)}
            </ThemedText>
          </SolidShadowFace>
        </View>
      </Pressable>

      {accordion.mounted ? (
        <Animated.View style={[styles.inputBlockPanel, accordion.panelStyle]}>
          <View
            style={styles.inputBlock}
            onLayout={(e) => accordion.onContentLayout(e.nativeEvent.layout.height)}>
            <NativeHhmmWheelPicker
              valueHhmm={valueHhmm}
              onChangeHhmm={onChangeHhmm}
              mapMidnightToEndOfDay={mapMidnightToEndOfDay}
              minuteInterval={1}
              isDark={isDark}
              textColor={ocean.pillInk}
              accessibilityLabelPrefix={label}
              ink={ocean.pillInk}
              muted={ocean.hint}
              line={ocean.border}
              surface={pillBg}
            />
            <BrutalConfirmButton
              accessibilityLabel={t('dayPlan.timeConfirmA11y', { label })}
              onPress={() => {
                void Haptics.selectionAsync();
                onToggleExpand();
              }}
            />
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

export type DailyRhythmTimeEditorVariant = 'onboarding' | 'settings';

export type DailyRhythmTimeEditorBodyProps = {
  c: DayPlanPalette;
  isDark: boolean;
  seedStart: string;
  seedEnd: string;
  seedKey: number;
  variant: DailyRhythmTimeEditorVariant;
  /** 온보딩 히어로·슬라이드쇼 숨김 — 다이얼+시간 행만 (오늘 탭 시간 시트 등) */
  hideOnboardingHero?: boolean;
  primaryLabel: string;
  /** 화면 검증 통과 후에만 호출. endDateTarget은 당일/다음 날 선택 */
  onPrimaryPress: (
    startHhmm: string,
    endHhmm: string,
    endDateTarget: 'today' | 'nextDay',
  ) => void;
  secondaryLabel?: string;
  onSecondaryPress?: () => void;
  currentSpansMultiDay?: boolean;
  endDateChoiceTodayLabel?: string;
  endDateChoiceNextDayLabel?: string;
  priorityPlanRangeLo?: string;
  priorityPlanRangeHi?: string;
  footerSlot?: ReactNode;
};

export function DailyRhythmTimeEditorBody({
  c,
  isDark,
  seedStart,
  seedEnd,
  seedKey,
  variant,
  hideOnboardingHero = false,
  primaryLabel,
  onPrimaryPress,
  secondaryLabel,
  onSecondaryPress,
  currentSpansMultiDay: _currentSpansMultiDay = false,
  endDateChoiceTodayLabel,
  endDateChoiceNextDayLabel,
  priorityPlanRangeLo,
  priorityPlanRangeHi,
  footerSlot,
}: DailyRhythmTimeEditorBodyProps) {
  const { t, locale } = useTranslation();
  const resolvedEndDateTodayLabel = endDateChoiceTodayLabel ?? t('dayRhythm.today');
  const resolvedEndDateNextDayLabel = endDateChoiceNextDayLabel ?? t('dayRhythm.nextDay');
  const [startHhmm, setStartHhmm] = useState(seedStart);
  const [endHhmm, setEndHhmm] = useState(seedEnd);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [endDateTarget, setEndDateTarget] = useState<'today' | 'nextDay'>(() =>
    initialEndDateTargetFromRange(priorityPlanRangeLo, priorityPlanRangeHi),
  );
  const endDateTargetRef = useRef<'today' | 'nextDay'>(
    initialEndDateTargetFromRange(priorityPlanRangeLo, priorityPlanRangeHi),
  );

  const ink = isDark ? RetroFlatColors.dark : RetroFlatColors.light;
  const isOnboarding = variant === 'onboarding';
  const showOnboardingHero = isOnboarding && !hideOnboardingHero;
  const shadowInk = dayBalanceSoftShadow(isDark);
  const endDateSegmentColors = isOnboarding
    ? { ...dayBalanceSegmentPalette(false), selectedFill: '#F1E8D5', selectedInk: '#202020', unselectedInk: '#666666' }
    : dayBalanceSegmentPalette(isDark);

  useDraftReset([seedKey, seedStart, seedEnd], () => {
    setStartHhmm(seedStart);
    setEndHhmm(seedEnd);
    setPickerTarget(null);
  }, { onMount: false });

  useDraftReset([seedKey], () => {
    // 화면이 다시 열릴 때만 구간에 맞춘다. 편집 중 스토어 날짜가 바뀌어도
    // 당일/다음 날 선택을 덮어쓰지 않는다.
    const initial = initialEndDateTargetFromRange(priorityPlanRangeLo, priorityPlanRangeHi);
    setEndDateTarget(initial);
  }, { onMount: false });
  useLayoutEffect(() => { endDateTargetRef.current = endDateTarget; }, [endDateTarget]);

  const applyEndDateTarget = useCallback((target: 'today' | 'nextDay') => {
    endDateTargetRef.current = target;
    setEndDateTarget(target);
  }, []);

  /** 편집 중에는 로컬만 갱신 — 스토어/자동시작 검증은 하단 확인 시에만 */
  const setStartHhmmLocal = useCallback((nextStart: string) => {
    setStartHhmm(nextStart);
  }, []);

  const setEndHhmmLocal = useCallback((nextEnd: string) => {
    setEndHhmm(nextEnd);
  }, []);

  /** 다이얼 onChange — 인라인 람다는 드래그 중 제스처 재생성·크래시 유발 가능 */
  const onDialChange = useCallback((nextStart: string, nextEnd: string, endNextDay: boolean) => {
    setStartHhmm(nextStart);
    setEndHhmm(nextEnd);
    applyEndDateTarget(endNextDay ? 'nextDay' : 'today');
  }, [applyEndDateTarget]);

  const [dialDragging, setDialDragging] = useState(false);
  const onDialInteractionChange = useCallback((active: boolean) => {
    setDialDragging(active);
  }, []);

  const validateAndPrimary = useCallback(() => {
    const ps = parseHHmmToMinutes(startHhmm);
    const pe = parseHHmmToMinutes(endHhmm);
    if (ps === null || pe === null) {
      Alert.alert(t('alert.timeCheck.title'), t('alert.timeCheck.pickStartEnd'));
      return;
    }
    // 당일 + 자정(24:00/00:00) 또는 시작 이후가 아니면 통과 금지
    // (이전에는 24:00이 수치상 통과한 뒤 표시만 다음 날로 바뀌어 혼란을 줌)
    if (endDateTarget === 'today' && isInvalidSameDayEnd(startHhmm, endHhmm)) {
      Alert.alert(
        t('alert.timeRange.title'),
        pe === 24 * 60 || pe === 0
          ? t('alert.timeRange.sameDayMidnightNeedsNextDay')
          : t('alert.timeRange.sameDayEndAfterStart'),
      );
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // 스토어 반영·화면 이동은 호출측 onPrimaryPress에서 — 검증 실패 시 이 화면에 남음
    onPrimaryPress(startHhmm, endHhmm, endDateTarget);
  }, [endDateTarget, endHhmm, onPrimaryPress, startHhmm, t]);

  const startDateKey = priorityPlanRangeLo;
  const endDateKey = useMemo(() => {
    if (!priorityPlanRangeLo) return undefined;
    return endDateTarget === 'nextDay'
      ? addDaysToLocalDateKey(priorityPlanRangeLo, 1)
      : priorityPlanRangeLo;
  }, [endDateTarget, priorityPlanRangeLo]);

  const startDateParts = startDateKey ? splitDateKeyCompact(startDateKey, locale) : null;
  const endDateParts = endDateKey ? splitDateKeyCompact(endDateKey, locale) : null;

  const endDateTodayInvalid =
    endDateTarget === 'today' && isInvalidSameDayEnd(startHhmm, endHhmm);

  const endDateSegmentControl = isOnboarding ? (
    <ComicEndDateChoice
      value={endDateTarget}
      onChange={applyEndDateTarget}
      options={[
        { value: 'today', label: resolvedEndDateTodayLabel, accessibilityLabel: t('dayRhythm.setTodayA11y') },
        { value: 'nextDay', label: resolvedEndDateNextDayLabel, accessibilityLabel: t('dayRhythm.setNextDayA11y') },
      ]}
    />
  ) : (
    <SmoothSegmentedControl
      options={[
        {
          value: 'today',
          label: resolvedEndDateTodayLabel,
          accessibilityLabel: t('dayRhythm.setTodayA11y'),
        },
        {
          value: 'nextDay',
          label: resolvedEndDateNextDayLabel,
          accessibilityLabel: t('dayRhythm.setNextDayA11y'),
        },
      ]}
      value={endDateTarget}
      onChange={(next) => applyEndDateTarget(next)}
      selectedFill={endDateSegmentColors.selectedFill}
      trackFill={endDateSegmentColors.trackFill}
      selectedInk={endDateSegmentColors.selectedInk}
      unselectedInk={endDateSegmentColors.unselectedInk}
      shadowColor={endDateSegmentColors.shadow}
      minHeight={44}
    />
  );

  const rangeSummaryParts = useMemo(() => {
    const startLabel = formatHhmmClock(startHhmm, locale);
    const endLabel = formatHhmmClock(endHhmm, locale);
    if (!priorityPlanRangeLo) {
      return {
        left: startLabel,
        right: endDateTarget === 'nextDay' ? `${endLabel}${t('dayRhythm.nextDaySuffix')}` : endLabel,
      };
    }
    const startDate = formatDateKeyCompact(priorityPlanRangeLo, locale);
    const endDate =
      endDateTarget === 'nextDay'
        ? formatDateKeyCompact(addDaysToLocalDateKey(priorityPlanRangeLo, 1), locale)
        : startDate;
    if (endDate === startDate) {
      return { left: `${startDate}\n${startLabel}`, right: endLabel };
    }
    return { left: `${startDate}\n${startLabel}`, right: `${endDate}\n${endLabel}` };
  }, [endDateTarget, endHhmm, locale, priorityPlanRangeLo, startHhmm, t]);

  const timePickerPaletteStart = useMemo(() => {
    const ocean = dayBalanceTimeFieldPalette(isDark, 'start');
    return {
      onSurface: ocean.pillInk,
      onVariant: ocean.hint,
      border: ocean.border,
      containerLowest: ocean.pillBg,
      shadow: ocean.shadow,
      dateCaption: ocean.date,
    };
  }, [isDark]);

  const timePickerPaletteEnd = useMemo(() => {
    const ocean = dayBalanceTimeFieldPalette(isDark, 'end');
    return {
      onSurface: ocean.pillInk,
      onVariant: ocean.hint,
      border: ocean.border,
      containerLowest: ocean.pillBg,
      shadow: ocean.shadow,
      dateCaption: ocean.date,
    };
  }, [isDark]);

  const settingsTimeCard = (
    <CityPopCardShell
      isDark={isDark}
      faceColor={isDark ? ink.surfaceAlt : ink.bg}
      contentStyle={styles.settingsCard}>
      <SnappedTimePickerField
        label={t('dayRhythm.dayStart')}
        hint={t('dayRhythm.dayStartHint')}
        valueHhmm={startHhmm}
        onChangeHhmm={setStartHhmmLocal}
        expanded={pickerTarget === 'start'}
        onToggleExpand={() => setPickerTarget((t) => (t === 'start' ? null : 'start'))}
        isDark={isDark}
        palette={timePickerPaletteStart}
        snapStepMinutes={1}
        dateCaption={startDateKey ? formatDateKeyCompact(startDateKey, locale) : undefined}
      />
      <View style={[styles.divider, { backgroundColor: DayBalanceOcean.sky }]} />
      <SnappedTimePickerField
        label={t('dayRhythm.dayEnd')}
        hint={t('dayRhythm.dayEndHint')}
        valueHhmm={endHhmm}
        onChangeHhmm={setEndHhmmLocal}
        expanded={pickerTarget === 'end'}
        onToggleExpand={() => setPickerTarget((t) => (t === 'end' ? null : 'end'))}
        isDark={isDark}
        palette={timePickerPaletteEnd}
        snapStepMinutes={1}
        mapMidnightToEndOfDay
        dateCaption={endDateKey ? formatDateKeyCompact(endDateKey, locale) : undefined}
      />
      <View style={styles.endDateChoiceInline}>
        <ThemedText
          style={[styles.endDateChoiceQuestion, { color: c.onVariant }]}
          lightColor={c.onVariant}
          darkColor={c.onVariant}>
          {t('dayRhythm.endDateQuestion')}
        </ThemedText>
        <View style={styles.endDateChoiceBtnRow}>{endDateSegmentControl}</View>
        {endDateTodayInvalid ? (
          <ThemedText style={[styles.endDateChoiceHint, { color: c.onVariant }]}>
            {parseHHmmToMinutes(endHhmm) === 24 * 60 || parseHHmmToMinutes(endHhmm) === 0
              ? t('dayRhythm.endDateMidnightHint')
              : t('dayRhythm.endDateInvalidHint', {
                end: formatHhmmClock(endHhmm, locale),
                start: formatHhmmClock(startHhmm, locale),
              })}
          </ThemedText>
        ) : isOvernightHhmmRange(startHhmm, endHhmm) && endDateTarget === 'nextDay' ? (
          <ThemedText style={[styles.endDateChoiceHint, { color: c.onVariant }]}>
            {t('dayRhythm.overnightHint')}
          </ThemedText>
        ) : endsOnNextCalendarDay(startHhmm, endHhmm) && endDateTarget === 'nextDay' ? (
          <ThemedText style={[styles.endDateChoiceHint, { color: c.onVariant }]}>
            {t('dayRhythm.midnightNextDayHint')}
          </ThemedText>
        ) : null}
      </View>
    </CityPopCardShell>
  );

  if (isOnboarding) return <ComicRhythmTimeLayout
    start={startHhmm} end={endHhmm} nextDay={endDateTarget === 'nextDay'} onChange={onDialChange}
    dateLabel={startDateKey ? formatDateKeyCompact(startDateKey, locale) : undefined}
    endDateControls={endDateSegmentControl}
    endDateHint={endDateTodayInvalid ? t('dayRhythm.endDateInvalidHint', { end: formatHhmmClock(endHhmm, locale), start: formatHhmmClock(startHhmm, locale) }) : undefined}
    onPrimary={validateAndPrimary} primaryLabel={t('comicRhythm.start')} secondaryLabel={secondaryLabel} onSecondary={onSecondaryPress} footer={footerSlot}
  />;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[
        styles.scrollContent,
        isOnboarding && styles.scrollContentOnboarding,
        variant === 'settings' && styles.scrollContentSettings,
      ]}
      showsVerticalScrollIndicator={false}
      bounces={isOnboarding}
      alwaysBounceVertical={false}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={!dialDragging}>
      <View style={[styles.topBlock, isOnboarding && styles.topBlockOnboarding]}>
        {showOnboardingHero ? (
          <View style={styles.onboardHeroCompact}>
            <OnboardingHeroCopy
              kickerWords={[
                t('dayRhythm.heroWord1'),
                t('dayRhythm.heroWord2'),
                t('dayRhythm.heroWord3'),
              ]}
              title={t('dayRhythm.onboardTitle')}
              subtitle={t('dayRhythm.onboardSubtitle')}
              titleColor={c.onSurface}
              mutedColor={c.onVariant}
            />

            <View style={styles.onboardDialEnter}>
              <DayCycleDial
                startHhmm={startHhmm}
                endHhmm={endHhmm}
                endNextDay={endDateTarget === 'nextDay'}
                baseDateKey={priorityPlanRangeLo}
                isDark={isDark}
                onChange={onDialChange}
                onInteractionChange={onDialInteractionChange}
              />
            </View>
          </View>
        ) : isOnboarding ? (
          <View style={styles.onboardDialEnter}>
            <DayCycleDial
              startHhmm={startHhmm}
              endHhmm={endHhmm}
              endNextDay={endDateTarget === 'nextDay'}
              baseDateKey={priorityPlanRangeLo}
              isDark={isDark}
              onChange={onDialChange}
              onInteractionChange={onDialInteractionChange}
            />
          </View>
        ) : (
          <View style={styles.settingsHero}>
            <ThemedText style={[styles.settingsKicker, { color: c.onVariant }]}>{t('dayRhythm.settingsKicker')}</ThemedText>
            <ThemedText style={[styles.settingsSubtitle, { color: c.onVariant }]}>
              {t('dayRhythm.settingsSubtitle')}
            </ThemedText>
          </View>
        )}

        {isOnboarding ? (
          <View style={styles.onboardCardStack}>
            <View pointerEvents="none" style={styles.onboardEditTapeRow}>
              <ThemedText style={{ color: c.onVariant, fontSize: 12, lineHeight: 18 }}>{t('dayRhythm.editTapTape')}</ThemedText>
            </View>
            <View style={styles.mainCardFace}>
              <OnboardingTimeRow
                label={t('dayRhythm.dayStart')}
                hint={t('dayRhythm.dayStartHint')}
                valueHhmm={startHhmm}
                onChangeHhmm={setStartHhmmLocal}
                expanded={pickerTarget === 'start'}
                onToggleExpand={() => setPickerTarget((t) => (t === 'start' ? null : 'start'))}
                isDark={isDark}
                thumb={dailyRhythmOnboardingAssets.startThumb}
                dateParts={startDateParts}
                role="start"
              />

              <View style={[styles.cardRule, { borderTopColor: DayBalanceOcean.sky }]} />

              <OnboardingTimeRow
                label={t('dayRhythm.dayEnd')}
                hint={t('dayRhythm.dayEndHint')}
                valueHhmm={endHhmm}
                onChangeHhmm={setEndHhmmLocal}
                expanded={pickerTarget === 'end'}
                onToggleExpand={() => setPickerTarget((t) => (t === 'end' ? null : 'end'))}
                isDark={isDark}
                thumb={dailyRhythmOnboardingAssets.endThumb}
                dateParts={endDateParts}
                mapMidnightToEndOfDay
                role="end"
              />

              <View style={styles.endDateChoiceOnboard}>
                <ThemedText
                  style={[styles.endDateChoiceQuestionOnboard, { color: c.onVariant }, cityPopFont('800')]}
                  lightColor={c.onVariant}
                  darkColor={c.onVariant}>
                  {t('dayRhythm.endDateQuestion')}
                </ThemedText>
                <View style={styles.endDateChoiceBtnRow}>{endDateSegmentControl}</View>
                {endDateTodayInvalid ? (
                  <ThemedText style={[styles.endDateChoiceHint, { color: c.onVariant }]}>
                    {parseHHmmToMinutes(endHhmm) === 24 * 60 ||
                      parseHHmmToMinutes(endHhmm) === 0
                      ? t('dayRhythm.endDateMidnightHint')
                      : t('dayRhythm.endDateInvalidHint', {
                        end: formatHhmmClock(endHhmm, locale),
                        start: formatHhmmClock(startHhmm, locale),
                      })}
                  </ThemedText>
                ) : isOvernightHhmmRange(startHhmm, endHhmm) && endDateTarget === 'nextDay' ? (
                  <ThemedText style={[styles.endDateChoiceHint, { color: c.onVariant }]}>
                    {t('dayRhythm.overnightHint')}
                  </ThemedText>
                ) : endsOnNextCalendarDay(startHhmm, endHhmm) &&
                  endDateTarget === 'nextDay' ? (
                  <ThemedText style={[styles.endDateChoiceHint, { color: c.onVariant }]}>
                    {t('dayRhythm.midnightNextDayHint')}
                  </ThemedText>
                ) : null}
              </View>

              <FinalReviewCue active={pickerTarget === null && !dialDragging}>
                <View style={styles.summaryBox}>
                  <ThemedText style={{ color: c.onVariant, fontSize: 12, textAlign: 'center', marginBottom: 8 }}>{t('dayRhythm.myDaySummary')}</ThemedText>
                  <View style={styles.summarySplit}>
                    <View
                      style={[
                        styles.summaryHalf,
                        { backgroundColor: isDark ? ink.surfaceAlt : ink.bg },
                      ]}>
                      <ThemedText
                        style={[styles.summaryValue, { color: c.onSurface }, cityPopFont('800')]}
                        numberOfLines={2}>
                        {rangeSummaryParts.left}
                      </ThemedText>
                    </View>
                    <ThemedText
                      style={[styles.summaryWave, { color: c.onVariant }, cityPopFont('800')]}
                      lightColor={c.onVariant}
                      darkColor={c.onVariant}>
                      ~
                    </ThemedText>
                    <View
                      style={[
                        styles.summaryHalf,
                        { backgroundColor: isDark ? ink.surfaceAlt : ink.bg },
                      ]}>
                      <ThemedText
                        style={[styles.summaryValue, { color: c.onSurface }, cityPopFont('800')]}
                        numberOfLines={2}>
                        {rangeSummaryParts.right}
                      </ThemedText>
                    </View>
                  </View>
                </View>
              </FinalReviewCue>
            </View>
          </View>
        ) : (
          settingsTimeCard
        )}

        {footerSlot}
      </View>

      <View style={[styles.footer, isOnboarding && styles.footerOnboarding]}>
        {isOnboarding ? (
          <>
            <View style={styles.primaryPress}>
              <View pointerEvents="none" style={styles.primaryTapeWrap}>
                <ScrapTapeLabel
                  text={t('dayRhythm.startBtnTape')}
                  isDark={isDark}
                  tone="masking"
                  rotateDeg={-8}
                  style={styles.primaryTape}
                />
              </View>
              <Pressable onPress={validateAndPrimary}>
                <SolidShadowFace
                  borderColor={DayBalanceOcean.deepSpace}
                  shadowColor={shadowInk}
                  backgroundColor={isDark ? '#333333' : '#FFFFFF'}
                  shellStyle={styles.primaryShell}
                  style={styles.primaryFace}>
                  <ThemedText
                    style={[
                      styles.primaryBtnTextOnboard,
                      { color: isDark ? '#FAFAFA' : '#202020' },
                      cityPopFont('800'),
                    ]}>
                    {primaryLabel}
                  </ThemedText>
                </SolidShadowFace>
              </Pressable>
            </View>
            {secondaryLabel && onSecondaryPress ? (
              <Pressable
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onSecondaryPress();
                }}
                style={({ pressed }) => [styles.textBtn, pressed && { opacity: 0.7 }]}>
                <ThemedText
                  style={[styles.textBtnLabel, { color: c.onVariant }, cityPopFont('700')]}
                  lightColor={c.onVariant}
                  darkColor={c.onVariant}>
                  {secondaryLabel}
                </ThemedText>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            <BrutalConfirmButton
              label={primaryLabel}
              accessibilityLabel={primaryLabel}
              onPress={validateAndPrimary}
              align="stretch"
            />

            {secondaryLabel && onSecondaryPress ? (
              <Pressable
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onSecondaryPress();
                }}
                style={({ pressed }) => [styles.textBtn, pressed && { opacity: 0.7 }]}>
                <ThemedText
                  style={[styles.textBtnLabel, { color: c.onVariant }, cityPopFont('700')]}
                  lightColor={c.onVariant}
                  darkColor={c.onVariant}>
                  {secondaryLabel}
                </ThemedText>
              </Pressable>
            ) : null}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 10,
  },
  scrollContentOnboarding: {
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 20,
  },
  scrollContentSettings: {
    paddingTop: 0,
    paddingBottom: 4,
  },
  topBlock: { gap: 16, paddingBottom: 4 },
  topBlockOnboarding: { gap: 10 },
  onboardHeroCompact: { gap: 4 },
  onboardHeroCopy: { gap: 6 },
  onboardDialEnter: { width: '100%', marginTop: 0 },
  shadowShell: { position: 'relative' },
  shadowBlock: {
    ...StyleSheet.absoluteFill,
    borderWidth: 0,
  },
  shadowFace: {
    borderWidth: 0,
    overflow: 'hidden',
    zIndex: 1,
  },

  onboardHero: { gap: 16 },
  heroBannerShell: {
    alignSelf: 'stretch',
    width: '100%',
  },
  heroBannerFace: {
    minHeight: 280,
    borderRadius: 12,
    overflow: 'hidden',
  },
  heroBannerImage: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  heroBannerScrim: {
    ...StyleSheet.absoluteFill,
  },
  heroBannerContent: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 20,
    gap: 28,
    minHeight: 280,
    justifyContent: 'space-between',
  },
  heroBannerCopy: {
    gap: 10,
    maxWidth: '88%',
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  kickerRow: { flexDirection: 'row', gap: 18, paddingTop: 0 },
  kickerWord: {
    fontSize: 13,
    letterSpacing: 2.4,
  },
  sunFace: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onboardTitleWrap: {
    alignSelf: 'flex-start',
  },
  onboardTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
  },
  onboardTitle: {
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.5,
  },
  onboardSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: -0.2,
  },

  mainCardFace: {
    padding: 0,
    gap: 16,
  },
  onboardCardStack: {
    width: '100%',
    overflow: 'visible',
  },
  onboardEditTapeRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingRight: 4,
    marginBottom: 8,
    zIndex: 8,
  },
  onboardEditTape: {
    maxWidth: 200,
    alignSelf: 'flex-end',
  },
  cardRule: { height: 0, borderTopWidth: 0 },

  onboardTimeBlock: { gap: 10, padding: 12, borderRadius: 4, borderLeftWidth: 2, overflow: 'hidden' },
  onboardTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
    paddingHorizontal: 0,
    marginHorizontal: 0,
  },
  thumbShell: {
    flexShrink: 0,
  },
  thumbFace: {
    width: 48,
    height: 48,
    borderRadius: 2,
    flexShrink: 0,
  },
  thumbImage: { width: '100%', height: '100%' },
  onboardTimeCopy: { flex: 1, minWidth: 0, gap: 2 },
  onboardTimeLabel: { fontSize: 15, lineHeight: 20, letterSpacing: -0.25 },
  onboardTimeHint: {
    fontSize: 11,
    letterSpacing: 0,
    textTransform: 'uppercase',
    lineHeight: 14,
  },
  onboardTimeRight: {
    flexDirection: 'column',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
    flexShrink: 0,
  },
  dateStack: { alignItems: 'flex-end' },
  dateStackLine: { fontSize: 11, lineHeight: 14, textAlign: 'right' },
  dateInline: { fontSize: 11, lineHeight: 14, textAlign: 'right', marginBottom: 2 },
  timePillFace: {
    minWidth: 86,
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timePillText: { fontSize: 15, letterSpacing: -0.2 },
  inputBlockPanel: {
    overflow: 'hidden',
  },
  inputBlock: { paddingTop: 4, gap: 8 },

  endDateChoiceOnboard: { gap: 10, paddingTop: 12, paddingBottom: 6 },
  endDateChoiceQuestionOnboard: {
    fontSize: 11,
    letterSpacing: 0,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  endDateChoiceInline: { marginTop: 12, gap: 10 },
  endDateChoiceQuestion: { fontSize: 13, fontWeight: '600' },
  endDateChoiceBtnRow: { alignSelf: 'stretch' },
  dayChoicePress: { flex: 1 },
  dayChoiceShell: { alignSelf: 'stretch', width: '100%' },
  endDateChoiceBtnText: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
  endDateChoiceHint: { fontSize: 12, fontWeight: '500', lineHeight: 16 },
  dayChoiceFace: {
    minHeight: 52,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 2,
  },
  dayChoiceText: { fontSize: 12, textAlign: 'center' },

  summaryBox: {
    marginTop: 8,
    paddingVertical: 12,
    position: 'relative',
    overflow: 'visible',
  },
  summaryTape: {
    position: 'absolute',
    top: -18,
    right: 10,
    zIndex: 2,
    maxWidth: 120,
  },
  summarySplit: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    overflow: 'hidden',
  },
  summaryWave: {
    fontSize: 18,
    lineHeight: 20,
    paddingHorizontal: 2,
    marginTop: 2,
  },
  summaryHalf: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
  },
  summaryValue: { fontSize: 16, letterSpacing: -0.2, textAlign: 'center', lineHeight: 24 },

  settingsHero: { gap: 6 },
  settingsKicker: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 3.2,
  },
  settingsSubtitle: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  settingsCard: {
    borderWidth: 0,
    padding: 12,
    gap: 8,
  },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 2 },

  footer: { flexShrink: 0, gap: 4, paddingTop: 14 },
  footerOnboarding: {
    gap: 0,
    paddingTop: 18,
    alignItems: 'center',
  },
  primaryPress: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 440,
    position: 'relative',
    overflow: 'visible',
    paddingTop: 8,
  },
  primaryTapeWrap: {
    position: 'absolute',
    left: -4,
    top: -2,
    zIndex: 4,
  },
  primaryTape: {
    maxWidth: 92,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  primaryShell: { alignSelf: 'stretch', width: '100%' },
  primaryFace: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 2,
  },
  primaryBtnTextOnboard: { fontSize: 15, letterSpacing: -0.2 },
  textBtn: { paddingVertical: 6, alignItems: 'center' },
  textBtnLabel: { fontSize: 14, fontWeight: '600' },
});
