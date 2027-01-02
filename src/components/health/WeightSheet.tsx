import { openScreen } from '@/services/nav';
import { nLat, plural } from '@/utils/plural';
import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Polyline, Circle, Line, Rect } from 'react-native-svg';
import { Scale, Trash2 } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import FormFooter from '@/components/design/FormFooter';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { SheetCard, Legend } from '@/components/design/SheetCard';
import Segmented from '@/components/design/Segmented';
import NumberInput from '@/components/design/NumberInput';
import NumPad from '@/components/design/NumPad';
import PadField from '@/components/design/PadField';
import { padPress, padValue } from '@/utils/padEntry';
import { useScrub } from './chartKit';
import { useHealthStore } from '@/store/healthStore';
import { useProfileStore } from '@/store/profileStore';
import { bmi, bmiLabel, ageOn } from '@/utils/profile';
import { weightSeries, weightRange, healthyRange, bmiScalePos, restingKcal, type WeightPoint } from '@/utils/weightStats';
import { todayISO } from '@/utils/date';
import { haptic } from '@/utils/haptics';
import { offerUndo } from '@/services/undo';

// Waga (2026-12-02, user: "wagę jak klikam — 30 dni i BMI; w profilu podstawowe dane pod BMI"). Otwierana z karty
// Waga w oknie "Kroki i ciało". Wybrany pomiar (domyślnie ostatni), wykres 30 / 90 / 365 dni — stuknij albo
// przeciągnij (najbliższy pomiar), pas zdrowej wagi (BMI 18,5–24,9) i linia celu (profil: waga docelowa, do zmiany
// tutaj). BMI ze skalą, zdrowa waga dla wzrostu, spoczynkowe zapotrzebowanie (Mifflin–St Jeor: płeć, wiek, wzrost).
// Wpis wagi + ostatnie wpisy z usuwaniem. Liczby: utils/weightStats.ts.
const pl = (n: number, d = 1) => n.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });
const dm = (ymd: string) => `${ymd.slice(8, 10)}.${ymd.slice(5, 7)}`;
const RANGES = [{ key: '30', label: '30 dni' }, { key: '90', label: '90 dni' }, { key: '365', label: 'rok' }];
const BMI_SEGS = [
  { from: 15, to: 18.5, color: colors.text.muted, label: 'niedowaga' },
  { from: 18.5, to: 25, color: colors.accent.green, label: 'norma' },
  { from: 25, to: 30, color: colors.accent.orange, label: 'nadwaga' },
  { from: 30, to: 35, color: colors.accent.redTxt, label: 'otyłość' },
];

