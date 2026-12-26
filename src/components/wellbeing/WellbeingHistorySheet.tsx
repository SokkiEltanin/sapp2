import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { Pencil, Plus, Trash2 } from 'lucide-react-native';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { moodColor, moodTextColor } from '@/types/mood';
import { kindLabel, FEEL_LABELS, SYMPTOMS, SENSE_BY_ID, isRealPain, senseOf } from '@/types/wellbeing';
import { painLabel, painFirst, painLast, painSpanDays, isPainActive, painByDate, shiftDate } from '@/utils/wellbeing';
import { useProfileStore } from '@/store/profileStore';
import { marksFor } from '@/utils/body3d';
import Body3D, { SOFT } from '@/components/wellbeing/Body3D';
import BodyTimeline, { type DayMark } from '@/components/wellbeing/BodyTimeline';
import { painColor } from '@/components/wellbeing/PainSlider';
import { levelLabels } from '@/types/wellbeing';
import { removeWithUndo } from '@/services/undo';
import { todayISO } from '@/utils/date';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE } from '@/i18n';

// Historia ciała (2026-12-21, user: „mały przycisk na kafelku z historią, jak w humorze”; potem „psychiczne osobno,
// fizyczne osobno” — sen jest w statystykach Samopoczucia). Góra: 30 dni; Bóle: zgłoszenia (trwa / przeszło, ile dni,
// siła dzień po dniu). Oś czasu (2026-12-21, user: „oś czasu na dole, na górze ten sam model ciała; przesuwam oś, na niej
// moje zapisy”): ludzik pokazuje wybrany dzień, pod nim co było tego dnia (Edytuj = PainSheet z `date`), oś w stopce.
const DAY_MS = 86400000;
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' });
const dayHead = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(DATE_LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
const ROOT = { view: 'body' } as const;
const NOOP = () => {};
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export default function WellbeingHistorySheet({ visible, onClose, onEdit }: { visible: boolean; onClose: () => void; onEdit: (date: string | null) => void }) {
  const s = makeS();
  const days = useWellbeingStore((st) => st.days);
  const pains = useWellbeingStore((st) => st.pains);
  const today = todayISO();
  const sex = useProfileStore((st) => st.sex) === 'f' ? 'f' : 'm';
  const { height: winH } = useWindowDimensions();
  const [sel, setSel] = useState(today);

  // oś: od pierwszego zapisu (min. 30 dni wstecz) do dziś; kropki = zapisy tego dnia
  const line = useMemo(() => {
    const marks = new Map<string, DayMark>();
    const get = (d: string) => marks.get(d) ?? (marks.set(d, { pain: null, soft: false, body: false }), marks.get(d)!);
    for (const p of pains) for (const [d, l] of Object.entries(p.days)) {
      const m = get(d);
      if (isRealPain(p)) m.pain = Math.max(m.pain ?? 0, l); else m.soft = true;
    }
    for (const d of days) if (d.feel != null || d.symptoms?.length || d.note) get(d.date).body = true;
    const first = [...marks.keys()].sort()[0];
    const min = shiftDate(today, -29);
    const last = [...marks.keys()].filter((d) => d <= today).sort().pop() ?? today;
    return { marks, from: first && first < min ? first : min, last };
  }, [pains, days, today]);
  // start: ostatni dzień z zapisem (dziś, jeśli coś dziś zapisane)
  useEffect(() => { if (visible) setSel(line.last); }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const selPains = useMemo(() => pains.filter((p) => p.days[sel] != null), [pains, sel]);
  const selDay = days.find((d) => d.date === sel) ?? null;
  const [bodyMarks, softMarks] = useMemo(() => {
    const lv = selPains.map((p) => ({ p, level: p.days[sel] }));
    return [marksFor({ view: 'body' }, sex, lv.filter((x) => isRealPain(x.p))), marksFor({ view: 'body' }, sex, lv.filter((x) => !isRealPain(x.p)))];
  }, [selPains, sel, sex]);
  const figH = Math.round(Math.min(460, Math.max(300, winH * 0.42)));

  const data = useMemo(() => {
    const from = new Date(Date.parse(`${today}T12:00:00`) - 29 * DAY_MS);
    const fromKey = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
    const recent = days.filter((d) => d.date >= fromKey);
    const bodyDay = (d: (typeof days)[number]) => d.feel != null || !!d.symptoms?.length || !!d.note;
    const pd = painByDate(pains);
    const painDays = [...pd.entries()].filter(([d, l]) => d >= fromKey && l > 0).length;
    const dates = new Set([...days.filter(bodyDay).map((d) => d.date), ...pd.keys()]);
    const list = [...dates].sort((a, b) => b.localeCompare(a)).slice(0, 60).map((date) => ({
      date, day: days.find((d) => d.date === date) ?? null,
      pains: pains.filter((p) => p.days[date] != null),
    }));
    return {
      feel: avg(recent.map((d) => d.feel).filter((x): x is number => x != null)),
      painDays,
      pains: [...pains].sort((a, b) => painLast(b).localeCompare(painLast(a))).slice(0, 30),
      list,
    };
  }, [days, pains, today]);

  const header = (
    <View style={s.headRow}>
      <Text style={s.title}>Ciało</Text>
      <TouchableOpacity style={s.add} onPress={() => { haptic.tap(); onEdit(null); }} accessibilityRole="button" accessibilityLabel="Wpis na dziś">
        <Plus size={15} color={s.addTxt.color} />
        <Text style={s.addTxt}>Dziś</Text>
      </TouchableOpacity>
    </View>
  );

  const empty = !data.list.length && !data.pains.length;
  return (
    <AppBottomSheet fixedHeight visible={visible} onClose={onClose} header={header} maxHeightRatio={0.94}
      footer={empty ? undefined : <BodyTimeline from={line.from} to={today} marks={line.marks} value={sel} onChange={setSel} />}>
      {empty ? (
        <Text style={s.empty}>Jeszcze nic tu nie ma. Gdy coś boli, stuknij kafel Ciało i zaznacz miejsce na ludziku.</Text>
      ) : (
        <View style={s.body}>
          <Body3D level={ROOT} sex={sex} height={figH} marks={bodyMarks} softMarks={softMarks} selected={[]} onTap={NOOP} />
          <View style={s.card}>
            <View style={s.cardTop}>
              <Text style={[s.dayHead, { flex: 1 }]}>{sel === today ? 'dziś' : dayHead(sel)}</Text>
              <TouchableOpacity hitSlop={10} style={s.edit} onPress={() => { haptic.tap(); onEdit(sel === today ? null : sel); }} accessibilityRole="button" accessibilityLabel="Edytuj ten dzień">
                <Pencil size={12} color={s.meta.color} />
                <Text style={s.editTxt}>Edytuj</Text>
              </TouchableOpacity>
            </View>
            {selPains.map((p) => (
              <View key={p.id} style={s.lvl}>
                <View style={[s.dot, isRealPain(p) ? { backgroundColor: painColor(p.days[sel]) } : s.dotSoft]} />
                <Text style={[s.lvlTxt, { flexShrink: 1 }]} numberOfLines={1}>{painLabel(p)}</Text>
                <Text style={s.meta} numberOfLines={1}>{SENSE_BY_ID[senseOf(p)].verb} · {levelLabels(senseOf(p))[p.days[sel]]}</Text>
              </View>
            ))}
            {selDay?.feel != null && <Lvl l="ciało" v={selDay.feel} text={FEEL_LABELS[selDay.feel]} />}
            {selDay?.symptoms?.length ? <Text style={s.meta}>{(selDay?.symptoms ?? []).map((k) => SYMPTOMS.find((x) => x.id === k)?.label).filter(Boolean).join(', ')}</Text> : null}
            {selDay?.note ? <Text style={s.note}>{selDay.note}</Text> : null}
            {!selPains.length && selDay?.feel == null && !selDay?.symptoms?.length && !selDay?.note && <Text style={s.meta}>Bez zapisów — przesuń oś</Text>}
          </View>

          <View style={s.stats}>
            <Stat l="Ciało (30 dni)" v={data.feel} labels={FEEL_LABELS} />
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
                const kinds = p.kinds.map(kindLabel).filter(Boolean).join(', ');
                const ds = Object.keys(p.days).sort();
                const span = painSpanDays(p);
                return (
                  <View key={p.id} style={s.card}>
                    <View style={s.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.name}>{painLabel(p)}</Text>
                        <Text style={s.meta}>
                          {[act ? 'trwa' : p.endedAt ? `przeszło ${shortDate(p.endedAt)}` : `ostatnio ${shortDate(painLast(p))}`,
                            isRealPain(p) ? null : SENSE_BY_ID[senseOf(p)].label, `od ${shortDate(painFirst(p))}`, span > 1 ? `${span} dni` : '1 dzień', kinds || null].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <TouchableOpacity hitSlop={10} onPress={() => { haptic.tap(); removeWithUndo(useWellbeingStore, 'pains', p, 'Usunięto ból'); }} accessibilityLabel="Usuń ból">
                        <Trash2 size={15} color={s.meta.color} />
                      </TouchableOpacity>
                    </View>
                    {/* Siła dzień po dniu (wysokość = siła 1..5), max 21 ostatnich dni wpisu. */}
                    <View style={s.bars}>
                      {ds.slice(-21).map((d) => <View key={d} style={[s.bar, { height: 4 + p.days[d] * 4 }, !isRealPain(p) && s.barSoft]} />)}
                    </View>
                  </View>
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
      <Text style={[s.statV, v != null && { color: moodTextColor(v) }]} numberOfLines={1}>{v != null ? labels[Math.round(v)] : '—'}</Text>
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
  barSoft: { backgroundColor: c.text.muted },
  dayHead: { fontSize: 11, fontFamily: 'Inter_900Black', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  dayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] },
  lvl: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotSoft: { borderWidth: 2, borderColor: SOFT },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  editTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  lvlTxt: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
}));
