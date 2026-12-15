import * as Haptics from 'expo-haptics';
import { forwardRef, memo, useImperativeHandle, useLayoutEffect, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useMeasuredAccordion } from '@shared/lib/hooks';
import { formatHhmmClock, useTranslation } from '@shared/lib/i18n';
import { BrutalConfirmButton } from '@shared/ui/brutal-confirm-button';
import { NativeHhmmWheelPicker } from '@shared/ui/native-hhmm-wheel-picker';
import { ThemedText } from '@shared/ui/themed-text';

import { TIME_SNAP_MINUTES } from '../lib/snappedPickerMath';

export type SnappedTimePickerFieldPalette = {
  onSurface: string;
  onVariant: string;
  border: string;
  containerLowest: string;
  /** pill 오프셋 섀도. 생략 시 테마 기본 */
  shadow?: string;
  /** 날짜 캡션. 생략 시 onVariant */
  dateCaption?: string;
};

export type SnappedTimePickerFieldHandle = {
  flush: () => string | null;
};

export type SnappedTimePickerFieldProps = {
  label: string;
  hint?: string;
  valueHhmm: string;
  onChangeHhmm: (next: string) => void;
  expanded: boolean;
  onToggleExpand: () => void;
  isDark: boolean;
  palette: SnappedTimePickerFieldPalette;
  /** 분 스냅 간격. 생략 시 5분(타임라인과 동일). 시작·마무리 등은 `1` 권장 */
  snapStepMinutes?: number;
  /** 범위 검사는 저장 단계에서. 여기서 창 안으로 몰아넣으면 입력값이 창 끝으로 바뀐다. */
  routineDayStartHhmm?: string;
  routineDayEndHhmm?: string;
  /** 오전 12:00 → `24:00`(하루 끝). 밤 구간 등 */
  mapMidnightToEndOfDay?: boolean;
  /** 시각 pill 왼쪽에 표시할 날짜(예: 5월 21일) */
  dateCaption?: string;
  /** 온보딩 등 — 라벨·시각 pill을 조금 키움 */
  emphasized?: boolean;
  /** 목표 상세 슬롯 등 — 라벨·시각 pill을 작게 */
  compact?: boolean;
  /** 라벨을 왼쪽 끝이 아니라 시각 pill 바로 왼쪽에 붙인다. */
  labelBesideTime?: boolean;
  /** 종이 배경이 비치는 손그림 시간 버튼. */
  handdrawnFrame?: boolean;
  /** 시간 버튼 왼쪽에 둘 별도의 컨트롤. */
  leadingControl?: ReactNode;
  /** 시간 입력을 숨겨도 왼쪽 컨트롤은 유지한다. */
  showTime?: boolean;
  /** iOS 휠 높이를 미리 측정하고 짧게 펼친다. */
  quickOpen?: boolean;
  disabled?: boolean;
  /** 펼친 시간 입력 박스 안 — 당일/다음 날 등 */
  expandedExtra?: ReactNode;
  /**
   * 확인 직전. false면 접지 않음(범위 검사 실패 등).
   * 조정 중에는 호출하지 않는다.
   */
  onBeforeConfirm?: (hhmm: string) => boolean;
};

type NativeMinuteInterval = 1 | 2 | 3 | 4 | 5 | 6 | 10 | 12 | 15 | 20 | 30;

const NATIVE_MINUTE_INTERVALS: readonly NativeMinuteInterval[] = [
  1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30,
];

function toNativeMinuteInterval(step: number): NativeMinuteInterval {
  if ((NATIVE_MINUTE_INTERVALS as readonly number[]).includes(step)) {
    return step as NativeMinuteInterval;
  }
  return 1;
}

