import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Animated, Easing, Platform, StyleSheet, Text, type LayoutChangeEvent } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useBalanceStore } from '@/store/balanceStore';
import { FLOW_COLOR } from '@/utils/txGroup';
import { money } from '@/utils/money';
import Svg, { Rect } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Pix, useLoop, wrap, useActive, type Sprite, type Palette } from '@/components/design/pixelAnim';
import { spriteRects } from '@/utils/pixelSprite';

// Saldo: stosiki monet (2026-11-24, user: "spadające banknoty z monetami wyglądają okropnie,
// jakościowo i animacyjnie klapa — da się zrobić zajebiście?"). Zamiast deszczu sprite'ów:
// spokojna, dopracowana scena w prawym dolnym rogu —
//   • 3 stosiki monet pixel-art (boki z cieniowaniem + wierzch z wytłoczeniem),
//   • (2026-12-17) liczba monet STAŁA: 1 moneta = 200 zł (coinsFor), 0 zł = 0 monet, 3 stałe miejsca;
//     bez dekoracyjnie spadającej monety — ruch monet znaczy tylko zmianę salda (useMoneyReaction),
//   • po stosikach przesuwa się błysk światła, obok migoczą 3 iskierki,
//   • pod spodem ciepła złota poświata.
// Tylko transform/opacity (natywnie), ten sam stop co pogoda (components/design/pixelAnim.tsx).

// bok monety (12×3): jasny lewy brzeg → ciemny prawy, dolna krawędź cienia
const SIDE: Sprite = [
  'LLYYYYYYYYOO',
  'LYYYYYYYYYOD',
  'DDDDDDDDDDDD',
];
// wierzch monety (12×4) z wytłoczonym znakiem
const TOP: Sprite = [
  '..WWWWWWWW..',
  '.WLLYYYYYYO.',
  'WLYYOOOOYYYO',
  '.YYYYYYYYYO.',
];
const SPARK: Sprite = ['.W.', 'WWW', '.W.'];
const P: Palette = { W: '#FEF3C7', L: '#FDE68A', Y: '#FBBF24', O: '#D97706', D: '#92400E' };
const SPARK_P: Palette = { W: '#FEF9C3' };

const COIN_W = 12;
const SIDE_H = 3;   // ile pikseli przybywa na monetę
const TOP_H = 4;

/** Ile monet leży (2026-12-17, user: „stała suma — 0 zł to 0 monet, co 200 zł jedna”): 1 moneta = 200 zł. */
export const COIN_VALUE = 200;
export function coinsFor(balance: number): number {
  return balance > 0 ? Math.floor(balance / COIN_VALUE) : 0;
}
// Monety kładzione po kolei: środek, lewy, prawy, środek… — dołożenie/zabranie jednej zmienia tylko jeden stosik.
const ORDER = [1, 0, 2];
/** Ile monet w każdym z 3 stałych miejsc (lewy, środek, prawy). */
export function stacksOf(n: number): number[] {
  const out = [0, 0, 0];
  for (let j = 0; j < n; j++) out[ORDER[j % 3]]++;
  return out;
}
/** Gdzie leży moneta nr j (od 0): stosik i poziom od dołu. */
const slotOf = (j: number) => ({ si: ORDER[j % 3], lvl: Math.floor(j / 3) });

/** Stosik jako JEDNO Svg: boki od dołu, wierzch na górze. */
const Stack = memo(function Stack({ n, px }: { n: number; px: number }) {
  const rects = useMemo(() => {
    const out: { x: number; y: number; w: number; fill: string }[] = [];
    const H = n * SIDE_H + TOP_H;
    for (let i = 0; i < n; i++) {
      const y0 = H - (i + 1) * SIDE_H;
      for (const r of spriteRects(SIDE)) out.push({ x: r.x, y: y0 + r.y, w: r.w, fill: P[r.ch] });
    }
    const yTop = H - n * SIDE_H - TOP_H + 1;
    for (const r of spriteRects(TOP)) out.push({ x: r.x, y: yTop + r.y, w: r.w, fill: P[r.ch] });
    return out;
  }, [n]);
  const H = n * SIDE_H + TOP_H;
  return (
    <Svg width={COIN_W * px} height={H * px}>
      {rects.map((r, i) => <Rect key={i} x={r.x * px} y={r.y * px} width={r.w * px} height={px} fill={r.fill} />)}
    </Svg>
  );
});

