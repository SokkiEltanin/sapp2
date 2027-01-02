import { isLight, SKIN } from './mode';
import { SKIN_TONES, type SkinTones } from './skins';
// Dark-only — user: "jasny tryb żegnamy na zawsze". Jedna, stała paleta, żadnego
// przełącznika/wariantu do utrzymywania ani testowania.
//
// Faza 3.1 (2026-11-01, user: "UZNAJ TEN DESIGN JAKO ABSOLUTNY CORE NASZEJ APK
// SAPP2" — design/app-design.html, pełny spec tokenów/zasad/komponentów) — ten
// mockup w dużej mierze FORMALIZUJE kierunek, w który appka już szła (monochromatyczny
// audyt Dashboardu 2026-10-30, "#D6D6D6 to domyślny biały", "tło = perfect BLACK" —
// te same sformułowania user używał już wcześniej). Dodane `ui`/`sleep` niżej to
// NOWE tokeny ze spec, których appka jeszcze nie miała nazwanych (`in`/`in2`/`line`/
// `dim`/`ur`/`urTxt` — tła wierszy/chipów, obrysy, kolor taga "UR"). Istniejące pola
// WYRÓWNANE do dokładnych hexów ze spec gdzie się różniły (`text.bright`→`#F2F2F2`,
// `text.muted`→`#6E6E6E`, `accent.green`→`#22C55E`) — reszta (`accent.*`/`stat.*`)
// zostaje na razie bez zmian (używane w ~14 miejscach, migracja screen-po-screenie w
// kolejnych fazach, patrz ARCHITECTURE.md §"Redesign rdzenia UI").
const DARK = {
  bg: {
    // User: "Jak coś tło to perfect BLACK" — czysty czarny, nie granat jak wcześniej.
    primary: '#000000',
    // Tło całego ekranu (2027-01-02): w motywie z obrazkiem przezroczyste. `primary` zostaje kolorem (napisy na białym przycisku, chipy).
    screen: '#000000',
    // Okno, dymek, przyklejony nagłówek: wszystko, co leży NA treści. W motywie ze szklanymi kartami (`card`) zostaje nieprzezroczyste.
    sheet: '#141414',
    pop: '#232323', // dymek nad treścią
    // Bez niebieskiego (2026-11-30, user: "w samochodzie lekko niebieski odcień — zatwierdziłem go?" — NIE: to
    // resztki granatowego motywu sprzed design/app-design.html, który ma same neutralne szarości). Było '#14171F'
    // → spec `in` (karty/chipy w oknach). border/text.secondary niżej: ta sama jasność, bez odcienia.
    elevated: '#1C1C1C',
    // Baza pod kartami/kaflami (Dashboard stat tiles i dalej, jednolicie) — z mockupu.
    card: '#141414',
  },
  border: {
    default: '#2A2A2A', // było '#262A36' (niebieskawe)
    subtle: '#212121',  // było '#1D212B'
  },
  text: {
    // User: "#D6D6D6 to jest domyślny biały do appki" — nie czysty #FFFFFF.
    primary: '#D6D6D6',
    inverse: '#000000', // na tle text.primary (odwrócone przyciski)
    secondary: '#ADADAD', // było '#A7ADBD' (niebieskawe)
    // `#6E6E6E` — wyrównane do `mut` z design/app-design.html (Faza 3.1, było `#6B7180`,
    // lekko niebieskawe — spec chce neutralny szary, zero odcienia).
    // Od 2026-12-26 `#8A8A8A` (w jasnym `#68686F`): poprzednia miała 3,1–3,6:1, drobne podpisy ginęły.
    // Teraz min. 4,5:1 na każdym tle kart. Ten sam kolor w src/ui/theme.ts (`mut`).
    muted: '#8A8A8A',
    // `bright` (2026-10-30, redesign Dashboardu na monochromatyczny — user podesłał
    // dokładny SVG referencyjny, wyciągnięte z niego fill'e) — jaśniejszy biały dla
    // WYRÓŻNIONYCH dużych liczb kafelków (np. "74" WODA, "7h 50m" SNU, aktywna
    // kolumna wykresu), odróżnialny od zwykłego `primary` tekstu. Zastępuje
    // kolorowanie liczb per-kategoria (`stat.*`) — patrz komentarz w StatTile.tsx.
    // `#F2F2F2` — wyrównane do `hi` z design/app-design.html (Faza 3.1, było `#ECECEC`).
    bright: '#F2F2F2',
  },
  accent: {
    blue: '#6C9EFF',   // Dashboard (nawigacja/taby)
    orange: '#FB923C', // Daily
    // `#22C55E` — wyrównane do `ok` z design/app-design.html (Faza 3.1, było `#2AC68F`).
    green: '#22C55E',  // Finanse
    // `red` BYŁ oznaczony jako "Pupil" — zakładka usunięta (Faza 3.1, 2026-11-01),
    // kolor zostaje jako ogólny błąd/alarm/usuń (bank-review/alert-test/AddExpenseModal).
    red: '#EF4444',    // tła, obwódki, kropki, wykresy
    redTxt: '#F87171', // napisy i ikony (2026-12-28): #EF4444 na `ui.in2` ma kontrast 4,2, ten 5,7
    purple: '#A78BFA',
    live: '#22C55E',   // trwający event albo zmiana
  },
  // Kolory kategorii — UŻYWANE TYLKO jako małe, funkcjonalne akcenty (np. tagi
  // zadań w TaskListTile, kolorowe odznaki ikon w Ustawieniach), NIE jako tło/tekst
  // dużych kafelków Dashboardu (2026-10-30, user podesłał SVG-referencję:
  // "wywaliłem gradienty i poprawiłem monochromatyczność... taki styl przyjmujemy
  // dla całej aplikacji" — cały SVG to w zasadzie sama skala szarości, JEDYNY
  // nie-neutralny kolor to niebieski chip taga "UR"). Historyczny komentarz niżej
  // (gradient w tle kafla) już NIEAKTUALNY dla Dashboardu — patrz StatTile.tsx/
  // PatternTileBackground.tsx/FoodBarsTile.tsx.
  stat: {
    woda: '#5AAFFA',
    slodycze: '#C43A3D',
    event: '#D9A646',
    sen: '#8476F2',
    finanse: '#50B09B',
    // Zastąpiło kafelek pogody (2026-10-26, user: "wywalamy pogodę i tam zrob streak
    // taki sam kafelek tylko pod ćwiczenia") — kolor nienazwany w mockupie, wybrany
    // (zielony, skojarzenie z aktywnością/zdrowiem), do ew. korekty na życzenie.
    cwiczenia: '#5BC24F',
  },
  // Stany "nieaktywne"/tło w wykresach (np. słupki per-miesiąc w kaflu Finanse) —
  // osobne od `stat`, bo to nie kolor kategorii tylko stan "nie aktywny teraz".
  chart: {
    muted: '#6A6A6A',
    barBg: '#0A0A0A',
  },
  // Nowe tokeny z design/app-design.html (Faza 3.1) bez odpowiednika wcześniej —
  // tła wierszy/chipów WEWNĄTRZ kafelka (`in`/`in2`), obrysy (`line`), "wygaszony"
  // element dekoracyjny (`dim`), kolor taga "UR" (`ur`/`urTxt` — JEDYNY nie-szary,
  // nie-semantyczny (nie ok/warn) akcent w całym systemie, bo niesie realne znaczenie
  // "uczelnia/termin akademicki").
  ui: {
    in: '#1C1C1C',
    in2: '#232323',
    line: '#222222',
    dim: '#3A3A3A',
    key: '#323232', // klawisz NumPad na panelu in2
    ur: '#1E3A8A',
    urTxt: '#C7D2FE',
  },
  // Fazy snu (Galaxy Watch/Health Connect — jeszcze NIE zintegrowane, patrz
  // NEXT_STEPS.md "Faza 3" — tokeny gotowe na później, zero fałszywej gotowości UI).
  sleep: {
    deep: '#D6D6D6',
    rem: '#8C8C8C',
    light: '#4A4A4A',
    awake: '#EF4444',
  },
};

