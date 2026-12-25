import { useDraftReset } from '@shared/lib/hooks/useDraftReset';
import { RoutineActionIcon } from '@shared/ui/routine-action-icon';
import { PaperGrain } from '@shared/ui/paper-grain';
import { deskPaperChoices, deskInkChoices } from '@shared/ui/stationery-desk/choices';
import { PigmentGrain } from '@shared/ui/pigment-grain';
import { useTranslation } from '@shared/lib/i18n';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LayoutAnimation, Platform, Pressable, StyleSheet, View } from 'react-native';
import Reanimated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import {
  isNonDeletableCatalogKey,
  formatSpineScheduleRangeLabel,
  getLocalDateKey,
  lookupCategoryPlannedDayCount,
  resolveCategoryCatalogIcon,
  resolveCategoryCatalogIconTile,
  resolveCategoryMarkColor,
  sumCategoryPlannedDaysInRange,
  addDaysToLocalDateKey,
  useDayPlanDraftStore,
  useGoalDetailSettingsStore,
  type PriorityMarkColorId,
} from '@entities/day-plan';
import {
  RETRO_BORDER_WIDTH,
  RETRO_RADIUS,
  RetroFlatColors,
} from '@shared/config/retroFlat';
import {
  DEFAULT_POST_IT_FACE_COLOR_ID,
  getDayMealSlotLabel,
  loadPostItFaceColorByGroup,
  loadRoutineCatalogCollapsedGroupIds,
  postItFaceUsesLightInk,
  pruneRoutineCatalogCollapsedGroupIds,
  resolvePostItFaceColor,
  resolvePostItFaceInk,
  resolvePostItFaceMuted,
  resolvePostItInkHex,
  resolvePostItInkMuted,
  savePostItFaceColorForGroup,
  setRoutineCatalogGroupCollapsed,
  type CustomCatalogGroup,
  type CustomFlowCatalogEntry,
  type DayMealSlot,
  type PostItFaceColorByGroup,
  type PostItFaceColorId,
  type PostItInkColorId,
} from '@shared/lib/storage';
import { useChunkedPaintLimit } from '@shared/lib/chunked-list-paint';
import { ListRowSkeletonStack, SmoothEnter } from '@shared/ui/list-row-skeleton';
import { IconSymbol } from '@shared/ui/icon-symbol';
import { PostItCardShell } from '@shared/ui/post-it-card-shell';
import { ColorPaletteAccordion } from '@shared/ui/color-palette-accordion';
import {
  RowColorPaletteBridgeProvider,
  RowColorPaletteFallbackHost,
  type RowColorPaletteTab,
} from '@shared/ui/color-palette-tabs';
import { PostItFaceColorChips } from '@shared/ui/post-it-face-color-chips';
import { ThemedText } from '@shared/ui/themed-text';
import { ThemedTextInput } from '@shared/ui/themed-text-input';
import { activeIconColorByCategory } from '@widgets/day-plan-priority-order';

import { getPickerCategoryLabel, PICKER_CATEGORIES, PRIMARY } from '../lib/dayPlanEditorShared';
import { objectParticle, readRoutineTabLabels, subscribeRoutineTabLabels } from '../lib/routineTabLabels';
import {
  buildPriorityCatalogSections,
  filterCatalogPickerCategories,
  flattenPriorityCatalogItems,
  filterPickerItemsByQuery,
  type PickerCategoryItem,
  type PriorityCatalogGroupSection,
} from '../lib/priorityCatalogSections';
import {
  CatalogRowMealSlotChips,
  CatalogRowMealSlotSelectedIcons,
  mealSlotPickerBtnWidth,
} from './CatalogRowMealSlotChips';
import { CatalogRowSpineTimePanel } from './CatalogRowSpineTimePanel';
import { PriorityBagRowAccordionPanel } from './PriorityBagRowAccordionPanel';

export type PriorityCatalogEditorial = {
  ink: string;
  muted: string;
  line: string;
  /** 시안 액션 버튼용 (manageOnly) */
  actionBg?: string;
  actionHoverBg?: string;
  shadow?: string;
};

const MEAL_SLOT_PANEL_HEIGHT = 56;
const BRUTAL_SHADOW_SM = 2;
/** 투두 휴지통과 동일 — offset 1 + 옅은 반투명 */
const ACTION_SHADOW = 1;
const ACTION_SOFT_SHADOW_LIGHT = 'rgba(0, 0, 0, 0.12)';
const ACTION_SOFT_SHADOW_DARK = 'rgba(255, 255, 255, 0.12)';
/** 레이아웃 솔리드 음영 — 순검정보다 옅은 잉크 */
const SOFT_SOLID_SHADOW_LIGHT = 'rgba(24, 26, 46, 0.22)';
const SOFT_SOLID_SHADOW_DARK = 'rgba(0, 0, 0, 0.45)';
const MANAGE_DETAIL_OPEN_MS = 280;
const MANAGE_DETAIL_CLOSE_MS = 220;
const MANAGE_DETAIL_EASING = Easing.out(Easing.cubic);
const GROUP_ACCORDION_OPEN_MS = 280;
const GROUP_ACCORDION_CLOSE_MS = 220;
const GROUP_ACCORDION_EASING = Easing.out(Easing.cubic);

