import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Moon } from 'lucide-react-native';
import { router } from 'expo-router';
import EmptyState from '@/components/design/EmptyState';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { SheetCard, Legend } from '@/components/design/SheetCard';
import Segmented from '@/components/design/Segmented';
import Hypnogram from './Hypnogram';
import { useScrub, GoalRing } from './chartKit';
import { useHealthStore } from '@/store/healthStore';
import { useProfileStore } from '@/store/profileStore';
import { haptic } from '@/utils/haptics';
import {
  sleepSummary, fmtDur, PHASE_META, PHASE_COLOR, SLEEP_GOAL_MIN,
  sleepNights, sleepRangeStats, SLEEP_AXIS_LEN, type SleepNightX,
} from '@/utils/sleepStats';

// Okno snu (2026-11-13; przebudowa 2026-12-02, user: "rozbudować jak najbardziej okno snu" — jak okno kroków).
//  - Wybrana noc (domyślnie dzisiejsza): czas, od–do, pierścień % celu, sen właściwy / wydajność / wybudzenia,
//    cel snu do zmiany (profileStore.sleepGoalMin).
//  - Noce 7 / 30: słupki z fazami (głęboki na dole → płytki → REM → wybudzenia), linia celu — stuknij albo
//    przeciągnij palcem (wibracja na każdej nocy).
//  - Pory snu: od zaśnięcia do pobudki na osi 18:00 → 14:00, te same kolumny (widać regularność).
//  - Przebieg i fazy WYBRANEJ nocy (hipnogram, gdy zegarek dał odcinki).
//  - Kapsułki zakresu: średnio, zasypiasz ok. (± regularność), wstajesz ok., noce z celem, brakuje do celu,
//    najdłuższa (stuknij = pokaż). Liczby: utils/sleepStats.ts (sleepNights, sleepRangeStats).
const GOAL_PRESETS = [7 * 60, 7.5 * 60, 8 * 60, 8.5 * 60, 9 * 60];
const PHASES: ('deep' | 'light' | 'rem' | 'awake')[] = ['deep', 'light', 'rem', 'awake'];
const hShort = (m: number) => `${(m / 60).toFixed(1).replace('.', ',').replace(',0', '')} h`;

const TIME_AXIS_W = 40; // godziny obok słupków, nie na nich

