import { useDraftReset } from '@shared/lib/hooks/useDraftReset';
import { WINTER_CAFE, winterCafeColors } from '../model/winterCafe';
import { WinterCafeArtwork } from './WinterCafeArtwork';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { CafeArtwork, cafePaper } from './CafeArtwork';
import { ThemedText } from '@shared/ui/themed-text';
import { PosterCalendarDateMark } from './PosterCalendarDateMark';
import { posterCollectionTheme } from '../model/posterCollectionThemes';
import { IllustrationPlanner } from './IllustrationPlanner';
import type { PlannerControls } from '../model/illustrationPlanner';
import type { DeviceEvent } from '@features/apple-calendar/calendarDates';
import { DateInk } from './CalendarRangePlans';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { calendarPhotoFrame, HeroCalendarPhoto } from './HeroCalendarPhoto';
import { CalendarPaper } from './HeroCalendarDesigns';
import { applyHeroCalendarDesign, CITY_CALENDAR_THEMES, DEFAULT_HERO_CALENDAR_DESIGN, readHeroCalendarDesign, useHeroCalendarDesign } from '../model/heroCalendarDesign';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { useCalendarWidgetImageReady } from '../model/calendarWidgetRenderReady';
import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { Platform, Pressable, Text, View } from 'react-native';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { CALENDAR_CONTRAST } from '../lib/illustrationCalendarContrast';
import { calendarCellContents, calendarRegionFrame, fitCalendarArtwork } from '../lib/illustrationCalendarGeometry';
import { CALENDAR_ARTWORK_LAYOUTS, CALENDAR_GRID_LAYOUTS } from '../lib/illustrationCalendarLayouts';
import { getLoadedIllustrationCalendarAssets, loadIllustrationCalendarAssets, type CalendarAssets } from '../lib/illustrationCalendarAssets';
import { resolveHeroArtworkUri } from '../lib/heroArtworkUri';
import { groupCalendarDiaries } from '../lib/heroCalendar';
import type { ComicDiary } from '../lib/heroDiaryStorage';

const SERIF = Platform.OS === 'ios' ? 'Baskerville' : 'serif';
const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const DEFAULT_THEME = '01-rush-hour-commute';
export const LAYOUTS = CALENDAR_GRID_LAYOUTS;

export function illustrationCellFrame(themeId: string, slot: number, width: number, height: number) {
  const [left, top, gridWidth, gridHeight] = LAYOUTS[themeId] ?? LAYOUTS[DEFAULT_THEME];
  const row = Math.floor(slot / 7), col = slot % 7;
  return { left: (left + col * gridWidth / 7) * width, top: (top + row * gridHeight / 6) * height, width: gridWidth / 7 * width, height: gridHeight / 6 * height };
}

export function illustrationMonthCells(month: Date) {
  const year = month.getFullYear(), m = month.getMonth();
  const offset = (new Date(year, m, 1, 12).getDay() + 6) % 7;
  const count = new Date(year, m + 1, 0, 12).getDate();
  return Array.from({ length: 42 }, (_, slot) => {
    const day = slot - offset + 1;
    return day > 0 && day <= count ? new Date(year, m, day, 12) : null;
  });
}

type Props = {
  planner?: PlannerControls;
  tabAccent?: string;
  linkedEvents?: DeviceEvent[];
  agendaLinkedEvents?: DeviceEvent[];
  widget?: boolean;
  bottomInset?: number;
  eventDates?: string[];
  width: number;
  height: number;
  month: Date;
  today: Date;
  selectedDate?: string;
  diaries: ComicDiary[];
  hideMonthHeading?: boolean;
  themeId?: string;
  topInset?: number;
  onSelectDate: (date: string) => void;
  onMoveMonth?: (delta: number) => void;
  onNavigate?: (tab: 'history' | 'index') => void;
  onChangeMode?: () => void;
};

