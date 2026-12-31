import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import FitText from '@/ui/FitText';
import { ArtIcon } from '@/components/daily/FactIcon';
import { Burst, Count, FillBar, Glow, GrowBar, PageCtx, Pop, Rise } from '@/components/daily/yearAnim';
import { useMoves } from '@/components/design/pixelAnim';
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
import { isLight } from '@/theme/mode';
import { RawText } from '@/i18n/rn';

// „Twój rok” (2026-12-26): podsumowanie roku na pełnym ekranie, jedna rzecz na stronę. Przesunięcie palcem albo stuknięcie
// (prawa część = dalej, lewa = wstecz). Otwierane z Kolekcji („karty” w kaflu Miesiąc) i samo 31.12 / w styczniu.
// Liczby: utils/yearStory.ts, animacje: yearAnim.tsx. Każda strona ma jeden kolor (2026-12-31, user: „więcej koloru dla
// wypunktowania info”): główna liczba, najwyższy słupek, poświata i przycisk; reszta zostaje biało-szara.
const HUE = isLight
  ? { gold: '#8A5A00', green: '#14713A', blue: '#2257CC', amber: '#AD4A08', indigo: '#4150C8', violet: '#7C5CE0', pink: '#B4305A' }
  : { gold: '#F5CF6B', green: '#5EDB8C', blue: '#7FB2F5', amber: '#F0B45A', indigo: '#9AAAFF', violet: '#B79CFF', pink: '#F58FA8' };
const PARTY = ['#F5CF6B', '#F58FA8', '#7FD1E0', '#5EDB8C', '#B79CFF'];
/** Krok przeciętnie 0,7 m. */
const STEP_KM = 0.0007;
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
      goods: off('mood') ? [] : useGoodThingsStore.getState().items, pains: off('body') ? [] : useWellbeingStore.getState().pains,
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

  const move = useMoves();
  const pages = useMemo(() => (st ? storyPages(st, s) : []), [st, s]);
  const hue = pages[i]?.hue ?? HUE.gold;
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
          <Glow color={hue} />
          <View style={s.top}>
            <View style={s.bars} accessibilityLabel={`Strona ${i + 1} z ${pages.length}`}>
              {pages.map((p, k) => <View key={p.key} style={[s.barSeg, k <= i && { backgroundColor: hue }]} />)}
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
                    <Page on={visible && k === i} move={move} still={Math.abs(k - i) > 1} h={box.h}>{p.node}</Page>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
          <View style={s.nextBox}><TouchableOpacity style={[s.next, { backgroundColor: hue }]} onPress={() => go(i + 1)} activeOpacity={0.8} accessibilityRole="button">
            <Text style={s.nextTxt}>{i >= pages.length - 1 ? 'Gotowe' : 'Dalej'}</Text>
          </TouchableOpacity></View>
        </View>
      </SheetIdCtx.Provider>
    </Modal>
  );
}

// Strona wyższa niż miejsce (mały telefon, duża czcionka) zmniejsza się w całości, zamiast uciekać za krawędź (2026-12-30).
// Strony dalsze niż sąsiednie niczego nie rysują (13 stron naraz ważyłoby za dużo).
function Page({ on, move, still, h, children }: { on: boolean; move: boolean; still: boolean; h: number; children: ReactNode }) {
  const s = makeS();
  const [ch, setCh] = useState(0);
  const fit = ch > h - 12 && h > 0 ? (h - 12) / ch : 1;
  const ctx = useMemo(() => ({ on, move }), [on, move]);
  return (
    <PageCtx.Provider value={ctx}>
      <View style={s.page}>
        {still ? null : <View onLayout={(e) => setCh(e.nativeEvent.layout.height)} style={[s.inner, fit < 1 && { transform: [{ scale: fit }] }]}>{children}</View>}
      </View>
    </PageCtx.Provider>
  );
}

type S = ReturnType<typeof makeS>;
interface StoryPage { key: string; hue: string; node: ReactNode }

/** Wiersz „opis — wartość”; liczba sama się nalicza, kolor dostaje tylko to, co ważne. */
function Line({ l, v, n, fmt = int, unit, color, k = 0 }: { l: string; v?: string; n?: number; fmt?: (x: number) => string; unit?: string; color?: string; k?: number }) {
  const s = makeS();
  const st = [s.lineV, !!color && { color }];
  return (
    <Rise delay={320 + k * 90} style={s.line}>
      <Text style={s.lineL}>{l}</Text>
      {n != null ? <Count v={n} fmt={fmt} unit={unit} style={st} delay={360 + k * 90} ms={900} /> : <Text style={st}>{nb(v ?? '')}</Text>}
    </Rise>
  );
}

