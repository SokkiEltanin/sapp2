import LazyMount from '@/components/design/LazyMount';
import AddExpenseModal from '@/components/finances/AddExpenseModal';
import { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Table2 } from 'lucide-react-native';
import { goBack, openTab } from '@/services/nav';
import ScreenHeader from '@/components/design/ScreenHeader';
import EmptyState from '@/components/design/EmptyState';
import FitText from '@/ui/FitText';
import { colors } from '@/theme/colors';
import { isLight } from '@/theme/mode';

// Jasny motyw (2026-12-14): jasnozielony/różowy tekst ginął na białym — ciemniejsze odcienie.
const POS = isLight ? '#14713A' : '#4ADE80';
// Najmocniejsze tło komórki: w ciemnym motywie słabsze, bo jasna kwota na żółtym miała kontrast 2,5:1 (2027-01-01).
const HEAT = isLight ? { row: 0.55, sum: 0.4 } : { row: 0.4, sum: 0.3 };
const NEG = isLight ? '#C81E1E' : '#F87171';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useExpensesStore } from '@/store/expensesStore';
import { useCategoriesVersion } from '@/store/categoriesStore';
import { buildExpenseTable, heat, type TableRow } from '@/utils/expenseTable';
import { metricAmount, type PaceKey } from '@/utils/monthPace';
import { labelFor } from '@/utils/fixedVariable';
import { money, zl, round2 } from '@/utils/money';
import { haptic } from '@/utils/haptics';
import type { Expense } from '@/types/finances';
import { countsAsIncome } from '@/utils/refund';

// Tabela wydatków "jak w Sheets" (2026-11-16, user: "podoba mi się bardziej tabela jak
// w excelu, jak w sheets"). Pierwsza kolumna (kategorie) stoi, miesiące przewijają się
// w bok (start na bieżącym). Kolor komórki = ile w porównaniu z najdroższym miesiącem
// tego wiersza. Stuknięcie w grupę zwija/rozwija podkategorie, w komórkę — lista
// wydatków z tej kategorii w tym miesiącu. Logika: utils/expenseTable.ts.
// Średnia stoi pod nazwą (2026-12-29): jako osobna kolumna była za ostatnim miesiącem i mało kto do niej dojeżdżał.
const NAME_W = 150;
const H = { head: 38, group: 46, row: 44, total: 46 };
const PERIODS = [6, 12, 24] as const;

const alpha = (a: number) => Math.round(a * 255).toString(16).padStart(2, '0');

