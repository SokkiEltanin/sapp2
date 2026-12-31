import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import NumPad from '@/components/design/NumPad';
import { focusPad } from '@/components/design/systemPad';
import PadField from '@/components/design/PadField';
import { openPicker } from '@/services/picker';
import { Fuel, Check, Trash2, ChevronDown, ChevronRight, CalendarDays, Link2 } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { CancelButton } from '@/components/design/FormFooter';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { deleteFuelLogEntry, logFuelFillUp, logFuelForExistingExpense, updateFuelLogEntry } from '@/services/vehicleFuelLog';
import { fillDoubt, fuelSegments, findLinkableExpense, linkedVehicleExpenseIds, unlinkedFuelExpenses, mainCarId } from '@/utils/vehicleMatch';
import { FUEL_TYPE_LABEL, vehicleUsesFuel, type FuelLog, type FuelType, type Vehicle } from '@/types/vehicles';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useExpensesStore } from '@/store/expensesStore';
import { receiptFuel } from '@/utils/receiptFuel';
import { toDash, toTotal } from '@/utils/odoSwap';
import { oddConsumption, dashAt, lastDash, odometerBounds, odometerJump, odometerProblem, padPress, padText, padValue, resolveOdometer, type PadKey } from '@/utils/padEntry';
import { zl } from '@/utils/money';
import { haptic } from '@/utils/haptics';
import { todayISO, yesterdayISO, ymd } from '@/utils/date';

// Formularz tankowania jako sheet (2026-11-12, CLAUDE.md zasada 10 — wcześniej
// rozwijany na stałe w karcie ekranu Pojazdy). Dwa tryby:
// - nowe tankowanie → `logFuelFillUp` (tworzy wydatek),
// - `prefill.expenseId` → uzupełnia JUŻ ISTNIEJĄCY wydatek (np. Orlen z banku)
//   o litry/przebieg, bez drugiego wydatku (`logFuelForExistingExpense`).
// 2026-11-29 (user: "przycisk tankowania na kaflu auta; żeby się nie dublowało z powiadomieniami,
// podpisywało pod tag auta; przy kilku autach kliknąć nazwę pojazdu i zmienić"): stuknięcie nazwy =
// wybór pojazdu; gdy płatność o tej kwocie już przyszła z banku, formularz pokazuje "połączę z…" i ją
// uzupełnia zamiast dodawać drugi wydatek; świeże tankowania z banku do uzupełnienia jako skrót.
// 2026-12-25 (user: „nie może być mniejszego przebiegu; litry i cenę i tak trzeba wpisać; za pierwszym stuknięciem tylko
// się podświetla”): zamiast suwaków klawiatura w arkuszu (NumPad) — otwarta od razu na przebiegu, jeden przycisk
// prowadzi przez pola: Dalej → Dalej → Zapisz. Przebieg: wystarczą ostatnie cyfry (`resolveOdometer`), ostatni odczyt
// zawsze widoczny, mniejszego nie da się zapisać. Litry i kwota bez podpowiadanych wartości (cena paliwa się zmienia);
// ostatnia cena litra służy tylko do ostrzeżenia, gdy wychodzi podejrzana.
type Field = 'km' | 'liters' | 'amount';
const FIELDS: Field[] = ['km', 'liters', 'amount'];
const SPEC: Record<Field, { label: string; next: string; miss: string; unit: string; decimals: number; maxInt: number }> = {
  km: { label: 'Przebieg', next: 'Dalej: przebieg', miss: 'Wpisz przebieg', unit: 'km', decimals: 0, maxInt: 7 },
  liters: { label: 'Litry', next: 'Dalej: litry', miss: 'Wpisz litry', unit: 'l', decimals: 2, maxInt: 3 },
  amount: { label: 'Kwota', next: 'Dalej: kwota', miss: 'Wpisz kwotę', unit: 'zł', decimals: 2, maxInt: 4 },
};
const ALL_FUELS: FuelType[] = ['benzyna', 'diesel', 'lpg', 'elektryczny'];

