import { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import type { MaintKind } from '@/types/vehicles';

// Kontrolki jak na desce rozdzielczej (2026-11-29, user: "po lewej będą się świecić kontrolki — napis wygląda
// chaotycznie; jak w samochodzie: kontrolka oleju, warsztatu, czego tam"). Świeci się tylko to, co wymaga uwagi:
// pomarańczowa = niedługo (≤30 dni / ≤1000 km), czerwona = po terminie. Olej = olejarka, przegląd = klucz
// (warsztat), OC = tarcza z wykrzyknikiem. Rysowane jak ikony lucide (obrys 2 px), z poświatą pod spodem.

export interface CarLamp { kind: MaintKind; tone: 'soon' | 'late' }
const TONE = { soon: '#F59E0B', late: '#EF4444' } as const;

export function LampIcon({ kind, color, size }: { kind: MaintKind; color: string; size: number }) {
  const p = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  if (kind === 'olej') {
    // olejarka: korpus, wylewka, kropla
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path {...p} d="M2 10h3l2-2h4l1.5 2H16l5-3-5.5 7.5c-.4.6-1 .9-1.7.9H5a1 1 0 0 1-1-1v-3.5L2 10z" />
        <Path {...p} d="M8 8V6h3" />
        <Path {...p} fill={color} d="M21.5 15.5c0 .8-.5 1.5-1 1.5s-1-.7-1-1.5.5-1.5 1-2.3c.5.8 1 1.5 1 2.3z" />
      </Svg>
    );
  }
  if (kind === 'przeglad') {
    // klucz (warsztat / serwis)
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path {...p} d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
      </Svg>
    );
  }
  // OC: tarcza z wykrzyknikiem
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path {...p} d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <Path {...p} d="M12 8v4" />
      <Circle cx={12} cy={16} r={0.6} fill={color} stroke={color} strokeWidth={1.4} />
    </Svg>
  );
}

export default memo(function CarLamps({ lamps, size = 14 }: { lamps: CarLamp[]; size?: number }) {
  if (!lamps.length) return null;
  const d = size + 9;
  // jeden rząd: drugi zasłaniał liczby w rogach na telefonach 320–360 (2026-12-27); czwarta schodzi niżej
  return (
    <View style={[st.wrap, { width: Math.min(3, lamps.length) * (d + 4) - 4 }]} pointerEvents="none">
      {lamps.map((l) => (
        <View key={l.kind} style={[st.lamp, { width: d, height: d, borderRadius: d / 2, backgroundColor: TONE[l.tone] + '26' }]}>
          <LampIcon kind={l.kind} color={TONE[l.tone]} size={size} />
        </View>
      ))}
    </View>
  );
});

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'center' },
  lamp: { alignItems: 'center', justifyContent: 'center' },
});