function useMeasuredAccordion(expanded: boolean) {
  const progress = useSharedValue(expanded ? 1 : 0);
  const contentHeight = useSharedValue(0);
  const [mounted, setMounted] = useState(expanded);

  if (expanded && !mounted) setMounted(true);
  useEffect(() => {
    if (expanded) {
      if (contentHeight.value > 0) {
        progress.set(withTiming(1, {
          duration: GROUP_ACCORDION_OPEN_MS,
          easing: GROUP_ACCORDION_EASING,
        }));
      } else {
        progress.set(1);
      }
      return;
    }
    progress.set(withTiming(
      0,
      { duration: GROUP_ACCORDION_CLOSE_MS, easing: GROUP_ACCORDION_EASING },
      (finished) => {
        if (finished) runOnJS(setMounted)(false);
      },
    ));
  }, [contentHeight, expanded, progress]);

  const panelStyle = useAnimatedStyle(() => {
    if (contentHeight.value <= 0) {
      return {
        opacity: expanded ? 1 : 0,
        overflow: 'hidden' as const,
        transform: [{ translateY: 0 }],
      };
    }
    return {
      opacity: progress.value,
      height: progress.value * contentHeight.value,
      overflow: 'hidden' as const,
      transform: [{ translateY: (1 - progress.value) * -6 }],
    };
  });

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${progress.value * 180}deg` }],
  }));

  const onContentLayout = useCallback(
    (height: number) => {
      if (height <= 0 || Math.abs(height - contentHeight.value) <= 0.5) return;
      contentHeight.set(height);
      if (!expanded) return;
      if (progress.value < 1) {
        progress.set(withTiming(1, {
          duration: GROUP_ACCORDION_OPEN_MS,
          easing: GROUP_ACCORDION_EASING,
        }));
      } else {
        progress.set(1);
      }
    },
    [contentHeight, expanded, progress],
  );

  return { mounted, panelStyle, chevronStyle, onContentLayout };
}

/** 시안 `w-10 h-10 border border-black bg-white` — soft는 투두 휴지통 음영 */
function BrutalActionButton({
  accessibilityLabel,
  disabled,
  borderColor,
  backgroundColor,
  pressedBg,
  shadowColor,
  onPress,
  soft = false,
  width,
  children,
}: {
  accessibilityLabel: string;
  disabled?: boolean;
  borderColor: string;
  backgroundColor: string;
  pressedBg: string;
  shadowColor: string;
  onPress: () => void;
  soft?: boolean;
  width?: number;
  children: ReactNode;
}) {
  const shadow = soft ? ACTION_SHADOW : BRUTAL_SHADOW_SM;
  return (
    <View
      style={[
        styles.brutalBtnShell,
        { marginRight: shadow, marginBottom: shadow },
      ]}>
      <View
        pointerEvents="none"
        style={[
          styles.brutalBtnShadow,
          {
            backgroundColor: shadowColor,
            borderColor: soft ? 'transparent' : borderColor,
            borderWidth: soft ? 0 : StyleSheet.hairlineWidth,
            transform: [{ translateX: shadow }, { translateY: shadow }],
          },
        ]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        disabled={disabled}
        hitSlop={disabled ? 0 : 8}
        onPress={onPress}
        style={({ pressed }) => [
          soft ? styles.catalogSettingsBtnManageSoft : styles.catalogSettingsBtnManage,
          width != null ? { width } : null,
          {
            borderColor: soft ? 'transparent' : borderColor,
            borderWidth: soft ? 0 : StyleSheet.hairlineWidth,
            backgroundColor: pressed && !disabled ? pressedBg : backgroundColor,
            opacity: disabled ? 0.55 : pressed ? 0.92 : 1,
          },
        ]}>
        {children}
      </Pressable>
    </View>
  );
}

function CatalogListRow({
  categoryKey,
  icon: _iconProp,
  label: labelProp,
  subtitle,
  selected,
  ink,
  muted,
  line,
  actionBg,
  actionHoverBg,
  isDark,
  isFocusStarted,
  onAddPress,
  onOpenSettings,
  onMoveGroup,
  onDeleteItem,
  showMealSlotPicker,
  selectedMealSlots,
  mealSlotPickerDisabled,
  isMealSlotExpanded,
  onToggleMealSlotExpand,
  onToggleMealSlot,
  showSpineTimePicker,
  spineStartMinutes,
  spineEndMinutes,
  spineTimePickerDisabled,
  isSpineTimeExpanded,
  onToggleSpineTimeExpand,
  onChangeSpineTime,
  priorityStart,
  priorityEnd,
  manageOnly = false,
  initiallyExpanded = false,
  itemFaceColor = null,
  onSelectItemFaceColor,
  itemInkColor = null,
  onSelectItemInkColor,
}: {
  categoryKey: string;
  icon: string;
  label: string;
  subtitle?: string | null;
  selected: boolean;
  ink: string;
  muted: string;
  line: string;
  actionBg?: string;
  actionHoverBg?: string;
  shadow?: string;
  isDark: boolean;
  isFocusStarted: boolean;
  onAddPress: () => void;
  onOpenSettings: () => void;
  onMoveGroup?: () => void;
  onDeleteItem?: () => void;
  showMealSlotPicker?: boolean;
  selectedMealSlots?: readonly DayMealSlot[];
  mealSlotPickerDisabled?: boolean;
  isMealSlotExpanded?: boolean;
  onToggleMealSlotExpand?: () => void;
  onToggleMealSlot?: (slot: DayMealSlot) => void;
  showSpineTimePicker?: boolean;
  spineStartMinutes?: number;
  spineEndMinutes?: number;
  spineTimePickerDisabled?: boolean;
  isSpineTimeExpanded?: boolean;
  onToggleSpineTimeExpand?: () => void;
  onChangeSpineTime?: (startMinutes: number, endMinutes: number) => void;
  priorityStart?: string;
  priorityEnd?: string;
  manageOnly?: boolean;
  initiallyExpanded?: boolean;
  markColor?: PriorityMarkColorId | null;
  onSelectMarkColor?: (color: PriorityMarkColorId | null) => void;
  /** 오늘 탭과 공유 — 루틴 메모지 면색 */
  itemFaceColor?: PostItFaceColorId | null;
  onSelectItemFaceColor?: (color: PostItFaceColorId | null) => void;
  itemInkColor?: PostItInkColorId | null;
  onSelectItemInkColor?: (color: PostItInkColorId | null) => void;
}) {
  const { t } = useTranslation();
  const [isManageDetailExpanded, setIsManageDetailExpanded] = useState(initiallyExpanded);
  const [manageDetailMounted, setManageDetailMounted] = useState(initiallyExpanded);
  const manageDetailProgress = useSharedValue(0);
  const manageDetailHeight = useSharedValue(0);
  const rowFaceBg =
    manageOnly && itemFaceColor ? resolvePostItFaceColor(itemFaceColor, isDark) : undefined;
  const customRowInk = manageOnly && Boolean(itemFaceColor || itemInkColor);
  const rowInk = customRowInk
    ? resolvePostItInkHex(itemInkColor ?? 'auto', itemFaceColor, isDark)
    : ink;
  const rowMuted = customRowInk ? resolvePostItInkMuted(rowInk) : muted;
  const rowLine = customRowInk ? `${rowInk}22` : line;
  const settingsBorder = manageOnly
    ? isDark
      ? 'rgba(241,239,255,0.28)'
      : 'rgba(24,26,46,0.14)'
    : isDark
      ? 'rgba(255,255,255,0.28)'
      : 'rgba(0,0,0,0.2)';
  const settingsBg = manageOnly
    ? '#FFFFFF'
    : isDark
      ? 'rgba(255,255,255,0.1)'
      : 'rgba(0,0,0,0.05)';
  const settingsHoverBg = manageOnly
    ? 'rgba(255,255,255,0.92)'
    : (actionHoverBg ?? settingsBg);
  const actionSoftShadow = isDark ? ACTION_SOFT_SHADOW_DARK : ACTION_SOFT_SHADOW_LIGHT;
  /** 관리 행 액션은 항상 흰 면 + 검정 아이콘 (어두운 포스트잇에서도 보이게) */
  const actionGlyphColor = manageOnly ? '#000000' : ink;
  const actionGlyphMuted = manageOnly ? 'rgba(0,0,0,0.55)' : muted;
  const settingsLocked = !manageOnly && isFocusStarted && selected;

  if (manageOnly && isManageDetailExpanded && !manageDetailMounted) setManageDetailMounted(true);
  useEffect(() => {
    if (!manageOnly) return;
    if (isManageDetailExpanded) {
      if (manageDetailHeight.value > 0) {
        manageDetailProgress.value = withTiming(1, {
          duration: MANAGE_DETAIL_OPEN_MS,
          easing: MANAGE_DETAIL_EASING,
        });
      }
      return;
    }
    manageDetailProgress.value = withTiming(
      0,
      { duration: MANAGE_DETAIL_CLOSE_MS, easing: MANAGE_DETAIL_EASING },
      (finished) => {
        if (finished) runOnJS(setManageDetailMounted)(false);
      },
    );
  }, [isManageDetailExpanded, manageDetailHeight, manageDetailProgress, manageOnly]);

  const manageDetailPanelStyle = useAnimatedStyle(() => {
    const h = manageDetailHeight.value;
    return {
      opacity: manageDetailProgress.value,
      height: manageDetailProgress.value * h,
      overflow: 'hidden' as const,
      transform: [{ translateY: (1 - manageDetailProgress.value) * -6 }],
    };
  });

  const manageDetailChevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${manageDetailProgress.value * 180}deg` }],
  }));

  const handleManageDetailLayout = useCallback(
    (height: number) => {
      if (height <= 0) return;
      const prev = manageDetailHeight.value;
      if (Math.abs(height - prev) <= 0.5) return;
      manageDetailHeight.set(height);
      if (isManageDetailExpanded && manageDetailProgress.value < 1) {
        manageDetailProgress.set(withTiming(1, {
          duration: MANAGE_DETAIL_OPEN_MS,
          easing: MANAGE_DETAIL_EASING,
        }));
      }
    },
    [isManageDetailExpanded, manageDetailHeight, manageDetailProgress],
  );

  // 색과 동일하게 매 렌더·revision 기준으로 읽어 props 캐시를 피한다.
  void useGoalDetailSettingsStore((s) => s.revision);
  const icon = resolveCategoryCatalogIcon(categoryKey);
  const label = getPickerCategoryLabel(categoryKey) || labelProp;
  const labelColor = manageOnly ? rowInk : selected ? ink : muted;
  const catalogTile = resolveCategoryCatalogIconTile(categoryKey, isDark);
  const categoryIconColor = manageOnly
    ? catalogTile.iconColor
    : activeIconColorByCategory(categoryKey, isDark);
  const iconColor = manageOnly || selected ? categoryIconColor : muted;
  const iconBoxBg = manageOnly ? catalogTile.boxBg : undefined;

  const mealSlotActive = Boolean(selectedMealSlots && selectedMealSlots.length > 0);
  const mealSlotIconHighlighted = mealSlotActive || isMealSlotExpanded;
  const expandProgress = useSharedValue(isMealSlotExpanded ? 1 : 0);

  useEffect(() => {
    expandProgress.value = withTiming(isMealSlotExpanded ? 1 : 0, {
      duration: 260,
      easing: Easing.out(Easing.cubic),
    });
  }, [expandProgress, isMealSlotExpanded]);

  const mealSlotPanelAnimatedStyle = useAnimatedStyle(() => ({
    opacity: expandProgress.value,
    maxHeight: expandProgress.value * MEAL_SLOT_PANEL_HEIGHT,
    transform: [
      { translateY: (1 - expandProgress.value) * -8 },
      { scale: 0.96 + expandProgress.value * 0.04 },
    ],
  }));

  const mealSlotIconAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.92 + expandProgress.value * 0.08 }],
  }));

  const spineTimeIconHighlighted = selected || Boolean(isSpineTimeExpanded);
  const spineExpandProgress = useSharedValue(isSpineTimeExpanded ? 1 : 0);

  useEffect(() => {
    spineExpandProgress.value = withTiming(isSpineTimeExpanded ? 1 : 0, {
      duration: 260,
      easing: Easing.out(Easing.cubic),
    });
  }, [isSpineTimeExpanded, spineExpandProgress]);

  const spineTimeIconAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.92 + spineExpandProgress.value * 0.08 }],
  }));

  const manageColorTabs = useMemo((): RowColorPaletteTab[] => {
    if (!manageOnly) return [];
    const tabs: RowColorPaletteTab[] = [];

    if (onSelectItemFaceColor) {
      tabs.push({
        id: 'face',
        label: t('dayPlan.colorTab.face'),
        choices: deskPaperChoices(itemFaceColor, onSelectItemFaceColor, isDark),
        reset: () => onSelectItemFaceColor(null),
        swatch: rowFaceBg ?? undefined,
      });
    }

    if (onSelectItemInkColor) {
      tabs.push({
        id: 'ink',
        label: t('dayPlan.colorTab.ink'),
        choices: deskInkChoices(itemInkColor, onSelectItemInkColor),
        reset: () => onSelectItemInkColor(null),
        swatch: rowInk ?? undefined,
      });
    }


    return tabs;
  }, [
    manageOnly,
    onSelectItemFaceColor,
    onSelectItemInkColor,
    itemFaceColor,
    itemInkColor,
    isDark,
    rowInk,
    rowFaceBg,
    t,
  ]);

  return (
    <View
      style={[
        styles.catalogRowWrap,
        manageOnly && styles.catalogRowWrapManage,
        {
          borderBottomColor: manageOnly ? rowLine : line,
        },
        rowFaceBg ? { backgroundColor: rowFaceBg } : null,
      ]}>
      {rowFaceBg ? <PaperGrain /> : null}
      <View style={[styles.catalogRow, manageOnly && styles.catalogRowManage]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            selected: manageOnly ? undefined : selected,
            expanded: manageOnly ? isManageDetailExpanded : undefined,
          }}
          accessibilityLabel={
            manageOnly
              ? isManageDetailExpanded
                ? t('dayPlan.collapseA11y', { label })
                : t('dayPlan.expandA11y', { label })
              : subtitle
                ? t('catalog.priorityToggleA11y', { label, subtitle: t('catalog.settingsOpenSubtitleA11y', { subtitle }), state: selected ? t('catalog.priorityAdded') : t('catalog.priorityAdd') })
                : t('catalog.priorityToggleA11y', { label, subtitle: '', state: selected ? t('catalog.priorityAdded') : t('catalog.priorityAdd') })
          }
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            if (manageOnly) {
              // 오늘 탭과 동일 — 행 탭은 아코디언, 상세설정은 슬라이더 버튼만
              setIsManageDetailExpanded((value) => !value);
              return;
            }
            onAddPress();
          }}
          style={({ pressed }) => [
            styles.catalogRowMainHit,
            manageOnly && styles.catalogRowMainHitManage,
            manageOnly &&
            pressed && {
              backgroundColor: rowFaceBg ? `${rowInk}14` : 'rgba(168, 218, 220, 0.1)',
            },
          ]}>
          <View style={manageOnly ? styles.catalogIconSlot : undefined}>
            {manageOnly ? (
              <View
                style={[
                  styles.catalogIconBoxShell,
                  { marginRight: ACTION_SHADOW, marginBottom: ACTION_SHADOW },
                ]}>
                <View
                  style={[
                    styles.catalogIconBox,
                    styles.catalogIconBoxManageSoft,
                    {
                      backgroundColor: iconBoxBg ?? '#FEFEFF',
                      borderWidth: 0,
                    },
                  ]}>
                  {iconBoxBg && iconBoxBg !== 'transparent' ? <PigmentGrain /> : null}
                  <IconSymbol
                    key={`${categoryKey}-${icon}-${iconColor}`}
                    name={icon as any}
                    size={32}
                    color={iconColor}
                  />
                </View>
              </View>
            ) : (
              <IconSymbol
                key={`${categoryKey}-${icon}-${iconColor}`}
                name={icon as any}
                size={18}
                color={iconColor}
              />
            )}
          </View>
          <View style={styles.catalogRowTextCol}>
            <View style={styles.catalogRowTitleMark}>
              <ThemedText
                style={[
                  styles.catalogRowLabel,
                  manageOnly && styles.catalogRowLabelManage,
                  styles.catalogRowTitleText,
                  { color: labelColor },
                ]}
                lightColor={labelColor}
                darkColor={labelColor}
                numberOfLines={1}>
                {label}
              </ThemedText>
            </View>
            {subtitle ? (
              <ThemedText
                style={[
                  styles.catalogRowSubtitle,
                  manageOnly && styles.catalogRowSubtitleManage,
                  { color: manageOnly ? rowMuted : muted },
                ]}
                lightColor={manageOnly ? rowMuted : muted}
                darkColor={manageOnly ? rowMuted : muted}
                numberOfLines={1}>
                {subtitle}
              </ThemedText>
            ) : null}
          </View>
        </Pressable>

        <View style={[styles.catalogRowActions, manageOnly && styles.catalogRowActionsManage]}>
          {onDeleteItem ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('catalog.deleteA11y', { label })}
              hitSlop={10}
              disabled={settingsLocked}
              onPress={() => {
                if (settingsLocked) return;
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onDeleteItem();
              }}
              style={({ pressed }) => [
                manageOnly ? styles.catalogSettingsBtnManageSoft : styles.catalogSettingsBtn,
                {
                  borderWidth: 0,
                  backgroundColor: 'transparent',
                  opacity: settingsLocked ? 0.55 : pressed ? 0.65 : 1,
                },
              ]}>
              <IconSymbol
                name="trash"
                size={14}
                color={settingsLocked ? actionGlyphMuted : actionGlyphColor}
              />
            </Pressable>
          ) : null}
          {onMoveGroup ? (
            manageOnly ? (
              <BrutalActionButton
                accessibilityLabel={t('catalog.moveGroupA11y', { label })}
                borderColor={settingsBorder}
                backgroundColor={settingsBg}
                pressedBg={settingsHoverBg}
                shadowColor={actionSoftShadow}
                soft={manageOnly}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onMoveGroup();
                }}>
                <IconSymbol
                  name="arrow.left.arrow.right"
                  size={14}
                  color={actionGlyphColor}
                />
              </BrutalActionButton>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('catalog.moveGroupA11y', { label })}
                hitSlop={10}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onMoveGroup();
                }}
                style={[
                  styles.catalogSettingsBtn,
                  {
                    borderColor: settingsBorder,
                    backgroundColor: settingsBg,
                  },
                ]}>
                <IconSymbol name="arrow.left.arrow.right" size={15} color={isDark ? '#FAFAFA' : '#000000'} />
              </Pressable>
            )
          ) : null}
          {showMealSlotPicker && !manageOnly && onToggleMealSlotExpand ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                selected: mealSlotIconHighlighted,
                expanded: isMealSlotExpanded,
                disabled: mealSlotPickerDisabled,
              }}
              accessibilityLabel={
                mealSlotActive
                  ? t('fixedRoutine.mealSlotA11y', { label, slots: selectedMealSlots!.map((slot) => getDayMealSlotLabel(slot)).join(', ') })
                  : t('fixedRoutine.mealSlotPickA11y', { label })
              }
              disabled={mealSlotPickerDisabled}
              hitSlop={mealSlotPickerDisabled ? 0 : 10}
              onPress={() => {
                if (mealSlotPickerDisabled) return;
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onToggleMealSlotExpand();
              }}
              style={[
                styles.catalogSettingsBtn,
                {
                  width: mealSlotPickerBtnWidth(selectedMealSlots ?? []),
                  borderColor: mealSlotIconHighlighted ? ink : settingsBorder,
                  backgroundColor: mealSlotIconHighlighted
                    ? isDark
                      ? 'rgba(255,255,255,0.14)'
                      : 'rgba(0,0,0,0.06)'
                    : settingsBg,
                  opacity: mealSlotPickerDisabled ? 0.55 : 1,
                },
              ]}>
              <Reanimated.View style={mealSlotIconAnimatedStyle}>
                <CatalogRowMealSlotSelectedIcons
                  selectedSlots={selectedMealSlots ?? []}
                  color={
                    mealSlotIconHighlighted
                      ? ink
                      : mealSlotPickerDisabled
                        ? muted
                        : isDark
                          ? '#FAFAFA'
                          : PRIMARY
                  }
                  mutedColor={mealSlotPickerDisabled ? muted : isDark ? '#FAFAFA' : PRIMARY}
                  size={15}
                  compactSize={9}
                />
              </Reanimated.View>
            </Pressable>
          ) : null}
          {showSpineTimePicker && !manageOnly && onToggleSpineTimeExpand ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                selected: spineTimeIconHighlighted,
                expanded: isSpineTimeExpanded,
                disabled: spineTimePickerDisabled,
              }}
              accessibilityLabel={
                spineStartMinutes != null && spineEndMinutes != null
                  ? t('fixedRoutine.timeA11y', {
                    label,
                    time: formatSpineScheduleRangeLabel({
                      startMinutes: spineStartMinutes,
                      endMinutes: spineEndMinutes,
                    }),
                  })
                  : t('fixedRoutine.timePickA11y', { label })
              }
              disabled={spineTimePickerDisabled}
              hitSlop={spineTimePickerDisabled ? 0 : 10}
              onPress={() => {
                if (spineTimePickerDisabled) return;
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onToggleSpineTimeExpand();
              }}
              style={[
                styles.catalogSettingsBtn,
                {
                  borderColor: spineTimeIconHighlighted ? ink : settingsBorder,
                  backgroundColor: spineTimeIconHighlighted
                    ? isDark
                      ? 'rgba(255,255,255,0.14)'
                      : 'rgba(0,0,0,0.06)'
                    : settingsBg,
                  opacity: spineTimePickerDisabled ? 0.55 : 1,
                },
              ]}>
              <Reanimated.View style={spineTimeIconAnimatedStyle}>
                <IconSymbol
                  name="clock.fill"
                  size={15}
                  color={
                    spineTimeIconHighlighted
                      ? ink
                      : spineTimePickerDisabled
                        ? muted
                        : isDark
                          ? '#FAFAFA'
                          : PRIMARY
                  }
                />
              </Reanimated.View>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: settingsLocked }}
            accessibilityLabel={settingsLocked ? t('catalog.goalSettingsLockedA11y', { label }) : t('catalog.goalSettingsA11y', { label })}
            disabled={settingsLocked}
            hitSlop={10}
            onPress={() => {
              if (settingsLocked) return;
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onOpenSettings();
            }}
            style={{ width: 32, height: 36, alignItems: 'center', justifyContent: 'center', opacity: settingsLocked ? 0.45 : 1 }}>
            {settingsLocked ? <IconSymbol name="lock.fill" size={18} color={actionGlyphMuted} /> : <RoutineActionIcon name="adjust" size={24} color={actionGlyphColor} />}
          </Pressable>
          {manageOnly ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: isManageDetailExpanded }}
              accessibilityLabel={isManageDetailExpanded ? t('dayPlan.collapseA11y', { label }) : t('dayPlan.expandA11y', { label })}
              hitSlop={10}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setIsManageDetailExpanded((value) => !value);
              }}
              style={{ width: 32, height: 36, alignItems: 'center', justifyContent: 'center' }}>
              <Reanimated.View style={manageDetailChevronStyle}>
                <RoutineActionIcon name="expand" size={19} color={actionGlyphColor} />
              </Reanimated.View>
            </Pressable>
          ) : null}
          {!manageOnly ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                selected
                  ? t('catalog.removeFromPriorityA11y', { label })
                  : t('catalog.addToPriorityA11y', { label })
              }
              hitSlop={10}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onAddPress();
              }}
              style={styles.catalogAddHit}>
              {selected ? (
                <IconSymbol name="minus.circle.fill" size={18} color={categoryIconColor} />
              ) : (
                <IconSymbol name="plus.circle" size={18} color={muted} />
              )}
            </Pressable>
          ) : null}
        </View>
      </View>
      {manageOnly && manageDetailMounted ? (
        <Reanimated.View style={[styles.catalogManageDetailPanel, manageDetailPanelStyle]}>
            <View
              style={[styles.catalogManageDetail, { borderTopColor: rowLine }]}
              onLayout={(e) => {
                handleManageDetailLayout(e.nativeEvent.layout.height);
              }}>
              <RowColorPaletteBridgeProvider
                tabs={manageColorTabs}
                ink={rowInk}
                muted={rowMuted}
                isDark={isDark}>
                <PriorityBagRowAccordionPanel
                  categoryKey={categoryKey}
                  label={label}
                  ink={rowInk}
                  muted={rowMuted}
                  line={rowLine}
                  surface={rowFaceBg}
                  isDark={isDark}
                />
                {/* 요약이 탭을 붙잡지 못할 때만 폴백 (오늘 탭 DefaultPriorityOrderRow 와 동일) */}
                {manageColorTabs.length > 0 ? (
                  <View style={styles.catalogColorTabsHost}>
                    <RowColorPaletteFallbackHost />
                  </View>
                ) : null}
              </RowColorPaletteBridgeProvider>
            </View>
        </Reanimated.View>
      ) : null}
      {showMealSlotPicker && !manageOnly && onToggleMealSlot ? (
        <Reanimated.View
          pointerEvents={isMealSlotExpanded ? 'auto' : 'none'}
          style={[
            styles.mealSlotPanel,
            mealSlotPanelAnimatedStyle,
            {
              backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.015)',
              borderTopColor: line,
            },
          ]}>
          <CatalogRowMealSlotChips
            selectedSlots={selectedMealSlots ?? []}
            ink={ink}
            muted={muted}
            line={line}
            isDark={isDark}
            disabled={mealSlotPickerDisabled}
            onToggleSlot={onToggleMealSlot}
          />
        </Reanimated.View>
      ) : null}
      {showSpineTimePicker && !manageOnly && onChangeSpineTime && priorityStart && priorityEnd && isSpineTimeExpanded ? (
        <View
          style={[
            styles.spineTimePanel,
            {
              backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.015)',
            },
          ]}>
          <CatalogRowSpineTimePanel
            startMinutes={spineStartMinutes ?? 9 * 60}
            endMinutes={spineEndMinutes ?? 9 * 60 + 30}
            ink={ink}
            muted={muted}
            line={line}
            isDark={isDark}
            disabled={spineTimePickerDisabled}
            priorityStart={priorityStart}
            priorityEnd={priorityEnd}
            onScheduleChange={onChangeSpineTime}
          />
        </View>
      ) : null}
    </View>
  );
}

