import Pet, { PET_COLS } from '@/components/design/Pet';
import { petSize } from '@/utils/petRoom';
import { TextScaleCtx } from '@/i18n/rn';
import FitText from '@/ui/FitText';
import { Fragment } from 'react';
import { useDashboardLayoutStore } from '@/store/dashboardLayoutStore';
import { useIsHighlightTag } from '@/store/tagPrefsStore';
import { useModulesStore } from '@/store/modulesStore';
import { visibleSections, type DashSection } from '@/utils/dashboardLayout';
import React, { useState } from 'react';
import { View, Text, StyleSheet, PixelRatio, Platform, Image, Pressable, useWindowDimensions } from 'react-native';
import { Waypoints, MapPin, Smartphone, Watch, Zap, Laptop, LockOpen, Thermometer, Fuel } from 'lucide-react-native';
import { fmtShort, fmtDur } from '@/utils/screenTime';
import { batteryTone, ageLabel } from '@/utils/deviceBattery';
import CarSpin, { carRecentlyDragged } from '@/components/vehicles/CarSpin';
import CarLamps, { type CarLamp } from '@/components/vehicles/CarLamps';
import { LinearGradient } from 'expo-linear-gradient';
import WeatherScene, { SKY } from '@/components/weather/WeatherScene';
import type { WeatherToneKey } from '@/utils/weather';
import type { CarLook } from '@/types/vehicles';
import { C, T, F, R } from './theme';
import { isLight, SKIN } from '@/theme/mode';
import Svg, { Path } from 'react-native-svg';
import { Screen, Row, Tile, Cap, FitList, Item, Tag, Price, Bars, splitTag, tagInk } from './layout';
import { countdownParts, formatCountdown, type CountdownParts, type CountdownPhase } from '@/utils/countdown';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE, isEn, tr } from '@/i18n';
import { zl } from '@/utils/money';

/**
 * Wzorcowy Dashboard 1:1 z app-design.html.
 * Podepnij swoje hooki pod typ DashData – komponent nie zakłada skąd są dane.
 * Rzędy: 4×stat | 96px | auto | flex 1 | flex 1.3  → zawsze wypełnia ekran, nic się nie rozjeżdża.
 */
export type DashData = {
  next?: { title: string; start: Date; end?: Date } | null;
  /** Kalendarz Google niepołączony (telefon) — pusty kafel zaprasza do połączenia, stuknięcie = onOpen('calLink'). */
  calLink?: boolean;
  // Baterie (2026-11-16, user: "paski naładowania urządzeń zamiast kafelka Ciekawostek").
  batteries: {
    phone: { level: number; charging: boolean } | null;
    watch: { level: number; charging: boolean; model: string; t: number } | null;
    remotePhone?: { level: number; charging: boolean; t: number } | null; // komputer: telefon z chmury
    lowPct: number;
  };
  // Pogoda ZAMIAST snu (2026-11-13, user: "sen na dashboardzie jest spoko, ale
  // on jest zaraz w zakładce obok") — `null` + `weatherHint` = stan pusty.
  weather: { temp: string; feels: string; label: string; icon: string; tone: string; scene: WeatherToneKey; wind: number; intensity?: number; place: string; rain: string; aqi?: { value: number; color: string } } | null;
  weatherHint: string;
  foodMonths: { label: string; value: number }[];
  // Czas z telefonem (2026-11-22) — rząd "screen" zamiast #JedzeniePerMiesiąc (ten domyślnie ukryty).
  screen: {
    state: 'ok' | 'noAccess' | 'noModule' | 'empty';
    never?: boolean;                            // jeszcze ani jednego dnia z danymi → bez rzędu
    total: number; unlocks: number; first: string | null;
    vsPct: number | null;                       // vs zwykle do tej pory (dziś)
    week: { label: string; value: number }[];   // 7 dni, minuty
    top: { p: string; l: string; m: number; icon?: string; color: string }[];
    remoteAt?: number | null;                   // komputer: kiedy telefon wysłał
  };
  // Auto (2026-11-29, user: "zamiast kafelka notatek model 3D mojego auta z przebiegiem i średnim
  // spalaniem ogólnie i w tym miesiącu"). Notatka przeszła na kafel Ciekawostki w Daily.
  // `null` = brak samochodu w Pojazdach.
  car: {
    id: string; name: string; paint?: string; gloss?: number; look?: CarLook; hasFuel?: boolean; alt?: { v: string; u: string; l: string }[]; odometer: number | null; cons: number | null; consMonth: number | null; kmMonth: number | null;
    /** kontrolki terminów (OC / przegląd / olej), które wymagają uwagi — components/vehicles/CarLamps.tsx */
    lamps: CarLamp[];
    /** opis kontrolek dla czytnika ekranu, np. "Przegląd 193 dni po terminie" */
    lampsText?: string;
  } | null;
  // "Bezpieczne wydatki" ZASTĄPIONE "Odliczaniem" (2026-11-09, user: "ten
  // kafelek po prawej finansów ostatnich na dashboardzie, ten PLN per dzień"
  // — DOKŁADNIE ten kafel, nie Finanse's "Najbliższa opłata" jak pierwotnie
  // zrozumiano) — user RĘCZNIE wybiera jeden event kalendarza
  // (`countdownStore.ts`), kafel liczy do niego w dół. `balance`-owe pola
  // USUNIĘTE stąd razem z nieużywanym dalej kodem w index.tsx (ta funkcja
  // nigdzie indziej się nie pokazywała).
  countdown: {
    text: string; eventTitle: string; parts?: CountdownParts; when?: string; tag?: string | null; color?: string | null;
    /** before = do startu, during = trwa (parts = do końca), after = minęło (ago = "2 dni temu") */
    phase?: CountdownPhase; ago?: { big: string; unit: string } | null;
  } | null;
  // Lewy górny kafel (2026-11-22, user: "zamiast WYMIAN na Dashboardzie dać zależności"): najsilniejszy
  // wzorzec zachowań (utils/insights.ts). Wymiany: przycisk w Finansach + wyszukiwarka.
  insight: { text: string | null; tone: 'good' | 'bad' | 'neutral'; strength: string | null; count: number; days?: number; isNew?: boolean; empty?: boolean };
  upcomingTotal?: number; // ile w ogóle; `upcoming` ma najbliższe 30
  upcoming: { id: string; when: string; title: string; kind: 'event' | 'deadline' | 'bill'; color: string; minutes?: number; amount?: number; fx?: { amount: number; currency: string }; steps?: string; urgent?: boolean }[];
  onOpen: (what: string, id?: string) => void; // otwiera bottom sheet
};