export default function SleepSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const today = useHealthStore((st) => st.today);
  const history = useHealthStore((st) => st.history);
  const connected = useHealthStore((st) => st.connected);
  const goalRaw = useProfileStore((st) => st.sleepGoalMin);
  const goal = goalRaw && goalRaw > 0 ? goalRaw : SLEEP_GOAL_MIN;

  const [range, setRange] = useState<'7' | '30'>('7');
  const n = range === '7' ? 7 : 30;
  const snaps = useMemo(() => ({ ...history, ...(today ? { [today.date]: today } : {}) }), [history, today]);
  const nights = useMemo(() => sleepNights(snaps, new Date(), n), [snaps, n]);
  const stats = useMemo(() => sleepRangeStats(nights, goal), [nights, goal]);

  const [selKey, setSelKey] = useState<string | null>(null);
  useEffect(() => { if (visible) setSelKey(null); }, [visible]);
  const sel: SleepNightX = nights.find((x) => x.key === selKey) ?? nights[nights.length - 1];
  const isToday = sel.key === nights[nights.length - 1].key;
  const snap = snaps[sel.key];
  const sum = useMemo(() => (snap ? sleepSummary(snap) : null), [snap]);
  const spans = snap?.sleepStages ?? [];
  const awakenings = spans.filter((x) => x.stage === 'awake' && x.end - x.start >= 2 * 60000).length;

  const [goalEdit, setGoalEdit] = useState(false);
  const setGoal = (m: number) => { haptic.success(); useProfileStore.getState().setProfile({ sleepGoalMin: m }); setGoalEdit(false); };

  const maxV = Math.max(goal * 1.15, ...nights.map((x) => x.minutes ?? 0));
  const scrubA = useScrub(nights.length, (i) => setSelKey(nights[i].key));
  const scrubB = useScrub(nights.length, (i) => setSelKey(nights[i].key));
  const dayLabel = isToday ? 'dzisiejsza noc' : `noc na ${sel.wd} ${String(sel.dayNum).padStart(2, '0')}.${sel.key.slice(5, 7)}`;
  // vs średnia z pozostałych nocy zakresu
  const others = nights.filter((x) => x.key !== sel.key && x.minutes);
  const vs = sel.minutes && others.length >= 2 ? Math.round(sel.minutes - others.reduce((a, x) => a + (x.minutes ?? 0), 0) / others.length) : null;
  const vsTxt = vs == null ? '' : Math.abs(vs) < 10 ? ' · jak zwykle' : ` · ${vs > 0 ? '+' : '−'}${Math.abs(vs) >= 60 ? fmtDur(Math.abs(vs)) : `${Math.abs(vs)} min`} vs średnia`;
  const gap = n === 7 ? 6 : 1.5;

  const selIdx = nights.findIndex((x) => x.key === sel.key);
  const axisLabels = (
    <View style={s.axis} pointerEvents="none">
      {nights.map((x, i) => {
        // co tydzień + wybrana noc; sąsiad wybranej odpada, żeby się nie nakładały
        const show = n === 7 || x.key === sel.key || ((nights.length - 1 - i) % 7 === 0 && Math.abs(i - selIdx) > 2);
        if (!show) return null;
        return <Text key={x.key} style={[s.axisTxt, { left: `${((i + 0.5) / n) * 100}%` }, x.key === sel.key && s.axisOn]} numberOfLines={1}>{n === 7 ? x.wd : String(x.dayNum)}</Text>;
      })}
    </View>
  );

  if (!stats.count && !sum) {
    return (
      <AppBottomSheet visible={visible} onClose={onClose}>
        <View style={s.head}><Moon size={15} color={colors.text.secondary} /><Text style={s.title}>Sen</Text></View>
        {connected
          ? <EmptyState compact icon={Moon} title="Brak danych o śnie" text="Zegarek jeszcze nie zsynchronizował nocy — otwórz jego aplikację, a sen pojawi się tu po chwili." />
          : <EmptyState compact icon={Moon} title="Zegarek niepołączony" text="Połącz zegarek przez Health Connect — zobaczysz fazy snu, średnie i rytm zasypiania."
              action={{ label: 'Połącz zegarek', onPress: () => { onClose(); router.push({ pathname: '/settings', params: { section: 'polaczenia' } } as any); } }} />}
      </AppBottomSheet>
    );
  }

  return (
    <AppBottomSheet visible={visible} onClose={onClose} maxHeightRatio={0.92}>
      <View style={s.head}><Moon size={15} color={colors.text.secondary} /><Text style={s.title}>Sen</Text></View>

      {/* Wybrana noc */}
      <View style={s.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.dayLbl}>{dayLabel}</Text>
          <Text style={[s.big, !sel.minutes && { color: colors.text.muted }]}>{sel.minutes ? fmtDur(sel.minutes) : '—'}</Text>
          <Text style={s.sub}>{sel.from && sel.to ? `${sel.from} – ${sel.to}` : 'brak danych z tej nocy'}{vsTxt}</Text>
        </View>
        <GoalRing pct={(sel.minutes ?? 0) / goal} />
      </View>
      <View style={s.caps}>
        {sum && <View style={s.cap}><Text style={s.capTxt}>sen właściwy {fmtDur(sum.asleep)}</Text></View>}
        {sum?.efficiency != null && <View style={s.cap}><Text style={s.capTxt}>wydajność {sum.efficiency}%</Text></View>}
        {spans.length > 0 && <View style={s.cap}><Text style={s.capTxt}>wybudzenia {awakenings}</Text></View>}
        <TouchableOpacity style={[s.cap, s.capBtn]} onPress={() => { haptic.tap(); setGoalEdit((v) => !v); }} accessibilityLabel="Zmień cel snu">
          <Text style={s.capTxt}>{(sel.minutes ?? 0) >= goal ? 'cel zrobiony' : sel.minutes ? `do celu ${fmtDur(goal - sel.minutes)}` : 'cel'} · {hShort(goal)}</Text>
        </TouchableOpacity>
      </View>
      {goalEdit && (
        <View style={s.caps}>
          {GOAL_PRESETS.map((g) => (
            <TouchableOpacity key={g} style={[s.chip, g === goal && s.chipOn]} onPress={() => setGoal(g)}>
              <Text style={[s.chipTxt, g === goal && s.chipTxtOn]}>{hShort(g)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Noce */}
      <View style={s.segWrap}>
        <Segmented options={[{ key: '7', label: '7 nocy' }, { key: '30', label: '30 nocy' }]} activeKey={range} onChange={(k) => { setRange(k as '7' | '30'); setSelKey(null); }} />
      </View>
      <SheetCard title="Noce · stuknij słupek" right={<Legend items={[{ color: colors.text.muted, label: `cel ${hShort(goal)}`, line: true }]} />}>
        <View style={s.chart} {...scrubA}>
          <View pointerEvents="none" style={[s.goalLine, { bottom: `${(goal / maxV) * 100}%` }]} />
          {nights.map((x) => {
            const on = x.key === sel.key;
            const total = x.minutes ?? 0;
            const h = (total / maxV) * 100;
            return (
              <View key={x.key} pointerEvents="none" style={[s.col, { marginHorizontal: gap }]}>
                {total > 0 ? (
                  <View style={[s.stack, { height: `${Math.max(3, h)}%` }, !on && s.dim]}>
                    {x.hasPhases
                      ? [...PHASES].reverse().map((p) => (x[p] > 0 ? <View key={p} style={{ flex: x[p], backgroundColor: PHASE_COLOR[p] }} /> : null))
                      : <View style={{ flex: 1, backgroundColor: on ? colors.text.bright : colors.text.muted }} />}
                  </View>
                ) : <View style={[s.none, on && { backgroundColor: colors.text.bright }]} />}
              </View>
            );
          })}
        </View>
        {axisLabels}
        <View style={{ flexDirection: 'row' }}><Legend items={PHASES.map((p) => ({ color: PHASE_COLOR[p], label: PHASE_META[p].label }))} /></View>
      </SheetCard>

      {/* Pory snu */}
      <SheetCard title="Pory snu" right={<Text style={s.cardHint}>{stats.avgBed && stats.avgWake ? `zwykle ${stats.avgBed} – ${stats.avgWake}` : ''}</Text>}>
        <View style={s.times} {...scrubB}>
          <View style={[s.timeCols, { left: TIME_AXIS_W }]} pointerEvents="none">
            {nights.map((x) => {
              const on = x.key === sel.key;
              return (
                <View key={x.key} style={[s.col, { marginHorizontal: gap }]}>
                  {x.bedPos != null && x.wakePos != null && (
                    <View style={[s.timeBar, {
                      top: `${(x.bedPos / SLEEP_AXIS_LEN) * 100}%`,
                      height: `${Math.max(1.5, ((x.wakePos - x.bedPos) / SLEEP_AXIS_LEN) * 100)}%`,
                      backgroundColor: on ? colors.text.bright : PHASE_COLOR.light,
                    }, !on && s.dim]} />
                  )}
                </View>
              );
            })}
          </View>
          {[2, 6, 10, 14, 18].map((hh) => (
            <View key={hh} pointerEvents="none" style={[s.timeGrid, { top: `${((hh * 60) / SLEEP_AXIS_LEN) * 100}%` }]}>
              <Text style={s.timeLbl}>{String((18 + hh) % 24).padStart(2, '0')}:00</Text>
            </View>
          ))}
        </View>
        <View style={{ marginLeft: TIME_AXIS_W }}>{axisLabels}</View>
      </SheetCard>

      {/* Wybrana noc: przebieg i fazy */}
      {spans.length > 0 && snap?.sleepStartMs != null && snap?.sleepEndMs != null && (
        <SheetCard title={`Przebieg · ${isToday ? 'dziś' : `${sel.wd} ${sel.dayNum}`}`}>
          <Hypnogram spans={spans} start={snap.sleepStartMs} end={snap.sleepEndMs} />
        </SheetCard>
      )}
      {sum?.hasPhases && (
        <SheetCard title="Fazy" right={<Legend items={[{ color: colors.ui.dim, label: 'norma' }]} />}>
          {sum.phases.map((p) => {
            const [lo, hi] = PHASE_META[p.kind].norm;
            return (
              <View key={p.kind} style={s.phaseBox}>
                <View style={s.phaseRow}>
                  <View style={[s.phaseDot, { backgroundColor: PHASE_COLOR[p.kind] }]} />
                  <Text style={s.phaseName}>{PHASE_META[p.kind].label}</Text>
                  <Text style={s.phaseMin}>{fmtDur(p.min)}</Text>
                  <Text style={[s.phasePct, p.status !== 'ok' && { color: colors.accent.orange }]}>{p.pct}%</Text>
                </View>
                {/* Pasek na całą szerokość z zaznaczonym zakresem normy (2026-12-29) — wcześniej miał 12 px i nic nie mówił. */}
                <View style={s.phaseTrack}>
                  <View style={[s.phaseNormBand, { left: `${lo}%`, width: `${hi - lo}%` }]} />
                  <View style={[s.phaseFill, { width: `${Math.min(100, p.pct)}%`, backgroundColor: PHASE_COLOR[p.kind] }]} />
                </View>
                <Text style={s.phaseNorm}>norma {lo}–{hi}%</Text>
              </View>
            );
          })}
          <Text style={s.note}>Szare pole to typowy udział fazy u dorosłych. Pomarańczowy procent jest poza nim.</Text>
        </SheetCard>
      )}

      {/* Podsumowanie zakresu */}
      <View style={s.stats}>
        <View style={s.stat}><Text style={s.statV}>{stats.avg != null ? fmtDur(stats.avg) : '—'}</Text><Text style={s.statK}>średnio / noc</Text></View>
        <View style={s.stat}>
          <Text style={s.statV}>{stats.avgBed ?? '—'}</Text>
          <Text style={s.statK}>zasypiasz ok.{stats.bedSpread != null ? ` · ±${stats.bedSpread} min` : ''}</Text>
        </View>
        <View style={s.stat}><Text style={s.statV}>{stats.avgWake ?? '—'}</Text><Text style={s.statK}>wstajesz ok.</Text></View>
        <View style={s.stat}><Text style={[s.statV, stats.goalNights > 0 && stats.goalNights === stats.count && { color: colors.accent.green }]}>{stats.goalNights}/{stats.count}</Text><Text style={s.statK}>noce z celem</Text></View>
        <View style={s.stat}><Text style={[s.statV, stats.debt > 120 * (n / 7) && { color: colors.accent.orange }]}>{fmtDur(stats.debt)}</Text><Text style={s.statK}>brakuje do celu (suma)</Text></View>
        <TouchableOpacity style={s.stat} disabled={!stats.best} onPress={() => { haptic.tap(); if (stats.best) setSelKey(stats.best.key); }} accessibilityLabel="Pokaż najdłuższą noc">
          <Text style={s.statV}>{stats.best?.minutes ? fmtDur(stats.best.minutes) : '—'}</Text>
          <Text style={s.statK}>najdłuższa{stats.best ? ` · ${stats.best.wd} ${stats.best.dayNum}` : ''}</Text>
        </TouchableOpacity>
      </View>
      <Text style={s.note}>„± min” przy zasypianiu = jak bardzo pora zaśnięcia skacze między nocami — mniej = regularniej (to pomaga bardziej niż odsypianie).</Text>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginTop: spacing[3] },
  dayLbl: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  big: { fontSize: 40, lineHeight: 46, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -1.2, fontVariant: ['tabular-nums'] },
  sub: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  caps: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] },
  cap: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: c.ui.in, borderWidth: 1, borderColor: c.ui.in },
  capBtn: { borderStyle: 'dashed', borderColor: c.ui.dim },
  capTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full, backgroundColor: c.ui.in },
  chipOn: { backgroundColor: c.text.bright },
  chipTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary },
  segWrap: { marginTop: spacing[4] },
  chart: { flexDirection: 'row', height: 130, alignItems: 'flex-end' },
  col: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  stack: { width: '100%', borderRadius: 4, overflow: 'hidden', flexDirection: 'column' },
  dim: { opacity: 0.45 },
  none: { width: 5, height: 5, borderRadius: 3, backgroundColor: c.ui.dim },
  goalLine: { position: 'absolute', left: 0, right: 0, height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.text.muted },
  axis: { height: 16, marginTop: 4, marginBottom: 4 },
  axisTxt: { position: 'absolute', width: 40, marginLeft: -20, textAlign: 'center', fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  axisOn: { color: c.text.primary },
  cardHint: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  times: { height: 150 },
  timeGrid: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderColor: c.ui.in2 },
  timeLbl: { position: 'absolute', left: 0, top: -7, paddingHorizontal: 4, borderRadius: 4, overflow: 'hidden', backgroundColor: c.ui.in, fontSize: 11, lineHeight: 13, fontFamily: 'Inter_700Bold', color: c.text.muted, zIndex: 2 },
  timeCols: { ...StyleSheet.absoluteFillObject, flexDirection: 'row' },
  timeBar: { position: 'absolute', left: 0, right: 0, borderRadius: 4 },
  phaseBox: { paddingVertical: 6 },
  phaseRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[2] },
  phaseDot: { width: 8, height: 8, borderRadius: 4 },
  phaseName: { flex: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  phaseTrack: { height: 8, marginTop: 6, justifyContent: 'center' },
  phaseNormBand: { position: 'absolute', top: 0, bottom: 0, borderRadius: 3, backgroundColor: c.ui.dim },
  phaseFill: { height: 4, borderRadius: 2 },
  phaseMin: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  phasePct: { minWidth: 40, textAlign: 'right', fontSize: 14, fontFamily: 'Inter_900Black', color: c.text.primary },
  phaseNorm: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 4 },
  note: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2], lineHeight: 15 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[3] },
  stat: { flexGrow: 1, flexBasis: '45%', paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.lg, backgroundColor: c.ui.in },
  statV: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'] },
  statK: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, marginTop: 1 },
}));
