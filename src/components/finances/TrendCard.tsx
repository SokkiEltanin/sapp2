import FitText from '@/ui/FitText';
import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { SheetCard } from '@/components/design/SheetCard';
import { useExpensesStore } from '@/store/expensesStore';
import { useCategoriesVersion } from '@/store/categoriesStore';
import { trendSeries, trendStats, monthShort } from '@/utils/trend';
import { seriesMeta } from '@/utils/seriesMeta';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';

// Trend 12 miesięcy (2026-11-14, z listy "czego brakuje": "ile szło na paliwo albo
// jedzenie miesiąc po miesiącu"). Koszyk → podkategorie, słupki z kreską średniej,
// stuknięcie słupka pokazuje kwotę. Logika: utils/trend.ts.
// 2026-11-22 (user: "kilka miejsc z tymi danymi — ujednolicić"): z osobnego arkusza Trend
// zrobiona KARTA w oknie Wydatki (components/dashboard/WydatkiModal.tsx) — każda zakładka
// (Stałe/Zmienne/Jedzenie/Wpływy) ma pod spodem swój trend; koszyk wybiera zakładka.
export type TrendBucket = 'all' | 'food' | 'fixed' | 'variable' | 'income';
const BUCKETS: [TrendBucket, string][] = [['all', 'Wydatki'], ['food', 'Jedzenie'], ['fixed', 'Stałe'], ['variable', 'Zmienne'], ['income', 'Wpływy']];
const PREFIX: Record<TrendBucket, string> = { all: '', food: 'food:', fixed: 'fixed:', variable: 'cat:', income: 'inc:' };
const CHART_H = 120;

const metaOf = seriesMeta;

