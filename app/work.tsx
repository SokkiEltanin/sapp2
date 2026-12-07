import { goBack } from '@/services/nav';
import { employerShortName, nextEmployerName } from '@/utils/employerName';
import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ChevronLeft, Plus, ChevronDown, ChevronUp, CheckCircle2, EyeOff, Eye, Pencil, Check, Trash2, X, CalendarDays, Banknote } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import Segmented from '@/components/design/Segmented';
import NumberInput from '@/components/design/NumberInput';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import ContractCard from '@/components/work/ContractCard';
import { useWorkStore } from '@/store/workStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useExpensesStore } from '@/store/expensesStore';
import { computePayMonths, payMonthsSummary } from '@/utils/workSummary';
import { workMonthProgress, upcomingShifts } from '@/utils/workMonth';
import { activeIn } from '@/utils/payroll';
import { isEtat, etatMonth, employerPaychecks, detectPaySources, startFromFirstPay, type PaySource } from '@/utils/etat';
import { openPicker } from '@/services/picker';
import { haptic } from '@/utils/haptics';
import { zl, money } from '@/utils/money';

// Ekran "Praca" (2026-11-09 port z sapp; przebudowa 2026-11-12 wg CLAUDE.md
// zasady 10 "ekran = dane, nie konfiguracja"). Na górze: najbliższa wypłata,
// godziny X/Y w tym miesiącu, stawka, zarobione w roku, najbliższe zmiany,
// historia wypłat (kompaktowo: miesiąc · godziny · zł/h · kwota, potwierdź/
// wyklucz ikonami). Nazwa/aktywny/ukryty/tryb/prefiks/pensja/nadpisania →
// sheet "Edytuj" (ołówek). Logika stawki bez zmian (utils/workRate.ts).

