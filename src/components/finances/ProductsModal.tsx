import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { X, Search, ChevronDown, ChevronUp, GitMerge, Plus } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { useExpensesStore } from '@/store/expensesStore';
import { useDeferredMemo } from '@/hooks/useDeferredMemo';
import { buildProductCatalog, findDuplicateCandidates, type ProductCatalogEntry } from '@/utils/productCatalog';
import { loadNameAliases, saveNameAliases, saveItemCategoryMemory, loadWeightMemory, type WeightMemory } from '@/utils/productMemory';
import { productStats, topProductsByKg, fmtKg } from '@/utils/productStats';
import { useCategoriesVersion } from '@/store/categoriesStore';
import Segmented from '@/components/design/Segmented';
import { PricesTab, VariantList } from '@/components/finances/ProductPrices';
import { buildPrices, type PricedProduct } from '@/utils/productPrices';
import { useWarrantyStore } from '@/store/warrantyStore';
import type { Warranty } from '@/types/warranty';
import WarrantySheet from './WarrantySheet';
import WarrantyTab from './WarrantyTab';
import { usePopupStore } from '@/store/popupStore';
import { FOOD_SUBCATS, FOOD_SUBCAT_META } from '@/utils/food';
import { haptic } from '@/utils/haptics';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { zl } from '@/utils/money';

