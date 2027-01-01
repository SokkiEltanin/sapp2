import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Package, RotateCcw, BellOff } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { logMaintenance } from '@/services/vehicleFuelLog';
import { PART_INTERVAL_DEFAULTS, OIL_EXTRA_PARTS, type Vehicle } from '@/types/vehicles';
import { partStatuses, partText, odometerOf, dashOf } from '@/utils/vehicleDeadlines';
import { toDash } from '@/utils/odoSwap';
import { odoForDate, odometerFromText } from '@/utils/padEntry';
import { haptic } from '@/utils/haptics';
import { todayISO } from '@/utils/date';
import { usePadForm, PadFooter } from '@/components/design/usePadForm';
import { DatePill, InputPill, PadPill, OdoPill, odoField, KM_HINTS, MONTH_HINTS, Hints, num, fmtDate } from './Pills';

// Przypomnienie dla części (2026-11-29, user: "przypomnienia dla części — filtr kabinowy co rok, klocki co 30 tys.
// km"). Ustawia `Vehicle.partIntervals[nazwa]` (co ile km / miesięcy — co pierwsze), termin od ostatniej wymiany
// tej części (utils/vehicleDeadlines.ts partStatuses). "Wymienione dziś" = nowy wpis w książce z tą częścią.
// Bez `part` = nowa część: nazwa + kiedy ostatnio wymieniona (zapisuje wpis "Wymiana: …" w książce).

