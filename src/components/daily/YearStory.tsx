import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import FitText from '@/ui/FitText';
import { ArtIcon } from '@/components/daily/FactIcon';
import { artByKey, moodArt, spendArtKey } from '@/utils/factArt';
import CarSpin from '@/components/vehicles/CarSpin';
import YearPixels from '@/components/mood/YearPixels';
import { CALM_COLORS } from '@/types/mood';
import { DEFAULT_CAR_PAINT, bodyOf, type Vehicle } from '@/types/vehicles';
import { mainCarIn } from '@/utils/vehicleMatch';
import { useExpensesStore } from '@/store/expensesStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useCollectionStore } from '@/store/collectionStore';
import { useMoodStore } from '@/store/moodStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useWorkStore } from '@/store/workStore';
import { useGoodThingsStore } from '@/store/goodThingsStore';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { useModulesStore } from '@/store/modulesStore';
import { buildMonthCards } from '@/utils/monthCards';
import { buildYearStory, type YearStory as Story } from '@/utils/yearStory';
import { fmtDur } from '@/utils/sleepStats';
import { money } from '@/utils/money';
import { plural } from '@/utils/plural';
import { nextSheetId, sheetClosed, sheetOpened } from '@/services/undo';
import { SheetIdCtx, seeTouch } from '@/services/rest';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE, isEn, tr } from '@/i18n';
import { RawText } from '@/i18n/rn';

// „Twój rok” (2026-12-26): podsumowanie roku na pełnym ekranie, jedna rzecz na stronę. Przesunięcie palcem albo stuknięcie
// (prawa część = dalej, lewa = wstecz). Otwierane z Kolekcji („karty” w kaflu Miesiąc) i samo 31.12 / w styczniu.
// Liczby: utils/yearStory.ts. Kolor tylko tam, gdzie coś znaczy: humor, lakier auta, jeden wyróżniony słupek.
const int = (n: number) => Math.round(n).toLocaleString('pl-PL');
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'long' });
const EARTH_KM = 40075;
/** „zł” i liczba przy dacie nie zostają same w następnym wierszu. */
const nb = (v: string) => v.replace(/ zł/g, '\u00A0zł').replace(/(\d) (?=\p{L}+$)/u, '$1\u00A0');

function useStory(year: number, on: boolean): Story | null {
  const expenses = useExpensesStore((st) => st.expenses);
  return useMemo(() => {
    if (!on) return null;
    const c = useCalendarStore.getState(), log = useCollectionStore.getState().healthLog;
    const mods = useModulesStore.getState().on;
    const off = (k: string) => (mods as Record<string, boolean>)[k] === false; // wyłączony moduł nie ma strony
    return buildYearStory(year, {
      expenses, log: off('watch') ? {} : log, tasks: c.tasks, moods: off('mood') ? [] : useMoodStore.getState().entries,
      vehicles: off('vehicles') ? [] : useVehiclesStore.getState().vehicles, cards: buildMonthCards(expenses, log),
      events: [...c.events, ...c.gcalEvents], employers: off('work') ? [] : useWorkStore.getState().employers,
      goods: off('mood') ? [] : useGoodThingsStore.getState().items, pains: off('mood') ? [] : useWellbeingStore.getState().pains,
    });
  }, [year, on, expenses]);
}