function CatalogSectionHeader({
  title,
  ink,
  trailing,
  manageOnly = false,
}: {
  title: string;
  ink: string;
  trailing?: ReactNode;
  manageOnly?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View
      style={[
        styles.sectionHeader,
        manageOnly && styles.sectionHeaderManage,
        manageOnly && {
          backgroundColor: 'transparent',
        },
      ]}
      accessibilityRole="header"
      accessibilityLabel={t('catalog.groupA11y', { title })}>
      <View style={styles.sectionHeaderTop}>
        <View style={styles.sectionHeaderTextCol}>
          <ThemedText
            style={[
              styles.sectionTitle,
              manageOnly && styles.sectionTitleManage,
              { color: ink },
            ]}
            numberOfLines={1}>
            {title}
          </ThemedText>
        </View>
        {trailing ? <View style={styles.sectionHeaderTrailing}>{trailing}</View> : null}
      </View>
    </View>
  );
}

function resolveCatalogRowMealSlots(
  key: string,
  inOrder: boolean,
  slotsByKey: Record<string, DayMealSlot[]>,
  fallbackSlot: DayMealSlot,
  overridesByKey: Record<string, DayMealSlot> = {},
): DayMealSlot[] {
  if (!inOrder) {
    const override = overridesByKey[key];
    return override ? [override] : [];
  }
  const explicit = slotsByKey[key];
  if (Array.isArray(explicit) && explicit.length > 0) return explicit;
  return [fallbackSlot];
}