export default function PartSheet({ vehicle, part, open, onClose }: { vehicle: Vehicle | null; part: string | null; open: boolean; onClose: () => void }) {
  const s = makeS();
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const v = vehicle ? vehicles.find((x) => x.id === vehicle.id) ?? vehicle : null;
  const isNew = !part;
  const status = useMemo(() => (v && part ? partStatuses(v).find((p) => p.name === part) ?? null : null), [v, part]);
  const [name, setName] = useState('');
  const [kmText, setKmText] = useState('');
  const [moText, setMoText] = useState('');
  const [date, setDate] = useState(todayISO());
  const [odo, setOdo] = useState('');

  useEffect(() => {
    if (!open || !v) return;
    const iv = part ? v.partIntervals?.[part] : undefined;
    setName(part ?? '');
    setKmText(iv?.km ? String(iv.km) : ''); setMoText(iv?.months ? String(iv.months) : '');
    setDate(todayISO());
    const o = dashOf(v); setOdo(o != null ? String(o) : '');
  }, [open, part, v?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nm = (part ?? name).trim();
  const def = PART_INTERVAL_DEFAULTS[nm];
  const kmV = Math.round(num(kmText)), moV = Math.round(num(moText));
  const valid = !!nm && (kmV > 0 || moV > 0 || !isNew);

  const setIntervals = (next: { months?: number; km?: number } | null) => {
    if (!v || !nm) return;
    const all = { ...(v.partIntervals ?? {}) };
    if (next && ((next.months ?? 0) > 0 || (next.km ?? 0) > 0)) all[nm] = next; else delete all[nm];
    useVehiclesStore.getState().updateVehicle(v.id, { partIntervals: all });
  };
  const logReplaced = (when: string, km?: number) => {
    if (!v) return;
    logMaintenance(v.id, { label: `Wymiana: ${nm}`, date: when, parts: [nm], ...(km && km > 0 ? { odometerKm: km } : {}) });
  };

  const save = () => {
    if (!v || !valid) return;
    haptic.success();
    setIntervals({ ...(moV > 0 ? { months: moV } : {}), ...(kmV > 0 ? { km: kmV } : {}) });
    if (isNew) logReplaced(date, odometerFromText(v, date, odo));
    onClose();
  };
  const replacedToday = () => {
    haptic.success();
    const o = v ? odometerOf(v) : null;
    logReplaced(todayISO(), o ?? undefined);
    onClose();
  };
  const noReminder = () => { haptic.tap(); setIntervals(null); onClose(); };

  const pad = usePadForm(open && !!v, {
    odo: odoField(v, date, odo, setOdo),
    km: { label: 'Wymiana co', unit: 'km', text: kmText, set: setKmText, hints: KM_HINTS },
    mo: { label: 'Wymiana co', unit: 'mies.', text: moText, set: setMoText, maxInt: 3, hints: MONTH_HINTS },
  });
  const footer = <PadFooter pad={pad} valid={valid} onSave={save} miss={isNew && !name.trim() ? 'Wpisz nazwę' : 'Uzupełnij dane'} onCancel={onClose} />;
  // Gotowa nazwa od razu z typowym interwałem (2026-12-25): „Zapisz” było szare bez wyjaśnienia, a „typowo” dodatkowym stukiem.
  const pickName = (p: string) => {
    setName(p);
    const d = PART_INTERVAL_DEFAULTS[p], was = PART_INTERVAL_DEFAULTS[nm];
    const own = (kmText && kmText !== String(was?.km ?? '')) || (moText && moText !== String(was?.months ?? ''));
    if (!own) { setKmText(d?.km ? String(d.km) : ''); setMoText(d?.months ? String(d.months) : ''); }
  };

  return (
    <AppBottomSheet visible={open && !!v} onClose={onClose} footer={footer} maxHeightRatio={0.92} guard={[name, kmText, moText, date, odo]}>
      <View style={s.head}>
        <Package size={16} color={colors.text.secondary} />
        <Text style={s.title} numberOfLines={1}>{isNew ? 'Nowa część' : part} · {v?.name}</Text>
      </View>

      {isNew ? (
        <>
          <View style={s.row}><InputPill pre="część" value={name} onChange={setName} placeholder="np. filtr kabinowy" flex label="Nazwa części" /></View>
          <Hints options={OIL_EXTRA_PARTS.filter((p) => p !== 'Filtr oleju').concat(['Klocki hamulcowe', 'Wycieraczki']).map((p) => ({ v: p, l: p }))} value={name || null} onPick={pickName} />
          <Text style={s.sect}>Ostatnio wymieniona</Text>
          <View style={s.row}>
            <DatePill past label="Kiedy" value={date} onChange={(d) => { setDate(d); if (v) setOdo((o) => odoForDate(o, dashOf(v), d, todayISO())); }} />
            {v && <OdoPill field={odoField(v, date, odo, setOdo)} vehicle={v} date={date} on={pad.active === 'odo'} onPress={() => pad.open('odo')} />}
          </View>
        </>
      ) : status ? (
        <Text style={s.info}>Ostatnio: {fmtDate(status.last.date.slice(0, 10))}{status.last.odometerKm ? ` przy ${toDash(v!, status.last.date, status.last.odometerKm).toLocaleString('pl-PL')} km` : ''} ({status.last.label}). {status.interval ? `Teraz: ${partText(status)}.` : ''}</Text>
      ) : null}

      <Text style={s.sect}>Przypomnij</Text>
      <View style={s.row}>
        <PadPill flex pre="co" suf="km" text={kmText} label="Co ile km" on={pad.active === 'km'} onPress={() => pad.open('km')} />
        <PadPill flex pre="lub co" suf="mies." text={moText} label="Co ile miesięcy" on={pad.active === 'mo'} onPress={() => pad.open('mo')} />
      </View>
      {def && !kmText && !moText && (
        <Hints options={[{ v: 'def', l: `typowo: ${[def.km ? `${def.km / 1000} tys. km` : null, def.months ? `${def.months} mies.` : null].filter(Boolean).join(' / ')}` }]} value={null}
          onPick={() => { setKmText(def.km ? String(def.km) : ''); setMoText(def.months ? String(def.months) : ''); }} />
      )}
      <Text style={s.note}>{valid || !nm ? 'Co wypadnie pierwsze. Przypomnę tydzień przed.' : 'Podaj, co ile km albo co ile miesięcy.'}</Text>

      {!isNew && (
        <View style={s.acts}>
          <TouchableOpacity style={s.act} onPress={replacedToday} accessibilityLabel="Wymienione dziś">
            <RotateCcw size={13} color={colors.text.primary} />
            <Text style={s.actTxt}>Wymienione dziś</Text>
          </TouchableOpacity>
          {status?.interval && (
            <TouchableOpacity style={s.act} onPress={noReminder} accessibilityLabel="Bez przypomnienia">
              <BellOff size={13} color={colors.text.secondary} />
              <Text style={[s.actTxt, { color: colors.text.secondary }]}>Bez przypomnienia</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { flex: 1, fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[2] },
  sect: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[3] },
  info: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_600SemiBold', color: c.text.primary, marginTop: spacing[2] },
  note: { fontSize: 12, lineHeight: 14, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[3] },
  act: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing[3], paddingVertical: 9, borderRadius: radius.full, backgroundColor: c.ui.in },
  actTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
}));
