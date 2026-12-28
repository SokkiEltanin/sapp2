import { useEffect, useState } from 'react';
import { Text, View, StyleSheet, TouchableOpacity } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { radius, spacing, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import FormFooter from '@/components/design/FormFooter';
import { usePadForm } from '@/components/design/usePadForm';
import { DatePill, PadPill, fmtDate } from '@/components/vehicles/Pills';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { offerUndo } from '@/services/undo';
import type { Vehicle } from '@/types/vehicles';
import { addSwap, dropLastSwap, lastSwap, swapsOf, toDash } from '@/utils/odoSwap';
import { lastDash, odometerBounds, resolveOdometer } from '@/utils/padEntry';
import { todayISO } from '@/utils/date';
import { haptic } from '@/utils/haptics';

// Wymiana licznika (2026-12-28): co pokazywał stary i co nowy zegar. Resztę liczy utils/odoSwap.ts.
// `edit` = poprawka ostatniej wymiany (starszych nie ruszamy, na nich stoją późniejsze).
const pl = (n: number) => Math.round(n).toLocaleString('pl-PL');

export default function OdoSwapSheet({ vehicle, open, edit, onClose }: { vehicle: Vehicle | null; open: boolean; edit: boolean; onClose: () => void }) {
  const s = makeS();
  const [date, setDate] = useState(todayISO());
  const [oldText, setOldText] = useState('');
  const [newText, setNewText] = useState('0');
  const cur = edit && vehicle ? lastSwap(vehicle) : null;
  // Auto bez poprawianej wymiany: od niego liczą się granice i zapis.
  const base: Vehicle | null = vehicle && cur ? { ...vehicle, ...dropLastSwap(vehicle) } : vehicle;

  useEffect(() => {
    if (!open || !vehicle) return;
    const d = cur?.date ?? todayISO();
    setDate(d);
    setOldText(cur && base ? String(toDash(base, d, cur.totalKm)) : String((base && lastDash(base, d)) || ''));
    setNewText(String(cur?.newKm ?? 0));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const pad = usePadForm(open && !!vehicle, {
    old: { label: 'Stary pokazywał', unit: 'km', text: oldText, set: setOldText, maxInt: 7, lastKm: base ? lastDash(base, date) : null },
    neu: { label: 'Nowy pokazuje', unit: 'km', text: newText, set: setNewText, maxInt: 7 },
  });
  const last = base ? lastDash(base, date) : null;
  const oldKm = resolveOdometer(oldText, last).km ?? 0; // końcówka wystarczy, jak wszędzie przy liczniku
  const newKm = parseInt(newText, 10) || 0;
  const prev = base ? swapsOf(base).pop() : null;
  const early = !!prev && date <= prev.date;
  const low = !early && last != null && oldKm > 0 && oldKm < last;
  const miss = !(oldKm > 0) ? 'Wpisz stary przebieg' : early ? 'Popraw datę' : low ? 'Popraw stary przebieg' : null;

  const save = () => {
    if (!vehicle || !base || miss) return;
    haptic.success();
    const st = useVehiclesStore.getState(), before = vehicle;
    st.updateVehicle(vehicle.id, addSwap(base, { id: cur?.id ?? `swap_${Date.now().toString(36)}`, date, oldKm, newKm }));
    offerUndo('Zapisano wymianę licznika', () => restore(before));
    onClose();
  };
  const remove = () => {
    if (!vehicle) return;
    haptic.medium();
    const before = vehicle;
    useVehiclesStore.getState().updateVehicle(vehicle.id, dropLastSwap(vehicle));
    offerUndo('Usunięto wymianę licznika', () => restore(before));
    onClose();
  };
  const lo = base ? odometerBounds(base, date).lo : null;

  return (
    <AppBottomSheet visible={open && !!vehicle} onClose={onClose} maxHeightRatio={0.92} guard={[date, oldText, newText]}
      footer={<FormFooter onCancel={onClose} onSave={save} ok={!miss} miss={miss} above={pad.bar} left={cur && (
        <TouchableOpacity style={s.del} onPress={remove} accessibilityLabel="Usuń wymianę licznika"><Trash2 size={18} color={colors.accent.redTxt} /></TouchableOpacity>
      )} />}>
      <Text style={s.title}>Wymiana licznika</Text>
      <Text style={s.txt}>Wpisuj dalej to, co widzisz na nowym liczniku. Spalanie, koszty i terminy policzę z całego przebiegu auta.</Text>
      <View style={s.col}>
        <DatePill past label="Kiedy" value={date} onChange={setDate} />
        <PadPill pre="stary pokazywał" suf="km" text={oldKm > 0 ? String(oldKm) : ''} label="Stary pokazywał" on={pad.active === 'old'} onPress={() => pad.open('old')}
          bad={low && lo ? `${fmtDate(lo.date)} było już ${pl(last!)} km` : null} />
        <PadPill pre="nowy pokazuje" suf="km" text={String(newKm)} label="Nowy pokazuje" on={pad.active === 'neu'} onPress={() => pad.open('neu')} />
      </View>
      {early && <Text style={s.warn}>{`Poprzednia wymiana była ${fmtDate(prev!.date)}. Ta musi być później.`}</Text>}
    </AppBottomSheet>
  );
}

/** Cofnięcie: wszystkie pola, które zmienia wymiana. */
const restore = (v: Vehicle) => useVehiclesStore.getState().updateVehicle(v.id, { fuelLog: v.fuelLog, odometerLog: v.odometerLog, maintenance: v.maintenance, ownedKm: v.ownedKm, odoSwaps: v.odoSwaps });

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  txt: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_500Medium', color: c.text.secondary, marginTop: spacing[2] },
  col: { gap: spacing[2], marginTop: spacing[4] },
  del: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in },
  warn: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.accent.redTxt, marginTop: spacing[2] },
}));