function renderRows(
  cats: PickerCategoryItem[],
  editorial: PriorityCatalogEditorial,
  isDark: boolean,
  priorityCategoryOrder: string[],
  isFocusStarted: boolean,
  onCatalogTap: (key: string) => void,
  onOpenCategorySettings: (key: string) => void,
  onMoveCustomFlow?: (key: string, label: string) => void,
  onDeleteCatalogItem?: (key: string, label: string) => void,
  sectionsCatalogOptions?: {
    prioritySectionsMealSlots: Record<string, DayMealSlot[]>;
    priorityMealSlotOverrides: Record<string, DayMealSlot>;
    defaultMealSlot: DayMealSlot;
    expandedMealSlotKey: string | null;
    onToggleMealSlotExpand: (categoryKey: string) => void;
    onToggleCatalogMealSlot: (categoryKey: string, slot: DayMealSlot) => void;
  },
  spineCatalogOptions?: {
    priorityStart: string;
    priorityEnd: string;
    expandedSpineTimeKey: string | null;
    onToggleSpineTimeExpand: (categoryKey: string) => void;
    onChangeSpineTime: (categoryKey: string, startMinutes: number, endMinutes: number) => void;
    resolveSpineSchedule: (categoryKey: string) => {
      startMinutes: number;
      endMinutes: number;
    };
  },
  manageOnly = false,
  frequencyByKey?: Record<string, number>,
  formatFrequency?: (count: number) => string,
  markColorByKey?: Record<string, PriorityMarkColorId>,
  onSelectMarkColor?: (categoryKey: string, color: PriorityMarkColorId | null) => void,
  faceColorByKey?: Record<string, PostItFaceColorId>,
  onSelectFaceColor?: (categoryKey: string, color: PostItFaceColorId | null) => void,
  inkColorByKey?: Record<string, PostItInkColorId>,
  onSelectInkColor?: (categoryKey: string, color: PostItInkColorId | null) => void,
) {
  const rows = cats.map((cat) => {
    const selected = priorityCategoryOrder.includes(cat.key);
    const slotPickerLocked = isFocusStarted && selected;
    const spineSchedule = spineCatalogOptions?.resolveSpineSchedule(cat.key);
    const frequencyCount =
      frequencyByKey != null
        ? lookupCategoryPlannedDayCount(frequencyByKey, cat.key)
        : 0;
    const frequencySubtitle =
      frequencyCount > 0 && formatFrequency ? formatFrequency(frequencyCount) : null;
    return (
      <SmoothEnter key={cat.key}>
      <CatalogListRow
        categoryKey={cat.key}
        icon={cat.icon}
        label={cat.label}
        subtitle={frequencySubtitle}
        selected={selected}
        ink={editorial.ink}
        muted={editorial.muted}
        line={editorial.line}
        actionBg={editorial.actionBg}
        actionHoverBg={editorial.actionHoverBg}
        shadow={editorial.shadow}
        isDark={isDark}
        isFocusStarted={isFocusStarted}
        onAddPress={() => onCatalogTap(cat.key)}
        onOpenSettings={() => onOpenCategorySettings(cat.key)}
        markColor={
          manageOnly && markColorByKey
            ? resolveCategoryMarkColor(markColorByKey, cat.key)
            : null
        }
        onSelectMarkColor={
          manageOnly && onSelectMarkColor
            ? (color) => onSelectMarkColor(cat.key, color)
            : undefined
        }
        itemFaceColor={
          manageOnly && faceColorByKey ? (faceColorByKey[cat.key] ?? null) : null
        }
        onSelectItemFaceColor={
          manageOnly && onSelectFaceColor
            ? (color) => onSelectFaceColor(cat.key, color)
            : undefined
        }
        itemInkColor={
          manageOnly && inkColorByKey ? (inkColorByKey[cat.key] ?? null) : null
        }
        onSelectItemInkColor={
          manageOnly && onSelectInkColor
            ? (color) => onSelectInkColor(cat.key, color)
            : undefined
        }
        onMoveGroup={
          onMoveCustomFlow ? () => onMoveCustomFlow(cat.key, cat.label) : undefined
        }
        onDeleteItem={
          onDeleteCatalogItem && !isNonDeletableCatalogKey(cat.key) ? () => onDeleteCatalogItem(cat.key, cat.label) : undefined
        }
        showMealSlotPicker={Boolean(sectionsCatalogOptions)}
        selectedMealSlots={
          sectionsCatalogOptions
            ? resolveCatalogRowMealSlots(
              cat.key,
              selected,
              sectionsCatalogOptions.prioritySectionsMealSlots,
              sectionsCatalogOptions.defaultMealSlot,
              sectionsCatalogOptions.priorityMealSlotOverrides,
            )
            : undefined
        }
        mealSlotPickerDisabled={slotPickerLocked}
        isMealSlotExpanded={sectionsCatalogOptions?.expandedMealSlotKey === cat.key}
        onToggleMealSlotExpand={
          sectionsCatalogOptions
            ? () => sectionsCatalogOptions.onToggleMealSlotExpand(cat.key)
            : undefined
        }
        onToggleMealSlot={
          sectionsCatalogOptions
            ? (slot) => sectionsCatalogOptions.onToggleCatalogMealSlot(cat.key, slot)
            : undefined
        }
        showSpineTimePicker={Boolean(spineCatalogOptions)}
        spineStartMinutes={spineSchedule?.startMinutes}
        spineEndMinutes={spineSchedule?.endMinutes}
        spineTimePickerDisabled={slotPickerLocked}
        isSpineTimeExpanded={spineCatalogOptions?.expandedSpineTimeKey === cat.key}
        onToggleSpineTimeExpand={
          spineCatalogOptions
            ? () => spineCatalogOptions.onToggleSpineTimeExpand(cat.key)
            : undefined
        }
        onChangeSpineTime={
          spineCatalogOptions
            ? (startMinutes, endMinutes) =>
              spineCatalogOptions.onChangeSpineTime(cat.key, startMinutes, endMinutes)
            : undefined
        }
        priorityStart={spineCatalogOptions?.priorityStart}
        priorityEnd={spineCatalogOptions?.priorityEnd}
        manageOnly={manageOnly}
        initiallyExpanded={manageOnly}
      />
      </SmoothEnter>
    );
  });
  if (!manageOnly) return rows;
  return <CatalogPostItGrid cats={cats} details={rows} editorial={editorial} isDark={isDark}
    selectedKeys={priorityCategoryOrder} onAdd={onCatalogTap} onOpenCategorySettings={onOpenCategorySettings}
    faceColors={faceColorByKey} inkColors={inkColorByKey}
    frequencyByKey={frequencyByKey} formatFrequency={formatFrequency} />;
}

