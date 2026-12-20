import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Animated, Easing, PixelRatio, Platform, StyleSheet, Text, type LayoutChangeEvent } from 'react-native';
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
//   • stosiki monet pixel-art: złote / srebrne / brązowe (boki z cieniowaniem + wierzch z wytłoczeniem),
//   • (2026-12-17) liczba monet STAŁA z salda: nominały 200 / 1 000 / 5 000 zł (coinsFor), 0 zł = 0 monet;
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
const DIA_SPARK: Palette = { W: '#FFFFFF' };

const COIN_W = 12;
const SIDE_H = 3;   // ile pikseli przybywa na monetę
const TOP_H = 4;

// Nominały (2026-12-17, user: „brązowe 50, srebrne 300, złote 1000, powyżej 5000 diamentowe, kryształkowe —
// 1350 to 1 złota, 1 srebrna, 1 brązowa”). Saldo rozmienia się zachłannie od największej: kryształowa 5 000 zł,
// złota 1 000, srebrna 300, brązowa 50 → max 4 złote, 3 srebrne, 5 brązowych; kryształowych max 9. 0 zł = brak.
export type Metal = 'diamond' | 'gold' | 'silver' | 'bronze';
export const METALS: Metal[] = ['diamond', 'gold', 'silver', 'bronze'];   // od lewej (z tyłu) do prawej (z przodu)
export const METAL_VALUE: Record<Metal, number> = { diamond: 5000, gold: 1000, silver: 300, bronze: 50 };
export function coinsFor(balance: number): Record<Metal, number> {
  let b = balance > 0 ? Math.floor(balance) : 0;
  const out = { diamond: 0, gold: 0, silver: 0, bronze: 0 } as Record<Metal, number>;
  for (const m of METALS) { out[m] = Math.floor(b / METAL_VALUE[m]); b -= out[m] * METAL_VALUE[m]; }
  out.diamond = Math.min(9, out.diamond);
  return out;
}
// Poświata w kolorze monet (2026-12-17, user: „kolor gradientu musi pasować do monet”): mieszanka RGB metali
// ważona ich wartością na kaflu; bez monet — brak poświaty.
const GLOW_RGB: Record<Metal, [number, number, number]> = { diamond: [103, 232, 249], gold: [251, 191, 36], silver: [203, 213, 225], bronze: [205, 127, 69] };
export function glowOf(c: Record<Metal, number>): [string, string] {
  let tot = 0; const rgb = [0, 0, 0];
  for (const m of METALS) {
    const v = c[m] * METAL_VALUE[m];
    tot += v;
    GLOW_RGB[m].forEach((x, i) => { rgb[i] += x * v; });
  }
  if (!tot) return ['rgba(0,0,0,0)', 'rgba(0,0,0,0)'];
  const [r, g, b] = rgb.map((x) => Math.round(x / tot));
  return [`rgba(${r},${g},${b},0)`, `rgba(${r},${g},${b},0.10)`];
}
const PAL: Record<Metal, Palette> = {
  diamond: { W: '#F0FDFF', L: '#B9F6FF', Y: '#67E8F9', O: '#0EA5C6', D: '#155E75' },
  gold: P,
  silver: { W: '#FFFFFF', L: '#E5E7EB', Y: '#C7CDD6', O: '#8B95A3', D: '#4B5563' },
  bronze: { W: '#FDE2C8', L: '#F0AE7A', Y: '#CD7F45', O: '#9A5525', D: '#5E3215' },
};

