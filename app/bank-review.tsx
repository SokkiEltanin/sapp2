import Segmented from '@/components/design/Segmented';
import { EXPENSE_CATEGORIES } from '@/utils/expenseCategory';
import { goBack } from '@/services/nav';
import { useMemo, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Check, X, Landmark, Zap, Sparkles, AlertTriangle, BookmarkPlus, History } from 'lucide-react-native';
import { isLight } from '@/theme/mode';
import ScreenHeader, { HeaderButton } from '@/components/design/ScreenHeader';
import { plural } from '@/utils/plural';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import EmptyState from '@/components/design/EmptyState';
import { useBankQueue, type PendingBankTx } from '@/store/bankQueueStore';
import { useWorkStore } from '@/store/workStore';
import { useExpensesStore } from '@/store/expensesStore';
import { findExpenseForBankTx, findIncomeForBankTx, incomeTwin, unansweredTwin, twinName } from '@/utils/bankNotification';
import { acceptPendingBankTx, rejectPendingBankTx, acceptAllPendingBankTx } from '@/services/bankCommit';
import { loadMerchantMemory, setMerchantAuto, merchantFor, learnableKey, AUTO_THRESHOLD, type MerchantMemory } from '@/utils/merchantMemory';
import { haptic } from '@/utils/haptics';
import MerchantTemplateSheet, { type TemplateTarget } from '@/components/finances/MerchantTemplateSheet';
import { zl, money } from '@/utils/money';
import BankTeachSheet, { type TeachInput } from '@/components/settings/BankTeachSheet';
import { applyTemplate } from '@/utils/bankTemplates';
import { useKeyboardScroll } from '@/hooks/useKeyboardScroll';
import { DATE_LOCALE } from '@/i18n';

const WARN = isLight ? '#B45309' : '#FBBF24'; // żółty na białym nieczytelny

// Port z sapp (app/bank-review.tsx), styl sapp2 (themedStyles, bez PressableScale/
// haptyki/toastów — żadnego z nich appka jeszcze nie ma). Największa różnica: sapp ma
// sztywną listę kategorii (CATS) do wyboru dla wydatku — sapp2 zamiast tego edytuje
// WOLNE `tags`, ten sam wzorzec tag-input co w AddExpenseModal.tsx (pole + "+"
// + chipy do usunięcia). Walutę obcą TEN ekran dalej pokazuje tylko jako ostrzeżenie
// (brak edytowalnego pola kwoty tutaj) — realne przeliczenie PLN dzieje się PO
// zatwierdzeniu, w AddExpenseModal.tsx (2026-11-09, `Expense.originalAmount`/
// `originalCurrency`, patrz bankCommit.ts).
//
// `submittingIds` — commity są teraz SYNCHRONICZNE (patrz bankCommit.ts, offline-first),
// więc wyścig wielokrotnego naciśnięcia który w sapp wymagał spinnera/10s-timeout jest
// w praktyce niemożliwy — ale blokada zostaje jako tania, darmowa ochrona przed
// podwójnym tapem w tej samej klatce.
const curLabel = (cur?: string) => (!cur || cur === 'PLN') ? 'zł' : cur;

const CARD_CATS: { label: string; fv?: 'food' | 'fixed' | 'transfer'; cat?: string }[] = [
  { label: 'Jedzenie', fv: 'food' }, { label: 'Stałe', fv: 'fixed' }, { label: 'Własny', fv: 'transfer' }, ...EXPENSE_CATEGORIES.map((c) => ({ label: c.label, cat: c.tag })),
];

