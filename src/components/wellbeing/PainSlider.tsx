import { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, PanResponder, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Path, Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { spacing, themedStyles } from '@/theme';
import { moodColor } from '@/types/mood';
import { PAIN_LEVELS } from '@/types/wellbeing';
import { haptic } from '@/utils/haptics';

// Siła bólu (2026-12-21, user: „wskaźnik bólu z emotkami i paskiem przesuwania zmieniającym kolor im dalej”):
// buźka rysowana w SVG (appka bez emoji) + pasek zielony → czerwony; przeciąganie płynne, wynik = stopień 1..5.
export const painColor = (v: number) => moodColor(6 - v);

export function PainFace({ level, size = 44 }: { level: number; size?: number }) {
  const s = makeS();
  const v = Math.min(5, Math.max(1, level));
  const ink = s.ink.color as string;
  // usta: łuk od uśmiechu (1) do wyraźnego smutku (5)
  const curve = 4 - (v - 1) * 3.25; // lekki = lekki uśmiech, średni ≈ prosto, dalej coraz smutniej
  const mouthY = 31 + (v - 1) * 0.6;
  const mouth = `M14 ${mouthY - curve / 3} Q22 ${mouthY + curve} 30 ${mouthY - curve / 3}`;
  const brows = v >= 3.5;
  const squint = v >= 4.5;
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44">
      <Circle cx={22} cy={22} r={20} fill={painColor(v)} />
      {squint ? (
        <>
          <Path d="M12 18 L18 20 L12 22" stroke={ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path d="M32 18 L26 20 L32 22" stroke={ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      ) : (
        <>
          <Circle cx={15.5} cy={19} r={2.4} fill={ink} />
          <Circle cx={28.5} cy={19} r={2.4} fill={ink} />
        </>
      )}
      {brows && (
        <>
          {/* brwi uniesione do środka = cierpienie (w dół do środka wyglądało na złość) */}
          <Path d="M11 15 L18 12" stroke={ink} strokeWidth={2} strokeLinecap="round" />
          <Path d="M33 15 L26 12" stroke={ink} strokeWidth={2} strokeLinecap="round" />
        </>
      )}
      <Path d={mouth} stroke={ink} strokeWidth={2.4} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export default function PainSlider({ value, onChange, labels = PAIN_LEVELS }: { value: number; onChange: (v: number) => void; labels?: Record<number, string> }) {
  const s = makeS();
  const [w, setW] = useState(0);
  const [drag, setDrag] = useState<number | null>(null); // ciągła wartość w trakcie przeciągania
  const wRef = useRef(0); wRef.current = w;
  const last = useRef(value); last.current = value;
  const cb = useRef(onChange); cb.current = onChange;
  const THUMB = 28;
  // pozycja względem paska z pageX (locationX bywa liczony od dziecka pod palcem — na webie nie działało przeciąganie)
  const track = useRef<View>(null);
  const originX = useRef(0);
  const toV = (pageX: number) => Math.min(5, Math.max(1, 1 + ((pageX - originX.current - THUMB / 2) / Math.max(1, wRef.current - THUMB)) * 4));
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      const px = e.nativeEvent.pageX;
      originX.current = px - e.nativeEvent.locationX; // na start: dopóki measure nie odpowie
      track.current?.measure((_x, _y, _w, _h, pageX) => { if (typeof pageX === 'number') { originX.current = pageX; const v = toV(px); setDrag(v); emit(v); } });
    },
    onPanResponderMove: (_, g) => { const v = toV(g.moveX); setDrag(v); emit(v); },
    onPanResponderRelease: () => setDrag(null),
    onPanResponderTerminate: () => setDrag(null),
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  function emit(v: number) {
    const l = Math.round(v);
    if (l !== last.current) { last.current = l; haptic.select(); cb.current(l); }
  }
  const cur = drag ?? value;
  const x = ((cur - 1) / 4) * Math.max(0, w - THUMB);
  return (
    <View style={s.wrap}>
      <View style={s.head}>
        <PainFace level={cur} />
        <View style={{ flex: 1 }}>
          <Text style={[s.lvl, { color: painColor(cur) }]}>{labels[Math.round(cur)]}</Text>
          <Text style={s.sub}>{Math.round(cur)} / 5 · przesuń albo stuknij pasek</Text>
        </View>
      </View>
      <View ref={track} style={s.track} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} {...pan.panHandlers}
        accessibilityRole="adjustable" accessibilityLabel="Siła" accessibilityValue={{ min: 1, max: 5, now: value, text: labels[value] }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => { const n = Math.min(5, Math.max(1, value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))); if (n !== value) onChange(n); }}>
        {w > 0 && (
          <Svg width={w} height={THUMB} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <LinearGradient id="pain" x1="0" y1="0" x2="1" y2="0">
                {[1, 2, 3, 4, 5].map((l) => <Stop key={l} offset={(l - 1) / 4} stopColor={painColor(l)} />)}
              </LinearGradient>
            </Defs>
            <Rect x={THUMB / 2 - 5} y={THUMB / 2 - 5} width={w - THUMB + 10} height={10} rx={5} fill="url(#pain)" />
            {[1, 2, 3, 4, 5].map((l) => <Circle key={l} cx={THUMB / 2 + ((l - 1) / 4) * (w - THUMB)} cy={THUMB / 2} r={1.6} fill={s.ink.color as string} opacity={0.35} />)}
          </Svg>
        )}
        <View pointerEvents="none" style={[s.thumb, { width: THUMB, height: THUMB, borderRadius: THUMB / 2, left: x, backgroundColor: painColor(cur) }]} />
      </View>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  wrap: { gap: spacing[2] },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  lvl: { fontSize: 15, fontFamily: 'Inter_800ExtraBold' },
  sub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  track: { height: 28, justifyContent: 'center' },
  thumb: { position: 'absolute', top: 0, borderWidth: 3, borderColor: c.text.primary },
  ink: { color: '#1b1b1f' },
}));
