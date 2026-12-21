import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

/** Keep the light separate from the hit area so all periods and tabs stay the same size. */
export function WinterCafeLight({ kind }: { kind: 'period' | 'agenda' | 'icon' | 'tab' }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const period = kind === 'period';
  const tab = kind === 'tab';
  const width = period ? 92 : tab ? 128 : kind === 'icon' ? 72 : 104;
  const height = period ? 56 : tab ? 64 : 44;
  const scale = tab ? 1.08 : kind === 'icon' ? .49 : .85;
  const fill = (name: string) => `url(#${name}${id})`;
  return <View pointerEvents="none" accessible={false} testID={`winter-cafe-light-${kind}`}
    style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: -width / 2, marginTop: -height / 2, width, height }}>
    <Svg width={width} height={height} viewBox={`${-width / 2} ${-height / 2} ${width} ${height}`}>
      {period ? <G opacity={.6}>
        <Defs>
          <RadialGradient id={'diffuse' + id}>
            <Stop offset={0} stopColor="#F2A049" stopOpacity={.42} />
            <Stop offset={.36} stopColor="#ED8F3A" stopOpacity={.30} />
            <Stop offset={.7} stopColor="#D67830" stopOpacity={.11} />
            <Stop offset={1} stopColor="#CE6724" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={'warmth' + id}>
            <Stop offset={0} stopColor="#FFCB7C" stopOpacity={.48} />
            <Stop offset={.45} stopColor="#FFB454" stopOpacity={.28} />
            <Stop offset={.78} stopColor="#F69F37" stopOpacity={.08} />
            <Stop offset={1} stopColor="#EF9027" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={0} cy={-.8} rx={46} ry={27} fill={fill('diffuse')} />
        <Ellipse cx={0} cy={0} rx={30} ry={17} fill={fill('warmth')} />
      </G> : <G>
        <Defs>
          <RadialGradient id={'floor' + id}>
            <Stop offset={0} stopColor="#FFD28B" stopOpacity={.54} />
            <Stop offset={.22} stopColor="#FFA44E" stopOpacity={.32} />
            <Stop offset={.61} stopColor="#EC8132" stopOpacity={.13} />
            <Stop offset={1} stopColor="#DA6918" stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id={'ray' + id} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset={0} stopColor="#FFA351" stopOpacity={0} />
            <Stop offset={.28} stopColor="#FFAF58" />
            <Stop offset={.52} stopColor="#FFF1B5" />
            <Stop offset={.76} stopColor="#FFBB67" />
            <Stop offset={1} stopColor="#FFAC57" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Ellipse cx={0} cy={tab ? 2 : 0} rx={width / 2} ry={tab ? 30 : 21} fill={fill('floor')} opacity={.6} />
        <G transform={`translate(0 ${tab ? 15 : 12}) scale(${scale})`}>
          <Ellipse cx={0} cy={0} rx={49} ry={9} fill={fill('floor')} opacity={.91} />
          <Path d="M-43 0Q-8 -1 45 0Q13 1.3 -43 0Z" fill={fill('ray')} />
          <Path d="M-22 2.8L-5 2.2M4 -1.9L17 -2.3M-12 4H8" stroke={fill('ray')} strokeWidth={.65} />
        </G>
      </G>}
    </Svg>
  </View>;
}
