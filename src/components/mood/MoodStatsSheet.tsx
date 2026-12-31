import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import Segmented from '@/components/design/Segmented';
import { SheetCard } from '@/components/design/SheetCard';
import YearPixels from '@/components/mood/YearPixels';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { SLEEP_LABELS, isRealPain } from '@/types/wellbeing';
import { painLabel } from '@/utils/wellbeing';
import { useModule } from '@/store/modulesStore';
import type { Pain } from '@/types/wellbeing';

import { useMoodStore } from '@/store/moodStore';
import { useCollectionStore } from '@/store/collectionStore';
import { useScreenTimeStore } from '@/store/screenTimeStore';
import { useGoodThingsStore } from '@/store/goodThingsStore';
import { goodList, goodStreak } from '@/utils/goodThings';
import { todayISO } from '@/utils/date';
import type { Expense } from '@/types/finances';
import { roundLevel, MOOD_LABELS, ENERGY_LABELS, CALM_COLORS } from '@/types/mood';
import { dailyMood, moodSummary, lastDays, weekdayMood, oddWeekday, yearPixels, yearValues, levelCounts, moodLinks, splitLinks, tagMood, type MoodLink } from '@/utils/moodStats';
import { haptic } from '@/utils/haptics';
import { plural } from '@/utils/plural';
import { DATE_LOCALE } from '@/i18n';

const NO_PAINS: Pain[] = [];

