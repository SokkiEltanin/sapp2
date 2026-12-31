import { isEn } from '@/i18n';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Check, Pencil, Wrench, Cog, Filter, Disc, CircleDot, BatteryLow, Droplets, Snowflake, Zap, Flame, Ruler, Link } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { LampIcon } from './CarLamps';
import { logMaintenance } from '@/services/vehicleFuelLog';
import { renewMaintenance, odometerOf, type VehicleLamp } from '@/utils/vehicleDeadlines';
import type { Vehicle, VehicleMaintenance } from '@/types/vehicles';
import { toDash } from '@/utils/odoSwap';
import { haptic } from '@/utils/haptics';
import { todayISO } from '@/utils/date';

// Kontrolki przy aucie (2026-12-13, user: „każda kontrolka ma po kliknięciu otwierać panel z tym, co do zrobienia”).
// Termin (przegląd/OC/olej) → DeadlineSheet, część → PartSheet, praca z interwałem (rozrząd, klocki…) → WorkDueSheet
// niżej. Więcej kontrolek niż mieści się przy aucie → „+N” → LampListSheet. Logika: utils/vehicleDeadlines.ts vehicleLamps.

export const LAMP_COLOR = { late: colors.accent.redTxt, soon: colors.accent.orange } as const;

/** Ikona kontrolki z nazwy pracy/części (rozrząd = zębatka, filtr = lejek, klocki = tarcza…). */
export function LampGlyph({ lamp, size, color }: { lamp: VehicleLamp; size: number; color: string }) {
  if (lamp.target.type === 'deadline') return <LampIcon kind={lamp.target.kind} size={size} color={color} />;
  const n = lamp.label.toLowerCase();
  const I = /łańcuch|napęd|pasek/.test(n) ? Link
    : /rozrz|przerzut/.test(n) ? Cog
    : /filtr/.test(n) ? Filter
    : /klock|tarcz|hamul/.test(n) && !/płyn/.test(n) ? Disc
    : /opon|koł/.test(n) ? CircleDot
    : /akumul/.test(n) ? BatteryLow
    : /klima/.test(n) ? Snowflake
    : /świec/.test(n) ? Zap
    : /lpg|gaz/.test(n) ? Flame
    : /płyn|olej/.test(n) ? Droplets
    : /geometr/.test(n) ? Ruler
    : Wrench;
  return <I size={size} color={color} strokeWidth={2.2} />;
}

const fmt = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
const pl = (n: number) => Math.round(n).toLocaleString('pl-PL');

/** Panel pracy z interwałem: co, kiedy ostatnio, co ile, ile zostało; „Zrobione dziś” = nowy wpis w książce. */
export function WorkDueSheet({ vehicle, lamp, onClose, onEdit }: {
  vehicle: Vehicle | null; lamp: VehicleLamp | null; onClose: () => void; onEdit: (m: VehicleMaintenance) => void;
}) {
  const s = makeS();
  const m = lamp?.target.type === 'work' ? lamp.target.entry : null;
  const done = () => {
    if (!vehicle || !m) return;
    haptic.success();
    logMaintenance(vehicle.id, renewMaintenance(m, todayISO(), odometerOf(vehicle)));
    onClose();
  };
  const every = m ? [m.intervalKm ? `${pl(m.intervalKm)} km` : null, m.intervalMonths ? `${m.intervalMonths} mies.` : null].filter(Boolean).join(isEn ? ' or ' : ' albo ') : '';
  return (
    <AppBottomSheet visible={!!m && !!vehicle} onClose={onClose} footer={
      <TouchableOpacity style={s.saveBtn} onPress={done} activeOpacity={0.85}>
        <Check size={16} color={colors.bg.primary} />
        <Text style={s.saveLabel}>Zrobione dziś</Text>
      </TouchableOpacity>
    }>
      {lamp && m && (
        <>
          <View style={s.head}>
            <View style={[s.dot, { backgroundColor: lamp.tone === 'missing' ? colors.text.muted : LAMP_COLOR[lamp.tone] }]}>
              <LampGlyph lamp={lamp} size={16} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{m.label}</Text>
              <Text style={[s.status, { color: lamp.tone === 'late' ? colors.accent.redTxt : colors.accent.orange }]}>{lamp.tone === 'late' ? 'Po terminie' : 'Niedługo'} · {lamp.text}</Text>
            </View>
          </View>
          <Text style={s.sect}>Co zrobić</Text>
          <Text style={s.info}>{m.label}{every ? ` — zalecane co ${every} (co pierwsze).` : '.'} Po wykonaniu stuknij „Zrobione dziś” — licznik przypomnienia zacznie się od nowa.</Text>
          <Text style={s.sect}>Ostatnio</Text>
          <Text style={s.info}>{fmt(m.date.slice(0, 10))}{m.odometerKm != null ? ` · ${pl(toDash(vehicle!, m.date, m.odometerKm))} km` : ''}{lamp.due?.dueDate ? `\nTermin: ${fmt(lamp.due.dueDate)}${lamp.due.byKm ? ' (z przebiegu)' : ''}` : ''}</Text>
          <TouchableOpacity style={s.act} onPress={() => { haptic.tap(); onEdit(m); }} activeOpacity={0.8}>
            <Pencil size={13} color={colors.text.primary} />
            <Text style={s.actTxt}>Szczegóły / zmień interwał</Text>
          </TouchableOpacity>
        </>
      )}
    </AppBottomSheet>
  );
}

/** Wszystkie kontrolki (gdy przy aucie się nie mieszczą). */
export function LampListSheet({ lamps, open, onClose, onPick }: { lamps: VehicleLamp[]; open: boolean; onClose: () => void; onPick: (l: VehicleLamp) => void }) {
  const s = makeS();
  return (
    <AppBottomSheet visible={open} onClose={onClose} header={<Text style={s.title}>Kontrolki</Text>}>
      {lamps.map((l) => (
        <TouchableOpacity key={l.key} style={s.row} onPress={() => { haptic.tap(); onPick(l); }} activeOpacity={0.7}>
          <View style={[s.dot, l.tone === 'missing' ? s.dotOff : { backgroundColor: LAMP_COLOR[l.tone] }]}>
            <LampGlyph lamp={l} size={15} color={l.tone === 'missing' ? colors.text.muted : '#FFFFFF'} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.rowTitle}>{l.label}</Text>
            <Text style={[s.rowSub, l.tone !== 'missing' && { color: LAMP_COLOR[l.tone] }]} numberOfLines={1}>{l.text}</Text>
          </View>
        </TouchableOpacity>
      ))}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  dot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dotOff: { borderWidth: 1, borderColor: c.border.default },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  status: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', marginTop: 2 },
  sect: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[4] },
  info: { fontSize: 13, lineHeight: 19, fontFamily: 'Inter_600SemiBold', color: c.text.primary, marginTop: spacing[1] },
  act: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, marginTop: spacing[4], marginBottom: spacing[2] },
  actTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  saveLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: spacing[3], borderBottomWidth: 1, borderBottomColor: c.ui.line },
  rowTitle: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  rowSub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
}));
