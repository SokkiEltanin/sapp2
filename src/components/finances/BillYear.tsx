import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { SheetCard } from '@/components/design/SheetCard';
import { tr } from '@/i18n';
import { colors } from '@/theme/colors';
import { radius, spacing, themedStyles } from '@/theme';
import type { Expense } from '@/types/finances';
import type { Subscription } from '@/types/subscriptions';
import FitText from '@/ui/FitText';
import { billHistories, type BillHistory, type BillMonth } from '@/utils/billHistory';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import { plural } from '@/utils/plural';

// Opłata rok do roku (utils/billHistory.ts): 12 par słupków, jasny = ostatnie 12 miesięcy, ciemny = ten sam miesiąc rok
// wcześniej. Stuknięty miesiąc ma kwoty nad wykresem i to jest zarazem legenda. Bez zieleni i czerwieni: to obraz, nie alarm.
const SHORT = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const LONG = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const mi = (key: string) => Number(key.slice(5, 7)) - 1;
const long = (key: string) => `${tr(LONG[mi(key)])} ${key.slice(0, 4)}`;
const PLOT = 120;

const moreLess = (d: number) => (d > 0 ? `o ${d}% więcej` : d < 0 ? `o ${-d}% mniej` : 'tyle samo');

export function BillYearChart({ h }: { h: Pick<BillHistory, 'months' | 'versus' | 'years'> }) {
  const s = makeS();
  const tight = useWindowDimensions().width < 350; // na wąskim telefonie co drugi podpis, inaczej się ucinają
  const [sel, setSel] = useState<string | null>(null);
  const last = [...h.months].reverse().find((m) => m.now > 0) ?? h.months[11];
  const cur: BillMonth = h.months.find((m) => m.key === sel) ?? last;
  const max = Math.max(1, ...h.months.flatMap((m) => [m.now, m.prev]));
  const px = (v: number) => (v > 0 ? Math.max(3, (v / max) * PLOT) : 0);
  const diff = cur.now > 0 && cur.prev > 0 ? Math.round(((cur.now - cur.prev) / cur.prev) * 100) : null;
  return (
    <>
      <View style={s.pair}>
        <View style={s.side}>
          <View style={s.cap}><View style={[s.dot, { backgroundColor: colors.text.bright }]} /><FitText style={s.capTxt} minimumFontScale={0.8}>{long(cur.key)}</FitText></View>
          <FitText style={s.big} minimumFontScale={0.6}>{cur.now > 0 ? zl(cur.now) : '—'}</FitText>
        </View>
        <View style={s.side}>
          <View style={s.cap}><View style={[s.dot, { backgroundColor: colors.text.muted }]} /><FitText style={s.capTxt} minimumFontScale={0.8}>{long(cur.prevKey)}</FitText></View>
          <FitText style={[s.big, s.bigPrev]} minimumFontScale={0.6}>{cur.prev > 0 ? zl(cur.prev) : '—'}</FitText>
        </View>
      </View>
      <Text style={s.note}>{diff === 0 ? 'Tyle samo co rok wcześniej.' : diff != null ? (diff > 0 ? `O ${diff}% więcej niż rok wcześniej.` : `O ${-diff}% mniej niż rok wcześniej.`) : cur.now > 0 ? 'Brak płatności z tego miesiąca rok wcześniej.' : 'Brak płatności w tym miesiącu.'}</Text>
      <View style={s.plot}>
        {h.months.map((m, i) => {
          const on = m.key === cur.key;
          return (
            <Pressable key={m.key} style={s.col} onPress={() => { haptic.select(); setSel(m.key); }} accessibilityRole="button" accessibilityState={{ selected: on }}
              accessibilityLabel={`${long(m.key)}: ${m.now > 0 ? zl(m.now) : tr('brak płatności')}, ${tr('rok wcześniej')}: ${m.prev > 0 ? zl(m.prev) : tr('brak płatności')}`}>
              <View style={[s.bars, on && s.barsOn]}>
                <View style={[s.bar, { height: px(m.prev), backgroundColor: colors.text.muted }]} />
                <View style={[s.bar, { height: px(m.now), backgroundColor: colors.text.bright }]} />
              </View>
              <Text style={[s.lbl, on && s.lblOn]} numberOfLines={1}>{tight && i % 2 === 0 && !on ? ' ' : SHORT[mi(m.key)]}</Text>
            </Pressable>
          );
        })}
      </View>
      {h.versus && h.versus.n > 1 ? (
        <Text style={s.sum}>{`${h.versus.n} ${tr(plural(h.versus.n, 'miesiąc', 'miesiące', 'miesięcy'))} do porównania: ${zl(h.versus.now)}, rok wcześniej ${zl(h.versus.prev)}, czyli ${tr(moreLess(h.versus.delta))}.`}</Text>
      ) : <Text style={s.note}>Porównanie całości pojawi się, gdy appka będzie miała rachunki sprzed roku.</Text>}
    </>
  );
}