export interface FuelPrefill { expenseId?: string; amount?: number; date?: string; label?: string }

const pl = (n: number, d = 0) => n.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });

export default function FuelSheet({ vehicle, prefill, entry, onClose, onSaved }: {
  vehicle: Vehicle | null;
  prefill?: FuelPrefill | null;
  /** zapisane tankowanie do poprawienia (stuknięte na osi czasu, 2026-12-26) */
  entry?: FuelLog | null;
  onClose: () => void;
  onSaved?: () => void; // np. AddExpenseModal zamyka się, żeby jego stan nie nadpisał tagów/kwoty
}) {
  const s = makeS();
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const expenses = useExpensesStore((st) => st.expenses);
  const fuelVehicles = useMemo(() => vehicles.filter((v) => vehicleUsesFuel(v) && !v.soldOn), [vehicles]);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [linkOff, setLinkOff] = useState(false);
  const [fromBank, setFromBank] = useState<FuelPrefill | null>(null); // skrót "z banku" wybrany w formularzu
  // świeża wersja z store'a (prop może być sprzed zmiany), z ewentualnie przełączonym pojazdem
  const cur = (pickedId ? fuelVehicles.find((v) => v.id === pickedId) : null) ?? (vehicle ? vehicles.find((v) => v.id === vehicle.id) ?? vehicle : null);
  const pre = prefill?.expenseId ? prefill : fromBank;
  // Wpisany tekst pól; wartości liczone z niego. `fresh` = pole dopiero wybrane → pierwsza cyfra zaczyna od nowa.
  const [text, setText] = useState<Record<Field, string>>({ km: '', liters: '', amount: '' });
  const [active, setActive] = useState<Field>('km');
  const [fresh, setFresh] = useState(true);
  const [padOpen, setPadOpen] = useState(true);
  const focus = (f: Field) => { setActive(f); setFresh(true); setPadOpen(true); focusPad(); };
  const [date, setDate] = useState(todayISO());
  const [fuelType, setFuelType] = useState<FuelType | null>(null);
  const [full, setFull] = useState(true); // do pełna (domyślnie) albo dolewka

  // Paragon ze stacji wpisuje litry i kwotę samego paliwa (2026-12-28); bez paragonu zostaje kwota płatności.
  const filled = (p?: FuelPrefill | null) => {
    const rf = p?.expenseId ? receiptFuel(useExpensesStore.getState().expenses.find((e) => e.id === p.expenseId)) : null;
    return { liters: padText(rf?.liters, 2), amount: padText(rf?.amount ?? p?.amount, 2) };
  };
  const receipt = useMemo(() => (pre?.expenseId ? receiptFuel(expenses.find((e) => e.id === pre.expenseId)) : null), [pre?.expenseId, expenses]);

  useEffect(() => {
    if (!vehicle) return;
    setText(entry ? { km: padText(toDash(vehicle, entry.date, entry.odometerKm), 0), liters: padText(entry.liters, 2), amount: padText(entry.amount, 2) } : { km: '', ...filled(prefill) });
    setActive('km'); setFresh(true); setPadOpen(!entry);
    setDate((entry?.date ?? prefill?.date)?.slice(0, 10) ?? todayISO());
    setPickedId(null); setPickOpen(false); setLinkOff(false); setFromBank(null); setAnswer(null); setFull(!entry?.partial);
  }, [vehicle, prefill, entry]);
  // Domyślnie paliwo z OSTATNIEGO tankowania (auto na LPG+benzynie tankuje
  // zwykle LPG) — dopiero bez historii pierwsze z "co pije". Też po zmianie pojazdu.
  const curId = cur?.id;
  // Poprawiane tankowanie nie jest własnym punktem odniesienia — liczymy bez niego.
  const base = useMemo(() => (cur && entry ? { ...cur, fuelLog: cur.fuelLog.filter((f) => f.id !== entry.id) } : cur), [cur, entry]);
  useEffect(() => {
    if (!cur) return;
    if (entry) { setFuelType(entry.fuelType); return; }
    if (receipt?.type && (!cur.fuelTypes?.length || cur.fuelTypes.includes(receipt.type))) { setFuelType(receipt.type); return; }
    const lastFill = [...cur.fuelLog].sort((a, b) => b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm)[0];
    setFuelType(lastFill?.fuelType ?? cur.fuelTypes?.[0] ?? null);
  }, [curId, entry, receipt?.type]); // eslint-disable-line react-hooks/exhaustive-deps

  const fuelOptions = cur?.fuelTypes?.length ? cur.fuelTypes : ALL_FUELS;
  const effFuel = fuelType ?? fuelOptions[0];
  // Ostatni odczyt do dnia tankowania (wpis wsteczny ma własny punkt odniesienia).
  const { lo } = useMemo(() => (base ? odometerBounds(base, date) : { lo: null }), [base, date]);
  const lastSame = useMemo(() => (base ? [...base.fuelLog].filter((f) => f.fuelType === effFuel)
    .sort((a, b) => b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm)[0] : undefined), [base, effFuel]);
  const refPrice = lastSame && lastSame.liters > 0 ? lastSame.amount / lastSame.liters : null;
  // Pole i podpowiedzi mówią liczbami z zegara, `kmV` to przebieg łączny (po wymianie licznika różne).
  const loDash = base ? lastDash(base, date) : null;
  const odo = resolveOdometer(text.km, loDash);
  const kmV = odo.km != null && base ? toTotal(base, date, odo.km) : 0, lV = padValue(text.liters) ?? 0, aV = padValue(text.amount) ?? 0;
  const problem = useMemo(() => (base && kmV > 0 ? odometerProblem(base, date, kmV) : null), [base, date, kmV]);
  const jump = useMemo(() => (base && kmV > 0 ? odometerJump(base, date, kmV) : null), [base, date, kmV]);
  const done: Record<Field, boolean> = { km: kmV > 0 && !problem, liters: lV > 0, amount: aV > 0 };
  const canSave = !!cur && done.km && done.liters && done.amount;
  const oddPrice = lV > 0 && aV > 0 && refPrice != null && (aV / lV > refPrice * 1.6 || aV / lV < refPrice * 0.6);

  const press = (k: PadKey) => {
    setText((t) => ({ ...t, [active]: padPress(t[active], k, { ...SPEC[active], fresh }) }));
    setFresh(false);
  };
  // Następne nieuzupełnione pole po aktywnym (w kółko); null = brakuje tylko tego, które jest otwarte.
  const i0 = FIELDS.indexOf(active);
  const next = canSave ? null : [1, 2].map((d) => FIELDS[(i0 + d) % 3]).find((f) => !done[f]) ?? null;

  // Płatność, którą już mamy (ta sama kwota, ±1 dzień, z banku/ręczna, jeszcze niepodpięta).
  const linkable = useMemo(() => (entry || pre?.expenseId || !(aV > 0) ? null
    : findLinkableExpense(expenses, { amount: aV, date, linked: linkedVehicleExpenseIds(vehicles), fuel: true })), [entry, pre, aV, date, expenses, vehicles]);
  const link = linkOff ? null : linkable;
  // Świeże (7 dni) tankowania z banku bez litrów — skrót do uzupełnienia zamiast wpisywania kwoty.
  const recentBank = useMemo(() => (entry || pre || !cur ? [] : unlinkedFuelExpenses(cur, expenses, mainCarId(vehicles), 7)).slice(0, 2), [entry, pre, cur, expenses, vehicles]);

  // Nierealne spalanie → pytanie, które tankowanie nie było do pełna (2026-12-31). Odpowiedź ważna tylko dla tych samych liczb.
  const probe = useMemo(() => (base && !problem && full && kmV > 0 && lV > 0
    ? { fuelLog: [...base.fuelLog, { id: '__new', date, odometerKm: kmV, fuelType: effFuel, liters: lV, amount: aV }] } : null), [base, problem, full, kmV, lV, aV, date, effFuel]);
  const doubt = useMemo(() => (probe ? fillDoubt(probe, '__new') : null), [probe]);
  const [answer, setAnswer] = useState<{ key: string; topUp: boolean } | null>(null);
  const doubtKey = doubt ? [doubt.kind, doubt.prev.id, kmV, lV, date].join('|') : '';
  const answered = doubt && answer?.key === doubtKey ? answer : null;
  const prevTopUp = doubt?.kind === 'prev' && answered?.topUp ? doubt.prev : null;

  // Podgląd na żywo: cena litra + spalanie odcinka "pełny → pełny" (jak fuelSegments: dolewki od
  // ostatniego pełnego doliczone do litrów). Dolewka nie zamyka odcinka → bez spalania.
  const preview = useMemo(() => {
    if (!base || problem) return null;
    const price = lV > 0 && aV > 0 ? aV / lV : null;
    if (!probe) return { price, dist: null, cons: null, extra: 0, noAnchor: false };
    const log = probe.fuelLog.map((f) => (f.id === prevTopUp?.id ? { ...f, partial: true } : f));
    const seg = fuelSegments({ fuelLog: log }, effFuel).get('__new');
    const anyFull = log.some((f) => f.id !== '__new' && f.fuelType === effFuel && !f.partial && f.odometerKm < kmV);
    return seg
      ? { price, dist: seg.km, cons: (seg.liters / seg.km) * 100, extra: seg.fills - 1, noAnchor: false }
      : { price, dist: null, cons: null, extra: 0, noAnchor: !anyFull };
  }, [base, effFuel, kmV, lV, aV, problem, probe, prevTopUp]);
  // Podejrzane liczby (2026-12-26): nie blokują, ale przycisk pyta „Zapisz mimo to”.
  const asking = canSave && doubt && !answered;
  const oddCons = !doubt && oddConsumption(preview?.cons, effFuel === 'elektryczny');
  const warn = canSave && (oddPrice || oddCons || asking || jump != null);

  const save = () => {
    if (!cur || !canSave) return;
    haptic.success();
    const input = { date, odometerKm: kmV, fuelType: effFuel, liters: lV, amount: aV, ...(full ? {} : { partial: true }) };
    const existingId = pre?.expenseId ?? link?.id;
    if (prevTopUp) updateFuelLogEntry(cur.id, prevTopUp.id, { ...prevTopUp, partial: true });
    if (entry) updateFuelLogEntry(cur.id, entry.id, input);
    else if (existingId) logFuelForExistingExpense(cur.id, existingId, input);
    else logFuelFillUp(cur.id, input);
    onClose();
    onSaved?.();
  };

  const openDayPicker = () => {
    haptic.tap();
    openPicker({
      value: new Date(`${date}T12:00:00`), mode: 'date', maximumDate: new Date(),
      onChange: (ev, sel) => { if (ev.type === 'set' && sel) setDate(ymd(sel)); },
    });
  };

  const goOn = () => {
    if (asking && padOpen) { haptic.tap(); setPadOpen(false); } // pytanie pod klawiaturą: najpierw je odsłaniam
    else if (canSave) save();
    else if (next) { haptic.tap(); focus(next); }
  };
  const footer = (
    <View style={{ gap: spacing[2] }}>
      {padOpen && <NumPad onHide={() => setPadOpen(false)} onKey={press} onClear={() => setText((t) => ({ ...t, [active]: '' }))} onEnter={goOn} comma={SPEC[active].decimals > 0}
        paste={{ ...SPEC[active], set: (v) => { setText((t) => ({ ...t, [active]: v })); setFresh(true); } }} />}
      <View style={{ flexDirection: 'row', gap: spacing[2] }}>
      <CancelButton onPress={onClose} />
      <TouchableOpacity style={[s.saveBtn, { flex: 1 }, (!canSave || warn) && s.nextBtn, !canSave && !next && { opacity: 0.5 }]} onPress={goOn} disabled={!canSave && !next} activeOpacity={0.8}>
        {canSave && !(asking && padOpen) && <Check size={16} color={warn ? colors.text.primary : colors.bg.primary} />}
        <Text style={[s.saveLabel, (!canSave || warn) && s.nextLabel]}>
          {asking && padOpen ? 'Dalej' : canSave ? (warn ? 'Zapisz mimo to' : 'Zapisz') : next ? SPEC[next].next : problem && active === 'km' ? 'Popraw przebieg' : SPEC[active].miss}
        </Text>
        {((!canSave && !!next) || (asking && padOpen)) && <ChevronRight size={16} color={colors.text.primary} />}
      </TouchableOpacity>
      </View>
    </View>
  );
  const dm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;
  // „1000” przy 152 480 albo „0” litrów: przycisk krążył między polami bez słowa dlaczego (2026-12-27).
  const badKm = !!text.km && odo.km == null && !!lo, zeroL = !!text.liters && !(lV > 0) && active !== 'liters', zeroA = !!text.amount && !(aV > 0) && active !== 'amount';
  // Linijka pod nazwą pola: co wiemy, a gdy coś nie gra — dlaczego.
  const note: Record<Field, string | null> = {
    km: badKm ? `nie pasuje do ${pl(loDash!)}, wpisz całą liczbę` : problem ? (problem.kind === 'low' ? `licznik się nie cofa: ${dm(problem.than.date)} było ${pl(dashAt(base!, problem.than))}` : `za dużo: ${dm(problem.than.date)} było ${pl(dashAt(base!, problem.than))}`)
      : jump != null ? `+${pl(jump)} km od ostatniego? sprawdź`
      : lo && kmV > lo.km ? `+${pl(kmV - lo.km)} km od ostatniego`
      : lo ? `ostatnio ${pl(loDash!)} · wystarczy końcówka` : 'cała liczba z licznika',
    liters: zeroL ? 'wpisz więcej niż 0' : oddCons && preview?.cons != null ? `wychodzi ${pl(preview.cons, 1)} na 100 km? sprawdź` : receipt && lV === receipt.liters ? 'z paragonu' : lastSame ? `ostatnio ${pl(lastSame.liters, 2)}` : null,
    amount: zeroA ? 'wpisz więcej niż 0' : lV > 0 && aV > 0 ? (oddPrice ? `${pl(aV / lV, 2)} zł/l? sprawdź litry i kwotę` : `${pl(aV / lV, 2)} zł/l${refPrice ? ` · ostatnio ${pl(refPrice, 2)}` : ''}`)
      : pre?.expenseId && aV > 0 ? 'z banku' : null,
  };
  const bad: Record<Field, boolean> = { km: badKm || !!problem || jump != null, liters: zeroL || oddCons, amount: zeroA || oddPrice };

  return (
    <AppBottomSheet visible={!!vehicle} onClose={onClose} footer={footer} maxHeightRatio={0.92} guard={[text, date, full, fuelType, pickedId]}>
      <TouchableOpacity style={s.head} disabled={!!entry || fuelVehicles.length < 2} onPress={() => { haptic.tap(); setPickOpen((o) => !o); }}
        activeOpacity={0.7} accessibilityLabel="Zmień pojazd">
        <Fuel size={16} color={colors.text.secondary} />
        <Text style={s.title} numberOfLines={1}>Tankowanie · {cur?.name}</Text>
        {!entry && fuelVehicles.length > 1 && <ChevronDown size={16} color={colors.text.secondary} />}
      </TouchableOpacity>
      {pickOpen && (
        <View style={s.chips}>
          {fuelVehicles.map((v) => (
            <TouchableOpacity key={v.id} style={[s.chip, v.id === cur?.id && s.chipOn]} onPress={() => { haptic.select(); setPickedId(v.id); setPickOpen(false); }} activeOpacity={0.8}>
              <Text style={[s.chipLabel, v.id === cur?.id && s.chipLabelOn]}>{v.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {pre?.label ? <Text style={s.sub} numberOfLines={1}>{pre.label}</Text> : null}
      {recentBank.map((e) => (
        <TouchableOpacity key={e.id} style={s.bankRow} activeOpacity={0.8}
          onPress={() => {
            haptic.tap();
            setFromBank({ expenseId: e.id, amount: e.amount, date: e.date, label: `Uzupełniasz: ${e.storeName || e.note || 'płatność'} · ${zl(e.amount)} · ${e.date.slice(8, 10)}.${e.date.slice(5, 7)}` });
            setText((t) => ({ ...t, ...filled({ expenseId: e.id, amount: e.amount }) })); setDate(e.date.slice(0, 10));
          }}>
          <Link2 size={13} color={colors.accent.orange} />
          <Text style={s.bankTxt} numberOfLines={1}>Z banku: {e.storeName || e.note || 'płatność'} · {zl(e.amount)} · {e.date.slice(8, 10)}.{e.date.slice(5, 7)}</Text>
          <Text style={s.bankAct}>uzupełnij</Text>
        </TouchableOpacity>
      ))}

      <View style={s.fields}>
        {FIELDS.map((f) => (
          <PadField key={f} label={SPEC[f].label} note={note[f]} bad={bad[f]} text={text[f]} prefix={f === 'km' ? odo.prefix : ''} unit={SPEC[f].unit}
            on={padOpen && active === f} selected={fresh} onPress={() => focus(f)} />
        ))}
      </View>

      {canSave && doubt && (
        <View style={s.ask}>
          <Text style={s.askTxt}>{doubt.kind === 'prev'
            ? `Wychodzi ${pl(doubt.cons, 1)} l/100 km, za dużo. Czy poprzednie tankowanie (${dm(doubt.prev.date)}, ${pl(doubt.prev.liters, 1)} l) było do pełna?`
            : `Wychodzi ${pl(doubt.cons, 1)} l/100 km, za mało. Czy to tankowanie było do pełna?`}</Text>
          <View style={s.askBtns}>
            {[{ l: 'Nie, dolewka', topUp: true }, { l: 'Tak, do pełna', topUp: false }].map((o) => (
              <TouchableOpacity key={o.l} style={[s.chip, s.askChip, answered?.topUp === o.topUp && s.chipOn]} activeOpacity={0.8} accessibilityState={{ selected: answered?.topUp === o.topUp }}
                onPress={() => { haptic.select(); if (doubt.kind === 'this' && o.topUp) setFull(false); else setAnswer({ key: doubtKey, topUp: o.topUp }); }}>
                <Text style={[s.chipLabel, answered?.topUp === o.topUp && s.chipLabelOn]}>{o.l}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {answered && !answered.topUp && <Text style={s.askSub}>Sprawdź przebieg i litry. Tego tankowania nie wliczę do średniej.</Text>}
        </View>
      )}

      {fuelOptions.length > 1 && (
        <View style={s.chips}>
          {fuelOptions.map((f) => (
            <TouchableOpacity key={f} style={[s.chip, effFuel === f && s.chipOn]} onPress={() => { haptic.select(); setFuelType(f); }} activeOpacity={0.8}>
              <Text style={[s.chipLabel, effFuel === f && s.chipLabelOn]}>{FUEL_TYPE_LABEL[f]}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={[s.chips, { alignItems: 'center' }]}>
        {[{ l: 'Do pełna', v: true }, { l: 'Dolewka', v: false }].map((o) => (
          <TouchableOpacity key={o.l} style={[s.chip, full === o.v && s.chipOn]} onPress={() => { haptic.select(); setFull(o.v); }} activeOpacity={0.8}
            accessibilityLabel={o.v ? 'Tankowanie do pełna' : 'Dolewka, nie do pełna'}>
            <Text style={[s.chipLabel, full === o.v && s.chipLabelOn]}>{o.l}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={[s.chip, s.dateChip]} onPress={openDayPicker} activeOpacity={0.8} accessibilityLabel="Zmień datę tankowania">
          <CalendarDays size={13} color={colors.text.secondary} />
          <Text style={s.chipLabel}>{date === todayISO() ? 'Dziś' : date === yesterdayISO() ? 'Wczoraj' : date.split('-').reverse().join('.')}</Text>
        </TouchableOpacity>
      </View>

      {linkable && (
        <View style={s.linkRow}>
          <Link2 size={13} color={link ? colors.accent.green : colors.text.muted} />
          <Text style={[s.linkTxt, !link && { color: colors.text.muted, textDecorationLine: 'line-through' }]} numberOfLines={2}>
            Ta płatność już jest: {linkable.storeName || linkable.note || 'wydatek'} · {zl(linkable.amount)} · {linkable.date.slice(8, 10)}.{linkable.date.slice(5, 7)} — uzupełnię ją, bez drugiego wydatku
          </Text>
          <TouchableOpacity onPress={() => { haptic.tap(); setLinkOff((o) => !o); }} hitSlop={8} style={s.linkBtn}>
            <Text style={s.linkBtnTxt}>{link ? 'to inna' : 'połącz'}</Text>
          </TouchableOpacity>
        </View>
      )}

      {preview && !(doubt && !prevTopUp) && (preview.cons != null || !full || (preview.noAnchor && kmV > 0 && lV > 0)) && (
        <Text style={s.preview}>
          {[
            !full ? 'dolewka — spalanie policzę przy następnym tankowaniu do pełna'
              : preview.cons != null ? `${preview.dist} km od ostatniego pełnego${preview.extra ? ` (+${preview.extra} ${preview.extra === 1 ? 'dolewka' : 'dolewki'})` : ''} → ${preview.cons.toFixed(1).replace('.', ',')} l/100 km`
              : preview.noAnchor && kmV > 0 && lV > 0 ? 'pierwsze do pełna — od niego zacznę liczyć spalanie' : null,
          ].filter(Boolean).join(' · ')}
        </Text>
      )}
      {entry && cur && (
        <TouchableOpacity style={s.delBtn} onPress={() => { haptic.medium(); deleteFuelLogEntry(cur.id, entry.id); onClose(); }} hitSlop={6} accessibilityLabel="Usuń tankowanie">
          <Trash2 size={13} color={colors.accent.redTxt} />
          <Text style={s.delTxt}>Usuń tankowanie</Text>
        </TouchableOpacity>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { flex: 1, fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  sub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 4 },
  fields: { gap: 6, marginTop: spacing[3] },
  ask: { marginTop: spacing[3], padding: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in, gap: spacing[2] },
  askTxt: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_700Bold', color: c.text.primary },
  askSub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  askBtns: { flexDirection: 'row', gap: spacing[2] },
  askChip: { backgroundColor: c.ui.in2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[3] },
  chip: { paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, backgroundColor: c.ui.in },
  chipOn: { backgroundColor: c.text.bright },
  dateChip: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipLabelOn: { color: c.bg.primary },
  preview: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginTop: spacing[3] },
  bankRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[2], paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.md, borderWidth: 1, borderColor: c.accent.orange + '55' },
  bankTxt: { flex: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
  bankAct: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.accent.orange },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[3] },
  linkTxt: { flex: 1, fontSize: 12, lineHeight: 15, fontFamily: 'Inter_600SemiBold', color: c.accent.green },
  linkBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border.default },
  linkBtnTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  delBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: spacing[2], marginTop: spacing[2] },
  delTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.redTxt },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  nextBtn: { backgroundColor: c.ui.in2 },
  nextLabel: { color: c.text.primary },
  saveLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
