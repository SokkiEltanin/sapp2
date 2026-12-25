import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Check, Wrench, Trash2 } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { logMaintenance, editMaintenance, deleteMaintenanceEntry } from '@/services/vehicleFuelLog';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useExpensesStore } from '@/store/expensesStore';
import { isKickScooter, vehicleHasOdometer, type MaintKind, type Vehicle, type VehicleMaintenance } from '@/types/vehicles';
import { maintKindOf, odometerOf, lastPartDate } from '@/utils/vehicleDeadlines';
import { findLinkableExpense, linkedVehicleExpenseIds, maintenancePresets } from '@/utils/vehicleMatch';
import { odometerFromText } from '@/utils/padEntry';
import { haptic } from '@/utils/haptics';
import { todayISO } from '@/utils/date';
import { DatePill, InputPill, OdoPill, Hints, PartsPicker, LinkRow, num, fmtDate } from './Pills';
import PayerPicker from '@/components/finances/PayerPicker';
import ReceiptItemsPicker from './ReceiptItemsPicker';
import { itemsCost } from '@/utils/vehicleItems';
import type { MaintItem } from '@/types/vehicles';

// "Praca przy aucie" (2026-11-29, user: "wszystko co będę robił przy aucie zapisywał — książka serwisowa").
// Jeden formularz na każdą pracę poza olejem / OC / przeglądem (te mają okno terminu — DeadlineSheet; ich
// gotowe nazwy przełączają tam): co (gotowe albo wpisane), kiedy, przy ilu km, koszt (wydatek z tagiem auta
// albo podpięcie płatności z banku), warsztat, opis, części, opcjonalnie "przypomnij co N km / mies."
// (przypomnienie przez Wymiany: utils/replacements.ts carMaintItems). Wpis z historii = poprawka + usuń.