export default function BankReview() {
  const s = makeS();
  const ks = useKeyboardScroll();   // pole nisko na ekranie → przewiń nad klawiaturę
  const { pending, update } = useBankQueue();
  const bankOn = useBankQueue((st) => st.enabled);
  // Popraw rozpoznawanie (2026-12-13): uczy wzoru z tej treści i od razu przelicza tę pozycję.
  const [teach, setTeach] = useState<TeachInput | null>(null);
  const [teachFor, setTeachFor] = useState<string | null>(null);
  const employers = useWorkStore((st) => st.employers);
  const activeEmployerId = useWorkStore((st) => st.activeEmployerId);
  const expenses = useExpensesStore((st) => st.expenses);
  const [mem, setMem] = useState<MerchantMemory>({});
  const [tagDrafts, setTagDrafts] = useState<Record<string, string>>({});
  const [submittingIds, setSubmittingIds] = useState<Set<string>>(new Set());
  // Zatwierdź wszystkie (2026-12-20, audyt UX): tylko bez uwag — oflagowane (flagReason) zostają do przejrzenia.
  const insets = useSafeAreaInsets();
  const clean = pending.filter((p) => !p.flagReason && !unansweredTwin(p, expenses));
  const [bulkBusy, setBulkBusy] = useState(false);
  const acceptAll = async () => {
    if (bulkBusy || submittingIds.size) return;
    haptic.success();
    setBulkBusy(true);
    try { if (await acceptAllPendingBankTx(clean)) reloadMem(); } finally { setBulkBusy(false); }
  };

  const reloadMem = useCallback(() => { loadMerchantMemory().then(setMem).catch(() => {}); }, []);
  useFocusEffect(reloadMem);

  const addTag = (p: PendingBankTx) => {
    const t = (tagDrafts[p.id] ?? '').trim();
    if (t && !p.tags.includes(t)) { haptic.tap(); update(p.id, { tags: [...p.tags, t] }); }
    setTagDrafts((d) => ({ ...d, [p.id]: '' }));
  };
  const removeTag = (p: PendingBankTx, t: string) => { haptic.tap(); update(p.id, { tags: p.tags.filter((x) => x !== t) }); };

  const accept = async (p0: PendingBankTx) => {
    if (submittingIds.has(p0.id)) return;
    // tag wpisany, ale niezatwierdzony Enterem, też się liczy
    const draft = (tagDrafts[p0.id] ?? '').trim();
    const p = draft && !p0.tags.includes(draft) ? { ...p0, tags: [...p0.tags, draft] } : p0;
    haptic.success();
    setSubmittingIds((prev) => new Set(prev).add(p.id));
    try {
      if (await acceptPendingBankTx(p, { undo: true })) reloadMem();
    } finally {
      setSubmittingIds((prev) => { if (!prev.has(p.id)) return prev; const next = new Set(prev); next.delete(p.id); return next; });
    }
  };

  // 2026-11-09, bug fix — user: "zaznaczyłem w potwierdzeniach że to wypłata ale nie
  // miałem jak prefiksu itp że to JD i mi nie łapie". Przełącznik dawał tylko
  // generyczny tag 'wypłata', bez żadnego powiązania z KONKRETNYM pracodawcą/
  // prefiksem — `utils/paycheck.ts`'s `isPaycheck()` (którą czyta Praca do liczenia
  // stawki) wymaga taga/notatki pasującej do `Employer.workPrefix`, więc rate zawsze
  // zostawał 0. Teraz włączenie przełącznika OD RAZU wiąże wypłatę z aktywnym
  // pracodawcą (albo jedynym, gdy jest tylko jeden) — `payEmployer?.workPrefix`
  // dołącza się jako tag przy zatwierdzeniu (bankCommit.ts). Przy >1 pracodawcy
  // user wybiera z chipów niżej, który to.
  const togglePaycheck = (p: PendingBankTx) => {
    haptic.tap();
    const turningOn = !p.isPaycheck;
    update(p.id, {
      isPaycheck: turningOn,
      ...(turningOn ? { paycheckEmployerId: p.paycheckEmployerId ?? activeEmployerId ?? employers[0]?.id } : {}),
    });
  };

  const reject = (p: PendingBankTx) => { haptic.tap(); rejectPendingBankTx(p); };
  const revoke = (storeKey: string) => { haptic.tap(); setMerchantAuto(storeKey, false).then(reloadMem).catch(() => {}); };

  // "Stwórz szablon z tego" (2026-11-01, user: "stworzyć szablon z wyłapanych") —
  // zamiast budować DRUGI, równoległy mechanizm dopasowywania (sapp miał tu osobny
  // bankRulesStore/"szablony powiadomień"), przyspiesza ISTNIEJĄCY mechanizm
  // zaufania sprzedawcy: normalnie sklep awansuje na automat po AUTO_THRESHOLD
  // czystych akceptacjach — tu user jawnie, jednym tapem, nadaje go OD RAZU z
  // aktualnie ustawionymi tagami. Kolejna płatność z tego sklepu (ten sam storeKey)
  // już go złapie i zaksięguje automatycznie — to jest "szablon" w słowniku appki.
  // 2026-11-11: przez MerchantTemplateSheet (formularz z wyjaśnieniem + tagi),
  // nie cichy jeden tap.
  const [templateTarget, setTemplateTarget] = useState<TemplateTarget | null>(null);
  const createTemplate = (p: PendingBankTx) => {
    haptic.tap();
    setTemplateTarget({ storeKey: p.storeKey, store: p.store, tags: p.tags });
  };

  // Sklepy, które awansowały na autopilota — pokazane żeby user mógł cofnąć zaufanie.
  const autoMerchants = useMemo(
    () => Object.entries(mem).filter(([, v]) => v.auto).map(([k, v]) => ({ key: k, name: v.name || k })),
    [mem],
  );

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScreenHeader title="Płatności z banku" onBack={goBack}>
        <HeaderButton onPress={() => { haptic.tap(); router.push('/bank-history' as any); }} label="Historia">
          <History size={20} color={colors.text.primary} />
        </HeaderButton>
      </ScreenHeader>

      <ScrollView ref={ks.ref} onScroll={ks.onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.scroll, ks.kb > 0 && { paddingBottom: spacing[4] + ks.kb }]} showsVerticalScrollIndicator={false}>
        {pending.length === 0 && (
          bankOn ? (
            <EmptyState compact icon={Landmark} title="Nic do zatwierdzenia" text="Gdy zapłacisz kartą albo wpłynie przelew, płatność pojawi się tu sama." />
          ) : (
            <EmptyState compact icon={Landmark} title="Bank jest wyłączony" text="Appka może czytać powiadomienia z aplikacji banku i sama dopisywać wydatki."
              secondary={{ label: 'Włącz w Ustawieniach ›', onPress: () => router.push({ pathname: '/settings', params: { section: 'finanse' } } as any) }} />
          )
        )}

        {pending.map((p) => {
          const d = new Date(p.dateISO);
          const info = merchantFor(p.storeKey, mem);
          const accepts = info?.cleanAccepts ?? 0;
          // 2026-11-12: wydatek, z którym zatwierdzenie się POŁĄCZY (np. wcześniej
          // dodany paragon) — ta sama funkcja co w commitBankTx, więc podgląd = efekt.
          const isIn = p.direction === 'in';
          const twin = isIn ? incomeTwin(p, expenses) : null;
          const ask = !!twin && p.sameIncome === undefined;
          const linked = isIn ? findIncomeForBankTx(p, expenses) ?? (twin && p.sameIncome === twin.id ? twin : null) : findExpenseForBankTx(p, expenses);
          const foreign = !!p.currency && p.currency !== 'PLN';
          const submitting = submittingIds.has(p.id);
          return (
            <View key={p.id} style={[s.card, p.flagReason && s.cardFlagged]}>
              {p.flagReason && (
                <View style={s.flagRow}>
                  <AlertTriangle size={13} color={WARN} />
                  <Text style={s.flagText}>{p.flagReason}</Text>
                </View>
              )}
              <View style={s.cardTop}>
                <Text style={[s.amount, isIn && s.amountIncome]}>
                  {money(p.amount)} {curLabel(p.currency)}
                </Text>
                <Text style={s.time}>
                  {d.toLocaleDateString(DATE_LOCALE, { day: '2-digit', month: 'short' })} · {d.toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>
              {/* 2026-11-09, user: "jak obca waluta niech się nie liczy bezpośrednio
                  tylko po kliknięciu trzeba wprowadzić ile to w PLN żeby zapisać" —
                  zatwierdzenie TEŻ idzie przez `commitBankTx`'s `isForeign` ścieżkę
                  (bankCommit.ts), więc ten tekst musi mówić to samo co dzieje się
                  naprawdę: kwota=0 dopóki user nie wpisze PLN w edycji wydatku. */}
              {foreign && <Text style={s.fxHint}>Waluta obca — zostanie dodana z kwotą 0 zł, otwórz ją potem w Finansach i wpisz realną kwotę w PLN.</Text>}

              {/* 2026-11-12 (CLAUDE.md zasada 10): nazwa = edytowalny nagłówek bez
                  etykiety/ramki, tagi = chipy + mały input w jednym rzędzie,
                  zaufanie + szablon = jedna linijka. Karta ~o połowę niższa. */}
              <TextInput
                value={p.store}
                onChangeText={(v) => update(p.id, { store: v })}
                style={s.storeInline}
                placeholderTextColor={colors.text.muted}
                placeholder={isIn ? 'Nadawca' : 'Sklep'}
              />

              {isIn ? (
                <>
                  <View style={{ marginTop: spacing[2] }}>
                    <Segmented options={[{ key: 'in', label: 'Przychód' }, { key: 'pay', label: 'Wypłata' }, { key: 'own', label: 'Własny' }]} activeKey={p.isPaycheck ? 'pay' : p.fvOverride === 'transfer' ? 'own' : 'in'}
                      onChange={(k) => {
                        if ((k === 'pay') !== !!p.isPaycheck) togglePaycheck(p);
                        update(p.id, { fvOverride: k === 'own' ? 'transfer' : undefined });
                      }} />
                  </View>
                  {p.isPaycheck && employers.length === 0 && (
                    <Text style={s.employerHint}>
                      Brak pracodawcy w Pracy — ta wypłata zaksięguje się, ale nie wliczy
                      się do stawki (dodaj pracodawcę w zakładce Praca).
                    </Text>
                  )}
                  {p.isPaycheck && employers.length > 1 && (
                    <>
                      <Text style={s.fieldLabel}>Który pracodawca</Text>
                      <View style={s.employerRow}>
                        {employers.map((emp) => (
                          <TouchableOpacity
                            key={emp.id}
                            onPress={() => { haptic.tap(); update(p.id, { paycheckEmployerId: emp.id }); }}
                            style={[s.employerChip, p.paycheckEmployerId === emp.id && s.employerChipOn]}
                            activeOpacity={0.8}
                          >
                            <Text style={[s.employerChipLabel, p.paycheckEmployerId === emp.id && s.employerChipLabelOn]} numberOfLines={1}>
                              {emp.name}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </>
                  )}
                </>
              ) : (
                <>
                  {/* Kategoria od razu przy zatwierdzaniu (2026-12-26): wcześniej dopiero w edycji wydatku, a tag nic nie zmieniał. */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.catRow} keyboardShouldPersistTaps="handled">
                    {CARD_CATS.map((c) => {
                      const on = c.fv ? p.fvOverride === c.fv : p.expenseCategory === c.cat;
                      return (
                        <TouchableOpacity key={c.label} style={[s.catChip, on && s.catChipOn]} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ selected: on }}
                          onPress={() => { haptic.select(); update(p.id, on ? { fvOverride: undefined, expenseCategory: undefined } : { fvOverride: c.fv, expenseCategory: c.cat }); }}>
                          <Text style={[s.catTxt, on && s.catTxtOn]}>{c.label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                  <View style={s.chips}>
                    {p.tags.map((t) => (
                      <TouchableOpacity key={t} style={s.tagChip} onPress={() => removeTag(p, t)} activeOpacity={0.7}>
                        <Text style={s.tagChipLabel}>{t}</Text>
                        <X size={10} color={colors.bg.primary} />
                      </TouchableOpacity>
                    ))}
                    <TextInput
                      value={tagDrafts[p.id] ?? ''}
                      onChangeText={(v) => setTagDrafts((d2) => ({ ...d2, [p.id]: v }))}
                      placeholder="+ tag"
                      placeholderTextColor={colors.text.muted}
                      style={s.tagInline}
                      onSubmitEditing={() => addTag(p)}
                      onBlur={() => { if ((tagDrafts[p.id] ?? '').trim()) addTag(p); }}
                      returnKeyType="done"
                    />
                  </View>
                  {(info?.auto || learnableKey(p.storeKey)) && <View style={s.trustRow}>
                    {info?.auto ? (
                      <>
                        <Zap size={12} color={colors.accent.green} />
                        <Text style={s.trustAuto}>Sklep na automacie</Text>
                      </>
                    ) : (
                      <>
                        <Sparkles size={12} color={colors.text.muted} />
                        {/* „Zaufanie 0/5” nic nie mówiło (2026-12-26) — ile zatwierdzeń i po co. */}
                        <Text style={s.trustText} numberOfLines={1}>{`automat za ${AUTO_THRESHOLD - accepts} ${plural(AUTO_THRESHOLD - accepts, 'zatwierdzenie', 'zatwierdzenia', 'zatwierdzeń')}`}</Text>
                        <View style={s.trustBar}>
                          <View style={[s.trustFill, { width: `${Math.min(100, (accepts / AUTO_THRESHOLD) * 100)}%` }]} />
                        </View>
                        <TouchableOpacity onPress={() => createTemplate(p)} hitSlop={8} style={s.templateLink}>
                          <BookmarkPlus size={12} color={colors.text.secondary} />
                          <Text style={s.templateBtnText}>Szablon</Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>}
                </>
              )}
              {p.fvOverride === 'transfer' && <Text style={s.ownHint}>{`Przelew własny: zmienia tylko saldo, nie liczy się do ${isIn ? 'przychodów' : 'wydatków'}.`}</Text>}

              {!!p.raw && (
                <TouchableOpacity onPress={() => { haptic.tap(); setTeachFor(p.id); setTeach({ body: p.raw, pkg: null }); }} hitSlop={8} style={s.fixLink}>
                  <Text style={s.fixLinkTxt}>Źle odczytane? Popraw rozpoznawanie</Text>
                </TouchableOpacity>
              )}

              {twin && (
                <View style={{ marginTop: spacing[3], gap: spacing[2] }}>
                  <Text style={s.twinTxt}>{`Masz już wpisany przychód „${twinName(twin)}” na tę samą kwotę, ${new Date(twin.date ?? '').toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' })}. To samo?`}</Text>
                  <Segmented options={[{ key: 'same', label: 'To samo' }, { key: 'other', label: 'Osobny przychód' }]} activeKey={ask ? '' : p.sameIncome ? 'same' : 'other'}
                    onChange={(k) => update(p.id, { sameIncome: k === 'same' ? twin.id : null })} />
                </View>
              )}

              {linked && (
                <View style={s.linkedRow}>
                  <Check size={13} color={colors.accent.green} />
                  <Text style={s.linkedText} numberOfLines={2}>
                    {isIn ? 'Już jest w przychodach:' : 'Już jest w wydatkach:'} {linked.storeName || linked.note || (isIn ? 'przychód' : 'wydatek')} · {zl(linked.amount)}
                    {linked.receiptItems?.length ? ' (paragon)' : ''} — zatwierdzenie połączy, nie doda drugi raz.
                  </Text>
                </View>
              )}

              <View style={s.actions}>
                <TouchableOpacity style={[s.actBtn, s.rejectBtn]} onPress={() => reject(p)} activeOpacity={0.85} disabled={submitting}>
                  <X size={16} color={colors.accent.redTxt} />
                  <Text style={[s.actText, { color: colors.accent.redTxt }]}>Odrzuć</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.actBtn, s.acceptBtn, (submitting || ask) && s.acceptBtnDisabled]} onPress={() => accept(p)} activeOpacity={0.85} disabled={submitting || ask}>
                  {submitting ? <ActivityIndicator size="small" color={colors.bg.primary} /> : <Check size={16} color={colors.bg.primary} />}
                  <Text style={[s.actText, { color: colors.bg.primary }]}>{submitting ? 'Dodaję…' : ask ? 'Wybierz wyżej' : linked ? 'Połącz' : 'Zatwierdź'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}

        {autoMerchants.length > 0 && (
          <View style={s.trusted}>
            <View style={s.trustedHead}>
              <Zap size={16} color={colors.accent.green} />
              <Text style={s.trustedTitle}>Zaufane sklepy (automat)</Text>
            </View>
            <Text style={s.trustedSub}>Płatności z tych sklepów dodaję automatycznie. Stuknij ×, by wrócić do ręcznej akceptacji.</Text>
            {autoMerchants.map((m) => (
              <View key={m.key} style={s.trustedRow}>
                <Text style={s.trustedName} numberOfLines={1}>{m.name}</Text>
                <TouchableOpacity onPress={() => revoke(m.key)} style={s.trustedRevoke} activeOpacity={0.8} hitSlop={8} accessibilityLabel="Usuń z zaufanych">
                  <X size={15} color={colors.text.muted} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
      {clean.length >= 2 && (
        <View style={[s.bulkBar, { paddingBottom: insets.bottom + spacing[2] }]}>
          {clean.length < pending.length && (
            <Text style={s.bulkHint}>{`z uwagą: ${pending.length - clean.length} — zostają do przejrzenia`}</Text>
          )}
          <TouchableOpacity style={[s.bulkBtn, bulkBusy && s.acceptBtnDisabled]} onPress={acceptAll} disabled={bulkBusy} activeOpacity={0.85}>
            {bulkBusy ? <ActivityIndicator size="small" color={colors.bg.primary} /> : <Check size={16} color={colors.bg.primary} />}
            <Text style={[s.actText, { color: colors.bg.primary }]}>{`Zatwierdź wszystkie (${clean.length})`}</Text>
          </TouchableOpacity>
        </View>
      )}
      <BankTeachSheet input={teach} onClose={() => { setTeach(null); setTeachFor(null); }} onSaved={(t) => {
        const p = pending.find((x) => x.id === teachFor);
        const tx = p ? applyTemplate(t, p.raw, '') : null;
        if (p && tx) update(p.id, { amount: tx.amount, currency: tx.currency, store: tx.store, storeKey: tx.storeKey, method: tx.method, direction: tx.direction, isSalary: tx.isSalary });
      }} />
      <MerchantTemplateSheet target={templateTarget} onClose={() => setTemplateTarget(null)} onSaved={reloadMem} />
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  bulkBar: { paddingHorizontal: spacing[4], paddingTop: spacing[2], gap: spacing[2] },
  bulkBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: c.text.bright },
  bulkHint: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, textAlign: 'center' },
  scroll: { padding: spacing[4], paddingTop: spacing[2] },

  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, padding: spacing[4], marginBottom: spacing[3] },
  cardFlagged: { borderColor: '#FBBF2455' },
  flagRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FBBF2414', borderRadius: radius.md, paddingHorizontal: 8, paddingVertical: 6, marginBottom: spacing[2] },
  flagText: { flex: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: WARN },
  ownHint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.secondary, marginTop: spacing[2] },
  fxHint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },

  cardTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  amount: { fontSize: 24, fontFamily: 'Inter_900Black', color: c.accent.redTxt, letterSpacing: -0.5 },
  amountIncome: { color: c.accent.green },
  time: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },

  fieldLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: spacing[3], marginBottom: spacing[1] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[2] },
  tagChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: c.text.bright, borderRadius: radius.full, paddingHorizontal: spacing[3], paddingVertical: 6,
  },
  tagChipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.bg.primary },

  catRow: { gap: 6, paddingTop: spacing[2] },
  catChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.full, backgroundColor: c.ui.in2 },
  catChipOn: { backgroundColor: c.text.bright },
  catTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  catTxtOn: { color: c.bg.primary },
  employerHint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2], lineHeight: 15 },
  employerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  employerChip: { paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.elevated },
  employerChipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  employerChipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  employerChipLabelOn: { color: c.bg.primary },

  linkedRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: spacing[3], backgroundColor: c.accent.green + '14', borderRadius: radius.md, padding: spacing[2] },
  linkedText: { flex: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.green, lineHeight: 16 },
  twinTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary, lineHeight: 18 },
  storeInline: { fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, paddingVertical: 2, marginTop: spacing[1] },
  tagInline: { minWidth: 70, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary, paddingHorizontal: spacing[2], paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, borderStyle: 'dashed' },
  fixLink: { marginTop: spacing[2] },
  fixLinkTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.blue },
  templateLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: spacing[1] },
  trustRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[3] },
  trustText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  trustAuto: { fontSize: 12, fontFamily: 'Inter_900Black', color: c.accent.green },
  trustBar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: c.border.default, overflow: 'hidden', marginLeft: 4 },
  trustFill: { height: '100%', borderRadius: 3, backgroundColor: c.accent.green },
  templateBtnText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },

  trusted: { marginTop: spacing[4], backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, padding: spacing[4] },
  trustedHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trustedTitle: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary },
  trustedSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, lineHeight: 17, marginTop: spacing[1], marginBottom: spacing[2] },
  trustedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderTopWidth: 1, borderTopColor: c.border.default },
  trustedName: { flex: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  trustedRevoke: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: c.bg.elevated },

  actions: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[4] },
  actBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: radius.lg },
  rejectBtn: { borderWidth: 1, borderColor: `${colors.accent.red}55`, backgroundColor: `${colors.accent.red}12` },
  acceptBtn: { backgroundColor: c.text.bright },
  acceptBtnDisabled: { opacity: 0.6 },
  actText: { fontSize: 14, fontFamily: 'Inter_900Black' },
}));