function TimeButtonFrame({ ink }: { ink: string }) {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 86 33"
      preserveAspectRatio="none"
      pointerEvents="none"
      accessible={false}
      fill="none"
      stroke={ink}
      strokeLinecap="round"
      strokeLinejoin="round">
      <Path
        d="M7 1.8 Q25 1.7 42 1.1 T78.8 1.5 C83.2 1.6 84.7 3.2 84.8 7.1 Q85.3 15.8 84.9 24.8 C84.7 29.1 83 30.5 78.9 30.6 Q60 30.8 42 30.5 T7.1 30.9 C2.7 30.8 1.2 29.4 1.1 25 Q.7 16.6 1.3 7.2 Q1.6 1.9 7 1.8Z"
        strokeWidth={0.95}
      />
      <Path d="M2.1 28.3 Q3.1 31.8 8.2 31.7 C29 31.9 54 31.2 79 31.7 Q85.1 31.9 85 25" strokeWidth={0.7} />
      <Path d="M76 27.5 Q78.3 25.1 81 22.7 M79.2 27.7 L81.5 25.3" strokeWidth={0.85} />
    </Svg>
  );
}

type PanelProps = { children: ReactNode; expanded: boolean; quickOpen: boolean };
const QUICK_OPEN_MS = 200;

function panelInteraction(expanded: boolean) {
  return {
    pointerEvents: expanded ? 'auto' : 'none',
    accessibilityElementsHidden: !expanded,
    importantForAccessibility: expanded ? 'auto' : 'no-hide-descendants',
  } as const;
}

function PreloadedWheelPanel({ children, expanded }: PanelProps) {
  const height = useSharedValue(0);
  const progress = useSharedValue(expanded ? 1 : 0);

  // Only a toggle starts a transition. Native picker measurements can settle in multiple passes.
  useLayoutEffect(() => {
    progress.value = withTiming(expanded ? 1 : 0, {
      duration: expanded ? QUICK_OPEN_MS : 140,
      easing: Easing.out(Easing.quad),
      reduceMotion: ReduceMotion.System,
    });
  }, [expanded, progress]);
  const reveal = useAnimatedStyle(() => ({ height: height.value * progress.value }));

  return (
    <Animated.View {...panelInteraction(expanded)} style={[styles.inputBlockPanel, reveal]}>
      <View
        style={[styles.inputBlock, styles.preloadedContent]}
        onLayout={({ nativeEvent: { layout } }) => { height.value = layout.height; }}>
        {children}
      </View>
    </Animated.View>
  );
}

