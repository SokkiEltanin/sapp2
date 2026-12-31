import FitText from './FitText';
import React, { createContext, useContext, useImperativeHandle, useRef, useState } from 'react';
import { View, Text, Pressable, Animated, useWindowDimensions, StyleSheet, StyleProp, ViewStyle, Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spot } from '@/services/spots';
import { haptic } from '@/utils/haptics';
import { C, R, S, T, F } from './theme';
import { isLight } from '@/theme/mode';
import { TextScaleCtx, TILE_TEXT_SCALE } from '@/i18n/rn';
import { money } from '@/utils/money';
import { useActive, useLoop } from '@/components/design/pixelAnim';

/* ------------------------------------------------------------------
 * SIATKA 4 KOLUMN
 * RN nie ma CSS grid. flex:1 / flex:3 w rzędzie z gapem daje RÓŻNE
 * szerokości kolumn w różnych rzędach (rząd 1+3 ≠ rząd 4×1) – stąd
 * krzywe krawędzie. Dlatego szerokość liczymy jawnie:
 *   col = (W - 2*x - 3*gap) / 4
 *   tile(span) = span*col + (span-1)*gap
 * ------------------------------------------------------------------ */
const ColCtx = createContext(0);

// Wersja na komputer (PWA, 2026-11-13): appka żyje w wyśrodkowanej kolumnie
// (app/_layout.tsx), więc siatka kafli liczy się z jej szerokości, nie z okna.
export const WEB_MAX_W = 560;
// Układ kolumn na komputerze (2026-11-14, src/ui/DesktopTabs.tsx): każda kolumna
// podaje swoją szerokość, żeby siatka kafli liczyła się z kolumny, nie z okna.
export const AppWidthContext = createContext<number | null>(null);
export function useAppWidth(): number {
  const { width } = useWindowDimensions();
  const column = useContext(AppWidthContext);
  if (column != null) return column;
  return Platform.OS === 'web' ? Math.min(width, WEB_MAX_W) : width;
}
const HotCtx = createContext(false);

/** Minimalna wysokość treści ekranu z kaflami — niżej ekran przewija się zamiast zgniatać rzędy. */
export const MIN_SCREEN_H = 640;

