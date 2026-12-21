import { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Plus, Trash2 } from 'lucide-react-native';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { moodColor } from '@/types/mood';
import { PAIN_KINDS, SLEEP_LABELS, FEEL_LABELS, SYMPTOMS } from '@/types/wellbeing';
import { painLabel, painFirst, painLast, painSpanDays, isPainActive, painByDate } from '@/utils/wellbeing';
import { removeWithUndo } from '@/services/undo';
import { todayISO } from '@/utils/date';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE } from '@/i18n';

// Historia samopoczucia (2026-12-21, user: „mały przycisk na kafelku z historią, jak w humorze”).
// Góra: średnie z 30 dni; Bóle: epizody (trwa / przeszło, ile dni, siła dzień po dniu); Dni: sen,
// samopoczucie, objawy, notatka — stuknięcie = edycja tego dnia (WellbeingSheet z `date`).
const DAY_MS = 86400000;
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' });
const dayHead = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(DATE_LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export default function WellbeingHistorySheet({ visible, onClose, onEdit }: { visible: boolean; onClose: () => void; onEdit: (date: string | null) => void }) {
  const s = makeS();
  const days = useWellbeingStore((st) => st.days);
  const pains = useWellbeingStore((st) => st.pains);
  const today = todayISO();

  const data = useMemo(() => {
    const from = new Date(Date.parse(`${today}T12:00:00`) - 29 * DAY_MS);
    const fromKey = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
    const recent = days.filter((d) => d.date >= fromKey);
    const pd = painByDate(pains);
    const painDays = [...pd.entries()].filter(([d, l]) => d >= fromKey && l > 0).length;
    const dates = new Set([...days.map((d) => d.date), ...pd.keys()]);
    const list = [...dates].sort((a, b) => b.localeCompare(a)).slice(0, 60).map((date) => ({
      date, day: days.find((d) => d.date === date) ?? null,
      pains: pains.filter((p) => p.days[date] != null),
    }));
    return {
      sleep: avg(recent.map((d) => d.sleepQ).filter((x): x is number => x != null)),
      feel: avg(recent.map((d) => d.feel).filter((x): x is number => x != null)),
      painDays,
      pains: [...pains].sort((a, b) => painLast(b).localeCompare(painLast(a))).slice(0, 30),
      list,
    };
  }, [days, pains, today]);

  const header = (
    <View style={s.headRow}>
      <Text style={s.title}>Samopoczucie</Text>
      <TouchableOpacity style={s.add} onPress={() => { haptic.tap(); onEdit(null); }} accessibilityRole="button" accessibilityLabel="Wpis na dziś">
        <Plus size={15} color={s.addTxt.color} />
        <Text style={s.addTxt}>Dziś</Text>
      </TouchableOpacity>
    </View>
  );

  const empty = !data.list.length && !data.pains.length;
  return (
    <AppBottomSheet fixedHeight visible={visible} onClose={onClose} header={header} maxHeightRatio={0.92}>
      {empty ? (
        <Text style={s.empty}>Jeszcze nic tu nie ma. Rano stuknij kafel Samopoczucie: jak się spało, jak się czujesz i czy coś boli.</Text>
      ) : (
        <View style={s.body}>
          <View style={s.stats}>
            <Stat l="Sen (30 dni)" v={data.sleep} labels={SLEEP_LABELS} />
            <Stat l="Samopoczucie" v={data.feel} labels={FEEL_LABELS} />
            <View style={s.stat}>
              <Text style={s.statV}>{data.painDays}</Text>
              <Text style={s.statL}>dni z bólem</Text>
            </View>
          </View>

          {data.pains.length > 0 && (
            <View style={s.section}>
              <Text style={s.cap}>Bóle</Text>
              {data.pains.map((p) => {
                const act = isPainActive(p, today);
                const kinds = p.kinds.map((k) => PAIN_KINDS.find((x) => x.id === k)?.label).filter(Boolean).join(', ');
                const ds = Object.keys(p.days).sort();
                const span = painSpanDays(p);
                return (
                  <View key={p.id} style={s.card}>
                    <View style={s.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.name}>{painLabel(p)}</Text>
                        <Text style={s.meta}>
                          {[act ? 'trwa' : p.endedAt ? `przeszło ${shortDate(p.endedAt)}` : `ostatnio ${shortDate(painLast(p))}`,
                            `od ${shortDate(painFirst(p))}`, span > 1 ? `${span} dni` : '1 dzień', kinds || null].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <TouchableOpacity hitSlop={10} onPress={() => { haptic.tap(); removeWithUndo(useWellbeingStore, 'pains', p, 'Usunięto ból'); }} accessibilityLabel="Usuń ból">
                        <Trash2 size={15} color={s.meta.color} />
                      </TouchableOpacity>
                    </View>
                    {/* Siła dzień po dniu (wysokość = siła 1..5), max 21 ostatnich dni wpisu. */}
                    <View style={s.bars}>
                      {ds.slice(-21).map((d) => <View key={d} style={[s.bar, { height: 4 + p.days[d] * 4 }]} />)}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {data.list.length > 0 && (
            <View style={s.section}>
              <Text style={s.cap}>Dni</Text>
              {data.list.map(({ date, day, pains: ps }) => {
                const sym = (day?.symptoms ?? []).map((k) => SYMPTOMS.find((x) => x.id === k)?.label).filter(Boolean).join(', ');
                return (
                  <TouchableOpacity key={date} style={s.card} onPress={() => { haptic.tap(); onEdit(date); }} accessibilityRole="button">
                    <Text style={s.dayHead}>{date === today ? 'dziś' : dayHead(date)}</Text>
                    <View style={s.dayRow}>
                      {day?.sleepQ != null && <Lvl l="sen" v={day.sleepQ} text={SLEEP_LABELS[day.sleepQ]} />}
                      {day?.feel != null && <Lvl l="czuję się" v={day.feel} text={FEEL_LABELS[day.feel]} />}
                    </View>
                    {ps.length > 0 && <Text style={s.meta}>boli: {ps.map((p) => painLabel(p)).join(', ')}</Text>}
                    {sym ? <Text style={s.meta}>{sym}</Text> : null}
                    {day?.note ? <Text style={s.note}>{day.note}</Text> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      )}
    </AppBottomSheet>
  );
}

function Stat({ l, v, labels }: { l: string; v: number | null; labels: Record<number, string> }) {
  const s = makeS();
  return (
    <View style={s.stat}>
      <Text style={[s.statV, v != null && { color: moodColor(v) }]} numberOfLines={1}>{v != null ? labels[Math.round(v)] : '—'}</Text>
      <Text style={s.statL}>{l}</Text>
    </View>
  );
}

function Lvl({ l, v, text }: { l: string; v: number; text: string }) {
  const s = makeS();
  return (
    <View style={s.lvl}>
      <View style={[s.dot, { backgroundColor: moodColor(v) }]} />
      <Text style={s.lvlTxt}>{l}: {text.toLowerCase()}</Text>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 19, fontFamily: 'Inter_900Black', color: c.text.primary },
  add: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, backgroundColor: c.ui.in },
  addTxt: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  body: { paddingTop: spacing[3], gap: spacing[5], paddingBottom: spacing[4] },
  empty: { fontSize: 13, lineHeight: 19, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center', paddingVertical: spacing[6], paddingHorizontal: spacing[3] },
  stats: { flexDirection: 'row', gap: spacing[2] },
  stat: { flex: 1, backgroundColor: c.ui.in, borderRadius: radius.md, padding: spacing[3], gap: 2 },
  statV: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary },
  statL: { fontSize: 10.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  section: { gap: spacing[2] },
  cap: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.secondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  card: { backgroundColor: c.ui.in, borderRadius: radius.md, padding: spacing[3], gap: 4 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2] },
  name: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  meta: { fontSize: 11.5, fontFamily: 'Inter_500Medium', color: c.text.muted },
  note: { fontSize: 12.5, lineHeight: 18, fontFamily: 'Inter_400Regular', color: c.text.secondary },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 26, marginTop: 4 },
  bar: { width: 8, borderRadius: 2, backgroundColor: c.accent.red },
  dayHead: { fontSize: 11, fontFamily: 'Inter_900Black', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  dayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] },
  lvl: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  lvlTxt: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
}));
