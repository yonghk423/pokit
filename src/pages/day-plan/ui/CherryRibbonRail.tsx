import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { photoWallLayout, PHOTO_WALL_COLUMNS } from '../lib/photoWallLayout';

export const RIBBON_RAIL_HEIGHT = 32;
export const RIBBON_CORD_COLOR = '#9C9184';

function RibbonBow({ x, mirror, handdrawn }: { x: number; mirror: boolean; handdrawn: boolean }) {
  const silk = handdrawn ? '#AB6066' : '#983D4F';
  const fold = handdrawn ? '#80474C' : '#762D41';
  return <G transform={`translate(${x} 13) scale(${mirror ? -1 : 1} 1)`}>
    <Path fill={fold} d="M0 0 C-2 4 -3 8 -8 11 L-7 7.5 -9 7.5 Q-4 4 -2 -1 Z" />
    <Path fill={silk} d="M1 0 C4 1 4 7 8 8 L6 8.5 6.5 11 Q2 9 1 3 Z" />
    <Path fill={silk} d="M0 0 C-3 -6 -8 -9 -10 -6.7 C-13 -3.2 -7.5 1.2 -1 1 Z M1 -1 C5 -7.6 10 -6.3 10 -3.6 C10 -.8 5 1 1 1 Z" />
    <Path d="M-9 -5.6 Q-6.8 -5.4 -2 -.9 M3 -.6 Q6 -3 8.5 -3.6" fill="none" stroke="#F3B6AA" strokeOpacity={0.76} strokeWidth={0.85} strokeLinecap="round" />
    <Rect x={-1.7} y={-2.2} width={3.6} height={4.5} rx={1.4} fill={fold} transform="rotate(-14)" />
  </G>;
}

/** Keep ribbons in fixed drawing units; only the span between the two knots grows. */
export function CherryRibbonRail({ width, count, handdrawn = false, previewHeight }: {
  width: number; count: number; handdrawn?: boolean; previewHeight?: number;
}) {
  const height = previewHeight ?? RIBBON_RAIL_HEIGHT;
  const end = previewHeight ? height * 0.84 : height;
  const top = previewHeight ? 12 : 0;
  const { frames } = photoWallLayout(width, Math.min(count, PHOTO_WALL_COLUMNS));
  const tieInset = Math.min(22, width / 4);
  return <Svg width={previewHeight ? '100%' : width} height={previewHeight ? '100%' : height} viewBox={`0 0 ${width} ${height}`}>
    <G transform={`translate(0 ${top})`}>
      {frames.map((frame, index) => {
        const cx = frame.left + frame.width / 2;
        return <G key={index}>
          <Path d={`M${cx} 15 V${end - top}`} stroke={RIBBON_CORD_COLOR} strokeWidth={1} />
          <Circle cx={cx} cy={15} r={2} fill="none" stroke="#9B8163" strokeWidth={1} />
        </G>;
      })}
      <Rect x={3} y={12} width={Math.max(0, width - 6)} height={2.8} rx={1.4} fill={handdrawn ? '#795D4A' : '#514B47'} />
      <Path d={`M5 12.6 H${Math.max(5, width - 5)}`} stroke={handdrawn ? '#B39278' : '#9C9185'} strokeWidth={0.7} strokeLinecap="round" />
      <RibbonBow x={tieInset} mirror={false} handdrawn={handdrawn} />
      <RibbonBow x={width - tieInset} mirror handdrawn={handdrawn} />
    </G>
  </Svg>;
}
