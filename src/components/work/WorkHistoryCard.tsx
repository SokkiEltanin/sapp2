import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, ListChecks } from 'lucide-react-native';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import FitText from '@/ui/FitText';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import { MONTH_SHORT } from '@/utils/foodStats';
import type { WorkHistoryRow } from '@/utils/workSummary';

// Porównanie miesięcy na ekranie Pracy (2026-12-17, user: „porównanie godzin z poprzednich miesięcy, ile
// przepracowanych, jaka wypłata”). Słupki godzin albo wypłat (przełącznik), stuknięcie słupka = szczegóły
// miesiąca i różnica do poprzedniego; pod spodem średnie i najlepszy miesiąc (tylko pełne miesiące).
// Dane: utils/workSummary.ts `workHistory`.

const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const hrs = (h: number) => { const r = Math.round(h * 2) / 2; return Number.isInteger(r) ? String(r) : r.toFixed(1).replace('.', ','); };
const shiftWord = (n: number) => (n === 1 ? 'zmiana' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'zmiany' : 'zmian');
const signed = (v: number, fmt: (n: number) => string) => (v > 0 ? `+${fmt(v)}` : v < 0 ? `−${fmt(-v)}` : '±0');
const kZl = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',')}k` : String(Math.round(n)));

type Metric = 'hours' | 'pay';

// `shifts` (2026-12-17): w trybie kalendarza wybrany miesiąc ma przycisk „Zmiany” → lista z poprawkami z ekranu Pracy.
export default function WorkHistoryCard({ rows, showShifts, openMonth, onToggleShifts, renderShifts }: {
  rows: WorkHistoryRow[]; showShifts: boolean;
  openMonth?: string | null; onToggleShifts?: (ym: string) => void; renderShifts?: (ym: string) => ReactNode;
}) {
  const s = makeS();
  const hasPay = rows.some((r) => r.pay != null);
  const [metric, setMetric] = useState<Metric>('hours');
  // Praca bez godzin (ręcznie, bez wymiaru): same wypłaty, bez pustego wykresu i „0 h” (2026-12-25).
  const hasHours = rows.some((r) => r.hours > 0);
  const m: Metric = hasPay ? (hasHours ? metric : 'pay') : 'hours';
  const [sel, setSel] = useState<string | null>(null);
  const val = (r: WorkHistoryRow) => (m === 'hours' ? r.hours : r.pay ?? 0);
  const max = Math.max(1, ...rows.map(val));
  const selected = rows.find((r) => r.month === sel) ?? rows.filter((r) => !r.current).slice(-1)[0] ?? rows[rows.length - 1];
  const prev = selected ? rows[rows.indexOf(selected) - 1] : undefined;

  const stats = useMemo(() => {
    const full = rows.filter((r) => !r.current && r.hours > 0);
    const paid = rows.filter((r) => r.pay != null);
    const avgH = full.length ? full.reduce((a, r) => a + r.hours, 0) / full.length : null;
    const avgPay = paid.length ? paid.reduce((a, r) => a + (r.pay ?? 0), 0) / paid.length : null;
    const best = [...paid].sort((a, b) => (b.pay ?? 0) - (a.pay ?? 0))[0] ?? [...full].sort((a, b) => b.hours - a.hours)[0];
    const totH = rows.reduce((a, r) => a + r.hours, 0);
    const totPay = paid.reduce((a, r) => a + (r.pay ?? 0), 0);
    return { avgH, avgPay, best, totH, totPay, n: hasHours ? rows.length : paid.length };
  }, [rows]);

  if (rows.length < 2 || (!hasPay && !hasHours)) return null;

  return (
    <View style={s.card}>
      <View style={s.head}>
        <Text style={s.label}>Miesiące</Text>
        {hasPay && hasHours && (
          <View style={s.seg}>
            {(['hours', 'pay'] as const).map((k) => (
              <TouchableOpacity key={k} style={[s.segBtn, m === k && s.segOn]} onPress={() => { haptic.select(); setMetric(k); }} activeOpacity={0.7}>
                <Text style={[s.segTxt, m === k && s.segTxtOn]}>{k === 'hours' ? 'godziny' : 'wypłata'}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      <View style={s.chart}>
        {rows.map((r) => {
          const v = val(r);
          const on = selected?.month === r.month;
          return (
            <TouchableOpacity key={r.month} style={s.col} activeOpacity={0.7} onPress={() => { haptic.select(); setSel(r.month); }}>
              <Text style={[s.colVal, on && s.colValOn]} numberOfLines={1}>{v > 0 ? (m === 'hours' ? (rows.length > 8 ? String(Math.round(v)) : hrs(v)) : kZl(v)) : ''}</Text>
              <View style={s.track}>
                <View style={[s.bar, { height: `${Math.max(v > 0 ? 3 : 0, (v / max) * 100)}%` }, on && s.barOn, r.current && s.barCur]} />
              </View>
              <Text style={[s.colLbl, on && s.colLblOn]}>{MONTH_SHORT[Number(r.month.slice(5, 7)) - 1]}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {selected && (
        <View style={s.detail}>
          <View style={s.dHead}>
          <Text style={s.dTitle}>{MONTHS[Number(selected.month.slice(5, 7)) - 1]}{' '}{selected.month.slice(0, 4)}{selected.current ? ' · do dziś' : ''}</Text>
            {prev && <Text style={s.dNote}>{`różnica do: ${MONTHS[Number(prev.month.slice(5, 7)) - 1]}`}</Text>}
          </View>
          <View style={s.dRow}>
            {hasHours && <View style={s.dCell}>
                <Text style={s.dVal}>{hrs(selected.hours)} h</Text>
                <Text style={s.dSub}>{showShifts && selected.shifts ? `${selected.shifts} ${shiftWord(selected.shifts)}` : 'przepracowane'}</Text>
                {prev && !(selected.current && !showShifts) && <Text style={[s.dDelta, !showShifts ? null : selected.hours - prev.hours > 0 ? s.up : selected.hours - prev.hours < 0 ? s.down : null]}>{signed(Math.round((selected.hours - prev.hours) * 2) / 2, hrs)} h</Text>}
              </View>}
            <View style={s.dCell}>
              <FitText style={s.dVal} minimumFontScale={0.7}>{selected.pay != null ? zl(selected.pay) : '—'}</FitText>
              <Text style={s.dSub}>{selected.pay != null ? 'wypłata' : selected.current ? 'jeszcze nie wpłynęła' : 'brak wypłaty'}</Text>
              {prev && selected.pay != null && prev.pay != null && <Text style={[s.dDelta, selected.pay - prev.pay > 0 ? s.up : selected.pay - prev.pay < 0 ? s.down : null]}>{signed(Math.round(selected.pay - prev.pay), (n) => zl(n))}</Text>}
            </View>
            {hasHours && <View style={s.dCell}>
                <Text style={s.dVal}>{selected.rate != null ? zl(selected.rate) : '—'}</Text>
                <Text style={s.dSub}>za godzinę</Text>
                {prev && selected.rate != null && prev.rate != null && <Text style={[s.dDelta, selected.rate - prev.rate > 0.005 ? s.up : selected.rate - prev.rate < -0.005 ? s.down : null]}>{signed(Math.round((selected.rate - prev.rate) * 100) / 100, (n) => zl(n))}</Text>}
              </View>}
          </View>
          {showShifts && onToggleShifts && (
            <TouchableOpacity style={s.shBtn} onPress={() => onToggleShifts(selected.month)} activeOpacity={0.7}>
              <ListChecks size={14} color={s.shTxt.color} />
              <Text style={s.shTxt}>{openMonth === selected.month ? 'Ukryj zmiany' : 'Zmiany — zobacz i popraw'}</Text>
              {openMonth === selected.month ? <ChevronUp size={14} color={s.shTxt.color} /> : <ChevronDown size={14} color={s.shTxt.color} />}
            </TouchableOpacity>
          )}
          {renderShifts?.(selected.month)}
        </View>
      )}

      <View style={s.stats}>
        <View style={s.stat}>
          <Text style={s.statLbl}>Średnio</Text>
          <FitText style={s.statVal} minimumFontScale={0.6}>{!hasHours && stats.avgPay != null ? zl(stats.avgPay) : stats.avgH != null ? `${hrs(stats.avgH)} h` : '—'}</FitText>
          <FitText style={s.statSub} minimumFontScale={0.7}>{hasHours && stats.avgPay != null ? zl(stats.avgPay) : 'na miesiąc'}</FitText>
        </View>
        <View style={s.stat}>
          <Text style={s.statLbl}>Razem</Text>
          <FitText style={s.statVal} minimumFontScale={0.6}>{hasHours ? `${hrs(stats.totH)} h` : zl(stats.totPay)}</FitText>
          <FitText style={s.statSub} minimumFontScale={0.7}>{hasHours && stats.totPay > 0 ? zl(stats.totPay) : `${stats.n} mies.`}</FitText>
        </View>
        <View style={s.stat}>
          <FitText style={s.statLbl} minimumFontScale={0.8}>Najlepszy</FitText>
          <Text style={s.statVal} numberOfLines={1}>{stats.best ? MONTHS[Number(stats.best.month.slice(5, 7)) - 1] : '—'}</Text>
          <Text style={s.statSub} numberOfLines={1}>{stats.best ? (stats.best.pay != null ? zl(stats.best.pay) : `${hrs(stats.best.hours)} h`) : ''}</Text>
        </View>
      </View>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, padding: spacing[4], marginBottom: spacing[3] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  seg: { flexDirection: 'row', backgroundColor: c.ui.in, borderRadius: 999, padding: 2 },
  segBtn: { paddingHorizontal: spacing[3], paddingVertical: 4, borderRadius: 999 },
  segOn: { backgroundColor: c.ui.in2 },
  segTxt: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  segTxtOn: { color: c.text.primary },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 135, marginTop: spacing[3] },
  col: { flex: 1, alignItems: 'center', height: '100%' },
  colVal: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted, fontVariant: ['tabular-nums'], height: 16, width: 34, maxWidth: 34, textAlign: 'center' },
  colValOn: { color: c.text.primary, fontFamily: 'Inter_800ExtraBold' },
  track: { flex: 1, width: '100%', justifyContent: 'flex-end', marginVertical: 3 },
  bar: { width: '100%', borderRadius: 4, backgroundColor: c.text.muted, opacity: 0.45 },
  barOn: { backgroundColor: c.text.primary, opacity: 1 },
  barCur: { borderWidth: 1, borderStyle: 'dashed', borderColor: c.text.secondary, backgroundColor: 'transparent', opacity: 1 },
  colLbl: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  colLblOn: { color: c.text.primary, fontFamily: 'Inter_800ExtraBold' },
  detail: { marginTop: spacing[3], backgroundColor: c.ui.in, borderRadius: radius.md, padding: spacing[3] },
  dTitle: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  dHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing[2], marginBottom: spacing[2] },
  dRow: { flexDirection: 'row', gap: spacing[2] },
  dCell: { flex: 1, gap: 1 },
  dVal: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'] },
  dSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  dDelta: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginTop: 2, fontVariant: ['tabular-nums'] },
  up: { color: c.accent.green },
  down: { color: c.accent.orange },
  shBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[3], alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: spacing[3], borderRadius: 999, backgroundColor: c.bg.card },
  shTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  dNote: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  stats: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] },
  stat: { flex: 1, backgroundColor: c.ui.in, borderRadius: radius.md, paddingVertical: spacing[2], paddingHorizontal: spacing[2], gap: 2 },
  statLbl: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.3 },
  statVal: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'] },
  statSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
}));