// Zakładka humoru (2026-11-18, user: "przy humorze mini przycisk do zakładki — średnia, pixel year i wykresy, może
// zależności od zakupów"). Logika: utils/moodStats.ts. Otwierana przyciskiem w kaflu Samopoczucie w Daily.
// Przebudowa 2026-12-26 (user: „za dużo tam kolorów, nie wiadomo na co patrzymy”): kolor ma TYLKO rok w pikselach
// (YearPixels, CALM_COLORS), reszta jest biało-szara. Kolejność: rok z podglądem dnia, jedno zdanie o miesiącu, co
// podnosi i co obniża humor (bez wierszy „bez różnicy”), dni tygodnia, dobre rzeczy, tagi.
const n1 = (v: number) => v.toFixed(1).replace('.', ',');
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${n1(Math.abs(v))}`;
const dayName = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(DATE_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const LEVELS = [1, 2, 3, 4, 5] as const;

export default function MoodStatsSheet({ visible, onClose, onAdd, onGood, onBody, expenses, day }: {
  visible: boolean; onClose: () => void; onAdd: () => void; onGood?: (date: string) => void; onBody?: (date: string) => void; expenses: Expense[];
  /** Dzień z wyszukiwarki — od razu wybrany na siatce roku. */
  day?: string | null;
}) {
  const s = makeS();
  const today = todayISO();
  const entries = useMoodStore((st) => st.entries);
  const healthLog = useCollectionStore((st) => st.healthLog);
  const days = useMemo(() => dailyMood(entries), [entries]);
  const sum = useMemo(() => moodSummary(days, 30), [days]);
  const month = useMemo(() => lastDays(days, 30), [days]);
  const week = useMemo(() => weekdayMood(days), [days]);
  const screenDays = useScreenTimeStore((st) => st.days);
  const goodItems = useGoodThingsStore((st) => st.items);
  const goods = useMemo(() => goodList(goodItems), [goodItems]);
  const goodDates = useMemo(() => new Set(goods.map((g) => g.date)), [goods]);
  const links = useMemo(() => splitLinks(moodLinks(days, expenses, healthLog, screenDays, goodDates)), [days, expenses, healthLog, screenDays, goodDates]);
  const tags = useMemo(() => tagMood(entries), [entries]);
  // Sen (2026-12-21, user: „sen, humor i wszystko psychiczne w jednym miejscu”): jakość snu z rana.
  const wellDays = useWellbeingStore((st) => st.days);
  const bodyOn = useModule('body');
  const allPains = useWellbeingStore((st) => st.pains);
  const pains = bodyOn ? allPains : NO_PAINS;
  const sleepBy = useMemo(() => new Map(wellDays.filter((d) => d.sleepQ != null).map((d) => [d.date, d.sleepQ as number])), [wellDays]);
  const sleep = useMemo(() => {
    const list = month.map(({ date }) => sleepBy.get(date) ?? null);
    const vs = list.filter((x): x is number => x != null);
    return { list, avg: vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null };
  }, [sleepBy, month]);

  const [what, setWhat] = useState<'mood' | 'sleep'>('mood');
  const years = useMemo(() => {
    const ys = new Set<number>([new Date().getFullYear()]);
    for (const d of [...days.keys(), ...sleepBy.keys()]) ys.add(Number(d.slice(0, 4)));
    return [...ys].sort();
  }, [days, sleepBy]);
  const [year, setYear] = useState(new Date().getFullYear());
  const pixels = useMemo(() => (what === 'mood' ? yearPixels(days, year) : yearValues(sleepBy, year)), [what, days, sleepBy, year]);
  const counts = useMemo(() => levelCounts(pixels), [pixels]);
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setSel(day ?? null);
    if (day) { setWhat('mood'); setYear(Number(day.slice(0, 4))); }
  }, [visible, day]);

  const odd = useMemo(() => oddWeekday(week), [week]);
  const picked = useMemo(() => (sel ? {
    mood: days.get(sel) ?? null, sleep: sleepBy.get(sel) ?? null,
    entries: entries.filter((e) => e.date === sel && (e.note?.trim() || e.tags.length)),
    pains: pains.filter((p) => p.days[sel] != null && isRealPain(p)).map(painLabel),
    good: goods.find((g) => g.date === sel)?.text ?? null,
  } : null), [sel, days, sleepBy, entries, pains, goods]);
  const flat = sum.delta == null || Math.abs(sum.delta) < 0.15;

  return (
    <AppBottomSheet visible={visible} onClose={onClose} maxHeightRatio={0.92}
      header={
        <View style={s.headRow}>
          <Text style={s.title}>Samopoczucie</Text>
          <TouchableOpacity style={s.addBtn} onPress={() => { haptic.tap(); onAdd(); }} activeOpacity={0.8} accessibilityLabel="Dodaj wpis o samopoczuciu">
            <Plus size={14} color={colors.bg.primary} /><Text style={s.addTxt}>Dodaj</Text>
          </TouchableOpacity>
        </View>
      }>
      {days.size === 0 && sleepBy.size === 0 ? (
        <SheetCard><Text style={s.empty}>Brak wpisów — zapisz pierwszy humor, a tu pojawią się średnie, rok w pikselach i zależności.</Text></SheetCard>
      ) : (
        <>
          <SheetCard title="Rok w pikselach"
            right={years.length > 1 ? (
              <View style={s.yearNav}>
                <TouchableOpacity hitSlop={12} disabled={year <= years[0]} onPress={() => { haptic.tap(); setYear((y) => y - 1); }} accessibilityLabel="Poprzedni"><ChevronLeft size={16} color={year <= years[0] ? colors.ui.dim : colors.text.primary} /></TouchableOpacity>
                <Text style={s.capR}>{year}</Text>
                <TouchableOpacity hitSlop={12} disabled={year >= years[years.length - 1]} onPress={() => { haptic.tap(); setYear((y) => y + 1); }} accessibilityLabel="Następny"><ChevronRight size={16} color={year >= years[years.length - 1] ? colors.ui.dim : colors.text.primary} /></TouchableOpacity>
              </View>
            ) : <Text style={s.capR}>{year}</Text>}>
            {sleepBy.size > 0 && (
              <View style={s.seg}><Segmented options={[{ key: 'mood', label: 'Humor' }, { key: 'sleep', label: 'Sen' }]} activeKey={what} onChange={(k) => setWhat(k as 'mood' | 'sleep')} /></View>
            )}
            <YearPixels rows={pixels} year={year} sel={sel} onSelect={setSel} />
            <View style={s.legend}>
              {LEVELS.map((l) => (
                <View key={l} style={s.legItem}>
                  <View style={[s.legSq, { backgroundColor: CALM_COLORS[l] }]} />
                  <Text style={s.legTxt} numberOfLines={1}>{MOOD_LABELS[l].toLowerCase()}</Text>
                  <Text style={s.legN}>{counts[l - 1]}</Text>
                </View>
              ))}
            </View>
            {picked && sel ? (
              <View style={s.day}>
                <Text style={s.dayHead}>{dayName(sel)}</Text>
                {picked.mood == null && picked.sleep == null && !picked.pains.length && !picked.good
                  ? <Text style={s.sub}>{sel > today ? 'Ten dzień dopiero będzie' : 'Bez zapisów'}</Text> : null}
                {picked.mood && <Text style={s.dayMain}>{MOOD_LABELS[roundLevel(picked.mood.mood)]}{picked.mood.energyKnown !== false && <Text style={s.daySide}>{`  energia: ${ENERGY_LABELS[roundLevel(picked.mood.energy)].toLowerCase()}`}</Text>}</Text>}
                {picked.sleep != null && <Text style={s.dayLine}>{`Sen: ${SLEEP_LABELS[roundLevel(picked.sleep)].toLowerCase()}`}</Text>}
                {picked.entries.map((e) => (
                  <Text key={e.id} style={s.dayLine}>{[e.note?.trim(), e.tags.map((t) => `#${t}`).join(' ')].filter(Boolean).join('  ')}</Text>
                ))}
                {picked.good && (
                  <TouchableOpacity onPress={() => { haptic.tap(); onGood?.(sel); }} activeOpacity={0.7}><Text style={s.dayLine}>{`Dobra rzecz: ${picked.good}`}</Text></TouchableOpacity>
                )}
                {picked.pains.length > 0 && (
                  <TouchableOpacity style={s.dayGo} onPress={() => { haptic.tap(); onBody?.(sel); }} activeOpacity={0.7}>
                    <Text style={[s.dayLine, { flex: 1 }]}>{`Bolało: ${picked.pains.join(', ')}`}</Text>
                    <ChevronRight size={15} color={colors.text.muted} />
                  </TouchableOpacity>
                )}
              </View>
            ) : <Text style={s.note}>Stuknij dzień, żeby zobaczyć, co wtedy było.</Text>}
          </SheetCard>

          <SheetCard title="Ostatnie 30 dni" right={<Text style={s.capR}>{`${sum.days} ${plural(sum.days, 'dzień', 'dni', 'dni')} z wpisem`}</Text>}>
            <Text style={s.big}>{sum.avg != null ? MOOD_LABELS[roundLevel(sum.avg)] : '—'}</Text>
            {sum.delta != null && (
              <Text style={s.sub}>{flat ? 'tak jak miesiąc wcześniej' : sum.delta > 0 ? `lepiej niż miesiąc wcześniej (${signed(sum.delta)})` : `gorzej niż miesiąc wcześniej (${signed(sum.delta)})`}</Text>
            )}
            <Bars label="Humor" avg={sum.avg} list={month.map(({ d }) => d?.mood ?? null)} />
            {sleep.avg != null && <Bars label="Sen" avg={sleep.avg} list={sleep.list} />}
            <View style={s.axisRow}><Text style={s.axis}>30 dni temu</Text><Text style={s.axis}>dziś</Text></View>
          </SheetCard>

          <SheetCard title="Co idzie w parze z humorem">
            {!links.up.length && !links.down.length && !links.same.length ? (
              <Text style={s.empty}>{days.size >= 14 ? 'Na razie nic nie robi wyraźnej różnicy.' : 'Za mało danych — zależności pojawią się, gdy będzie po kilka dni w każdej grupie (sen, kroki, wydatki, słodycze, czas z telefonem, dobra rzecz dnia, weekend).'}</Text>
            ) : (
              <>
                <Links title="Lepszy, gdy" rows={links.up} />
                <Links title="Gorszy, gdy" rows={links.down} />
                {!links.up.length && !links.down.length && <Text style={s.empty}>Na razie nic nie robi wyraźnej różnicy.</Text>}
                <Text style={s.note}>Średni humor (1–5) w takie dni i w pozostałe. To zbieżność, nie dowód, że jedno powoduje drugie.</Text>
              </>
            )}
          </SheetCard>

          {week.some((w) => w.n >= 2) && (
            <SheetCard title="Dni tygodnia" right={<Text style={s.capR}>{!odd ? 'podobnie każdego dnia' : odd.better ? `najlepiej: ${week[odd.i].label}` : `najsłabiej: ${week[odd.i].label}`}</Text>}>
              <View style={s.wd}>
                {week.map((w, i) => (
                  <View key={w.label} style={s.wdCol}>
                    <View style={s.wdTrack}>
                      <Text style={[s.wdVal, i === odd?.i && s.hi]}>{w.avg != null ? n1(w.avg) : '—'}</Text>
                      {w.avg != null && <View style={[s.wdFill, { height: 4 + ((w.avg - 1) / 4) * 44 }, i === odd?.i && s.fillHi]} />}
                    </View>
                    <Text style={[s.wdLab, i === odd?.i && s.hi]}>{w.label}</Text>
                  </View>
                ))}
              </View>
            </SheetCard>
          )}

          {goods.length > 0 && (
            <SheetCard title="Dobre rzeczy" right={<Text style={s.capR}>zapisane: {goods.length}{goodStreak(goodItems, today) >= 2 ? ` · ${goodStreak(goodItems, today)} dni z rzędu` : ''}</Text>}>
              {goods.slice(0, 6).map((g) => (
                <TouchableOpacity key={g.id} style={s.goodRow} activeOpacity={0.7} onPress={() => { haptic.tap(); onGood?.(g.date); }}>
                  <Text style={s.goodDate}>{new Date(`${g.date}T12:00:00`).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' })}</Text>
                  <Text style={s.goodTxt} numberOfLines={2}>{g.text}</Text>
                </TouchableOpacity>
              ))}
              <Text style={s.note}>Stuknij wpis, żeby go zmienić; wszystkie znajdziesz w wyszukiwarce (lupa). Nowy wpisujesz przy zapisie humoru.</Text>
            </SheetCard>
          )}

          {tags.length > 0 && (
            <SheetCard title="Tagi" right={<Text style={s.capR}>średni humor</Text>}>
              <View style={s.tags}>
                {[...tags.slice(0, 4), ...tags.slice(4).slice(-3)].map((t) => (
                  <View key={t.tag} style={s.tag}>
                    <Text style={s.tagTxt}>{t.tag}</Text>
                    <Text style={s.tagN}>{n1(t.avg)}</Text>
                  </View>
                ))}
              </View>
            </SheetCard>
          )}
        </>
      )}
    </AppBottomSheet>
  );
}

