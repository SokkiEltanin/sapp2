import { useEffect, useMemo, useState } from 'react';
import { plural } from '@/utils/plural';
import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import Segmented from '@/components/design/Segmented';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { useMoodStore } from '@/store/moodStore';
import { MOOD_LABELS, roundLevel } from '@/types/mood';
import { kindLabel, FEEL_LABELS, SLEEP_LABELS, SYMPTOMS, SENSE_BY_ID, isRealPain, senseOf, levelLabels, type Pain } from '@/types/wellbeing';
import { painLabel, painFirst, painLast, painSpanDays, isPainActive, painByDate, shiftDate } from '@/utils/wellbeing';
import { placeStats, heat, inLevel, type PlaceStat } from '@/utils/bodyHistory';
import { dailyMood } from '@/utils/moodStats';
import { useProfileStore } from '@/store/profileStore';
import { marksFor, tapResult, painIn, levelTitle, type Level, type ViewKey } from '@/utils/body3d';
import Body3D, { SOFT } from '@/components/wellbeing/Body3D';
import LayerTabs from '@/components/wellbeing/LayerTabs';
import BodyTimeline, { type DayMark } from '@/components/wellbeing/BodyTimeline';
import { removeWithUndo } from '@/services/undo';
import { todayISO } from '@/utils/date';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE } from '@/i18n';