export default function ExpenseTableScreen() {
  const s = makeS();
  const expenses = useExpensesStore((st) => st.expenses);
  const catVer = useCategoriesVersion();
  const [n, setN] = useState<(typeof PERIODS)[number]>(12);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [drill, setDrill] = useState<{ key: string; label: string; month: string; monthLabel: string } | null>(null);
  const [edit, setEdit] = useState<Expense | null>(null);
  const from = useRef<typeof drill>(null);
  const hScroll = useRef<ScrollView>(null);
  const viewW = useRef(0);
  const [help, setHelp] = useState(false);
  const t = useMemo(() => buildExpenseTable(expenses, n), [expenses, n, catVer]); // eslint-disable-line react-hooks/exhaustive-deps

  // Szerokość z najdłuższej kwoty w tabeli: „1 012 327,85” nie kończy się „…”, a zwykłe kwoty mieszczą więcej miesięcy.
  const width = (vals: number[], min: number) => Math.max(min, Math.ceil(Math.max(0, ...vals.map((v) => money(v).length)) * 7.2) + 18);
  const all = [t.total, t.income, t.balance, ...t.groups];
  const colW = width(all.flatMap((x) => x.values), 76);
  const sumW = width(all.map((x) => x.total), 84);
  // Start: bieżący miesiąc przy prawej krawędzi, suma dalej w prawo. Liczone z kolumn, nie z pomiaru treści (bywał nieaktualny).
  const position = () => {
    if (!viewW.current) return;
    const x = Math.max(0, n * colW - viewW.current);
    setTimeout(() => hScroll.current?.scrollTo({ x, animated: false }), 0);
  };
  const allCollapsed = t.groups.length > 0 && t.groups.every((g) => collapsed.has(g.key));
  const toggleAll = () => { haptic.tap(); setCollapsed(allCollapsed ? new Set() : new Set(t.groups.map((g) => g.key))); };
  const toggle = (k: string) => { haptic.tap(); setCollapsed((c) => { const x = new Set(c); if (x.has(k)) x.delete(k); else x.add(k); return x; }); };

  const empty = !t.total.total && !t.income.total;

  // Kolejność wierszy: [typ, wiersz]
  const lines: { kind: 'group' | 'row' | 'total' | 'income' | 'balance'; r: TableRow; group?: string }[] = [];
  for (const g of t.groups) {
    lines.push({ kind: 'group', r: g });
    if (!collapsed.has(g.key)) for (const r of g.rows) lines.push({ kind: 'row', r, group: g.key });
  }
  lines.push({ kind: 'total', r: t.total }, { kind: 'income', r: t.income }, { kind: 'balance', r: t.balance });
  const heightOf = (k: string) => (k === 'group' ? H.group : k === 'row' ? H.row : H.total);

  const cell = (ln: (typeof lines)[number], v: number, i: number, rowMax: number) => {
    const isBal = ln.kind === 'balance';
    const a = isBal ? 0 : heat(v, rowMax) * (ln.kind === 'row' ? HEAT.row : HEAT.sum);
    const bg = isBal ? (v > 0 ? '#4ADE8022' : v < 0 ? '#F8717122' : 'transparent') : a > 0 ? ln.r.color + alpha(0.06 + a) : 'transparent';
    const fg = isBal ? (v > 0 ? POS : v < 0 ? NEG : colors.text.muted) : v > 0 ? (ln.kind === 'row' && (isLight || a < 0.2) ? colors.text.primary : colors.text.bright) : colors.text.muted;
    const tappable = !isBal && v !== 0;
    const m = t.months[i];
    return (
      <TouchableOpacity key={i} disabled={!tappable} activeOpacity={0.6}
        onPress={() => { haptic.tap(); setDrill({ key: ln.r.key, label: ln.r.label, month: m.key, monthLabel: m.label }); }}
        accessibilityLabel={`${ln.r.label}, ${m.label}: ${zl(v)}`}
        style={[s.cell, { width: colW, height: heightOf(ln.kind), backgroundColor: bg }, i === t.months.length - 1 && s.cellNow]}>
        <Text style={[s.cellTxt, { color: fg }, ln.kind !== 'row' && s.cellBold]} numberOfLines={1}>
          {v === 0 ? '–' : money(v)}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <ScreenHeader title="Tabela wydatków" onBack={goBack} />
      {/* Okres pod nagłówkiem (2026-12-15, przegląd UI): nagłówek jak na innych ekranach — jedna linia, tytuł na środku. */}
      {empty ? (
        <EmptyState icon={Table2} title="Tabela czeka na wydatki" text="Po pierwszym wydatku zobaczysz tu kategorie i miesiące obok siebie." action={{ label: 'Dodaj wydatek', onPress: () => openTab('/finances', { add: '1' }) }} />
      ) : (<>
      <View style={s.periodRow}>
        <View style={s.periods}>
          {PERIODS.map((p) => (
            <TouchableOpacity key={p} onPress={() => { haptic.tap(); setN(p); }} style={[s.period, n === p && s.periodOn]} accessibilityRole="button" accessibilityState={{ selected: n === p }}>
              <Text style={[s.periodTxt, n === p && s.periodTxtOn]}>{p} mies.</Text>
            </TouchableOpacity>
          ))}
        </View>
        {t.groups.length > 0 && (
          <TouchableOpacity onPress={toggleAll} style={s.fold} accessibilityRole="button" accessibilityLabel={allCollapsed ? 'Rozwiń wszystkie grupy' : 'Zwiń wszystkie grupy'}>
            {allCollapsed ? <ChevronsUpDown size={15} color={colors.text.primary} /> : <ChevronsDownUp size={15} color={colors.text.primary} />}
            <Text style={s.foldTxt}>{allCollapsed ? 'Rozwiń' : 'Zwiń'}</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body}>
        <View style={s.table}>
          {/* Stała kolumna nazw */}
          <View style={{ width: NAME_W }}>
            <View style={[s.nameCell, s.headCell, { height: H.head }]}><Text style={s.headTxt}>Kategoria</Text></View>
            {lines.map((ln) => (
              <TouchableOpacity key={ln.kind + ln.r.key} disabled={ln.kind !== 'group'} onPress={() => toggle(ln.r.key)} activeOpacity={0.7}
                accessibilityRole={ln.kind === 'group' ? 'button' : undefined} accessibilityState={ln.kind === 'group' ? { expanded: !collapsed.has(ln.r.key) } : undefined}
                style={[s.nameCell, { height: heightOf(ln.kind) }, ln.kind === 'group' && s.groupName, ln.kind === 'total' && s.totalTop]}>
                {ln.kind === 'group'
                  ? (collapsed.has(ln.r.key) ? <ChevronRight size={13} color={colors.text.muted} /> : <ChevronDown size={13} color={colors.text.muted} />)
                  : ln.kind === 'row' ? <View style={[s.dot, { backgroundColor: ln.r.color }]} /> : null}
                <View style={s.nameMain}>
                  <FitText style={[ln.kind === 'row' ? s.rowName : s.groupTxt, ln.kind === 'income' && { color: POS }]} minimumFontScale={0.85} numberOfLines={ln.r.avg ? 1 : 2}>{ln.r.label}</FitText>
                  {ln.r.avg ? <Text style={s.avg} numberOfLines={1}>śr. {money(ln.r.avg)}</Text> : null}
                </View>
              </TouchableOpacity>
            ))}
          </View>

          {/* Miesiące — poziomo */}
          <ScrollView ref={hScroll} horizontal showsHorizontalScrollIndicator
            onLayout={(e) => { viewW.current = e.nativeEvent.layout.width; position(); }}
            onContentSizeChange={position}>
            <View>
              <View style={[s.rowLine, { height: H.head }]}>
                {t.months.map((m, i) => (
                  <View key={m.key} style={[s.cell, s.headCell, { width: colW, height: H.head }, i === t.months.length - 1 && s.cellNow]}>
                    <Text style={[s.headTxt, i === t.months.length - 1 && { color: colors.text.bright }]}>{m.label}</Text>
                  </View>
                ))}
                <View style={[s.cell, s.headCell, s.statCol, { width: sumW, height: H.head }]}><Text style={s.headTxt}>Razem</Text></View>
              </View>
              {lines.map((ln) => {
                const rowMax = Math.max(0, ...ln.r.values);
                return (
                  <View key={ln.kind + ln.r.key} style={[s.rowLine, ln.kind === 'group' && s.groupLine, ln.kind === 'total' && s.totalTop]}>
                    {ln.r.values.map((v, i) => cell(ln, v, i, rowMax))}
                    <View style={[s.cell, s.statCol, { width: sumW, height: heightOf(ln.kind) }]}>
                      <Text style={[s.cellTxt, s.statTxt, s.cellBold]} numberOfLines={1}>{ln.r.total ? money(ln.r.total) : '–'}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
        <Text style={s.note}>Kwoty w zł. Stuknij kwotę, żeby zobaczyć te wydatki.</Text>
        <TouchableOpacity onPress={() => { haptic.tap(); setHelp((v) => !v); }} style={s.helpBtn} accessibilityRole="button" accessibilityState={{ expanded: help }}>
          <Text style={s.foldTxt}>{help ? 'Zwiń opis' : 'Jak czytać tabelę?'}</Text>
        </TouchableOpacity>
        {help && <Text style={[s.note, { marginTop: 0 }]}>Mocniejszy kolor = drożej niż w innych miesiącach tego wiersza. Stuknij grupę, żeby ją zwinąć. Średnia liczy wszystkie pełne miesiące od początku danych, także te z zerem (np. gdy jesz zapasy kupione wcześniej).</Text>}
      </ScrollView>

      </>)}

      <DrillSheet drill={drill} onClose={() => setDrill(null)} expenses={expenses} onEdit={(e) => { from.current = drill; setEdit(e); }} />
      {/* Wydatek na miejscu: po zamknięciu wraca lista z tej samej komórki (2027-01-02). */}
      <LazyMount visible={!!edit}>
        <AddExpenseModal visible={!!edit} onClose={() => { setEdit(null); const d = from.current; setTimeout(() => setDrill(d), 260); }} editingExpense={edit} />
      </LazyMount>
    </SafeAreaView>
  );
}

function amountFor(e: Expense, key: string): number {
  if (key === 'income') return countsAsIncome(e) ? e.amount : 0; // bez przelewów własnych i zwrotów pod wydatek
  return metricAmount(e, key as PaceKey);
}

function DrillSheet({ drill, onClose, expenses, onEdit }: { onEdit: (e: Expense) => void; drill: { key: string; label: string; month: string; monthLabel: string } | null; onClose: () => void; expenses: Expense[] }) {
  const s = makeS();
  const rows = useMemo(() => {
    if (!drill) return [];
    return expenses
      .filter((e) => (e.date ?? '').startsWith(drill.month))
      .map((e) => ({ e, amt: round2(amountFor(e, drill.key)) }))
      .filter((x) => x.amt > 0)
      .sort((a, b) => b.e.date.localeCompare(a.e.date) || b.amt - a.amt);
  }, [drill, expenses]);
  const sum = round2(rows.reduce((a, x) => a + x.amt, 0));
  return (
    <AppBottomSheet visible={!!drill} onClose={onClose} header={
      <View style={s.drillHead}>
        <Text style={s.drillTitle} numberOfLines={2}>{drill?.label} · {drill?.monthLabel}</Text>
        <Text style={s.drillSum}>{zl(sum)}</Text>
      </View>
    }>
      {rows.map(({ e, amt }) => (
        <TouchableOpacity key={e.id} style={s.drillRow} activeOpacity={0.7} accessibilityRole="button"
          onPress={() => { haptic.tap(); onClose(); setTimeout(() => onEdit(e), 260); }}>
          <Text style={s.drillDate}>{e.date.slice(8, 10)}.{e.date.slice(5, 7)}</Text>
          <Text style={s.drillName} numberOfLines={2}>{labelFor(e)}</Text>
          <Text style={s.drillAmt}>{zl(amt)}</Text>
          <ChevronRight size={14} color={colors.text.muted} />
        </TouchableOpacity>
      ))}
      {rows.length === 0 && <Text style={s.note}>Brak wydatków.</Text>}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  periodRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: spacing[3], paddingBottom: spacing[2] },
  periods: { flex: 1, maxWidth: 420, flexDirection: 'row', padding: 3, borderRadius: radius.md, backgroundColor: c.bg.card },
  period: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  fold: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: c.bg.card },
  foldTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  periodOn: { backgroundColor: c.text.bright },
  periodTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  periodTxtOn: { color: c.bg.primary },
  body: { paddingHorizontal: spacing[3], paddingBottom: spacing[6] },
  table: { flexDirection: 'row', borderRadius: radius.lg, overflow: 'hidden', backgroundColor: c.bg.card },
  rowLine: { flexDirection: 'row' },
  groupLine: { backgroundColor: c.ui.in },
  totalTop: { borderTopWidth: 1, borderTopColor: c.ui.dim },
  nameCell: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRightWidth: 1, borderRightColor: c.ui.line, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.ui.line, backgroundColor: c.bg.card },
  groupName: { backgroundColor: c.ui.in },
  headCell: { backgroundColor: c.ui.in2, borderBottomWidth: 1, borderBottomColor: c.ui.dim },
  headTxt: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  nameMain: { flex: 1, minWidth: 0 },
  avg: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted, fontVariant: ['tabular-nums'], marginTop: 1 },
  groupTxt: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.bright },
  rowName: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
  dot: { width: 7, height: 7, borderRadius: 4, marginLeft: 3 },
  cell: { alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 8, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: c.ui.line, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.ui.line },
  cellNow: { borderLeftWidth: 1, borderLeftColor: c.text.muted },
  cellTxt: { fontSize: 12, fontFamily: 'Inter_600SemiBold', fontVariant: ['tabular-nums'] },
  cellBold: { fontFamily: 'Inter_800ExtraBold' },
  statCol: { backgroundColor: c.ui.in },
  statTxt: { color: c.text.secondary },
  helpBtn: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  note: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, lineHeight: 18, marginTop: spacing[3], paddingHorizontal: 4 },
  drillHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[2], paddingBottom: spacing[2] },
  drillTitle: { flex: 1, fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  drillSum: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },
  drillRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: 50, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.ui.line },
  drillDate: { width: 42, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  drillName: { flex: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  drillAmt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.bright, fontVariant: ['tabular-nums'] },
}));

export { ErrorBoundary } from '@/components/ScreenError';