/** 30 dni jednym szarym paskiem słupków: podpis i średnia po lewej, dziś najjaśniejszy. */
function Bars({ label, avg, list }: { label: string; avg: number | null; list: (number | null)[] }) {
  const s = makeS();
  return (
    <View style={s.barsRow}>
      <View style={s.barsLab}><Text style={s.barsName}>{label}</Text><Text style={s.barsAvg}>{avg != null ? n1(avg) : '—'}</Text></View>
      <View style={s.bars}>
        {list.map((v, i) => (
          <View key={i} style={s.barCol}>
            {v != null ? <View style={[s.bar, { height: `${14 + ((v - 1) / 4) * 86}%` }, i === list.length - 1 && s.fillHi]} /> : <View style={s.barNone} />}
          </View>
        ))}
      </View>
    </View>
  );
}

function Links({ title, rows }: { title: string; rows: MoodLink[] }) {
  const s = makeS();
  if (!rows.length) return null;
  return (
    <View style={s.lGroup}>
      <Text style={s.lTitle}>{title}</Text>
      {rows.map((l) => (
        <View key={l.key} style={s.lRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.lLabel} numberOfLines={1}>{l.label}</Text>
            <Text style={s.lSub} numberOfLines={1}>{`${n1(l.a)}, a gdy ${l.vs}: ${n1(l.b)} · ${l.na} dni`}</Text>
          </View>
          <Text style={s.lDiff}>{signed(l.diff)}</Text>
        </View>
      ))}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  goodRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 5 },
  goodDate: { width: 52, fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, paddingTop: 1 },
  goodTxt: { flex: 1, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: spacing[2] },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.text.bright, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 7 },
  addTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },
  capR: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  empty: { fontSize: 12, lineHeight: 17, fontFamily: 'Inter_500Medium', color: c.text.muted },
  axisRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  axis: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  yearNav: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  lSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  note: { fontSize: 12, lineHeight: 15, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.ui.in2, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 6 },
  tagTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
  tagN: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  big: { fontSize: 30, fontFamily: 'Inter_900Black', letterSpacing: -0.5, color: c.text.bright },
  sub: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  hi: { color: c.text.bright },
  fillHi: { backgroundColor: c.text.bright },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing[3], marginTop: spacing[3] },
  barsLab: { width: 46 },
  barsName: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  barsAvg: { fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  bars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 38 },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '100%', borderRadius: 2, backgroundColor: c.ui.dim },
  barNone: { width: 3, height: 3, borderRadius: 2, backgroundColor: c.ui.dim, opacity: 0.6 },
  seg: { flexDirection: 'row', marginBottom: spacing[3] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing[3], rowGap: 6, marginTop: spacing[3] },
  legItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legSq: { width: 10, height: 10, borderRadius: 2 },
  legTxt: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  legN: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  day: { marginTop: spacing[3], padding: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in2, gap: 4 },
  dayHead: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  dayMain: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright },
  daySide: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  dayLine: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
  dayGo: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
  lGroup: { marginBottom: spacing[2] },
  lTitle: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginBottom: 2 },
  lRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: 7 },
  lDiff: { fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  wd: { flexDirection: 'row', gap: spacing[2] },
  wdCol: { flex: 1, alignItems: 'center', gap: 4 },
  wdVal: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, fontVariant: ['tabular-nums'] },
  wdTrack: { width: '100%', height: 68, justifyContent: 'flex-end', alignItems: 'center', gap: 4 },
  wdFill: { width: '100%', borderRadius: 4, backgroundColor: c.ui.dim },
  wdLab: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
}));