export default function YearStory({ visible, year, onClose }: { visible: boolean; year: number; onClose: () => void }) {
  const s = makeS();
  const ins = useSafeAreaInsets();
  const st = useStory(year, visible);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [i, setI] = useState(0);
  const ref = useRef<ScrollView>(null);
  const id = useRef(0);
  if (!id.current) id.current = nextSheetId();
  useEffect(() => { if (visible) { sheetOpened(id.current); setI(0); } else sheetClosed(id.current); }, [visible]);
  useEffect(() => () => sheetClosed(id.current), []);

  const pages = useMemo(() => (st ? storyPages(st, s) : []), [st, s]);
  const go = (k: number) => {
    if (k < 0) return;
    if (k >= pages.length) { haptic.tap(); onClose(); return; }
    haptic.select();
    ref.current?.scrollTo({ x: k * box.w, animated: true });
    setI(k);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => { if (box.w) setI(Math.min(pages.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / box.w)))); };

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <SheetIdCtx.Provider value={id.current}>
        <View style={[s.root, { paddingTop: Math.max(ins.top, 12), paddingBottom: Math.max(ins.bottom, 12) }]} onStartShouldSetResponderCapture={seeTouch}>
          <StatusBar backgroundColor="transparent" translucent />
          <View style={s.top}>
            <View style={s.bars} accessibilityLabel={`Strona ${i + 1} z ${pages.length}`}>
              {pages.map((p, k) => <View key={p.key} style={[s.barSeg, k <= i && s.barOn]} />)}
            </View>
            <TouchableOpacity style={s.x} hitSlop={8} onPress={() => { haptic.tap(); onClose(); }} accessibilityRole="button" accessibilityLabel="Zamknij">
              <X size={20} color={colors.text.primary} />
            </TouchableOpacity>
          </View>
          <View style={{ flex: 1 }} onLayout={(e) => setBox({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}>
            {box.w > 0 && (
              <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll}
                onScroll={Platform.OS === 'web' ? onScroll : undefined} scrollEventThrottle={64}>
                {pages.map((p, k) => (
                  <Pressable key={p.key} style={{ width: box.w, height: box.h, overflow: 'hidden' }} accessible={false}
                    onPress={(e) => go(e.nativeEvent.pageX < box.w * 0.3 ? k - 1 : k + 1)}>
                    <Page on={k === i} still={Math.abs(k - i) > 1} h={box.h}>{p.node}</Page>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
          <View style={s.nextBox}><TouchableOpacity style={s.next} onPress={() => go(i + 1)} activeOpacity={0.8} accessibilityRole="button">
            <Text style={s.nextTxt}>{i >= pages.length - 1 ? 'Gotowe' : 'Dalej'}</Text>
          </TouchableOpacity></View>
        </View>
      </SheetIdCtx.Provider>
    </Modal>
  );
}

/** Wejście strony: treść lekko podjeżdża; dalsze strony niczego nie rysują (13 stron naraz ważyłoby za dużo). */
// Strona wyższa niż miejsce (mały telefon, duża czcionka) zmniejsza się w całości, zamiast uciekać za krawędź (2026-12-30).
function Page({ on, still, h, children }: { on: boolean; still: boolean; h: number; children: ReactNode }) {
  const s = makeS();
  const [ch, setCh] = useState(0);
  const fit = ch > h && h > 0 ? h / ch : 1;
  const a = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    if (!on) { a.setValue(0); return; }
    Animated.timing(a, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [on, a]);
  return (
    <Animated.View style={[s.page, { opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }), transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>
      {still ? null : <View onLayout={(e) => setCh(e.nativeEvent.layout.height)} style={[s.inner, fit < 1 && { transform: [{ scale: fit }] }]}>{children}</View>}
    </Animated.View>
  );
}

type S = ReturnType<typeof makeS>;
function storyPages(y: Story, s: S): { key: string; node: ReactNode }[] {
  const c = y.card;
  const out: { key: string; node: ReactNode }[] = [];
  // Ikona strony = pixel-art z ciekawostek (2026-12-30, user: „dodaj pixelowe, żeby urozmaicić”); gęste strony mają mniejszą.
  const add = (key: string, node: ReactNode, art?: string, px = 5) => out.push({ key, node: art ? <><View style={s.art}><ArtIcon art={artByKey(art)} px={px} /></View>{node}</> : node });
  const cap = (t: string) => <Text style={s.cap}>{t}</Text>;
  const big = (t: string, unit?: string) => <FitText style={s.big}>{t}{unit ? <Text style={s.unit}>{` ${unit}`}</Text> : null}</FitText>;
  const line = (l: string, v: string) => <View key={l} style={s.line}><Text style={s.lineL}>{l}</Text><Text style={s.lineV}>{nb(v)}</Text></View>;

  add('start', (
    <>
      <Text style={s.year}>{y.year}</Text>
      <Text style={s.say}>{y.running ? 'Twój rok, na razie.' : 'Twój rok.'}</Text>
      <Text style={s.txt}>
        {`${int(y.days)} ${plural(y.days, 'dzień', 'dni', 'dni')} z zapisem, od ${day(y.from)}.`}{' '}
        {`${int(c.count)} ${plural(c.count, 'wydatek', 'wydatki', 'wydatków')}`}
        {c.tasksDone > 0 ? `, ${int(c.tasksDone)} ${plural(c.tasksDone, 'zrobione zadanie', 'zrobione zadania', 'zrobionych zadań')}` : ''}.
      </Text>
    </>
  ), 'fireworks', 6);

  if (c.spent > 0) {
    const max = Math.max(...y.months.map((m) => m.spent), 1);
    add('money', (
      <>
        {cap('Wydane')}
        {big(money(c.spent), 'zł')}
        <View style={s.chart}>
          {y.months.map((m) => (
            <View key={m.label} style={s.chCol}>
              <View style={[s.chBar, { height: Math.max(3, (m.spent / max) * 150) }, m.label === y.dear?.label && s.chHi, !m.spent && s.chNone]} />
              {/* Jedna litera (2026-12-30): dwanaście skrótów zlewało się na małym telefonie i przy dużej czcionce. */}
              <RawText style={[s.chLab, m.label === y.dear?.label && s.hi]}>{tr(m.label)[0].toUpperCase()}</RawText>
            </View>
          ))}
        </View>
        {y.dear && line('najdroższy miesiąc', `${y.dear.label} · ${money(y.dear.spent)} zł`)}
        {y.cheap && line('najtańszy miesiąc', `${y.cheap.label} · ${money(y.cheap.spent)} zł`)}
        {c.income > 0 && line('wpływy', `${money(c.income)} zł`)}
        {c.income > 0 && line(c.balance >= 0 ? 'zostało' : 'ponad wpływy', `${money(Math.abs(c.balance))} zł`)}
      </>
    ), 'wallet', 4);
  }
  if (c.top.length) {
    const max = Math.max(...c.top.map((t) => t.v), 1);
    add('top', (
      <>
        {cap('Najwięcej poszło na')}
        <FitText style={s.big}>{c.top[0].label}</FitText>
        <Text style={s.txt}>{`${money(c.top[0].v)} zł, czyli ${Math.round((c.top[0].v / c.spent) * 100)}% wszystkich wydatków.`}</Text>
        {c.top.length > 1 && <View style={{ gap: spacing[4], marginTop: spacing[6] }}>
          {c.top.map((t, k) => (
            <View key={t.label}>
              <View style={s.line0}><Text style={s.lineL}>{t.label}</Text><Text style={s.lineV}>{money(t.v)} zł</Text></View>
              <View style={s.track}><View style={[s.fill, k === 0 && s.chHi, { width: `${(t.v / max) * 100}%` }]} /></View>
            </View>
          ))}
        </View>}
      </>
    ), spendArtKey(c.top[0].label), 5);
  }
  if (y.shop || y.product) add('shop', (
    <>
      {y.shop && <>
        {cap('Najczęściej zaglądasz do')}
        <RawText style={y.shop.name.length > 14 ? s.say : s.big} numberOfLines={3}>{y.shop.name}</RawText>
        <Text style={s.txt}>{`${y.shop.visits} dni z zakupami, razem ${money(y.shop.spent)} zł.`}</Text>
      </>}
      {y.product && <View style={y.shop ? s.second : undefined}>
        {cap('Najczęściej w koszyku')}
        <RawText style={y.product.name.length > 16 ? s.say : s.mid} numberOfLines={3}>{y.product.name}</RawText>
        <Text style={s.txt}>{`${y.product.times} razy, razem ${money(y.product.spent)} zł.`}</Text>
      </View>}
    </>
  ), y.shop ? 'shopbag' : 'cart', 4);
  if (y.work) add('work', (
    <>
      {cap('Zarobione')}
      {big(money(y.work.earned), 'zł')}
      <View style={s.second}>
        {line('wypłaty', String(y.work.pays))}
        {y.work.hours != null && line('godziny', `${int(y.work.hours)} h`)}
        {y.work.rate != null && line('średnio za godzinę', `${money(y.work.rate)} zł`)}
      </View>
    </>
  ), 'briefcase');
  if (c.car) add('car', <CarPage y={y} />);
  if (c.steps != null || c.sleepMin != null) add('move', (
    <>
      {y.totalSteps != null && c.steps != null && <>
        {cap('Kroki')}
        {big(int(y.totalSteps))}
        <Text style={s.txt}>{`Średnio ${int(c.steps)} dziennie.${c.records.steps ? ` Rekord: ${int(c.records.steps.value)}, ${day(c.records.steps.date)}.` : ''}`}</Text>
      </>}
      {c.sleepMin != null && <View style={y.totalSteps != null ? s.second : undefined}>
        {cap('Sen')}
        <Text style={s.mid}>{fmtDur(c.sleepMin)}</Text>
        <Text style={s.txt}>średnio na noc</Text>
      </View>}
    </>
  ), y.totalSteps != null ? 'sneaker' : 'bed');
  if (y.mood) add('mood', (
    <>
      {cap('Humor')}
      <Text style={s.say}>{`Dobre dni: ${y.mood.good}, gorsze: ${y.mood.bad}.`}</Text>
      <View style={s.pix} pointerEvents="none"><YearPixels rows={y.mood.pixels} year={y.year} sel={null} onSelect={NOOP} /></View>
      <View style={s.leg}>
        {([[1, 'fatalnie'], [3, 'zwyczajnie'], [5, 'świetnie']] as const).map(([l, t]) => (
          <View key={l} style={s.legI}><View style={[s.legSq, { backgroundColor: CALM_COLORS[l] }]} /><Text style={s.chLab}>{t}</Text></View>
        ))}
      </View>
      {c.bestMood && line('najlepszy miesiąc', c.bestMood.label.split(' ')[0])}
      {y.body && line('najczęściej bolało', `${y.body.label} · ${y.body.days} ${plural(y.body.days, 'dzień', 'dni', 'dni')}`)}
    </>
  ), moodArt(y.mood.good, y.mood.bad), 4);
  if (y.goods.length) add('good', (
    <>
      {cap(`Dobre rzeczy · ${y.goodsCount}`)}
      <View style={{ gap: spacing[6], marginTop: spacing[4] }}>
        {y.goods.map((g) => (
          <View key={g.date}>
            <RawText style={s.quote} numberOfLines={6}>{g.text}</RawText>
            <Text style={s.chLab}>{day(g.date)}</Text>
          </View>
        ))}
      </View>
    </>
  ), 'heart', 4);
  const r = c.records;
  const recs = [
    r.bigExpense && line('największy wydatek', `${money(r.bigExpense.value)} zł · ${day(r.bigExpense.date)}`),
    r.daySpend && line('najdroższy dzień', `${money(r.daySpend.value)} zł · ${day(r.daySpend.date)}`),
    r.tasksDay && line('najwięcej zadań w dzień', `${r.tasksDay.value} · ${day(r.tasksDay.date)}`),
    r.noSweets && line('najdłużej bez słodyczy', `${r.noSweets.value} ${plural(r.noSweets.value, 'dzień', 'dni', 'dni')}`),
    r.sleep && line('najdłuższy sen', `${fmtDur(r.sleep.value)} · ${day(r.sleep.date)}`),
  ].filter(Boolean);
  if (recs.length) add('rec', (
    <>
      {cap('Rekordy')}
      <Text style={s.say}>Najbardziej w tym roku</Text>
      <View style={s.second}>{recs}</View>
    </>
  ), 'trophy');
  add('end', (
    <>
      <Text style={s.say}>{y.running ? 'Rok jeszcze trwa.' : `Do zobaczenia w ${y.year + 1}.`}</Text>
      <Text style={s.txt}>{y.running ? 'Pełne podsumowanie otworzy się 31 grudnia. Do tego czasu liczby jeszcze się zmienią.' : 'To podsumowanie zostaje w Daily → Miesiąc → karty.'}</Text>
    </>
  ), y.running ? 'hourglass' : 'calendar', 6);
  return out;
}
const NOOP = () => {};

function CarPage({ y }: { y: Story }) {
  const s = makeS();
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const v = vehicles.find((x) => x.id === mainCarIn(vehicles, String(y.card.year))) as Vehicle | undefined;
  const car = y.card.car!;
  const round = car.km != null ? car.km / EARTH_KM : 0;
  return (
    <>
      <Text style={s.cap}>{v?.name ?? 'Auto'}</Text>
      <FitText style={s.big}>{car.km != null ? int(car.km) : money(car.cost)}<Text style={s.unit}>{car.km != null ? ' km' : ' zł'}</Text></FitText>
      {round >= 0.05 && <Text style={s.txt}>{round >= 1 ? `To ${String(Math.round(round * 10) / 10).replace('.', isEn ? '.' : ',')} raza dookoła Ziemi.` : `To ${Math.round(round * 100)}% drogi dookoła Ziemi.`}</Text>}
      {v && bodyOf(v) && <View style={s.car} pointerEvents="none"><CarSpin paint={v.paint ?? DEFAULT_CAR_PAINT} gloss={v.gloss ?? 0} look={{ ...v, body: bodyOf(v) ?? undefined }} /></View>}
      <View style={s.second}>
        {car.km != null && car.cost > 0 && <View style={s.line}><Text style={s.lineL}>koszt</Text><Text style={s.lineV}>{money(car.cost)} zł</Text></View>}
        {car.km != null && car.km > 0 && car.cost / car.km >= 0.05 && <View style={s.line}><Text style={s.lineL}>za kilometr</Text><Text style={s.lineV}>{money(car.cost / car.km)} zł</Text></View>}
      </View>
    </>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg.primary },
  top: { width: '100%', maxWidth: 560, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingHorizontal: spacing[5], height: 44 },
  bars: { flex: 1, flexDirection: 'row', gap: 4 },
  barSeg: { flex: 1, height: 3, borderRadius: 2, backgroundColor: c.ui.dim },
  barOn: { backgroundColor: c.text.primary },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -12 },
  page: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing[6], maxWidth: 560, width: '100%', alignSelf: 'center' },
  inner: { flexShrink: 0 },
  art: { marginBottom: spacing[4], marginLeft: -4 },
  year: { fontSize: 46, fontFamily: 'Inter_900Black', letterSpacing: -1.5, color: c.text.bright },
  say: { fontSize: 30, lineHeight: 36, fontFamily: 'Inter_900Black', letterSpacing: -0.6, color: c.text.bright },
  cap: { fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginBottom: 4 },
  big: { fontSize: 46, fontFamily: 'Inter_900Black', letterSpacing: -1.2, color: c.text.bright, fontVariant: ['tabular-nums'] },
  mid: { fontSize: 34, fontFamily: 'Inter_900Black', letterSpacing: -0.8, color: c.text.bright },
  unit: { fontSize: 20, fontFamily: 'Inter_700Bold', color: c.text.secondary, letterSpacing: 0 },
  txt: { fontSize: 15, lineHeight: 22, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: spacing[2] },
  quote: { fontSize: 18, lineHeight: 25, fontFamily: 'Inter_700Bold', color: c.text.bright },
  second: { marginTop: spacing[7] },
  line: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing[3], paddingVertical: 7 },
  line0: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing[3] },
  lineL: { flexShrink: 1, fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  lineV: { flexShrink: 1, textAlign: 'right', fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.bright, fontVariant: ['tabular-nums'] },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, marginTop: spacing[6], marginBottom: spacing[5] },
  chCol: { flex: 1, alignItems: 'center', gap: 6 },
  chBar: { width: '100%', borderRadius: 4, backgroundColor: c.ui.dim },
  chHi: { backgroundColor: c.text.bright },
  chNone: { opacity: 0.35 },
  chLab: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  hi: { color: c.text.bright },
  track: { height: 6, borderRadius: 3, backgroundColor: c.ui.in, marginTop: 6, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: c.ui.dim },
  pix: { marginTop: spacing[6] },
  leg: { flexDirection: 'row', gap: spacing[4], marginTop: spacing[3], marginBottom: spacing[4] },
  legI: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legSq: { width: 10, height: 10, borderRadius: 2 },
  car: { height: 170, marginTop: spacing[5] },
  nextBox: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: spacing[5] },
  next: { height: 52, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in2 },
  nextTxt: { fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
}));