// Faza 2.3 (2026-11-01) — "jak złapie źle... wejść w produkty i edytować, ale dużo
// ładniej zrobione niż w SAPie". Brak osobnego store'u "Produkty" — katalog jest
// WIDOKIEM agregowanym z historii `Expense.receiptItems` (`productCatalog.ts`),
// edycja (zmiana nazwy/kategorii) zapisuje się do istniejącej pamięci
// (`productMemory.ts`: aliasy nazw, pamięć podkategorii jedzenia), NIE przepisuje
// historycznych wydatków — przyszłe paragony i widok tego katalogu od razu
// korzystają z poprawki, stare dane zostają jako były (audyt/historia nietknięta).
// UI karty-wiersze (jak TaskRow), nie ciasny centered-modal sapp's `products.tsx`.
//
// Przebudowany na `AppBottomSheet` (2026-11-02, kontynuacja migracji z Faza 3.6) —
// tytuł+szukajka jako `header` (nieruchome, ten sam wzorzec co TransactionsModal),
// duplikaty+lista produktów jako scrollowalna treść.
export default function ProductsModal({ visible, onClose, warranty }: { visible: boolean; onClose: () => void; warranty?: string }) {
  const s = makeS();
  const expenses = useExpensesStore((st) => st.expenses);
  const [aliases, setAliases] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [duplicatesOpen, setDuplicatesOpen] = useState(false);
  useCategoriesVersion(); // nazwy/kolory kategorii z Ustawień
  // Waga produktów (2026-11-14): pamięć wag sztuk + statystyki ilości.
  const [weights, setWeights] = useState<WeightMemory>({});
  // Ceny za 100 g (2027-01-01, utils/productPrices.ts): zakładka i warianty w rozwiniętym produkcie; zakładkę wyłącza się w Finansach.
  const pricesOn = usePopupStore((st) => st.prices);
  // Gwarancje i zwroty (2027-01-01, utils/warranty.ts): trzecia zakładka. `warranty` = id wpisu do otwarcia albo `list`.
  const warrantiesOn = usePopupStore((st) => st.warranties);
  const warranties = useWarrantyStore((st) => st.items);
  const [picked, setTab] = useState<'all' | 'prices' | 'warranties'>('all');
  const tab = (picked === 'prices' && !pricesOn) || (picked === 'warranties' && !warrantiesOn) ? 'all' : picked;
  const [warrantyOpen, setWarrantyOpen] = useState<Warranty | 'new' | null>(null);
  useEffect(() => {
    if (!warranty) return;
    setTab('warranties');
    const w = useWarrantyStore.getState().items.find((x) => x.id === warranty);
    if (w) setWarrantyOpen(w);
  }, [warranty, warranties.length > 0]); // start z powiadomienia: lista może się jeszcze wczytywać
  // Wydajność: setki kart naraz = przycinka przy otwieraniu → po 50, reszta na żądanie.
  const PAGE = 50;
  const [shown, setShown] = useState(PAGE);
  useEffect(() => { setShown(PAGE); }, [search]); // wyszukiwanie też stronami — jedna litera rysowała tysiące wierszy

  useEffect(() => {
    if (visible) { loadNameAliases().then(setAliases); loadWeightMemory().then(setWeights); setShown(PAGE); }
  }, [visible]);

  const catalog = useMemo(() => buildProductCatalog(expenses, aliases), [expenses, aliases]);
  // Duplikaty (porównanie każdego z każdym) liczone PO animacji otwarcia.
  const allDuplicates = useDeferredMemo(() => findDuplicateCandidates(catalog), [catalog], [] as ReturnType<typeof findDuplicateCandidates>);
  const duplicates = useMemo(() => {
    const pairKey = (a: ProductCatalogEntry, b: ProductCatalogEntry) => `${a.groupKey}|${b.groupKey}`;
    return allDuplicates.filter((d) => !dismissed.has(pairKey(d.a, d.b)));
  }, [allDuplicates, dismissed]);

  // "Ile czego kupujesz" — jedno przejście po wydatkach, po animacji otwarcia.
  const top = useDeferredMemo(() => topProductsByKg(expenses, aliases, weights), [expenses, aliases, weights], [] as ReturnType<typeof topProductsByKg>);
  const prices = useDeferredMemo<PricedProduct[] | null>(() => (visible ? buildPrices(expenses, aliases, weights) : null), [visible, expenses, aliases, weights], null);
  const reloadWeights = () => { void loadWeightMemory().then(setWeights); };
  const labelOf = useMemo(() => new Map(catalog.map((c) => [c.groupKey, c.label])), [catalog]);
  // Statystyki TYLKO rozwiniętego produktu.
  const expandedStats = useMemo(
    () => (expandedKey ? productStats(expenses, expandedKey, aliases, weights) : null),
    [expandedKey, expenses, aliases, weights],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter((e) => e.label.toLowerCase().includes(q));
  }, [catalog, search]);

  const refreshAliases = () => loadNameAliases().then(setAliases);

  const dismissPair = (a: ProductCatalogEntry, b: ProductCatalogEntry) => {
    haptic.tap();
    setDismissed((prev) => new Set(prev).add(`${a.groupKey}|${b.groupKey}`));
  };

  const mergeInto = async (keep: ProductCatalogEntry, drop: ProductCatalogEntry) => {
    haptic.success();
    const products = drop.rawNames.map((name) => ({ name }));
    const edited = Object.fromEntries(drop.rawNames.map((_, i) => [i, keep.label]));
    await saveNameAliases(products, edited);
    dismissPair(keep, drop);
    refreshAliases();
  };

  const openEdit = (entry: ProductCatalogEntry) => {
    setExpandedKey((cur) => (cur === entry.groupKey ? null : entry.groupKey));
    setEditName(entry.label);
  };

  const saveName = async (entry: ProductCatalogEntry) => {
    const trimmed = editName.trim();
    if (trimmed && trimmed !== entry.label) {
      const products = entry.rawNames.map((name) => ({ name }));
      const edited = Object.fromEntries(entry.rawNames.map((_, i) => [i, trimmed]));
      await saveNameAliases(products, edited);
      refreshAliases();
    }
    setExpandedKey(null);
  };

  const setSubcat = async (entry: ProductCatalogEntry, tag: string | undefined) => {
    await saveItemCategoryMemory(entry.rawNames.map((name) => ({ name, foodSubcat: tag }))); // czyści też niejedzeniową dla tej nazwy
    refreshAliases(); // aliasy się nie zmieniły, ale katalog i tak przeliczy się z expenses — no-op bezpieczny
  };

  const header = (
    <>
      <View style={s.header}>
        <Text style={s.title}>Produkty</Text>
        <TouchableOpacity onPress={() => { haptic.tap(); onClose?.(); }} hitSlop={8} style={s.closeBtn} accessibilityLabel="Zamknij">
          <X size={18} color={colors.text.secondary} />
        </TouchableOpacity>
      </View>

      <View style={s.searchRow}>
        <Search size={14} color={colors.text.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={tab === 'warranties' ? 'Szukaj gwarancji…' : 'Szukaj produktu…'}
          placeholderTextColor={colors.text.muted}
          style={s.searchInput}
        />
      </View>
      {(pricesOn || warrantiesOn) && (
        <View style={s.tabs}>
          <Segmented options={[{ key: 'all', label: 'wszystkie' }, ...(pricesOn ? [{ key: 'prices', label: 'ceny' }] : []), ...(warrantiesOn ? [{ key: 'warranties', label: 'gwarancje' }] : [])]} activeKey={tab} onChange={(k) => { if (k === 'warranties' || tab === 'warranties') setSearch(''); setTab(k as typeof picked); }} />
        </View>
      )}
    </>
  );

  const footer = tab === 'warranties' ? (
    <TouchableOpacity style={s.addBtn} activeOpacity={0.8} onPress={() => { haptic.tap(); setWarrantyOpen('new'); }}>
      <Plus size={16} color={colors.bg.primary} />
      <Text style={s.addLabel}>Dodaj</Text>
    </TouchableOpacity>
  ) : undefined;

  return (
    <>
    <AppBottomSheet visible={visible} onClose={onClose} header={header} footer={footer}>
      {tab === 'warranties' ? (
        <WarrantyTab items={warranties} query={search} onOpen={setWarrantyOpen} />
      ) : tab === 'prices' ? (
        <PricesTab all={prices ?? []} ready={!!prices} query={search} onSaved={reloadWeights}
          onOpen={(p) => { const e = catalog.find((c) => c.groupKey === p.groupKey); if (e) { setTab('all'); setSearch(e.label); setExpandedKey(e.groupKey); setEditName(e.label); } }} />
      ) : (
      <>
      {duplicates.length > 0 && (
        <View style={s.dupeSection}>
          <TouchableOpacity style={s.dupeHeader} onPress={() => { haptic.tap(); setDuplicatesOpen((v) => !v); }} activeOpacity={0.7}>
            <GitMerge size={14} color={colors.text.bright} />
            <Text style={s.dupeHeaderLabel}>Możliwe duplikaty ({duplicates.length})</Text>
            {duplicatesOpen ? <ChevronUp size={14} color={colors.text.muted} /> : <ChevronDown size={14} color={colors.text.muted} />}
          </TouchableOpacity>
          {duplicatesOpen && duplicates.map(({ a, b }) => (
            <View key={`${a.groupKey}|${b.groupKey}`} style={s.dupeRow}>
              <Text style={s.dupeQuestion}>Czy to ten sam produkt?</Text>
              <Text style={s.dupeNames}>„{a.label}” i „{b.label}”</Text>
              <View style={s.dupeActions}>
                <TouchableOpacity style={s.dupeBtnSecondary} onPress={() => dismissPair(a, b)}>
                  <Text style={s.dupeBtnSecondaryLabel}>To różne</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.dupeBtnPrimary} onPress={() => mergeInto(a, b)}>
                  <Text style={s.dupeBtnPrimaryLabel}>Połącz</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {!search && top.length > 0 && (
        <View style={s.topCard}>
          <View style={s.topHead}><Text style={[s.topTitle, { flex: 1 }]}>Najwięcej kupujesz</Text><Text style={s.topUnit}>na miesiąc</Text></View>
          {top.map((t) => (
            <TouchableOpacity key={t.groupKey} style={s.topRow} activeOpacity={0.7}
              onPress={() => { haptic.tap(); const e = catalog.find((c) => c.groupKey === t.groupKey); if (e) { setSearch(e.label); openEdit(e); } }}>
              <Text style={s.topName} numberOfLines={2}>{labelOf.get(t.groupKey) ?? t.groupKey}</Text>
              <Text style={s.topVal}>{fmtKg(t.kgPerMonth, t.liquid)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {filtered.length === 0 ? (
        <Text style={s.empty}>
          {catalog.length === 0 ? 'Brak produktów — pojawią się tu po pierwszym paragonie z pozycjami.' : 'Nic nie znaleziono.'}
        </Text>
      ) : (
        filtered.slice(0, shown).map((entry) => {
          const meta = entry.foodSubcat ? FOOD_SUBCAT_META[entry.foodSubcat] : undefined;
          const expanded = expandedKey === entry.groupKey;
          return (
            <View key={entry.groupKey} style={s.card}>
              <TouchableOpacity style={s.cardRow} onPress={() => { haptic.tap(); openEdit(entry); }} activeOpacity={0.7}>
                <View style={s.cardInfo}>
                  <Text style={s.cardLabel} numberOfLines={2}>{entry.label}</Text>
                  <Text style={s.cardStats}>
                    {/* Jeden zakup: „ostatnio” i „razem” to ta sama kwota (2026-12-29). */}
                    {entry.timesBought > 1 ? `${entry.timesBought}× · ostatnio ${zl(entry.lastPrice)} · razem ${zl(entry.totalSpent)}` : `raz · ${zl(entry.totalSpent)}`}
                  </Text>
                </View>
                <View style={s.subcatChip}>
                  {meta && <View style={[s.subcatDot, { backgroundColor: meta.color }]} />}
                  <Text style={s.subcatChipLabel}>{meta?.label ?? 'Nie-jedzenie'}</Text>
                </View>
              </TouchableOpacity>

              {expanded && (
                <View style={s.editArea}>
                  {expandedStats && expandedStats.purchases > 0 && (() => {
                    const st = expandedStats;
                    const maxKg = Math.max(...st.months.map((m) => m.kg), 0.001);
                    const maxCnt = Math.max(...st.months.map((m) => m.count), 1);
                    const useKg = st.knownKg > 0;
                    return (
                      <View style={s.statBox}>
                        <View style={s.statRow}>
                          {/* Bez wagi: same kreski — podpowiedź niżej mówi, co zrobić, więc pól nie pokazujemy (2026-12-29). */}
                          {st.kgPerMonth != null && <View style={s.statCell}><Text style={s.statVal}>{fmtKg(st.kgPerMonth, st.liquid)}</Text><Text style={s.statKey}>na miesiąc</Text></View>}
                          {st.gPerWeek != null && <View style={s.statCell}><Text style={s.statVal}>{fmtKg(st.gPerWeek / 1000, st.liquid)}</Text><Text style={s.statKey}>na tydzień</Text></View>}
                          {st.pricePerKg != null && <View style={s.statCell}><Text style={s.statVal}>{zl(st.pricePerKg)}</Text><Text style={s.statKey}>{st.liquid ? 'za litr' : 'za kg'}</Text></View>}
                          <View style={s.statCell}><Text style={s.statVal}>{zl(st.spentPerMonth)}</Text><Text style={s.statKey}>miesięcznie</Text></View>
                        </View>
                        <View style={s.bars}>
                          {st.months.map((m) => (
                            <View key={m.key} style={s.barCol}>
                              <Text style={s.barVal}>{useKg ? (m.kg > 0 ? fmtKg(m.kg, st.liquid) : '') : (m.count || '')}</Text>
                              <View style={s.barBox}>
                                {(useKg ? m.kg : m.count) > 0 && <View style={[s.bar, { height: `${((useKg ? m.kg / maxKg : m.count / maxCnt) * 100)}%` }]} />}
                              </View>
                              <Text style={s.barLabel}>{m.label}</Text>
                            </View>
                          ))}
                        </View>
                        {st.coverage < 1 && (
                          <Text style={s.statHint}>
                            {useKg ? `Waga znana dla ${Math.round(st.coverage * 100)}% zakupów.` : 'Brak wagi w nazwie. Wpisz ją niżej, w Cenach.'}
                          </Text>
                        )}
                      </View>
                    );
                  })()}

                  {prices ? (
                    <>
                      <Text style={s.editLabel}>Ceny</Text>
                      <VariantList all={prices} groupKey={entry.groupKey} onSaved={reloadWeights} />
                    </>
                  ) : null}

                  <Text style={[s.editLabel, s.editLabelGap]}>Nazwa</Text>
                  <View style={s.editNameRow}>
                    <TextInput value={editName} onChangeText={setEditName} style={s.editNameInput} />
                    <TouchableOpacity style={s.editSaveBtn} onPress={() => { haptic.tap(); saveName(entry); }}>
                      <Text style={s.editSaveLabel}>Zapisz</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={[s.editLabel, s.editLabelGap]}>Kategoria jedzenia</Text>
                  <View style={s.pickerWrap}>
                    <TouchableOpacity
                      style={[s.pickerChip, !entry.foodSubcat && s.pickerChipActive]}
                      onPress={() => { haptic.tap(); setSubcat(entry, undefined); }}
                    >
                      <Text style={s.pickerChipLabel}>Brak</Text>
                    </TouchableOpacity>
                    {FOOD_SUBCATS.map((sc) => (
                      <TouchableOpacity
                        key={sc.tag}
                        style={[s.pickerChip, entry.foodSubcat === sc.tag && s.pickerChipActive]}
                        onPress={() => { haptic.tap(); setSubcat(entry, sc.tag); }}
                      >
                        <Text style={[s.pickerChipLabel, entry.foodSubcat === sc.tag && s.pickerChipLabelActive]}>{sc.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {entry.rawNames.length > 1 && (
                    <Text style={s.rawNamesHint}>Scalone nazwy: {entry.rawNames.join(', ')}</Text>
                  )}
                </View>
              )}
            </View>
          );
        })
      )}
      {filtered.length > shown && (
        <TouchableOpacity style={s.moreBtn} onPress={() => { haptic.tap(); setShown((n) => n + PAGE); }} activeOpacity={0.7}>
          <Text style={s.moreLabel}>Pokaż więcej ({filtered.length - shown})</Text>
        </TouchableOpacity>
      )}
      </>
      )}
    </AppBottomSheet>
    <WarrantySheet visible={!!warrantyOpen} editing={warrantyOpen === 'new' ? null : warrantyOpen} onClose={() => setWarrantyOpen(null)} />
    </>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingBottom: spacing[3],
  },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  closeBtn: {
    width: 42, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in,
  },

  searchRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    minHeight: 44, marginBottom: spacing[1],
    backgroundColor: c.ui.in, borderRadius: radius.md,
    paddingHorizontal: spacing[3],
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, fontFamily: 'Inter_500Medium', color: c.text.primary, paddingVertical: spacing[2] },

  tabs: { paddingTop: spacing[2], paddingBottom: spacing[1] },
  addBtn: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.md, backgroundColor: c.text.bright },
  addLabel: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.bg.primary },
  empty: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center', paddingVertical: spacing[6] },

  dupeSection: {
    backgroundColor: c.ui.in, borderRadius: radius.md,
    marginBottom: spacing[3], overflow: 'hidden',
  },
  dupeHeader: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingHorizontal: spacing[3] },
  dupeHeaderLabel: { flex: 1, fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.bright },
  dupeRow: { padding: spacing[3], borderTopWidth: 1, borderTopColor: c.ui.line, gap: spacing[1] },
  dupeQuestion: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  dupeNames: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  dupeActions: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[1] },
  dupeBtnSecondary: { flex: 1, height: 42, justifyContent: 'center', borderRadius: radius.sm, backgroundColor: c.ui.in2, alignItems: 'center' },
  dupeBtnSecondaryLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  dupeBtnPrimary: { flex: 1, height: 42, justifyContent: 'center', borderRadius: radius.sm, backgroundColor: c.text.bright, alignItems: 'center' },
  dupeBtnPrimaryLabel: { fontSize: 12, fontFamily: 'Inter_900Black', color: c.bg.primary },

  card: {
    backgroundColor: c.ui.in, borderRadius: radius.md,
    marginBottom: 6, overflow: 'hidden',
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], padding: spacing[3] },
  cardInfo: { flex: 1, minWidth: 0 },
  cardLabel: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  cardStats: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 2 },
  subcatDot: { width: 7, height: 7, borderRadius: 4 },
  subcatChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: spacing[2], paddingVertical: 4, borderRadius: radius.sm, backgroundColor: c.ui.in2,
  },
  subcatChipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },

  editArea: { padding: spacing[3], borderTopWidth: 1, borderTopColor: c.ui.line, gap: spacing[2] },
  editLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  editLabelGap: { marginTop: spacing[1] },
  editNameRow: { flexDirection: 'row', gap: spacing[2] },
  editNameInput: {
    flex: 1, minWidth: 0, fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.primary,
    backgroundColor: c.ui.in2, borderRadius: radius.sm, height: 42, paddingHorizontal: spacing[3],
  },
  editSaveBtn: { height: 42, paddingHorizontal: spacing[3], borderRadius: radius.sm, backgroundColor: c.text.bright, justifyContent: 'center' },
  editSaveLabel: { fontSize: 12, fontFamily: 'Inter_900Black', color: c.bg.primary },
  pickerChip: {
    backgroundColor: c.ui.in2, borderRadius: radius.sm, height: 38, justifyContent: 'center', paddingHorizontal: spacing[3],
  },
  pickerChipActive: { backgroundColor: c.text.bright },
  pickerChipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  pickerChipLabelActive: { color: c.bg.primary },
  rawNamesHint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[1] },
  topCard: { backgroundColor: c.ui.in, borderRadius: radius.lg, padding: spacing[3], marginBottom: spacing[3] },
  topTitle: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 },
  topHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[2] },
  topUnit: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  topRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  topName: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  topVal: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.secondary, fontVariant: ['tabular-nums'] },
  statBox: { marginBottom: spacing[2] },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  statCell: { flexGrow: 1 },
  statVal: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'] },
  statKey: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, marginTop: 1 },
  bars: { flexDirection: 'row', gap: 6, height: 74, marginTop: spacing[3] },
  barCol: { flex: 1, alignItems: 'center', gap: 3 },
  barVal: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.secondary, height: 15 },
  barBox: { flex: 1, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '64%', minHeight: 2, borderRadius: 3, backgroundColor: c.text.secondary },
  barLabel: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  statHint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },
  moreBtn: { alignItems: 'center', paddingVertical: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in, marginTop: spacing[2] },
  moreLabel: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  pickerWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
}));
