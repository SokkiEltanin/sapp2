import { useMemo } from 'react';
import Svg, { Polyline } from 'react-native-svg';
import { useProfileStore } from '@/store/profileStore';
import { bmi, bmiLabel } from '@/utils/profile';
import { weightSeries, weightRange } from '@/utils/weightStats';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Footprints, ChevronRight } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useHealthStore } from '@/store/healthStore';
import { haptic } from '@/utils/haptics';
import StepsPanel from './StepsPanel';


// Kroki i ciało (2026-11-13, user: "po kliknięciu w kafelek z krokami... na górze
// kroki, niżej waga, będzie można wprowadzić, i ewentualnie inne z zegarka rzeczy,
// ale drugorzędne"). Waga: ręczne wpisy (healthStore.manualWeights) + ostatni
// odczyt z Health Connect. Od 2026-11-29 kroki = StepsPanel; od 2026-12-02 waga = karta → WeightSheet.
const pl = (n: number, d = 0) => n.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });

export default function BodySheet({ visible, onClose, onOpenWeight }: { visible: boolean; onClose: () => void; onOpenWeight: () => void }) {
  const s = makeS();
  const today = useHealthStore((st) => st.today);
  const history = useHealthStore((st) => st.history);
  const manual = useHealthStore((st) => st.manualWeights);
  const hcWeights = useHealthStore((st) => st.hcWeights);
  const heightCm = useProfileStore((st) => st.heightCm);
  const target = useProfileStore((st) => st.targetWeightKg);

  // Waga: karta → osobne okno WeightSheet (2026-12-02: wykres 30/90/365 dni, BMI, cel).
  const all = useMemo(() => weightSeries(manual, { ...history, ...(today ? { [today.date]: today } : {}) }, hcWeights), [manual, history, today, hcWeights]);
  const r30 = useMemo(() => weightRange(all, new Date(), 30), [all]);
  const last = r30.last;
  const bmiVal = bmi(last?.kg ?? null, heightCm);

  return (
    <AppBottomSheet visible={visible} onClose={onClose}>
      <View style={s.head}>
        <Footprints size={15} color={colors.text.secondary} />
        <Text style={s.title}>Kroki i ciało</Text>
      </View>

      <StepsPanel onClose={onClose} />

      <TouchableOpacity style={s.wCard} activeOpacity={0.8} onPress={() => { haptic.tap(); onOpenWeight(); }} accessibilityLabel="Waga — szczegóły">
        <View style={{ flex: 1 }}>
          <Text style={s.wLbl}>Waga{last ? ` · ${last.date.slice(8, 10)}.${last.date.slice(5, 7)}` : ''}</Text>
          <Text style={[s.wVal, !last && { color: colors.text.muted }]}>{last ? `${pl(last.kg, 1)} kg` : 'dodaj pomiar'}</Text>
          <Text style={s.wSub} numberOfLines={2}>
            {[
              r30.change != null ? `${r30.change > 0 ? '+' : ''}${pl(r30.change, 1)} kg / 30 dni` : null,
              bmiVal != null ? `BMI ${pl(bmiVal, 1)} · ${bmiLabel(bmiVal)}` : heightCm ? null : 'podaj wzrost w profilu, a policzę BMI',
              target ? `cel ${pl(target, 1)} kg` : null,
            ].filter(Boolean).join(' · ') || 'wykres, BMI, cel'}
          </Text>
        </View>
        {r30.points.length >= 2 && <Spark points={r30.points.map((p) => p.kg)} />}
        <ChevronRight size={16} color={colors.text.muted} />
      </TouchableOpacity>

      <Text style={s.section}>Z zegarka</Text>
      <View style={s.grid}>
        <View style={s.cell}><Text style={s.val}>{today?.restingHeartRate != null ? `${today.restingHeartRate}` : '—'}</Text><Text style={s.key}>tętno spoczynkowe</Text></View>
        <View style={s.cell}><Text style={s.val}>{today?.hydrationMl != null ? `${pl(today.hydrationMl / 1000, 1)} l` : '—'}</Text><Text style={s.key}>wypita woda</Text></View>
      </View>
    </AppBottomSheet>
  );
}

/** Mini-linia wagi na karcie (ostatnie 30 dni). */
function Spark({ points }: { points: number[] }) {
  const w = 64, h = 26, lo = Math.min(...points), hi = Math.max(...points), span = Math.max(0.5, hi - lo);
  const pts = points.map((v, i) => `${(i / Math.max(1, points.length - 1)) * w},${h - ((v - lo) / span) * (h - 4) - 2}`).join(' ');
  return <Svg width={w} height={h} style={{ marginRight: 4 }}><Polyline points={pts} fill="none" stroke={colors.text.primary} strokeWidth={1.8} strokeLinejoin="round" /></Svg>;
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  section: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: spacing[5], marginBottom: spacing[2] },
  wCard: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[4], padding: spacing[3], borderRadius: radius.lg, backgroundColor: c.ui.in },
  wLbl: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  wVal: { fontSize: 20, fontFamily: 'Inter_900Black', color: c.text.primary, marginTop: 2, fontVariant: ['tabular-nums'] },
  wSub: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginTop: 1 },
  grid: { flexDirection: 'row' },
  cell: { flex: 1 },
  val: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  key: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 1 },
}));