function CatalogPostItGrid({ cats, details, editorial, isDark, selectedKeys, onAdd, onOpenCategorySettings,
  faceColors, inkColors, frequencyByKey, formatFrequency }: {
  cats: PickerCategoryItem[]; details: ReactNode[]; editorial: PriorityCatalogEditorial;
  isDark: boolean; selectedKeys: string[]; onAdd: (key: string) => void; onOpenCategorySettings: (key: string) => void;
  faceColors?: Record<string, PostItFaceColorId>; inkColors?: Record<string, PostItInkColorId>;
  frequencyByKey?: Record<string, number>; formatFrequency?: (count: number) => string;
}) {
  const { t } = useTranslation();
  const [openKey, setOpenKey] = useState<string | null>(null);
  void useGoalDetailSettingsStore((s) => s.revision);
  const groups = Array.from({ length: Math.ceil(cats.length / 3) }, (_, index) => cats.slice(index * 3, index * 3 + 3));
  return <View style={{ gap: 18, paddingVertical: 12 }}>
    {groups.map((group) => {
      const expandedIndex = cats.findIndex((cat) => cat.key === openKey && group.some((item) => item.key === cat.key));
      return <View key={group[0].key} style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'stretch' }}>
          {group.map((cat) => {
            const face = faceColors?.[cat.key];
            const color = face ? resolvePostItFaceColor(face, isDark) : isDark ? '#363930' : '#F6EED6';
            const ink = resolvePostItInkHex(inkColors?.[cat.key] ?? 'auto', face ?? null, isDark);
            const label = getPickerCategoryLabel(cat.key) || cat.label;
            const expanded = openKey === cat.key;
            const selected = selectedKeys.includes(cat.key);
            return <View key={cat.key} style={{ flex: 1, minWidth: 0 }}>
              <View style={{ backgroundColor: color, minHeight: 150, shadowColor: '#000', shadowOpacity: 0.10, shadowRadius: 3, shadowOffset: { width: 1, height: 3 }, elevation: 2 }}>
                <PaperGrain opacity={0.25} />
                <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded }}
                  onPress={() => {
                    if (cat.key === 'reading') {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      onOpenCategorySettings(cat.key);
                      return;
                    }
                    void Haptics.selectionAsync();
                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                    setOpenKey(expanded ? null : cat.key);
                  }}
                  style={({ pressed }) => ({ minHeight: 150, padding: 8, paddingBottom: 52, alignItems: 'center', opacity: pressed ? 0.65 : 1 })}>
                  <IconSymbol name={resolveCategoryCatalogIcon(cat.key)} size={34} color={ink} />
                  <ThemedText numberOfLines={2} style={{ color: ink, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6 }}>{label}</ThemedText>
                  <ThemedText numberOfLines={1} style={{ color: ink, opacity: 0.6, fontSize: 9, lineHeight: 14, marginTop: 4 }}>
                    {formatFrequency?.(lookupCategoryPlannedDayCount(frequencyByKey ?? {}, cat.key))}
                  </ThemedText>
                  <View style={{ width: 26, height: 2, marginTop: 5, backgroundColor: expanded ? ink : 'transparent' }} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t(selected ? 'catalog.removeFromPriorityA11y' : 'catalog.addToPriorityA11y', { label })}
                  onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onAdd(cat.key); }} style={{ position: 'absolute', bottom: 0, alignSelf: 'center', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <IconSymbol name={selected ? 'minus' : 'plus'} size={18} color={ink} />
                </Pressable>
              </View>
            </View>;
          })}
          {Array.from({ length: 3 - group.length }, (_, index) => <View key={index} style={{ flex: 1 }} />)}
        </View>
        {expandedIndex >= 0 ? <View style={{ backgroundColor: faceColors?.[openKey!] ? resolvePostItFaceColor(faceColors[openKey!], isDark) : isDark ? '#363930' : '#F6EED6', padding: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: editorial.line }}>
          <PaperGrain opacity={0.25} />
          {details[expandedIndex]}
        </View> : null}
      </View>;
    })}
  </View>;
}

type Props = {
  editorial: PriorityCatalogEditorial;
  priorityCategoryOrder: string[];
  /** 집중 구간 시작 후 — 담긴 항목 아이콘 색·펄스 */
  isFocusStarted: boolean;
  onCatalogTap: (key: string) => void;
  onOpenCategorySettings: (categoryKey: string) => void;
  /** 저장된 사용자 플로우(picker용 메타) — 라벨/아이콘 해석에 사용 */
  customFlowPickerItems: PickerCategoryItem[];
  /** 사용자 플로우 ↔ 그룹 매핑(저장소) */
  customFlowEntries: CustomFlowCatalogEntry[];
  /** 사용자 정의 그룹 목록 */
  customGroups: CustomCatalogGroup[];
  isDark: boolean;
  /** 상위 묶음 — 이름 편집 시트 열기 */
  onRenameCustomGroup?: (groupKey: string, currentLabel: string, currentSubtitle: string) => void;
  /** 상위 묶음 — 삭제 확인 후 처리 */
  onDeleteCatalogGroup?: (groupKey: string, currentLabel: string) => void;
  /** 사용자 루틴 — 다른 상위 묶음으로 옮기기 */
  onMoveCustomFlow?: (categoryKey: string, label: string) => void;
  /** 담기 항목 삭제 */
  onDeleteCatalogItem?: (categoryKey: string, label: string) => void;
  /** 시간대 보기 — 행별 구간 선택 */
  sectionsCatalogEnabled?: boolean;
  prioritySectionsMealSlots?: Record<string, DayMealSlot[]>;
  priorityMealSlotOverrides?: Record<string, DayMealSlot>;
  defaultMealSlot?: DayMealSlot;
  onToggleCatalogMealSlot?: (categoryKey: string, slot: DayMealSlot) => void;
  /** 타임라인 보기 — 행별 시작·종료 시각 */
  spineCatalogEnabled?: boolean;
  priorityStart?: string;
  priorityEnd?: string;
  resolveSpineSchedule?: (categoryKey: string) => {
    startMinutes: number;
    endMinutes: number;
  };
  onChangeCatalogSpineTime?: (
    categoryKey: string,
    startMinutes: number,
    endMinutes: number,
  ) => void;
  /** 담기·시간 설정 없이 루틴 목록만 관리 */
  manageOnly?: boolean;
  /** manageOnly — 검색 옆 + 로 새 루틴/묶음 만들기 */
  onCreatePress?: () => void;
};