export function HeroIllustrationCalendar(props: Props) {
  const selectedDesign = useHeroCalendarDesign();
  const onWidgetReady = useCalendarWidgetImageReady();
  const themeId = props.themeId ?? CITY_CALENDAR_THEMES.find(theme => theme.design === selectedDesign)?.themeId ?? DEFAULT_THEME;
  const winterCafe = themeId === WINTER_CAFE;
  const poster = posterCollectionTheme(themeId);
  const [loaded, setLoaded] = useState(() => ({ themeId, assets: getLoadedIllustrationCalendarAssets(themeId) }));
  const [cafeSpace, setCafeSpace] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  useDraftReset([themeId], () => { setFailed(false); }, { onMount: false });
  useEffect(() => {
    let active = true;
    loadIllustrationCalendarAssets(themeId).then(assets => { if (active) setLoaded({ themeId, assets }); }).catch(() => {
      if (!active) return;
      setFailed(true);
      const selected = readHeroCalendarDesign();
      const selectedTheme = CITY_CALENDAR_THEMES.find(theme => theme.design === selected)?.themeId;
      // A missing gallery preview must not reset a different, working selection.
      if (selectedTheme === themeId || selected === 'illustration') applyHeroCalendarDesign(DEFAULT_HERO_CALENDAR_DESIGN);
    });
    return () => { active = false; };
  }, [themeId]);
  const assets = loaded.themeId === themeId ? loaded.assets : getLoadedIllustrationCalendarAssets(themeId);
  if (failed) return <CalendarPaper widgetSize={props.widget ? (props.height > props.width ? 'large' : 'small') : undefined} design={DEFAULT_HERO_CALENDAR_DESIGN} month={props.month} today={props.today} diaries={props.diaries} eventDates={props.eventDates} onSelectDate={props.onSelectDate} onPreviousMonth={() => props.onMoveMonth?.(-1)} onNextMonth={() => props.onMoveMonth?.(1)} layoutWidth={props.width} layoutHeight={Math.max(1, props.height - (props.bottomInset ?? 0))} wallpaper hideMonthHeading={props.hideMonthHeading} />;
  if (!assets) return <View style={{ width: props.width, height: props.height, backgroundColor: winterCafe ? winterCafeColors.paper : '#F7F6F4' }} />;
  const layout = CALENDAR_ARTWORK_LAYOUTS[themeId] ?? CALENDAR_ARTWORK_LAYOUTS[DEFAULT_THEME];
  // The widget contains the calendar itself, without the phone artwork's surrounding scene.
  const regions = [layout.month, layout.weekdays, layout.grid];
  const left = Math.max(0, Math.min(...regions.map(region => region[0])) - .02);
  const top = Math.max(0, Math.min(...regions.map(region => region[1])) - .04);
  const right = Math.min(1, Math.max(...regions.map(region => region[0] + region[2])) + .02);
  // Equal artwork insets above and below keep the calendar centered.
  const bottom = Math.min(1, Math.max(...regions.map(region => region[1] + region[3])) + .04);
  const widgetInset = props.width * .05;
  const widgetWidth = (props.width - widgetInset * 2) / (right - left), widgetHeight = props.height / (bottom - top);
  const frame = props.widget
    ? { width: widgetWidth, height: widgetHeight, left: widgetInset - left * widgetWidth, top: -top * widgetHeight }
    : fitCalendarArtwork(themeId, props.width, props.height, props.topInset, props.bottomInset);
  if (props.planner && !props.widget && props.onMoveMonth) {
    const grid = calendarRegionFrame(layout.grid, frame.width, frame.height);
    // Seasonal artwork is a backdrop for the range planner. Use the screen's
    // safe content area so artwork bounds never shorten the date grid or agenda.
    const cafe = themeId === 'daylight-cafe';
    const seasonal = themeId.startsWith('season-') || cafe || winterCafe;
    const leftInset = seasonal ? 16 : Math.max(10, frame.left + grid.left);
    const rightInset = seasonal ? 16 : Math.max(10, props.width - (frame.left + grid.left + grid.width));
    const headingTop = props.topInset ?? 0;
    const topInset = seasonal ? headingTop : Math.max(headingTop, frame.top + layout.month[1] * frame.height);
    const tabInset = (props.bottomInset ?? 0) + 4;
    // The calendar can change the contrast behind photos, never the artwork size.
    const sceneHeight = props.width * 662 / 651;
    const aboveSummary = cafeSpace !== null && !props.planner.agendaCollapsed;
    const overlap = aboveSummary ? Math.max(0, sceneHeight - cafeSpace) : 0;
    return <View style={{ width: props.width, height: props.height, overflow: 'hidden', backgroundColor: winterCafe ? winterCafeColors.paper : cafe ? cafePaper : undefined }}>
      {winterCafe ? <WinterCafeArtwork uri={assets.background} width={props.width} height={props.height} bottomInset={tabInset} /> : cafe ? <>
        <View pointerEvents="none" style={{ position: 'absolute', bottom: props.height - topInset, width: props.width }}>
          <CafeArtwork source={{ uri: assets.background }} width={props.width * .72} height={Math.min(40, topInset)} lamps />
        </View>
        <View testID="cafe-footer" pointerEvents="none" style={{ position: 'absolute', bottom: tabInset + 52, height: sceneHeight, width: props.width }}>
          <View style={{ opacity: aboveSummary || props.planner.agendaCollapsed ? 1 : .24 }}>
            <CafeArtwork source={{ uri: assets.background }} width={props.width} height={sceneHeight} />
            {overlap > 0 && <Svg testID="cafe-photo-fade" width={props.width} height={overlap + 24} style={{ position: 'absolute', top: 0 }}>
              <Defs>
                <LinearGradient id="cafeFade" x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset={0} stopColor={cafePaper} stopOpacity={.85} />
                  <Stop offset={overlap / (overlap + 24)} stopColor={cafePaper} stopOpacity={.68} />
                  <Stop offset={1} stopColor={cafePaper} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#cafeFade)" />
            </Svg>}
          </View>
        </View>
      </> : <Image testID="illustration-calendar-artwork" pointerEvents="none" source={{ uri: assets.background }}
        contentFit={themeId.startsWith('season-winter-') ? 'cover' : 'fill'} cachePolicy="memory" transition={0} style={{ position: 'absolute', ...(poster ? { width: props.width, height: props.height } : frame) }} />}
      <View testID="illustration-planner-viewport" style={{ position: 'absolute', top: topInset, bottom: tabInset, left: leftInset, right: rightInset }}>
        <IllustrationPlanner winterCafe={winterCafe} cafe={cafe} onCafeSpace={cafe ? setCafeSpace : undefined} posterDateStyle={poster} tabAccent={winterCafe ? winterCafeColors.accent : props.tabAccent} controls={props.planner} anchor={props.month} today={props.today} diaries={props.diaries}
          linkedEvents={props.linkedEvents ?? []} agendaLinkedEvents={props.agendaLinkedEvents} width={props.width - leftInset - rightInset}
          ink={CALENDAR_CONTRAST[themeId]?.title ?? '#28231D'} onSelectDate={props.onSelectDate}
          onMove={delta => { tapHaptic('select'); props.onMoveMonth?.(delta); }} />
      </View>
    </View>;
  }
  return <View style={{ width: props.width, height: props.height, backgroundColor: winterCafe ? winterCafeColors.paper : '#F7F6F4', overflow: 'hidden' }}>
    {props.widget || poster || winterCafe ? <Image onLoad={winterCafe ? onWidgetReady : undefined} testID={poster && !props.widget ? 'illustration-calendar-artwork' : undefined} source={{ uri: assets.background }} contentFit={props.widget ? 'cover' : 'fill'} transition={0} cachePolicy="memory" style={{ position: 'absolute', width: props.width, height: props.height }} /> : null}
    {winterCafe && <View pointerEvents="none" style={{ position: 'absolute', width: props.width, height: props.height, backgroundColor: 'rgba(4,9,18,.42)' }} />}
    <View testID="illustration-calendar-frame" style={{ position: 'absolute', ...frame }}>
      <ArtworkCalendar {...props} themeId={themeId} assets={assets} hideArtwork={winterCafe || (!!poster && !props.widget)} width={frame.width} height={frame.height} />
    </View>
  </View>;
}

