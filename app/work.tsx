import { goBack } from '@/services/nav';
import EmptyState from '@/components/design/EmptyState';
import { employerShortName, nextEmployerName } from '@/utils/employerName';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { DATE_LOCALE, tr } from '@/i18n';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Briefcase, ChevronRight, ChevronDown, ChevronUp, Plus, CheckCircle2, Pencil, Trash2, X, CalendarDays, Check } from 'lucide-react-native';
import ScreenHeader from '@/components/design/ScreenHeader';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import MoreToggle from '@/components/design/MoreToggle';
import { usePadForm, PadFooter } from '@/components/design/usePadForm';
import AmountCol from '@/components/finances/AmountCol';
import { spot } from '@/services/spots';
import FitText from '@/ui/FitText';
import { LinearGradient } from 'expo-linear-gradient';
import { padText, padValue } from '@/utils/padEntry';
import DraftInput, { flushDrafts } from '@/components/design/DraftInput';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useWorkStore } from '@/store/workStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useExpensesStore } from '@/store/expensesStore';
import { computePayMonths, payMonthsSummary, shiftsForEmployerInMonth, otherTimedEventsInMonth, workHistory } from '@/utils/workSummary';
import { fixedHourlyRate } from '@/utils/workRate';
import LeaveCard from '@/components/work/LeaveCard';
import { leaveExamples, leaveYear } from '@/utils/workLeave';
import { openNewAllDay } from '@/services/eventEditor';
import WorkHistoryCard from '@/components/work/WorkHistoryCard';
import PayMonthSheet, { type PayRef } from '@/components/work/PayMonthSheet';
import { useMinuteClock } from '@/hooks/useMinuteClock';
import { workMonthProgress, upcomingShifts, workMonthsAhead, WORK_MONTHS_AHEAD, WORK_MONTHS_SHOWN, fixedSalary } from '@/utils/workMonth';
import { activeIn, changeDeduction } from '@/utils/payroll';
import { isEtat, etatMonth, employerPaychecks, detectPaySources, startFromFirstPay, templateTagPatches, senderKey } from '@/utils/etat';
import { openPicker } from '@/services/picker';
import { haptic } from '@/utils/haptics';
import { removeWithUndo, offerUndo } from '@/services/undo';
import { guessWorkPrefixes, workPrefixHint, caughtShiftsNear, rateFromShiftTitles, type PrefixGuess } from '@/utils/workPrefixGuess';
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
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const shiftWord = (n: number) => (n === 1 ? 'zmiana' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'zmiany' : 'zmian');
const eventWord = (n: number) => (n === 1 ? 'wydarzenie' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'wydarzenia' : 'wydarzeń');
const hm = (h: number) => { const m = Math.floor(h * 60); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };
/** Nocka w noc zmiany czasu: skąd 9 h zamiast 8 (utils/workEvents.ts `clockChange`). */
const clockText = (min: number) => tr(min > 0 ? `zmiana czasu +${hrs(min / 60)} h` : `zmiana czasu −${hrs(-min / 60)} h`);
const hrs = (h: number) => { const r = Math.round(h * 2) / 2; return Number.isInteger(r) ? String(r) : r.toFixed(1).replace('.', ','); };
const dmy = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const MONTHS_LOC = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];
const FRACTIONS: [number, string][] = [[1, 'Pełny etat'], [0.75, '3/4'], [0.5, '1/2']];
const shiftDay = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${WD[new Date(y, m - 1, d).getDay()]} ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}`; };

/** Róg karty głównej: liczba + podpis; `big` = główna (lewy górny). */
/** Karta główna jaśniejsza od pozostałych; bez koloru, bo kolor tu nic nie znaczy. */
const HERO_GLOW = [colors.ui.dim, colors.ui.in] as const;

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
  const [payPick, setPayPick] = useState<PayRef | null>(null); // „za który miesiąc ta wypłata?” (PayMonthSheet)
  const [moreOpen, setMoreOpen] = useState(false);
  const viewing = employers.find((e) => e.id === viewingId) ?? null;
  const isCalendar = !!viewing && !isEtat(viewing) && (viewing.workMode ?? 'calendar') === 'calendar';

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
  // Wpisana nazwa = już nie szkic (2026-12-26, przegląd UX: „Sklep Lewiatan” znikał bez słowa).
  const isEmptyEmployer = (e: typeof viewing) => !!e && DEFAULT_EMPLOYER_NAME.test(e.name.trim()) && (isEtat(e)
    ? !(e.paySenders ?? []).length && !e.workPrefix?.trim() && !e.startDate
    : (e.workMode ?? 'calendar') === 'calendar' && !e.workPrefix?.trim() && !e.workColor && !Object.keys(e.confirmedMonths ?? {}).length);
  const closeEdit = () => {
    flushDrafts();
    setMoreOpen(false);
    setEditOpen(false);
    const now = useWorkStore.getState().employers.find((e) => e.id === draftId);
    if (draftId && viewing?.id === draftId && now && isEmptyEmployer(now)) {
      removeEmployer(draftId);
      setViewingId(employers.find((e) => e.id !== draftId)?.id ?? null);
    }
    setDraftId(null);
  };
  const nameRef = useRef<TextInput>(null);
  // Z „Cofnij” (2026-12-20, audyt UX): jeden stuk kasował pracę z całą konfiguracją (stawka, wypłaty, zmiany).
  const deleteViewing = () => {
    if (!viewing) return;
    haptic.warn();
    const gone = viewing;
    const wasActive = useWorkStore.getState().activeEmployerId === gone.id;
    removeWithUndo(useWorkStore, 'employers', gone, `Usunięto pracę: ${gone.name}`, {
      after: () => { if (wasActive) useWorkStore.getState().setActiveEmployer(gone.id); setViewingId(gone.id); },
    });
    if (wasActive) useWorkStore.getState().setActiveEmployer(useWorkStore.getState().employers[0]?.id ?? null);
    setViewingId(employers.find((e) => e.id !== gone.id)?.id ?? null);
    setEditOpen(false);
    setDraftId(null);
  };

  // Zegar na żywo (2026-12-17): w trakcie zmiany godziny i zarobek rosną co minutę.
  const now = useMinuteClock(); // też start zmiany i nowy miesiąc przy otwartym ekranie (2026-12-27)
  const progress = useMemo(() => (viewing ? workMonthProgress(viewing, allEvents, expenses, now) : null), [viewing, allEvents, expenses, now]);
  const [allShifts, setAllShifts] = useState(false);
  // Co łapie z kalendarza (2026-12-17): stuknięcie miesiąca = lista jego zmian; stuknięcie zmiany = poprawka.
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  const [editShift, setEditShift] = useState<string | null>(null);
  // `openMonth` = „miejsce:YYYY-MM” — ta sama lista otwarta tylko w karcie, w której ją stuknięto.
  const openYm = openMonth?.split(':')[1] ?? null;
  const monthShifts = useMemo(() => (viewing && openYm ? shiftsForEmployerInMonth(allEvents, viewing, openYm, { withOff: true }) : []), [viewing, allEvents, openYm]);
  // Inne wydarzenia z godzinami w tym miesiącu (2026-12-19, user: „z listopada nie łapie”) — widać, co appka w ogóle
  // widzi w kalendarzu; zmianę zapisaną innym tytułem/kolorem można dołączyć („Licz jako pracę” → shiftEdits `on`).
  const monthOther = useMemo(() => (viewing && openYm && isCalendar ? otherTimedEventsInMonth(allEvents, viewing, openYm) : []), [viewing, allEvents, openYm, isCalendar]);
  const [showOther, setShowOther] = useState(false);
  // Prefiks z kalendarza (2026-12-20, user: zmiany „BISTRO 12:00-17:00…” widać w kalendarzu, a Praca nic nie łapie
  // i nawet nie proponuje) — utils/workPrefixGuess.ts. Podpowiedź tylko w trybie kalendarza, gdy w oknie nic nie łapie.
  const prefixHint = useMemo(() => (viewing ? workPrefixHint(allEvents, viewing, employers) : null), [viewing, allEvents, employers]);
  const applyPrefix = (g: PrefixGuess) => {
    if (!viewing) return;
    haptic.success();
    const id = viewing.id;
    const prev = viewing.workPrefix;
    updateEmployer(id, { workPrefix: g.prefix });
    offerUndo(`${tr('Liczę jako pracę: {0}').replace('{0}', g.prefix)} (${g.count}×)`, () => updateEmployer(id, { workPrefix: prev }));
  };
  const dismissPrefix = (g: PrefixGuess) => {
    if (!viewing) return;
    haptic.tap();
    const id = viewing.id;
    const prev = viewing.prefixGuessOff;
    updateEmployer(id, { prefixGuessOff: [...(prev ?? []), g.prefix.trim().toLowerCase()] });
    offerUndo(tr('Ukryto podpowiedź'), () => updateEmployer(id, { prefixGuessOff: prev }));
  };
  const prefixHintBox = (g: PrefixGuess) => (
    <View style={s.guess}>
      <Text style={s.guessTxt}>{`„${g.prefix}” — ${g.count} ${eventWord(g.count)} z godzinami w kalendarzu (${hrs(g.hours)} h). To zmiany?`}</Text>
      <View style={s.guessBtns}>
        <TouchableOpacity style={s.guessBtn} activeOpacity={0.8} onPress={() => applyPrefix(g)}>
          <Text style={s.guessBtnTxt}>Licz jako pracę</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.guessNo} activeOpacity={0.7} onPress={() => dismissPrefix(g)} hitSlop={6} accessibilityLabel="To nie są zmiany">
          <X size={15} color={colors.text.muted} />
        </TouchableOpacity>
      </View>
    </View>
  );
  const setShiftEdit = (id: string, next: { off?: boolean; hours?: number; on?: boolean } | null) => {
    if (!viewing) return;
    haptic.tap();
    const all = { ...(viewing.shiftEdits ?? {}) };
    // `id@data` = jeden dzień urlopu (2027-01-02: „Nie licz” w środę kasowało cały tydzień).
    if (next && (next.off || next.hours != null || next.on)) all[id] = next; else { delete all[id]; delete all[id.split('@')[0]]; }
    updateEmployer(viewing.id, { shiftEdits: all });
  };
  // Lista zmian miesiąca z poprawkami (2026-12-17, user: „kliknąć zmiany i zobaczyć je z poprzednich miesięcy i też
  // edytować”) — ta sama w Kolejnych miesiącach, Porównaniu miesięcy i Wypłatach; otwarta jedna naraz (`openMonth`).
  const toggleMonth = (ym: string, where = 'ahead') => { haptic.tap(); setEditShift(null); setShowOther(false); setOpenMonth((v) => (v === `${where}:${ym}` ? null : `${where}:${ym}`)); };
  const isOpen = (ym: string, where = 'ahead') => openMonth === `${where}:${ym}`;
  const otherOpen = showOther || monthShifts.length === 0;
  const otherList = monthOther.length === 0 ? null : (
    <>
      <TouchableOpacity activeOpacity={0.7} onPress={() => { haptic.tap(); setShowOther((v) => !v); }} disabled={monthShifts.length === 0}>
        <Text style={[s.note, s.msOtherHead]}>{`${otherOpen ? '▾' : '▸'} ${tr('Inne wydarzenia z godzinami: {0} — nie pasują do koloru ani prefiksu pracy').replace('{0}', String(monthOther.length))}`}</Text>
      </TouchableOpacity>
      {otherOpen && monthOther.map((ev) => (
        <View key={ev.id} style={s.msRow}>
          <Text style={s.msDay}>{shiftDay(ev.date)}</Text>
          <Text style={s.msTitle} numberOfLines={1}>{ev.title}</Text>
          <TouchableOpacity style={s.msBtn} activeOpacity={0.8} onPress={() => setShiftEdit(ev.id, { on: true })}>
            <Text style={s.msBtnTxt}>{`${tr('Licz jako pracę')} · ${hrs(ev.hours)} h`}</Text>
          </TouchableOpacity>
        </View>
      ))}
    </>
  );
  const shiftListFor = (ym: string, where = 'ahead') => (!isOpen(ym, where) ? null : monthShifts.length === 0 ? (
    <View style={s.msList}>
      <Text style={s.note}>{monthOther.length
        ? 'W tym miesiącu brak zmian pasujących do koloru albo prefiksu pracy. Jeśli któreś z wydarzeń niżej to zmiana — dolicz je.'
        : 'W tym miesiącu w kalendarzu nie ma wydarzeń z godzinami. Appka czyta Kalendarz Google (główny) i kalendarze telefonu wybrane w Ustawieniach → Kalendarz.'}</Text>
      {otherList}
    </View>
  ) : (
    <View style={s.msList}>
                          <Text style={s.note}>Zmiany złapane z kalendarza. Stuknij zmianę, żeby jej nie liczyć albo zmienić godziny.</Text>
                          {monthShifts.map((sh) => {
                            const key = sh.leave ? `${sh.id}@${sh.date}` : sh.id, open = editShift === key;
                            const h = sh.leaveHours ?? sh.hours; // bezpłatny urlop ma 0 h do wypłaty
                            return (
                              <View key={key}>
                                <TouchableOpacity style={s.msRow} activeOpacity={0.7} onPress={() => { haptic.tap(); setEditShift(open ? null : key); }}>
                                  <Text style={[s.msDay, sh.off && s.msOff]}>{shiftDay(sh.date)}</Text>
                                  <Text style={[s.msTitle, sh.off && s.msOff]} numberOfLines={1}>{sh.title}</Text>
                                  <Text style={[s.msHours, sh.off && s.msOff, (sh.edited || sh.added) && !sh.off && s.msEdited]}>{sh.off ? 'nie liczę' : sh.leave ? `${sh.leave === 'paid' ? 'urlop' : 'bezpłatny'} ${hrs(h)} h` : `${hrs(sh.hours)} h`}</Text>
                                </TouchableOpacity>
                                {open && (
                                  <View style={s.msEdit}>
                                    <Text style={s.msEditInfo}>{sh.added ? `${tr('doliczona ręcznie')} · ` : ''}w kalendarzu {hrs(sh.baseHours)} h{sh.clock ? ` · ${clockText(sh.clock)}` : ''}</Text>
                                    <View style={s.msBtns}>
                                      {!sh.off && (
                                        <>
                                          <TouchableOpacity style={s.msBtn} onPress={() => setShiftEdit(key, { ...(sh.added ? { on: true } : {}), hours: Math.max(0.5, h - 0.5) })}><Text style={s.msBtnTxt}>−½ h</Text></TouchableOpacity>
                                          <TouchableOpacity style={s.msBtn} onPress={() => setShiftEdit(key, { ...(sh.added ? { on: true } : {}), hours: Math.min(24, h + 0.5) })}><Text style={s.msBtnTxt}>+½ h</Text></TouchableOpacity>
                                        </>
                                      )}
                                      <TouchableOpacity style={s.msBtn} onPress={() => setShiftEdit(key, sh.off || sh.added ? null : { off: true })}><Text style={s.msBtnTxt}>{sh.off ? 'Licz' : 'Nie licz'}</Text></TouchableOpacity>
                                      {sh.leave && sh.timed && !sh.off && (
                                        <TouchableOpacity style={s.msBtn} onPress={() => setShiftEdit(sh.id, { on: true })}><Text style={s.msBtnTxt}>To zmiana</Text></TouchableOpacity>
                                      )}
                                      {sh.edited && !sh.off && (
                                        <TouchableOpacity style={s.msBtn} onPress={() => setShiftEdit(key, sh.added ? { on: true } : null)}><Text style={s.msBtnTxt}>Jak w kalendarzu</Text></TouchableOpacity>
                                      )}
                                    </View>
                                  </View>
                                )}
                              </View>
                            );
                          })}
                          {otherList}
                        </View>
  ));
  const dayKey = isoOf(now); // nowy dzień (i rok) przy otwartym ekranie: „w 2027 roku” z sumą za 2026 (2026-12-29)
  // Urlop z kalendarza (2027-01-01): karta dopiero, gdy jest co pokazać.
  const leave = useMemo(() => (viewing && !viewing.leaveOff ? leaveYear(allEvents, viewing, dayKey) : null), [viewing, allEvents, dayKey]);
  const addLeave = () => { if (viewing?.workPrefix?.trim()) openNewAllDay(isoOf(new Date()), leaveExamples(viewing.workPrefix)[1]); else { haptic.tap(); setEditOpen(true); } }; // bez znaku w kalendarzu najpierw trzeba go wpisać
  const shifts = useMemo(() => (viewing && isCalendar ? upcomingShifts(viewing, allEvents, new Date(), 10) : []), [viewing, allEvents, isCalendar, dayKey]);
  const ahead = useMemo(() => (viewing && isCalendar ? workMonthsAhead(viewing, allEvents, progress?.rate ?? null, new Date(), WORK_MONTHS_AHEAD, fixedSalary(viewing, expenses)) : []), [viewing, allEvents, isCalendar, dayKey, progress?.rate, expenses]);
  // Miesiąc bez złapanych zmian, ale z innymi wydarzeniami z godzinami, też się otwiera (2026-12-20) — inaczej
  // „Licz jako pracę” było nieosiągalne właśnie wtedy, gdy nic nie łapie.
  const aheadOther = useMemo(() => (viewing && isCalendar ? ahead.map((m, i) => (m.shifts || m.leave || i > WORK_MONTHS_SHOWN ? 0 : otherTimedEventsInMonth(allEvents, viewing, m.month).length)) : []), [viewing, allEvents, isCalendar, ahead]);
  // Bieżący miesiąc jest w karcie głównej (stuknięcie godzin = jego zmiany); puste miesiące nie zajmują miejsca.
  const aheadNext = useMemo(() => ahead.map((m, i) => ({ m, other: aheadOther[i] ?? 0 })).slice(1).filter((x) => x.m.shifts || x.m.leave || x.other), [ahead, aheadOther]);
  const [allMonths, setAllMonths] = useState(false);
  const monthsMore = aheadNext.length - WORK_MONTHS_SHOWN;
  const planned = useMemo(() => aheadNext.reduce((a, { m }) => ({ hours: a.hours + m.hours, pay: a.pay + (m.pay ?? 0) }), { hours: 0, pay: 0 }), [aheadNext]);
  const payMonths = useMemo(() => (viewing ? computePayMonths(expenses, allEvents, viewing) : []), [viewing, expenses, allEvents]);
  const summary = useMemo(() => payMonthsSummary(payMonths), [payMonths]);
  const history = useMemo(() => (viewing ? workHistory(expenses, allEvents, viewing) : []), [viewing, expenses, allEvents, dayKey]);
  const yearEarned = useMemo(() => {
    const y = dayKey.slice(0, 4);
    return payMonths.reduce((sum, r) => sum + r.parts.reduce((a, x) => a + (x.date.startsWith(y) ? x.amount : 0), 0), 0); // po dacie wpłaty
  }, [payMonths, dayKey]);

  const toggleExcludeMonth = (month: string) => {
    if (!viewing) return;
    haptic.tap();
    const cur = new Set(viewing.excludedPayMonths ?? []);
    if (cur.has(month)) cur.delete(month); else cur.add(month);
    updateEmployer(viewing.id, { excludedPayMonths: [...cur] });
  };

  // Etat (2026-12-06, utils/etat.ts): wymiar miesiąca, zarobione do teraz, wypłaty po nadawcy.
  const etat = !!viewing && isEtat(viewing);
  const em = useMemo(() => (viewing && etat ? etatMonth(viewing, expenses, now) : null), [viewing, etat, expenses, now]);
  const hasIncome = useMemo(() => expenses.some((e) => e.type === 'income'), [expenses]);
  const allPays = useMemo(() => (viewing ? employerPaychecks(expenses, viewing) : []), [viewing, expenses]);
  const etatPays = useMemo(() => (etat ? allPays : []), [etat, allPays]);
  // Wypłaty w jednym układzie (2026-12-25): kwota po lewej, reszta (miesiąc, stawka, zmiany) po stuknięciu w PayMonthSheet.
  const [allPayRows, setAllPayRows] = useState(false);
  const payRows = useMemo(() => {
    if (etat) return etatPays.map((p) => ({ id: p.id as string | undefined, month: p.month, date: p.date, amount: p.amount, excluded: false,
      sub: [`${dmy(p.date).slice(0, 5)} · ${p.sender}`, (viewing?.deductions ?? []).filter((d) => activeIn(d, p.month)).map((d) => `${d.name} ${zl(d.amount)}`).join(', ')].filter(Boolean).join(' · potrącone: ') }));
    return payMonths.map((r) => ({ id: r.id, month: r.month, date: r.date, amount: r.amount, excluded: r.excluded,
      sub: [dmy(r.date).slice(0, 5), r.hours > 0 ? `${hrs(r.hours)} h` : '', r.hours > 0 ? `${zl(r.amount / r.hours)}/h` : '', r.excluded ? 'poza stawką' : ''].filter(Boolean).join(' · ') }));
  }, [etat, etatPays, payMonths, viewing?.deductions]);
  const hoursMode: 'etat' | 'calendar' | 'manual' = etat ? 'etat' : viewing?.workMode === 'manual' ? 'manual' : 'calendar';
  // Edytuj: chipy z tym, co powtarza się w kalendarzu (utils/workPrefixGuess.ts), dopóki prefiks nic nie łapie.
  const prefixChoices = useMemo(
    () => (editOpen && viewing && hoursMode === 'calendar' && caughtShiftsNear(allEvents, viewing) === 0 ? guessWorkPrefixes(allEvents, employers) : []),
    [editOpen, viewing, hoursMode, allEvents, employers],
  );
  const rateMode: 'pay' | 'fixed' | 'salary' = viewing?.rateMode === 'fixed' || viewing?.rateMode === 'salary' ? viewing.rateMode : 'pay';
  const setHoursMode = (k: 'etat' | 'calendar' | 'manual') => {
    if (!viewing) return;
    haptic.select();
    updateEmployer(viewing.id, k === 'etat' ? { payKind: 'etat' } : { payKind: 'hourly', workMode: k });
  };
  const sources = useMemo(() => detectPaySources(expenses, employers), [expenses, employers]);
  // Szablon wypłaty (2026-12-07): przelew od nadawcy = wypłata tej pracy. Dodanie dopisuje tag `wypłata` + prefiks
  // do wcześniejszych przelewów od niego (nowe z banku dostają go same w bankIngest/bankCommit), usunięcie zdejmuje.
  const [senderDraft, setSenderDraft] = useState('');
  const setSender = (key: string, on: boolean, first?: string) => {
    if (!viewing || !key) return;
    haptic.tap();
    const list = viewing.paySenders ?? [];
    useExpensesStore.getState().updateExpenses(templateTagPatches(expenses, viewing, key, on).map((p) => ({ id: p.id, patch: { tags: p.tags } })));
    updateEmployer(viewing.id, {
      paySenders: on ? [...new Set([...list, key])] : list.filter((x) => x !== key),
      ...(on && first && !viewing.startDate ? { startDate: startFromFirstPay(first) } : {}),
    });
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
  const [dedText, setDedText] = useState('');
  const [dedEdit, setDedEdit] = useState<string | null>(null); // potrącenie, któremu zmieniam kwotę
  const [dedNew, setDedNew] = useState('');
  // Liczby w ustawieniach (2026-12-25): klawiatura arkusza, zapis na bieżąco jak reszta tego formularza.
  const [rateText, setRateText] = useState('');
  const [hoursText, setHoursText] = useState('');
  const [startText, setStartText] = useState('');
  const [leaveText, setLeaveText] = useState('');
  useEffect(() => { if (editOpen && viewing) { setRateText(padText(viewing.hourlyRate, 2)); setHoursText(padText(viewing.hoursPerMonth, 0)); setStartText(padText(viewing.startSalary, 2)); setLeaveText(padText(viewing.leaveDays, 0)); setDedText(''); setDedEdit(null); } }, [editOpen, viewing?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = (cur: string, set: (t: string) => void, save: (n: number) => void) => (a: string | ((t: string) => string)) => { const t = typeof a === 'function' ? a(cur) : a; set(t); save(padValue(t) ?? 0); };
  const pad = usePadForm(editOpen, {
    rate: { label: 'Stawka za godzinę', unit: 'zł', text: rateText, set: live(rateText, setRateText, (n) => viewing && updateEmployer(viewing.id, { hourlyRate: n })), decimals: 2, maxInt: 4 },
    hours: { label: 'Godzin w miesiącu', unit: 'h', text: hoursText, set: live(hoursText, setHoursText, (n) => viewing && updateEmployer(viewing.id, { hoursPerMonth: n })), maxInt: 3 },
    start: { label: 'Pensja na rękę', unit: 'zł', text: startText, set: live(startText, setStartText, (n) => viewing && updateEmployer(viewing.id, { startSalary: n > 0 ? n : undefined })), decimals: 2, maxInt: 5 },
    leave: { label: 'Dni urlopu w roku', unit: 'dni', text: leaveText, set: live(leaveText, setLeaveText, (n) => viewing && updateEmployer(viewing.id, { leaveDays: n > 0 ? n : undefined })), maxInt: 2 },
    ded: { label: 'Potrącane co miesiąc', unit: 'zł', text: dedText, set: setDedText, decimals: 2, maxInt: 5 },
    dedNew: { label: 'Nowa kwota potrącenia', unit: 'zł', text: dedNew, set: setDedNew, decimals: 2, maxInt: 5 },
  });
  const numBox = (k: 'rate' | 'hours' | 'start' | 'leave' | 'ded' | 'dedNew', text: string, placeholder: string, unit: string, flex?: boolean) => (
    <TouchableOpacity style={[s.input, s.numBox, flex && { flex: 1 }, pad.active === k && s.numBoxOn]} activeOpacity={0.8} onPress={() => { haptic.select(); pad.open(k); }} accessibilityLabel={placeholder}>
      <Text style={[s.numBoxTxt, !text && { color: colors.text.muted }]} numberOfLines={1}>{text ? `${text} ${unit}` : placeholder}</Text>
    </TouchableOpacity>
  );
  // Pensja przed pierwszą wypłatą (2026-12-31, nowa osoba: etat bez historii nic nie pokazywał). Po pierwszym wpływie znika i liczą się wpływy.
  const startBox = () => (
    <>
      <Text style={s.fieldLabel}>Ile dostajesz na rękę</Text>
      {numBox('start', startText, 'zł miesięcznie, np. 5000', 'zł')}
      <Text style={s.stepHint}>Tylko do pierwszej wypłaty. Potem kwota idzie z przelewów.</Text>
    </>
  );
  // Zmiana kwoty (2026-12-27): od najbliższej wypłaty, poprzednie miesiące zostają ze starą.
  const saveDeduction = (id: string, amount: number) => {
    if (!viewing || !(amount > 0)) return;
    const before = viewing.deductions ?? [], empId = viewing.id;
    const next = changeDeduction(before, id, Math.round(amount * 100) / 100, curYm, useExpensesStore.getState().expenses, `d${Date.now().toString(36)}`);
    pad.close(); setDedEdit(null);
    if (next.list === before) { haptic.tap(); return; }
    haptic.success();
    updateEmployer(empId, { deductions: next.list });
    offerUndo(`Nowa kwota od wypłaty za ${monthName(next.from)}`, () => updateEmployer(empId, { deductions: before }));
  };
  const addDeduction = () => {
    const dedAmount = padValue(dedText) ?? 0;
    if (!viewing || !dedName.trim() || !(dedAmount > 0)) return;
    // To samo potrącenie jeszcze raz = zmiana kwoty, nie drugie obok.
    const same = (viewing.deductions ?? []).find((d) => !d.until && d.name.trim().toLowerCase() === dedName.trim().toLowerCase());
    if (same) { saveDeduction(same.id, dedAmount); setDedName(''); setDedText(''); return; }
    haptic.success();
    updateEmployer(viewing.id, { deductions: [...(viewing.deductions ?? []), { id: `d${Date.now().toString(36)}`, name: dedName.trim(), amount: Math.round(dedAmount * 100) / 100, since: curYm }] });
    setDedName(''); setDedText(''); pad.close();
  };
  // × (2026-12-22, user: „x nie działa — jak normalnie: raz czerwony, drugi raz usuwa”): wcześniej × przy potrąceniu
  // z historią tylko je kończyło (until), co wyglądało jak brak reakcji. Teraz 1. stuk = czerwony, 2. = usuwa całe
  // potrącenie (wygenerowane pary wydatek/przychód znikają przez payrollDiff) — z Cofnij.
  const [dedArmed, setDedArmed] = useState<string | null>(null);
  useEffect(() => { if (!dedArmed) return; const t = setTimeout(() => setDedArmed(null), 3000); return () => clearTimeout(t); }, [dedArmed]);
  const resumeDeduction = (id: string) => {
    if (!viewing) return;
    haptic.success();
    updateEmployer(viewing.id, { deductions: (viewing.deductions ?? []).map((d) => (d.id === id ? { ...d, until: null } : d)) });
  };
  const removeDeduction = (id: string) => {
    if (!viewing) return;
    if (dedArmed !== id) { haptic.tap(); setDedArmed(id); return; }
    haptic.success(); setDedArmed(null);
    const list = viewing.deductions ?? [], d = list.find((x) => x.id === id), empId = viewing.id;
    updateEmployer(empId, { deductions: list.filter((x) => x.id !== id) });
    offerUndo(`Usunięto: ${d?.name ?? ''}`, () => {
      const cur = useWorkStore.getState().employers.find((e) => e.id === empId);
      if (cur && d) updateEmployer(empId, { deductions: [...(cur.deductions ?? []), d] });
    });
  };
  const rate = progress?.rate ?? null;
  const fixedRate = viewing ? fixedHourlyRate(viewing) : null;
  // Stawka z tytułów zmian („… 31 ZŁ/H”, utils/workPrefixGuess.ts) — propozycja stałej stawki, gdy żadnej nie ma.
  const titleRateGuess = useMemo(() => (viewing && rate == null ? rateFromShiftTitles(allEvents, viewing) : null), [viewing, allEvents, rate]);
  const applyTitleRate = () => {
    if (!viewing || titleRateGuess == null) return;
    haptic.success();
    const id = viewing.id;
    const prev = { rateMode: viewing.rateMode, hourlyRate: viewing.hourlyRate };
    updateEmployer(id, { rateMode: 'fixed', hourlyRate: titleRateGuess });
    offerUndo(`${tr('Stała stawka: {0}').replace('{0}', `${money(titleRateGuess)} zł/h`)}`, () => updateEmployer(id, prev));
  };
  // Praca godzinowa bez liczonej następnej wypłaty ma ostatnią już jako główną liczbę.
  const lastPayInHero = !(etat && em) && !progress?.nextPay;
  // Liczby karty głównej, ten sam układ dla etatu i pracy godzinowej.
  const lastPay = allPays[0];
  const hero = etat && em
    ? {
      main: em.former ? money(allPays.reduce((a, p) => a + p.amount, 0)) : em.salary > 0 ? `≈${money(em.earned)}` : '—',
      mainSub: em.former ? 'zarobione łącznie' : em.salary > 0 ? `zarobione w ${MONTHS_LOC[Number(em.ym.slice(5, 7)) - 1]} z ${zl(em.salary)}${em.salarySource === 'umowa' ? ' (wpisane)' : ''}` : (hasIncome ? 'brak pensji — przypisz wypłatę' : 'brak pensji — wpisz kwotę'),
      rate: em.former ? null : em.rate,
      done: em.hoursDone as number | null, planned: em.former ? 0 : em.hoursTotal, hoursNote: `${em.daysDone} z ${em.daysTotal} dni roboczych`,
      next: em.nextPay ? `≈${money(em.nextPay.amount)}` : null,
      nextSub: em.nextPay ? `${em.nextPay.late ? 'spóźnia się' : 'następna wypłata'} ${dmy(em.nextPay.date).slice(0, 5)}` : '',
    }
    : {
      main: progress?.nextPay ? `≈${money(progress.nextPay.amount)}` : lastPay ? money(lastPay.amount) : '—',
      mainSub: progress?.nextPay ? `wypłata za ${monthName(progress.nextPay.month)}` : lastPay ? `ostatnia wypłata ${dmy(lastPay.date).slice(0, 5)}` : rate != null ? 'brak zmian w kalendarzu' : 'brak stawki',
      rate,
      done: progress?.hoursDone ?? null, planned: progress?.hoursPlanned ?? 0,
      hoursNote: progress?.hoursDone != null ? cap(monthName(curYm)) : 'w miesiącu',
      next: rate != null && (progress?.hoursDone ?? 0) > 0 ? `≈${money(progress!.hoursDone! * rate)}` : null, nextSub: 'zarobione do dziś',
    };
  const facts: { num: string; sub: string }[] = [
    ...(hero.next ? [{ num: hero.next, sub: hero.nextSub }] : []),
    ...(hero.rate != null ? [{ num: money(hero.rate), sub: fixedRate != null ? 'za godzinę · stała' : 'za godzinę' }] : []),
    ...(lastPay && !em?.former && !lastPayInHero ? [{ num: money(lastPay.amount), sub: `ostatnia wypłata ${dmy(lastPay.date).slice(0, 5)}` }] : []),
    ...(yearEarned > 0 ? [{ num: money(yearEarned), sub: `w ${new Date().getFullYear()} roku` }] : []),
  ];

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScreenHeader title="Praca" onBack={goBack} />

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
        <EmptyState icon={Briefcase} title="Brak pracy" text="Dodaj pracodawcę — appka policzy godziny, stawkę i wypłaty, a wypłatę z banku rozpozna po nadawcy."
          action={{ label: 'Dodaj pracodawcę', onPress: handleAddEmployer }} />
      ) : (
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          {/* Karta główna (2026-12-30, user: „bardziej wyróżnić ten kafelek główny i tam najważniejsze info, a dopiero na dole
              dalej”): jedna duża kwota i godziny z paskiem. Stawka, zarobione do dziś, rok i ostatnia wypłata są w karcie niżej. */}
          <View style={[s.card, s.hero]} ref={spot('work-hero')} collapsable={false}>
            <LinearGradient colors={HERO_GLOW} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
            <View style={s.heroHead}>
              <Text style={s.heroLab} numberOfLines={2}>{cap(tr(hero.mainSub))}</Text>
              <TouchableOpacity ref={spot('work-edit')} style={s.iconBtn} onPress={() => { haptic.tap(); setEditOpen(true); }} hitSlop={6} accessibilityLabel="Edytuj pracę">
                <Pencil size={15} color={colors.text.secondary} />
              </TouchableOpacity>
            </View>
            <FitText style={s.heroNum} minimumFontScale={0.6}>{hero.main}<Text style={s.heroCur}> zł</Text></FitText>
            {progress?.live ? (
              <View style={s.liveBox}>
                <View style={s.liveTop}>
                  <View style={s.liveBadge}><View style={s.liveDot} /><Text style={s.liveBadgeTxt}>W pracy</Text></View>
                  <Text style={s.liveEnd}>do {progress.live.end.toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' })}</Text>
                </View>
                <Text style={s.liveBig}>{hm(progress.live.doneH)}<Text style={s.liveOf}>  z {hrs(progress.live.hours)} h</Text></Text>
                <View style={s.liveTrack}><View style={[s.liveFill, { width: `${Math.min(100, (progress.live.doneH / progress.live.hours) * 100)}%` }]} /></View>
                <Text style={s.liveFoot}>
                  zostało {hm(Math.max(0, progress.live.hours - progress.live.doneH))}
                  {rate != null ? ` · ${money(progress.live.doneH * rate)} zł na tej zmianie` : ''}
                </Text>
              </View>
            ) : null}

            {em && !em.former && em.deducted > 0 && (
              <Text style={s.paySub}>
                + potrącane z pensji {zl(em.deducted)} ({(viewing.deductions ?? []).filter((d) => activeIn(d, em.ym)).map((d) => d.name).join(', ')}) · razem {zl(em.salary + em.deducted)}
              </Text>
            )}

            {hero.planned > 0 && (
              <TouchableOpacity style={s.hoursBlock} activeOpacity={0.7} disabled={!isCalendar} onPress={() => toggleMonth(curYm, 'hero')} accessibilityLabel="Zmiany w tym miesiącu">
                <View style={s.hoursLine}>
                  <Text style={s.hoursNum}>{hero.done != null ? `${hrs(hero.done)} / ${hrs(hero.planned)} h` : `${hrs(hero.planned)} h`}</Text>
                  <Text style={s.hoursText} numberOfLines={1}>{hero.hoursNote}</Text>
                  {isCalendar ? (isOpen(curYm, 'hero') ? <ChevronUp size={15} color={colors.text.muted} /> : <ChevronDown size={15} color={colors.text.muted} />) : null}
                </View>
                {hero.done != null && <View style={s.track}><View style={[s.fill, { width: `${Math.min(100, (hero.done / hero.planned) * 100)}%` }]} /></View>}
              </TouchableOpacity>
            )}
            {!etat && shiftListFor(curYm, 'hero')}
            {!etat && prefixHint && prefixHintBox(prefixHint)}

            {!etat && rate == null && titleRateGuess != null && !prefixHint && (
              <View style={s.guess}>
                <Text style={s.guessTxt}>{`W tytułach zmian jest stawka ${money(titleRateGuess)} zł/h. Liczyć zarobek według niej?`}</Text>
                <View style={s.guessBtns}>
                  <TouchableOpacity style={s.guessBtn} activeOpacity={0.8} onPress={applyTitleRate}>
                    <Text style={s.guessBtnTxt}>{`Ustaw ${money(titleRateGuess)} zł/h`}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            {!etat && rate == null && titleRateGuess == null && (
              <TouchableOpacity style={s.hint} activeOpacity={0.7} onPress={() => { haptic.tap(); setEditOpen(true); }}>
                <Text style={s.hintTxt}>Brak stawki — wskaż wypłatę albo wpisz stawkę, a policzę zarobek na żywo</Text>
                <ChevronRight size={14} color={colors.text.muted} />
              </TouchableOpacity>
            )}
          </View>

          {/* Szczegóły pracy: liczby drugiego planu, które wcześniej tłoczyły się w karcie głównej. */}
          <View style={s.card}>
            <Text style={s.heroName} numberOfLines={1}>{viewing.name}</Text>
            <Text style={s.heroSub} numberOfLines={1}>
              {etat && em ? `${em.former ? 'była praca' : viewing.id === activeEmployerId ? 'etat · w Finansach' : 'etat'}${viewing.startDate ? ` · ${em.former && viewing.endDate ? `${dmy(viewing.startDate)} – ${dmy(viewing.endDate)}` : `od ${dmy(viewing.startDate)}`}` : ''}${(viewing.etatFraction ?? 1) !== 1 ? ` · ${FRACTIONS.find(([f]) => f === viewing.etatFraction)?.[1] ?? ''} etatu` : ''}`
                : `${viewing.id === activeEmployerId ? 'w Finansach' : 'poza Finansami'}${isCalendar ? ` · z kalendarza${viewing.workPrefix ? ` ${viewing.workPrefix}` : ''}` : ' · ręcznie'}${viewing.hidden ? ' · ukryty' : ''}`}
            </Text>
            {facts.length > 0 && (
              <View style={s.facts}>
                {facts.map((f) => (
                  <View key={f.sub} style={s.fact}>
                    <FitText style={s.factNum} minimumFontScale={0.6}>{f.num}<Text style={s.cornerCur}> zł</Text></FitText>
                    <Text style={s.cornerSub} numberOfLines={2}>{f.sub}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Najbliższe zmiany */}
          {shifts.length > 0 && (
            <View style={s.card} ref={spot('work-shifts')} collapsable={false}>
              <Text style={s.label}>Najbliższe zmiany</Text>
              {(allShifts ? shifts : shifts.slice(0, 3)).map((sh) => (
                <View key={sh.id} style={s.row}>
                  <Text style={s.rowMain}>{shiftDay(sh.date)}</Text>
                  <Text style={s.rowMid}>{sh.startTime && sh.endTime ? `${sh.startTime}–${sh.endTime}` : ''} · {hrs(sh.hours)} h{sh.clock ? ` · ${clockText(sh.clock)}` : ''}</Text>
                  {rate != null && <Text style={s.rowRight}>≈{zl(sh.hours * rate)}</Text>}
                </View>
              ))}
              {shifts.length > 3 && (
                <TouchableOpacity onPress={() => { haptic.tap(); setAllShifts((v) => !v); }} activeOpacity={0.7} style={s.moreBtn}>
                  <Text style={s.moreTxt}>{allShifts ? 'Pokaż mniej' : `Pokaż więcej (${shifts.length - 3})`}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Kolejne miesiące (2026-12-15): godziny i prognoza z kalendarza — o ile zmiany już są wpisane. */}
          {aheadNext.length > 0 && (
            <View style={s.card}>
              <Text style={s.label}>Kolejne miesiące</Text>
              {(allMonths ? aheadNext : aheadNext.slice(0, WORK_MONTHS_SHOWN)).map(({ m, other }) => (
                <Fragment key={m.month}>
                  <TouchableOpacity
                    style={s.row}
                    activeOpacity={0.7}
                    disabled={!m.shifts && !m.leave && !other && !isOpen(m.month)}
                    onPress={() => toggleMonth(m.month)}
                  >
                    <Text style={s.rowMain}>{cap(monthName(m.month))}</Text>
                    {m.shifts || m.leave ? <FitText style={s.rowMid} minimumFontScale={0.85}>{[`${hrs(m.hours)} h`, m.shifts ? `${m.shifts} ${shiftWord(m.shifts)}` : '', m.leave ? `urlop ${m.leave}` : ''].filter(Boolean).join(' · ')}</FitText> : <Text style={s.rowMid}>{`nic nie pasuje · inne z godzinami: ${other}`}</Text>}
                    {m.pay != null && <Text style={s.rowRight}>≈{zl(m.pay)}</Text>}
                    {m.shifts || m.leave || other ? (isOpen(m.month) ? <ChevronUp size={15} color={colors.text.muted} /> : <ChevronDown size={15} color={colors.text.muted} />) : null}
                  </TouchableOpacity>
                  {shiftListFor(m.month)}
                </Fragment>
              ))}
              {allMonths && monthsMore > 0 && (
                <View style={s.row}>
                  <Text style={s.rowMain}>Razem</Text>
                  <Text style={s.rowMid}>{`${hrs(planned.hours)} h`}</Text>
                  {planned.pay > 0 && <Text style={s.rowRight}>≈{zl(planned.pay)}</Text>}
                </View>
              )}
              {monthsMore > 0 && (
                <TouchableOpacity onPress={() => { haptic.tap(); setAllMonths((v) => !v); }} activeOpacity={0.7} style={s.moreBtn}>
                  <Text style={s.moreTxt}>{allMonths ? 'Pokaż mniej' : `Pokaż więcej miesięcy (${monthsMore})`}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {leave && (leave.periods.length > 0 || !!viewing.leaveDays) && !viewing.endDate && (
            <LeaveCard key={viewing.id} year={dayKey.slice(0, 4)} data={leave} limit={viewing.leaveDays} today={dayKey} onAdd={addLeave} />
          )}

          <WorkHistoryCard rows={history} showShifts={isCalendar} openMonth={openMonth?.startsWith('hist:') ? openYm : null} onToggleShifts={(ym) => toggleMonth(ym, 'hist')} renderShifts={(ym) => shiftListFor(ym, 'hist')} />

          {/* Historia wypłat */}
          <View style={s.card}>
            <Text style={s.label}>Wypłaty</Text>
            {payRows.length === 0 ? (
              <Text style={s.note}>{'Brak wypłat tej pracy — wskaż w Edytuj, kto przelewa wypłatę.'}</Text>
            ) : (allPayRows ? payRows : payRows.slice(0, 6)).map((row) => (
              <Fragment key={row.id ?? row.month}>
                <TouchableOpacity style={[s.row, row.excluded && { opacity: 0.45 }]} disabled={!row.id} activeOpacity={0.7} accessibilityLabel={`Wypłata za ${monthName(row.month)}`}
                  onPress={() => { haptic.tap(); setPayPick({ id: row.id!, date: row.date, amount: row.amount, month: row.month }); }}>
                  <AmountCol text={money(row.amount)} flow="in" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.rowMain} numberOfLines={1}>{cap(monthName(row.month))} {row.month.slice(0, 4)}</Text>
                    <Text style={s.rowSub} numberOfLines={2}>{row.sub}</Text>
                  </View>
                  <ChevronRight size={15} color={colors.text.muted} />
                </TouchableOpacity>
                {isCalendar && shiftListFor(row.month, 'pay')}
              </Fragment>
            ))}
            {payRows.length > 6 && (
              <TouchableOpacity onPress={() => { haptic.tap(); setAllPayRows((v) => !v); }} activeOpacity={0.7} style={s.moreBtn}>
                <Text style={s.moreTxt}>{allPayRows ? 'Pokaż mniej' : `Pokaż więcej (${payRows.length - 6})`}</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      {/* Ustawienia pracy (2026-12-07, user: "formularz okropny, nie wiem co i jak, jak to się liczy — wypłata
          z wpływu z Finansów, godziny z kalendarza albo ręcznie, brutto/netto wywalamy"). Cztery kroki z jedną
          linijką wyjaśnienia każdy; bez umowy, nadpisań, koloru i "liczony w sumach". */}
      {/* Nowa praca (2026-12-20, audyt UX): fokus na nazwie z zaznaczonym „Pracodawca” — pisanie od razu zastępuje. */}
      <PayMonthSheet pay={payPick} employer={viewing ?? null} onClose={() => setPayPick(null)}
        counted={etat || !payPick ? undefined : !(viewing?.excludedPayMonths ?? []).includes(payPick.month)} onCounted={() => payPick && toggleExcludeMonth(payPick.month)}
        onShifts={isCalendar ? () => { const ym = payPick?.month; setPayPick(null); if (ym) toggleMonth(ym, 'pay'); } : undefined} shiftsOpen={!!payPick && isOpen(payPick.month, 'pay')} />
      <AppBottomSheet visible={editOpen && !!viewing} onClose={closeEdit} initialFocusRef={draftId && viewing?.id === draftId ? nameRef : undefined}
        footer={pad.bar ? (dedEdit && pad.active === 'dedNew'
        ? <PadFooter pad={pad} valid={(padValue(dedNew) ?? 0) > 0} miss="Wpisz kwotę" onCancel={() => { pad.close(); setDedEdit(null); }} onSave={() => saveDeduction(dedEdit, padValue(dedNew) ?? 0)} />
        : <PadFooter pad={pad} />) : undefined}>
        {viewing && (
          <>
            <Text style={s.sheetTitle}>Ustawienia pracy</Text>
            <DraftInput key={viewing.id} ref={nameRef} selectTextOnFocus={DEFAULT_EMPLOYER_NAME.test(viewing.name)} value={viewing.name} onCommit={(t) => updateEmployer(viewing.id, { name: t })} style={[s.input, { marginTop: 0 }]} placeholder="Nazwa pracy, np. Sklep, Biuro, Magazyn" placeholderTextColor={colors.text.muted} />

            {/* 1. Wypłata */}
            <View style={[s.step, s.spaced]}>
              <Text style={s.stepTitle}>1 · Wypłata</Text>
              {etat && !allPays.length && startBox()}
              <Text style={s.stepHint}>Appka znajdzie wypłatę po nadawcy przelewu albo po znaku w jego tytule.</Text>
              <Text style={s.fieldLabel}>Kto przelewa wypłatę</Text>
              <View style={s.chipRow}>
                {(viewing.paySenders ?? []).map((k) => (
                  <TouchableOpacity key={k} style={[s.chip, s.chipOn]} activeOpacity={0.8} onPress={() => setSender(k, false)} accessibilityLabel={`Usuń szablon ${k}`}>
                    <Text style={[s.chipTxt, s.chipTxtOn]} numberOfLines={1}>{k.toUpperCase()}</Text>
                    <X size={12} color={colors.bg.primary} />
                  </TouchableOpacity>
                ))}
                {sources.slice(0, 4).map((src) => (
                  <TouchableOpacity key={src.key} style={s.chip} activeOpacity={0.8} onPress={() => setSender(src.key, true, src.first)}>
                    <Text style={s.chipTxt} numberOfLines={1}>+ {src.label} ({src.count}×)</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={[s.twoCol, { alignItems: 'center' }]}>
                <TextInput value={senderDraft} onChangeText={setSenderDraft} onBlur={() => { const k = senderKey({ note: senderDraft }); if (k) { setSender(k, true); setSenderDraft(''); } }} style={[s.input, { flex: 1 }]} placeholder="nadawca przelewu" placeholderTextColor={colors.text.muted} autoCapitalize="characters" />
                <TouchableOpacity style={[s.addMini, !senderKey({ note: senderDraft }) && { opacity: 0.4 }]} disabled={!senderKey({ note: senderDraft })} accessibilityLabel="Dodaj szablon wypłaty"
                  onPress={() => { setSender(senderKey({ note: senderDraft }), true); setSenderDraft(''); }}>
                  <Plus size={16} color={colors.bg.primary} />
                </TouchableOpacity>
              </View>
              <Text style={s.fieldLabel}>Znak w kalendarzu i tytule przelewu</Text>
              <DraftInput key={`${viewing.id}p`} value={viewing.workPrefix ?? ''} onCommit={(t) => updateEmployer(viewing.id, { workPrefix: t })} style={s.input} placeholder="np. [PRACA]" placeholderTextColor={colors.text.muted} autoCapitalize="characters" />
              <Text style={[s.status, !allPays.length && { color: hasIncome ? colors.accent.orange : colors.text.muted }]}>
                {allPays.length
                  ? `Znalezione: ${allPays.length} ${allPays.length === 1 ? 'wypłata' : allPays.length < 5 ? 'wypłaty' : 'wypłat'} · ostatnia ${zl(allPays[0].amount)} (${dmy(allPays[0].date).slice(0, 5)})`
                  : hasIncome ? 'Jeszcze żadnej wypłaty — wskaż nadawcę albo znak.' : 'Jeszcze żadnej wypłaty. Nadawcę możesz wskazać, gdy przyjdzie przelew.'}
              </Text>
            </View>

            {/* 2. Godziny */}
            <View style={[s.step, s.spaced]}>
              <Text style={s.stepTitle}>{etat ? '2 · Godziny' : '2 · Godziny i stawka'}</Text>
              <View style={s.chipRow}>
                {([['etat', 'Etat'], ['calendar', 'Z kalendarza'], ['manual', 'Ręcznie']] as const).map(([k, l]) => (
                  <TouchableOpacity key={k} style={[s.chip, hoursMode === k && s.chipOn]} activeOpacity={0.8} onPress={() => setHoursMode(k)}>
                    <Text style={[s.chipTxt, hoursMode === k && s.chipTxtOn]}>{l}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {hoursMode === 'etat' && (
                <>
                  <Text style={s.stepHint}>Dni robocze bez świąt. W tym miesiącu: {hrs(em?.hoursTotal ?? 0)} h.</Text>
                  <View style={s.chipRow}>
                    {FRACTIONS.map(([f, l]) => (
                      <TouchableOpacity key={f} style={[s.chip, (viewing.etatFraction ?? 1) === f && s.chipOn]} activeOpacity={0.8}
                        onPress={() => { haptic.select(); updateEmployer(viewing.id, { etatFraction: f === 1 ? undefined : f }); }}>
                        <Text style={[s.chipTxt, (viewing.etatFraction ?? 1) === f && s.chipTxtOn]}>{l} · {8 * f} h/dzień</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}
              {hoursMode === 'calendar' && (
                <Text style={[s.stepHint, !viewing.workPrefix?.trim() && { color: colors.accent.orange }]}>
                  {viewing.workPrefix?.trim()
                    ? `Wydarzenia „${viewing.workPrefix.trim()} 8:00-16:00”. W tym miesiącu: ${hrs(progress?.hoursPlanned ?? 0)} h.`
                    : prefixChoices.length ? 'Wpisz prefiks wyżej albo stuknij, co powtarza się w kalendarzu:' : 'Wpisz prefiks wyżej — po nim rozpoznam zmiany w kalendarzu.'}
                </Text>
              )}
              {hoursMode === 'calendar' && prefixChoices.length > 0 && (
                <View style={s.chipRow}>
                  {prefixChoices.map((g) => (
                    <TouchableOpacity key={g.prefix} style={s.chip} activeOpacity={0.8} onPress={() => { haptic.select(); updateEmployer(viewing.id, { workPrefix: g.prefix }); }}>
                      <Text style={s.chipTxt} numberOfLines={1}>{`+ ${g.prefix} (${g.count}×)`}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              {hoursMode === 'manual' && (
                <>
                  {numBox('hours', hoursText, 'godzin w miesiącu, np. 120', 'h')}
                </>
              )}
              {/* Stawka (2026-12-19, user: „żeby mógł wpisać stawkę na godzinę albo liczona automatycznie z wypłat”) —
                  Employer.rateMode/hourlyRate, utils/workRate.ts fixedHourlyRate. Etat ma pensję, bez tego wyboru. */}
              {hoursMode !== 'etat' && (
                <>
                  <Text style={s.fieldLabel}>Stawka</Text>
                  <View style={s.chipRow}>
                    {([['pay', 'Z wypłat'], ['fixed', 'Stała zł/h'], ['salary', 'Stała pensja']] as const).map(([k, l]) => (
                      <TouchableOpacity key={k} style={[s.chip, rateMode === k && s.chipOn]} activeOpacity={0.8}
                        onPress={() => { haptic.select(); updateEmployer(viewing.id, { rateMode: k }); }}>
                        <Text style={[s.chipTxt, rateMode === k && s.chipTxtOn]}>{l}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {rateMode === 'fixed' ? (
                    <>
                      {numBox('rate', rateText, 'na rękę za godzinę, np. 25', 'zł')}
                      <Text style={s.stepHint}>{`Zarobek = godziny × ta stawka.${summary.avgRate != null ? ` Z wypłat wychodzi ${money(summary.avgRate)} zł/h.` : ''}`}</Text>
                    </>
                  ) : rateMode === 'salary' ? (
                    <>{!allPays.length && startBox()}
                    <Text style={s.stepHint}>{`Co miesiąc ta sama wypłata, niezależnie od godzin${fixedSalary(viewing, expenses) != null ? ` (${zl(fixedSalary(viewing, expenses)!)})` : ' (jeszcze żadnej)'}.`}</Text></>
                  ) : (
                    <Text style={s.stepHint}>{`Wypłaty ÷ godziny.${summary.avgRate != null ? ` Teraz ${money(summary.avgRate)} zł/h.` : ''}`}</Text>
                  )}
                </>
              )}
            </View>

            {/* 3. Urlop (2027-01-01, utils/workLeave.ts) */}
            {!viewing.leaveOff && (
              <View style={[s.step, s.spaced]}>
                <Text style={s.stepTitle}>3 · Urlop</Text>
                <Text style={s.stepHint}>{viewing.workPrefix?.trim()
                  ? `Wpisz w kalendarzu „${leaveExamples(viewing.workPrefix)[0]}” albo „${leaveExamples(viewing.workPrefix)[1]}”. Część dnia: „${leaveExamples(viewing.workPrefix)[1]} 4h”.`
                  : 'Wpisz najpierw znak pracy wyżej. Po nim rozpoznam urlop w kalendarzu.'}</Text>
                {hoursMode === 'calendar' && rateMode !== 'salary' && (
                  <View style={s.chipRow}>
                    {([[true, 'Płatny'], [false, 'Bezpłatny']] as const).map(([k, l]) => (
                      <TouchableOpacity key={l} style={[s.chip, (viewing.leavePaid !== false) === k && s.chipOn]} activeOpacity={0.8} onPress={() => { haptic.select(); updateEmployer(viewing.id, { leavePaid: k ? undefined : false }); }}>
                        <Text style={[s.chipTxt, (viewing.leavePaid !== false) === k && s.chipTxtOn]}>{l}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                <Text style={s.fieldLabel}>Dni w roku (nie musisz wpisywać)</Text>
                {numBox('leave', leaveText, 'np. 20', 'dni')}
                {!!viewing.workPrefix?.trim() && (
                  <TouchableOpacity style={[s.chip, { alignSelf: 'flex-start', marginTop: spacing[2] }]} activeOpacity={0.8} onPress={() => { haptic.tap(); closeEdit(); addLeave(); }}>
                    <Plus size={13} color={colors.text.secondary} />
                    <Text style={s.chipTxt}>Dodaj urlop do kalendarza</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* Okres i potrącenia pod „Więcej opcji” (2026-12-14, uproszczenie formularza) — rozwinięte, gdy coś ustawione. */}
            <MoreToggle open={moreOpen || !!viewing.endDate || !!viewing.deductions?.length} onToggle={() => setMoreOpen((o) => !o)} hint="okres pracy, potrącenia (np. LuxMed)" />
            {(moreOpen || !!viewing.endDate || !!viewing.deductions?.length) && (<>
            {/* 3. Okres */}
            <View style={[s.step, s.spaced]}>
              <Text style={s.stepTitle}>4 · Okres pracy</Text>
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
              <Text style={s.stepHint}>Data „do” = była praca. Wypłaty spoza okresu się nie liczą.</Text>
            </View>

            {/* 4. Potrącenia (utils/payroll.ts) */}
            <View style={[s.step, s.spaced]}>
              <Text style={s.stepTitle}>5 · Potrącenia z wypłaty</Text>
              <Text style={s.stepHint}>Np. LuxMed, już odjęty z wypłaty. Nie zmienia salda, widać go w Stałych jako koszt. Stuknij kwotę, żeby ją zmienić od najbliższej wypłaty.</Text>
              {(viewing.deductions ?? []).map((d) => (
                <View key={d.id} style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowMain} numberOfLines={1}>{d.name}</Text>
                    <Text style={s.rowSub}>od wypłaty za {monthName(d.since)} {d.since.slice(0, 4)}{d.until ? ` do ${monthName(d.until)} ${d.until.slice(0, 4)}` : ''}</Text>
                    {/* Zakończone (dawny × kończył zamiast usuwać) — wznowienie bez dodawania od nowa (2026-12-23) */}
                    {d.until && !(viewing.deductions ?? []).some((x) => !x.until && x.name === d.name) && (
                      <TouchableOpacity style={[s.chip, { alignSelf: 'flex-start', marginTop: 6 }]} activeOpacity={0.8} onPress={() => resumeDeduction(d.id)}>
                        <Text style={s.chipTxt}>Wznów</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {dedEdit === d.id ? (
                    <>
                      {numBox('dedNew', dedNew, 'zł / mies.', 'zł')}
                      <TouchableOpacity style={[s.addMini, !((padValue(dedNew) ?? 0) > 0) && { opacity: 0.4 }]} disabled={!((padValue(dedNew) ?? 0) > 0)} onPress={() => saveDeduction(d.id, padValue(dedNew) ?? 0)} accessibilityLabel="Zapisz nową kwotę">
                        <Check size={16} color={colors.bg.primary} />
                      </TouchableOpacity>
                    </>
                  ) : d.until ? <Text style={s.rowRight}>{zl(d.amount)} / mies.</Text> : (
                    <TouchableOpacity style={s.chip} activeOpacity={0.8} onPress={() => { haptic.tap(); setDedNew(padText(d.amount, 2)); setDedEdit(d.id); pad.open('dedNew'); }} accessibilityLabel={`Zmień kwotę ${d.name}`}>
                      <Text style={s.chipTxt}>{zl(d.amount)}</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={[s.miniBtn, dedArmed === d.id && { backgroundColor: colors.accent.red }]} hitSlop={6}
                    accessibilityLabel={dedArmed === d.id ? `Stuknij ponownie, by usunąć ${d.name}` : `Usuń ${d.name}`} onPress={() => removeDeduction(d.id)}>
                    {dedArmed === d.id ? <Trash2 size={13} color="#fff" /> : <X size={13} color={colors.text.muted} />}
                  </TouchableOpacity>
                </View>
              ))}
              <View style={[s.twoCol, { alignItems: 'center' }]}>
                <TextInput value={dedName} onChangeText={setDedName} style={[s.input, { flex: 1.4 }]} placeholder="nazwa" placeholderTextColor={colors.text.muted} />
                {numBox('ded', dedText, 'zł / mies.', 'zł', true)}
                <TouchableOpacity style={[s.addMini, !(dedName.trim() && (padValue(dedText) ?? 0) > 0) && { opacity: 0.4 }]} disabled={!(dedName.trim() && (padValue(dedText) ?? 0) > 0)} onPress={addDeduction} accessibilityLabel="Dodaj potrącenie">
                  <Plus size={16} color={colors.bg.primary} />
                </TouchableOpacity>
              </View>
            </View>

            </>)}

            <View style={[s.chipRow, s.spaced]}>
              <TouchableOpacity style={[s.chip, s.chipSheet, viewing.id === activeEmployerId && s.chipOn]} onPress={() => { haptic.success(); setActiveEmployer(viewing.id); }} activeOpacity={0.8} disabled={viewing.id === activeEmployerId}>
                <CheckCircle2 size={13} color={viewing.id === activeEmployerId ? colors.bg.primary : colors.text.secondary} />
                <Text style={[s.chipTxt, viewing.id === activeEmployerId && s.chipTxtOn]}>{viewing.id === activeEmployerId ? 'Pokazywana w Finansach' : 'Pokazuj w Finansach'}</Text>
              </TouchableOpacity>
              {viewing.hidden && (
                <TouchableOpacity style={[s.chip, s.chipSheet]} onPress={() => { haptic.tap(); toggleEmployerHidden(viewing.id); }} activeOpacity={0.8}>
                  <Text style={s.chipTxt}>ukryta w sumach · pokaż</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Usunąć można tylko pracę bez wypłat. */}
            {allPays.length === 0 && (
              <TouchableOpacity style={[s.deleteBtn, s.spaced]} onPress={deleteViewing} activeOpacity={0.8}>
                <Trash2 size={14} color={colors.accent.redTxt} />
                <Text style={s.deleteTxt}>Usuń pracę</Text>
              </TouchableOpacity>
            )}
            {allPays.length > 0 && !viewing.endDate && (
              <View style={[s.spaced, { gap: spacing[2], alignItems: 'flex-start' }]}>
                <Text style={[s.stepHint, { marginTop: 0 }]}>Praca z wypłatami zostaje w historii. Gdy już tu nie pracujesz, wpisz datę końca.</Text>
                <TouchableOpacity style={[s.chip, s.chipSheet]} onPress={() => pickDate('endDate')} activeOpacity={0.8}>
                  <CalendarDays size={13} color={colors.text.secondary} />
                  <Text style={s.chipTxt}>Zakończ pracę</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </AppBottomSheet>
    </SafeAreaView>
  );
}

const DEFAULT_EMPLOYER_NAME = /^Pracodawca( \d+)?$/;

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },

  empRow: { paddingHorizontal: spacing[4], gap: spacing[2], paddingBottom: spacing[2] },
  // Stała wysokość + tekst bez dopełnienia fontu (Android) = równe pigułki (2026-11-14).
  empChip: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 32, paddingHorizontal: 14, maxWidth: 200,
    borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.ui.in,
  },
  empChipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  empChipHidden: { opacity: 0.5 },
  empChipLabel: { flexShrink: 1, fontSize: 12, lineHeight: 15, fontFamily: 'Inter_700Bold', color: c.text.secondary, includeFontPadding: false, textAlignVertical: 'center' },
  empDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.accent.green },
  empDotOn: { backgroundColor: c.bg.primary },
  empAdd: { paddingHorizontal: 10, backgroundColor: 'transparent', borderStyle: 'dashed' },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: radius.md, borderWidth: 1, borderColor: c.accent.red + '55' },
  deleteTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.accent.redTxt },
  empChipLabelOn: { color: c.bg.primary },


  scroll: { padding: spacing[4], paddingTop: spacing[2] },
  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, padding: spacing[4], marginBottom: spacing[3] },

  heroHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  hero: { overflow: 'hidden', backgroundColor: c.ui.in, padding: spacing[5], borderRadius: radius.xl },
  heroLab: { flex: 1, fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  heroNum: { fontSize: 46, fontFamily: 'Inter_900Black', color: c.text.bright, letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
  heroCur: { fontSize: 18, fontFamily: 'Inter_700Bold', color: c.text.secondary, letterSpacing: 0 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[3] },
  fact: { flexGrow: 1, flexBasis: '45%', minWidth: 0, backgroundColor: c.ui.in, borderRadius: radius.md, padding: spacing[3] },
  factNum: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  heroName: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary },
  heroSub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
  paySub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
  cornerCur: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted, letterSpacing: 0 },
  cornerSub: { fontSize: 12, lineHeight: 15, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 1 },
  hoursBlock: { marginTop: spacing[4], gap: 8 },
  hoursLine: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  hoursNum: { flex: 1, fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'] },
  numBox: { justifyContent: 'center', minHeight: 42 },
  numBoxOn: { borderColor: c.ui.dim, backgroundColor: c.ui.in2 },
  numBoxTxt: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  track: { height: 10, borderRadius: 5, backgroundColor: c.bg.primary, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: c.text.bright },
  hoursText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.accent.green },
  liveBox: { marginTop: spacing[4], padding: spacing[3], borderRadius: radius.md, backgroundColor: c.accent.green + '14', borderWidth: 1, borderColor: c.accent.green + '40', gap: 6 },
  liveTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveBadgeTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.green, textTransform: 'uppercase', letterSpacing: 0.6 },
  liveEnd: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, fontVariant: ['tabular-nums'] },
  liveBig: { fontSize: 30, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  liveOf: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.muted, letterSpacing: 0 },
  liveTrack: { height: 6, borderRadius: 3, backgroundColor: c.accent.green + '26', overflow: 'hidden' },
  liveFill: { height: 6, borderRadius: 3, backgroundColor: c.accent.green },
  liveFoot: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.secondary },
  hint: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[3] },
  guess: { marginTop: spacing[3], padding: spacing[3], borderRadius: radius.lg, backgroundColor: c.ui.in },
  guessTxt: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_500Medium', color: c.text.secondary },
  guessBtns: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[2] },
  guessBtn: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: radius.md, backgroundColor: c.text.primary },
  guessBtnTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.bg.primary },
  guessNo: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in2 },
  hintTxt: { flex: 1, fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, lineHeight: 16 },

  label: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  note: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2], lineHeight: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], borderTopWidth: 1, borderTopColor: c.ui.line, minHeight: 34, paddingTop: spacing[2], marginTop: spacing[2] },
  rowMain: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  moreBtn: { minHeight: 40, marginTop: spacing[2], alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in },
  moreTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  msList: { marginTop: spacing[2], gap: 2 },
  msRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingVertical: 7 },
  msDay: { width: 64, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
  msTitle: { flex: 1, fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  msHours: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  msOff: { color: c.text.muted, textDecorationLine: 'line-through' },
  msEdited: { color: c.accent.orange },
  msEdit: { paddingBottom: spacing[2], gap: 6 },
  msEditInfo: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  msOtherHead: { marginTop: spacing[2] },
  msBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  msBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.md, backgroundColor: c.ui.in },
  msBtnTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
  rowMid: { flex: 1, fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  rowRight: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  rowSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 2 },
  miniBtn: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: c.ui.in },

  sheetTitle: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, marginBottom: spacing[3] },
  spaced: { marginTop: spacing[3] },
  twoCol: { flexDirection: 'row', gap: spacing[2] },
  iconBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in },
  addMini: { width: 40, height: 40, marginTop: spacing[2], borderRadius: radius.md, backgroundColor: c.text.bright, alignItems: 'center', justifyContent: 'center' },
  step: { backgroundColor: c.ui.in, borderRadius: radius.lg, padding: spacing[3] },
  stepTitle: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.bright },
  stepHint: { fontSize: 12, lineHeight: 16, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 4 },
  fieldLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[3] },
  status: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.green, marginTop: spacing[2] },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%', minHeight: 34, paddingHorizontal: spacing[3], paddingVertical: 6, borderRadius: radius.full, backgroundColor: c.ui.in2 }, // w karcie kroku (c.ui.in)
  chipSheet: { backgroundColor: c.ui.in }, // na tle arkusza
  chipOn: { backgroundColor: c.text.bright },
  chipTxt: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary },
  input: {minWidth: 0, 
    marginTop: spacing[2], borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md,
    paddingHorizontal: spacing[3], paddingVertical: spacing[2], fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary,
  },
}));

export { ErrorBoundary } from '@/components/ScreenError';