function GroupSectionBlock({
  section,
  editorial,
  isDark,
  priorityCategoryOrder,
  isFocusStarted,
  onCatalogTap,
  onOpenCategorySettings,
  onRenameCustomGroup,
  onDeleteCatalogGroup,
  onMoveCustomFlow,
  onDeleteCatalogItem,
  isFirst,
  isGroupExpanded = true,
  paintedItemCount,
  onToggleGroupExpand,
  postItFaceColorId = DEFAULT_POST_IT_FACE_COLOR_ID,
  onSelectPostItFaceColor,
  sectionsCatalogOptions,
  spineCatalogOptions,
  manageOnly = false,
}: {
  section: PriorityCatalogGroupSection;
  editorial: PriorityCatalogEditorial;
  isDark: boolean;
  priorityCategoryOrder: string[];
  isFocusStarted: boolean;
  onCatalogTap: (key: string) => void;
  onOpenCategorySettings: (key: string) => void;
  onRenameCustomGroup?: (groupKey: string, currentLabel: string, currentSubtitle: string) => void;
  onDeleteCatalogGroup?: (groupKey: string, currentLabel: string) => void;
  onMoveCustomFlow?: (categoryKey: string, label: string) => void;
  onDeleteCatalogItem?: (categoryKey: string, label: string) => void;
  isFirst: boolean;
  isGroupExpanded?: boolean;
  paintedItemCount?: number;
  onToggleGroupExpand?: () => void;
  /** manageOnly: 이 그룹 포스트잇 면 색 */
  postItFaceColorId?: PostItFaceColorId;
  onSelectPostItFaceColor?: (id: PostItFaceColorId) => void;
  sectionsCatalogOptions?: {
    prioritySectionsMealSlots: Record<string, DayMealSlot[]>;
    priorityMealSlotOverrides: Record<string, DayMealSlot>;
    defaultMealSlot: DayMealSlot;
    expandedMealSlotKey: string | null;
    onToggleMealSlotExpand: (categoryKey: string) => void;
    onToggleCatalogMealSlot: (categoryKey: string, slot: DayMealSlot) => void;
  };
  spineCatalogOptions?: {
    priorityStart: string;
    priorityEnd: string;
    expandedSpineTimeKey: string | null;
    onToggleSpineTimeExpand: (categoryKey: string) => void;
    onChangeSpineTime: (categoryKey: string, startMinutes: number, endMinutes: number) => void;
    resolveSpineSchedule: (categoryKey: string) => {
      startMinutes: number;
      endMinutes: number;
    };
  };
  manageOnly?: boolean;
}) {
  const { t } = useTranslation();
  const groupAccordion = useMeasuredAccordion(isGroupExpanded);
  const faceUsesLightInk = manageOnly && postItFaceUsesLightInk(postItFaceColorId, isDark);
  const faceInk = manageOnly
    ? resolvePostItFaceInk(postItFaceColorId, editorial.ink, isDark)
    : editorial.ink;
  const faceMuted = manageOnly
    ? resolvePostItFaceMuted(postItFaceColorId, editorial.muted, isDark)
    : editorial.muted;
  const faceEditorial: PriorityCatalogEditorial = manageOnly
    ? {
        ...editorial,
        ink: faceInk,
        muted: faceMuted,
        line: faceUsesLightInk ? 'rgba(255,255,255,0.22)' : editorial.line,
        shadow: isDark ? SOFT_SOLID_SHADOW_DARK : SOFT_SOLID_SHADOW_LIGHT,
      }
    : editorial;
  const headerIconColor = '#000000';
  const headerBtnBorder = 'transparent';
  const headerBtnBg = '#FFFFFF';
  const headerActionInk = '#000000';

  const groupHeaderTrailing = (
    <View style={styles.customGroupHeaderActions}>
      {onRenameCustomGroup ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('catalog.editGroupA11y')}
          hitSlop={8}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onRenameCustomGroup(
              section.groupKey,
              section.title,
              section.subtitle ?? '',
            );
          }}
          style={({ pressed }) => [
            manageOnly ? styles.customGroupHeaderIconBtnManage : styles.customGroupHeaderIconBtn,
            {
              borderColor: headerBtnBorder,
              backgroundColor: headerBtnBg,
            },
            manageOnly && pressed && { opacity: 0.92 },
          ]}>
          <IconSymbol name="pencil" size={13} color={headerIconColor} />
        </Pressable>
      ) : null}
      {onDeleteCatalogGroup ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('catalog.deleteGroupA11y')}
          hitSlop={8}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onDeleteCatalogGroup(section.groupKey, section.title);
          }}
          style={({ pressed }) => [
            manageOnly ? styles.customGroupHeaderIconBtnManage : styles.customGroupHeaderIconBtn,
            {
              borderColor: headerBtnBorder,
              backgroundColor: headerBtnBg,
            },
            manageOnly && pressed && { opacity: 0.92 },
          ]}>
          <IconSymbol name="trash" size={13} color={headerIconColor} />
        </Pressable>
      ) : null}
      {manageOnly ? (
        <BrutalActionButton
          accessibilityLabel={
            isGroupExpanded
              ? t('dayPlan.collapseA11y', { label: section.title })
              : t('dayPlan.expandA11y', { label: section.title })
          }
          borderColor={headerBtnBorder}
          backgroundColor={headerBtnBg}
          pressedBg={headerBtnBg}
          shadowColor={isDark ? ACTION_SOFT_SHADOW_DARK : ACTION_SOFT_SHADOW_LIGHT}
          soft
          width={50}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onToggleGroupExpand?.();
          }}>
          <View style={styles.groupExpandRow}>
            <ThemedText style={[styles.groupExpandCount, { color: headerActionInk }]}>
              {section.items.length}
            </ThemedText>
            <Reanimated.View style={groupAccordion.chevronStyle}>
              <IconSymbol name="chevron.down" size={11} color={headerActionInk} />
            </Reanimated.View>
          </View>
        </BrutalActionButton>
      ) : null}
    </View>
  );

  const postItFaceColor = resolvePostItFaceColor(postItFaceColorId, isDark);

  const listRows =
    groupAccordion.mounted && section.items.length > 0
      ? renderRows(
          section.items.slice(0, paintedItemCount ?? section.items.length),
          faceEditorial,
          isDark,
          priorityCategoryOrder,
          isFocusStarted,
          onCatalogTap,
          onOpenCategorySettings,
          onMoveCustomFlow,
          onDeleteCatalogItem,
          sectionsCatalogOptions,
          spineCatalogOptions,
          manageOnly,
        )
      : null;

  return (
    <View style={[styles.sectionBlock, !isFirst && styles.sectionBlockFollows]}>
      {manageOnly ? (
        <PostItCardShell
          isDark={isDark}
          faceColor={postItFaceColor}
          shadowColor={isDark ? ACTION_SOFT_SHADOW_DARK : ACTION_SOFT_SHADOW_LIGHT}
          shadowOffset={ACTION_SHADOW}
          borderColor={
            postItFaceColorId === 'white' && !isDark ? 'rgba(0,0,0,0.16)' : undefined
          }
          borderWidth={postItFaceColorId === 'white' && !isDark ? StyleSheet.hairlineWidth : 0}>
          <CatalogSectionHeader
            title={section.title}
            ink={faceInk}
            manageOnly={manageOnly}
            trailing={groupHeaderTrailing}
          />
          {onSelectPostItFaceColor ? (
            <View style={styles.headerPostItChips}>
              <ColorPaletteAccordion
                ink={faceInk}
                isDark={isDark}
                shadowColor={faceEditorial.shadow ?? (isDark ? SOFT_SOLID_SHADOW_DARK : SOFT_SOLID_SHADOW_LIGHT)}>
                <PostItFaceColorChips
                  compact
                  collapsible={false}
                  selectedId={postItFaceColorId}
                  isDark={isDark}
                  ink={faceInk}
                  shadowColor={faceEditorial.shadow ?? (isDark ? SOFT_SOLID_SHADOW_DARK : SOFT_SOLID_SHADOW_LIGHT)}
                  onSelect={onSelectPostItFaceColor}
                />
              </ColorPaletteAccordion>
            </View>
          ) : null}
          {groupAccordion.mounted ? (
            <Reanimated.View style={[styles.groupAccordionPanel, groupAccordion.panelStyle]}>
              <View
                style={styles.groupAccordionBody}
                onLayout={(event) => {
                  groupAccordion.onContentLayout(event.nativeEvent.layout.height);
                }}>
                <View
                  style={[
                    styles.listShell,
                    styles.listShellManage,
                    {
                      borderTopColor: faceUsesLightInk
                        ? 'rgba(255,255,255,0.22)'
                        : isDark
                          ? 'rgba(241,239,255,0.22)'
                          : 'rgba(24,26,46,0.12)',
                    },
                  ]}>
                  {listRows}
                  {(paintedItemCount ?? section.items.length) < section.items.length ? (
                    <ListRowSkeletonStack
                      count={section.items.length - (paintedItemCount ?? section.items.length)}
                      isDark={isDark}
                    />
                  ) : null}
                </View>
              </View>
            </Reanimated.View>
          ) : null}
        </PostItCardShell>
      ) : (
        <>
          <CatalogSectionHeader
            title={section.title}
            ink={editorial.ink}
            manageOnly={manageOnly}
            trailing={
              onRenameCustomGroup || onDeleteCatalogGroup ? groupHeaderTrailing : undefined
            }
          />
          <View style={[styles.listShell, { borderTopColor: editorial.line }]}>
            {section.items.length > 0
              ? renderRows(
                  section.items.slice(0, paintedItemCount ?? section.items.length),
                  editorial,
                  isDark,
                  priorityCategoryOrder,
                  isFocusStarted,
                  onCatalogTap,
                  onOpenCategorySettings,
                  onMoveCustomFlow,
                  onDeleteCatalogItem,
                  sectionsCatalogOptions,
                  spineCatalogOptions,
                  manageOnly,
                )
              : null}
            {paintedItemCount != null && paintedItemCount < section.items.length ? (
              <ListRowSkeletonStack
                count={section.items.length - paintedItemCount}
                isDark={isDark}
              />
            ) : null}
          </View>
        </>
      )}
    </View>
  );
}