export function Screen({ title, right, children }: { title?: string; right?: React.ReactNode; children: React.ReactNode }) {
  const width = useAppWidth();
  const insets = useSafeAreaInsets();
  const col = (width - S.x * 2 - S.gap * 3) / 4;
  const [h, setH] = useState(0);
  const short = h > 0 && h < MIN_SCREEN_H + insets.top;
  const body = (
    <View style={[st.screen, { paddingTop: insets.top + 2 }]}>
      {title ? (
        <View style={st.head}>
          <Text style={T.h1}>{title}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
  return (
    <ColCtx.Provider value={col}>
    <TextScaleCtx.Provider value={TILE_TEXT_SCALE}>
      {/* `insets.top` (2026-11-02, user zrzutem z realnego telefonu: Dashboard
          renderował się POD ikonkami statusu/zegarkiem/baterią) — mockup's
          `.phone` ma WŁASNY, symulowany pasek statusu nad `.screen` (stąd
          `paddingTop:2` w `st.screen` niżej wystarcza TAM), ale w prawdziwej
          appce `<Tabs>` nic nie rezerwuje miejsca na prawdziwy pasek statusu
          Androida nad treścią ekranu. Dotyczy KAŻDEGO ekranu przez `Screen`
          (Dashboard/Daily/Finanse/Zadania) — jeden fix tutaj naprawia wszystkie. */}
      {/* Niskie ekrany (2026-12-13, JAKOŚĆ pkt 13 — zrzuty 320×640): rzędy z `flex` dzielą wysokość okna, więc na
          małym telefonie kafle się zgniatały (tekst poza kaflem, auto na numerach). Poniżej MIN_SCREEN_H ekran
          zachowuje proporcje „normalnego” telefonu i przewija się w pionie. */}
      <View style={{ flex: 1, backgroundColor: C.bg }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        {short ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ height: MIN_SCREEN_H + insets.top }} showsVerticalScrollIndicator={false} nestedScrollEnabled>
            {body}
          </ScrollView>
        ) : body}
      </View>
    </TextScaleCtx.Provider>
    </ColCtx.Provider>
  );
}

/** h = stała wysokość, flex = waga wysokości (rozciąga się), brak obu = wysokość treści */
export function Row({ h, flex, children }: { h?: number; flex?: number; children: React.ReactNode }) {
  return (
    <View style={[st.row, h != null ? { height: h } : flex != null ? { flex, minHeight: 0 } : null]}>
      {children}
    </View>
  );
}

type TileProps = {
  // 1.5 (2026-12-21): Daily — Kroki 1 + Samopoczucie 1,5 + Humor 1,5 = 4 kolumny (szerokość wg wzoru niżej się sumuje).
  span?: 1 | 1.5 | 2 | 2.5 | 3 | 4; // 2,5: zwężony Miesiąc obok wysokiego Ciała (Daily)
  onPress?: () => void;
  hot?: boolean;
  center?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  spot?: string; // miejsce dla przewodnika (services/spots.ts)
  accessibilityLabel?: string; // kafel z samą ikoną (np. Finanse → Produkty)
};

export function Tile({ span = 1, onPress, hot, center, style, children, accessibilityLabel, spot: spotId }: TileProps) {
  const col = useContext(ColCtx);
  const width = span * col + (span - 1) * S.gap;
  // Wciśnięcie kafla płynnie (2026-11-24, user: "płynniejsze"): sprężyna skali zamiast skoku,
  // puszczenie z lekkim odbiciem. Tylko transform (natywnie).
  const scale = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);
  const look: StyleProp<ViewStyle> = [
    st.tile,
    { width },
    hot && { backgroundColor: C.txt },
    center && st.center,
    pressed && { backgroundColor: hot ? '#C4C4C4' : C.tilePressed },
    style,
  ];
  const inner = <HotCtx.Provider value={!!hot}>{children}</HotCtx.Provider>;
  if (!onPress) return <View ref={spotId ? spot(spotId) : undefined} style={look}>{inner}</View>;
  const to = (v: number, bounce: number) => Animated.spring(scale, { toValue: v, speed: 40, bounciness: bounce, useNativeDriver: Platform.OS !== 'web' }).start();
  return (
    <AnimatedPressable
      ref={spotId ? spot(spotId) : undefined}
      onPress={() => { haptic.tap(); onPress(); }}
      onPressIn={() => { setPressed(true); to(0.97, 0); }}
      onPressOut={() => { setPressed(false); to(1, 6); }}
      style={[look, { transform: [{ scale }] }]}
      accessibilityRole="button" accessibilityLabel={accessibilityLabel}
    >
      {inner}
    </AnimatedPressable>
  );
}
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Kropka hot-kafli — pierścień rozchodzący się w pętli + stała kropka na środku
 * (RN nie ma animowanego `box-shadow` jak spec, ten sam efekt inną techniką). */
export function PulseDot() {
  const anim = useLoop(1600, useActive()); // stoi na niewidocznym ekranie i przy wyłączonych animacjach (2026-12-26)
  const ringScale = anim.interpolate({ inputRange: [0, 1], outputRange: [1, 3.2] });
  const ringOpacity = anim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] });
  return (
    <View style={st.pulseWrap}>
      <Animated.View style={[st.pulseRing, { transform: [{ scale: ringScale }], opacity: ringOpacity }]} />
      <View style={st.pulse} />
    </View>
  );
}

/**
 * Kafelek liczby. Ta sama struktura w całym rzędzie = liczby na jednej linii.
 * Brak danych dla licznika → pokaż 0 (to prawdziwa wartość), nie kreskę.
 * Brak danych źródłowych (np. zegarek niepołączony) → value=null → "brak" w kolorze dim.
 */
export function StatTile({ value, unit, label, onPress, hot, span = 1 }: {
  value: string | number | null | undefined;
  unit: string;
  label: string;
  onPress?: () => void;
  hot?: boolean;
  span?: 1 | 2 | 3 | 4;
}) {
  const empty = value == null || value === '';
  return (
    <Tile span={span} onPress={onPress} hot={hot} center style={st.stat}>
      {hot ? <PulseDot /> : null}
      <FitText
        style={[T.num, String(value ?? '').length > 4 && { fontSize: 24, lineHeight: 32, letterSpacing: -1 }, hot && { color: C.inv }, empty && { color: C.dim }]}
        numberOfLines={1}
        minimumFontScale={0.6}
      >
        {empty ? '0' : String(value)}
      </FitText>
      <Text style={[T.unit, hot && { color: C.invMut }]} numberOfLines={1}>{empty ? 'brak' : unit}</Text>
      <Text style={[T.lab, hot && { color: C.inv }]} numberOfLines={1}>{label}</Text>
    </Tile>
  );
}