export function BillYears({ h }: { h: Pick<BillHistory, 'years'> }) {
  const s = makeS();
  return (
    <>
      {h.years.map((y, i) => (
        <View key={y.year} style={[s.year, i > 0 && s.line]}>
          <View style={s.yearL}>
            <Text style={s.yearTxt}>{y.year}</Text>
            <Text style={s.note}>{`${y.count} ${tr(plural(y.count, 'płatność', 'płatności', 'płatności'))}, średnio ${zl(y.total / y.count)}`}</Text>
          </View>
          <Text style={s.yearVal}>{zl(y.total)}</Text>
        </View>
      ))}
    </>
  );
}

/** Arkusz w Opłatach. `open` = id opłaty albo `tag:prąd`; pusty napis = pierwsza z listy (prąd). */
export default function BillYearSheet({ open, onClose, expenses, subs }: { open: string | null; onClose: () => void; expenses: Expense[]; subs: Subscription[] }) {
  const s = makeS();
  const all = useMemo(() => billHistories(expenses, subs), [expenses, subs]); // montuje się dopiero po otwarciu (LazyMount)
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => { if (open != null) setKey(open || null); }, [open]);
  const h = all.find((x) => x.key === key) ?? (key ? undefined : all[0]);
  const name = h?.name ?? subs.find((x) => x.id === key)?.name;
  return (
    <AppBottomSheet visible={open != null} onClose={onClose} maxHeightRatio={0.9} scrollKey={h?.key}
      header={<FitText style={s.title} minimumFontScale={0.75}>{name ? `${tr(name)}: ${tr('rok do roku')}` : 'Rok do roku'}</FitText>}
      footer={all.length > 1 || (all.length === 1 && !h) ? (
        // Wybór opłaty na dole, pod kciukiem
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled">
          {all.map((x) => (
            <TouchableOpacity key={x.key} style={[s.chip, x === h && s.chipOn]} onPress={() => { haptic.select(); setKey(x.key); }} activeOpacity={0.8} accessibilityRole="button" accessibilityState={{ selected: x === h }}>
              <Text style={[s.chipTxt, x === h && s.chipTxtOn]} numberOfLines={1}>{x.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : undefined}>
      {h ? (
        <>
          <SheetCard><BillYearChart key={h.key} h={h} /></SheetCard>
          <SheetCard title="Lata"><BillYears h={h} /></SheetCard>
        </>
      ) : <Text style={s.empty}>Za mało płatności. Wykres pojawi się, gdy appka złapie co najmniej dwie w ostatnich dwóch latach.</Text>}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, paddingBottom: spacing[1] },
  pair: { flexDirection: 'row', gap: spacing[3] },
  side: { flex: 1, minWidth: 0, gap: 2 },
  cap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 3 },
  capTxt: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  big: { fontSize: 20, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },
  bigPrev: { color: c.text.secondary },
  note: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, lineHeight: 16 },
  plot: { flexDirection: 'row', marginTop: spacing[3], marginHorizontal: -spacing[1] },
  col: { flex: 1, alignItems: 'center', gap: 4, paddingBottom: 4 },
  bars: { width: '100%', height: PLOT + 8, paddingTop: 8, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, borderRadius: 6, borderBottomWidth: 1, borderBottomColor: c.ui.line },
  barsOn: { backgroundColor: c.ui.in2 },
  bar: { width: '34%', maxWidth: 12, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  lbl: { width: 32, maxWidth: 32, textAlign: 'center', fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  lblOn: { color: c.text.bright },
  sum: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary, lineHeight: 18, marginTop: spacing[2] },
  year: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: spacing[2] },
  line: { borderTopWidth: 1, borderTopColor: c.ui.line },
  yearL: { flex: 1, minWidth: 0 },
  yearTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  yearVal: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },
  chips: { gap: spacing[2] },
  chip: { minHeight: 42, maxWidth: 200, justifyContent: 'center', paddingHorizontal: spacing[4], borderRadius: radius.full, backgroundColor: c.ui.in },
  chipOn: { backgroundColor: c.text.bright },
  chipTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary },
  empty: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, lineHeight: 18, paddingVertical: spacing[3] },
}));