// Reakcja na zmianę salda (2026-12-17, user: „monety reagujące na wpływy i wydatki”): saldo, które user
// ostatnio WIDZIAŁ na kaflu, leży w AsyncStorage. Gdy kafel jest widoczny i saldo różni się od niego, raz gra
// scena: wpływ = każda nowa pełna dwusetka spada na swoje miejsce, wydatek = monety ponad nowym saldem wyskakują i
// odlatują z obrotem; nad stosikami wypływa „+1 200 zł” / „−45 zł”. Stosiki zmieniają wysokość po wpływie
// (gdy monety wylądują) albo od razu przy wydatku. W trakcie stoi zwykła spadająca moneta.
const SEEN_KEY = 'money-scene-seen-v1';
let seenCache: number | null = null;
const NATIVE = Platform.OS !== 'web';
const signedZl = (d: number) => `${d > 0 ? '+' : '−'}${money(Math.abs(d))} zł`;

export interface MoneyReaction {
  ev: { delta: number; from: number } | null;
  evT: Animated.Value;
  shown: number;          // saldo, z którego liczone są stosiki
  hold: number | null;    // przed startem reakcji liczba stoi na starym saldzie
}
const REACT_DELAY = 450;  // ms po wejściu na ekran — najpierw widać stary stan, potem dzieje się zmiana
const REACT_MS = 2200;

/** Stan reakcji na zmianę salda — w ekranie Finansów, bo dzielą go stosiki (MoneyScene) i liczba (useCountUp). */
export function useMoneyReaction(balance: number): MoneyReaction {
  const run = useActive();
  const [seen, setSeen] = useState<number | null>(seenCache);
  const [shown, setShown] = useState(balance);
  const [hold, setHold] = useState<number | null>(null);
  const [ev, setEv] = useState<MoneyReaction['ev']>(null);
  const evT = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (seen != null) return;
    AsyncStorage.getItem(SEEN_KEY).then((v) => {
      const n = v != null ? Number(v) : NaN;
      seenCache = Number.isFinite(n) ? n : balance;
      setSeen(seenCache);
    }).catch(() => { seenCache = balance; setSeen(balance); });
  }, [seen, balance]);
  useEffect(() => {
    if (!run || seen == null || ev) return;
    if (useBalanceStore.persist?.hasHydrated && !useBalanceStore.persist.hasHydrated()) return;
    const delta = Math.round((balance - seen) * 100) / 100;
    const ack = () => { seenCache = balance; setSeen(balance); AsyncStorage.setItem(SEEN_KEY, String(balance)).catch(() => {}); };
    if (Math.abs(delta) < 0.5) { ack(); setShown(balance); setHold(null); return; }
    setHold(seen);
    const t = setTimeout(() => {
      const from = seen;
      ack();
      if (delta < 0) setShown(balance);
      setEv({ delta, from });
      evT.setValue(0);
      Animated.timing(evT, { toValue: 1, duration: REACT_MS, easing: Easing.linear, useNativeDriver: NATIVE }).start(() => {
        setShown(balance);
        setHold(null);
        setEv(null);
      });
    }, REACT_DELAY);
    return () => clearTimeout(t);
  }, [run, seen, balance, ev, evT]);
  return { ev, evT, shown, hold };
}

