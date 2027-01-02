import { plural } from '@/utils/plural';
import { saveTextFile } from '@/services/localBackup';
import { transactionsCsv, csvFileName } from '@/utils/csvExport';
import { logError } from '@/services/errorLog';
import { useMemo, useState, useRef, useCallback, useEffect, memo, useDeferredValue, type ReactElement } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, Animated, Platform, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { X, Search, Receipt, SearchX, SlidersHorizontal, FileDown, CalendarDays } from 'lucide-react-native';
import EmptyState from '@/components/design/EmptyState';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import type { Expense } from '@/types/finances';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import NumberInput from '@/components/design/NumberInput';
import { TxAmount } from '@/components/finances/AmountCol';
import { haptic } from '@/utils/haptics';
import { pendingFxOf } from '@/utils/fx';
import { filterTransactions, summarize, activeFilterCount, datePreset, EMPTY_FILTER, type TxFilter, type TxKind, type TxBucket, type TxHit } from '@/utils/txFilter';
import { EXPENSE_CATEGORIES } from '@/utils/expenseCategory';
import { toDisplayDate } from '@/utils/dateInput';
import RangeCalendar from '@/components/design/RangeCalendar';
import { groupTransactions, txDetail, txColor, bucketLabel, otherPayer, FLOW_COLOR, type GroupMode } from '@/utils/txGroup';
import { zl, money } from '@/utils/money';
import { SHEET_TEXT_SCALE } from '@/i18n/rn';
import { usePeopleStore } from '@/store/peopleStore';
import { payerLabel } from '@/utils/payer';

// Pełna lista transakcji (Faza 2.4, 2026-11-01) — "Ostatnie transakcje" na ekranie
// Finanse pokazuje kilka pozycji, tu żyje reszta. `onSelect` NIE zamyka tego modala
// (po edycji user wraca tu, do listy).
//
// Szukanie i filtry (2026-11-14, user: "szukanie lepsze i filtrowanie po rodzaju —
// wydatek czy przychód, cena od do, data"): szukajka łapie też pozycje paragonu
// ("gouda" → paragon z Lidla) i kwotę ("12,50"); pod nią Wszystkie/Wydatki/Przychody
// i zwinięte "Filtry" (kwota od–do, data: szybkie zakresy albo od–do, rodzaj:
// jedzenie/stałe/zmienne/kategoria). Logika: utils/txFilter.ts. Pod filtrami
// podsumowanie wyników (ile, suma wydatków, suma przychodów).
// FlatList (`scrollable={false}`) — lista bywa długa i ma własny scroll.

const txWord = (n: number) => plural(n, 'transakcja', 'transakcje', 'transakcji');
const KINDS: { k: TxKind; label: string }[] = [{ k: 'all', label: 'Razem' }, { k: 'expense', label: 'Wydatki' }, { k: 'income', label: 'Przychody' }, { k: 'own', label: 'Własne' }];
const PRESETS: { p: 'thisMonth' | 'lastMonth' | 'days30' | 'thisYear'; label: string }[] = [
  { p: 'thisMonth', label: 'Ten miesiąc' }, { p: 'lastMonth', label: 'Poprzedni' }, { p: 'days30', label: '30 dni' }, { p: 'thisYear', label: 'Ten rok' },
];
const BUCKETS: { b: TxBucket; label: string }[] = [
  { b: 'food', label: 'Jedzenie' }, { b: 'fixed', label: 'Stałe' }, { b: 'variable', label: 'Zmienne' },
  ...EXPENSE_CATEGORIES.map((c) => ({ b: `cat:${c.tag}` as TxBucket, label: c.label })),
];

