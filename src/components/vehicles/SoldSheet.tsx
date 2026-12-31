import { useEffect, useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { spacing, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import FormFooter from '@/components/design/FormFooter';
import { usePadForm } from '@/components/design/usePadForm';
import { DatePill, OdoPill, odoField } from '@/components/vehicles/Pills';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { offerUndo } from '@/services/undo';
import { vehicleHasOdometer, type Vehicle } from '@/types/vehicles';
import { odometerFromText } from '@/utils/padEntry';
import { todayISO } from '@/utils/date';
import { haptic } from '@/utils/haptics';

// Sprzedaż pojazdu (2026-12-28): dzień i ewentualnie przebieg. Co się wtedy zmienia: `Vehicle.soldOn`.
export default function SoldSheet({ vehicle, isMain, open, onClose }: { vehicle: Vehicle | null; isMain: boolean; open: boolean; onClose: () => void }) {
  const s = makeS();
  const [date, setDate] = useState(todayISO());
  const [odo, setOdo] = useState('');
  useEffect(() => { if (open) { setDate(vehicle?.soldOn ?? todayISO()); setOdo(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const field = odoField(vehicle, date, odo, setOdo, 'Przebieg przy sprzedaży');
  const pad = usePadForm(open && !!vehicle, { odo: field });
  const early = !!vehicle?.ownedSince && date < vehicle.ownedSince.slice(0, 10);

  const save = () => {
    if (!vehicle || early || field.bad) return;
    haptic.success();
    const before = vehicle, st = useVehiclesStore.getState();
    const km = odo ? odometerFromText(vehicle, date, odo) : 0;
    // Główne auto zostaje głównym za swoich czasów: jego paliwo sprzed sprzedaży nie przejdzie na następne.
    st.updateVehicle(vehicle.id, { soldOn: date, isMainCar: isMain || vehicle.isMainCar || vehicle.wasMain });
    if (km > 0) st.addOdometerReading(vehicle.id, { date, km });
    offerUndo(`Sprzedany: ${vehicle.name}`, () => st.updateVehicle(before.id, { soldOn: before.soldOn, isMainCar: before.isMainCar, odometerLog: before.odometerLog }));
    onClose();
  };

  return (
    <AppBottomSheet visible={open && !!vehicle} onClose={onClose} maxHeightRatio={0.92} guard={[date, odo]}
      footer={<FormFooter onCancel={onClose} onSave={save} ok={!early && !field.bad} miss={early ? 'Popraw datę' : 'Popraw przebieg'} above={pad.bar} />}>
      <Text style={s.title}>{`Sprzedany: ${vehicle?.name ?? ''}`}</Text>
      <Text style={s.txt}>Historia i koszty zostają. Znikną przypomnienia i auto na Starcie, a nowe wydatki nie będą się do niego dopisywać.</Text>
      <View style={s.col}>
        <DatePill past label="Dzień sprzedaży" value={date} onChange={setDate} />
        {vehicle && vehicleHasOdometer(vehicle) && <OdoPill field={field} vehicle={vehicle} date={date} placeholder="przebieg, jeśli pamiętasz" on={pad.active === 'odo'} onPress={() => pad.open('odo')} />}
      </View>
      {early && <Text style={s.warn}>Data sprzedaży jest przed datą zakupu.</Text>}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  txt: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_500Medium', color: c.text.secondary, marginTop: spacing[2] },
  col: { gap: spacing[2], marginTop: spacing[4] },
  warn: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.accent.redTxt, marginTop: spacing[2] },
}));