/** Liczba salda w rytm reakcji: wpływ nalicza się, gdy monety lądują; wydatek odlicza od razu. */
export function useCountUp(r: MoneyReaction, balance: number): number {
  const [v, setV] = useState<number | null>(null);
  useEffect(() => {
    if (!r.ev) { setV(null); return; }
    const { from, delta } = r.ev;
    const [a, b] = delta > 0 ? [0.28, 0.85] : [0.05, 0.45];
    const id = r.evT.addListener(({ value }) => {
      const p = Math.min(1, Math.max(0, (value - a) / (b - a)));
      const e = 1 - Math.pow(1 - p, 3);
      setV(Math.round((from + delta * e) * 100) / 100);
    });
    setV(from);
    return () => r.evT.removeListener(id);
  }, [r.ev, r.evT]);
  return v ?? r.hold ?? balance;
}

export default memo(function MoneyScene({ react }: { react: MoneyReaction }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const run = useActive() && !!size;
  const { ev, evT, shown } = react;
  const shine = useLoop(3800, run);   // błysk po stosikach
  const blink = useLoop(2400, run);   // iskierki

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!size || Math.abs(size.w - width) > 1 || Math.abs(size.h - height) > 1) setSize({ w: width, h: height });
  };
  if (!size) return <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none" />;

  const { w, h } = size;
  // Mały telefon (2026-12-13, zrzut 320 px): stosiki wchodziły na „−wydatki” — przy wąskim kaflu tylko poświata.
  if (w < 240) return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      <LinearGradient colors={['rgba(251,191,36,0)', 'rgba(251,191,36,0.10)']} start={{ x: 0.35, y: 0.2 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
    </View>
  );
  const px = Math.max(2, Math.round(Math.min(w / 90, h / 50)));
  const gap = px;
  const coinW = COIN_W * px;
  const right = 10, bottom = 12;
  const base = h - bottom;                                        // dół stosików
  // Ile zmieści się na wysokość kafla (pod nagłówkiem) — powyżej stosiki są pełne.
  const perStack = Math.max(1, Math.floor((h - bottom - 34 - TOP_H * px) / (SIDE_H * px)));
  const cap = perStack * 3;
  const nOf = (b: number) => Math.min(cap, coinsFor(b));
  const stacks = stacksOf(nOf(shown));
  const totalW = 3 * coinW + 2 * gap;
  const left0 = w - right - totalW;
  const xOf = (si: number) => left0 + si * (coinW + gap);
  const tallH = (Math.max(...stacks) * SIDE_H + TOP_H) * px;
  const coinTop = (lvl: number) => base - (lvl * SIDE_H + SIDE_H + TOP_H) * px;   // górny róg monety na poziomie lvl
  const startY = -px * 10;
  // Monety, które w tej reakcji przybywają / ubywają (przekroczone dwusetki), max 10 animowanych.
  const oldN = ev ? nOf(ev.from) : 0, newN = ev ? nOf(ev.from + ev.delta) : 0;
  const moving = ev ? (newN > oldN
    ? Array.from({ length: newN - oldN }, (_, i) => oldN + i).slice(-10)
    : Array.from({ length: oldN - newN }, (_, i) => oldN - 1 - i).slice(0, 10)) : [];
  const step = moving.length > 1 ? Math.min(0.11, 0.45 / (moving.length - 1)) : 0;

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {/* ciepła poświata pod stosikami */}
      <LinearGradient
        colors={['rgba(251,191,36,0)', 'rgba(251,191,36,0.10)']}
        start={{ x: 0.35, y: 0.2 }} end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {stacks.map((n, i) => {
        if (n === 0) return null;
        const sh = (n * SIDE_H + TOP_H) * px;
        return (
          <View key={i} style={{ position: 'absolute', left: xOf(i), top: base - sh, width: coinW, height: sh, overflow: 'hidden' }}>
            <Stack n={n} px={px} />
            {/* błysk: wąski jasny pas przelatuje po stosiku (każdy chwilę później) */}
            <Animated.View style={{
              position: 'absolute', top: 0, bottom: 0, width: px * 2, backgroundColor: 'rgba(255,251,235,0.55)',
              transform: [{ translateX: wrap(shine, (1 - i * 0.06) % 1, 0, 1).interpolate({ inputRange: [0, 0.22, 1], outputRange: [-px * 3, coinW + px, coinW + px] }) }],
            }} />
          </View>
        );
      })}

      {/* wpływ: każda nowa moneta (co pełne 200 zł) spada na swoje miejsce, spłaszcza się, odbija i zostaje */}
      {ev && ev.delta > 0 && moving.map((j, i) => {
        const { si, lvl } = slotOf(j);
        const ly = coinTop(lvl) - startY;
        const a = i * step, b = a + 0.3;
        return (
          <Animated.View key={`in${j}`} style={{
            position: 'absolute', left: xOf(si), top: startY,
            opacity: evT.interpolate({ inputRange: [0, a, a + 0.005, 1], outputRange: [0, 0, 1, 1] }),
            transform: [
              { translateY: evT.interpolate({
                inputRange: [0, a, a + 0.1, a + 0.2, b, b + 0.04, b + 0.08, 1],
                outputRange: [0, 0, ly * 0.12, ly * 0.45, ly, ly - px * 3, ly, ly],
              }) },
              { scaleY: evT.interpolate({ inputRange: [0, b, b + 0.02, b + 0.05, b + 0.08, 1], outputRange: [1, 1, 0.6, 1.1, 1, 1] }) },
            ],
          }}>
            <Stack n={1} px={px} />
          </Animated.View>
        );
      })}

      {/* wydatek: monety ponad nowym saldem wyskakują ze swojego miejsca (od góry) i odlatują z obrotem */}
      {ev && ev.delta < 0 && moving.map((j, i) => {
        const { si, lvl } = slotOf(j);
        const a = i * step, b = a + 0.45;
        const dx = -(px * 14 + i * px * 5), up = h * 0.3 + i * px * 2;
        return (
          <Animated.View key={`out${j}`} style={{
            position: 'absolute', left: xOf(si), top: coinTop(lvl),
            opacity: evT.interpolate({ inputRange: [0, b - 0.12, b, 1], outputRange: [1, 1, 0, 0] }),
            transform: [
              { translateX: evT.interpolate({ inputRange: [0, a, b, 1], outputRange: [0, 0, dx, dx] }) },
              { translateY: evT.interpolate({ inputRange: [0, a, a + 0.15, b, 1], outputRange: [0, 0, -up, -up * 0.7, -up * 0.7] }) },
              { rotate: evT.interpolate({ inputRange: [0, a, b, 1], outputRange: ['0deg', '0deg', `${i % 2 ? 200 : -240}deg`, `${i % 2 ? 200 : -240}deg`] }) },
            ],
          }}>
            <Stack n={1} px={px} />
          </Animated.View>
        );
      })}

      {/* kwota zmiany wypływa nad stosikami */}
      {ev && (
        <Animated.View style={{
          position: 'absolute', right, top: Math.max(18, base - tallH - px * 9),
          opacity: evT.interpolate({ inputRange: [0, 0.08, 0.75, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateY: evT.interpolate({ inputRange: [0, 1], outputRange: [px * 2, -px * 2] }) }],
        }}>
          <Text style={[sx.delta, { color: ev.delta > 0 ? FLOW_COLOR.in : FLOW_COLOR.out }]}>{signedZl(ev.delta)}</Text>
        </Animated.View>
      )}

      {/* iskierki wokół stosików */}
      {[[-px * 5, 0.55, 0], [totalW + px, 0.3, 0.4], [totalW * 0.5, 0.05, 0.75]].map(([dx, fy, ph], i) => (
        <Animated.View key={`s${i}`} style={{
          position: 'absolute', left: left0 + dx, top: base - tallH - px * 6 + (tallH + px * 6) * fy,
          opacity: wrap(blink, ph, 0, 1).interpolate({ inputRange: [0, 0.15, 0.3, 1], outputRange: [0, 1, 0, 0] }),
        }}>
          <Pix sprite={SPARK} palette={SPARK_P} px={Math.max(1, px - 1)} />
        </Animated.View>
      ))}
    </View>
  );
});

const sx = StyleSheet.create({
  delta: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', fontVariant: ['tabular-nums'], textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 4 },
});
