import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Pressable, PanResponder, Animated } from 'react-native';
import { ChevronLeft, ChevronRight, LayoutGrid, Trophy } from 'lucide-react-native';
import FitText from '@/ui/FitText';
import { colors } from '@/theme/colors';
import { isLight } from '@/theme/mode';
import { spacing, radius, themedStyles } from '@/theme';
import { useExpensesStore } from '@/store/expensesStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useMoodStore } from '@/store/moodStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { useCollectionStore } from '@/store/collectionStore';
import { useModule } from '@/store/modulesStore';
import type { MonthCard } from '@/utils/monthCards';
import { albumYears, barHeights, buildMonthDetail, type MonthDetail, type SubLine } from '@/utils/monthDetail';
import { MONTHS_SHORT } from '@/utils/trend';
import { fmtDur } from '@/utils/sleepStats';
import { money, zl } from '@/utils/money';
import { plural } from '@/utils/plural';
import { haptic } from '@/utils/haptics';
import { tr } from '@/i18n';

// Karty miesięcy (2026-12-27, user: „buduj karty tak jak na obrazku”): album roku z małych kafli, stuknięcie otwiera
// miesiąc (strzałki albo przesunięcie = sąsiedni). Liczby: utils/monthDetail.ts, okno: CollectionSheet.tsx.
const GOLD = isLight ? '#86651A' : '#D4B062';
export const PART = { fixed: '#60A5FA', variable: '#A78BFA', food: '#FBBF24' };
const MONTHS_IN = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];
const MONTHS_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const mi = (key: string) => Number(key.slice(5, 7)) - 1;
const int = (n: number) => { const s = String(Math.round(n)); return s.length > 4 ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : s; };
const dec = (n: number) => n.toFixed(1).replace('.', ',');
/** Skrót na granicy słowa, bez wiszącego „+” czy myślnika. */
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '').replace(/[\s+,&–—-]+$/, '')}…` : s);
export const monthTitle = (c: MonthCard) => c.label.charAt(0).toUpperCase() + c.label.slice(1);

// Puchar na kaflu tylko za rekord pieniędzy — z każdą odznaką miał go prawie każdy miesiąc.
const PRIZE = ['Najtańszy miesiąc', 'Najdroższy miesiąc'];

function PartsBar({ c, height, width }: { c: MonthCard; height: number; width?: `${number}%` }) {
  const s = makeS();
  const parts = ([['fixed', c.fixed], ['variable', c.variable], ['food', c.food]] as const).filter(([, v]) => v > 0);
  return (
    <View style={[s.parts, { height, borderRadius: height / 2, width: width ?? '100%' }]}>
      {parts.map(([k, v]) => <View key={k} style={{ flex: v, minWidth: 2, backgroundColor: PART[k], opacity: 0.85 }} />)}
    </View>
  );
}

// ── Album ──────────────────────────────────────────────────────────────────────

export function MonthAlbum({ cards, onOpen }: { cards: MonthCard[]; onOpen: (key: string) => void }) {
  const s = makeS();
  const years = useMemo(() => albumYears(cards), [cards]);
  const max = Math.max(...cards.map((c) => c.spent), 1);
  return (
    <View style={{ gap: spacing[4] }}>
      {years.map((y) => (
        <View key={y.year}>
          <View style={s.yearRow}>
            <Text style={s.year}>{y.year}</Text>
            {y.avg != null && <Text style={s.mut}>{`średnio ${zl(y.avg)} na miesiąc`}</Text>}
          </View>
          <View style={s.grid}>
            {y.cells.map(({ key, card: c }) => c ? (
              <TouchableOpacity key={key} style={[s.tile, c.running && s.tileNow]} activeOpacity={0.75} onPress={() => { haptic.tap(); onOpen(key); }}
                accessibilityRole="button" accessibilityLabel={`${monthTitle(c)}, ${zl(c.spent)}`}>
                <View style={s.tileHead}>
                  <Text style={s.tileName}>{MONTHS_SHORT[mi(key)]}</Text>
                  {c.running ? <Text style={s.tileNowTxt}>trwa</Text> : c.badges.some((b) => PRIZE.includes(b)) ? <Trophy size={12} color={GOLD} /> : null}
                </View>
                <View style={{ gap: 7 }}>
                  <FitText style={s.tileSum}>{money(c.spent)}</FitText>
                  <PartsBar c={c} height={6} width={`${Math.max(12, (c.spent / max) * 100)}%`} />
                </View>
              </TouchableOpacity>
            ) : <View key={key} style={[s.tile, s.tileOff]}><Text style={[s.tileName, s.tileOffTxt]}>{MONTHS_SHORT[mi(key)]}</Text></View>)}
          </View>
        </View>
      ))}
      <View style={s.legendRow}>
        {([['Stałe', PART.fixed], ['Zmienne', PART.variable], ['Jedzenie', PART.food]] as const).map(([l, col]) => (
          <View key={l} style={s.legendIt}><View style={[s.dot, { backgroundColor: col }]} /><Text style={s.mut}>{l}</Text></View>
        ))}
      </View>
    </View>
  );
}

// ── Miesiąc ────────────────────────────────────────────────────────────────────

export function useMonthDetail(key: string | null, cards: MonthCard[]): MonthDetail | null {
  const expenses = useExpensesStore((st) => st.expenses);
  const log = useCollectionStore((st) => st.healthLog);
  const tasks = useCalendarStore((st) => st.tasks);
  const moods = useMoodStore((st) => st.entries);
  const pains = useWellbeingStore((st) => st.pains);
  const vehicles = useVehiclesStore((st) => st.vehicles);
  return useMemo(() => (key ? buildMonthDetail(key, cards, { expenses, log, tasks, moods, pains, vehicles }) : null),
    [key, cards, expenses, log, tasks, moods, pains, vehicles]);
}

export interface YouTile { l: string; v: string; unit?: string; sub: string | null }
/** Kafle „Ty”: tylko to, co ma dane i włączony moduł. Wspólne dla karty i obrazka do udostępnienia. */
export function useYouTiles(m: MonthDetail | null): YouTile[] {
  const watch = useModule('watch'), mood = useModule('mood'), car = useModule('vehicles'), body = useModule('body');
  return useMemo(() => {
    if (!m) return [];
    const out: YouTile[] = [];
    if (watch && m.steps) out.push({ l: 'Kroki', v: int(m.steps.v), sub: m.steps.prev != null ? `było ${int(m.steps.prev)}` : 'średnio dziennie' });
    if (watch && m.sleep) out.push({ l: 'Sen', v: fmtDur(m.sleep.v), sub: m.sleep.prev != null ? `było ${fmtDur(m.sleep.prev)}` : 'średnio na noc' });
    if (mood && m.mood) out.push({ l: 'Humor', v: dec(m.mood.avg), unit: '/ 5', sub: m.mood.prev != null ? `było ${dec(m.mood.prev)}` : `${m.mood.days} ${plural(m.mood.days, 'dzień', 'dni', 'dni')} z wpisem` });
    if (m.tasks) out.push({ l: 'Zadania', v: String(m.tasks.n), sub: m.tasks.prev != null ? `zrobione, było ${m.tasks.prev}` : 'zrobione' });
    if (car && m.car) out.push({ l: 'Auto', v: int(m.car.km), unit: 'km', sub: m.car.cons != null ? `${dec(m.car.cons)} l na 100 km` : m.car.prev != null ? `było ${int(m.car.prev)} km` : null });
    if (body && m.body) out.push({ l: 'Ciało', v: String(m.body.days), unit: plural(m.body.days, 'dzień bólu', 'dni bólu', 'dni bólu'), sub: m.body.place ? `najczęściej: ${m.body.place}` : null });
    return out;
  }, [m, watch, mood, car, body]);
}

/** Zdanie pod kwotą: [zwykły tekst, pogrubiony, zwykły]. */
export function saying(m: MonthDetail): { a?: string; b?: string; c?: string } {
  const c = m.card;
  if (c.running) return { a: m.typical ? `Miesiąc jeszcze trwa. Zwykle w całym wydajesz ${zl(m.typical)}.` : 'Miesiąc jeszcze trwa.' };
  const p = m.diffPct;
  const vs = p == null ? null : m.typicalN < 2
    ? (Math.abs(p) < 3 ? 'tyle co w poprzednim miesiącu' : `${Math.abs(p)}% ${p < 0 ? 'mniej' : 'więcej'} niż w poprzednim miesiącu`)
    : (Math.abs(p) < 3 ? 'tyle co zwykle' : `${Math.abs(p)}% ${p < 0 ? 'mniej' : 'więcej'} niż zwykle`);
  if (m.oneoff) return { a: `${cut(m.oneoff.name, 28)} to ${m.oneoff.pct}% miesiąca.`, b: `Bez tego ${zl(m.usual)}`, c: vs ? `, ${vs}.` : '.' };
  if (!vs) return {};
  return { b: vs.charAt(0).toUpperCase() + vs.slice(1), c: `, średnio wydajesz ${zl(m.typical!)}.` };
}

export function MonthNav({ cards, month, onMonth, fresh }: { cards: MonthCard[]; month: string; onMonth: (key: string) => void; fresh?: boolean }) {
  const s = makeS();
  const i = cards.findIndex((c) => c.key === month);
  const arrow = (to: MonthCard | undefined, Icon: typeof ChevronLeft, label: string) => (
    <TouchableOpacity style={s.arrow} disabled={!to} onPress={() => { haptic.select(); onMonth(to!.key); }} accessibilityRole="button" accessibilityLabel={label}>
      <Icon size={20} color={to ? colors.text.primary : colors.ui.dim} />
    </TouchableOpacity>
  );
  return (
    <View style={s.nav}>
      {arrow(cards[i + 1], ChevronLeft, 'Poprzedni miesiąc')}
      <View style={s.navMid}>
        <Text style={s.title} numberOfLines={1}>{cards[i] ? monthTitle(cards[i]) : ''}</Text>
        {fresh && <Text style={s.mut}>Nowa karta do kolekcji</Text>}
      </View>
      {arrow(cards[i - 1], ChevronRight, 'Następny miesiąc')}
    </View>
  );
}

export function MonthFooter({ onAlbum, onTx, onShare, busy }: { onAlbum: () => void; onTx: () => void; onShare: () => void; busy: boolean }) {
  const s = makeS();
  return (
    <View style={s.footer}>
      <TouchableOpacity style={s.fIcon} activeOpacity={0.8} onPress={() => { haptic.tap(); onAlbum(); }} accessibilityRole="button" accessibilityLabel="Wszystkie miesiące">
        <LayoutGrid size={18} color={colors.text.primary} />
      </TouchableOpacity>
      <TouchableOpacity style={s.fBtn} activeOpacity={0.8} onPress={() => { haptic.tap(); onTx(); }} accessibilityRole="button"><Text style={s.fTxt}>Transakcje</Text></TouchableOpacity>
      <TouchableOpacity style={[s.fBtn, s.fMain]} activeOpacity={0.8} disabled={busy} onPress={() => { haptic.tap(); onShare(); }} accessibilityRole="button">
        <Text style={[s.fTxt, s.fMainTxt]}>{busy ? 'Chwila…' : 'Udostępnij'}</Text>
      </TouchableOpacity>
    </View>
  );
}

export function MonthDetailView({ m, tiles, cards, onMonth, onExpense }: {
  m: MonthDetail; tiles: YouTile[]; cards: MonthCard[]; onMonth: (key: string) => void; onExpense: (id: string) => void;
}) {
  const s = makeS();
  const c = m.card;
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => setPick(null), [c.key]);

  // Wjazd z boku, z którego przyszedł miesiąc; przesunięcie palcem = sąsiedni (kolumny wykresu są klikalne → Capture).
  const x = useRef(new Animated.Value(0)).current;
  const last = useRef(c.key);
  useEffect(() => {
    if (last.current === c.key) return;
    x.setValue(c.key > last.current ? 36 : -36);
    last.current = c.key;
    Animated.timing(x, { toValue: 0, duration: 170, useNativeDriver: true }).start();
  }, [c.key, x]);
  const go = useRef<(d: 1 | -1) => void>(() => {});
  go.current = (d) => { const to = cards[cards.findIndex((k) => k.key === c.key) - d]; if (to) { haptic.select(); onMonth(to.key); } };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 48) go.current(g.dx < 0 ? 1 : -1); },
  })).current;

  const say = saying(m);
  const bars = useMemo(() => barHeights(m.days.map((d) => d.v)), [m.days]);
  const shown = m.days[pick ?? m.peak ?? 0];
  const mm = c.key.slice(5, 7);
  const part = (l: string, v: number, col: string, sub: SubLine | null) => (
    <View key={l} style={s.partCol}>
      <View style={s.legendIt}><View style={[s.dot, { backgroundColor: col }]} /><Text style={s.partL} numberOfLines={1}>{l}</Text></View>
      <FitText style={s.partV}>{money(v)}</FitText>
      {sub && sub.v < v ? <Text style={[s.mut, s.partS]} numberOfLines={2}>{`${tr(sub.label).toLowerCase()} ${money(sub.v)}`}</Text> : null}
    </View>
  );

  return (
    <Animated.View {...pan.panHandlers} style={{ gap: 10, transform: [{ translateX: x }] }}>
      <View style={s.card}>
        <View style={s.between}>
          <Text style={[s.mut, { flexShrink: 1 }]} numberOfLines={1}>{`${c.count} ${plural(c.count, 'płatność', 'płatności', 'płatności')}`}</Text>
          {c.badges[0] ? <View style={s.badge}><Trophy size={12} color={GOLD} /><Text style={s.badgeTxt} numberOfLines={1}>{c.badges[0]}</Text></View> : null}
        </View>
        <FitText style={s.big}>{money(c.spent)}<Text style={s.unit}> zł</Text></FitText>
        {(say.a || say.b) && <Text style={s.say}>{say.a ? <Text>{say.a}</Text> : null}{say.a && say.b ? ' ' : null}{say.b ? <Text style={s.sayB}>{say.b}</Text> : null}{say.c ? <Text>{say.c}</Text> : null}</Text>}
        <View style={{ marginTop: spacing[3] }}><PartsBar c={c} height={14} /></View>
        <View style={s.partRow}>
          {part('Stałe', c.fixed, PART.fixed, m.sub.fixed)}
          {part('Zmienne', c.variable, PART.variable, m.oneoff ? { label: 'w tym', v: m.oneoff.amount } : m.sub.variable)}
          {part('Jedzenie', c.food, PART.food, m.sub.food)}
        </View>
        {c.badges.length > 1 && <Text style={[s.mut, { marginTop: spacing[2] }]}>{c.badges.slice(1).join(' · ')}</Text>}
      </View>

      {m.peak != null && (
        <View style={s.card}>
          <View style={s.between}>
            <Text style={s.lab}>Dzień po dniu</Text>
            <Text style={s.mut}>{`${String(shown.d).padStart(2, '0')}.${mm} · ${zl(shown.v)}`}</Text>
          </View>
          <View style={s.chart}>
            {m.days.map((d, i) => {
              const on = i === (pick ?? m.peak);
              return (
                <Pressable key={d.d} style={s.chCol} onPress={() => { haptic.select(); setPick(i); }} accessibilityRole="button" accessibilityLabel={`${d.d}.${mm}, ${zl(d.v)}`}>
                  {bars[i].cut ? <><View style={[s.chBar, { height: 6 }, on && s.chOn]} /><View style={{ height: 2 }} /></> : null}
                  <View style={[s.chBar, { height: bars[i].cut ? 54 : Math.max(2, bars[i].h * 62) }, on && s.chOn]} />
                </Pressable>
              );
            })}
          </View>
          <View style={s.axis}>{[1, 8, 15, 22, 29].filter((d) => d <= m.days.length).map((d) => <Text key={d} style={[s.axisTxt, { left: `${((d - 0.5) / m.days.length) * 100}%` }]}>{d}</Text>)}</View>
          <Text style={[s.mut, { marginTop: 2 }]}>{shown.name ? `najwięcej: ${shown.name}` : 'nic nie wydane'}{pick == null ? ' · bez stałych opłat' : ''}</Text>
        </View>
      )}

      {c.biggest.length > 0 && (
        <View style={s.card}>
          <Text style={s.lab}>Najdroższe bez stałych</Text>
          <View style={{ marginTop: 4, marginBottom: -6 }}>
            {c.biggest.map((b) => (
              <TouchableOpacity key={b.id} style={s.row} activeOpacity={0.7} onPress={() => { haptic.tap(); onExpense(b.id); }} accessibilityRole="button" accessibilityLabel={`Edytuj ${b.name}`}>
                <Text style={s.rowD}>{`${b.date.slice(8, 10)}.${b.date.slice(5, 7)}`}</Text>
                <Text style={s.rowN} numberOfLines={2}>{b.name}</Text>
                <Text style={s.rowA}>{money(b.amount)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {c.income > 0 && (
        <View style={s.card}>
          <View style={s.between}><Text style={s.lab}>Wpływy i bilans</Text><Text style={s.mut}>{`wpływy ${money(c.income)}`}</Text></View>
          <FitText style={[s.big, s.bal, { color: c.balance >= 0 ? colors.accent.green : colors.accent.orange }]}>{money(c.balance)}<Text style={s.unit}> zł</Text></FitText>
          {c.running ? <Text style={s.mut}>na razie</Text> : m.oneoff ? <Text style={s.mut}>{`bez jednorazowego wydatku ${zl(c.balance + m.oneoff.amount)}`}</Text> : null}
        </View>
      )}

      {tiles.length > 0 && (
        <View style={s.card}>
          <View style={[s.between, { marginBottom: 10 }]}>
            <Text style={s.lab}>{`Ty w ${MONTHS_IN[mi(c.key)]}`}</Text>
            {tiles.some((t) => t.sub?.includes('było')) && <Text style={s.mut}>{`wobec ${MONTHS_GEN[(mi(c.key) + 11) % 12]}`}</Text>}
          </View>
          <View style={s.you}>
            {tiles.map((t) => (
              <View key={t.l} style={s.youT}>
                <Text style={s.mut}>{t.l}</Text>
                <FitText style={s.youV}>{t.v}{t.unit ? <Text style={s.youU}>{` ${t.unit}`}</Text> : null}</FitText>
                {t.sub ? <Text style={s.mut} numberOfLines={2}>{t.sub}</Text> : null}
              </View>
            ))}
          </View>
        </View>
      )}

      {m.changes.length > 0 && (
        <View style={s.card}>
          <Text style={s.lab}>Co się zmieniło</Text>
          <View style={{ marginTop: 4, marginBottom: -6 }}>
            {m.changes.map((h) => (
              <View key={h.label} style={s.row}>
                <Text style={s.rowN} numberOfLines={1}>{h.label}</Text>
                <Text style={s.mut}>{`było ${money(h.prev)}`}</Text>
                <Text style={[s.rowA, { minWidth: 64, textAlign: 'right' }]}>{money(h.cur)}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </Animated.View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  mut: { fontSize: 12, lineHeight: 16, fontFamily: 'Inter_600SemiBold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  lab: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] },
  dot: { width: 7, height: 7, borderRadius: 4 },
  parts: { flexDirection: 'row', gap: 2, overflow: 'hidden' },

  yearRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing[2], paddingHorizontal: 2, marginBottom: spacing[2] },
  year: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.bright },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexGrow: 1, flexBasis: '30%', minWidth: 0, height: 96, borderRadius: 16, padding: 11, backgroundColor: c.ui.in, justifyContent: 'space-between' },
  tileNow: { borderWidth: 1, borderColor: c.text.muted, padding: 10 },
  tileOff: { backgroundColor: 'transparent', borderWidth: 1, borderStyle: 'dashed', borderColor: c.ui.dim, padding: 10 },
  tileHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  tileName: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  tileOffTxt: { color: c.text.muted },
  tileNowTxt: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted },
  tileSum: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.bright, letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  legendRow: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: spacing[4] },
  legendIt: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: spacing[2], marginHorizontal: -10 },
  navMid: { flex: 1, minWidth: 0, alignItems: 'center' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

  card: { backgroundColor: c.ui.in, borderRadius: 18, padding: spacing[4] },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  badgeTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: GOLD, flexShrink: 1 },
  big: { fontSize: 38, fontFamily: 'Inter_900Black', color: c.text.bright, letterSpacing: -1.4, marginTop: 4, fontVariant: ['tabular-nums'] },
  bal: { fontSize: 30, letterSpacing: -1 },
  unit: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.muted, letterSpacing: 0 },
  say: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: 2 },
  sayB: { fontFamily: 'Inter_800ExtraBold', color: c.text.bright },
  partRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: spacing[3] },
  partCol: { flexShrink: 1, minWidth: 0, gap: 1 },
  partS: { letterSpacing: -0.1 },
  partL: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, flexShrink: 1 },
  partV: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },

  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 62, marginTop: spacing[3] },
  chCol: { flex: 1, height: '100%', justifyContent: 'flex-end', paddingHorizontal: 1.5 },
  chBar: { borderRadius: 2, backgroundColor: c.ui.dim },
  chOn: { backgroundColor: c.text.primary },
  axis: { height: 18, marginTop: 4 },
  axisTxt: { position: 'absolute', width: 24, marginLeft: -12, textAlign: 'center', fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted },

  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  rowD: { width: 38, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  rowN: { flex: 1, minWidth: 0, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  rowA: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.bright, fontVariant: ['tabular-nums'] },

  you: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  youT: { flexGrow: 1, flexBasis: '45%', minWidth: 0, backgroundColor: c.ui.in2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11, gap: 2 },
  youV: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },
  youU: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },

  footer: { flexDirection: 'row', gap: 8 },
  fIcon: { width: 48, height: 46, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in },
  fBtn: { flex: 1, height: 46, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in },
  fMain: { backgroundColor: c.text.bright },
  fTxt: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.primary },
  fMainTxt: { color: c.bg.primary },
}));
