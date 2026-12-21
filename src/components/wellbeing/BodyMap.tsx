import { memo, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, G } from 'react-native-svg';
import { themedStyles, useColors } from '@/theme';
import type { AreaId, BodyView } from '@/types/wellbeing';

// Ludzik do zaznaczania bólu (2026-12-21). Sylwetka z prostych kształtów — każdy obszar to osobna ścieżka
// do stuknięcia. Płeć z profilu (profileStore.sex): kobieta = węższe barki, talia, szersze biodra.
// Przód: lewa strona ekranu = PRAWA strona ciała (jak osoba naprzeciw), tył: lewa = lewa — podpisy L/P obok.
// Kolor tylko z sensem: obszar z bólem czerwony (mocniej = silniejszy), wybrany obszar jaśniejszy.
const W = 200, H = 420, CX = 100;

const ell = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx},${cy} a${rx},${ry} 0 1,0 ${2 * rx},0 a${rx},${ry} 0 1,0 ${-2 * rx},0 Z`;

function shapes(sex: 'f' | 'm', view: BodyView): { area: AreaId; d: string }[] {
  const f = sex === 'f';
  const sh = f ? 34 : 40;          // pół szerokości barków
  const cb = f ? 27 : 33;          // dół klatki
  const wa = f ? 23 : 30;          // talia
  const hp = f ? 36 : 32;          // biodra
  const arm = (side: -1 | 1) => {
    const s = (x: number) => CX + side * x;
    return `M${s(sh - 2)},80 Q${s(sh + 12)},80 ${s(sh + 15)},98 L${s(sh + 21)},160 L${s(sh + 25)},224 L${s(sh + 12)},226 L${s(sh + 6)},162 L${s(sh - 1)},112 Z `
      + ell(s(sh + 18), 238, 8, 13);
  };
  const leg = (side: -1 | 1) => {
    const s = (x: number) => CX + side * x;
    return `M${s(hp + 1)},234 L${s(3)},246 L${s(5)},322 L${s(8)},394 L${s(23)},394 L${s(hp - 3)},322 Z ` + ell(s(16), 402, 12, 6);
  };
  const torso1 = `M${CX - sh + 6},78 L${CX + sh - 6},78 Q${CX + sh},78 ${CX + sh},88 L${CX + cb},150 L${CX - cb},150 L${CX - sh},88 Q${CX - sh},78 ${CX - sh + 6},78 Z`;
  const torso2 = `M${CX - cb},150 L${CX + cb},150 L${CX + wa},180 L${CX + hp},206 L${CX - hp},206 L${CX - wa},180 Z`;
  const torso3 = `M${CX - hp},206 L${CX + hp},206 L${CX + hp + 1},236 L${CX},250 L${CX - hp - 1},236 Z`;
  const head = ell(CX, 36, 20, 25);
  const neck = `M${CX - 9},58 L${CX + 9},58 L${CX + 10},80 L${CX - 10},80 Z`;
  // ekran-lewo: przód = prawa strona ciała, tył = lewa
  const leftIs = view === 'front' ? 'R' : 'L';
  const rightIs = leftIs === 'R' ? 'L' : 'R';
  return [
    { area: `arm${leftIs}` as AreaId, d: arm(-1) },
    { area: `arm${rightIs}` as AreaId, d: arm(1) },
    { area: `leg${leftIs}` as AreaId, d: leg(-1) },
    { area: `leg${rightIs}` as AreaId, d: leg(1) },
    { area: view === 'front' ? 'chest' : 'upperBack', d: torso1 },
    { area: view === 'front' ? 'belly' : 'lowerBack', d: torso2 },
    { area: view === 'front' ? 'pelvis' : 'glutes', d: torso3 },
    { area: 'neck', d: neck },
    { area: 'head', d: head },
  ];
}

function BodyMap({ sex, view, selected, heat, onSelect, height = 300 }: {
  sex: 'f' | 'm'; view: BodyView; selected: AreaId | null;
  heat: Partial<Record<AreaId, number>>;         // obszar → siła bólu 1..5
  onSelect: (a: AreaId) => void; height?: number;
}) {
  const c = useColors();
  const s = makeS();
  const list = useMemo(() => shapes(sex, view), [sex, view]);
  const width = (height * W) / H;
  const red = c.accent.red;
  return (
    <View style={[s.wrap, { width: width + 36, height }]}>
      <Text style={[s.side, { left: 0 }]}>{view === 'front' ? 'P' : 'L'}</Text>
      <Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`}>
        {list.map(({ area, d }) => {
          const lvl = heat[area];
          const sel = selected === area;
          return (
            <G key={area} onPress={() => onSelect(area)}>
              <Path d={d} fill={c.ui.in2} stroke={c.bg.card} strokeWidth={2.5} />
              {lvl ? <Path d={d} fill={red} fillOpacity={0.25 + lvl * 0.13} /> : null}
              {sel ? <Path d={d} fill={lvl ? 'none' : c.ui.dim} stroke={c.text.primary} strokeWidth={2.5} /> : null}
            </G>
          );
        })}
      </Svg>
      <Text style={[s.side, { right: 0 }]}>{view === 'front' ? 'L' : 'P'}</Text>
    </View>
  );
}
export default memo(BodyMap);

const makeS = themedStyles((c) => StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  side: { position: 'absolute', top: 6, width: 18, textAlign: 'center', fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
}));