const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const WD = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
const monthName = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;
const pl = (n: number, d = 0) => n.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });
const hrs = (h: number) => { const r = Math.round(h * 2) / 2; return Number.isInteger(r) ? String(r) : r.toFixed(1).replace('.', ','); };
const dmy = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const titleCase = (t: string) => t.toLowerCase().replace(/(^|[\s&.-])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase());
const MONTHS_LOC = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];
const FRACTIONS: [number, string][] = [[1, 'Pełny etat'], [0.75, '3/4'], [0.5, '1/2']];
const shiftDay = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${WD[new Date(y, m - 1, d).getDay()]} ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}`; };

export default function WorkScreen() {
  const s = makeS();
  const employers = useWorkStore((st) => st.employers);
  const activeEmployerId = useWorkStore((st) => st.activeEmployerId);
  const addEmployer = useWorkStore((st) => st.addEmployer);
  const updateEmployer = useWorkStore((st) => st.updateEmployer);
  const toggleEmployerHidden = useWorkStore((st) => st.toggleEmployerHidden);
  const removeEmployer = useWorkStore((st) => st.removeEmployer);
  const setActiveEmployer = useWorkStore((st) => st.setActiveEmployer);
  const events = useCalendarStore((st) => st.events);
  const gcalEvents = useCalendarStore((st) => st.gcalEvents);
  const expenses = useExpensesStore((st) => st.expenses);
  const allEvents = useMemo(() => [...events, ...gcalEvents], [events, gcalEvents]);

  const [viewingId, setViewingId] = useState<string | null>(activeEmployerId ?? employers[0]?.id ?? null);
  // Aktywny pracodawca pierwszy na liście (2026-11-29, user: "aktywna praca domyślnie pierwsza, priorytet").
  const orderedEmployers = useMemo(
    () => [...employers].sort((a, b) => (a.id === activeEmployerId ? -1 : b.id === activeEmployerId ? 1 : 0)),
    [employers, activeEmployerId],
  );
  const [editOpen, setEditOpen] = useState(false);
  const [overridesOpen, setOverridesOpen] = useState(false);
  const viewing = employers.find((e) => e.id === viewingId) ?? null;
  const isCalendar = (viewing?.workMode ?? 'calendar') === 'calendar';

  // Nowy pracodawca = szkic: jeśli zamkniesz edycję bez prefiksu/koloru (tryb kalendarza),
  // znika sam — żadnych pustych "Nowy pracodawca" w pasku (2026-11-17).
  const [draftId, setDraftId] = useState<string | null>(null);
  const handleAddEmployer = () => {
    haptic.tap();
    const emp = addEmployer({ name: nextEmployerName(employers.map((x) => x.name)), monthlySalary: 0, hoursPerMonth: 168, workMode: 'calendar', payKind: 'etat' });
    setDraftId(emp.id);
    setViewingId(emp.id);
    setEditOpen(true);
  };
  const isEmptyEmployer = (e: typeof viewing) => !!e && (isEtat(e)
    ? !(e.paySenders ?? []).length && !e.salaryOverride && !e.startDate
    : (e.workMode ?? 'calendar') === 'calendar' && !e.workPrefix?.trim() && !e.workColor && !Object.keys(e.confirmedMonths ?? {}).length);
  const closeEdit = () => {
    setEditOpen(false);
    if (draftId && viewing?.id === draftId && isEmptyEmployer(viewing)) {
      removeEmployer(draftId);
      setViewingId(employers.find((e) => e.id !== draftId)?.id ?? null);
    }
    setDraftId(null);
  };
  const deleteViewing = () => {
    if (!viewing) return;
    haptic.warn();
    removeEmployer(viewing.id);
    setViewingId(employers.find((e) => e.id !== viewing.id)?.id ?? null);
    setEditOpen(false);
    setDraftId(null);
  };

  const progress = useMemo(() => (viewing ? workMonthProgress(viewing, allEvents, expenses) : null), [viewing, allEvents, expenses]);
  const shifts = useMemo(() => (viewing && isCalendar ? upcomingShifts(viewing, allEvents, new Date(), 3) : []), [viewing, allEvents, isCalendar]);
  const payMonths = useMemo(() => (viewing ? computePayMonths(expenses, allEvents, viewing) : []), [viewing, expenses, allEvents]);
  const summary = useMemo(() => payMonthsSummary(payMonths), [payMonths]);
  const yearEarned = useMemo(() => {
    const y = String(new Date().getFullYear());
    return payMonths.filter((r) => r.date.startsWith(y)).reduce((sum, r) => sum + r.amount, 0);
  }, [payMonths]);

  const confirmMonth = (month: string, amount: number, hours: number) => {
    if (!viewing) return;
    haptic.success();
    const cur = { ...(viewing.confirmedMonths ?? {}) };
    if (cur[month]) delete cur[month]; else cur[month] = { salary: amount, hours };
    updateEmployer(viewing.id, { confirmedMonths: cur });
  };
  const toggleExcludeMonth = (month: string) => {
    if (!viewing) return;
    haptic.tap();
    const cur = new Set(viewing.excludedPayMonths ?? []);
    if (cur.has(month)) cur.delete(month); else cur.add(month);
    updateEmployer(viewing.id, { excludedPayMonths: [...cur] });
  };

  // Etat (2026-12-06, utils/etat.ts): wymiar miesiąca, zarobione do teraz, wypłaty po nadawcy.
  const etat = !!viewing && isEtat(viewing);
  const em = useMemo(() => (viewing && etat ? etatMonth(viewing, expenses) : null), [viewing, etat, expenses]);
  const etatPays = useMemo(() => (viewing && etat ? employerPaychecks(expenses, viewing) : []), [viewing, etat, expenses]);
  const sources = useMemo(() => detectPaySources(expenses, employers), [expenses, employers]);
  // Przypisanie wykrytego nadawcy: do istniejącej pracy albo nowa praca na etat od miesiąca pierwszej wypłaty.
  const assignSource = (src: PaySource, empId: string | null) => {
    haptic.success();
    const start = startFromFirstPay(src.first);
    if (!empId) {
      const emp = addEmployer({ name: titleCase(src.label).slice(0, 40), monthlySalary: 0, hoursPerMonth: 168, workMode: 'calendar', payKind: 'etat', paySenders: [src.key], startDate: start });
      setViewingId(emp.id);
      return;
    }
    const e = employers.find((x) => x.id === empId);
    if (!e) return;
    updateEmployer(empId, {
      paySenders: [...new Set([...(e.paySenders ?? []), src.key])],
      ...(!e.startDate || start < e.startDate ? { startDate: start } : {}),
      ...(!e.workPrefix?.trim() && !e.workColor ? { payKind: 'etat' as const } : {}),
    });
    setViewingId(empId);
  };
  const pickDate = (field: 'startDate' | 'endDate') => {
    if (!viewing) return;
    const cur = viewing[field];
    openPicker({
      value: cur ? new Date(`${cur}T12:00:00`) : new Date(), mode: 'date', title: field === 'startDate' ? 'Pracuję od' : 'Koniec pracy',
      onChange: (ev, d) => { if (ev.type === 'set' && d) { haptic.tap(); updateEmployer(viewing.id, { [field]: isoOf(d) }); } },
    });
  };
  // Potrącenia z wypłaty (utils/payroll.ts). × = koniec: z historią zostaje (until = ostatni miesiąc), bez — usuwa.
  const curYm = isoOf(new Date()).slice(0, 7);
  const [dedName, setDedName] = useState('');
  const [dedAmount, setDedAmount] = useState<number | undefined>(undefined);
  const addDeduction = () => {
    if (!viewing || !dedName.trim() || !(dedAmount && dedAmount > 0)) return;
    haptic.success();
    updateEmployer(viewing.id, { deductions: [...(viewing.deductions ?? []), { id: `d${Date.now().toString(36)}`, name: dedName.trim(), amount: Math.round(dedAmount * 100) / 100, since: curYm }] });
    setDedName(''); setDedAmount(undefined);
  };
  const endDeduction = (id: string) => {
    if (!viewing) return;
    haptic.tap();
    const used = expenses.filter((e) => e.payroll?.ded === id && e.payroll.side === 'expense').map((e) => e.payroll!.month).sort();
    const list = viewing.deductions ?? [];
    updateEmployer(viewing.id, {
      deductions: used.length ? list.map((d) => (d.id === id ? { ...d, until: used[used.length - 1] } : d)) : list.filter((d) => d.id !== id),
    });
  };
  const rate = progress?.rate ?? null;
  const pct = progress?.hoursPlanned ? Math.min(100, ((progress.hoursDone ?? 0) / progress.hoursPlanned) * 100) : 0;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        <TouchableOpacity onPress={goBack} accessibilityLabel="Wstecz" style={s.backBtn} hitSlop={8}>
          <ChevronLeft size={22} color={colors.text.primary} />
        </TouchableOpacity>
        <Text style={s.title}>Praca</Text>
        <View style={s.backBtn} />
      </View>

      {employers.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.empRow} style={{ flexGrow: 0, flexShrink: 0 }}>
          {orderedEmployers.map((e) => (
            <TouchableOpacity
              key={e.id}
              style={[s.empChip, e.id === viewingId && s.empChipOn, e.hidden && s.empChipHidden]}
              onPress={() => { haptic.tap(); setViewingId(e.id); }}
              activeOpacity={0.8}
            >
              <Text style={[s.empChipLabel, e.id === viewingId && s.empChipLabelOn]} numberOfLines={1}>{employerShortName(e.name)}</Text>
              {/* Aktywny = kropka PO nazwie (ikona tylko z jednej strony robiła pigułkę krzywą). */}
              {e.id === activeEmployerId && <View style={[s.empDot, e.id === viewingId && s.empDotOn]} />}
            </TouchableOpacity>
          ))}
          {/* Dodaj pracodawcę — "+" na końcu paska (2026-11-17, user: zamiast chipa "Nowy pracodawca"). */}
          <TouchableOpacity style={[s.empChip, s.empAdd]} onPress={handleAddEmployer} activeOpacity={0.8} accessibilityLabel="Dodaj pracodawcę">
            <Plus size={16} color={colors.text.secondary} />
          </TouchableOpacity>
        </ScrollView>
      )}

      {!viewing ? (
        <View style={s.empty}>
          <Text style={s.emptyText}>Brak pracodawców. Dodaj pierwszego, żeby appka liczyła godziny, stawkę i wypłaty.</Text>
          <TouchableOpacity style={s.addBtn} onPress={handleAddEmployer} activeOpacity={0.8}>
            <Plus size={16} color={colors.bg.primary} />
            <Text style={s.addBtnLabel}>Dodaj pracodawcę</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          {sources.length > 0 && (
            <View style={s.card}>
              <Text style={s.label}>Wykryte wypłaty</Text>
              {sources.slice(0, 3).map((src) => (
                <View key={src.key} style={s.srcBox}>
                  <View style={s.rowBetween}>
                    <Banknote size={15} color={colors.accent.green} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowMain} numberOfLines={1}>{src.label}</Text>
                      <Text style={s.rowSub}>{src.count}× ≈ {zl(src.avg)} · {dmy(src.first)} – {dmy(src.last)}</Text>
                    </View>
                  </View>
                  <View style={s.chipRow}>
                    {orderedEmployers.map((e) => (
                      <TouchableOpacity key={e.id} style={s.chip} onPress={() => assignSource(src, e.id)} activeOpacity={0.8}>
                        <Text style={s.chipTxt} numberOfLines={1}>→ {employerShortName(e.name)}</Text>
                      </TouchableOpacity>
                    ))}
                    <TouchableOpacity style={[s.chip, s.chipOn]} onPress={() => assignSource(src, null)} activeOpacity={0.8}>
                      <Text style={[s.chipTxt, s.chipTxtOn]}>+ nowa praca</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
              <Text style={s.note}>Stałe przelewy od tego samego nadawcy. Przypisz do pracy — byłej albo aktualnej.</Text>
            </View>
          )}

          {etat && em ? (
            <View style={s.card}>
              <View style={s.heroHead}>
                <View style={{ flex: 1 }}>
                  <Text style={s.heroName} numberOfLines={1}>{viewing.name}</Text>
                  <Text style={s.heroSub} numberOfLines={1}>
                    {em.former ? 'była praca' : viewing.id === activeEmployerId ? 'aktualna praca' : 'etat'}
                    {viewing.startDate ? ` · ${em.former && viewing.endDate ? `${dmy(viewing.startDate)} – ${dmy(viewing.endDate)}` : `od ${dmy(viewing.startDate)}`}` : ''}
                    {(viewing.etatFraction ?? 1) !== 1 ? ` · ${FRACTIONS.find(([f]) => f === viewing.etatFraction)?.[1] ?? ''} etatu` : ''}
                  </Text>
                </View>
                <TouchableOpacity style={s.iconBtn} onPress={() => { haptic.tap(); setEditOpen(true); }} hitSlop={6} accessibilityLabel="Edytuj pracę">
                  <Pencil size={15} color={colors.text.secondary} />
                </TouchableOpacity>
              </View>
              {em.former ? (
                <Text style={[s.paySub, { marginTop: spacing[3] }]}>Zakończona — wypłaty poniżej, liczone osobno od aktualnej pracy.</Text>
              ) : (
                <>
                  <Text style={s.payBig}>{em.salary > 0 ? `≈${money(em.earned)}` : '—'}<Text style={s.payCur}> zł</Text></Text>
                  <Text style={s.paySub}>
                    {em.salary > 0 ? `zarobione w ${MONTHS_LOC[Number(em.ym.slice(5, 7)) - 1]} z ${zl(em.salary)}` : 'brak pensji — przypisz wypłatę albo wpisz kwotę w Edytuj'}
                    {em.salary > 0 && em.salarySource === 'umowa' ? ' (z umowy)' : ''}
                  </Text>
                  {em.deducted > 0 && (
                    <Text style={s.paySub}>
                      + potrącane z pensji {zl(em.deducted)} ({(viewing.deductions ?? []).filter((d) => activeIn(d, em.ym)).map((d) => d.name).join(', ')}) · razem {zl(em.salary + em.deducted)}
                    </Text>
                  )}
                  <View style={s.hoursBlock}>
                    <View style={s.track}><View style={[s.fill, { width: `${em.hoursTotal ? Math.min(100, (em.hoursDone / em.hoursTotal) * 100) : 0}%` }]} /></View>
                    <Text style={s.hoursText}>{hrs(em.hoursDone)} / {hrs(em.hoursTotal)} h · {em.daysDone} z {em.daysTotal} dni roboczych</Text>
                  </View>
                </>
              )}
              <View style={s.grid}>
                <View style={s.gridCell}>
                  <Text style={s.gridNum}>{em.nextPay ? dmy(em.nextPay.date).slice(0, 5) : '—'}</Text>
                  <Text style={s.gridUnit}>{em.nextPay?.late ? 'wypłata · spóźnia się' : 'następna wypłata'}</Text>
                  {em.nextPay && <Text style={s.gridSub}>≈{zl(em.nextPay.amount)} za {monthName(em.nextPay.month)}</Text>}
                </View>
                <View style={s.gridCell}>
                  <Text style={s.gridNum}>{money(yearEarned)}</Text>
                  <Text style={s.gridUnit}>zł w {new Date().getFullYear()}</Text>
                  {em.rate != null && !em.former && <Text style={s.gridSub}>≈{zl(em.rate)} / h</Text>}
                </View>
              </View>
            </View>
          ) : null}

          {/* Karta główna (godzinowa) */}
          {!etat && <View style={s.card}>
            <View style={s.heroHead}>
              <View style={{ flex: 1 }}>
                <Text style={s.heroName} numberOfLines={1}>{viewing.name}</Text>
                <Text style={s.heroSub} numberOfLines={1}>
                  {viewing.id === activeEmployerId ? 'aktywny' : 'nieaktywny'}
                  {isCalendar ? ` · z kalendarza${viewing.workPrefix ? ` ${viewing.workPrefix}` : ''}` : ' · ręcznie'}
                  {viewing.hidden ? ' · ukryty' : ''}
                </Text>
              </View>
              <TouchableOpacity style={s.iconBtn} onPress={() => { haptic.tap(); setEditOpen(true); }} hitSlop={6} accessibilityLabel="Edytuj pracodawcę">
                <Pencil size={15} color={colors.text.secondary} />
              </TouchableOpacity>
            </View>

            <Text style={s.payBig}>
              {progress?.nextPay ? `≈${money(progress.nextPay.amount)}` : '—'}<Text style={s.payCur}> zł</Text>
            </Text>
            <Text style={s.paySub}>{progress?.nextPay ? `najbliższa wypłata · za ${monthName(progress.nextPay.month)}` : 'brak stawki — ustaw prefiks albo pensję w Edytuj'}</Text>

            {progress?.hoursPlanned != null && (
              <View style={s.hoursBlock}>
                <View style={s.track}><View style={[s.fill, { width: `${pct}%` }]} /></View>
                <Text style={s.hoursText}>{hrs(progress.hoursDone ?? 0)} / {hrs(progress.hoursPlanned)} h w tym miesiącu</Text>
              </View>
            )}

            <View style={s.grid}>
              <View style={s.gridCell}>
                <Text style={s.gridNum}>{rate != null ? money(rate) : '—'}</Text>
                <Text style={s.gridUnit}>zł / h</Text>
                {summary.avgRate != null && <Text style={s.gridSub}>śr. z wypłat {money(summary.avgRate)}</Text>}
              </View>
              <View style={s.gridCell}>
                <Text style={s.gridNum}>{money(yearEarned)}</Text>
                <Text style={s.gridUnit}>zł w {new Date().getFullYear()}</Text>
                {summary.includedCount > 0 && <Text style={s.gridSub}>śr. {zl(summary.totalEarned / summary.includedCount)} / wypłatę</Text>}
              </View>
            </View>
          </View>}

          {/* Najbliższe zmiany */}
          {shifts.length > 0 && (
            <View style={s.card}>
              <Text style={s.label}>Najbliższe zmiany</Text>
              {shifts.map((sh) => (
                <View key={sh.id} style={s.row}>
                  <Text style={s.rowMain}>{shiftDay(sh.date)}</Text>
                  <Text style={s.rowMid}>{sh.startTime && sh.endTime ? `${sh.startTime}–${sh.endTime}` : ''} · {hrs(sh.hours)} h</Text>
                  {rate != null && <Text style={s.rowRight}>≈{zl(sh.hours * rate)}</Text>}
                </View>
              ))}
            </View>
          )}

          {/* Historia wypłat */}
          <View style={s.card}>
            <Text style={s.label}>Wypłaty</Text>
            {etat ? (etatPays.length === 0 ? (
              <Text style={s.note}>Brak wypłat tej pracy. Wybierz nadawcę w Edytuj albo przypisz z wykrytych.</Text>
            ) : etatPays.map((p) => (
              <View key={p.id} style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowMain}>za {monthName(p.month)} {p.month.slice(0, 4)}</Text>
                  <Text style={s.rowSub} numberOfLines={1}>wpłynęło {dmy(p.date)} · {p.sender}</Text>
                  {(viewing.deductions ?? []).some((d) => activeIn(d, p.month)) && (
                    <Text style={s.rowSub} numberOfLines={1}>potrącone: {(viewing.deductions ?? []).filter((d) => activeIn(d, p.month)).map((d) => `${d.name} ${zl(d.amount)}`).join(', ')}</Text>
                  )}
                </View>
                <Text style={s.payAmount}>{zl(p.amount)}</Text>
              </View>
            ))) : payMonths.length === 0 ? (
              <Text style={s.note}>
                {isCalendar ? `Brak przychodu z prefiksem ${viewing.workPrefix || '(ustaw w Edytuj)'}.` : 'Tryb ręczny — wypłaty nie są dopasowywane.'}
              </Text>
            ) : payMonths.map((row) => {
              const confirmed = !!viewing.confirmedMonths?.[row.month];
              const monthRate = row.hours > 0 ? row.amount / row.hours : null;
              return (
                <View key={row.month} style={[s.row, row.excluded && { opacity: 0.45 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowMain}>{monthName(row.month)} {row.month.slice(0, 4)}</Text>
                    <Text style={s.rowSub}>{hrs(row.hours)} h{monthRate != null ? ` · ${zl(monthRate)}/h` : ''}{row.excluded ? ' · poza średnią' : ''}</Text>
                  </View>
                  <Text style={s.payAmount}>{zl(row.amount)}</Text>
                  <TouchableOpacity style={[s.miniBtn, confirmed && s.miniBtnOn]} onPress={() => confirmMonth(row.month, row.amount, row.hours)} hitSlop={6} accessibilityLabel="Potwierdź miesiąc">
                    <Check size={13} color={confirmed ? colors.bg.primary : colors.text.muted} />
                  </TouchableOpacity>
                  <TouchableOpacity style={s.miniBtn} onPress={() => toggleExcludeMonth(row.month)} hitSlop={6} accessibilityLabel="Wyklucz ze średniej">
                    {row.excluded ? <EyeOff size={13} color={colors.text.muted} /> : <Eye size={13} color={colors.text.secondary} />}
                  </TouchableOpacity>
                </View>
              );
            })}
            {!etat && payMonths.length > 0 && <Text style={s.note}>Ptaszek = miesiąc potwierdzony · oko = liczony do średniej</Text>}
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      <AppBottomSheet visible={editOpen && !!viewing} onClose={closeEdit}>
        {viewing && (
          <>
            <Text style={s.sheetTitle}>{etat ? 'Praca' : 'Edytuj pracodawcę'}</Text>
            <Text style={s.label}>Nazwa</Text>
            <TextInput value={viewing.name} onChangeText={(t) => updateEmployer(viewing.id, { name: t })} style={s.input} placeholder="Nazwa pracodawcy" placeholderTextColor={colors.text.muted} />

            <Text style={[s.label, s.spaced]}>Rodzaj</Text>
            <View style={s.chipRow}>
              {([['etat', 'Etat · stała pensja'], ['hourly', 'Godzinowo · z kalendarza']] as const).map(([k, l]) => (
                <TouchableOpacity key={k} style={[s.chip, (etat ? 'etat' : 'hourly') === k && s.chipOn]} activeOpacity={0.8}
                  onPress={() => { haptic.select(); updateEmployer(viewing.id, { payKind: k }); }}>
                  <Text style={[s.chipTxt, (etat ? 'etat' : 'hourly') === k && s.chipTxtOn]}>{l}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {etat ? (
              <>
                <Text style={[s.label, s.spaced]}>Wypłaty przychodzą od</Text>
                <View style={s.chipRow}>
                  {(viewing.paySenders ?? []).map((k) => (
                    <TouchableOpacity key={k} style={[s.chip, s.chipOn]} activeOpacity={0.8}
                      onPress={() => { haptic.tap(); updateEmployer(viewing.id, { paySenders: (viewing.paySenders ?? []).filter((x) => x !== k) }); }}>
                      <Text style={[s.chipTxt, s.chipTxtOn]} numberOfLines={1}>{k.toUpperCase()}</Text>
                      <X size={12} color={colors.bg.primary} />
                    </TouchableOpacity>
                  ))}
                  {sources.slice(0, 4).map((src) => (
                    <TouchableOpacity key={src.key} style={s.chip} activeOpacity={0.8} onPress={() => assignSource(src, viewing.id)}>
                      <Text style={s.chipTxt} numberOfLines={1}>+ {src.label} ({src.count}×)</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {!(viewing.paySenders ?? []).length && !sources.length && (
                  <Text style={s.note}>Oznacz wpływ z banku jako wypłatę tej pracy — nadawca zapamięta się sam.</Text>
                )}

                <Text style={[s.label, s.spaced]}>Pensja netto / mies.</Text>
                <NumberInput value={viewing.salaryOverride} onChangeValue={(n) => updateEmployer(viewing.id, { salaryOverride: n || undefined })} style={s.input}
                  placeholder={etatPays.length ? `z wypłat: ${money(em?.salary ?? 0)} zł` : 'np. 6200'} placeholderTextColor={colors.text.muted} />
                <Text style={s.note}>{etatPays.length ? 'Puste = z ostatnich wypłat (mediana). Wpisz tylko, gdy pensja się zmieniła.' : 'Po pierwszej wypłacie liczy się sama z przelewów.'}</Text>

                <Text style={[s.label, s.spaced]}>Wymiar</Text>
                <View style={s.chipRow}>
                  {FRACTIONS.map(([f, l]) => (
                    <TouchableOpacity key={f} style={[s.chip, (viewing.etatFraction ?? 1) === f && s.chipOn]} activeOpacity={0.8}
                      onPress={() => { haptic.select(); updateEmployer(viewing.id, { etatFraction: f === 1 ? undefined : f }); }}>
                      <Text style={[s.chipTxt, (viewing.etatFraction ?? 1) === f && s.chipTxtOn]}>{l} · {8 * f} h/dzień</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[s.label, s.spaced]}>Okres pracy</Text>
                <View style={s.chipRow}>
                  <TouchableOpacity style={s.chip} activeOpacity={0.8} onPress={() => pickDate('startDate')}>
                    <CalendarDays size={13} color={colors.text.secondary} />
                    <Text style={s.chipTxt}>od {viewing.startDate ? dmy(viewing.startDate) : '—'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.chip, !!viewing.endDate && s.chipOn]} activeOpacity={0.8} onPress={() => pickDate('endDate')}>
                    <CalendarDays size={13} color={viewing.endDate ? colors.bg.primary : colors.text.secondary} />
                    <Text style={[s.chipTxt, !!viewing.endDate && s.chipTxtOn]}>{viewing.endDate ? `do ${dmy(viewing.endDate)}` : 'do teraz · zakończ'}</Text>
                  </TouchableOpacity>
                  {viewing.endDate && (
                    <TouchableOpacity style={s.chip} activeOpacity={0.8} onPress={() => { haptic.tap(); updateEmployer(viewing.id, { endDate: null }); }}>
                      <Text style={s.chipTxt}>wciąż pracuję</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <Text style={s.note}>Wypłaty spoza okresu (np. z byłej pracy od tego samego nadawcy) się nie liczą.</Text>

                {/* Potrącenia z wypłaty (2026-12-07, utils/payroll.ts): przy każdej wypłacie para wpisów poza saldem. */}
                <Text style={[s.label, s.spaced]}>Potrącenia z wypłaty</Text>
                {(viewing.deductions ?? []).map((d) => (
                  <View key={d.id} style={s.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowMain} numberOfLines={1}>{d.name}</Text>
                      <Text style={s.rowSub}>od wypłaty za {monthName(d.since)} {d.since.slice(0, 4)}{d.until ? ` do ${monthName(d.until)} ${d.until.slice(0, 4)}` : ''}</Text>
                    </View>
                    <Text style={s.rowRight}>{zl(d.amount)} / mies.</Text>
                    <TouchableOpacity style={s.miniBtn} hitSlop={6} accessibilityLabel={`Zakończ ${d.name}`} onPress={() => endDeduction(d.id)}>
                      <X size={13} color={colors.text.muted} />
                    </TouchableOpacity>
                  </View>
                ))}
                <View style={[s.twoCol, { alignItems: 'center' }]}>
                  <TextInput value={dedName} onChangeText={setDedName} style={[s.input, { flex: 1.4 }]} placeholder="np. LuxMed" placeholderTextColor={colors.text.muted} />
                  <NumberInput value={dedAmount} onChangeValue={setDedAmount} style={[s.input, { flex: 1 }]} placeholder="zł / mies." placeholderTextColor={colors.text.muted} />
                  <TouchableOpacity style={[s.addMini, !(dedName.trim() && (dedAmount ?? 0) > 0) && { opacity: 0.4 }]} disabled={!(dedName.trim() && (dedAmount ?? 0) > 0)} onPress={addDeduction} accessibilityLabel="Dodaj potrącenie">
                    <Plus size={16} color={colors.bg.primary} />
                  </TouchableOpacity>
                </View>
                <Text style={s.note}>Liczone od wypłaty za {monthName(curYm)} — jako wydatek stały i część pensji, bez ruchu na koncie.</Text>

                <TouchableOpacity style={[s.pillBtn, s.spaced, { alignSelf: 'flex-start' }, viewing.id === activeEmployerId && s.pillBtnOn]}
                  onPress={() => { haptic.success(); setActiveEmployer(viewing.id); }} activeOpacity={0.8} disabled={viewing.id === activeEmployerId}>
                  <CheckCircle2 size={13} color={viewing.id === activeEmployerId ? colors.bg.primary : colors.text.secondary} />
                  <Text style={[s.pillLabel, viewing.id === activeEmployerId && s.pillLabelOn]}>{viewing.id === activeEmployerId ? 'Pokazywana w Finansach' : 'Pokazuj w Finansach'}</Text>
                </TouchableOpacity>
              </>
            ) : (<>

            <View style={[s.rowBetween, s.spaced]}>
              <TouchableOpacity
                style={[s.pillBtn, viewing.id === activeEmployerId && s.pillBtnOn]}
                onPress={() => { haptic.success(); setActiveEmployer(viewing.id); }}
                activeOpacity={0.8}
                disabled={viewing.id === activeEmployerId}
              >
                <CheckCircle2 size={13} color={viewing.id === activeEmployerId ? colors.bg.primary : colors.text.secondary} />
                <Text style={[s.pillLabel, viewing.id === activeEmployerId && s.pillLabelOn]}>{viewing.id === activeEmployerId ? 'Aktywny' : 'Ustaw jako aktywny'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.pillBtn} onPress={() => { haptic.tap(); toggleEmployerHidden(viewing.id); }} activeOpacity={0.8}>
                {viewing.hidden ? <EyeOff size={13} color={colors.text.muted} /> : <Eye size={13} color={colors.text.secondary} />}
                <Text style={s.pillLabel}>{viewing.hidden ? 'Ukryty w sumach' : 'Liczony w sumach'}</Text>
              </TouchableOpacity>
            </View>

            <Text style={[s.label, s.spaced]}>Tryb liczenia</Text>
            <Segmented
              options={[{ key: 'calendar', label: 'Kalendarz' }, { key: 'manual', label: 'Ręczny' }]}
              activeKey={viewing.workMode ?? 'calendar'}
              onChange={(k) => updateEmployer(viewing.id, { workMode: k as 'calendar' | 'manual' })}
            />
            {isCalendar ? (
              <>
                <Text style={[s.label, s.spaced]}>Prefiks (np. "[JD]")</Text>
                <TextInput value={viewing.workPrefix ?? ''} onChangeText={(t) => updateEmployer(viewing.id, { workPrefix: t })} style={s.input} placeholder="[JD]" placeholderTextColor={colors.text.muted} autoCapitalize="none" />
                <Text style={s.note}>Zmiany w kalendarzu i wypłata w Finansach z tym prefiksem — reszta liczy się sama.</Text>
              </>
            ) : (
              <View style={s.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.label, s.spaced]}>Godziny / mies.</Text>
                  <NumberInput value={viewing.hoursPerMonth} onChangeValue={(n) => updateEmployer(viewing.id, { hoursPerMonth: n ?? 0 })} style={s.input} placeholder="160" placeholderTextColor={colors.text.muted} />
                </View>
              </View>
            )}

            {/* Umowa i wypłata (2026-12-02): pensja netto/brutto, rodzaj umowy, student do… — components/work/ContractCard.tsx.
                W trybie ręcznym pensja liczy stawkę; w kalendarzowym jest zapasowa (do pierwszych realnych wypłat). */}
            <ContractCard emp={viewing} onChange={(p) => updateEmployer(viewing.id, p)} />

            <TouchableOpacity style={[s.summaryRow, s.spaced]} onPress={() => { haptic.tap(); setOverridesOpen((v) => !v); }} activeOpacity={0.7}>
              <Text style={s.label}>Nadpisania (opcjonalne)</Text>
              {overridesOpen ? <ChevronUp size={16} color={colors.text.muted} /> : <ChevronDown size={16} color={colors.text.muted} />}
            </TouchableOpacity>
            {overridesOpen && (
              <>
                <View style={s.twoCol}>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.label, s.spaced]}>Stała zł/h</Text>
                    <NumberInput value={viewing.rateOverride} onChangeValue={(n) => updateEmployer(viewing.id, { rateOverride: n || undefined })} style={s.input} placeholder="35" placeholderTextColor={colors.text.muted} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.label, s.spaced]}>Kwota wypłaty</Text>
                    <NumberInput value={viewing.salaryOverride} onChangeValue={(n) => updateEmployer(viewing.id, { salaryOverride: n || undefined })} style={s.input} placeholder="4200" placeholderTextColor={colors.text.muted} />
                  </View>
                </View>
                <View style={s.twoCol}>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.label, s.spaced]}>Godziny (ost. mies.)</Text>
                    <NumberInput value={viewing.hoursOverride} onChangeValue={(n) => updateEmployer(viewing.id, { hoursOverride: n || undefined })} style={s.input} placeholder="160" placeholderTextColor={colors.text.muted} />
                  </View>
                  {isCalendar && (
                    <View style={{ flex: 1 }}>
                      <Text style={[s.label, s.spaced]}>Kolor wydarzeń</Text>
                      <TextInput value={viewing.workColor ?? ''} onChangeText={(t) => updateEmployer(viewing.id, { workColor: t || undefined })} style={s.input} placeholder="#FF0000" placeholderTextColor={colors.text.muted} autoCapitalize="none" />
                    </View>
                  )}
                </View>
                {isCalendar && (
                  <View style={s.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.label, s.spaced]}>Godziny zapasowe</Text>
                      <NumberInput value={viewing.hoursPerMonth} onChangeValue={(n) => updateEmployer(viewing.id, { hoursPerMonth: n ?? 0 })} style={s.input} placeholder="160" placeholderTextColor={colors.text.muted} />
                    </View>
                  </View>
                )}
                <Text style={s.note}>Zapasowe działają tylko, dopóki nie ma realnych zmian i wypłat.</Text>
              </>
            )}
            </>)}
            {/* Usunąć można tylko pracodawcę bez wypłat — z danymi zostaje "Ukryty w sumach". */}
            {payMonths.length === 0 && etatPays.length === 0 && !Object.keys(viewing.confirmedMonths ?? {}).length && (
              <TouchableOpacity style={[s.deleteBtn, s.spaced]} onPress={deleteViewing} activeOpacity={0.8}>
                <Trash2 size={14} color={colors.accent.red} />
                <Text style={s.deleteTxt}>Usuń pracodawcę</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </AppBottomSheet>
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing[3], paddingVertical: spacing[2] },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },

  empRow: { paddingHorizontal: spacing[4], gap: spacing[2], paddingBottom: spacing[2] },
  // Stała wysokość + tekst bez dopełnienia fontu (Android) = równe pigułki (2026-11-14).
  empChip: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 32, paddingHorizontal: 14, maxWidth: 200,
    borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.elevated,
  },
  empChipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  empChipHidden: { opacity: 0.5 },
  empChipLabel: { flexShrink: 1, fontSize: 12, lineHeight: 15, fontFamily: 'Inter_700Bold', color: c.text.secondary, includeFontPadding: false, textAlignVertical: 'center' },
  empDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.accent.green },
  empDotOn: { backgroundColor: c.bg.primary },
  empAdd: { paddingHorizontal: 10, backgroundColor: 'transparent', borderStyle: 'dashed' },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: radius.md, borderWidth: 1, borderColor: c.accent.red + '55' },
  deleteTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.accent.red },
  empChipLabelOn: { color: c.bg.primary },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[4], paddingHorizontal: spacing[6] },
  emptyText: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center', lineHeight: 19 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  addBtnLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },

  scroll: { padding: spacing[4], paddingTop: spacing[2] },
  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, padding: spacing[4], marginBottom: spacing[3] },

  heroHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  heroName: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  heroSub: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
  payBig: { fontSize: 36, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -1.2, marginTop: spacing[4], fontVariant: ['tabular-nums'] },
  payCur: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.muted, letterSpacing: 0 },
  paySub: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
  hoursBlock: { marginTop: spacing[3], gap: 6 },
  track: { height: 6, borderRadius: 3, backgroundColor: c.bg.elevated, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: c.text.bright },
  hoursText: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  grid: { flexDirection: 'row', marginTop: spacing[4] },
  gridCell: { flex: 1 },
  gridNum: { fontSize: 22, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  gridUnit: { fontSize: 10, fontFamily: 'Inter_700Bold', color: c.text.secondary, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 1 },
  gridSub: { fontSize: 10.5, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 2 },

  label: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  note: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2], lineHeight: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], borderTopWidth: 1, borderTopColor: c.border.default, paddingTop: spacing[2], marginTop: spacing[2] },
  rowMain: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  rowMid: { flex: 1, fontSize: 11.5, fontFamily: 'Inter_500Medium', color: c.text.muted },
  rowRight: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  rowSub: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 2 },
  payAmount: { fontSize: 13.5, fontFamily: 'Inter_900Black', color: c.accent.green },
  miniBtn: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: c.bg.elevated },
  miniBtnOn: { backgroundColor: c.accent.green },

  sheetTitle: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary, marginBottom: spacing[3] },
  spaced: { marginTop: spacing[3] },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] },
  twoCol: { flexDirection: 'row', gap: spacing[2] },
  iconBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  pillBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing[3], paddingVertical: 8,
    borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.elevated, flexShrink: 1,
  },
  pillBtnOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  pillLabel: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  pillLabelOn: { color: c.bg.primary },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addMini: { width: 40, height: 40, marginTop: spacing[2], borderRadius: radius.md, backgroundColor: c.text.bright, alignItems: 'center', justifyContent: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%', minHeight: 34, paddingHorizontal: spacing[3], paddingVertical: 6, borderRadius: radius.full, backgroundColor: c.ui.in },
  chipOn: { backgroundColor: c.text.bright },
  chipTxt: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary },
  srcBox: { borderTopWidth: 1, borderTopColor: c.ui.in2, paddingTop: spacing[2], marginTop: spacing[2] },
  input: {
    marginTop: spacing[2], borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md,
    paddingHorizontal: spacing[3], paddingVertical: spacing[2], fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary,
  },
}));