export default function TrendCard({ bucket }: { bucket: TrendBucket }) {
  const s = makeS();
  const expenses = useExpensesStore((st) => st.expenses);
  const catVersion = useCategoriesVersion();
  const [sub, setSub] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => { setSub(null); setPicked(null); }, [bucket]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => trendSeries(expenses, 12, new Date()), [expenses, catVersion]);

  const subs = bucket === 'all' ? [] : [...data.series.entries()]
    .filter(([k]) => k.startsWith(PREFIX[bucket]))
    .map(([k, v]) => ({ key: k, total: v.reduce((a, b) => a + b, 0), ...metaOf(k) }))
    .sort((a, b) => b.total - a.total);
  const key = sub ?? bucket;
  const values = data.series.get(key) ?? new Array(12).fill(0);
  // Średnia od pierwszego miesiąca z danymi, razem z zerami — ta sama co w tabeli wydatków (2026-12-27).
  const all = data.series.get('all') ?? [], inc = data.series.get('income') ?? [];
  const from = all.findIndex((v, i) => v !== 0 || (inc[i] ?? 0) !== 0);
  const st = trendStats(values, from < 0 ? undefined : from);
  const top = Math.max(st.max.v, st.avg, 1);
  const color = sub ? metaOf(sub).color : colors.text.bright;
  const sel = picked ?? values.length - 1;

  const title = `12 miesięcy · ${sub ? metaOf(sub).label : BUCKETS.find(([b]) => b === bucket)![1]}`;
  // Bez ani jednej kwoty w roku: jedno zdanie zamiast pustego wykresu i trzech kresek (2026-12-29).
  if (!sub && !(st.max.v > 0)) return <SheetCard title={title}><Text style={s.readLabel}>Nic jeszcze nie ma w ostatnich 12 miesiącach.</Text></SheetCard>;

  return (
    <SheetCard title={title}>

      {/* Podkategorie w JEDNYM rzędzie przewijanym w bok (2026-11-16, user: "listy
          powinny być poziome scroll, a nie takie rozległe"); "Wszystkie" = cały koszyk. */}
      {subs.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll} contentContainerStyle={s.chips}>
          <TouchableOpacity style={[s.chip, !sub && s.chipAll]} onPress={() => { haptic.tap(); setSub(null); setPicked(null); }}>
            <Text style={[s.chipLabel, !sub && s.chipAllLabel]}>Wszystkie</Text>
          </TouchableOpacity>
          {subs.map((c) => {
            const on = sub === c.key;
            return (
              <TouchableOpacity key={c.key} style={[s.chip, on && { borderColor: c.color, backgroundColor: c.color + '22' }]} onPress={() => { haptic.tap(); setSub(on ? null : c.key); setPicked(null); }}>
                <View style={[s.dot, { backgroundColor: c.color }]} />
                <Text style={[s.chipLabel, on && s.chipLabelOn]}>{c.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

        <View style={s.readout}>
          <Text style={s.big}>{zl(values[sel])}</Text>
          <Text style={s.readLabel}>{monthShort(data.months[sel])} {data.months[sel].slice(0, 4)}{sel === values.length - 1 ? ' · do dziś' : ''}</Text>
        </View>
        <View style={s.chart}>
          {st.avg > 0 && <View style={[s.avgLine, { bottom: (st.avg / top) * CHART_H + 20 }]} />}
          {values.map((v, i) => (
            <TouchableOpacity key={data.months[i]} style={s.col} activeOpacity={0.7} onPress={() => { haptic.tap(); setPicked(i); }}>
              <View style={s.barArea}>
                <View style={[s.bar, { height: Math.max(v > 0 ? 3 : 0, (v / top) * CHART_H), backgroundColor: color, opacity: i === sel ? 1 : i === values.length - 1 ? 0.45 : 0.7 }]} />
              </View>
              <Text style={[s.mLabel, i === sel && s.mLabelOn]}>{monthShort(data.months[i]).slice(0, 3)}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={s.stats}>
          <View style={s.stat}><FitText style={s.statV} minimumFontScale={0.7}>{zl(st.avg)}</FitText><Text style={s.statL}>średnio na miesiąc</Text></View>
          <View style={s.stat}>
            <Text style={[s.statV, st.delta != null && { color: st.delta > 10 && bucket !== 'income' ? colors.accent.redTxt : colors.text.primary }]}>
              {st.delta == null ? '—' : `${100 + st.delta}%`}
            </Text>
            {/* Bieżący miesiąc trwa: „−78%” na zielono 5. dnia udawało oszczędność (2026-12-31) */}
            <Text style={s.statL}>średniej w tym miesiącu</Text>
          </View>
          <View style={s.stat}><FitText style={s.statV} minimumFontScale={0.7}>{st.max.v ? zl(st.max.v) : '—'}</FitText><Text style={s.statL}>{st.max.v ? `najwięcej · ${monthShort(data.months[st.max.i])}` : 'najwięcej'}</Text></View>
        </View>
        <Text style={s.note}>Przerywana kreska to średnia z pełnych miesięcy. Stuknij słupek, żeby zobaczyć inny miesiąc.</Text>
    </SheetCard>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  chipScroll: { marginBottom: spacing[3], flexGrow: 0 },
  chips: { flexDirection: 'row', gap: 6, paddingRight: spacing[2] },
  chipAll: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  chipAllLabel: { color: c.bg.primary },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 36, paddingHorizontal: spacing[3], borderRadius: radius.full, borderWidth: 1, borderColor: c.ui.in2, backgroundColor: c.ui.in2 },
  chipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipLabelOn: { color: c.text.primary },
  dot: { width: 9, height: 9, borderRadius: 5 },
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[2], marginBottom: spacing[2] },
  big: { fontSize: 24, fontFamily: 'Inter_900Black', color: c.text.primary },
  readLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: CHART_H + 22, position: 'relative' },
  col: { flex: 1, alignItems: 'center' },
  barArea: { height: CHART_H, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 3 },
  mLabel: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, marginTop: 4, height: 16 },
  mLabelOn: { color: c.text.primary },
  avgLine: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.text.muted, zIndex: 2 },
  stats: { flexDirection: 'row', marginTop: spacing[3], gap: spacing[2] },
  stat: { flex: 1 },
  statV: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.text.primary },
  statL: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 1 },
  note: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: spacing[3] },
}));
