import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, type GestureResponderEvent } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import Segmented from '@/components/design/Segmented';
import { useHealthStore } from '@/store/healthStore';
import { useProfileStore } from '@/store/profileStore';
import { haptic } from '@/utils/haptics';
import { DEFAULT_STEPS_GOAL, stepsDays, stepsSummary, stepsKm, stepsMinutes, peakHour, type StepsDay } from '@/utils/stepsStats';

// Kroki — górna część okna "Kroki i ciało" (2026-11-29, user: "w Daily kroki — ładniej, lepsze wykresy, żeby było
// klikalne"). Wybrany dzień (domyślnie dziś): liczba, pierścień celu, km / minuty marszu, cel do zmiany. Wykres
// 7 / 30 dni — stuknij albo przeciągnij palcem po słupkach (wibracja na każdym dniu), linia celu, zielone = cel.
// Pod spodem godziny wybranego dnia (też do przeciągania). Na dole kapsułki: średnio, najlepszy (stuknij = pokaż),
// dni z celem, seria. Liczby: utils/stepsStats.ts.

const pl = (n: number) => Math.round(n).toLocaleString('pl-PL');
const plKm = (n: number) => n.toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const GOAL_PRESETS = [6000, 8000, 10000, 12000];

/** Przeciąganie palcem po rzędzie słupków: indeks z pozycji X (dzieci mają pointerEvents="none"). */
function useScrub(count: number, onPick: (i: number) => void) {
  const [w, setW] = useState(1);
  const at = (e: GestureResponderEvent) => Math.max(0, Math.min(count - 1, Math.floor((e.nativeEvent.locationX / w) * count)));
  const last = useRef(-1);
  return {
    onLayout: (e: { nativeEvent: { layout: { width: number } } }) => setW(Math.max(1, e.nativeEvent.layout.width)),
    onStartShouldSetResponder: () => true,
    onResponderTerminationRequest: () => true,
    onResponderGrant: (e: GestureResponderEvent) => { last.current = at(e); haptic.tap(); onPick(last.current); },
    onResponderMove: (e: GestureResponderEvent) => { const i = at(e); if (i !== last.current) { last.current = i; haptic.tick(); onPick(i); } },
  };
}

function Ring({ pct, size = 62 }: { pct: number; size?: number }) {
  const s = makeS();
  const sw = 6, r = (size - sw) / 2, c = 2 * Math.PI * r;
  const done = pct >= 1;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border.default} strokeWidth={sw} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={done ? colors.accent.green : colors.text.bright} strokeWidth={sw} fill="none"
          strokeDasharray={`${c * Math.min(1, pct)} ${c}`} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Text style={[s.ringTxt, done && { color: colors.accent.green }]}>{Math.round(pct * 100)}%</Text>
    </View>
  );
}