export function Cap({ l, r, onR }: { l: string; r?: string | number; onR?: () => void }) {
  return (
    <View style={st.cap}>
      <Text style={T.cap} numberOfLines={1}>{l}</Text>
      {r != null ? (
        <Text style={[T.capR, onR && { color: C.txt }]} onPress={onR && (() => { haptic.tap(); onR(); })} numberOfLines={1}>{String(r)}</Text>
      ) : null}
    </View>
  );
}

// Licznik „jeszcze N” ma własny stan: przewijanie nie rysuje od nowa wszystkich wierszy listy (2026-12-27).
function FitHint({ hidden, ref }: { hidden: number; ref: React.Ref<{ set: (shown: number) => void }> }) {
  const [shown, setShown] = useState(0); // ile wierszy przewinięto
  useImperativeHandle(ref, () => ({ set: setShown }), []);
  const left = Math.max(0, hidden - shown);
  return <Text style={[T.small, st.fitHint]} numberOfLines={1} maxFontSizeMultiplier={1}>{left > 0 ? `przewiń · jeszcze ${left}` : 'koniec listy'}</Text>;
}

/* ------------------------------------------------------------------
 * LISTA DOPASOWANA DO MIEJSCA (zero scrolla, zero ucinania)
 * Mierzy dostępną wysokość, liczy ile wierszy wejdzie, rozciąga je
 * równo. Puste sloty = "ghost" wiersze, więc kafelek z 1 transakcją
 * nie wygląda jak dziura.
 * ------------------------------------------------------------------ */