/** Stosik jako JEDNO Svg: boki od dołu, wierzch na górze. */
const Stack = memo(function Stack({ n, px, pal = P }: { n: number; px: number; pal?: Palette }) {
  const rects = useMemo(() => {
    const out: { x: number; y: number; w: number; fill: string }[] = [];
    const H = n * SIDE_H + TOP_H;
    for (let i = 0; i < n; i++) {
      const y0 = H - (i + 1) * SIDE_H;
      for (const r of spriteRects(SIDE)) out.push({ x: r.x, y: y0 + r.y, w: r.w, fill: pal[r.ch] });
    }
    const yTop = H - n * SIDE_H - TOP_H + 1;
    for (const r of spriteRects(TOP)) out.push({ x: r.x, y: yTop + r.y, w: r.w, fill: pal[r.ch] });
    return out;
  }, [n, pal]);
  const H = n * SIDE_H + TOP_H;
  return (
    <Svg width={COIN_W * px} height={H * px}>
      {rects.map((r, i) => <Rect key={i} x={r.x * px} y={r.y * px} width={r.w * px} height={px} fill={r.fill} />)}
    </Svg>
  );
});

// Reakcja na zmianę salda (2026-12-17, user: „monety reagujące na wpływy i wydatki”): saldo, które user
// ostatnio WIDZIAŁ na kaflu, leży w AsyncStorage. Gdy kafel jest widoczny i saldo różni się od niego, raz gra
// scena: ubywające monety (wydatek → odlatują; wpływ → zamiana na wyższy nominał) i przybywające (wpływ → spadają;
// wydatek → rozmienione drobne wyskakują). Wcześniej:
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
  const [shown, setShown] = useState(seenCache ?? balance);
  const [hold, setHold] = useState<number | null>(null);
  const [ev, setEv] = useState<MoneyReaction['ev']>(null);
  const evT = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (seen != null) return;
    AsyncStorage.getItem(SEEN_KEY).then((v) => {
      const n = v != null ? Number(v) : NaN;
      seenCache = Number.isFinite(n) ? n : balance;
      setSeen(seenCache);
      setShown(seenCache);
    }).catch(() => { seenCache = balance; setSeen(balance); });
  }, [seen, balance]);
  useEffect(() => {
    if (!run || seen == null || ev) return;
    if (useBalanceStore.persist?.hasHydrated && !useBalanceStore.persist.hasHydrated()) return;
    const delta = Math.round((balance - seen) * 100) / 100;
    const ack = () => { seenCache = balance; setSeen(balance); AsyncStorage.setItem(SEEN_KEY, String(balance)).catch(() => {}); };
    if (Math.abs(delta) < 0.5) { ack(); setShown(balance); setHold(null); return; }
    setHold(seen);
    setShown(seen);
    const t = setTimeout(() => {
      const from = seen;
      ack();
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
      <LinearGradient colors={glowOf(coinsFor(shown))} start={{ x: 0.35, y: 0.2 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
    </View>
  );
  // Piksel monety = CAŁA liczba pikseli ekranu (2026-12-20, zrzut z Xiaomi: przy gęstości 2,75 piksel 3 dp
  // to 8,25 px ekranu → rzędy nierównej grubości, rozmyte brzegi). Pozycje też wyrównane do pikseli ekranu.
  const dpr = PixelRatio.get();
  const snap = (v: number) => Math.round(v * dpr) / dpr;
  const cur = coinsFor(shown);
  const from = ev ? coinsFor(ev.from) : cur, to = ev ? coinsFor(ev.from + ev.delta) : cur;
  // Stosik na metal (złote z lewej); w trakcie reakcji miejsce ma każdy metal obecny przed albo po.
  const slots = METALS.filter((m) => (ev ? Math.max(from[m], to[m]) : cur[m]) > 0);
  // Stosiki obok siebie z przerwą 2 pikseli w prawych 36% kafla (obok „+wpływy −wydatki”). Gdy się nie mieszczą,
  // najpierw mniejszy piksel (do 1,5 dp), dopiero potem zachodzą na siebie (lewy z tyłu).
  const room = w * 0.36;
  const needU = slots.length * COIN_W + Math.max(0, slots.length - 1) * 2;
  const pxDev = Math.max(Math.round(1.5 * dpr), Math.min(Math.max(2, Math.round(Math.min(w / 90, h / 50) * dpr)), Math.floor((room / Math.max(1, needU)) * dpr)));
  const px = pxDev / dpr;
  const right = 12, bottom = 12;
  const base = snap(h - bottom);                                  // dół stosików
  const coinW = COIN_W * px;
  // Krok w całych pikselach monety — bez ułamków.
  const stepU = slots.length > 1 ? Math.max(8, Math.min(COIN_W + 2, Math.floor((room / px - COIN_W) / (slots.length - 1)))) : 0;
  const stepX = stepU * px;
  const totalW = slots.length ? coinW + (slots.length - 1) * stepX : 0;
  const left0 = snap(w - right - totalW);
  const xOf = (m: Metal) => left0 + slots.indexOf(m) * stepX;
  const still = (m: Metal) => (ev ? Math.min(from[m], to[m]) : cur[m]);   // monety, które się nie ruszają
  const coinTop = (lvl: number) => snap(base - (lvl * SIDE_H + SIDE_H + TOP_H) * px);
  const tallH = slots.length ? (Math.max(...slots.map((m) => Math.max(from[m], to[m]))) * SIDE_H + TOP_H) * px : 0;
  const startY = -px * 10;
  // Ruch: ubywające monety (wydatek → odlatują; wpływ → zamiana na wyższy nominał: błysk i znikają) najpierw,
  // przybywające potem (wpływ → spadają; wydatek → rozmienione drobne wyskakują na miejscu).
  type Mv = { m: Metal; lvl: number; i: number };
  const gone: Mv[] = [], come: Mv[] = [];
  if (ev) for (const m of METALS) {
    for (let l = to[m]; l < from[m]; l++) gone.push({ m, lvl: l, i: gone.length });
    for (let l = from[m]; l < to[m]; l++) come.push({ m, lvl: l, i: come.length });
  }
  const income = !!ev && ev.delta > 0;
  const gStep = gone.length > 1 ? Math.min(0.06, 0.25 / (gone.length - 1)) : 0;
  const cStart = gone.length ? 0.38 : 0;
  const cStep = come.length > 1 ? Math.min(0.1, 0.35 / (come.length - 1)) : 0;

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {/* ciepła poświata pod monetami */}
      <LinearGradient
        colors={glowOf(ev ? to : cur)}
        start={{ x: 0.35, y: 0.2 }} end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {slots.map((m) => {
        const n = still(m);
        if (n === 0) return null;
        const sh = (n * SIDE_H + TOP_H) * px;
        return (
          <View key={m} style={{ position: 'absolute', left: xOf(m), top: snap(base - sh) }}>
            <Stack n={n} px={px} pal={PAL[m]} />
          </View>
        );
      })}

      {gone.map(({ m, lvl, i }) => {
        const a = i * gStep, b = a + (income ? 0.3 : 0.45);
        if (income) {
          // zamiana: moneta podskakuje, jaśnieje (powiększa się) i znika — „przetapia się” w wyższy nominał
          return (
            <Animated.View key={`g${m}${lvl}`} style={{
              position: 'absolute', left: xOf(m), top: coinTop(lvl),
              opacity: evT.interpolate({ inputRange: [0, a + 0.12, b, 1], outputRange: [1, 1, 0, 0] }),
              transform: [
                { translateY: evT.interpolate({ inputRange: [0, a, b, 1], outputRange: [0, 0, -px * 6, -px * 6] }) },
                { scale: evT.interpolate({ inputRange: [0, a, a + 0.12, b, 1], outputRange: [1, 1, 1.25, 0.4, 0.4] }) },
              ],
            }}>
              <Stack n={1} px={px} pal={PAL[m]} />
            </Animated.View>
          );
        }
        const dx = -(px * 14 + i * px * 5), up = h * 0.3 + i * px * 2;
        return (
          <Animated.View key={`g${m}${lvl}`} style={{
            position: 'absolute', left: xOf(m), top: coinTop(lvl),
            opacity: evT.interpolate({ inputRange: [0, b - 0.12, b, 1], outputRange: [1, 1, 0, 0] }),
            transform: [
              { translateX: evT.interpolate({ inputRange: [0, a, b, 1], outputRange: [0, 0, dx, dx] }) },
              { translateY: evT.interpolate({ inputRange: [0, a, a + 0.15, b, 1], outputRange: [0, 0, -up, -up * 0.7, -up * 0.7] }) },
              { rotate: evT.interpolate({ inputRange: [0, a, b, 1], outputRange: ['0deg', '0deg', `${i % 2 ? 200 : -240}deg`, `${i % 2 ? 200 : -240}deg`] }) },
            ],
          }}>
            <Stack n={1} px={px} pal={PAL[m]} />
          </Animated.View>
        );
      })}

      {come.map(({ m, lvl, i }) => {
        const a = cStart + i * cStep, b = a + 0.3;
        if (income) {
          // nowa moneta spada na swój stosik, spłaszcza się, odbija i zostaje
          const ly = coinTop(lvl) - startY;
          return (
            <Animated.View key={`c${m}${lvl}`} style={{
              position: 'absolute', left: xOf(m), top: startY,
              opacity: evT.interpolate({ inputRange: [0, a, a + 0.005, 1], outputRange: [0, 0, 1, 1] }),
              transform: [
                { translateY: evT.interpolate({
                  inputRange: [0, a, a + 0.1, a + 0.2, b, b + 0.04, b + 0.08, 1],
                  outputRange: [0, 0, ly * 0.12, ly * 0.45, ly, ly - px * 3, ly, ly],
                }) },
                { scaleY: evT.interpolate({ inputRange: [0, b, b + 0.02, b + 0.05, b + 0.08, 1], outputRange: [1, 1, 0.6, 1.1, 1, 1] }) },
              ],
            }}>
              <Stack n={1} px={px} pal={PAL[m]} />
            </Animated.View>
          );
        }
        // rozmienione drobne: wyskakują na miejscu (od zera, lekko za duże, potem normalne)
        return (
          <Animated.View key={`c${m}${lvl}`} style={{
            position: 'absolute', left: xOf(m), top: coinTop(lvl),
            opacity: evT.interpolate({ inputRange: [0, a, a + 0.03, 1], outputRange: [0, 0, 1, 1] }),
            transform: [{ scale: evT.interpolate({ inputRange: [0, a, a + 0.12, a + 0.2, 1], outputRange: [0.2, 0.2, 1.2, 1, 1] }) }],
          }}>
            <Stack n={1} px={px} pal={PAL[m]} />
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
      {slots.length > 0 && [[-px * 5, 0.55, 0], [totalW + px, 0.3, 0.4], [totalW * 0.5, 0.05, 0.75]].map(([dx, fy, ph], i) => (
        <Animated.View key={`s${i}`} style={{
          position: 'absolute', left: left0 + dx, top: base - tallH - px * 6 + (tallH + px * 6) * fy,
          opacity: wrap(blink, ph, 0, 1).interpolate({ inputRange: [0, 0.15, 0.3, 1], outputRange: [0, 1, 0, 0] }),
        }}>
          <Pix sprite={SPARK} palette={SPARK_P} px={Math.max(1, px - 1)} />
        </Animated.View>
      ))}

      {/* kryształowe migoczą: błyski na samych monetach */}
      {slots.includes('diamond') && [[0.25, 0.3, 0.1], [0.7, 0.65, 0.45], [0.45, 0.9, 0.8]].map(([fx, fy, ph], i) => {
        const n = Math.max(from.diamond, to.diamond);
        const sh = (n * SIDE_H + TOP_H) * px;
        return (
          <Animated.View key={`d${i}`} style={{
            position: 'absolute', left: xOf('diamond') + coinW * fx - px, top: base - sh + sh * fy - px,
            opacity: wrap(blink, ph, 0, 1).interpolate({ inputRange: [0, 0.1, 0.22, 1], outputRange: [0, 1, 0, 0] }),
          }}>
            <Pix sprite={SPARK} palette={DIA_SPARK} px={Math.max(1, px - 1)} />
          </Animated.View>
        );
      })}
    </View>
  );
});

const sx = StyleSheet.create({
  delta: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', fontVariant: ['tabular-nums'], textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 4 },
});
