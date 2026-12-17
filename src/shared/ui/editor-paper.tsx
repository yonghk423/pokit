import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, Image as SvgImage, Path } from 'react-native-svg';
import { SURFACE_TEXTURE_SOURCES } from '@shared/ui/surface-texture/textureCache';
import { HanddrawnFrame } from '@shared/ui/handdrawn-frame';

export function EditorPaperFrame({ ink, paper, card = false }: { ink: string; paper?: string; card?: boolean }) {
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, '') + '-paper';
  const outline = 'M2 2.5 Q108 0.5 209 2.5 Q313 3.5 418 2 L418.5 72 L417.5 142 Q312 141 211 143 Q106 142 2 143 L2.5 71Z';
  return <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
    {paper && <Svg width="100%" height="100%" viewBox="0 0 420 145" preserveAspectRatio="none">
        <Defs><ClipPath id={clipId}><Path d={outline} /></ClipPath></Defs>
        <Path d={outline} fill={paper} />
        <SvgImage href={SURFACE_TEXTURE_SOURCES.paper} width={420} height={145} preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${clipId})`} opacity={0.32} />
        {card && <>
          <Path d={outline} fill="none" stroke={ink} strokeOpacity={0.65} strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
          <Path d="M3 3 Q207 1 417 3 L416.5 141 Q208 143 3 141.5 L3 3Z" fill="none"
            stroke={ink} strokeOpacity={0.32} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
        </>}
    </Svg>}
    {!card && <HanddrawnFrame color={ink} />}
  </View>;
}

export const editorPaper = StyleSheet.create({
  footerActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginLeft: 'auto' },
  footerButton: { flexDirection: 'row', gap: 6, minWidth: 60, minHeight: 44, paddingHorizontal: 10, paddingVertical: 8,
    alignItems: 'center', justifyContent: 'center' },
  footerLabel: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  saveLabel: { color: '#203D33' },
});