/** 187420 → "187 420" (bez Intl — Hermes na Androidzie). */
// Termin zadania mówi to sam: „do pt.”, „do jutra” (2026-12-29) — plakietka TERMIN zabierała pół tytułu.
const byWhen = (w: string) => {
  if (/^(Zaległe|Trwa)/.test(w)) return w;
  return isEn ? `by ${w.replace(/^Dziś/, 'today').replace(/^Jutro/, 'tomorrow')}` : `do ${w.replace(/^Dziś/, 'dziś').replace(/^Jutro/, 'jutra')}`;
};
// Bez „0 pilne”: liczba tylko, gdy coś znaczy.
const upcomingInfo = (urgent: number, all: number) => [urgent ? `${urgent} pilne` : '', all ? `${all} razem` : ''].filter(Boolean).join(' · ');
function fmtInt(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
}
/** spalanie l/100 km: "6,4" albo "—" */
function fmtL(v: number | null): string {
  return v == null || !Number.isFinite(v) ? '—' : v.toFixed(1).replace('.', ',');
}

// KIEDY (konkretna pora, nie odstęp) — pod dużym odliczaniem (2026-11-11), więc
// "za 3h" dublowałoby liczbę wyżej: "dziś 18:00" / "jutro 07:00" / "śr. 08:00" /
// "25 lis 08:00" (dalej niż tydzień).
function whenAt(start: Date, now: Date): string {
  const hhmm = start.toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' });
  const diffDay = Math.round((new Date(start).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000);
  if (diffDay <= 0) return `dziś ${hhmm}`;
  if (diffDay === 1) return `jutro ${hhmm}`;
  if (diffDay < 7) return `${start.toLocaleDateString(DATE_LOCALE, { weekday: 'short' })} ${hhmm}`;
  return `${start.toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' })} ${hhmm}`;
}

export function DashboardScreen(d: DashData) {
  const now = new Date();
  const isHl = useIsHighlightTag();
  const order = useDashboardLayoutStore((st) => st.order);
  const hidden = useDashboardLayoutStore((st) => st.hidden);
  // Nazwa auta tylko, gdy kafel jest szeroki — na wąskim telefonie nachodziła na przebieg (2026-11-29).
  const winW = useWindowDimensions().width;
  const wideCar = winW >= 400, tinyCar = winW < 345; // 320 px: podpisy w rogach nachodziły na siebie
  const mods = useModulesStore((st) => st.on);
  // Moduły (2026-12-12): wyłączony „Czas z telefonem” chowa cały rząd; auto/zegarek — tylko swój kafel.
  // Kafle bez danych (2026-12-31, „żeby nie było pusto”): auto, wzorce, czas z telefonem i odliczanie pojawiają się dopiero, gdy
  // mają co pokazać. Dojście do nich zostaje: Finanse → Pojazdy, szczegóły wydarzenia → odliczanie, Przewodnik.
  const freshCar = !!d.car && !d.car.alt && d.car.odometer == null && d.car.cons == null && d.car.kmMonth == null;
  const carOn = mods.vehicles !== false && !!d.car, watchOn = mods.watch !== false;
  const insOn = mods.insights !== false && !d.insight.empty;
  const shown = visibleSections(order, hidden).filter((id) => !(id === 'screen' && (mods.screenTime === false || d.screen.never)) && !(id === 'note' && !carOn && !d.countdown));
  // 2026-11-08, user: "kafelek ten biały w prawym gornym musi pokazywać tag
  // tez" — `splitTag` już wyciągał tag ([UR]/[PUR] itp. prefiks tytułu), ale
  // kafelek renderował TYLKO `.title`, tag po prostu znikał bez śladu.
  const { tag: nextTag, title: nextTitle } = d.next ? splitTag(d.next.title) : { tag: undefined, title: '' };
  const nextCountdownParts = d.next ? countdownParts(d.next.start, now) : null;
  // W trakcie (2026-12-09, user: „da się w trakcie pokazać, ile zostało na białym kafelku?”): duża liczba = ile do
  // końca, pod nią „do 14:30”, na dole pasek postępu. Bez końca (event punktowy) dalej „teraz”.
  const nextEnd = d.next?.end && d.next.end.getTime() > d.next.start.getTime() ? d.next.end : null;
  const during = !!(d.next && nextEnd && now >= d.next.start && now < nextEnd);
  const leftMin = during ? Math.max(1, Math.ceil((nextEnd!.getTime() - now.getTime()) / 60000)) : 0;
  const nextProgress = during ? (now.getTime() - d.next!.start.getTime()) / (nextEnd!.getTime() - d.next!.start.getTime()) : 0;
  const nextCountdown = during
    ? (leftMin >= 60 ? `${Math.floor(leftMin / 60)} h ${leftMin % 60} min` : `${leftMin} min`)
    : nextCountdownParts ? (nextCountdownParts.past ? 'teraz' : formatCountdown(nextCountdownParts)) : '';

  // Zwierzak motywu stoi obok tytułu, nie pod nim (utils/petRoom.ts).
  const [footW, setFootW] = useState(0);
  const petPx = PET_COLS && d.next ? petSize(nextTitle, footW - (during ? 40 : 0), PET_COLS, PixelRatio.getFontScale()) : 0;

  // Rzędy jako sekcje (2026-11-14): kolejność i ukrywanie z Ustawień → Ogólne →
  // Układ Dashboardu (store/dashboardLayoutStore.ts, utils/dashboardLayout.ts).
  const sections: Record<DashSection, React.ReactNode> = {
    top: <>
          {/* 2026-11-09, user: "wywalimy streaki... kafelek NOW... x2 szerszy a na
              drugiej połowie... zostaw pusty" — kafle Woda/Słodycze/Trening
              usunięte stąd (odhaczanie nawyków przeniesione do Daily, patrz
              `app/(tabs)/daily.tsx`'s rząd "Nawyki" — appka nie traci realnej
              funkcji, tylko miejsce). Lewa połowa: BYŁA świadomie pusta, teraz
              (ten sam dzień, user zmienił zdanie na zrzucie) pokazuje "Najbliższa
              wymiana" z Pojazdów — patrz `nextMaintenance` w `DashData` wyżej.
              Tap → ekran Wymiany (2026-11-15). */}
          <Row>
            {insOn && <Tile span={2} style={st.insTile} onPress={() => d.onOpen('insights')} accessibilityLabel="Twoje wzorce">
              <View style={st.insHead}>
                <Waypoints size={12} color={d.insight.text ? INS_TONE[d.insight.tone] : C.dim} />
                <Text style={[T.cap, { flex: 1 }]} numberOfLines={1}>Wzorce</Text>
                {d.insight.isNew ? <View style={st.insNew}><Text style={st.insNewTxt}>nowy</Text></View> : null}
                {d.insight.count > 0 ? <Text style={T.capR}>{d.insight.count} ›</Text> : null}
              </View>
              {d.insight.text ? (
                <>
                  <Text style={st.insText} numberOfLines={3}>{d.insight.text}</Text>
                  <Text style={[st.insFoot, { color: INS_TONE[d.insight.tone] }]} numberOfLines={1}>{d.insight.strength}</Text>
                </>
              ) : (
                <>
                  <Text style={[T.small, { marginTop: 6 }]} numberOfLines={3}>{(d.insight.days ?? 0) >= 14 ? 'Na razie brak pewnych wzorców' : 'Zbieram dane — wzorce po 2–3 tyg.'}</Text>
                  {d.insight.days ? <Text style={st.insFoot} numberOfLines={1}>{d.insight.days} dni danych</Text> : null}
                </>
              )}
            </Tile>}
            <Tile spot="dash-next" span={insOn ? 2 : 4} hot={!!d.next && !during} center={!d.next} style={d.next ? st.nextTile : undefined} onPress={() => d.onOpen(!d.next && d.calLink ? 'calLink' : 'next')}>
              {d.next ? (
                <>
                  {/* Trwający event = delikatna zielona poświata (2026-12-17, user: "soft green gradient
                      do kafelka podczas aktualnego eventu"), od lewego dołu, pod paskiem postępu. */}
                  {during && (
                    <LinearGradient
                      colors={[C.live + (isLight ? '2E' : '33'), C.live + '00']}
                      start={{ x: 0, y: 1 }}
                      end={{ x: 0.85, y: 0.15 }}
                      style={StyleSheet.absoluteFill}
                      pointerEvents="none"
                    />
                  )}
                  {during && <ProgressBorder progress={nextProgress} />}
                  {/* Układ jak kafel snu (2026-11-11, user: "zróbmy go w taki
                      sposób jak jest sen zrobiony, że na górze będzie ilość
                      godzin, dni, w jakim czasie się pojawia ten event i pod nim
                      będzie ten napis jutro 07... tam gdzie jest pasek we śnie
                      damy ten event... a tag nadal po prawej, tam gdzie ikonka
                      księżyca") — duże odliczanie (`formatCountdown`, to samo co
                      kafel "Odliczanie"), pod nim kiedy, na dole tytuł; tag w
                      prawym górnym rogu jak księżyc. */}
                  {nextTag ? (
                    <View style={st.nextTagCorner}>
                      <Tag label={nextTag} kind={isHl(nextTag) ? 'ur' : 'default'} max={72} />
                    </View>
                  ) : null}
                  <View>
                    <FitText style={[T.num, st.nextNum, { marginRight: nextTag ? Math.min(80, 14 + 7 * nextTag.length) : 0 }, during && { color: C.hi }]} numberOfLines={1} minimumFontScale={0.4}>{nextCountdown}</FitText>
                    <Text style={[T.unit, st.nextWhen, during && { color: C.mut }]} numberOfLines={1}>
                      {during ? `● trwa · do ${nextEnd!.toDateString() !== now.toDateString() && nextEnd!.getTime() - now.getTime() > 86400000 ? `${nextEnd!.getDate()}.${String(nextEnd!.getMonth() + 1).padStart(2, '0')} ` : ''}${nextEnd!.toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' })}` : whenAt(d.next.start, now)}
                    </Text>
                  </View>
                  <View style={st.nextFoot} onLayout={PET_COLS ? (e) => setFootW(Math.round(e.nativeEvent.layout.width)) : undefined}>
                    <Text style={[st.nextTitle, during && { color: C.hi }, { flex: 1 }]} numberOfLines={2} ellipsizeMode="tail">{nextTitle}</Text>
                    {petPx ? <View style={{ width: PET_COLS * petPx, height: 1 }} pointerEvents="none"><View style={st.pet}><Pet px={petPx} /></View></View> : null}
                    {during && <Text style={st.nextPct}>{Math.round(Math.min(1, nextProgress) * 100)}%</Text>}
                  </View>
                </>
              ) : (
                <>
                  <Text style={[T.unit, { color: C.mut }]}>{d.calLink ? 'stuknij, by połączyć' : 'nic w planie'}</Text>
                  <Text style={T.lab} numberOfLines={1}>{d.calLink ? 'Kalendarz Google' : 'Kalendarz'}</Text>
                </>
              )}
            </Tile>
          </Row>
    </>,
    factWeather: <>
          <Row h={96}>
            {/* Baterie telefonu i zegarka; stuknięcie = świeży odczyt z zegarka. */}
            <Tile span={2} onPress={() => d.onOpen('battery')} accessibilityLabel="Baterie urządzeń" style={[st.batTile, Platform.OS === 'web' && { gap: 2 }]}>
              {/* Same ikony + pasek + % (2026-11-17, user: "bez nazw; czy się ładuje; poniżej 25%
                  na czerwono, żebym nie wyszedł rano z rozładowanym zegarkiem"). */}
              {Platform.OS === 'web' && <BatteryRow icon="laptop" b={d.batteries.phone} lowPct={d.batteries.lowPct} />}
              <BatteryRow icon="phone" b={Platform.OS === 'web' ? d.batteries.remotePhone ?? null : d.batteries.phone} lowPct={d.batteries.lowPct}
                at={Platform.OS === 'web' ? d.batteries.remotePhone?.t : undefined} />
              {/* Zegarek bez danych (nigdy nie wysłał albo > 7 dni) = bez paska (2026-12-21, user: „ukryte, jak nie ma danych”). */}
              {watchOn && d.batteries.watch && Date.now() - d.batteries.watch.t < WATCH_STALE_MS && <BatteryRow icon="watch" b={d.batteries.watch} lowPct={d.batteries.lowPct} at={d.batteries.watch?.t} />}
            </Tile>
            <Tile span={2} onPress={() => d.onOpen('weather')} accessibilityLabel={d.weather ? `Pogoda: ${d.weather.label}, odczuwalna ${d.weather.feels}, termometr ${d.weather.temp}` : 'Pogoda'} style={[{ justifyContent: 'flex-end', overflow: 'hidden' }, d.weather && st.wxGlassEdge]}>
              {d.weather ? (
                <>
                  {/* Scena pixel-art + "szkło" (2026-11-23, user: "bardziej wizualny, ale minimalistyczny —
                      widać, że pada / wieje / słońce; pixel art, animacja, glassmorphism, bez lagów"):
                      odcień nieba u góry, animowana scena (components/weather/WeatherScene.tsx), dół
                      przyciemniony pod tekst, jasna krawędź kafla. Bez prawdziwego blur (laguje na Androidzie). */}
                  <LinearGradient
                    colors={[SKY[d.weather.scene] + '40', SKY[d.weather.scene] + '0D']}
                    start={{ x: 0.7, y: 0 }}
                    end={{ x: 0.3, y: 1 }}
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                  />
                  <WeatherScene scene={d.weather.scene} wind={d.weather.wind} intensity={d.weather.intensity} />
                  <LinearGradient
                    // jasny motyw (2026-12-13): dół rozjaśniony pod ciemny tekst zamiast przyciemniony
                    colors={isLight ? ['rgba(255,255,255,0)', 'rgba(255,255,255,0.88)'] : ['transparent', 'rgba(8,8,8,0.8)']}
                    start={{ x: 0, y: isLight ? 0.38 : 0.26 }}
                    end={{ x: 0, y: 1 }}
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                  />
                  {/* Duża = odczuwalna (2026-11-26, user: "bardziej interesuje mnie odczuwalna — wiatr,
                      wilgotność, temperatura; mniejsza ta z termometru"): obok mała z ikoną termometru. */}
                  <View>
                    <View style={st.wxTempRow}>
                      <Text style={T.num} numberOfLines={1}>{d.weather.feels}</Text>
                    </View>
                    <View style={st.wxFeels}>
                      <FitText style={[T.unit, { marginTop: 0, flexShrink: 1 }]} minimumFontScale={0.75}>odczuwalna</FitText>
                      <View style={st.wxThermo}>
                        <Thermometer size={11} color={C.mut} />
                        <Text style={T.small} numberOfLines={1}>{d.weather.temp}</Text>
                      </View>
                    </View>
                  </View>
                  <View style={st.wxFoot}>
                    <FitText style={[T.small, { flex: 1 }]} minimumFontScale={0.75}>{d.weather.rain}</FitText>
                    {d.weather.aqi && (
                      <View style={st.wxAqi}>
                        <View style={[st.wxDot, { backgroundColor: d.weather.aqi.color }]} />
                        <Text style={T.small}>{d.weather.aqi.value}</Text>
                      </View>
                    )}
                  </View>
                </>
              ) : (
                <>
                  <MapPin size={12} color={C.dim} style={st.icoR} />
                  <Text style={[T.num, { color: C.dim }]}>--°</Text>
                  <Text style={T.small} numberOfLines={2}>{d.weatherHint}</Text>
                </>
              )}
            </Tile>
          </Row>
    </>,
    food: <>
          {/* 2026-11-09, user: "Jedzenie PLN/dzień... dziwnie to wygląda... usunąć
              całkiem" — #JedzeniePerMiesiąc dostaje cały rząd (span 4 zamiast 3),
              `foodPerDay`/`onOpen('foodDay')` USUNIĘTE z `DashData` (poniżej) —
              `onOpen('foodMonth')` już otwiera dokładnie ten sam `WydatkiModal`
              ('food' tab), więc nic się nie traci. */}
          <Row>
            <Tile span={4} onPress={() => d.onOpen('foodMonth')}>
              <Cap l="#JedzeniePerMiesiąc" r="PLN" />
              <Bars showValues height={36} values={d.foodMonths.map((m) => m.value)} labels={d.foodMonths.map((m) => m.label)} />
            </Tile>
          </Row>
    </>,
    screen: <>
          {/* Czas z telefonem (2026-11-22, user: "zamiast #JedzeniePerMiesiąc statystyki użycia
              innych aplikacji, ilość włączeń telefonu… po otwarciu więcej szczegółów"). Lewa
              strona: dziś + odblokowania + porównanie; prawa: tydzień; dół: 3 najczęstsze appki. */}
          <Row>
            <Tile span={4} onPress={() => d.onOpen('screen')} accessibilityLabel="Czas z telefonem">
              <ScreenTileBody sc={d.screen} />
            </Tile>
          </Row>
    </>,
    note: <>
          {/* Bez auta odliczanie to niski, szeroki pasek zamiast wielkiego, prawie pustego kafla (2026-12-31). */}
          <Row flex={carOn ? 1 : undefined}>
            {carOn && <Tile span={d.countdown ? 3 : 4} onPress={() => { if (!carRecentlyDragged()) d.onOpen('car'); }} style={{ overflow: 'hidden' }} accessibilityLabel={d.car ? `Auto ${d.car.name}` : 'Auto — dodaj w Pojazdach'}>
              {/* Grafitowa Octavia w pixel-arcie (components/vehicles/CarSpin.tsx: przeciągnij = obrót, stuknij =
                  Pojazdy), dane w rogach (2026-11-29, user: "informacje w każdym rogu"): lewy górny przebieg,
                  prawy górny spalanie średnio, lewy dolny km w tym miesiącu, prawy dolny spalanie w tym miesiącu. */}
              {/* Czcionka bez powiększania z ustawień telefonu: teksty w rogach wjeżdżały pod kontrolki (2026-12-30). */}
              <TextScaleCtx.Provider value={1}>
              <View style={st.carStage}>
                <CarSpin onTap={() => d.onOpen('car')} paint={d.car?.paint} gloss={d.car?.gloss} look={d.car?.look} />
              </View>
              {(wideCar || !d.car || freshCar) && <Text style={st.carName} numberOfLines={1}>{d.car?.name ?? 'Auto'}</Text>}
              {d.car?.alt ? (
                <>
                  {/* Rower/hulajnoga (2026-12-13): zamiast przebiegu i spalania — łańcuch, części, wydatki. */}
                  {d.car.alt.slice(0, 4).map((c, i) => (
                    <View key={i} style={[st.carCorner, [st.carTL, st.carTR, st.carBL, st.carBR][i]]} pointerEvents="none">
                      <Text style={[st.carBig, i % 2 === 1 && st.carRight]} numberOfLines={1}>{c.v}<Text style={st.carUnit}> {c.u}</Text></Text>
                      <Text style={[T.unit, i % 2 === 1 && st.carRight]} numberOfLines={1}>{c.l}</Text>
                    </View>
                  ))}
                  <View style={st.lampsL} pointerEvents="none" accessibilityLabel={d.car.lampsText}>
                    <CarLamps lamps={d.car.lamps} />
                  </View>
                </>
              ) : d.car ? (
                <>
                  {/* Świeże auto bez licznika i tankowań (2026-12-31): jedna podpowiedź zamiast czterech kresek. */}
                  {freshCar ? (
                    <Text style={[T.small, st.carEmpty]} pointerEvents="none">Wpisz licznik albo tankowanie, a pokażę przebieg i spalanie</Text>
                  ) : (<>
                  <View style={[st.carCorner, st.carTL]} pointerEvents="none">
                    <Text style={st.carBig} numberOfLines={1}>{d.car.odometer != null ? fmtInt(d.car.odometer) : '—'}<Text style={st.carUnit}> km</Text></Text>
                    <Text style={T.unit} numberOfLines={1}>przebieg</Text>
                  </View>
                  <View style={[st.carCorner, st.carTR]} pointerEvents="none">
                    <Text style={[st.carBig, st.carRight]} numberOfLines={1}>{fmtL(d.car.cons)}<Text style={st.carUnit}> l/100</Text></Text>
                    <Text style={[T.unit, st.carRight]} numberOfLines={1}>średnio</Text>
                  </View>
                  <View style={[st.carCorner, st.carBL]} pointerEvents="none">
                    <Text style={st.carBig} numberOfLines={1}>{d.car.kmMonth != null ? `+${fmtInt(d.car.kmMonth)}` : '—'}<Text style={st.carUnit}> km</Text></Text>
                    <Text style={T.unit} numberOfLines={1}>{tinyCar ? 'miesiąc' : 'w tym miesiącu'}</Text>
                  </View>
                  <View style={[st.carCorner, st.carBR]} pointerEvents="none">
                    <Text style={[st.carBig, st.carRight]} numberOfLines={1}>{fmtL(d.car.consMonth)}<Text style={st.carUnit}> l/100</Text></Text>
                    <Text style={[T.unit, st.carRight]} numberOfLines={1}>{tinyCar ? 'teraz' : 'ten miesiąc'}</Text>
                  </View>
                  </>)}
                  {/* Lewa krawędź: kontrolki jak na desce (2026-11-29, user: "zamiast napisu świecą się kontrolki
                      oleju, warsztatu…"); prawa krawędź między spalaniami: tankowanie wprost do formularza. */}
                  <View style={st.lampsL} pointerEvents="none" accessibilityLabel={d.car.lampsText}>
                    <CarLamps lamps={d.car.lamps} />
                  </View>
                  {d.car.hasFuel !== false && (
                    <Pressable style={({ pressed }) => [st.fuelBtn, pressed && st.fuelBtnOn]} onPress={() => { haptic.tap(); d.onOpen('fuel'); }} hitSlop={8} accessibilityLabel="Zatankuj">
                      <Fuel size={15} color={C.hi} />
                    </Pressable>
                  )}
                </>
              ) : (
                <Text style={[T.small, st.carEmpty]} pointerEvents="none">Dodaj auto w Pojazdach — tu będzie przebieg i spalanie</Text>
              )}
              </TextScaleCtx.Provider>
            </Tile>}
            {d.countdown && <Tile span={carOn ? 1 : 4} onPress={() => d.onOpen('countdown')} style={{ paddingHorizontal: 10 }}>
              {carOn ? <CountdownBody c={d.countdown} /> : <CountdownWide c={d.countdown} />}
            </Tile>}
          </Row>
    </>,
    upcoming: <>
          <Row flex={1.3}>
            <Tile span={4} spot="dash-upcoming">
              <Cap l="Najbliższe eventy" r={upcomingInfo(d.upcoming.filter((x) => x.urgent).length, d.upcomingTotal ?? d.upcoming.length)} />
              <FitList
                data={d.upcoming}
                scroll
                minRowH={38}
                maxRowH={48}
                emptyText="Dodaj pierwsze zadanie"
                onEmptyPress={() => d.onOpen('add-task')}
                emptyAlt={{ text: 'Zobacz, co umie appka', onPress: () => d.onOpen('guide') }}
                renderItem={(x) => {
                  const { tag, title } = splitTag(x.title);
                  // Czytelnie (2026-12-12, user: „za dużo kresek i kolorów”): biel, kolor tylko w prefiksie (kolor
                  // wydarzenia), czerwony tylko dla pilnych (pasek + TERMIN/MIN). Bez ikonek rodzaju.
                  const urgent = !!x.urgent;
                  return (
                    <Item onPress={() => d.onOpen(x.kind, x.id)} accent={urgent ? C.warn : undefined}>
                      <View style={{ width: 78 }}><FitText style={[st.when, urgent && { color: C.warnTxt }]} minimumFontScale={0.75}>{x.kind === 'deadline' ? byWhen(x.when) : x.when}</FitText></View>
                      {tag ? <Tag label={tag} kind={isHl(tag) ? 'ur' : 'default'} color={isHl(tag) ? undefined : x.color} max={72} /> : null}
                      <Text style={[T.row, { flex: 1 }, urgent && { color: C.hi, fontFamily: F.xb }]} numberOfLines={2}>{title}</Text>
                      {x.minutes != null && x.minutes < 60 ? <Tag label={`${x.minutes} MIN`} kind="warn" /> : null}
                      {x.steps ? <Tag label={x.steps} /> : null}
                      {x.kind === 'bill' && x.amount != null ? (x.fx ? <Price amount={-x.amount} fx={x.fx} /> : <Text style={st.billAmt}>{zl(x.amount)}</Text>) : null}
                    </Item>
                  );
                }}
              />
            </Tile>
          </Row>
    </>,
  };

  return (
    <Screen>
      {shown.map((id) => <Fragment key={id}>{sections[id]}</Fragment>)}
    </Screen>
  );
}

const START = SKIN === 'galaxy' ? '#8A8A8A' : SKIN ? '#FFFFFF' : isLight ? '#7FD6A0' : '#E3FCEC'; // start paska: krótka kreska jaśniejsza niż linia (C.ok)
/** Ramka kafla jako pasek postępu: zielona linia biegnie zgodnie z zegarem od jaśniejszej kreski w lewym górnym rogu.
 *  Własna ścieżka, nie Rect (2026-12-31): Android zaczyna Rect z rogami od lewego dołu, więc start wyglądał na losowy. */
function ProgressBorder({ progress }: { progress: number }) {
  const [size, setSize] = React.useState<{ w: number; h: number } | null>(null);
  const sw = 2.5, i = sw / 2;
  const r = R.tile - i;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size && (() => {
        const w = size.w - sw, h = size.h - sw;
        const len = 2 * (w + h - 4 * r) + 2 * Math.PI * r;
        const p = Math.max(0, Math.min(1, progress));
        const x0 = i + r, x1 = i + w - r, y0 = i + r, y1 = i + h - r, a = `A${r} ${r} 0 0 1`;
        const d = `M${x0} ${i}H${x1}${a} ${i + w} ${y0}V${y1}${a} ${x1} ${i + h}H${x0}${a} ${i} ${y1}V${y0}${a} ${x0} ${i}`;
        return (
          <Svg width={size.w} height={size.h}>
            <Path d={d} fill="none" stroke={C.line} strokeWidth={sw} />
            {p > 0 && <Path d={d} fill="none" stroke={C.live} strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${len * p} ${len}`} />}
            <Path d={`M${x0} ${i}h7`} fill="none" stroke={START} strokeWidth={sw} strokeLinecap="round" />
          </Svg>
        );
      })()}
    </View>
  );
}

const WARM = isLight ? '#AD4A08' : '#FB923C'; // pomarańcz czytelny na białym kaflu
const INS_TONE = { good: C.ok, bad: WARM, neutral: C.txt };
const WD_LETTER = isEn ? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] : ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
function ScreenTileBody({ sc }: { sc: DashData['screen'] }) {
  if (sc.state !== 'ok') {
    const msg = sc.state === 'noAccess' ? 'Stuknij i zezwól na dostęp do danych o użyciu'
      : sc.state === 'noModule' ? 'Wymaga nowego APK — wtedy policzy czas w appkach i odblokowania'
      : Platform.OS === 'web' ? 'Dane przyjdą z telefonu (Sapp2 z dostępem do danych o użyciu)' : 'Zbieram dane…';
    return (
      <>
        <Cap l="Czas z telefonem" />
        <View style={st.scEmpty}>
          <Smartphone size={18} color={C.dim} />
          <Text style={[T.small, { flex: 1 }]} numberOfLines={2}>{msg}</Text>
        </View>
      </>
    );
  }
  const big = fmtShort(sc.total);
  const vs = sc.vsPct;
  const today = new Date().getDay();
  return (
    <>
      <Cap l={Platform.OS === 'web' ? 'Telefon dziś' : 'Czas z telefonem dziś'} r={sc.remoteAt ? `z telefonu ${new Date(sc.remoteAt).toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' })}` : sc.first ? `od ${sc.first}` : undefined} />
      <View style={st.scMain}>
        <View style={st.scLeft}>
          <View style={st.scBigRow}>
            <Text style={T.num} numberOfLines={1}>{big.big}</Text>
            <Text style={[T.unit, st.scUnit]}>{big.unit}</Text>
          </View>
          <View style={st.scMeta}>
            <LockOpen size={10} color={C.mut} />
            <FitText style={[T.small, { flexShrink: 1 }]} minimumFontScale={0.75}>{sc.unlocks} odblok.</FitText>
            {vs != null && Math.abs(vs) >= 5 ? (
              <Text style={[T.small, { flexShrink: 0, color: vs > 10 ? WARM : vs < -10 ? C.ok : C.mut }]} numberOfLines={1}>
                {vs > 0 ? '▲' : '▼'} {Math.abs(vs)}%
              </Text>
            ) : null}
          </View>
        </View>
        <View style={st.scWeek}>
          <Bars height={30} values={sc.week.map((w) => w.value)} labels={sc.week.map((_, i) => WD_LETTER[(today - 6 + i + 7) % 7])} />
        </View>
      </View>
      {sc.top.length > 0 && (
        <View style={st.scApps}>
          {sc.top.map((a) => (
            <View key={a.p} style={st.scApp} accessible accessibilityLabel={`${a.l}, ${fmtDur(a.m)}`}>
              {a.icon ? <Image source={{ uri: a.icon }} style={st.scIcon} /> : <View style={[st.scIcon, st.scInitial, { backgroundColor: a.color + '55' }]}><Text style={st.scInitialT} allowFontScaling={false}>{(a.l || a.p).slice(0, 1).toUpperCase()}</Text></View>}
              {/* bez nazwy: ucinała się do „Inst…” (2026-12-26); zanim dojdzie ikona, pierwsza litera, pełne nazwy po stuknięciu */}
              <Text style={[T.small, st.scAppT]} numberOfLines={1}>{fmtDur(a.m).replace(' min', 'm').replace(' h', 'h')}</Text>
            </View>
          ))}
        </View>
      )}
    </>
  );
}

const BAT_TONE = { charge: isLight ? '#14713A' : '#4ADE80', low: isLight ? '#C81E1E' : '#F87171', mid: isLight ? '#EA6A0C' : '#FB923C', ok: C.txt };
const BAT_RED_PCT = 25; // czerwień na kaflu najpóźniej od 25% (próg powiadomienia może być niższy)
const WATCH_STALE_MS = 7 * 24 * 3600000;

function BatteryRow({ icon, b, lowPct, at }: { icon: 'phone' | 'watch' | 'laptop'; b: { level: number; charging: boolean } | null; lowPct: number; at?: number }) {
  const Icon = icon === 'phone' ? Smartphone : icon === 'laptop' ? Laptop : Watch;
  const kind = b ? batteryTone(b.level, b.charging, Math.max(lowPct, BAT_RED_PCT)) : null;
  const tone = kind ? BAT_TONE[kind] : C.dim;
  const low = kind === 'low';
  // odczyt starszy niż godzina — mały dopisek; na komputerze zawsze (dane z telefonu, user: "z datą zaczytania")
  const stale = at != null && (Platform.OS === 'web' || Date.now() - at > 60 * 60000);
  return (
    <View style={[st.batRow, low && st.batRowLow]} accessibilityLabel={`${tr(icon === 'phone' ? 'Telefon' : icon === 'watch' ? 'Zegarek' : 'Komputer')} ${b ? `${b.level}%` : tr('brak danych')}${b?.charging ? `, ${tr('ładuje się')}` : ''}`}>
      <Icon size={15} color={low ? BAT_TONE.low : b ? C.txt : C.dim} />
      <View style={st.batTrack}>
        {b ? <View style={[st.batFill, { width: `${Math.max(3, b.level)}%`, backgroundColor: tone }]} /> : null}
      </View>
      <View style={st.batRight}>
        {b?.charging ? <Zap size={11} color={BAT_TONE.charge} fill={BAT_TONE.charge} /> : null}
        <Text style={[st.batPct, { color: b ? tone : C.dim }]}>{b ? `${b.level}%` : '—'}</Text>
        {stale ? <Text style={st.batAge}>{ageLabel(at!).replace(' temu', '')}</Text> : null}
      </View>
    </View>
  );
}

// Ikona warunków (nazwa z utils/weather.ts's weatherCodeInfo → komponent lucide).
// Odliczanie (2026-11-22, user: "kafel wysoki, nie wykorzystujemy tego, wszystko zbite na
// środku"): pionowo — nagłówek u góry, OGROMNA liczba (dni → godziny → minuty) z jednostką,
// pod nią reszta (np. "11 h"), data i godzina eventu; na dole tag-pigułka + tytuł.
/** Szerokie odliczanie: liczba po lewej, wydarzenie obok. */
function CountdownWide({ c }: { c: NonNullable<DashData['countdown']> }) {
  const accent = c.color || C.txt;
  return (
    <View style={st.cdWide}>
      <FitText style={[T.num, st.cdWideNum, c.phase === 'after' && { color: C.mut }]} minimumFontScale={0.6}>{c.text}</FitText>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={T.rowHi} numberOfLines={2}>{c.eventTitle}</Text>
        <Text style={T.small} numberOfLines={1}>{c.when}</Text>
      </View>
      {!!c.tag && <View style={[st.cdTag, { backgroundColor: accent + '33', marginBottom: 0 }]}><Text style={[st.cdTagTxt, { color: /^#[0-9a-f]{6}$/i.test(accent) ? tagInk(accent) : accent }]} numberOfLines={1}>{c.tag}</Text></View>}
    </View>
  );
}

function CountdownBody({ c }: { c: NonNullable<DashData['countdown']> }) {
  const p = c.parts;
  const after = c.phase === 'after';
  const [big, unit, rest] = !p ? [c.text, '', '']
    : after ? [c.ago?.big ?? c.text, c.ago?.unit ?? '', '']
    : c.phase === 'during' || p.past ? ['teraz', 'jeszcze', p.days > 0 ? `${p.days} ${p.days === 1 ? 'dzień' : 'dni'}` : p.hours > 0 ? `${p.hours} h ${p.minutes} min` : `${p.minutes} min`]
    : p.days > 0 ? [String(p.days), p.days === 1 ? 'dzień' : 'dni', `${p.hours} h`]
    : p.hours > 0 ? [String(p.hours), 'godz.', ''] // minuty widać w godzinie wydarzenia niżej; "godz. 16 min" nie mieściło się na wąskim kaflu
    : [String(p.minutes), 'min', ''];
  const accent = c.color || C.txt;
  const [whenDay, whenTime] = (c.when ?? '').split(' · ');
  // Tytuł dostaje tyle linijek, ile zmieści się POD pigułką (2026-11-29, user: "uciął pill PABC" — nadmiar
  // tytułu był przycinany od góry razem z pigułką).
  const [footH, setFootH] = React.useState(0);
  // Niski kafel (telefon 360 px, 2026-12-26): mniejsza liczba i bez pigułki — inaczej nie było widać, do czego odlicza.
  const [boxH, setBoxH] = React.useState(0);
  const low = boxH > 0 && boxH < 150;
  const tag = low && boxH < 130 ? null : c.tag;
  const reserved = (tag ? 22 : 0) + (after ? 28 : 0);
  const titleLines = footH > 0 ? Math.max(1, Math.min(after ? 2 : 6, Math.floor((footH - reserved) / 14))) : (after ? 2 : 4);
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setBoxH(Math.round(e.nativeEvent.layout.height))}>
      <FitText style={[T.num, st.cdBig, low && st.cdBigLow, after && st.cdBigPast]} numberOfLines={1} minimumFontScale={0.5}>{big}</FitText>
      {/* "godz. 16 min" na wąskim kaflu się zmniejsza zamiast "godz. …" (2026-11-29) */}
      {!!unit && (after
        ? <Text style={st.cdUnit} numberOfLines={2}>{unit}</Text>
        : <FitText style={st.cdUnit} numberOfLines={1} minimumFontScale={0.55}>{unit}{rest ? <Text style={st.cdRest}> {rest}</Text> : null}</FitText>)}
      {/* niski kafel: jedna linia, bez dnia tygodnia, dopasowana — inaczej ucinało godzinę */}
      {!!whenDay && (low && whenTime && !after
        ? <FitText style={st.cdWhen} numberOfLines={1} minimumFontScale={0.7}>{whenDay.replace(/^\S+ (?=\d)/, '')}<Text style={st.cdTime}> {whenTime}</Text></FitText>
        : <Text style={st.cdWhen} numberOfLines={low ? 1 : 2}>{whenDay}{whenTime && !after ? <Text style={st.cdTime}>{'\n'}{whenTime}</Text> : null}</Text>)}
      {/* tytuł wypełnia resztę wysokości (tyle linijek, ile się zmieści) */}
      <View style={st.cdFoot} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (Math.abs(h - footH) > 1) setFootH(h); }}>
        {!!tag && (
          <View style={[st.cdTag, { backgroundColor: accent + '33' }]}>
            <Text style={[st.cdTagTxt, { color: /^#[0-9a-f]{6}$/i.test(accent) ? tagInk(accent) : accent }]} numberOfLines={1}>{tag}</Text>
          </View>
        )}
        <Text style={[st.cdTitle, after && st.cdTitlePast]} numberOfLines={titleLines}>{c.eventTitle}</Text>
        {after && <Text style={st.cdHint} numberOfLines={2}>Stuknij, by zmienić</Text>}
      </View>
    </View>
  );
}


const st = StyleSheet.create({
  cdWide: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 6 },
  cdWideNum: { flexShrink: 1, maxWidth: '45%', color: C.hi },
  cdBig: { fontSize: 46, lineHeight: 50, letterSpacing: -1.5, color: C.hi },
  cdBigLow: { fontSize: 34, lineHeight: 37 },
  cdBigPast: { color: C.mut, fontSize: 34, lineHeight: 38 },
  cdTitlePast: { color: C.mut },
  cdHint: { fontSize: 12, lineHeight: 14, fontFamily: F.b, color: C.mut },
  cdUnit: { fontSize: 13, fontFamily: F.xb, color: C.txt, marginTop: -2 },
  cdRest: { fontFamily: F.b, color: C.mut }, // bez własnego rozmiaru — skaluje się z jednostką (FitText)
  cdWhen: { fontSize: 12, lineHeight: 14, fontFamily: F.b, color: C.mut, marginTop: 6 },
  cdTime: { fontFamily: F.xb, color: C.txt },
  cdFoot: { flex: 1, minHeight: 0, justifyContent: 'flex-end', overflow: 'hidden', gap: 4, marginTop: 6 },
  cdTag: { alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  cdTagTxt: { fontSize: 11, fontFamily: F.xb, letterSpacing: 0.3 },
  cdTitle: { fontSize: 12, lineHeight: 14, fontFamily: F.b, color: C.txt },
  batTile: { justifyContent: 'center', gap: 6, paddingVertical: 8 },
  batRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6, paddingVertical: 4, marginHorizontal: -6, borderRadius: 8 },
  batRowLow: { backgroundColor: 'rgba(239,68,68,0.16)' },
  batRight: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3, minWidth: 44 },
  batPct: { fontFamily: F.xb, fontSize: 13, fontVariant: ['tabular-nums'] },
  batAge: { fontFamily: F.b, fontSize: 11, color: C.mut },
  batTrack: { flex: 1, height: 7, borderRadius: 4, backgroundColor: C.in2, overflow: 'hidden' },
  batFill: { height: '100%', borderRadius: 4 },
  wxFoot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  wxTempRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  wxThermo: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  wxFeels: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wxGlassEdge: { borderWidth: 1, borderColor: C.line },
  wxAqi: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  wxDot: { width: 7, height: 7, borderRadius: 4 },
  icoL: { position: 'absolute', top: 10, left: 10 },
  icoR: { position: 'absolute', top: 10, right: 10 },
  billAmt: { fontFamily: F.xb, fontSize: 12, color: C.mut, fontVariant: ['tabular-nums'] },
  when: { fontFamily: F.xb, fontSize: 11, color: C.mut, fontVariant: ['tabular-nums'] },
  kindIcon: { marginRight: 1 },
  // Układ jak kafel snu (2026-11-11): odliczanie+kiedy na górze, tytuł na
  // dole (`space-between`, jak sen ma pasek), tag w prawym górnym rogu.
  // `paddingRight` przy liczbie — żeby długie "7 dni 23h" nie wjechało pod tag.
  nextTile: { justifyContent: 'space-between', minHeight: 96, overflow: 'hidden' },
  // W trakcie (2026-12-11, user): szary kafel jak inne, ramka = pasek postępu (ProgressBorder), procent w prawym dolnym.
  nextFoot: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  nextPct: { fontFamily: F.xb, fontSize: 13, color: C.live, fontVariant: ['tabular-nums'] },
  insTile: { justifyContent: 'space-between', minHeight: 96 },
  insHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  insNew: { backgroundColor: C.hi, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  insNewTxt: { fontFamily: F.xb, fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase', color: C.bg },
  insText: { fontFamily: F.b, fontSize: 12, lineHeight: 15, color: C.hi, marginTop: 4 },
  insFoot: { fontFamily: F.xb, fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase', color: C.mut, marginTop: 2 },
  nextTagCorner: { position: 'absolute', top: 9, right: 9 },
  pet: { position: 'absolute', left: 0, bottom: -12 }, // S.pad kafla: łapki na dolnej krawędzi,
  nextNum: { color: C.hotTxt },
  nextWhen: { color: C.hotMut },
  nextTitle: { fontFamily: F.xb, fontSize: 13, lineHeight: 15, letterSpacing: 0.2, color: C.hotTxt },
  carStage: { position: 'absolute', left: 36, right: 36, top: 40, bottom: 42 }, // boki: kontrolki (L) i tankowanie (P)
  // nazwa między przebiegiem a spalaniem — wąsko (wcześniej nachodziła na "km" przebiegu na wąskim telefonie)
  carName: { position: 'absolute', top: 13, left: '30%', right: '30%', textAlign: 'center', fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 0.3, color: C.mut },
  carCorner: { position: 'absolute' },
  carTL: { top: 12, left: 14 },
  carTR: { top: 12, right: 14, alignItems: 'flex-end' },
  carBL: { bottom: 12, left: 14 },
  carBR: { bottom: 12, right: 14, alignItems: 'flex-end' },
  carRight: { textAlign: 'right' },
  lampsL: { position: 'absolute', left: 10, top: 0, bottom: 0, justifyContent: 'center' },
  fuelBtn: {
    position: 'absolute', right: 12, top: '50%', marginTop: -16, width: 32, height: 32, borderRadius: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: C.in, borderWidth: 1, borderColor: C.line,
  },
  fuelBtnOn: { backgroundColor: C.in2, transform: [{ scale: 0.9 }] },
  carEmpty: { position: 'absolute', left: 14, right: 14, bottom: 12, textAlign: 'center' },
  carBig: { fontFamily: 'Inter_800ExtraBold', fontSize: 15, lineHeight: 18, letterSpacing: -0.3, color: C.hi, fontVariant: ['tabular-nums'], includeFontPadding: false },
  carUnit: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 0, color: C.mut },
  scEmpty: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
  scMain: { flexDirection: 'row', alignItems: 'flex-end', gap: 14, marginTop: 6 },
  scLeft: { flex: 1, minWidth: 0 },
  scBigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  scUnit: { marginTop: 0, textTransform: 'none' },
  scMeta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  scWeek: { flex: 1.15 },
  scApps: { flexDirection: 'row', gap: 6, marginTop: 8 },
  scApp: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: C.in, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 4 },
  scIcon: { width: 16, height: 16, borderRadius: 4 },
  scInitial: { alignItems: 'center', justifyContent: 'center' },
  scInitialT: { color: C.txt, fontSize: 11, lineHeight: 14, fontFamily: F.b },
  scAppT: { color: C.mut, fontVariant: ['tabular-nums'], flexShrink: 0 },
});