export function FitList<I>({ data, minRowH = 30, maxRowH = 44, gap = S.rowGap, renderItem, emptyText, onEmptyPress, scroll = false, dropTight, emptyAlt }: {
  data: I[];
  minRowH?: number;
  maxRowH?: number;
  gap?: number;
  renderItem: (item: I, index: number) => React.ReactNode;
  emptyText?: string;
  /** Pusty stan z akcją (2026-12-13): pierwszy pusty wiersz = przycisk „+ emptyText”. */
  onEmptyPress?: () => void;
  /** Druga podpowiedź pod pierwszą, np. przewodnik dla nowej osoby (2026-12-31). */
  emptyAlt?: { text: string; onPress: () => void };
  // Przewijanie w kaflu (2026-11-23, user: "jak jest więcej zadań, daj strzałki / zmianę strony
  // albo scroll kafelka"): gdy elementów jest więcej niż się mieści, lista przewija się palcem
  // (te same wysokości wierszy), a pod nią linijka "przewiń · jeszcze N".
  scroll?: boolean;
  /** Brak miejsca choć na jeden wiersz = nic, zamiast wiersza zgniecionego (Finanse pod płatnościami z banku). */
  dropTight?: boolean;
}) {
  const [h, setH] = useState(0);
  const hint = useRef<{ set: (shown: number) => void }>(null);
  const HINT = 16;
  const fits = (hh: number) => (hh > 0 && !(dropTight && hh < minRowH * 0.8) ? Math.max(1, Math.floor((hh + gap) / (minRowH + gap))) : 0);
  const overflow = scroll && h > 0 && data.length > fits(h);
  const n = fits(overflow ? h - HINT : h);
  const rowH = n > 0 ? Math.min(maxRowH, ((overflow ? h - HINT : h) - gap * (n - 1)) / n) : minRowH;
  if (overflow) {
    return (
      <View style={{ flex: 1, minHeight: 0 }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap }} nestedScrollEnabled showsVerticalScrollIndicator
          scrollEventThrottle={64} onScroll={(e) => hint.current?.set(Math.max(0, Math.round(e.nativeEvent.contentOffset.y / (rowH + gap))))}>
          {data.map((it, i) => (
            <View key={i} style={{ height: rowH }}>{renderItem(it, i)}</View>
          ))}
        </ScrollView>
        <FitHint ref={hint} hidden={data.length - n} />
      </View>
    );
  }
  const items = data.slice(0, n);
  // Pusta lista = same podpowiedzi, bez rzędu szarych wierszy do samego dołu (2026-12-31).
  const ghosts = data.length === 0 ? Math.min(n, 1) : Math.max(0, n - items.length);
  // `overflow: hidden` (2026-12-25, user: „plus klika transakcję, która jest pod nim”): gdy lista się skurczy, stare wiersze
  // przez moment wystawałyby pod stopkę kafla i łapały dotyk.
  return (
    <View style={{ flex: 1, minHeight: 0, gap, overflow: 'hidden' }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      {items.map((it, i) => (
        <View key={i} style={{ height: rowH }}>{renderItem(it, i)}</View>
      ))}
      {Array.from({ length: ghosts }).map((_, i) => (
        i === 0 && data.length === 0 && emptyText && onEmptyPress ? (
          <Pressable key="g0" onPress={() => { haptic.tap(); onEmptyPress(); }} accessibilityRole="button" accessibilityLabel={emptyText}
            style={({ pressed }) => [st.ghost, st.ghostAct, { height: rowH }, pressed && { opacity: 0.6 }]}>
            <Text style={[T.small, st.ghostActTxt]} numberOfLines={1}>+  {emptyText}</Text>
          </Pressable>
        ) : (
          <View key={'g' + i} style={[st.ghost, { height: rowH, opacity: 1 - (i / Math.max(ghosts, 1)) * 0.7 }]}>
            {i === 0 && data.length === 0 && emptyText ? <Text style={T.small}>{emptyText}</Text> : null}
          </View>
        )
      ))}
      {data.length === 0 && emptyAlt && n > 1 && (
        <Pressable onPress={() => { haptic.tap(); emptyAlt.onPress(); }} accessibilityRole="button" accessibilityLabel={emptyAlt.text}
          style={({ pressed }) => [st.ghost, { height: rowH }, pressed && { opacity: 0.6 }]}>
          <Text style={T.small} numberOfLines={1}>{emptyAlt.text}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Wiersz wewnątrz listy – zawsze flex:1 (wysokość daje FitList) */
export function Item({ children, onPress, done, accent, wide }: { children: React.ReactNode; onPress?: () => void; done?: boolean; accent?: string; wide?: boolean /* kwota zaraz przy krawędzi */ }) {
  const row = (
    <Pressable
      onPress={onPress && (() => { haptic.tap(); onPress(); })}
      style={({ pressed }) => [st.item, accent ? [st.itemAccent, { borderLeftColor: accent }] : null, wide && st.itemWide, pressed && { backgroundColor: C.in2 }, done && { opacity: 0.45 }]}
    >
      {children}
    </Pressable>
  );
  // Kolor jak w Zadaniach (2026-11-24): od 2026-12-15 grubsza lewa ramka wiersza — zwęża się po łuku rogu,
  // nic nie wystaje (wcześniej tło pod przesuniętym wierszem wystawało w rogach).
  return row;
}

/** Kolor tekstu tagu: w stronę bieli na ciemnym, w stronę czerni na jasnym (2026-12-26 — jasny motyw też rozjaśniał
 *  i tag znikał). */
export function tagInk(hex: string): string {
  const to = isLight ? 0 : 255, t = isLight ? 0.45 : 0.35;
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(v + (to - v) * t).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

// `color` (2026-12-12): prefiks wydarzenia w jego kolorze (przyciemnione tło + kolorowy tekst).
/** `max` = najszersza plakietka: długi tag usera („[POLITECHNIKA]”) kończy się „…”, zamiast zabierać miejsce tytułowi. */
export function Tag({ label, kind, color, max }: { label: string; kind?: 'ur' | 'fr' | 'jd' | 'warn' | 'default'; color?: string; max?: number }) {
  const k = kind ?? 'default';
  const hex = color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined;
  const bg = hex ? hex + '2E' : { ur: C.ur, fr: C.txt, jd: C.dim, warn: C.warnBg, default: C.in2 }[k];
  const fg = hex ? tagInk(hex) : { ur: C.urTxt, fr: C.inv, jd: C.txt, warn: C.warnTxt, default: C.txt }[k];
  return (
    <View style={[st.tag, { backgroundColor: bg }, max != null && { maxWidth: max }]}>
      <Text style={[st.tagT, { color: fg }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

// `fx` (2026-11-11, user: "wszystko co w obcej walucie musi mieć formularz do
// wypełnienia ile to jest w PLN") — płatność w obcej walucie, jeszcze bez kwoty
// PLN (`amount` = 0). Zamiast mylącego "−0,00" pokazuje oryginalną kwotę i
// walutę w czerwonej obwódce — widać od razu, co trzeba uzupełnić.
export function Price({ amount, fx }: { amount: number; fx?: { amount: number; currency: string } }) {
  if (fx) {
    return (
      <View style={[st.price, { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.warn }]}>
        <Text style={[st.priceT, { color: C.warnInk }]}>{fx.amount.toFixed(2).replace('.', ',')} {fx.currency}</Text>
      </View>
    );
  }
  const inflow = amount > 0;
  const txt = (inflow ? '+' : '−') + Math.abs(amount).toFixed(2).replace('.', ',');
  return (
    <View style={[st.price, inflow && { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.okLine }]}>
      <Text style={[st.priceT, inflow && { color: C.ok }]}>{txt}</Text>
    </View>
  );
}

/**
 * Słupki. Zero → słupek 3 px (nigdy niewidoczny brak). Bieżący = jasny.
 * 2026-11-09, user (zrzut #JedzeniePerMiesiąc): "ten kafelek lepiej biały
 * ogarnąć bo dziwnie wygląda" — gdy bieżący miesiąc jest zarazem maksimum
 * (częsty przypadek), stary wzór skalował go do RÓWNO 100% wysokości z
 * zaokrągleniem na WSZYSTKICH rogach — pełna, jasna "pigułka" dotykająca
 * sufitu kafla wyglądała jak płaski biały blok/placeholder, nie słupek
 * wykresu. Dwie poprawki: (1) `HEADROOM` — skala liczy się względem maksimum
 * ×1.15, więc nawet najwyższy słupek zostawia ok. 13% oddechu u góry; (2)
 * zaokrąglenie TYLKO górnych rogów (słupek "wyrasta" z dołu kafla jak w
 * klasycznym bar-chart, zamiast pływać jako pigułka zaokrąglona z obu stron).
 */
const BARS_HEADROOM = 1.15;

export function Bars({ values, labels, active = values.length - 1, height = 44, showValues }: {
  values: number[];
  labels?: string[];
  active?: number;
  height?: number;
  showValues?: boolean;
}) {
  const max = Math.max(1, ...values) * BARS_HEADROOM;
  return (
    <View>
      {showValues ? (
        <View style={st.barsRow}>
          {values.map((v, i) => (
            <FitText key={i} style={[st.barVal, i === active && { color: C.hi }]} numberOfLines={1} minimumFontScale={0.7}>{money(v)}</FitText>
          ))}
        </View>
      ) : null}
      <View style={[st.barsRow, { height, alignItems: 'flex-end' }]}>
        {values.map((v, i) => (
          <View
            key={i}
            style={{
              flex: 1, height: Math.max(3, (v / max) * height),
              borderTopLeftRadius: 3, borderTopRightRadius: 3,
              backgroundColor: i === active ? C.txt : C.in2,
            }}
          />
        ))}
      </View>
      {labels ? (
        <View style={[st.barsRow, { marginTop: 5 }]}>
          {labels.map((l, i) => (
            <Text key={i} style={[st.barLab, i === active && { color: C.txt }]}>{l}</Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Poziomy pasek proporcji + legenda (podział, kategorie jedzenia, fazy snu) */
export function StackBar({ parts, height = 10, legend = true, legendMax = 3 }: {
  parts: { label: string; value: number; color: string; display?: string }[];
  height?: number;
  legend?: boolean;
  legendMax?: number;
}) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  return (
    <View>
      <View style={[st.stack, { height }]}>
        {total === 0 ? (
          <View style={{ flex: 1, backgroundColor: C.in2 }} />
        ) : (
          // flex jako UŁAMEK sumy (2026-12-20): suma flex < 1 (np. 3× 0,001 przy pustym miesiącu) wypełniała w CSS i Yodze
          // tylko ten ułamek szerokości — zamiast pustego paska dwie kreski.
          parts.map((p, i) => (p.value > 0 ? <View key={i} style={{ flex: p.value / total, backgroundColor: p.color }} /> : null))
        )}
      </View>
      {legend ? (
        <View style={st.legend}>
          {parts.slice(0, legendMax).map((p, i) => (
            <View key={i} style={st.legItem}>
              <View style={[st.legDot, { backgroundColor: p.color }]} />
              <Text style={st.legT} numberOfLines={1}>
                {p.label} <Text style={{ color: C.txt, fontFamily: F.xb }}>{p.display ?? money(p.value)}</Text>
              </Text>
            </View>
          ))}
          {parts.length > legendMax ? <Text style={[st.legT, { marginLeft: 'auto' }]}>+{parts.length - legendMax}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

export function Progress({ value, color = C.txt }: { value: number; color?: string }) {
  return (
    <View style={st.hb}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height: '100%', backgroundColor: color, borderRadius: 99 }} />
    </View>
  );
}

/** "[PUR] L - Struktura..." → { tag: 'PUR', title: 'L - Struktura...' } */
export function splitTag(s: string): { tag?: string; title: string } {
  const m = s.match(/^\s*\[([^\]]+)\]\s*(.*)$/);
  return m ? { tag: m[1], title: m[2] } : { title: s };
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg, paddingHorizontal: S.x, paddingTop: 2, paddingBottom: S.gap, gap: S.gap },
  head: { height: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 },
  row: { flexDirection: 'row', gap: S.gap, alignItems: 'stretch' },
  tile: { backgroundColor: C.tile, borderRadius: R.tile, padding: S.pad, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  stat: { paddingHorizontal: 4, paddingTop: 14, paddingBottom: 12 },
  pulseWrap: { position: 'absolute', top: 9, right: 9, width: 6, height: 6, alignItems: 'center', justifyContent: 'center' },
  pulse: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.inv },
  pulseRing: { position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: C.inv },
  cap: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 },
  ghost: { backgroundColor: C.ghost, borderRadius: R.inner, justifyContent: 'center', paddingHorizontal: 10 },
  ghostAct: { borderWidth: 1, borderStyle: 'dashed', borderColor: C.dim },
  ghostActTxt: { color: C.txt },
  fitHint: { height: 16, lineHeight: 16, textAlign: 'center', color: C.mut, fontSize: 11 },
  item: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.in, borderRadius: R.inner, paddingHorizontal: 10 },
  // kolor tylko pod lewym brzegiem (inaczej prześwituje cienką linią przy prawych rogach)
  itemAccent: { borderLeftWidth: 4, paddingLeft: 6 },
  itemWide: { paddingLeft: 13 },
  tag: { borderRadius: R.tag, paddingHorizontal: 6, paddingVertical: 3, minWidth: 26, alignItems: 'center' },
  tagT: { fontFamily: F.xb, fontSize: 11, letterSpacing: 0.3, includeFontPadding: false },
  price: { backgroundColor: C.txt, borderRadius: R.tag, paddingHorizontal: 7, paddingVertical: 3, minWidth: 58, alignItems: 'flex-end' },
  priceT: { fontFamily: F.xb, fontSize: 11, color: C.inv, fontVariant: ['tabular-nums'], includeFontPadding: false },
  barsRow: { flexDirection: 'row', gap: 6 },
  barVal: { flex: 1, textAlign: 'center', fontFamily: F.xb, fontSize: 12, color: C.mut, marginBottom: 6 },
  barLab: { flex: 1, textAlign: 'center', fontFamily: F.xb, fontSize: 11, letterSpacing: 0.5, color: C.mut },
  stack: { flexDirection: 'row', borderRadius: 99, overflow: 'hidden', gap: 2 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  legItem: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  legDot: { width: 9, height: 9, borderRadius: 3 },
  legT: { fontFamily: F.b, fontSize: 11, color: C.mut, includeFontPadding: false },
  hb: { height: 4, backgroundColor: C.in2, borderRadius: 99, overflow: 'hidden' },
});