export default function WeightSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const today = useHealthStore((st) => st.today);
  const history = useHealthStore((st) => st.history);
  const manual = useHealthStore((st) => st.manualWeights);
  const hcWeights = useHealthStore((st) => st.hcWeights);
  const heightCm = useProfileStore((st) => st.heightCm);
  const sex = useProfileStore((st) => st.sex);
  const birth = useProfileStore((st) => st.birthDate);
  const target = useProfileStore((st) => st.targetWeightKg);

  const [range, setRange] = useState('30');
  const n = Number(range);
  const all = useMemo(() => weightSeries(manual, { ...history, ...(today ? { [today.date]: today } : {}) }, hcWeights), [manual, history, today, hcWeights]);
  const r = useMemo(() => weightRange(all, new Date(), n), [all, n]);

  const [sel, setSel] = useState<WeightPoint | null>(null);
  useEffect(() => { if (visible) setSel(null); }, [visible, range]);
  const shown = sel ?? r.last;
  const bmiVal = bmi(shown?.kg ?? null, heightCm);
  const healthy = healthyRange(heightCm);
  const age = ageOn(birth);
  const kcal = restingKcal(r.last?.kg ?? null, heightCm, age, sex);

  // Oś wykresu: dni zakresu, kg z pomiarów (+ cel i pas zdrowej wagi, gdy blisko).
  const startMs = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - (n - 1)).getTime();
  const idxOf = (ymd: string) => Math.round((new Date(`${ymd}T00:00:00`).getTime() - startMs) / 86400000);
  const ks = r.points.map((p) => p.kg).concat(target ? [target] : []);
  const lo = ks.length ? Math.floor(Math.min(...ks) - 1) : 0, hi = ks.length ? Math.ceil(Math.max(...ks) + 1) : 1;
  const [w, setW] = useState(0);
  const H = 140;
  const x = (i: number) => ((i + 0.5) / n) * w;
  const y = (kg: number) => H - ((kg - lo) / Math.max(1, hi - lo)) * H;
  const scrub = useScrub(n, (i) => {
    if (!r.points.length) return;
    const best = r.points.reduce((a, p) => (Math.abs(idxOf(p.date) - i) < Math.abs(idxOf(a.date) - i) ? p : a));
    setSel(best);
  });

  // Wpis z klawiatury pod wykresem (2026-12-25; wcześniej liczba przesuwana palcem na samym dole okna): przycisk
  // przypięty na dole rozwija pole i klawiaturę, bez przewijania.
  const [entry, setEntry] = useState(false);
  const [kgText, setKgText] = useState('');
  useEffect(() => { setEntry(false); setKgText(''); }, [visible]);
  const kgVal = padValue(kgText) ?? 0;
  const canAdd = kgVal > 20 && kgVal < 400;
  const diff = canAdd && r.last ? Math.round((kgVal - r.last.kg) * 10) / 10 : null;
  const submit = () => {
    if (!canAdd) return;
    haptic.success();
    useHealthStore.getState().addWeight(Math.round(kgVal * 10) / 10, todayISO());
    setEntry(false); setKgText(''); setSel(null);
  };
  const footer = (
    <View style={{ gap: spacing[2] }}>
      {entry && (
        <>
          <PadField label="Dzisiejsza waga" unit="kg" text={kgText} on onPress={() => {}}
            note={diff != null ? `${diff > 0 ? '+' : ''}${pl(diff)} kg od ostatniego${Math.abs(diff) > r.last!.kg * 0.1 ? ', na pewno?' : ''}` : r.last ? `ostatnio ${pl(r.last.kg)}` : null}
            bad={diff != null && Math.abs(diff) > r.last!.kg * 0.1} />
          <NumPad onHide={() => setEntry(false)} onKey={(k) => setKgText((t) => padPress(t, k, { decimals: 1, maxInt: 3 }))} onClear={() => setKgText('')} onEnter={submit} paste={{ decimals: 1, maxInt: 3, set: setKgText }} />
        </>
      )}
      {entry ? <FormFooter onCancel={() => { setEntry(false); setKgText(''); }} onSave={submit} ok={canAdd} miss="Wpisz wagę" /> : (
        <TouchableOpacity style={s.addBtn} onPress={() => { haptic.tap(); setEntry(true); }} activeOpacity={0.8}>
          <Text style={s.addLabel}>Wpisz wagę</Text>
        </TouchableOpacity>
      )}
    </View>
  );
  const recent = [...manual].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  const isLast = !sel || sel.date === r.last?.date;

  return (
    <AppBottomSheet visible={visible} onClose={onClose} footer={footer} maxHeightRatio={0.92}>
      <View style={s.head}><Scale size={15} color={colors.text.secondary} /><Text style={s.title}>Waga</Text></View>

      <View style={s.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.dayLbl}>{shown ? `${isLast ? 'ostatni pomiar' : 'pomiar'} · ${dm(shown.date)}${shown.src === 'hc' ? ' · zegarek' : ''}` : 'brak pomiarów'}</Text>
          <Text style={[s.big, !shown && { color: colors.text.muted }]}>{shown ? `${pl(shown.kg)} kg` : '—'}</Text>
          <Text style={s.sub}>
            {r.change != null ? `${r.change > 0 ? '+' : ''}${pl(r.change)} kg w ${n === 365 ? 'roku' : `${n} dni`}` : 'zmiana pojawi się po 2 pomiarach'}
            {r.perWeek != null ? ` · ${r.perWeek > 0 ? '+' : ''}${pl(r.perWeek)} kg/tydz.` : ''}
          </Text>
        </View>
      </View>
      <View style={s.caps}>
        {bmiVal != null && <View style={s.cap}><Text style={s.capTxt}>BMI {pl(bmiVal)} · {bmiLabel(bmiVal)}</Text></View>}
        <View style={[s.cap, s.capBtn, s.targetCap]}>
          <Text style={s.capTxt}>cel</Text>
          <NumberInput value={target ?? undefined} onChangeValue={(v) => useProfileStore.getState().setProfile({ targetWeightKg: v && v > 20 && v < 400 ? Math.round(v * 10) / 10 : null })}
            placeholder="—" style={s.targetInput} accessibilityLabel="Waga docelowa" />
          <Text style={s.capTxt}>kg{target && r.last ? ` · zostało ${pl(Math.abs(r.last.kg - target))}` : ''}</Text>
        </View>
      </View>

      <View style={s.segWrap}><Segmented options={RANGES} activeKey={range} onChange={setRange} /></View>
      <SheetCard title="Pomiary · stuknij punkt" right={<Legend items={[
        ...(healthy ? [{ color: 'rgba(34,197,94,0.35)', label: 'zdrowa waga' }] : []),
        ...(target ? [{ color: colors.text.muted, label: 'cel', line: true }] : []),
      ]} />}>
        {r.points.length === 0 ? (
          <Text style={s.note}>Brak pomiarów w tym okresie. Wpisz wagę przyciskiem na dole albo zważ się wagą połączoną z Health Connect.</Text>
        ) : (
          <View style={{ height: H }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
            {w > 0 && (
              <Svg width={w} height={H} pointerEvents="none">
                {healthy && healthy[1] > lo && healthy[0] < hi && (
                  <Rect x={0} width={w} y={y(Math.min(hi, healthy[1]))} height={Math.max(0, y(Math.max(lo, healthy[0])) - y(Math.min(hi, healthy[1])))} fill="rgba(34,197,94,0.10)" />
                )}
                {[lo, (lo + hi) / 2, hi].map((v) => <Line key={v} x1={0} x2={w} y1={y(v)} y2={y(v)} stroke={colors.ui.in2} strokeWidth={1} />)}
                {target != null && target >= lo && target <= hi && <Line x1={0} x2={w} y1={y(target)} y2={y(target)} stroke={colors.text.muted} strokeWidth={1} strokeDasharray="4 4" />}
                {shown && idxOf(shown.date) >= 0 && <Line x1={x(idxOf(shown.date))} x2={x(idxOf(shown.date))} y1={0} y2={H} stroke={colors.ui.dim} strokeWidth={1} />}
                <Polyline points={r.points.map((p) => `${x(idxOf(p.date))},${y(p.kg)}`).join(' ')} fill="none" stroke={colors.text.primary} strokeWidth={2} strokeLinejoin="round" />
                {r.points.map((p) => {
                  const on = shown?.date === p.date;
                  return <Circle key={p.date} cx={x(idxOf(p.date))} cy={y(p.kg)} r={on ? 5.5 : 3} fill={on ? colors.text.bright : colors.text.primary} stroke={colors.ui.in} strokeWidth={on ? 2 : 0} />;
                })}
              </Svg>
            )}
            <Text style={[s.yLbl, { top: -2 }]} pointerEvents="none">{hi} kg</Text>
            <Text style={[s.yLbl, { bottom: -2 }]} pointerEvents="none">{lo} kg</Text>
            {/* warstwa dotyku na wierzchu: stuknij / przeciągnij = najbliższy pomiar */}
            <View style={StyleSheet.absoluteFill} {...scrub} />
          </View>
        )}
        {r.points.length > 0 && (
          <View style={s.minmax}>
            <Text style={s.mmTxt}>min {pl(r.min!)} kg</Text>
            <Text style={s.mmTxt}>{r.points.length} {plural(r.points.length, 'pomiar', 'pomiary', 'pomiarów')}</Text>
            <Text style={s.mmTxt}>max {pl(r.max!)} kg</Text>
          </View>
        )}
      </SheetCard>

      {/* BMI */}
      <SheetCard title="BMI" right={heightCm ? <Text style={s.cardHint}>{heightCm} cm{age != null ? ` · ${nLat(age)}` : ''}</Text> : undefined}>
        {bmiVal != null ? (
          <>
            <View style={s.bmiRow}>
              <Text style={s.bmiBig}>{pl(bmiVal)}</Text>
              <Text style={[s.bmiLbl, { color: BMI_SEGS.find((g) => bmiVal >= g.from && bmiVal < g.to)?.color ?? colors.accent.redTxt }]}>{bmiLabel(bmiVal)}</Text>
            </View>
            <View style={s.scale}>
              {BMI_SEGS.map((g) => <View key={g.label} style={{ flex: g.to - g.from, height: 8, backgroundColor: g.color, opacity: 0.55 }} />)}
              <View style={[s.marker, { left: `${bmiScalePos(bmiVal) * 100}%` }]} />
            </View>
            <View style={s.scaleLbls}>{['15', '18,5', '25', '30', '35'].map((t) => <Text key={t} style={s.scaleLbl}>{t}</Text>)}</View>
            {healthy && <Text style={s.line}>Zdrowa waga dla {heightCm} cm: <Text style={s.lineB}>{healthy[0]}–{healthy[1]} kg</Text></Text>}
            {kcal != null && <Text style={s.line}>Spoczynkowe zapotrzebowanie: <Text style={s.lineB}>ok. {kcal.toLocaleString('pl-PL')} kcal/dzień</Text></Text>}
          </>
        ) : null}
        {(!heightCm || !sex || age == null) && (
          <View style={{ gap: spacing[2] }}>
            <Text style={s.note}>Brakuje w profilu: {[!heightCm && 'wzrost (BMI)', !sex && 'płeć', age == null && 'datę urodzenia'].filter(Boolean).join(', ')}{!sex || age == null ? ' — wtedy policzę też zapotrzebowanie kcal' : ''}.</Text>
            <TouchableOpacity style={s.profBtn} activeOpacity={0.8} onPress={() => { haptic.tap(); onClose(); openScreen('/settings?section=konto'); }}>
              <Text style={s.profTxt}>Uzupełnij profil</Text>
            </TouchableOpacity>
          </View>
        )}
      </SheetCard>

      <View style={{ height: spacing[3] }} />
      {recent.map((m) => (
        <View key={m.at} style={s.histRow}>
          <Text style={s.histDate}>{dm(m.date)}</Text>
          <Text style={s.histVal}>{pl(m.kg)} kg</Text>
          <TouchableOpacity onPress={() => {
            haptic.tap(); useHealthStore.getState().removeWeight(m.at);
            offerUndo(`Usunięto wagę ${pl(m.kg)} kg`, () => useHealthStore.setState((st) => (st.manualWeights.some((x) => x.at === m.at) ? st : { manualWeights: [...st.manualWeights, m] })));
          }} hitSlop={8} accessibilityLabel="Usuń wagę">
            <Trash2 size={13} color={colors.text.muted} />
          </TouchableOpacity>
        </View>
      ))}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  profBtn: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.ui.in2 },
  profTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.bright },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginTop: spacing[3] },
  dayLbl: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  big: { fontSize: 40, lineHeight: 46, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -1.2, fontVariant: ['tabular-nums'] },
  sub: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  caps: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2], alignItems: 'center' },
  cap: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: c.ui.in, borderWidth: 1, borderColor: c.ui.in },
  capBtn: { borderStyle: 'dashed', borderColor: c.ui.dim },
  capTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  targetCap: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 0, alignSelf: 'flex-start' },
  targetInput: { width: 44, paddingVertical: 4, fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, textAlign: 'center' },
  segWrap: { marginTop: spacing[4] },
  cardHint: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  yLbl: { position: 'absolute', left: 0, fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  minmax: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing[2] },
  mmTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  note: { fontSize: 12, lineHeight: 15, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },
  bmiRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[2] },
  bmiBig: { fontSize: 30, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },
  bmiLbl: { fontSize: 13, fontFamily: 'Inter_800ExtraBold' },
  scale: { flexDirection: 'row', borderRadius: 4, overflow: 'visible', marginTop: spacing[2] },
  marker: { position: 'absolute', top: -4, width: 4, height: 16, marginLeft: -2, borderRadius: 2, backgroundColor: c.text.bright },
  scaleLbls: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  scaleLbl: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  line: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: spacing[2] },
  lineB: { fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  addBtn: { alignItems: 'center', paddingVertical: spacing[3], borderRadius: radius.md, backgroundColor: c.text.bright },
  addLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.ui.in2 },
  histDate: { width: 48, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  histVal: { flex: 1, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
}));