export default function TransactionsModal({
  visible, onClose, expenses, onSelect, onAdd, range,
}: {
  visible: boolean;
  onClose: () => void;
  expenses: Expense[];
  onSelect: (e: Expense) => void;
  /** pusty stan „Dodaj transakcję” (2026-12-13) — ekran zamyka modal i otwiera dodawanie */
  onAdd?: () => void;
  /** Od razu zawężone do dat (karta miesiąca w Kolekcji) — zwykły filtr, da się go zdjąć. */
  range?: { from: string; to: string };
}) {
  const s = makeS();
  const [f, setF] = useState<TxFilter>({ ...EMPTY_FILTER, ...range });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const set = (patch: Partial<TxFilter>) => setF((cur) => ({ ...cur, ...patch }));

  const fd = useDeferredValue(f); // litera pojawia się od razu, lista chwilę po niej
  const hits = useMemo(() => filterTransactions(expenses, fd), [expenses, fd]);
  // Grupy (2026-11-17): domyślnie dni; nagłówek grupy z sumą, wiersz z detalami paragonu.
  const [mode, setMode] = useState<GroupMode>('day');
  const rows = useMemo(() => {
    const out: ({ t: 'h'; key: string; label: string; out: number; in: number; n: number } | { t: 'r'; key: string; hit: (typeof hits)[number] })[] = [];
    for (const g of groupTransactions(hits, mode)) {
      out.push({ t: 'h', key: `h_${g.key}`, label: g.label, out: g.out, in: g.in, n: g.hits.length });
      for (const h of g.hits) out.push({ t: 'r', key: h.e.id, hit: h });
    }
    return out;
  }, [hits, mode]);
  const onSelectRef = useRef(onSelect); onSelectRef.current = onSelect;
  const select = useCallback((e: Expense) => onSelectRef.current(e), []);
  const sum = useMemo(() => summarize(hits), [hits]);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<string | null>(null);
  const exportCsv = async () => {
    if (!hits.length || exporting) return;
    haptic.tap();
    setExporting(true);
    try {
      const where = await saveTextFile(csvFileName(new Date()), transactionsCsv(hits.map((h) => h.e)), 'text/csv');
      if (where) { haptic.success(); setExported('zapisano'); setTimeout(() => setExported(null), 2500); }
    } catch (e) {
      logError('eksport CSV', e);
      setExported('błąd');
      setTimeout(() => setExported(null), 2500);
    } finally {
      setExporting(false);
    }
  };
  const nActive = activeFilterCount(f);
  const narrowed = nActive > 0 || f.query.trim().length > 0;

  const setDates = (from?: string, to?: string) => set({ from, to });
  const presetOn = (p: typeof PRESETS[number]['p']) => { const r = datePreset(p); return f.from === r.from && f.to === r.to; };
  const clearAll = () => { haptic.tap(); setF({ ...EMPTY_FILTER, query: f.query }); };

  const header = (
    <>
      <View style={s.header}>
        <Text style={s.title}>Transakcje</Text>
        {/* Eksport tego, co widać po filtrach (2026-11-14) — CSV pod polskiego Excela. */}
        <TouchableOpacity onPress={exportCsv} hitSlop={8} style={s.csvBtn} disabled={!hits.length || exporting} accessibilityLabel="Eksport do CSV">
          <FileDown size={15} color={hits.length ? colors.text.secondary : colors.text.muted} />
          <Text style={[s.csvLabel, !hits.length && { color: colors.text.muted }]}>{exporting ? '…' : exported ?? 'CSV'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { haptic.tap(); onClose(); }} hitSlop={8} style={s.closeBtn} accessibilityLabel="Zamknij">
          <X size={18} color={colors.text.secondary} />
        </TouchableOpacity>
      </View>
      {/* Filtry obok szukania (2026-12-29): rodzaj ma cały rząd dla siebie, napisy się nie stykają. */}
      <View style={s.topRow}>
      <View style={s.searchRow}>
        <Search size={15} color={colors.text.muted} />
        <TextInput
          value={f.query}
          onChangeText={(query) => set({ query })}
          placeholder="Sklep, produkt, kwota, tag…"
          placeholderTextColor={colors.text.muted}
          style={s.searchInput}
          autoCorrect={false}
        />
        {f.query.length > 0 && (
          <TouchableOpacity onPress={() => { haptic.tap(); set({ query: '' }); }} hitSlop={8} accessibilityLabel="Wyczyść szukanie"><X size={14} color={colors.text.muted} /></TouchableOpacity>
        )}
      </View>
        <TouchableOpacity style={[s.filterBtn, (filtersOpen || nActive - (f.kind !== 'all' ? 1 : 0) > 0) && s.filterBtnOn]} onPress={() => { haptic.tap(); setFiltersOpen((v) => !v); }} accessibilityLabel="Filtry">
          <SlidersHorizontal size={15} color={filtersOpen || nActive - (f.kind !== 'all' ? 1 : 0) > 0 ? colors.bg.primary : colors.text.primary} />
          {nActive - (f.kind !== 'all' ? 1 : 0) > 0 && <Text style={[s.filterCount, { color: colors.bg.primary }]}>{nActive - (f.kind !== 'all' ? 1 : 0)}</Text>}
        </TouchableOpacity>
      </View>

      <View style={s.kindRow}>
        <View style={s.seg}>
          {KINDS.map((k) => (
            <TouchableOpacity key={k.k} style={[s.segItem, f.kind === k.k && s.segOn]} onPress={() => { haptic.select(); set({ kind: k.k }); }} activeOpacity={0.8}>
              <Text style={[s.segLabel, f.kind === k.k && s.segLabelOn]} numberOfLines={1}>{k.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {filtersOpen && (
        <View style={s.filters}>
          <Text style={s.fLabel}>Kwota (zł)</Text>
          <View style={s.fRow}>
            <NumberInput value={f.min} onChangeValue={(min) => set({ min })} style={s.fInput} placeholder="od" placeholderTextColor={colors.text.muted} />
            <Text style={s.dash}>–</Text>
            <NumberInput value={f.max} onChangeValue={(max) => set({ max })} style={s.fInput} placeholder="do" placeholderTextColor={colors.text.muted} />
          </View>

          <Text style={[s.fLabel, s.fGap]}>Data</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled">
            {PRESETS.map((p) => {
              const on = presetOn(p.p);
              return (
                <TouchableOpacity key={p.p} style={[s.chip, on && s.chipOn]} onPress={() => { haptic.select(); if (on) setDates(); else { const r = datePreset(p.p); setDates(r.from, r.to); } }}>
                  <Text style={[s.chipLabel, on && s.chipLabelOn]}>{p.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          {/* Kalendarz zamiast wpisywania (2026-11-16, user: "wpisałem i nic nie zrobiło"):
              1. stuknięcie = ten dzień, 2. = koniec zakresu; filtruje od razu. */}
          <View style={[s.fRow, { marginTop: spacing[2] }]}>
            <TouchableOpacity style={s.rangeBtn} onPress={() => { haptic.tap(); setCalOpen((v) => !v); }} accessibilityState={{ expanded: calOpen }}>
              <CalendarDays size={14} color={colors.text.secondary} />
              <Text style={s.rangeTxt}>{f.from ? (f.to && f.to !== f.from ? `${toDisplayDate(f.from)} – ${toDisplayDate(f.to)}` : toDisplayDate(f.from)) : 'Wybierz dni'}</Text>
            </TouchableOpacity>
            {(f.from || f.to) && (
              <TouchableOpacity onPress={() => { haptic.tap(); setDates(); }} hitSlop={8}>
                <Text style={s.rangeClear}>wyczyść</Text>
              </TouchableOpacity>
            )}
          </View>
          {calOpen && <View style={s.cal}>
            <RangeCalendar key={f.to ?? ''} from={f.from} to={f.to} onChange={(from, to) => setDates(from, to)} />
          </View>}

          <Text style={[s.fLabel, s.fGap]}>Rodzaj</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled">
            {BUCKETS.map((b) => {
              const on = f.bucket === b.b;
              return (
                <TouchableOpacity key={b.b} style={[s.chip, on && s.chipOn]} onPress={() => { haptic.select(); set({ bucket: on ? undefined : b.b }); }}>
                  <Text style={[s.chipLabel, on && s.chipLabelOn]}>{b.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <TouchableOpacity style={s.showBtn} activeOpacity={0.8} onPress={() => { haptic.tap(); setFiltersOpen(false); setCalOpen(false); }}>
            <Text style={s.showTxt}>Pokaż {sum.count} {txWord(sum.count)}</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={s.modeRow}>
        {([['day', 'Dni'], ['week', 'Tygodnie'], ['month', 'Miesiące'], ['year', 'Lata']] as const).map(([k, l]) => (
          <TouchableOpacity key={k} style={[s.modeChip, mode === k && s.modeChipOn]} onPress={() => { haptic.tap(); setMode(k); }}>
            <Text style={[s.modeTxt, mode === k && s.modeTxtOn]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {narrowed && (
        <View style={s.sumRow}>
          <Text style={s.sumText} numberOfLines={2}>
            {sum.count} {txWord(sum.count)}
            {sum.out > 0 ? <Text style={s.sumOut}>{`  −${zl(sum.out)}`}</Text> : null}
            {sum.in > 0 ? <Text style={s.sumIn}>{`  +${zl(sum.in)}`}</Text> : null}
          </Text>
          {nActive > 0 && <TouchableOpacity onPress={clearAll} hitSlop={8}><Text style={s.clear}>wyczyść</Text></TouchableOpacity>}
        </View>
      )}
    </>
  );

  return (
    <AppBottomSheet fixedHeight visible={visible} onClose={onClose} header={header} scrollable={false} maxHeightRatio={0.9}>
      <TxList rows={rows} mode={mode} onSelect={select} empty={
        expenses.length === 0
          ? <EmptyState compact icon={Receipt} title="Brak transakcji" text="Dodaj wydatek ręcznie, zeskanuj paragon albo włącz powiadomienia z banku — wszystko trafi tutaj."
              action={onAdd ? { label: 'Dodaj transakcję', onPress: onAdd } : undefined} />
          : <EmptyState compact icon={SearchX} title="Nic nie pasuje" text="Żadna transakcja nie spełnia filtrów."
              secondary={{ label: 'Wyczyść filtry', onPress: () => setF(EMPTY_FILTER) }} />
      } />
    </AppBottomSheet>
  );
}

type GroupItem = { t: 'h'; key: string; label: string; out: number; in: number; n: number };
type ListRow = GroupItem | { t: 'r'; key: string; hit: TxHit };

/** Wysokości wierszy liczone z góry (skala czcionki telefonu, do granicy arkuszy) — lista zna położenie wszystkiego bez mierzenia. */
function useRowSizes(): { head: number; row: number } {
  const k = Math.max(1, Math.min(useWindowDimensions().fontScale || 1, SHEET_TEXT_SCALE));
  return { head: Math.round(18 * k) + 24, row: Math.round(35 * k) + 18 + ROW_GAP };
}
const ROW_GAP = 6;

// Lista z przyklejonym nagłówkiem dnia (2026-12-31, nagranie usera: „trochę się buguje przesuwanie listy, spory ten kafelek”).
// Wcześniej pasek podmieniał się wg „pierwszego widocznego wiersza” (skakał, znikał przy końcu grupy, a każda zmiana rysowała
// od nowa cały arkusz). Teraz wiersze mają znaną wysokość, więc pasek jedzie natywnie razem z listą i następny dzień go wypycha.
// `stickyHeaderIndices` odpada: setki nagłówków dławią Androida (2026-11-18).
const TxList = memo(function TxList({ rows, mode, onSelect, empty }: { rows: ListRow[]; mode: GroupMode; onSelect: (e: Expense) => void; empty: ReactElement }) {
  const s = makeS();
  const { head, row } = useRowSizes();
  const y = useRef(new Animated.Value(0)).current;
  const lastY = useRef(0);
  const { tops, heads } = useMemo(() => {
    const tops: number[] = [], heads: { i: number; y: number }[] = [];
    let at = 0;
    rows.forEach((r, i) => { tops.push(at); if (r.t === 'h') { heads.push({ i, y: at }); at += head; } else at += row; });
    return { tops, heads };
  }, [rows, head, row]);
  const headsRef = useRef(heads); headsRef.current = heads;
  const setHead = useRef<(k: number) => void>(() => {});
  const track = useCallback((at: number) => {
    lastY.current = at;
    const h = headsRef.current;
    let lo = 0, hi = h.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (h[mid].y <= at) lo = mid; else hi = mid - 1; }
    setHead.current(lo);
  }, []);
  useEffect(() => { track(lastY.current); }, [heads, track]);
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y } } }],
    { useNativeDriver: Platform.OS !== 'web', listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => track(e.nativeEvent.contentOffset.y) }), [y, track]);
  return (
    <View style={s.listWrap}>
      <Animated.FlatList
        style={s.list}
        data={rows}
        keyExtractor={(r: ListRow) => r.key}
        getItemLayout={(_, i) => ({ length: rows[i]?.t === 'h' ? head : row, offset: tops[i] ?? 0, index: i })}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={16}
        maxToRenderPerBatch={24}
        updateCellsBatchingPeriod={16}
        windowSize={13}
        removeClippedSubviews={false}
        ListEmptyComponent={empty}
        renderItem={({ item }: { item: ListRow }) => (item.t === 'h' ? <GroupHead item={item} h={head} /> : <TxRow hit={item.hit} mode={mode} onSelect={onSelect} h={row - ROW_GAP} />)}
      />
      {heads.length > 0 && <StickyHead rows={rows} heads={heads} h={head} y={y} bind={setHead} />}
    </View>
  );
});

/** Nakładka z nagłówkiem bieżącej grupy; własny stan, żeby zmiana dnia nie rysowała listy. */
function StickyHead({ rows, heads, h, y, bind }: { rows: ListRow[]; heads: { i: number; y: number }[]; h: number; y: Animated.Value; bind: { current: (k: number) => void } }) {
  const s = makeS();
  const [k, setK] = useState(0);
  bind.current = setK;
  const cur = heads[Math.min(k, heads.length - 1)];
  const next = heads[k + 1]?.y ?? cur.y + 1e7;
  // przed swoim miejscem jedzie z prawdziwym nagłówkiem, potem stoi, na końcu wypycha go następny
  const translateY = useMemo(() => y.interpolate({ inputRange: [cur.y - 1, cur.y, Math.max(cur.y + 1, next - h), Math.max(cur.y + 2, next)], outputRange: [1, 0, 0, -h], extrapolateLeft: 'extend', extrapolateRight: 'clamp' }), [y, cur.y, next, h]);
  const item = rows[cur.i];
  if (item?.t !== 'h') return null;
  return <Animated.View style={[s.overlay, { transform: [{ translateY }] }]} pointerEvents="none"><GroupHead item={item} h={h} /></Animated.View>;
}

// Nagłówek grupy: jeden niski wiersz — dzień i liczba po lewej, sumy po prawej (2026-12-31). Bez „flex: 1” razem z
// `flexBasis: 'auto'`: telefon liczył z tego szerokość 0 i data znikała, choć w przeglądarce była.
const GroupHead = memo(function GroupHead({ item, h }: { item: GroupItem; h: number }) {
  const s = makeS();
  return (
    <View style={[s.gHead, { height: h }]}>
      <View style={s.gBox}>
        <Text style={s.gLabel} numberOfLines={1}>{item.label.charAt(0).toUpperCase() + item.label.slice(1)}</Text>
        {item.n > 1 && item.n < 100 && <Text style={s.gN} accessibilityLabel={`${item.n} ${plTx(item.n)}`}>{item.n}</Text>}
        <View style={{ flex: 1 }} />
        {item.out > 0 ? <Text style={s.gSum} numberOfLines={1}>{`−${money(item.out)}`}</Text> : null}
        {item.in > 0 ? <Text style={[s.gSum, s.gIn]} numberOfLines={1}>{`+${money(item.in)}`}</Text> : null}
      </View>
    </View>
  );
});

const TxRow = memo(function TxRow({ hit, mode, onSelect, h }: { hit: TxHit; mode: GroupMode; onSelect: (e: Expense) => void; h: number }) {
  const s = makeS();
  const { e, match, part } = hit;
  const detail = txDetail(e);
  const time = (e.date ?? '').length > 10 ? e.date.slice(11, 16) : '';
  const when = mode === 'day' ? time : `${toDisplayDate(e.date.slice(0, 10)).slice(0, 5)}${time ? ` ${time}` : ''}`;
  const people = usePeopleStore((st) => st.people);
  // kto płacił, gdy nie ja (Olesia / podarowane / inna osoba — 2026-11-29)
  const paid = otherPayer(e) ? payerLabel(e.payer, people) : '';
  const sub = [part != null ? `z ${zl(e.amount)}` : '', pendingFxOf(e) ? 'wpisz PLN' : '', part != null ? '' : bucketLabel(e), when, detail, e.fvOverride === 'transfer' ? 'przelew własny' : '', match ? `„${match}”` : ''].filter(Boolean).join(' · ');
  return (
    // Łuk koloru po lewym rogu jak w Zadaniach i Ostatnich transakcjach (2026-11-25).
    <View style={[s.rowOuter, { height: h }]}>
    <View style={[s.rowEdge, { backgroundColor: txColor(e) }]} pointerEvents="none" />
    <TouchableOpacity style={s.row} onPress={() => { haptic.tap(); onSelect(e); }} activeOpacity={0.7}>
      <TxAmount e={e} part={part} />
      <View style={s.rowInfo}>
        <View style={s.rowTop}>
          <Text style={s.rowNote} numberOfLines={1}>
            {e.storeName || e.note || (e.fvOverride === 'transfer' ? 'Przelew własny' : e.type === 'income' ? 'Przychód' : 'Wydatek')}
          </Text>
        </View>
        {sub || paid ? (
          <View style={s.subRow}>
            {paid ? (
              <View style={s.payerPill}><Text style={s.payerPillText} numberOfLines={1}>{paid}</Text></View>
            ) : bucketLabel(e) && part == null ? <View style={s.pin} /> : null}
            <Text style={[s.rowSub, { flex: 1 }]} numberOfLines={1}>{sub}</Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
    </View>
  );
});

const plTx = (n: number) => (n === 1 ? 'transakcja' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'transakcje' : 'transakcji');

const makeS = themedStyles((c) => StyleSheet.create({
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  payerPill: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: FLOW_COLOR.other + '26', maxWidth: 110 },
  payerPillText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: FLOW_COLOR.other },
  pin: { width: 5, height: 5, borderRadius: 3, backgroundColor: c.text.bright },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingBottom: spacing[3],
  },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  csvBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 42, marginLeft: 'auto', marginRight: 6, paddingHorizontal: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  csvLabel: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  closeBtn: {
    width: 42, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in,
  },

  searchRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    flex: 1, minWidth: 0, minHeight: 44,
    backgroundColor: c.ui.in, borderRadius: radius.md,
    paddingHorizontal: spacing[3],
  },
  topRow: { flexDirection: 'row', gap: spacing[2], marginBottom: spacing[2] },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, fontFamily: 'Inter_500Medium', color: c.text.primary },

  kindRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginBottom: spacing[2] },
  seg: { flex: 1, flexDirection: 'row', borderRadius: radius.md, backgroundColor: c.ui.in, padding: 3 },
  segItem: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  segOn: { backgroundColor: c.text.bright },
  segLabel: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  segLabelOn: { color: c.bg.primary },
  filterBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: c.ui.in },
  filterBtnOn: { backgroundColor: c.text.bright },
  filterCount: { fontSize: 12, fontFamily: 'Inter_900Black', color: c.text.primary },

  filters: { backgroundColor: c.ui.in, borderRadius: radius.lg, padding: spacing[3], marginBottom: spacing[2] },
  fLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  fGap: { marginTop: spacing[3] },
  fRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[2] },
  rangeBtn: { flex: 1, minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6 },
  showBtn: { marginTop: spacing[3], alignItems: 'center', paddingVertical: 12, borderRadius: radius.md, backgroundColor: c.text.bright },
  showTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },
  rangeTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  rangeClear: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.muted },
  cal: { marginTop: spacing[2], padding: spacing[2], borderRadius: radius.md, backgroundColor: c.ui.in2 },
  fInput: { flex: 1, minWidth: 0, height: 42, backgroundColor: c.ui.in2, borderRadius: radius.md, paddingHorizontal: spacing[3], fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  dash: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted },
  chips: { gap: spacing[2], paddingTop: spacing[2] },
  chip: { height: 38, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.full, backgroundColor: c.ui.in2 },
  chipOn: { backgroundColor: c.text.bright },
  chipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipLabelOn: { color: c.bg.primary },

  sumRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingBottom: spacing[2] },
  sumText: { flex: 1, fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  sumOut: { color: c.text.bright },
  sumIn: { color: c.accent.green },
  clear: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },

  listWrap: { flexShrink: 1, minHeight: 0, overflow: 'hidden' },
  list: { flexShrink: 1 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0 },

  rowOuter: { borderRadius: radius.md, overflow: 'hidden', marginVertical: ROW_GAP / 2 },
  rowEdge: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 16, borderTopLeftRadius: radius.md, borderBottomLeftRadius: radius.md },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingLeft: 16, paddingRight: 12, marginLeft: 4, borderRadius: radius.md, backgroundColor: c.bg.elevated },
  rowInfo: { flex: 1, minWidth: 0 },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[3] },
  rowNote: { flex: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  rowSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 2 },
  gHead: { paddingTop: 6, paddingBottom: 4, backgroundColor: c.bg.sheet },
  gBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing[2], backgroundColor: c.ui.in2, borderRadius: radius.sm, paddingHorizontal: 12 },
  gLabel: { flexShrink: 1, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.bright },
  gSum: { flexShrink: 0, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.bright, fontVariant: ['tabular-nums'] },
  gIn: { color: c.accent.green },
  gN: { flexShrink: 0, fontSize: 12, color: c.text.muted, fontFamily: 'Inter_700Bold' },
  modeRow: { flexDirection: 'row', gap: 6, marginBottom: spacing[2] },
  modeChip: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in },
  modeChipOn: { backgroundColor: c.ui.dim },
  modeTxt: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  modeTxtOn: { color: c.text.bright },
}));