const pixRow = (row: ReactNode, m: number) => <Rise delay={260 + m * 55} ms={320} x={-14}>{row}</Rise>;

function storyPages(y: Story, s: S): StoryPage[] {
  const c = y.card;
  const out: StoryPage[] = [];
  // Ikona strony = pixel-art z ciekawostek (2026-12-30, user: „dodaj pixelowe, żeby urozmaicić”); gęste strony mają mniejszą.
  const add = (key: string, hue: string, node: ReactNode, art?: string, px = 7, party?: string[]) => out.push({ key, hue, node: art
    ? <><View style={s.art}>{party && <Burst colors={party} x={px * 8} y={px * 8} />}<Pop><ArtIcon art={artByKey(art)} px={px} /></Pop></View>{node}</> : node });
  const cap = (t: string, delay = 80) => <Rise delay={delay}><Text style={s.cap}>{t}</Text></Rise>;
  const big = (n: number, fmt: (x: number) => string, hue: string, unit?: string) => <Rise delay={120}><Count fit v={n} fmt={fmt} unit={unit} style={[s.big, { color: hue }]} unitStyle={s.unit} /></Rise>;

  add('start', HUE.gold, (
    <>
      <Rise delay={120}><Text style={[s.year, { color: HUE.gold }]}>{y.year}</Text></Rise>
      <Rise delay={220}><Text style={s.say}>{y.running ? 'Twój rok, na razie.' : 'Twój rok.'}</Text></Rise>
      <View style={s.second}>
        <Line k={0} l="dni z zapisem" n={y.days} color={HUE.gold} />
        <Line k={1} l="pierwszy zapis" v={day(y.from)} />
        {c.count > 0 && <Line k={2} l="wydatki" n={c.count} />}
        {c.tasksDone > 0 && <Line k={3} l="zrobione zadania" n={c.tasksDone} />}
      </View>
    </>
  ), 'fireworks', 8, PARTY);

  if (c.spent > 0) {
    const max = Math.max(...y.months.map((m) => m.spent), 1);
    add('money', HUE.green, (
      <>
        {cap('Wydane')}
        {big(c.spent, money, HUE.green, 'zł')}
        <View style={s.chart}>
          {y.months.map((m, k) => {
            const top = m.label === y.dear?.label;
            return (
              <View key={m.label} style={s.chCol}>
                <GrowBar h={Math.max(3, (m.spent / max) * 150)} delay={220 + k * 55} color={m.spent ? (top ? HUE.green : `${HUE.green}59`) : colors.ui.dim} />
                {/* Jedna litera (2026-12-30): dwanaście skrótów zlewało się na małym telefonie i przy dużej czcionce. */}
                <RawText style={[s.chLab, top && { color: HUE.green }]}>{tr(m.label)[0].toUpperCase()}</RawText>
              </View>
            );
          })}
        </View>
        {y.dear && <Line k={2} l="najdroższy miesiąc" v={`${y.dear.label} · ${money(y.dear.spent)} zł`} color={HUE.green} />}
        {y.cheap && <Line k={3} l="najtańszy miesiąc" v={`${y.cheap.label} · ${money(y.cheap.spent)} zł`} />}
        {c.income > 0 && <Line k={4} l="wpływy" n={c.income} fmt={money} unit="zł" />}
        {c.income > 0 && <Line k={5} l={c.balance >= 0 ? 'zostało' : 'ponad wpływy'} n={Math.abs(c.balance)} fmt={money} unit="zł" color={c.balance >= 0 ? HUE.green : colors.accent.redTxt} />}
      </>
    ), 'wallet', 5);
  }
  if (y.groups.length && !(y.groups.length === 1 && y.groups[0].label === 'Bez kategorii')) {
    const g = y.groups, max = Math.max(...g.map((t) => t.v), 1);
    add('top', HUE.amber, (
      <>
        {cap('Najwięcej poszło na')}
        <Rise delay={120}><FitText style={[s.big, { color: HUE.amber }]}>{g[0].label}</FitText></Rise>
        <Rise delay={200}><Text style={s.txt}>{`${money(g[0].v)} zł, czyli ${Math.round((g[0].v / c.spent) * 100)}% wszystkich wydatków.`}</Text></Rise>
        {g.length > 1 && <View style={{ gap: spacing[4], marginTop: spacing[6] }}>
          {g.map((t, k) => (
            <Rise key={t.label} delay={260 + k * 90}>
              <View style={s.line0}><Text style={s.lineL}>{t.label}</Text><Count v={t.v} fmt={money} unit="zł" style={s.lineV} delay={300 + k * 90} ms={800} /></View>
              <View style={s.track}><FillBar pct={(t.v / max) * 100} color={t.color} delay={300 + k * 90} /></View>
            </Rise>
          ))}
        </View>}
      </>
    ), spendArtKey(g[0].label), 6);
  }
  if (y.shop || y.product) add('shop', HUE.blue, (
    <>
      {y.shop && <>
        {cap('Najczęściej zaglądasz do')}
        <Rise delay={120}><RawText style={[y.shop.name.length > 14 ? s.say : s.big, { color: HUE.blue }]} numberOfLines={3}>{y.shop.name}</RawText></Rise>
        <Line k={0} l="dni z zakupami" n={y.shop.visits} color={HUE.blue} />
        <Line k={1} l="wydane tam" n={y.shop.spent} fmt={money} unit="zł" />
      </>}
      {y.product && <View style={y.shop ? s.second : undefined}>
        {cap('Najczęściej w koszyku', 420)}
        <Rise delay={480}><RawText style={[y.product.name.length > 16 ? s.say : s.mid, { color: HUE.amber }]} numberOfLines={3}>{y.product.name}</RawText></Rise>
        <Line k={3} l="razy na paragonach" n={y.product.times} color={HUE.amber} />
        <Line k={4} l="wydane na to" n={y.product.spent} fmt={money} unit="zł" />
      </View>}
    </>
  ), y.shop ? 'shopbag' : 'cart', 6);
  if (y.work) add('work', HUE.amber, (
    <>
      {cap('Zarobione')}
      {big(y.work.earned, money, HUE.amber, 'zł')}
      <View style={s.second}>
        <Line k={0} l="wypłaty" n={y.work.pays} />
        {y.work.hours != null && <Line k={1} l="godziny" n={y.work.hours} unit="h" />}
        {y.work.rate != null && <Line k={2} l="średnio za godzinę" n={y.work.rate} fmt={money} unit="zł" color={HUE.amber} />}
      </View>
    </>
  ), 'briefcase');
  if (c.car) add('car', HUE.indigo, <CarPage y={y} />);
  if (c.steps != null || c.sleepMin != null) add('move', HUE.blue, (
    <>
      {y.totalSteps != null && c.steps != null && <>
        {cap('Kroki')}
        {big(y.totalSteps, int, HUE.blue)}
        <Line k={0} l="to mniej więcej" n={y.totalSteps * STEP_KM} unit="km" color={HUE.blue} />
        <Line k={1} l="średnio dziennie" n={c.steps} />
        {c.records.steps && <Line k={2} l="rekord" v={`${int(c.records.steps.value)} · ${day(c.records.steps.date)}`} />}
        {y.stepDays < y.days * 0.8 && <Line k={3} l="dni z pomiarem" n={y.stepDays} />}
      </>}
      {c.sleepMin != null && <View style={y.totalSteps != null ? s.second : undefined}>
        {cap('Sen, średnio na noc', 460)}
        <Rise delay={520}><Count v={c.sleepMin} fmt={fmtDur} style={[s.mid, { color: HUE.violet }]} delay={540} /></Rise>
      </View>}
    </>
  ), y.totalSteps != null ? 'sneaker' : 'bed');
  if (y.mood) add('mood', HUE.green, (
    <>
      {cap('Humor')}
      <Rise delay={120} style={s.duo}>
        <View style={s.duoI}><Count v={y.mood.good} fmt={int} style={[s.big, { color: HUE.green }]} /><Text style={s.chLab}>{plural(y.mood.good, 'dobry dzień', 'dobre dni', 'dobrych dni')}</Text></View>
        <View style={s.duoI}><Count v={y.mood.bad} fmt={int} style={[s.big, { color: colors.accent.redTxt }]} /><Text style={s.chLab}>{plural(y.mood.bad, 'gorszy dzień', 'gorsze dni', 'gorszych dni')}</Text></View>
      </Rise>
      <View style={s.pix} pointerEvents="none"><YearPixels rows={y.mood.pixels} year={y.year} sel={null} onSelect={NOOP} wrap={pixRow} /></View>
      <View style={s.leg}>
        {([[1, 'fatalnie'], [3, 'zwyczajnie'], [5, 'świetnie']] as const).map(([l, t]) => (
          <View key={l} style={s.legI}><View style={[s.legSq, { backgroundColor: CALM_COLORS[l] }]} /><Text style={s.chLab}>{t}</Text></View>
        ))}
      </View>
      {c.bestMood && <Line k={4} l="najlepszy miesiąc" v={c.bestMood.label.split(' ')[0]} color={HUE.green} />}
      {y.body && <Line k={5} l="najczęściej bolało" v={`${y.body.label} · ${y.body.days} ${plural(y.body.days, 'dzień', 'dni', 'dni')}`} />}
    </>
  ), moodArt(y.mood.good, y.mood.bad), 5);
  if (y.goods.length) add('good', HUE.pink, (
    <>
      {cap(`Dobre rzeczy · ${y.goodsCount}`)}
      <View style={{ gap: spacing[5], marginTop: spacing[4] }}>
        {y.goods.map((g, k) => (
          <Rise key={g.date} delay={200 + k * 220} x={-24} style={s.good}>
            <View style={[s.goodBar, { backgroundColor: HUE.pink }]} />
            <View style={{ flex: 1 }}>
              <RawText style={s.quote} numberOfLines={6}>{g.text}</RawText>
              <Text style={[s.chLab, { color: HUE.pink }]}>{day(g.date)}</Text>
            </View>
          </Rise>
        ))}
      </View>
    </>
  ), 'heart', 6);
  const r = c.records;
  // Najdroższy dzień to zwykle dzień największego wydatku — wtedy ten sam wiersz drugi raz nic nie mówi.
  const boughtCar = !!r.bigExpense && !!c.car?.buy && Math.abs(r.bigExpense.value - c.car.buy) < 1;
  const recs = [
    r.bigExpense && { l: boughtCar ? 'największy wydatek: auto' : 'największy wydatek', v: `${money(r.bigExpense.value)} zł`, d: r.bigExpense.date },
    r.daySpend && r.daySpend.date !== r.bigExpense?.date && { l: 'najdroższy dzień', v: `${money(r.daySpend.value)} zł`, d: r.daySpend.date },
    r.steps && { l: 'najwięcej kroków', v: int(r.steps.value), d: r.steps.date },
    r.tasksDay && { l: 'najwięcej zadań w dzień', v: String(r.tasksDay.value), d: r.tasksDay.date },
    r.noSweets && { l: 'najdłużej bez słodyczy', v: `${r.noSweets.value} ${plural(r.noSweets.value, 'dzień', 'dni', 'dni')}`, d: null },
    r.sleep && { l: 'najdłuższy sen', v: fmtDur(r.sleep.value), d: r.sleep.date },
  ].filter((x): x is { l: string; v: string; d: string | null } => !!x);
  if (recs.length) add('rec', HUE.gold, (
    <>
      {cap('Rekordy')}
      <Rise delay={120}><Text style={s.say}>Najbardziej w tym roku</Text></Rise>
      <View style={s.recs}>
        {recs.map((x, k) => (
          <Rise key={x.l} delay={260 + k * 130} style={s.rec}>
            <View style={{ flex: 1 }}><Text style={s.lineL}>{x.l}</Text>{x.d ? <Text style={s.chLab}>{day(x.d)}</Text> : null}</View>
            <Text style={[s.recV, { color: HUE.gold }]}>{nb(x.v)}</Text>
          </Rise>
        ))}
      </View>
    </>
  ), 'trophy', 6, [HUE.gold, '#FFF3C9', '#C99A35']);
  // Koniec = cały rok w kilku liczbach, zamiast pustej strony (2026-12-31).
  const sum: { l: string; n: number; fmt: (x: number) => string; unit?: string; hue: string }[] = [
    { l: 'wydane', n: Math.round(c.spent), fmt: int, unit: 'zł', hue: HUE.green },
    ...(y.work ? [{ l: 'zarobione', n: Math.round(y.work.earned), fmt: int, unit: 'zł', hue: HUE.amber }] : []),
    ...(y.totalSteps != null ? [{ l: 'kroki', n: y.totalSteps, fmt: int, hue: HUE.blue }] : []),
    ...(c.car?.km ? [{ l: c.car.n > 1 ? 'przejechane' : 'autem', n: c.car.km, fmt: int, unit: 'km', hue: HUE.indigo }] : []),
    ...(c.sleepMin != null ? [{ l: 'sen na noc', n: c.sleepMin, fmt: fmtDur, hue: HUE.violet }] : []),
    ...(y.mood ? [{ l: 'dobre dni', n: y.mood.good, fmt: int, hue: HUE.pink }] : []),
  ].filter((x) => x.n > 0);
  add('end', HUE.gold, (
    <>
      <Rise delay={120}><Text style={s.say}>{y.running ? 'Rok jeszcze trwa.' : `Do zobaczenia w ${y.year + 1}.`}</Text></Rise>
      <View style={s.grid}>
        {sum.map((x, k) => (
          <Rise key={x.l} delay={240 + k * 110} style={s.cell}>
            <Count fit v={x.n} fmt={x.fmt} unit={x.unit} style={[s.cellV, { color: x.hue }]} unitStyle={s.chLab} delay={280 + k * 110} />
            <Text style={s.chLab}>{x.l}</Text>
          </Rise>
        ))}
      </View>
      <Rise delay={700}><Text style={s.txt}>{y.running ? 'Pełne podsumowanie otworzy się 31 grudnia. Do tego czasu liczby jeszcze się zmienią.' : 'To podsumowanie zostaje w Daily → Miesiąc → karty.'}</Text></Rise>
    </>
  ), y.running ? 'hourglass' : 'fireworks', 7, PARTY);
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
      <Rise delay={80}><Text style={s.cap}>{car.n > 1 ? 'Pojazdy' : v?.name ?? 'Auto'}</Text></Rise>
      <Rise delay={120}><Count fit v={car.km ?? car.cost + car.buy} fmt={car.km != null ? int : money} unit={car.km != null ? 'km' : 'zł'} style={[s.big, { color: HUE.indigo }]} unitStyle={s.unit} /></Rise>
      {round >= 0.05 && <Rise delay={200}><Text style={s.txt}>{round >= 1 ? `To ${String(Math.round(round * 10) / 10).replace('.', isEn ? '.' : ',')} raza dookoła Ziemi.` : `To ${Math.round(round * 100)}% drogi dookoła Ziemi.`}</Text></Rise>}
      {v && bodyOf(v) && <Rise delay={60} ms={1100} x={-340} style={s.car}><View style={{ flex: 1 }} pointerEvents="none"><CarSpin paint={v.paint ?? DEFAULT_CAR_PAINT} gloss={v.gloss ?? 0} look={{ ...v, body: bodyOf(v) ?? undefined }} /></View></Rise>}
      <View style={s.second}>
        {car.buy > 0 && <Line k={2} l="zakup auta" n={car.buy} fmt={money} unit="zł" />}
        {car.km != null && car.cost > 0 && <Line k={3} l="paliwo i serwis" n={car.cost} fmt={money} unit="zł" color={HUE.indigo} />}
        {/* Przy małym przebiegu jeden akumulator robi z tego bzdurę (12,31 zł za km po 764 km). */}
        {car.rate != null && car.rate >= 0.05 && <Line k={4} l="za kilometr" n={car.rate} fmt={money} unit="zł" />}
      </View>
    </>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg.primary },
  top: { width: '100%', maxWidth: 560, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingHorizontal: spacing[5], height: 44 },
  bars: { flex: 1, flexDirection: 'row', gap: 4 },
  barSeg: { flex: 1, height: 3, borderRadius: 2, backgroundColor: c.ui.dim },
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
  chLab: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  track: { height: 8, borderRadius: 4, backgroundColor: c.ui.in, marginTop: 6, overflow: 'hidden' },
  pix: { marginTop: spacing[6] },
  leg: { flexDirection: 'row', gap: spacing[4], marginTop: spacing[3], marginBottom: spacing[4] },
  legI: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legSq: { width: 10, height: 10, borderRadius: 2 },
  car: { height: 170, marginTop: spacing[5] },
  nextBox: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: spacing[5] },
  next: { height: 52, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  nextTxt: { fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },
  duo: { flexDirection: 'row', gap: spacing[7] },
  duoI: { flexShrink: 1 },
  good: { flexDirection: 'row', gap: spacing[3] },
  goodBar: { width: 4, borderRadius: 2 },
  recs: { marginTop: spacing[5], gap: spacing[2] },
  rec: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: 10, paddingHorizontal: spacing[4], borderRadius: radius.md, backgroundColor: c.bg.card },
  recV: { fontSize: 18, fontFamily: 'Inter_900Black', fontVariant: ['tabular-nums'], textAlign: 'right' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[5], marginBottom: spacing[3] },
  cell: { flexGrow: 1, flexBasis: '46%', padding: spacing[4], borderRadius: radius.lg, backgroundColor: c.bg.card, gap: 2 },
  cellV: { fontSize: 24, fontFamily: 'Inter_900Black', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
}));