function OnDemandWheelPanel({ children, expanded, quickOpen }: PanelProps) {
  const accordion = useMeasuredAccordion(expanded, quickOpen ? 0 : 6, quickOpen ? QUICK_OPEN_MS : undefined);
  if (!accordion.mounted) return null;
  return (
    <Animated.View {...panelInteraction(expanded)} style={[styles.inputBlockPanel, accordion.panelStyle]}>
      <View style={styles.inputBlock} onLayout={e => accordion.onContentLayout(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </Animated.View>
  );
}

const MemoizedWheelPicker = memo(NativeHhmmWheelPicker);

export const SnappedTimePickerField = forwardRef<
  SnappedTimePickerFieldHandle,
  SnappedTimePickerFieldProps
>(function SnappedTimePickerField(
  {
    label,
    hint,
    valueHhmm,
    onChangeHhmm,
    expanded,
    onToggleExpand,
    isDark,
    palette,
    snapStepMinutes = TIME_SNAP_MINUTES,
    routineDayStartHhmm: _routineDayStartHhmm,
    routineDayEndHhmm: _routineDayEndHhmm,
    mapMidnightToEndOfDay = false,
    dateCaption,
    emphasized = false,
    compact = false,
    labelBesideTime = false,
    handdrawnFrame = false,
    leadingControl,
    showTime = true,
    quickOpen = false,
    disabled = false,
    expandedExtra,
    onBeforeConfirm,
  },
  ref,
) {
  const { t, locale } = useTranslation();
  useImperativeHandle(
    ref,
    () => ({
      flush: () => {
        // 네이티브 휠은 onChange로 이미 반영됨
        return valueHhmm;
      },
    }),
    [valueHhmm],
  );
  const softShadow = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.12)';
  const shadowInk = palette.shadow ?? softShadow;
  const dateCaptionColor = palette.dateCaption ?? palette.onVariant;
  const pillShadow = expanded || handdrawnFrame ? 0 : 1;
  // The Android picker opens a system dialog on mount. Only preload the inline iOS wheel.
  const Panel = quickOpen && Platform.OS === 'ios' ? PreloadedWheelPanel : OnDemandWheelPanel;
  const minuteInterval = toNativeMinuteInterval(snapStepMinutes);

  const timeTrigger = showTime ? (
      <Pressable
        disabled={disabled}
        onPress={() => {
          if (disabled) return;
          void Haptics.selectionAsync();
          onToggleExpand();
        }}
        style={({ pressed }) => [
          styles.timeRow,
          emphasized && styles.timeRowEmphasized,
          compact && styles.timeRowCompact,
          labelBesideTime && styles.timeRowBeside,
          pressed && !disabled && { transform: [{ translateY: 1 }] },
          disabled && { opacity: 0.45 },
        ]}>
        {!labelBesideTime || hint ? (
        <View style={[styles.timeRowLeft, compact && styles.timeRowLeftCompact, labelBesideTime && styles.timeRowLeftBeside]}>
          {!labelBesideTime ? (
          <ThemedText
            style={[
              styles.timeRowLabel,
              emphasized && styles.timeRowLabelEmphasized,
              compact && styles.timeRowLabelCompact,
              { color: palette.onSurface },
            ]}
            lightColor={palette.onSurface}
            darkColor={palette.onSurface}>
            {label}
          </ThemedText>
          ) : null}
          {hint ? (
            <ThemedText
              style={[
                styles.timeRowHint,
                emphasized && styles.timeRowHintEmphasized,
                compact && styles.timeRowHintCompact,
                { color: palette.onVariant },
              ]}
              lightColor={palette.onVariant}
              darkColor={palette.onVariant}>
              {hint}
            </ThemedText>
          ) : null}
        </View>
        ) : null}
        <View style={[styles.timeRowRight, labelBesideTime && styles.shrink]}>
          {labelBesideTime ? (
            <ThemedText
              style={[
                styles.timeRowLabel,
                emphasized && styles.timeRowLabelEmphasized,
                compact && styles.timeRowLabelCompact,
                styles.shrink,
                { color: palette.onSurface },
              ]}
              lightColor={palette.onSurface}
              darkColor={palette.onSurface}>
              {label}
            </ThemedText>
          ) : null}
          {dateCaption ? (
            <ThemedText
              style={[
                styles.timeDateAside,
                emphasized && styles.timeDateAsideEmphasized,
                compact && styles.timeDateAsideCompact,
                { color: dateCaptionColor },
              ]}
              lightColor={dateCaptionColor}
              darkColor={dateCaptionColor}
              numberOfLines={1}>
              {dateCaption}
            </ThemedText>
          ) : null}
          <View
            style={[
              styles.timePillShell,
              pillShadow > 0 && { marginRight: pillShadow, marginBottom: pillShadow },
            ]}>
            {/* The SVG needs the full button bounds, outside the text padding. */}
            {handdrawnFrame ? (
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <TimeButtonFrame ink={palette.onSurface} />
              </View>
            ) : null}
            {pillShadow > 0 ? (
              <View
                pointerEvents="none"
                style={[
                  styles.timePillShadow,
                  {
                    backgroundColor: shadowInk,
                    transform: [{ translateX: pillShadow }, { translateY: pillShadow }],
                  },
                ]}
              />
            ) : null}
            <View
              style={[
                styles.timePill,
                emphasized && styles.timePillEmphasized,
                compact && styles.timePillCompact,
                handdrawnFrame ? styles.handdrawnPill : { backgroundColor: palette.containerLowest },
              ]}>
              <ThemedText
                style={[
                  styles.timePillText,
                  emphasized && styles.timePillTextEmphasized,
                  compact && styles.timePillTextCompact,
                  { color: palette.onSurface },
                ]}
                lightColor={palette.onSurface}
                darkColor={palette.onSurface}>
                {formatHhmmClock(valueHhmm, locale)}
              </ThemedText>
            </View>
          </View>
        </View>
      </Pressable>
  ) : null;

  return (
    <View>
      {leadingControl ? (
        <View style={styles.timeControlRow}>
          {leadingControl}
          {timeTrigger}
        </View>
      ) : timeTrigger}
      {showTime ? (
        <Panel expanded={expanded} quickOpen={quickOpen}>
          <MemoizedWheelPicker
            valueHhmm={valueHhmm}
            onChangeHhmm={onChangeHhmm}
            mapMidnightToEndOfDay={mapMidnightToEndOfDay}
            minuteInterval={minuteInterval}
            isDark={isDark}
            textColor={palette.onSurface}
            accessibilityLabelPrefix={label}
            disabled={disabled}
            ink={palette.onSurface}
            muted={palette.onVariant}
            line={palette.border}
            surface={palette.containerLowest}
          />
          {expandedExtra}
          <BrutalConfirmButton
            accessibilityLabel={t('dayPlan.timeConfirmA11y', { label })}
            disabled={disabled}
            compact
            shadowColor={softShadow}
            onPress={() => {
              if (onBeforeConfirm && !onBeforeConfirm(valueHhmm)) return;
              void Haptics.selectionAsync();
              onToggleExpand();
            }}
          />
        </Panel>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  timeControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  timeRowEmphasized: {
    minHeight: 56,
    paddingVertical: 4,
  },
  timeRowCompact: {
    gap: 8,
  },
  timeRowBeside: {
    justifyContent: 'flex-end',
    flexShrink: 1,
    minHeight: 44,
  },
  shrink: { flexShrink: 1 },
  timeRowLeft: { flex: 1, gap: 2, minWidth: 0 },
  timeRowLeftBeside: { flex: 0 },
  timeRowLeftCompact: { gap: 1 },
  timeRowLabel: { fontSize: 14, fontWeight: '700' },
  timeRowLabelEmphasized: { fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
  timeRowLabelCompact: { fontSize: 13, fontWeight: '700' },
  timeRowHint: { fontSize: 11, fontWeight: '500', lineHeight: 14 },
  timeRowHintEmphasized: { fontSize: 12, lineHeight: 16 },
  timeRowHintCompact: { fontSize: 10, lineHeight: 13 },
  timeRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  timeDateAside: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: -0.1,
    textAlign: 'right',
  },
  timeDateAsideEmphasized: {
    fontSize: 13,
    fontWeight: '700',
  },
  timeDateAsideCompact: {
    fontSize: 11,
    fontWeight: '600',
  },
  timePillShell: {
    position: 'relative',
  },
  timePillShadow: {
    ...StyleSheet.absoluteFill,
    borderRadius: 0,
  },
  timePill: {
    minWidth: 108,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 0,
    borderWidth: 0,
    alignItems: 'center',
    zIndex: 1,
  },
  timePillEmphasized: {
    minWidth: 118,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  timePillCompact: {
    minWidth: 86,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  handdrawnPill: {
    minHeight: 33,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  timePillText: { fontSize: 16, fontWeight: '800', letterSpacing: -0.25 },
  timePillTextEmphasized: { fontSize: 18, letterSpacing: -0.35 },
  timePillTextCompact: { fontSize: 13, letterSpacing: -0.2 },
  inputBlockPanel: {
    overflow: 'hidden',
  },
  preloadedContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  inputBlock: {
    paddingTop: 6,
    gap: 8,
  },
});
