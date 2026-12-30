import { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import type { FactViz as Viz } from '@/utils/factViz';
import { isEn, tr } from '@/i18n';
import { barPct, numEn } from '@/utils/factViz';

const num = (t: string) => (isEn ? numEn(tr(t)) : t);

// Wykres w ciekawostce (2026-12-15, user: „żeby nie był sam tekst, tylko wykresy też, wizualizacje”).
// Trzy proste formy pasujące do pixel-artu: słupki porównawcze, kratka 10×10 (procent całości), oś czasu.
// Kolor = akcent ikony (jak wyróżnienia w tekście); reszta szara. Dane: utils/factViz.ts.
export default function FactViz({ viz, accent }: { viz: Viz; accent: string | null }) {
  const s = makeS();
  const hiC = accent ?? colors.text.bright;
  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    grow.setValue(0);
    Animated.timing(grow, { toValue: 1, duration: 650, delay: 120, useNativeDriver: false }).start();
  }, [viz, grow]);

  return (
    <View style={s.box}>
      <Text style={s.title}>{viz.title}</Text>
      {viz.k === 'bars' && (
        <View style={{ gap: 9 }}>
          {viz.items.map((it, i) => {
            const on = i === (viz.hi ?? 0);
            const pct = barPct(viz, i);
            return (
              <View key={i}>
                <View style={s.barHead}>
                  <Text style={[s.barL, on && s.barLOn]} numberOfLines={1}>{it.l}</Text>
                  <Text style={[s.barV, on && { color: hiC }]}>{num(it.t)}</Text>
                </View>
                <View style={s.track}>
                  <Animated.View style={[s.fill, { backgroundColor: on ? hiC : colors.ui.dim, width: grow.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${Math.max(pct, 1.5)}%`] }) }]} />
                </View>
              </View>
            );
          })}
          {viz.log && <Text style={s.note}>skala logarytmiczna — naprawdę różnica jest dużo większa, niż wygląda</Text>}
        </View>
      )}
      {viz.k === 'waffle' && (
        <View style={s.wafRow}>
          <View style={s.waf}>
            {Array.from({ length: 100 }, (_, i) => (
              <View key={i} style={[s.cell, { backgroundColor: i < Math.round(viz.v) ? hiC : colors.ui.dim }]} />
            ))}
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[s.wafV, { color: hiC }]}>{num(viz.t ?? `${viz.v}%`)}</Text>
            <Text style={s.wafL}>{viz.l}</Text>
            {viz.rest ? <Text style={s.note}>szare: {viz.rest}</Text> : null}
          </View>
        </View>
      )}
      {viz.k === 'line' && (
        <View>
          <View style={s.axis} />
          <View style={s.lineRow}>
            {viz.items.map((it, i) => {
              const on = i === (viz.hi ?? viz.items.length - 1);
              return (
                <View key={i} style={s.stop}>
                  <View style={[s.dot, { backgroundColor: on ? hiC : colors.ui.dim }]} />
                  <Text style={[s.year, on && { color: hiC }]}>{it.y}</Text>
                  <Text style={s.stopL}>{it.l}</Text>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  box: { marginTop: spacing[4], padding: spacing[4], borderRadius: radius.md, backgroundColor: c.bg.primary },
  title: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: spacing[3] },
  barHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[2], marginBottom: 4 },
  barL: { flex: 1, fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  barLOn: { color: c.text.bright },
  barV: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary, fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 2, backgroundColor: c.chart.barBg, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 2 },
  note: { fontSize: 12, lineHeight: 15, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  wafRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
  waf: { width: 128, flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  cell: { width: 11, height: 11, borderRadius: 1.5 },
  wafV: { fontSize: 30, lineHeight: 34, fontFamily: 'Inter_900Black', letterSpacing: -0.5 },
  wafL: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
  axis: { position: 'absolute', left: 6, right: 6, top: 5, height: 2, backgroundColor: c.ui.dim },
  lineRow: { flexDirection: 'row', gap: spacing[2] },
  stop: { flex: 1 },
  dot: { width: 12, height: 12, borderRadius: 2 },
  year: { marginTop: 8, fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.secondary, fontVariant: ['tabular-nums'] },
  stopL: { marginTop: 2, fontSize: 12, lineHeight: 15, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
}));