export default function WorkSheet({ vehicle, editEntry, open, onClose, onDeadline }: {
  vehicle: Vehicle | null;
  editEntry?: VehicleMaintenance | null;
  open: boolean;
  onClose: () => void;
  /** wybrano olej / przegląd / OC — otwórz okno terminu */
  onDeadline: (kind: MaintKind) => void;
}) {
  const s = makeS();
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const expenses = useExpensesStore((st) => st.expenses);
  const v = vehicle ? vehicles.find((x) => x.id === vehicle.id) ?? vehicle : null;
  const visible = open && !!v;

  const [label, setLabel] = useState('');
  const [labelFocus, setLabelFocus] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [odo, setOdo] = useState('');
  const [cost, setCost] = useState('');
  const [shop, setShop] = useState('');
  const [note, setNote] = useState('');
  const [parts, setParts] = useState<string[]>([]);
  const [newPart, setNewPart] = useState('');
  const [kmText, setKmText] = useState('');
  const [moText, setMoText] = useState('');
  const [linkOff, setLinkOff] = useState(false);
  const [items, setItems] = useState<MaintItem[]>([]); // części z paragonu (koszt bez nowego wydatku)
  const [payer, setPayer] = useState('me'); // kto zapłacił (np. poprzedni właściciel / podarowane)

  useEffect(() => {
    if (!visible || !v) return;
    const e = editEntry;
    setLabel(e?.label ?? '');
    setDate(e?.date.slice(0, 10) ?? todayISO());
    const o = e ? e.odometerKm : odometerOf(v);
    setOdo(o != null ? String(o) : '');
    // przy częściach z paragonu pole kosztu = dopłata ponad nie (robocizna)
    const extra0 = e?.cost ? Math.round((e.cost - itemsCost(e.items ?? [])) * 100) / 100 : 0;
    setCost(extra0 > 0 ? String(extra0).replace('.', ',') : ''); setItems(e?.items ?? []);
    setShop(e?.shop ?? ''); setNote(e?.note ?? ''); setParts(e?.parts ?? []); setNewPart('');
    setKmText(e?.intervalKm ? String(e.intervalKm) : ''); setMoText(e?.intervalMonths ? String(e.intervalMonths) : '');
    setLinkOff(false); setLabelFocus(false);
    setPayer((e?.expenseId && useExpensesStore.getState().expenses.find((x) => x.id === e.expenseId)?.payer) || 'me');
  }, [visible, editEntry?.id, v?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // rower/inny bez licznika — bez pól km (2026-12-13)
  const km = v ? vehicleHasOdometer(v) : true;
  const presets = useMemo(() => (v ? maintenancePresets(v.kind, v.fuelTypes, isKickScooter(v)) : []), [v]);
  // ostatnio wpisywane nazwy (własne) — też jako podpowiedź
  const recent = useMemo(() => {
    if (!v) return [] as string[];
    const known = new Set(presets.map((p) => p.label.toLowerCase()));
    const seen: string[] = [];
    for (const m of [...v.maintenance].sort((a, b) => b.date.localeCompare(a.date))) {
      if (maintKindOf(m) || known.has(m.label.toLowerCase()) || seen.includes(m.label)) continue;
      seen.push(m.label);
    }
    return seen.slice(0, 6);
  }, [v, presets]);
  const partOpts = useMemo(() => {
    const set = new Set<string>();
    for (const m of v?.maintenance ?? []) if (!maintKindOf(m)) for (const p of m.parts ?? []) set.add(p);
    return [...set];
  }, [v]);

  const pickPreset = (name: string) => {
    const k = maintKindOf({ label: name });
    if (k && !editEntry) { onClose(); setTimeout(() => onDeadline(k), 280); return; }
    setLabel(name);
    const p = presets.find((x) => x.label === name);
    if (p && !kmText && !moText) { setKmText(p.intervalKm ? String(p.intervalKm) : ''); setMoText(p.intervalMonths ? String(p.intervalMonths) : ''); }
    setLabelFocus(false);
  };

  const costV = num(cost);
  const linkable = useMemo(() => (!(costV > 0) || editEntry?.expenseId ? null
    : findLinkableExpense(expenses, { amount: costV, date, linked: linkedVehicleExpenseIds(vehicles) })), [costV, date, expenses, vehicles, editEntry]);
  const link = linkOff ? null : linkable;
  const valid = label.trim().length > 0;

  const save = () => {
    if (!v || !valid) return;
    haptic.success();
    const kmV = odometerFromText(v, date, odo), everyKm = Math.round(num(kmText)), everyMo = Math.round(num(moText));
    const entry: Omit<VehicleMaintenance, 'id'> = {
      label: label.trim(), date,
      odometerKm: kmV > 0 ? kmV : undefined,
      intervalKm: everyKm > 0 ? everyKm : undefined,
      intervalMonths: everyMo > 0 ? everyMo : undefined,
      shop: shop.trim() || undefined, note: note.trim() || undefined,
      parts: parts.length ? parts : undefined,
    };
    const money = { cost: costV > 0 ? costV : undefined, linkExpenseId: link?.id ?? null, payer, items };
    if (editEntry) editMaintenance(v.id, editEntry.id, entry, money);
    else logMaintenance(v.id, entry, money);
    onClose();
  };

  const footer = (
    <TouchableOpacity style={[s.saveBtn, !valid && { opacity: 0.4 }]} onPress={save} disabled={!valid} activeOpacity={0.8}>
      <Check size={16} color={colors.bg.primary} />
      <Text style={s.saveLabel}>{editEntry ? 'Zapisz poprawkę' : 'Zapisz pracę'}</Text>
    </TouchableOpacity>
  );

  const showNames = labelFocus || !label;
  return (
    <AppBottomSheet visible={visible} onClose={onClose} footer={footer}>
      <View style={s.head}>
        <Wrench size={16} color={colors.text.secondary} />
        <Text style={s.title} numberOfLines={1}>{editEntry ? 'Praca przy aucie' : 'Nowa praca'} · {v?.name}</Text>
      </View>

      <View style={s.row}>
        <InputPill pre="co" value={label} onChange={setLabel} placeholder="np. klocki hamulcowe" flex label="Co zrobione"
          onFocus={() => setLabelFocus(true)} onBlur={() => setTimeout(() => setLabelFocus(false), 250)} />
      </View>
      {showNames && (
        <Hints options={[...presets.map((p) => ({ v: p.label, l: p.label })), ...recent.map((r) => ({ v: r, l: r }))]} value={label || null} onPick={pickPreset} />
      )}

      <View style={s.row}>
        <DatePill label="Kiedy" value={date} onChange={setDate} />
        {km && v && <OdoPill vehicle={v} date={date} value={odo} onChange={setOdo} placeholder="przebieg" label="Przy przebiegu" />}
      </View>
      <View style={s.row}>
        <InputPill pre={items.length ? 'dopłata' : 'koszt'} suf="zł" value={cost} onChange={setCost} placeholder={items.length ? 'np. robocizna' : '0'} numeric flex label={items.length ? 'Dopłata (np. robocizna)' : 'Koszt'} />
        <InputPill pre="gdzie" value={shop} onChange={setShop} placeholder="warsztat" flex label="Warsztat" />
      </View>
      <ReceiptItemsPicker value={items} onChange={setItems} entryId={editEntry?.id} />
      {linkable && <LinkRow expense={linkable} linked={!!link} onToggle={() => setLinkOff((o) => !o)} />}
      {costV > 0 && (
        <>
          <Text style={s.sect}>Kto zapłacił</Text>
          <View style={{ marginTop: 6 }}><PayerPicker value={payer} onChange={setPayer} small /></View>
        </>
      )}
      <View style={s.row}>
        <InputPill pre="opis" value={note} onChange={setNote} placeholder="np. przód, Ferodo" flex multiline label="Opis" />
      </View>

      <Text style={s.sect}>Części</Text>
      <PartsPicker options={partOpts} value={parts} onChange={setParts} newPart={newPart} setNewPart={setNewPart}
        dateOf={(p) => (v ? lastPartDate(v, p, editEntry?.id) : null)} />

      <Text style={s.sect}>Przypomnij (opcjonalnie)</Text>
      <View style={s.row}>
        {km && <InputPill pre="co" suf="km" value={kmText} onChange={setKmText} placeholder="—" numeric flex label="Przypomnij co km" />}
        <InputPill pre={km ? 'lub co' : 'co'} suf="mies." value={moText} onChange={setMoText} placeholder="—" numeric flex label="Przypomnij co miesięcy" />
      </View>
      <Text style={s.note}>Puste = bez przypomnienia. Z interwałem przypomnę tydzień przed (lista Wymiany).</Text>

      {editEntry && v && (
        <TouchableOpacity style={s.delBtn} onPress={() => { haptic.medium(); deleteMaintenanceEntry(v.id, editEntry.id); onClose(); }} hitSlop={6} accessibilityLabel="Usuń ten wpis">
          <Trash2 size={13} color={colors.accent.red} />
          <Text style={s.delTxt}>Usuń ten wpis ({fmtDate(editEntry.date.slice(0, 10))})</Text>
        </TouchableOpacity>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { flex: 1, fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },
  row: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  sect: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[3] },
  note: { fontSize: 10.5, lineHeight: 14, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },
  delBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: spacing[3], paddingVertical: 4 },
  delTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.red },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  saveLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
