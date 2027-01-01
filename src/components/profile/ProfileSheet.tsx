import { nLat } from '@/utils/plural';
import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity } from 'react-native';
import { CalendarDays } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { PadPill } from '@/components/vehicles/Pills';
import { usePadForm, PadFooter } from '@/components/design/usePadForm';
import { padText, padValue } from '@/utils/padEntry';
import { useProfileStore } from '@/store/profileStore';
import { openPicker } from '@/services/picker';
import { ageOn, bmi, bmiLabel } from '@/utils/profile';
import { useHealthStore } from '@/store/healthStore';
import { weightSeries, healthyRange, restingKcal } from '@/utils/weightStats';
import { haptic } from '@/utils/haptics';

// Edycja profilu (2026-11-17) — Ustawienia → Profil i konto. Zapis od razu przy zmianie.
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function ProfileSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const p = useProfileStore();
  const [name, setName] = useState(p.name);
  useEffect(() => { if (visible) setName(useProfileStore.getState().name); }, [visible]);
  const age = ageOn(p.birthDate);
  // Ostatni pomiar wagi (ręczny albo z zegarka) — "Waga teraz" zapisuje nowy pomiar z dzisiejszą datą.
  const manual = useHealthStore((st) => st.manualWeights);
  const hcWeights = useHealthStore((st) => st.hcWeights);
  const hToday = useHealthStore((st) => st.today);
  const hHistory = useHealthStore((st) => st.history);
  const lastKg = useMemo(() => {
    const all = weightSeries(manual, { ...hHistory, ...(hToday ? { [hToday.date]: hToday } : {}) }, hcWeights);
    return all.length ? all[all.length - 1].kg : null;
  }, [manual, hHistory, hToday]);
  // Liczby na klawiaturze arkusza (2026-12-26, jak w oknie Waga); waga zapisuje się przy zamknięciu, wzrost i cel od razu.
  const [hText, setHText] = useState('');
  const [wText, setWText] = useState('');
  const [tText, setTText] = useState('');
  useEffect(() => { if (visible) { const q = useProfileStore.getState(); setHText(padText(q.heightCm, 0)); setWText(padText(lastKg, 1)); setTText(padText(q.targetWeightKg, 1)); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const weightNow = padValue(wText) ?? undefined;
  const live = (cur: string, set: (t: string) => void, save: (n: number | null) => void) => (a: string | ((t: string) => string)) => { const t = typeof a === 'function' ? a(cur) : a; set(t); save(padValue(t)); };
  const pad = usePadForm(visible, {
    h: { label: 'Wzrost', unit: 'cm', text: hText, set: live(hText, setHText, (n) => p.setProfile({ heightCm: n && n >= 50 && n < 260 ? n : null })), maxInt: 3 },
    w: { label: 'Waga teraz', unit: 'kg', text: wText, set: setWText, decimals: 1, maxInt: 3 },
    t: { label: 'Waga docelowa', unit: 'kg', text: tText, set: live(tText, setTText, (n) => p.setProfile({ targetWeightKg: n && n > 20 && n < 400 ? Math.round(n * 10) / 10 : null })), decimals: 1, maxInt: 3 },
  });
  const saveWeight = () => {
    if (weightNow == null || !(weightNow > 20 && weightNow < 400) || weightNow === lastKg) return;
    haptic.success();
    useHealthStore.getState().addWeight(Math.round(weightNow * 10) / 10, ymd(new Date()));
  };
  const bmiVal = bmi(weightNow ?? lastKg, p.heightCm);
  const healthy = healthyRange(p.heightCm);
  const kcal = restingKcal(weightNow ?? lastKg, p.heightCm, age, p.sex);

  const pickBirth = () => openPicker({
    value: p.birthDate ? new Date(`${p.birthDate}T12:00:00`) : new Date(2000, 0, 1),
    mode: 'date', maximumDate: new Date(), title: 'Data urodzenia',
    onChange: (ev, d) => { if (ev.type === 'set' && d) { haptic.tap(); p.setProfile({ birthDate: ymd(d) }); } },
  });

  return (
    <AppBottomSheet visible={visible} onClose={() => { if (name.trim() !== p.name) p.setProfile({ name: name.trim() }); saveWeight(); onClose(); }} footer={pad.bar ? <PadFooter pad={pad} /> : undefined}
      header={<Text style={s.title}>Profil</Text>}>
      <Text style={s.label}>Imię</Text>
      <TextInput value={name} onChangeText={setName} onBlur={() => p.setProfile({ name: name.trim() })} placeholder="Jak masz na imię?" placeholderTextColor={colors.text.muted} style={s.input} />

      <Text style={s.label}>Data urodzenia</Text>
      <TouchableOpacity style={s.dateBtn} onPress={pickBirth} activeOpacity={0.8}>
        <CalendarDays size={16} color={colors.text.secondary} />
        <Text style={[s.dateTxt, !p.birthDate && { color: colors.text.muted }]}>
          {p.birthDate ? `${p.birthDate.slice(8, 10)}.${p.birthDate.slice(5, 7)}.${p.birthDate.slice(0, 4)}${age != null ? ` · ${nLat(age)}` : ''}` : 'wybierz datę'}
        </Text>
      </TouchableOpacity>

      {/* Dane pod BMI i zapotrzebowanie (2026-12-02, user: "w profilu wszystkie podstawowe dane pod BMI"). */}
      <Text style={s.label}>Płeć</Text>
      <View style={s.row}>
        {([['m', 'Mężczyzna'], ['f', 'Kobieta']] as const).map(([k, l]) => (
          <TouchableOpacity key={k} style={[s.chip, p.sex === k && s.chipOn]} onPress={() => { haptic.select(); p.setProfile({ sex: p.sex === k ? null : k }); }} accessibilityLabel={l}>
            <Text style={[s.chipTxt, p.sex === k && s.chipTxtOn]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={s.label}>Wzrost i waga</Text>
      <View style={s.row}>
        <PadPill flex pre="wzrost" suf="cm" text={hText} placeholder="np. 180" label="Wzrost" on={pad.active === 'h'} onPress={() => pad.open('h')} />
        <PadPill flex pre="teraz" suf="kg" text={wText} placeholder="np. 78,4" label="Waga teraz" on={pad.active === 'w'} onPress={() => pad.open('w')} />
      </View>
      <View style={[s.row, { marginTop: spacing[2] }]}>
        <PadPill flex pre="waga docelowa" suf="kg" text={tText} placeholder="opcjonalnie" label="Waga docelowa" on={pad.active === 't'} onPress={() => pad.open('t')} />
      </View>

      {bmiVal != null && (
        <View style={s.bmiBox}>
          <Text style={s.bmiTxt}>BMI {bmiVal.toLocaleString('pl-PL')} · {bmiLabel(bmiVal)}{healthy ? ` · zdrowa waga ${healthy[0]}–${healthy[1]} kg` : ''}</Text>
          {kcal != null && <Text style={s.bmiSub}>spoczynkowo ok. {kcal.toLocaleString('pl-PL')} kcal/dzień</Text>}
        </View>
      )}

      <Text style={s.note}>Urodziny pojawią się w „Najbliższych eventach” na Starcie. Wzrost, waga, płeć i wiek liczą BMI, zdrową wagę i zapotrzebowanie w oknie Waga (Daily → Kroki → Waga). „Waga teraz” zapisuje dzisiejszy pomiar. Dane synchronizują się z komputerem.</Text>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright, paddingBottom: spacing[2] },
  label: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[3], marginBottom: spacing[2] },
  input: { borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: 10, fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text.primary },
  dateBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: 11 },
  dateTxt: { fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text.primary },
  row: { flexDirection: 'row', gap: spacing[2] },
  chip: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.ui.in },
  chipOn: { backgroundColor: c.text.bright },
  chipTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary },
  bmiBox: { marginTop: spacing[3], padding: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  bmiTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  bmiSub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: 2 },
  note: { fontSize: 12, lineHeight: 16, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[4] },
}));