// Historia ciała (2026-12-21, user: „mały przycisk na kafelku z historią, jak w humorze”; „oś czasu na dole, na górze ten
// sam model ciała; przesuwam oś, na niej moje zapisy”). Przebudowa 2026-12-26 (user: „ulepsz mapę i oś czasu”):
//   Dzień — ludzik i zapisy wybranego dnia (też humor i sen), oś w stopce;
//   30 dni / Cały czas — mapa: im częściej coś boli, tym mocniejsza plama, pod nią najczęstsze miejsca.
// Model przybliża się stuknięciem jak w formularzu (te same poziomy, `tapResult`); lista niżej pokazuje wtedy tylko
// bóle z tego miejsca. Logika: utils/bodyHistory.ts.
type Mode = 'day' | 'month' | 'all';
const MODES: { key: Mode; label: string }[] = [{ key: 'day', label: 'Dzień' }, { key: 'month', label: '30 dni' }, { key: 'all', label: 'Cały czas' }];
const ROOT: Level = { view: 'body' };
const FIRST = 5;
const NONE: string[] = [];
const titleOf = (l: Level) => (l.view === 'torso' ? 'Tułów' : levelTitle(l)); // tu tułów pokazuje wszystko naraz, nie jeden obszar
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short', ...(d.slice(0, 4) !== todayISO().slice(0, 4) ? { year: 'numeric' as const } : null) });
const dayHead = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(DATE_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const ago = (d: string, today: string) => {
  const n = Math.round((Date.parse(`${today}T12:00:00`) - Date.parse(`${d}T12:00:00`)) / 86400000);
  return n <= 0 ? 'dziś' : n === 1 ? 'wczoraj' : `${n} dni temu`;
};

export default function WellbeingHistorySheet({ visible, onClose, onEdit, day }: {
  visible: boolean; onClose: () => void; onEdit: (date: string | null) => void;
  /** Dzień z wyszukiwarki albo ze statystyk humoru. */
  day?: string | null;
}) {
  const s = makeS();
  const days = useWellbeingStore((st) => st.days);
  const pains = useWellbeingStore((st) => st.pains);
  const entries = useMoodStore((st) => st.entries);
  const moods = useMemo(() => dailyMood(entries), [entries]);
  const today = todayISO();
  const sex = useProfileStore((st) => st.sex) === 'f' ? 'f' : 'm';
  const { height: winH } = useWindowDimensions();
  const [mode, setMode] = useState<Mode>('day');
  const [sel, setSel] = useState(today);
  const [stack, setStack] = useState<Level[]>([ROOT]);
  const [pick, setPick] = useState<string | null>(null); // stuknięta część na najdokładniejszym poziomie
  const [all, setAll] = useState(false);
  const level = stack[stack.length - 1];

  // oś: od pierwszego zapisu (min. 30 dni wstecz) do dziś
  const line = useMemo(() => {
    const marks = new Map<string, DayMark>();
    const get = (d: string) => marks.get(d) ?? (marks.set(d, { pain: null, soft: null, body: false }), marks.get(d)!);
    for (const p of pains) for (const [d, l] of Object.entries(p.days)) {
      const m = get(d), k = isRealPain(p) ? 'pain' : 'soft';
      m[k] = Math.max(m[k] ?? 0, l);
    }
    for (const d of days) if (d.feel != null || d.symptoms?.length || d.note) get(d.date).body = true;
    const keys = [...marks.keys()].filter((d) => d <= today).sort();
    const min = shiftDate(today, -29);
    return { marks, from: keys[0] && keys[0] < min ? keys[0] : min, last: keys[keys.length - 1] ?? today };
  }, [pains, days, today]);
  // start: dzień z wyszukiwarki albo ostatni z zapisem (dziś, jeśli coś dziś zapisane)
  useEffect(() => {
    if (!visible) return;
    setMode('day'); setStack([ROOT]); setPick(null); setAll(false);
    setSel(day && day <= today ? day : line.last);
  }, [visible, day]); // eslint-disable-line react-hooks/exhaustive-deps

  const from = mode === 'month' ? shiftDate(today, -29) : null;
  const stats = useMemo(() => (mode === 'day' ? [] : placeStats(pains, from)), [mode, pains, from]);
  const selPains = useMemo(() => pains.filter((p) => p.days[sel] != null), [pains, sel]);
  const shown = useMemo(() => (mode === 'day' ? selPains.map((p) => ({ p, level: p.days[sel] })) : heat(stats)), [mode, selPains, sel, stats]);
  const [hard, soft] = useMemo(() => [marksFor(level, sex, shown.filter((x) => isRealPain(x.p))), marksFor(level, sex, shown.filter((x) => !isRealPain(x.p)))], [shown, level, sex]);

  // przybliżanie: jak w formularzu, ale bez zapisywania — część na końcu drogi filtruje listę
  const tap = (id: string) => {
    const r = tapResult(level, id);
    haptic.tap();
    if ('drill' in r) { setPick(null); setStack((st) => [...st, r.drill]); return; }
    setPick((x) => (x === id ? null : id));
  };
  const switchView = (view: ViewKey) => {
    haptic.select(); setPick(null);
    if (view === 'organs' && (level.view === 'body' || level.view === 'muscles')) { setStack((st) => [...st, { view: 'organs', from: 'belly' }]); return; }
    setStack((st) => [...st.slice(0, -1), { ...st[st.length - 1], view }]);
  };
  const back = (): boolean => {
    if (pick) { haptic.tap(); setPick(null); return true; }
    if (stack.length > 1) { haptic.tap(); setStack((st) => st.slice(0, -1)); return true; }
    return false;
  };
  const here = (p: Pain) => (pick ? painIn(level, pick, p) : inLevel(level, sex, p));
  const pickLabel = useMemo(() => {
    if (!pick) return null;
    const r = tapResult(level, pick);
    return 'place' in r ? painLabel({ id: '', kinds: [], days: {}, createdAt: '', updatedAt: '', ...r.place }) : null;
  }, [pick, level]);
  const zoomed = stack.length > 1 || !!pick;

  const selDay = days.find((d) => d.date === sel) ?? null;
  const mood = moods.get(sel);
  const mental = [mood ? `humor: ${MOOD_LABELS[roundLevel(mood.mood)].toLowerCase()}` : null, selDay?.sleepQ != null ? `sen: ${SLEEP_LABELS[roundLevel(selDay.sleepQ)].toLowerCase()}` : null].filter(Boolean).join(' · ');
  const syms = (selDay?.symptoms ?? []).map((k) => SYMPTOMS.find((x) => x.id === k)?.label).filter(Boolean).join(', ');
  const painDays = useMemo(() => [...painByDate(pains).entries()].filter(([d, l]) => l > 0 && (!from || d >= from)).length, [pains, from]);

  const list = [...pains].filter(here).sort((a, b) => painLast(b).localeCompare(painLast(a)));
  const places = stats.filter((x) => here(x.pain));
  const empty = !line.marks.size;
  const figH = Math.round(Math.min(460, Math.max(300, winH * 0.42)));
  const openDay = (d: string) => { haptic.tap(); setMode('day'); setSel(d); };

  const header = (
    <View style={s.headRow}>
      <Text style={s.title}>Ciało</Text>
      <TouchableOpacity style={s.add} onPress={() => { haptic.tap(); onEdit(null); }} accessibilityRole="button" accessibilityLabel="Wpis na dziś">
        <Plus size={15} color={s.addTxt.color} />
        <Text style={s.addTxt}>Dziś</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <AppBottomSheet fixedHeight visible={visible} onClose={onClose} onBack={back} header={header} maxHeightRatio={0.94}
      footer={empty || mode !== 'day' ? undefined : <BodyTimeline from={line.from} to={today} marks={line.marks} value={sel} onChange={setSel} />}>
      {empty ? (
        <Text style={s.empty}>Jeszcze nic tu nie ma. Gdy coś boli, stuknij kafel Ciało i zaznacz miejsce na ludziku.</Text>
      ) : (
        <View style={s.body}>
          <View style={s.seg}><Segmented options={MODES} activeKey={mode} onChange={(k) => setMode(k as Mode)} /></View>
          <View>
            <View style={s.crumbs}>
              {zoomed ? (
                <TouchableOpacity style={s.backBtn} hitSlop={8} onPress={back} accessibilityRole="button" accessibilityLabel="Wstecz">
                  <ChevronLeft size={16} color={s.addTxt.color} />
                  <Text style={s.backTxt}>Wstecz</Text>
                </TouchableOpacity>
              ) : <Text style={s.hint}>Obróć palcem, stuknij, żeby przybliżyć</Text>}
              {zoomed && <Text style={s.crumbTxt} numberOfLines={1}>{pickLabel ?? titleOf(level)}</Text>}
            </View>
            <View>
              <Body3D level={level} sex={sex} height={figH} marks={hard} softMarks={soft} selected={NONE} onTap={tap} autoTurn />
              <LayerTabs view={level.view} figH={figH} onPick={switchView} />
            </View>
            {level.view === 'head' && <Text style={s.credit}>model głowy: Lee Perry-Smith, Infinite Realities (CC BY 3.0)</Text>}
            {level.view === 'organs' && <Text style={s.credit}>model narządów: BodyParts3D, © DBCLS (CC BY-SA 2.1 JP)</Text>}
          </View>

          {mode === 'day' ? (
            <View style={s.card}>
              <View style={s.cardTop}>
                <Text style={[s.dayHead, { flex: 1 }]}>{sel === today ? 'Dziś' : dayHead(sel)}</Text>
                <TouchableOpacity hitSlop={12} style={s.edit} onPress={() => { haptic.tap(); onEdit(sel === today ? null : sel); }} accessibilityRole="button" accessibilityLabel="Edytuj ten dzień">
                  <Pencil size={12} color={s.meta.color} />
                  <Text style={s.editTxt}>Edytuj</Text>
                </TouchableOpacity>
              </View>
              {selPains.map((p) => {
                const nth = Math.round((Date.parse(`${sel}T12:00:00`) - Date.parse(`${painFirst(p)}T12:00:00`)) / 86400000) + 1, n = painSpanDays(p);
                return (
                  <View key={p.id} style={s.lvl}>
                    <View style={[s.dot, isRealPain(p) ? s.dotPain : s.dotSoft]} />
                    <View style={{ flex: 1 }}><Text style={s.lvlTxt}>{painLabel(p)}</Text>
                    <Text style={s.meta}>{`${SENSE_BY_ID[senseOf(p)].verb} · ${levelLabels(senseOf(p))[p.days[sel]]}${n > 1 ? ` · dzień ${nth} z ${n}` : ''}`}</Text></View>
                  </View>
                );
              })}
              {selDay?.feel != null && <Text style={s.lvlTxt}>{`ciało: ${FEEL_LABELS[roundLevel(selDay.feel)].toLowerCase()}`}</Text>}
              {!!syms && <Text style={s.lvlTxt}>{syms}</Text>}
              {selDay?.note ? <Text style={s.note}>{selDay.note}</Text> : null}
              {!selPains.length && selDay?.feel == null && !syms && !selDay?.note && <Text style={s.meta}>Ciało bez zapisów. Strzałki przy osi skaczą do dni z zapisem.</Text>}
              {!!mental && <Text style={s.meta}>{mental}</Text>}
            </View>
          ) : (
            <View style={s.section}>
              <View style={s.cardTop}>
                <Text style={[s.cap, { flex: 1 }]}>Najczęściej</Text>
                <Text style={s.meta}>{`${painDays} ${plural(painDays, 'dzień', 'dni', 'dni')} z bólem`}</Text>
              </View>
              {places.length === 0
                ? <Text style={s.meta}>{zoomed ? 'W tym miejscu nic nie zapisano.' : 'W tym okresie nic nie bolało.'}</Text>
                : <View style={s.card}>{places.slice(0, all ? 40 : FIRST).map((x) => <Place key={`${x.soft}${x.label}`} x={x} max={stats[0].days} today={today} onPress={() => openDay(x.last)} />)}</View>}
            </View>
          )}

          {mode !== 'day' ? (places.length > FIRST && <More open={all} n={places.length} onPress={() => setAll((x) => !x)} />) : (list.length > 0 || zoomed) && (
            <View style={s.section}>
              <Text style={s.cap}>{pickLabel ? pickLabel : stack.length > 1 ? titleOf(level) : 'Wszystkie zgłoszenia'}</Text>
              {!list.length && <Text style={s.meta}>W tym miejscu nic nie zapisano.</Text>}
              {list.slice(0, all ? 60 : FIRST).map((p) => {
                const act = isPainActive(p, today);
                const kinds = p.kinds.map(kindLabel).filter(Boolean).join(', ');
                const span = painSpanDays(p);
                return (
                  <TouchableOpacity key={p.id} style={s.card} activeOpacity={0.7} onPress={() => openDay(painLast(p))}>
                    <View style={s.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.name}>{painLabel(p)}</Text>
                        <Text style={s.meta}>
                          {[act ? 'trwa' : p.endedAt ? `przeszło ${shortDate(p.endedAt)}` : `ostatnio ${shortDate(painLast(p))}`,
                            isRealPain(p) ? null : SENSE_BY_ID[senseOf(p)].label, `od ${shortDate(painFirst(p))}`, span > 1 ? `${span} dni` : '1 dzień', kinds || null].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <TouchableOpacity hitSlop={12} onPress={() => { haptic.tap(); removeWithUndo(useWellbeingStore, 'pains', p, 'Usunięto ból'); }} accessibilityLabel="Usuń ból">
                        <Trash2 size={15} color={s.meta.color} />
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                );
              })}
              {list.length > FIRST && <More open={all} n={list.length} onPress={() => setAll((x) => !x)} />}
            </View>
          )}
        </View>
      )}
    </AppBottomSheet>
  );
}

function More({ open, n, onPress }: { open: boolean; n: number; onPress: () => void }) {
  const s = makeS();
  return (
    <TouchableOpacity style={s.more} onPress={() => { haptic.tap(); onPress(); }} accessibilityRole="button">
      <Text style={s.editTxt}>{open ? 'Pokaż mniej' : `Pokaż wszystkie (${n})`}</Text>
    </TouchableOpacity>
  );
}

/** Miejsce z okresu: ile dni (pasek względem najczęstszego) i kiedy ostatnio; stuknięcie = tamten dzień. */
function Place({ x, max, today, onPress }: { x: PlaceStat; max: number; today: string; onPress: () => void }) {
  const s = makeS();
  return (
    <TouchableOpacity style={s.place} onPress={onPress} activeOpacity={0.7}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.lvlTxt} numberOfLines={1}>{x.label}</Text>
        <View style={s.track}><View style={[s.fill, { width: `${Math.max(4, (x.days / max) * 100)}%` }, x.soft && s.fillSoft]} /></View>
        <Text style={s.meta} numberOfLines={1}>{`${ago(x.last, today)} · zwykle ${levelLabels(senseOf(x.pain))[roundLevel(x.avg)]}`}</Text>
      </View>
      <Text style={s.placeN}>{x.days}<Text style={s.meta}>{x.days === 1 ? ' dzień' : ' dni'}</Text></Text>
      <ChevronRight size={15} color={s.meta.color} />
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  add: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, backgroundColor: c.ui.in },
  addTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  empty: { fontSize: 13, lineHeight: 19, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center', paddingVertical: spacing[6], paddingHorizontal: spacing[3] },
  section: { gap: spacing[2] },
  cap: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  card: { backgroundColor: c.ui.in, borderRadius: radius.md, padding: spacing[3], gap: 4 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2] },
  name: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  meta: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  note: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_400Regular', color: c.text.secondary },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotSoft: { borderWidth: 2, borderColor: SOFT },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  editTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  lvlTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  body: { gap: spacing[4], paddingBottom: spacing[4] },
  seg: { flexDirection: 'row', marginTop: spacing[2] },
  crumbs: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 32 },
  crumbTxt: { flex: 1, textAlign: 'right', fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 32, paddingLeft: 6, paddingRight: spacing[3], borderRadius: radius.full, backgroundColor: c.ui.in },
  backTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  hint: { flex: 1, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, textAlign: 'center' },
  credit: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center', marginTop: 4 },
  dayHead: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.bright },
  lvl: { flexDirection: 'row', alignItems: 'baseline', gap: 8, minHeight: 24 },
  dotPain: { backgroundColor: c.accent.red },
  place: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: 7 },
  placeN: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: 3, backgroundColor: c.ui.in2, marginVertical: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: c.accent.red },
  fillSoft: { backgroundColor: SOFT },
  more: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
}));