// Jasny motyw (2026-12-13): ta sama struktura — monochrom odwrócony (białe kafle na jasnoszarym tle, prawie czarny
// tekst), akcenty przyciemnione o ton, żeby trzymały kontrast 4,5:1 także na najciemniejszym tle karty (`ui.in2`).
// `bg.elevated` = `ui.in`, jak w ciemnym (2026-12-26): było białe jak karta, więc pola, chipy i słupki na kartach znikały.
export const LIGHT: typeof DARK = {
  bg: { primary: '#EEEEF0', screen: '#EEEEF0', sheet: '#FFFFFF', pop: '#E7E7EA', elevated: '#F1F1F3', card: '#FFFFFF' },
  border: { default: '#DCDCE0', subtle: '#E7E7EA' },
  text: { primary: '#26262A', secondary: '#4E4E55', muted: '#68686F', bright: '#0B0B0C', inverse: '#FFFFFF' },
  accent: { blue: '#2257CC', orange: '#AD4A08', green: '#14713A', red: '#C81E1E', redTxt: '#C81E1E', purple: '#7C5CE0', live: '#14713A' },
  stat: { woda: '#2B8AE0', slodycze: '#C43A3D', event: '#B9861F', sen: '#6A5BE0', finanse: '#2E8F7A', cwiczenia: '#3E9E33' },
  chart: { muted: '#A0A0A6', barBg: '#F0F0F2' },
  ui: { in: '#F1F1F3', in2: '#E7E7EA', line: '#E3E3E6', dim: '#C4C4C9', key: '#FFFFFF', ur: '#DCE5FF', urTxt: '#1E3A8A' },
  sleep: { deep: '#26262A', rem: '#6E6E75', light: '#B5B5BB', awake: '#DC2626' },
};

/** Ciemny motyw w innych odcieniach (theme/skins.ts). */
export const tinted = (t: SkinTones, base: typeof DARK = isLight ? LIGHT : DARK): typeof DARK => ({
  ...base,
  bg: { primary: t.bg, screen: 'transparent', sheet: t.sheet, pop: t.pop, elevated: t.solid, card: t.card },
  border: { default: t.in2, subtle: t.line },
  text: { primary: t.txt, inverse: t.bg, secondary: t.sec, muted: t.mut, bright: t.hi },
  accent: { ...base.accent, ...t.ink, live: t.live },
  chart: { muted: t.mid, barBg: t.bg },
  ui: { ...base.ui, in: t.in, in2: t.in2, line: t.line, dim: t.dim, key: t.key },
  sleep: { ...base.sleep, deep: t.txt, rem: t.mid, light: t.low },
});

export const colors = SKIN ? tinted(SKIN_TONES[SKIN]) : isLight ? LIGHT : DARK;

export type Colors = typeof colors;
