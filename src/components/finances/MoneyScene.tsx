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
//   • 3 stosiki monet pixel-art (boki z cieniowaniem + wierzch z wytłoczeniem), wysokość
//     zależna od salda (skala log, ujemne saldo = jedna samotna moneta),
//   • co ~5 s jedna moneta spada na najwyższy stosik: przyspiesza jak przy grawitacji,
//     przy lądowaniu się spłaszcza i odbija, potem znika "w stosie",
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

/** Ile monet w stosikach z salda: skala log (100 zł ≈ 6, 1 000 ≈ 9, 10 000 ≈ 12), 0–14. */
export function coinsFor(balance: number): number {
  if (!(balance > 0)) return 1;
  return Math.max(2, Math.min(14, Math.round(Math.log10(balance) * 3)));
}
/** Podział monet na 3 stosiki: środkowy najwyższy. */
function stacksOf(n: number): number[] {
  if (n <= 1) return [n];
  const mid = Math.ceil(n * 0.45);
  const left = Math.ceil((n - mid) * 0.55);
  return [left, mid, n - mid - left].filter((x) => x > 0);
}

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
// scena: wpływ = kilka monet spada na stosiki (ile — log kwoty), wydatek = monety wyskakują ze stosu i
// odlatują z obrotem; nad stosikami wypływa „+1 200 zł” / „−45 zł”. Stosiki zmieniają wysokość po wpływie
// (gdy monety wylądują) albo od razu przy wydatku. W trakcie stoi zwykła spadająca moneta.
const SEEN_KEY = 'money-scene-seen-v1';
let seenCache: number | null = null;
const NATIVE = Platform.OS !== 'web';
/** Ile monet w reakcji: 10 zł → 1, 100 → 2, 1 000 → 3, 10 000+ → 4–5. */
export function reactCoins(delta: number): number {
  return Math.max(1, Math.min(5, Math.round(Math.log10(Math.max(1, Math.abs(delta))))));
}
const signedZl = (d: number) => `${d > 0 ? '+' : '−'}${money(Math.abs(d))} zł`;

export interface MoneyReaction {
  ev: { delta: number; k: number; from: number } | null;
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
      setEv({ delta, k: reactCoins(delta), from });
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
  const drop = useLoop(5200, run && !ev);    // spadająca moneta (cały cykl)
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
  const stacks = stacksOf(coinsFor(shown));
  const gap = px * 2;
  const coinW = COIN_W * px;
  const right = 14, bottom = 12;
  const totalW = stacks.length * coinW + (stacks.length - 1) * gap;
  const left0 = w - right - totalW;
  const base = h - bottom;                                        // dół stosików
  const tallest = stacks.indexOf(Math.max(...stacks));
  const tallH = (stacks[tallest] * SIDE_H + TOP_H) * px;
  const dropX = left0 + tallest * (coinW + gap);
  const landY = base - tallH - SIDE_H * px;                      // moneta siada na wierzchu stosika
  const startY = -px * 10;
  const fall = landY - startY;

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {/* ciepła poświata pod stosikami */}
      <LinearGradient
        colors={['rgba(251,191,36,0)', 'rgba(251,191,36,0.10)']}
        start={{ x: 0.35, y: 0.2 }} end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {stacks.map((n, i) => {
        const sh = (n * SIDE_H + TOP_H) * px;
        const x = left0 + i * (coinW + gap);
        return (
          <View key={i} style={{ position: 'absolute', left: x, top: base - sh, width: coinW, height: sh, overflow: 'hidden' }}>
            <Stack n={n} px={px} />
            {/* błysk: wąski jasny pas przelatuje po stosiku (każdy chwilę później) */}
            <Animated.View style={{
              position: 'absolute', top: 0, bottom: 0, width: px * 2, backgroundColor: 'rgba(255,251,235,0.55)',
              transform: [{ translateX: wrap(shine, (1 - i * 0.06) % 1, 0, 1).interpolate({ inputRange: [0, 0.22, 1], outputRange: [-px * 3, coinW + px, coinW + px] }) }],
            }} />
          </View>
        );
      })}

      {/* spadająca moneta: grawitacja (szybciej pod koniec), spłaszczenie i odbicie, znika w stosie */}
      <Animated.View style={{
        position: 'absolute', left: dropX, top: startY,
        opacity: drop.interpolate({ inputRange: [0, 0.01, 0.3, 0.34, 1], outputRange: [0, 1, 1, 0, 0] }),
        transform: [
          { translateY: drop.interpolate({
            inputRange: [0, 0.05, 0.1, 0.15, 0.2, 0.24, 0.27, 1],
            outputRange: [0, fall * 0.06, fall * 0.25, fall * 0.56, fall, fall - px * 3, fall, fall],
          }) },
          { scaleY: drop.interpolate({ inputRange: [0, 0.2, 0.215, 0.235, 0.27, 1], outputRange: [1, 1, 0.6, 1.1, 1, 1] }) },
        ],
      }}>
        <Stack n={1} px={px} />
      </Animated.View>

      {/* reakcja na wpływ: k monet spada po kolei na stosiki (grawitacja + spłaszczenie), potem znika w stosie */}
      {ev && ev.delta > 0 && Array.from({ length: ev.k }, (_, i) => {
        const si = (tallest + i) % stacks.length;
        const sh = (stacks[si] * SIDE_H + TOP_H) * px;
        const ly = base - sh - SIDE_H * px - startY;
        const a = i * 0.11, b = a + 0.3;
        return (
          <Animated.View key={`in${i}`} style={{
            position: 'absolute', left: left0 + si * (coinW + gap), top: startY,
            opacity: evT.interpolate({ inputRange: [0, a, a + 0.005, b + 0.08, b + 0.12, 1], outputRange: [0, 0, 1, 1, 0, 0] }),
            transform: [
              { translateY: evT.interpolate({
                inputRange: [0, a, a + 0.1, a + 0.2, a + 0.3, a + 0.34, a + 0.38, 1],
                outputRange: [0, 0, ly * 0.12, ly * 0.45, ly, ly - px * 3, ly, ly],
              }) },
              { scaleY: evT.interpolate({ inputRange: [0, b, b + 0.02, b + 0.05, b + 0.08, 1], outputRange: [1, 1, 0.6, 1.1, 1, 1] }) },
            ],
          }}>
            <Stack n={1} px={px} />
          </Animated.View>
        );
      })}

      {/* reakcja na wydatek: monety wyskakują z wierzchu stosików i odlatują w lewo-górę z obrotem */}
      {ev && ev.delta < 0 && Array.from({ length: ev.k }, (_, i) => {
        const si = (tallest + i) % stacks.length;
        const sh = (stacks[si] * SIDE_H + TOP_H) * px;
        const a = i * 0.1, b = a + 0.45;
        const dx = -(px * 14 + i * px * 7), up = h * 0.35 + i * px * 3;
        return (
          <Animated.View key={`out${i}`} style={{
            position: 'absolute', left: left0 + si * (coinW + gap), top: base - sh - SIDE_H * px,
            opacity: evT.interpolate({ inputRange: [0, a, a + 0.01, b - 0.12, b, 1], outputRange: [0, 0, 1, 1, 0, 0] }),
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
          position: 'absolute', right, top: base - tallH - px * 9,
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
