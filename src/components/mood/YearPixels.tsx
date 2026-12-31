import { Fragment, memo, useMemo, useRef, useState, type ReactNode } from 'react';
import { View, Text, StyleSheet, type LayoutChangeEvent, type GestureResponderEvent } from 'react-native';
import { themedStyles } from '@/theme';
import { calmColor } from '@/types/mood';
import { haptic } from '@/utils/haptics';

// Rok w pikselach (2026-12-26): jedyne kolorowe miejsce statystyk humoru (paleta CALM_COLORS). Stuknięcie albo
// przeciągnięcie w poziomie wybiera dzień; pusty dzień = kropka, nie kafelek, żeby nie mylił się z szarym „tak sobie”.
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const LABEL = 28, GAP = 2;

export default memo(function YearPixels({ rows, year, sel, onSelect, wrap }: {
  rows: (number | null)[][]; year: number; sel: string | null; onSelect: (date: string) => void;
  /** opakowanie rzędu miesiąca (wejście po kolei w „Twoim roku”); stała funkcja spoza renderu */
  wrap?: (row: ReactNode, month: number) => ReactNode;
}) {
  const s = makeS();
  const [w, setW] = useState(0);
  const cw = w > 0 ? (w - LABEL - 30 * GAP) / 31 : 0;
  const ch = Math.round(Math.max(11, cw * 1.5));
  const last = useRef<string | null>(null);

  const pick = (e: GestureResponderEvent) => {
    const m = Math.min(11, Math.max(0, Math.floor(e.nativeEvent.locationY / (ch + GAP))));
    const d = Math.min(rows[m].length, Math.max(1, Math.floor((e.nativeEvent.locationX - LABEL) / (cw + GAP)) + 1));
    const key = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (key === last.current) return;
    last.current = key;
    haptic.select();
    onSelect(key);
  };

  // Siatka bez zaznaczenia w środku — przeciąganie palcem nie przerysowuje 365 kafelków.
  const grid = useMemo(() => cw > 0 && rows.map((row, m) => {
    const line = (
      <View style={[s.row, { height: ch }]}>
        <Text style={s.label} numberOfLines={1} maxFontSizeMultiplier={1}>{MONTHS[m]}</Text>
        {row.map((v, i) => (v != null
          ? <View key={i} style={{ width: cw, height: ch, borderRadius: 2, backgroundColor: calmColor(v) }} />
          : <View key={i} style={{ width: cw, height: ch, alignItems: 'center', justifyContent: 'center' }}><View style={s.none} /></View>))}
      </View>
    );
    return <Fragment key={m}>{wrap ? wrap(line, m) : line}</Fragment>;
  }), [rows, cw, ch, s, wrap]);

  const [sm, sd] = sel?.startsWith(`${year}-`) ? [Number(sel.slice(5, 7)) - 1, Number(sel.slice(8, 10)) - 1] : [-1, -1];
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
      onResponderMove={pick} onResponderRelease={(e) => { pick(e); last.current = null; }} onResponderTerminate={() => { last.current = null; }}
      accessibilityLabel="Rok w pikselach, stuknij dzień">
      <View pointerEvents="none" style={{ gap: GAP }}>{grid}</View>
      {sm >= 0 && cw > 0 && (
        <View pointerEvents="none" style={[s.sel, { left: LABEL + sd * (cw + GAP) - 2, top: sm * (ch + GAP) - 2, width: cw + 4, height: ch + 4 }]} />
      )}
    </View>
  );
});

const makeS = themedStyles((c) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: GAP },
  label: { width: LABEL - GAP, fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  none: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: c.ui.dim, opacity: 0.6 },
  sel: { position: 'absolute', borderRadius: 4, borderWidth: 2, borderColor: c.text.bright },
}));