/** 오늘 우선 순위에 담을 수 있는 항목 — 상위 그룹별 카탈로그 */
export function PriorityCatalogPanel({
  editorial,
  priorityCategoryOrder,
  isFocusStarted,
  onCatalogTap,
  onOpenCategorySettings,
  customFlowPickerItems,
  customFlowEntries,
  customGroups,
  isDark,
  onRenameCustomGroup,
  onDeleteCatalogGroup,
  onMoveCustomFlow,
  onDeleteCatalogItem,
  sectionsCatalogEnabled = false,
  prioritySectionsMealSlots = {},
  priorityMealSlotOverrides = {},
  defaultMealSlot = 'morning',
  onToggleCatalogMealSlot,
  spineCatalogEnabled = false,
  priorityStart = '09:00',
  priorityEnd = '22:00',
  resolveSpineSchedule,
  onChangeCatalogSpineTime,
  manageOnly = false,
  onCreatePress,
}: Props) {
  const { t } = useTranslation();
  const [expandedMealSlotKey, setExpandedMealSlotKey] = useState<string | null>(null);
  const [expandedSpineTimeKey, setExpandedSpineTimeKey] = useState<string | null>(null);
  const [postItFaceByGroup, setPostItFaceByGroup] = useState<PostItFaceColorByGroup>(
    () => loadPostItFaceColorByGroup(),
  );
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<string>>(() =>
    manageOnly ? loadRoutineCatalogCollapsedGroupIds() : new Set(),
  );
  const [catalogSearchQuery, setCatalogSearchQuery] = useState('');
  const [catalogNickname, setCatalogNickname] = useState(() => readRoutineTabLabels().catalog ?? null);
  useEffect(() => subscribeRoutineTabLabels(() => setCatalogNickname(readRoutineTabLabels().catalog ?? null)), []);
  const searchPlaceholder = catalogNickname
    ? t('catalog.searchPlaceholderNamed', { name: catalogNickname, object: objectParticle(catalogNickname) })
    : t('catalog.searchPlaceholder');
  const createRoutineLabel = catalogNickname
    ? t('catalog.createRoutineBtnNamed', { name: catalogNickname })
    : t('catalog.createRoutineBtn');
  const collapsedGroupIdsRef = useRef(collapsedGroupIds);
  useLayoutEffect(() => {
    collapsedGroupIdsRef.current = collapsedGroupIds;
  });

  const routineHistoryPlannedKeysByDate = useDayPlanDraftStore(
    (s) => s.routineHistoryPlannedKeysByDate,
  );
  const priorityCategoryImportance = useDayPlanDraftStore((s) => s.priorityCategoryImportance);
  const setPriorityCategoryMarkColor = useDayPlanDraftStore((s) => s.setPriorityCategoryMarkColor);
  const priorityCategoryFaceColor = useDayPlanDraftStore((s) => s.priorityCategoryFaceColor);
  const setPriorityCategoryFaceColor = useDayPlanDraftStore((s) => s.setPriorityCategoryFaceColor);
  const priorityCategoryInkColor = useDayPlanDraftStore((s) => s.priorityCategoryInkColor);
  const setPriorityCategoryInkColor = useDayPlanDraftStore((s) => s.setPriorityCategoryInkColor);

  useEffect(() => {
    if (!manageOnly) return;
    useDayPlanDraftStore.getState().hydrate();
  }, [manageOnly]);

  const frequencyByKey = useMemo(() => {
    if (!manageOnly) return {};
    return sumCategoryPlannedDaysInRange(
      routineHistoryPlannedKeysByDate,
      getLocalDateKey(),
      30,
      addDaysToLocalDateKey,
    );
  }, [manageOnly, routineHistoryPlannedKeysByDate]);

  const onSelectCatalogMarkColor = useCallback(
    (categoryKey: string, color: PriorityMarkColorId | null) => {
      setPriorityCategoryMarkColor(categoryKey, color);
    },
    [setPriorityCategoryMarkColor],
  );

  const onSelectCatalogFaceColor = useCallback(
    (categoryKey: string, color: PostItFaceColorId | null) => {
      setPriorityCategoryFaceColor(categoryKey, color);
    },
    [setPriorityCategoryFaceColor],
  );

  const onSelectCatalogInkColor = useCallback(
    (categoryKey: string, color: PostItInkColorId | null) => {
      setPriorityCategoryInkColor(categoryKey, color);
    },
    [setPriorityCategoryInkColor],
  );

  const onSelectPostItFaceColor = useCallback((groupKey: string, id: PostItFaceColorId) => {
    setPostItFaceByGroup(savePostItFaceColorForGroup(groupKey, id));
  }, []);

  const onToggleMealSlotExpand = useCallback((categoryKey: string) => {
    setExpandedMealSlotKey((prev) => (prev === categoryKey ? null : categoryKey));
    setExpandedSpineTimeKey(null);
  }, []);

  const handleToggleCatalogMealSlot = useCallback(
    (categoryKey: string, slot: DayMealSlot) => {
      onToggleCatalogMealSlot?.(categoryKey, slot);
      setExpandedMealSlotKey(null);
    },
    [onToggleCatalogMealSlot],
  );

  const onToggleSpineTimeExpand = useCallback((categoryKey: string) => {
    setExpandedSpineTimeKey((prev) => (prev === categoryKey ? null : categoryKey));
    setExpandedMealSlotKey(null);
  }, []);
  const categoryLabelEpoch = useGoalDetailSettingsStore((s) => s.revision);

  const visibleCatalogCategories = useMemo(() => {
    void categoryLabelEpoch;
    return filterCatalogPickerCategories(PICKER_CATEGORIES).map((item) => ({
      ...item,
      label: getPickerCategoryLabel(item.key),
      icon: resolveCategoryCatalogIcon(item.key),
    }));
  }, [categoryLabelEpoch]);

  const { groupSections } = useMemo(
    () =>
      buildPriorityCatalogSections({
        available: visibleCatalogCategories,
        customFlowPickerItems,
        customFlowEntries,
        customGroups,
      }),
    [visibleCatalogCategories, customFlowPickerItems, customFlowEntries, customGroups],
  );

  const flatManageItems = useMemo(
    () => (manageOnly ? flattenPriorityCatalogItems(groupSections) : []),
    [groupSections, manageOnly],
  );

  const sortedFlatManageItems = useMemo(() => {
    if (!manageOnly) return flatManageItems;
    return [...flatManageItems].sort((a, b) => {
      const ca = lookupCategoryPlannedDayCount(frequencyByKey, a.key);
      const cb = lookupCategoryPlannedDayCount(frequencyByKey, b.key);
      if (cb !== ca) return cb - ca;
      return a.label.localeCompare(b.label, 'ko');
    });
  }, [flatManageItems, frequencyByKey, manageOnly]);

  const filteredFlatManageItems = useMemo(
    () =>
      manageOnly
        ? filterPickerItemsByQuery(sortedFlatManageItems, catalogSearchQuery)
        : sortedFlatManageItems,
    [catalogSearchQuery, manageOnly, sortedFlatManageItems],
  );

  const catalogSearchActive = manageOnly && catalogSearchQuery.trim().length > 0;
  const catalogPaintTotal = catalogSearchActive
    ? filteredFlatManageItems.length
    : groupSections.reduce((n, section) => {
        const expanded = manageOnly ? !collapsedGroupIds.has(section.groupKey) : true;
        return expanded ? n + section.items.length : n;
      }, 0);
  const catalogPaintLimit = useChunkedPaintLimit(catalogPaintTotal);
  const paintedCountByGroupKey = useMemo(() => {
    const next = new Map<string, number>();
    let remain = catalogPaintLimit;
    for (const section of groupSections) {
      const expanded = manageOnly ? !collapsedGroupIds.has(section.groupKey) : true;
      if (!expanded) {
        next.set(section.groupKey, 0);
        continue;
      }
      const take = Math.min(section.items.length, Math.max(0, remain));
      next.set(section.groupKey, take);
      remain -= take;
    }
    return next;
  }, [catalogPaintLimit, collapsedGroupIds, groupSections, manageOnly]);

  const formatFrequency = useCallback(
    (count: number) => t('catalog.frequencyRecent30', { count }),
    [t],
  );

  const visibleGroupKeysKey = useMemo(
    () => groupSections.map((section) => section.groupKey).join('\0'),
    [groupSections],
  );

  useDraftReset([manageOnly, visibleGroupKeysKey], () => {
    if (!manageOnly || !visibleGroupKeysKey) return;
    const ids = visibleGroupKeysKey.split('\0').filter(Boolean);
    const pruned = new Set([...loadRoutineCatalogCollapsedGroupIds()].filter(id => ids.includes(id)));
    setCollapsedGroupIds((prev) => {
      if (pruned.size === prev.size && [...pruned].every((id) => prev.has(id))) return prev;
      return pruned;
    });
  });
  useEffect(() => {
    if (manageOnly && visibleGroupKeysKey) pruneRoutineCatalogCollapsedGroupIds(visibleGroupKeysKey.split('\0').filter(Boolean));
  }, [manageOnly, visibleGroupKeysKey]);

  const onToggleGroupExpand = useCallback(
    (groupKey: string) => {
      if (!manageOnly) return;
      const collapsing = !collapsedGroupIdsRef.current.has(groupKey);
      setRoutineCatalogGroupCollapsed(groupKey, collapsing);
      setCollapsedGroupIds((prev) => {
        const next = new Set(prev);
        if (collapsing) next.add(groupKey);
        else next.delete(groupKey);
        return next;
      });
    },
    [manageOnly],
  );

  const sectionsCatalogOptions = useMemo(
    () =>
      sectionsCatalogEnabled && onToggleCatalogMealSlot
        ? {
          prioritySectionsMealSlots,
          priorityMealSlotOverrides,
          defaultMealSlot,
          expandedMealSlotKey,
          onToggleMealSlotExpand,
          onToggleCatalogMealSlot: handleToggleCatalogMealSlot,
        }
        : undefined,
    [
      defaultMealSlot,
      expandedMealSlotKey,
      handleToggleCatalogMealSlot,
      onToggleCatalogMealSlot,
      onToggleMealSlotExpand,
      priorityMealSlotOverrides,
      prioritySectionsMealSlots,
      sectionsCatalogEnabled,
    ],
  );

  const spineCatalogOptions = useMemo(
    () =>
      spineCatalogEnabled && resolveSpineSchedule && onChangeCatalogSpineTime
        ? {
          priorityStart,
          priorityEnd,
          expandedSpineTimeKey,
          onToggleSpineTimeExpand,
          onChangeSpineTime: onChangeCatalogSpineTime,
          resolveSpineSchedule,
        }
        : undefined,
    [
      expandedSpineTimeKey,
      onChangeCatalogSpineTime,
      onToggleSpineTimeExpand,
      priorityEnd,
      priorityStart,
      resolveSpineSchedule,
      spineCatalogEnabled,
    ],
  );

  if (manageOnly) {
    const faceUsesLightInk = false;
    const faceInk = editorial.ink;
    const faceMuted = editorial.muted;
    const faceEditorial = editorial;
    return (
      <View style={styles.root}>
        <View>
          <View style={styles.flatSearchPad}>
            <View style={styles.flatSearchRow}>
              <View style={styles.flatSearchShell}>
                <View
                  style={[
                    styles.flatSearchFace,
                    {
                      backgroundColor: '#FFFFFF',
                    },
                  ]}>
                  <IconSymbol
                    name="magnifyingglass"
                    size={14}
                    color={faceUsesLightInk ? 'rgba(0,0,0,0.55)' : faceMuted}
                  />
                  <View style={styles.flatSearchInputWrap}>
                    {catalogSearchQuery.length === 0 ? (
                      <ThemedText
                        pointerEvents="none"
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                        style={[
                          styles.flatSearchPlaceholder,
                          {
                            color: faceUsesLightInk
                              ? 'rgba(0,0,0,0.45)'
                              : faceMuted,
                          },
                        ]}>
                        {searchPlaceholder}
                      </ThemedText>
                    ) : null}
                    <ThemedTextInput
                      value={catalogSearchQuery}
                      onChangeText={setCatalogSearchQuery}
                      placeholder=""
                      returnKeyType="search"
                      autoCorrect={false}
                      autoCapitalize="none"
                      clearButtonMode="never"
                      underlineColorAndroid="transparent"
                      accessibilityLabel={t('catalog.searchA11y')}
                      style={[
                        styles.flatSearchInput,
                        { color: faceUsesLightInk ? '#111111' : faceInk },
                      ]}
                    />
                  </View>
                  {catalogSearchQuery.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('catalog.clearSearchA11y')}
                      hitSlop={8}
                      onPress={() => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setCatalogSearchQuery('');
                      }}
                      style={styles.flatSearchClear}>
                      <IconSymbol
                        name="xmark.circle.fill"
                        size={16}
                        color={faceUsesLightInk ? 'rgba(0,0,0,0.45)' : faceMuted}
                      />
                    </Pressable>
                  ) : null}
                </View>
              </View>
              {onCreatePress ? (
                <View
                  style={[
                    styles.flatSearchAddShell,
                    { marginRight: ACTION_SHADOW, marginBottom: ACTION_SHADOW },
                  ]}>
                  <View
                    pointerEvents="none"
                    style={[
                      styles.flatSearchAddShadow,
                      {
                        backgroundColor: isDark
                          ? ACTION_SOFT_SHADOW_DARK
                          : ACTION_SOFT_SHADOW_LIGHT,
                        transform: [
                          { translateX: ACTION_SHADOW },
                          { translateY: ACTION_SHADOW },
                        ],
                      },
                    ]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('catalog.createRoutineA11y')}
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                      onCreatePress();
                    }}
                    style={({ pressed }) => [
                      styles.flatSearchAddFace,
                      {
                        backgroundColor: isDark ? RetroFlatColors.dark.surfaceAlt : '#FFFFFF',
                      },
                      pressed && styles.flatSearchAddPressed,
                    ]}>
                    <ThemedText
                      style={[
                        styles.flatSearchAddLabel,
                        { color: faceUsesLightInk ? '#111111' : faceInk },
                      ]}
                      numberOfLines={1}>
                      {createRoutineLabel}
                    </ThemedText>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </View>
          <View style={{ paddingHorizontal: 6, paddingBottom: 8 }}>
            {filteredFlatManageItems.length > 0 ? (
              <>
                {renderRows(
                  filteredFlatManageItems.slice(0, catalogPaintLimit),
                  faceEditorial,
                  isDark,
                  priorityCategoryOrder,
                  isFocusStarted,
                  onCatalogTap,
                  onOpenCategorySettings,
                  onMoveCustomFlow,
                  onDeleteCatalogItem,
                  undefined,
                  undefined,
                  true,
                  frequencyByKey,
                  formatFrequency,
                  priorityCategoryImportance,
                  onSelectCatalogMarkColor,
                  priorityCategoryFaceColor,
                  onSelectCatalogFaceColor,
                  priorityCategoryInkColor,
                  onSelectCatalogInkColor,
                )}
                {filteredFlatManageItems.length > catalogPaintLimit ? (
                  <ListRowSkeletonStack
                    count={filteredFlatManageItems.length - catalogPaintLimit}
                    isDark={isDark}
                  />
                ) : null}
              </>
            ) : (
              <ThemedText style={[styles.flatSearchEmpty, { color: faceMuted }]}>
                {catalogSearchQuery.trim().length > 0
                  ? t('catalog.searchEmpty')
                  : t('catalog.listEmpty')}
              </ThemedText>
            )}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {groupSections.map((section, index) => (
        <GroupSectionBlock
          key={section.groupKey}
          section={section}
          editorial={editorial}
          isDark={isDark}
          priorityCategoryOrder={priorityCategoryOrder}
          isFocusStarted={isFocusStarted}
          onCatalogTap={onCatalogTap}
          onOpenCategorySettings={onOpenCategorySettings}
          onRenameCustomGroup={onRenameCustomGroup}
          onDeleteCatalogGroup={onDeleteCatalogGroup}
          onMoveCustomFlow={onMoveCustomFlow}
          onDeleteCatalogItem={onDeleteCatalogItem}
          sectionsCatalogOptions={sectionsCatalogOptions}
          spineCatalogOptions={spineCatalogOptions}
          manageOnly={manageOnly}
          postItFaceColorId={
            manageOnly
              ? (postItFaceByGroup[section.groupKey] ?? DEFAULT_POST_IT_FACE_COLOR_ID)
              : undefined
          }
          onSelectPostItFaceColor={
            manageOnly
              ? (id) => onSelectPostItFaceColor(section.groupKey, id)
              : undefined
          }
          isFirst={index === 0}
          isGroupExpanded={manageOnly ? !collapsedGroupIds.has(section.groupKey) : true}
          paintedItemCount={
            paintedCountByGroupKey.get(section.groupKey) ?? section.items.length
          }
          onToggleGroupExpand={
            manageOnly ? () => onToggleGroupExpand(section.groupKey) : undefined
          }
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    overflow: 'visible',
  },
  sectionBlock: {
    width: '100%',
  },
  sectionBlockFollows: {
    marginTop: 22,
  },
  sectionGroupShell: {
    borderWidth: RETRO_BORDER_WIDTH,
    overflow: 'hidden',
  },
  sectionHeader: {
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sectionHeaderManage: {
    marginBottom: 0,
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 12,
  },
  sectionHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionHeaderTextCol: {
    flex: 1,
    minWidth: 0,
  },
  sectionHeaderTrailing: {
    paddingTop: 0,
  },
  customGroupHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customGroupHeaderIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customGroupHeaderIconBtnManage: {
    width: 32,
    height: 32,
    borderRadius: 0,
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.28,
    lineHeight: 18,
  },
  sectionTitleManage: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.28,
    lineHeight: 18,
    textTransform: 'none',
  },
  listShell: {
    width: '100%',
    borderTopWidth: 1,
    paddingBottom: 2,
  },
  listShellManage: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: 4,
    paddingHorizontal: 6,
    backgroundColor: 'transparent',
  },
  listShellManageFlat: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
    paddingBottom: 8,
  },
  flatSearchPad: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 2,
  },
  flatSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flatSearchShell: {
    position: 'relative',
    flex: 1,
    minWidth: 0,
  },
  flatSearchFace: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 12,
    borderWidth: 0,
    borderRadius: RETRO_RADIUS,
    zIndex: 1,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
      },
      android: { elevation: 2 },
      default: {},
    }),
  },
  flatSearchInputWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    position: 'relative',
  },
  flatSearchPlaceholder: {
    position: 'absolute',
    left: 0,
    right: 0,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.15,
    textDecorationLine: 'none',
  },
  flatSearchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    margin: 0,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.15,
    borderWidth: 0,
    borderTopWidth: 0,
    borderBottomWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    backgroundColor: 'transparent',
    textDecorationLine: 'none',
    ...Platform.select({
      android: { includeFontPadding: false, textAlignVertical: 'center' },
      default: {},
    }),
  },
  flatSearchClear: {
    padding: 2,
  },
  flatSearchAddShell: {
    position: 'relative',
    flexShrink: 0,
  },
  flatSearchAddShadow: {
    ...StyleSheet.absoluteFill,
    borderRadius: RETRO_RADIUS,
  },
  flatSearchAddFace: {
    minHeight: 40,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RETRO_RADIUS,
    zIndex: 1,
  },
  flatSearchAddLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: -0.3,
    lineHeight: 16,
  },
  flatSearchAddPressed: {
    transform: [{ translateY: 1 }],
  },
  flatSearchEmpty: {
    paddingHorizontal: 10,
    paddingVertical: 18,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 18,
  },
  flatFaceChipsPad: {
    paddingTop: 4,
    paddingBottom: 4,
  },
  headerPostItChips: {
    paddingBottom: 6,
  },
  groupAccordionPanel: {
    position: 'relative',
    width: '100%',
    alignSelf: 'stretch',
  },
  groupAccordionBody: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    width: '100%',
  },
  groupExpandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    flexShrink: 0,
  },
  groupExpandCount: {
    fontSize: 10,
    fontWeight: '700',
  },
  catalogRowWrap: {
    borderBottomWidth: 1,
    paddingBottom: 6,
  },
  catalogRowWrapManage: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 0,
    /** 면색 유무와 관계없이 아이콘 열을 같은 x에 맞춤 */
    paddingHorizontal: 8,
  },
  catalogIconSlot: {
    width: 36 + ACTION_SHADOW,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  catalogManageDetailPanel: {
    width: '100%',
    alignSelf: 'stretch',
  },
  catalogManageDetail: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  catalogColorTabsHost: {
    marginBottom: 10,
    gap: 10,
  },
  catalogImportanceChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catalogImportanceChipShell: {
    position: 'relative',
  },
  catalogImportanceChipShadow: {
    ...StyleSheet.absoluteFill,
    borderRadius: 6,
  },
  catalogImportanceChipFace: {
    ...StyleSheet.absoluteFill,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealSlotPanel: {
    marginTop: -2,
    paddingTop: 4,
    paddingBottom: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  spineTimePanel: {
    marginTop: -2,
    paddingTop: 4,
    paddingBottom: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    paddingHorizontal: 0,
  },
  catalogRowManage: {
    paddingVertical: 0,
  },
  catalogRowMainHit: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
    paddingVertical: 10,
  },
  catalogRowMainHitManage: {
    paddingVertical: 10,
    gap: 10,
  },
  catalogIconBoxShell: {
    position: 'relative',
    width: 36,
    height: 36,
  },
  catalogIconBoxShadow: {
    ...StyleSheet.absoluteFill,
    borderRadius: 0,
  },
  catalogIconBox: {
    width: 36,
    height: 36,
    borderRadius: 0,
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    overflow: 'hidden',
  },
  catalogIconBoxManageSoft: {
    borderRadius: 0,
    borderWidth: 0,
  },
  catalogRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 2,
  },
  catalogRowActionsManage: {
    gap: 8,
    paddingLeft: 4,
  },
  catalogSettingsBtn: {
    minWidth: 32,
    height: 32,
    borderRadius: 0,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  brutalBtnShell: {
    position: 'relative',
  },
  catalogSettingsBtnManage: {
    width: 32,
    height: 32,
    borderRadius: 0,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    backgroundColor: '#FFFFFF',
  },
  catalogSettingsBtnManageSoft: {
    width: 32,
    height: 32,
    borderRadius: 0,
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    backgroundColor: '#FFFFFF',
  },
  brutalBtnShadow: {
    ...StyleSheet.absoluteFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 0,
  },
  catalogAddHit: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catalogRowTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  catalogRowTitleMark: {
    position: 'relative',
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  catalogRowTitleHighlight: {
    position: 'absolute',
    left: -2,
    right: -2,
    bottom: -1,
    height: 7,
    borderRadius: 0,
    zIndex: 0,
  },
  catalogRowTitleText: {
    zIndex: 1,
  },
  catalogRowLabel: {
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  catalogRowLabelManage: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: -0.2,
    lineHeight: 16,
  },
  catalogRowSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: -0.1,
    lineHeight: 14,
  },
  catalogRowSubtitleManage: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    lineHeight: 13,
    marginTop: 1,
  },
  catalogMedicineBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWrap: {
    paddingVertical: 24,
    paddingHorizontal: 8,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  emptyHint: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    textAlign: 'center',
    maxWidth: 320,
    alignSelf: 'center',
  },
});