export default function StepsPanel() {
  const s = makeS();
  const today = useHealthStore((st) => st.today);
  const history = useHealthStore((st) => st.history);
  const heightCm = useProfileStore((st) => st.heightCm);
  const goalRaw = useProfileStore((st) => st.stepsGoal);
  const goal = goalRaw && goalRaw > 0 ? goalRaw : DEFAULT_STEPS_GOAL;

  const [range, setRange] = useState<'7' | '30'>('7');
  const n = range === '7' ? 7 : 30;
  const snaps = useMemo(() => ({ ...history, ...(today ? { [today.date]: today } : {}) }), [history, today]);
  const days = useMemo(() => stepsDays(snaps, new Date(), n), [snaps, n]);
  const sum = useMemo(() => stepsSummary(days, goal), [days, goal]);

  const [selKey, setSelKey] = useState<string | null>(null);
  const sel: StepsDay = days.find((d) => d.key === selKey) ?? days[days.length - 1];
  const isToday = sel.key === days[days.length - 1].key;
  const [hour, setHour] = useState<number | null>(null);
  useEffect(() => { setHour(null); }, [sel.key]);

  const [goalEdit, setGoalEdit] = useState(false);
  const [goalText, setGoalText] = useState('');
  const saveGoal = (v: number) => {
    if (!(v >= 500 && v <= 100000)) return;
    haptic.success();
    useProfileStore.getState().setProfile({ stepsGoal: Math.round(v) });
    setGoalEdit(false);
  };

  const steps = sel.steps ?? 0;
  const maxV = Math.max(goal * 1.15, ...days.map((d) => d.steps ?? 0));
  const dayScrub = useScrub(days.length, (i) => setSelKey(days[i].key));
  const hourly = sel.hourly;
  const hourMax = Math.max(1, ...(hourly ?? [0]));
  const hourScrub = useScrub(24, (h) => setHour(h));
  const peak = peakHour(hourly);
  const shownHour = hour ?? peak;
  const dayLabel = isToday ? 'dziś' : `${sel.wd} ${String(sel.dayNum).padStart(2, '0')}.${sel.key.slice(5, 7)}`;

  return (
    <View>
      {/* Wybrany dzień */}
      <View style={s.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.dayLbl}>{dayLabel}</Text>
          <Text style={[s.big, sel.steps == null && { color: colors.text.muted }]}>{sel.steps != null ? pl(steps) : '—'}</Text>
        </View>
        <Ring pct={steps / goal} />
      </View>
      <View style={s.caps}>
        <View style={s.cap}><Text style={s.capTxt}>≈ {plKm(stepsKm(steps, heightCm))} km</Text></View>
        <View style={s.cap}><Text style={s.capTxt}>≈ {stepsMinutes(steps)} min marszu</Text></View>
        <TouchableOpacity style={[s.cap, s.capBtn]} onPress={() => { haptic.tap(); setGoalText(String(goal)); setGoalEdit((v) => !v); }} accessibilityLabel="Zmień cel kroków">
          <Text style={s.capTxt}>{steps >= goal ? 'cel zrobiony' : `do celu ${pl(goal - steps)}`} · cel {pl(goal)}</Text>
        </TouchableOpacity>
      </View>
      {goalEdit && (
        <View style={s.goalBox}>
          {GOAL_PRESETS.map((g) => (
            <TouchableOpacity key={g} style={[s.chip, g === goal && s.chipOn]} onPress={() => saveGoal(g)}>
              <Text style={[s.chipTxt, g === goal && s.chipTxtOn]}>{pl(g)}</Text>
            </TouchableOpacity>
          ))}
          <View style={[s.chip, s.goalInput]}>
            <TextInput value={goalText} onChangeText={setGoalText} keyboardType="number-pad" returnKeyType="done" style={s.input}
              onSubmitEditing={() => saveGoal(Number(goalText.replace(/\D/g, '')))} placeholder="własny" placeholderTextColor={colors.text.muted} accessibilityLabel="Własny cel kroków" />
          </View>
        </View>
      )}

      {/* Dni */}
      <View style={s.segWrap}>
        <Segmented options={[{ key: '7', label: '7 dni' }, { key: '30', label: '30 dni' }]} activeKey={range} onChange={(k) => { setRange(k as '7' | '30'); setSelKey(null); }} />
      </View>
      <View style={s.legend}>
        <Text style={s.section}>Dni · stuknij albo przeciągnij</Text>
        <View style={s.legendGoal}><View style={s.legendDash} /><Text style={s.legendTxt}>cel {pl(goal)}</Text></View>
      </View>
      <View style={s.chart} {...dayScrub}>
        <View pointerEvents="none" style={[s.goalLine, { bottom: `${(goal / maxV) * 100}%` }]} />
        {days.map((d) => {
          const on = d.key === sel.key;
          const met = (d.steps ?? 0) >= goal;
          return (
            <View key={d.key} pointerEvents="none" style={[s.col, { marginHorizontal: n === 7 ? 6 : 1.5 }]}>
              {d.steps != null && d.steps > 0
                ? <View style={[s.bar, { height: `${Math.max(3, (d.steps / maxV) * 100)}%` }, met && s.barMet, on && s.barOn, on && met && s.barOnMet]} />
                : <View style={[s.none, on && { backgroundColor: colors.text.bright }]} />}
            </View>
          );
        })}
      </View>
      <View style={s.axis} pointerEvents="none">
        {days.map((d, i) => {
          const show = n === 7 || (days.length - 1 - i) % 7 === 0 || d.key === sel.key;
          if (!show) return null;
          return <Text key={d.key} style={[s.axisTxt, { left: `${((i + 0.5) / n) * 100}%` }, d.key === sel.key && s.axisOn]} numberOfLines={1}>{n === 7 ? d.wd : String(d.dayNum)}</Text>;
        })}
      </View>

      {/* Godziny wybranego dnia */}
      <View style={s.hourHead}>
        <Text style={s.section}>Godziny · {dayLabel}</Text>
        <Text style={s.hourInfo} numberOfLines={1}>
          {hourly && shownHour != null
            ? `${hour == null ? 'najwięcej ' : ''}${shownHour}:00–${shownHour + 1}:00 · ${pl(hourly[shownHour])}`
            : hourly ? 'bez ruchu' : ''}
        </Text>
      </View>
      {hourly ? (
        <>
          <View style={s.hours} {...hourScrub}>
            {hourly.map((v, h) => (
              <View key={h} pointerEvents="none" style={s.hourCol}>
                <View style={[s.hourBar, { height: v > 0 ? `${Math.max(4, (v / hourMax) * 100)}%` : 2 }, h === shownHour && s.hourOn]} />
              </View>
            ))}
          </View>
          <View style={s.axis} pointerEvents="none">
            {[0, 6, 12, 18].map((h) => <Text key={h} style={[s.axisTxt, { left: `${((h + 0.5) / 24) * 100}%` }]}>{h}:00</Text>)}
          </View>
        </>
      ) : (
        <Text style={s.note}>{sel.hourlyState === 'none'
          ? 'Ten dzień ma w Health Connect tylko sumę kroków, bez podziału na godziny.'
          : 'Godziny pojawią się po następnej synchronizacji z Health Connect (na telefonie).'}</Text>
      )}

      {/* Podsumowanie zakresu */}
      <View style={s.stats}>
        <View style={s.stat}><Text style={s.statV}>{sum.avg != null ? pl(sum.avg) : '—'}</Text><Text style={s.statK}>średnio / dzień</Text></View>
        <TouchableOpacity style={s.stat} disabled={!sum.best} onPress={() => { haptic.tap(); if (sum.best) setSelKey(sum.best.key); }} accessibilityLabel="Pokaż najlepszy dzień">
          <Text style={s.statV}>{sum.best ? pl(sum.best.steps ?? 0) : '—'}</Text>
          <Text style={s.statK}>najlepszy{sum.best ? ` · ${sum.best.wd} ${sum.best.dayNum}` : ''}</Text>
        </TouchableOpacity>
        <View style={s.stat}><Text style={s.statV}>{sum.goalDays}/{n}</Text><Text style={s.statK}>dni z celem</Text></View>
        <View style={s.stat}><Text style={[s.statV, sum.streak >= 2 && { color: colors.accent.green }]}>{sum.streak}</Text><Text style={s.statK}>seria z celem</Text></View>
      </View>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginTop: spacing[3] },
  dayLbl: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  big: { fontSize: 40, lineHeight: 46, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -1.2, fontVariant: ['tabular-nums'] },
  ringTxt: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.primary },
  caps: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] },
  cap: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: c.bg.elevated, borderWidth: 1, borderColor: c.border.default },
  capBtn: { borderStyle: 'dashed' },
  capTxt: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  goalBox: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default },
  chipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  chipTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary },
  goalInput: { minWidth: 84, paddingVertical: 0 },
  input: { paddingVertical: 5, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
  segWrap: { marginTop: spacing[4] },
  chart: { flexDirection: 'row', height: 120, marginTop: spacing[2], alignItems: 'flex-end' },
  col: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '100%', borderRadius: 4, backgroundColor: c.text.muted, opacity: 0.7 },
  barMet: { backgroundColor: c.accent.green, opacity: 0.55 },
  barOn: { backgroundColor: c.text.bright, opacity: 1 },
  barOnMet: { backgroundColor: c.accent.green, opacity: 1 },
  none: { width: 5, height: 5, borderRadius: 3, backgroundColor: c.border.default },
  goalLine: { position: 'absolute', left: 0, right: 0, height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.text.muted },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing[3] },
  legendGoal: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDash: { width: 14, borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.text.muted },
  legendTxt: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted },
  axis: { height: 16, marginTop: 4 },
  axisTxt: { position: 'absolute', width: 40, marginLeft: -20, textAlign: 'center', fontSize: 10, fontFamily: 'Inter_700Bold', color: c.text.muted },
  axisOn: { color: c.text.primary },
  hourHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing[2], marginTop: spacing[4] },
  section: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  hourInfo: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  hours: { flexDirection: 'row', height: 64, marginTop: spacing[2], alignItems: 'flex-end' },
  hourCol: { flex: 1, height: '100%', justifyContent: 'flex-end', paddingHorizontal: 1 },
  hourBar: { width: '100%', borderRadius: 2, backgroundColor: c.text.muted, opacity: 0.7 },
  hourOn: { backgroundColor: c.text.bright, opacity: 1 },
  note: { fontSize: 11, lineHeight: 15, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[4] },
  stat: { flexGrow: 1, flexBasis: '45%', paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.md, backgroundColor: c.bg.elevated, borderWidth: 1, borderColor: c.border.default },
  statV: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'] },
  statK: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted, marginTop: 1 },
}));