/** Artwork, headers, dates, photos and hit areas share the same calibrated source coordinates. */
function ArtworkCalendar({ assets, eventDates = [], width, height, month, today, selectedDate, diaries, onSelectDate, onMoveMonth, hideMonthHeading = false, themeId = DEFAULT_THEME, hideArtwork = false, widget }: Props & { assets: CalendarAssets; hideArtwork?: boolean }) {
  const layout = CALENDAR_ARTWORK_LAYOUTS[themeId] ?? CALENDAR_ARTWORK_LAYOUTS[DEFAULT_THEME];
  const title = calendarRegionFrame(layout.month, width, height);
  const weekdays = calendarRegionFrame(layout.weekdays, width, height);
  const contrast = CALENDAR_CONTRAST[themeId];
  const poster = posterCollectionTheme(themeId);
  const titleInk = contrast?.title ?? '#28231D';
  const textContrast = (color: string) => ({ color, textShadowColor: color === '#FFF8E8' ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.35)', textShadowRadius: 1, textShadowOffset: { width: 0, height: 0 } });
  const MonthText = widget ? Text : ThemedText;
  const titleFontSize = Math.min(26, title.height * .72, title.width * .075);
  const weekdaySize = Math.min(13, weekdays.height * .74, weekdays.width / 7 * .28);
  const grouped = groupCalendarDiaries(diaries);
  const events = new Set(eventDates);
  const todayKey = getLocalDateKey(today);
  const widgetImageReady = useCalendarWidgetImageReady();
  const background = { uri: assets.background };

  return <View testID="illustration-calendar-test" style={{ width, height, overflow: 'hidden' }}>
    {!hideArtwork && <Image onLoad={widgetImageReady} testID="illustration-calendar-artwork" pointerEvents="none" source={background} cachePolicy="memory" transition={0} priority="high" contentFit={themeId.startsWith('season-winter-') ? "cover" : "fill"} style={{ position: 'absolute', width, height }} />}
    {!hideMonthHeading && <View testID="illustration-calendar-heading" style={{ position: 'absolute', ...title, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={translateUiText("이전 달")} onPress={() => { tapHaptic('select'); onMoveMonth?.(-1); }} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }} style={{ minWidth: 30, height: '100%', justifyContent: 'center', alignItems: 'center' }}><Text allowFontScaling={false} style={{ ...textContrast(titleInk), fontFamily: SERIF, fontSize: titleFontSize }}>‹</Text></Pressable>
      <MonthText {...(!widget ? { useAppFontSize: false } : {})} allowFontScaling={false} style={{ ...textContrast(titleInk), fontFamily: SERIF, fontSize: titleFontSize, lineHeight: widget ? title.height : Math.ceil(titleFontSize * 1.2), letterSpacing: .3, includeFontPadding: false }}>{month.getFullYear()}.{String(month.getMonth() + 1).padStart(2, '0')}</MonthText>
      <Pressable accessibilityRole="button" accessibilityLabel={translateUiText("다음 달")} onPress={() => { tapHaptic('select'); onMoveMonth?.(1); }} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }} style={{ minWidth: 30, height: '100%', justifyContent: 'center', alignItems: 'center' }}><Text allowFontScaling={false} style={{ ...textContrast(titleInk), fontFamily: SERIF, fontSize: titleFontSize }}>›</Text></Pressable>
    </View>}
    <View testID="illustration-calendar-weekdays" pointerEvents="none" style={{ position: 'absolute', ...weekdays, flexDirection: 'row', alignItems: 'center' }}>
      {WEEKDAYS.map((day, col) => <Text key={day} allowFontScaling={false} style={{ ...textContrast(contrast?.weekdays[col] ?? titleInk), fontFamily: SERIF, lineHeight: weekdays.height, width: `${100 / 7}%`, textAlign: 'center', fontSize: weekdaySize, includeFontPadding: false }}>{day}</Text>)}
    </View>
    {illustrationMonthCells(month).map((day, slot) => {
      if (!day) return null;
      const frame = illustrationCellFrame(themeId, slot, width, height);
      const ink = contrast?.dates[slot] ?? titleInk;
      const content = calendarCellContents(frame.width, frame.height, themeId);
      const key = getLocalDateKey(day);
      const records = grouped.get(key) ?? [];
      const artwork = records.flatMap(record => record.scenes).find(scene => scene.artworkUri)?.artworkUri;
      const isToday = key === todayKey;
      return <Pressable key={slot} testID={`illustration-calendar-day-${key}`} accessibilityRole="button" accessibilityLabel={`${key}${records.length ? translateUiText(", 기록 있음") : ''}${events.has(key) ? translateUiText(", 이벤트 또는 연동 일정 있음") : ''}`} accessibilityState={{ selected: key === (selectedDate ?? todayKey) }} onPress={() => { tapHaptic('select'); onSelectDate(key); }} style={({ pressed }) => ({ position: 'absolute', ...frame, opacity: pressed ? .7 : 1 })}>
        <DateInk date={key} top={content.numberTop} height={content.numberHeight}/>
        {isToday && poster && <PosterCalendarDateMark appearance={poster} size={content.numberSize} top={content.numberTop - content.numberSize * .22} />}
        <Text testID={`illustration-calendar-number-${key}`} pointerEvents="none" allowFontScaling={false} style={{ ...textContrast(ink), ...(artwork ? { textShadowColor: ink === '#FFF8E8' ? 'rgba(0,0,0,0.8)' : 'rgba(255,255,255,0.9)', textShadowRadius: 2 } : {}), zIndex: 2, position: 'absolute', left: 0, top: content.numberTop, width: '100%', height: content.numberHeight, fontFamily: SERIF, textAlign: 'center', fontSize: content.numberSize, lineHeight: content.numberHeight, includeFontPadding: false, fontWeight: isToday ? '700' : '400' }}>{day.getDate()}</Text>
        {events.has(key) && poster ? <View pointerEvents="none" testID={`illustration-event-dot-${key}`} style={{ position: 'absolute', zIndex: 3, top: content.numberTop + content.numberHeight + 3, left: (frame.width - 3) / 2, width: 3, height: 3, borderRadius: 1.5, backgroundColor: poster.accent }} />
          : events.has(key) ? <View pointerEvents="none" testID={`illustration-event-ring-${key}`} style={{ position: 'absolute', zIndex: 3, top: content.numberTop - content.numberSize * .06, left: (frame.width - content.numberSize * 1.6) / 2, width: content.numberSize * 1.6, height: content.numberHeight + content.numberSize * .12, borderRadius: 50, borderWidth: 1.3, borderColor: ink === '#FFF8E8' ? '#FFD294' : '#9B3E25', transform: [{ rotate: '-8deg' }] }} /> : null}
        {artwork ? <View pointerEvents="none" testID={`illustration-calendar-polaroid-${key}`} style={{ position: 'absolute', left: (frame.width - content.photoWidth) / 2, top: content.photoTop, width: content.photoWidth, height: content.photoHeight, zIndex: 0, ...calendarPhotoFrame, padding: 0.75 }}>
          <HeroCalendarPhoto key={artwork} uri={resolveHeroArtworkUri(artwork)} />
        </View> : null}
      </Pressable>;
    })}
  </View>;
}
