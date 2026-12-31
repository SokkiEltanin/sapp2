import { tr } from '@/i18n';
// Wzorce zachowań (2026-11-22, user: "sensowne porównanie danych, które mamy, i schematy zachowań:
// że mam mniej energii, albo kupuję więcej słodyczy jak więcej pracuję, albo jak więcej siedzę na
// appkach rozrywki, to więcej jem słodyczy i chcę coś kupować"). Czyste funkcje
// (__tests__/insights.test.ts); widok: components/insights/InsightsSheet.tsx + kafel w Daily.
//
// Metoda: dzień po dniu zbieramy cechy (humor, energia, sen, kroki, wydatki wg rodzaju, godziny
// pracy, telefon). Dla wybranych, sensownych par "przyczyna → skutek" dzielimy dni na grupę
// "więcej" i "mniej" (progi stałe albo mediana), porównujemy średni skutek i liczymy siłę
// efektu (d Cohena) + test Welcha z korektą wielu porównań (BH). Min. 5 dni w grupie i 14 łącznie,
// wyraźna i sensowna różnica bezwzględna. To korelacje — UI mówi to wprost.

export type FeatKey =
  | 'mood' | 'energy' | 'sleep' | 'steps'
  | 'spend' | 'sweets' | 'fastfood' | 'shop'
  | 'work' | 'screen' | 'fun' | 'unlocks' | 'night' | 'good'
  // rozbicie dni pracy (2026-11-23) — tylko w dni pracy (≥3 h):
  | 'shiftLen'     // godziny pracy tego dnia
  | 'shiftStart'   // początek pierwszej zmiany, minuty od północy
  | 'shiftEnd'     // koniec ostatniej zmiany, minuty od północy (po północy > 1440)
  | 'workSleep'    // sen przed tym dniem pracy (noc zapisana pod tą datą)
  // 2026-12-21 (user: „wzorce oparte o realne inne dane, gdy jakichś brak: sen, appki, kiedy i jak często
  // telefon, w jakich celach, praca a sen, wydatki, wypłata, humor”):
  | 'sleepQ'       // jak się spało (samopoczucie rano, 1..5) — noc przed tym dniem
  | 'feel'         // samopoczucie (1..5)
  | 'pain'         // najmocniejszy ból dnia (0 = nic, od pierwszego wpisu samopoczucia)
  | 'lateEve'      // telefon 22:00–24:00 (min)
  | 'social' | 'video' | 'games' | 'chat'  // minuty w kategoriach appek
  // 2026-12-22 (user: „podłączyć ciało pod schematy zależności”): siła wg miejsca (0 = nic, od pierwszego wpisu)
  | 'headache' | 'backPain' | 'legPain' | 'bellyPain' | 'toothache' | 'itch'
  | 'dairy' | 'ready'  // 2026-12-23: nabiał i dania gotowe z paragonów (zł) — do bólu brzucha
  | 'payday'       // 1 = dzień wypłaty i 2 kolejne
  | 'weekend';     // 1 = sobota/niedziela

const BODY_KEYS = ['headache', 'backPain', 'legPain', 'bellyPain', 'toothache', 'itch'] as const;
type BodyKey = (typeof BODY_KEYS)[number];

export interface DayFeat { date: string; v: Partial<Record<FeatKey, number>> }

export interface FeatInput {
  days: string[];                                          // zakres dni (RRRR-MM-DD), rosnąco
  mood?: Map<string, { mood: number; energy: number; energyKnown?: boolean }>;
  health?: Record<string, [number | null, number | null]>; // [kroki, sen min]
  spend?: { from: string | null; byDay: Map<string, { total: number; sweets: number; fastfood: number; shop: number; dairy?: number; ready?: number }> };
  workMin?: { from: string | null; byDay: Map<string, number> };
  workShift?: Map<string, { start: number; end: number }>;  // godziny zmian (gdy znane z tytułu/eventu)
  screen?: Record<string, { total: number; fun: number; unlocks: number; night: number }>;
  good?: { from: string | null; dates: Set<string> };
  well?: { from: string | null; byDay: Map<string, { sleepQ?: number; feel?: number }>; pain: Map<string, number>; body?: Partial<Record<BodyKey, Map<string, number>>>; unsure?: Partial<Record<'pain' | BodyKey, Set<string>>> };
  screenCats?: Record<string, { lateEve: number; social: number; video: number; games: number; chat: number }>;
  paydays?: string[];                                      // daty wpływów „Wypłata”
}

const addDay = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

/** Tabela dzień → cechy. Brak danych = brak klucza (nie zero), poza wydatkami/pracą/dobrą
 *  rzeczą, które od pierwszego wpisu liczą brak jako 0. */
export function buildDays(inp: FeatInput): DayFeat[] {
  // wypłata: dzień wpływu + 2 kolejne; bez min. 2 wypłat nie ma z czym porównać
  const pd = [...new Set(inp.paydays ?? [])].sort();
  const pay = pd.length >= 2 ? { first: pd[0], near: new Set(pd.flatMap((d) => [d, addDay(d, 1), addDay(d, 2)])) } : null;
  return inp.days.map((date) => {
    const v: Partial<Record<FeatKey, number>> = {};
    const m = inp.mood?.get(date);
    if (m) { v.mood = m.mood; if (m.energyKnown !== false) v.energy = m.energy; }
    const h = inp.health?.[date];
    if (h?.[0] != null && h[0] > 0) v.steps = h[0];
    if (h?.[1] != null && h[1] > 0) v.sleep = h[1];
    if (inp.spend?.from && date >= inp.spend.from) {
      const s = inp.spend.byDay.get(date);
      v.spend = s?.total ?? 0; v.sweets = s?.sweets ?? 0; v.fastfood = s?.fastfood ?? 0; v.shop = s?.shop ?? 0;
      v.dairy = s?.dairy ?? 0; v.ready = s?.ready ?? 0;
    }
    if (inp.workMin?.from && date >= inp.workMin.from) v.work = (inp.workMin.byDay.get(date) ?? 0) / 60;
    if (v.work != null && v.work >= 3) {
      v.shiftLen = v.work;
      const sh = inp.workShift?.get(date);
      if (sh) { v.shiftStart = sh.start; v.shiftEnd = sh.end; }
      if (v.sleep != null) v.workSleep = v.sleep;
    }
    const sc = inp.screen?.[date];
    if (sc && sc.total > 0) { v.screen = sc.total; v.fun = sc.fun; v.unlocks = sc.unlocks; v.night = sc.night; }
    if (inp.good?.from && date >= inp.good.from) v.good = inp.good.dates.has(date) ? 1 : 0;
    const sc2 = inp.screenCats?.[date];
    if (sc2 && v.screen != null) { v.lateEve = sc2.lateEve; v.social = sc2.social; v.video = sc2.video; v.games = sc2.games; v.chat = sc2.chat; }
    const w = inp.well?.byDay.get(date);
    if (w?.sleepQ != null) v.sleepQ = w.sleepQ;
    if (w?.feel != null) v.feel = w.feel;
    if (inp.well?.from && date >= inp.well.from) {
      // Dzień bez wpisu w trakcie bólu to „nie wiadomo”, nie „nie bolało” (2026-12-26).
      const un = inp.well.unsure;
      const known = (k: FeatKey, x: number | undefined) => { if (x != null) v[k] = x; else if (!un?.[k as 'pain']?.has(date)) v[k] = 0; };
      known('pain', inp.well.pain.get(date));
      for (const k of BODY_KEYS) if (inp.well.body?.[k]) known(k, inp.well.body[k]!.get(date));
    }
    const wd = new Date(`${date}T12:00:00`).getDay();
    v.weekend = wd === 0 || wd === 6 ? 1 : 0;
    if (pay && date >= pay.first) v.payday = pay.near.has(date) ? 1 : 0;
    return { date, v };
  });
}

type Unit = 'zł' | 'min' | 'pkt' | 'h' | 'kroków' | 'razy';
const UNIT: Record<FeatKey, Unit> = {
  mood: 'pkt', energy: 'pkt', sleep: 'min', steps: 'kroków', spend: 'zł', sweets: 'zł', fastfood: 'zł', shop: 'zł',
  work: 'h', screen: 'min', fun: 'min', unlocks: 'razy', night: 'min', good: 'razy',
  shiftLen: 'h', shiftStart: 'min', shiftEnd: 'min', workSleep: 'min',
  sleepQ: 'pkt', feel: 'pkt', pain: 'pkt', headache: 'pkt', backPain: 'pkt', legPain: 'pkt', bellyPain: 'pkt', toothache: 'pkt', itch: 'pkt', dairy: 'zł', ready: 'zł', lateEve: 'min', social: 'min', video: 'min', games: 'min', chat: 'min', payday: 'razy', weekend: 'razy',
};
// Najmniejsza różnica, która coś znaczy (żeby nie pokazywać "0,4 zł więcej").
const MIN_DIFF: Record<FeatKey, number> = {
  mood: 0.25, energy: 0.25, sleep: 15, steps: 800, spend: 10, sweets: 3, fastfood: 5, shop: 10,
  work: 0.5, screen: 15, fun: 10, unlocks: 6, night: 5, good: 0.1,
  shiftLen: 0.5, shiftStart: 30, shiftEnd: 30, workSleep: 15,
  sleepQ: 0.3, feel: 0.3, pain: 0.3, headache: 0.3, backPain: 0.3, legPain: 0.3, bellyPain: 0.3, toothache: 0.3, itch: 0.3, dairy: 3, ready: 3, lateEve: 10, social: 10, video: 10, games: 10, chat: 10, payday: 1, weekend: 1,
};

export type Group = 'praca' | 'energia' | 'wydatki' | 'telefon' | 'sen' | 'zdrowie';
interface Split { hi: (x: number, med: number) => boolean | null; hiLabel: (med: number) => string; loLabel: (med: number) => string; short: [string, string] }

// Podziały dni dla przyczyn: progi życiowe, gdzie są oczywiste; mediana dla telefonu.
const SPLIT: Partial<Record<FeatKey, Split>> = {
  work: { hi: (x) => (x >= 3 ? true : x === 0 ? false : null), hiLabel: () => 'W dni pracy', loLabel: () => 'w dni wolne', short: ['Dni pracy', 'Dni wolne'] },
  sleep: { hi: (x) => (x >= 420 ? true : x < 390 ? false : null), hiLabel: () => 'Po nocy z 7 h+ snu', loLabel: () => 'po krótszej (poniżej 6,5 h)', short: ['7 h+ snu', 'Poniżej 6,5 h'] },
  steps: { hi: (x) => (x >= 8000 ? true : x < 5000 ? false : null), hiLabel: () => 'W dni z 8 000+ kroków', loLabel: () => 'przy mniej niż 5 000', short: ['8 000+ kroków', 'Poniżej 5 000'] },
  fun: { hi: (x, m) => x > m, hiLabel: (m) => `W dni z więcej niż ${fmtMin(m)} rozrywki w telefonie`, loLabel: () => 'przy mniejszej', short: ['Więcej rozrywki', 'Mniej rozrywki'] },
  screen: { hi: (x, m) => x > m, hiLabel: (m) => `W dni z ponad ${fmtMin(m)} telefonu`, loLabel: () => 'przy krótszym', short: ['Więcej telefonu', 'Mniej telefonu'] },
  unlocks: { hi: (x, m) => x > m, hiLabel: (m) => `W dni z ponad ${Math.round(m)} odblokowaniami`, loLabel: () => 'przy mniejszej liczbie', short: ['Więcej odblok.', 'Mniej odblok.'] },
  night: { hi: (x) => (x >= 20 ? true : x < 5 ? false : null), hiLabel: () => 'Po wieczorze z telefonem po północy (20 min+)', loLabel: () => 'bez nocnego telefonu', short: ['Telefon w nocy', 'Bez nocnego'] },
  sweets: { hi: (x) => x > 0, hiLabel: () => 'Dzień po kupieniu słodyczy', loLabel: () => 'po dniu bez', short: ['Po słodyczach', 'Bez słodyczy'] },
  good: { hi: (x) => x > 0, hiLabel: () => 'W dni z zapisaną dobrą rzeczą', loLabel: () => 'bez niej', short: ['Z dobrą rzeczą', 'Bez'] },
  // Rozbicie dni pracy (2026-11-23, user: "rozbić dni pracy — długie, krótkie itd."): porównania TYLKO
  // między dniami pracy, progi życiowe; dni pomiędzy progami nie wchodzą do żadnej grupy.
  shiftLen: { hi: (x) => (x >= 10 ? true : x <= 8.5 ? false : null), hiLabel: () => 'Na długiej zmianie (10 h+)', loLabel: () => 'na krótszej (do 8,5 h)', short: ['Zmiana 10 h+', 'Do 8,5 h'] },
  shiftStart: { hi: (x) => (x >= 720 ? true : x < 600 ? false : null), hiLabel: () => 'Na zmianie od popołudnia (od 12:00)', loLabel: () => 'na zmianie od rana (przed 10:00)', short: ['Od popołudnia', 'Od rana'] },
  shiftEnd: { hi: (x) => (x >= 1260 ? true : x <= 1140 ? false : null), hiLabel: () => 'Po zmianie do późna (21:00+)', loLabel: () => 'po skończonej do 19:00', short: ['Do 21:00+', 'Do 19:00'] },
  workSleep: { hi: (x) => (x >= 420 ? true : x < 390 ? false : null), hiLabel: () => 'W dzień pracy po 7 h+ snu', loLabel: () => 'po krótszym (poniżej 6,5 h)', short: ['Po 7 h+ snu', 'Po < 6,5 h snu'] },
  // 2026-12-21: samopoczucie, ból, wieczorny telefon, kategorie appek, wypłata, weekend.
  sleepQ: { hi: (x) => (x >= 4 ? true : x <= 2 ? false : null), hiLabel: () => 'Po dobrze przespanej nocy', loLabel: () => 'po słabej', short: ['Dobrze spane', 'Słabo spane'] },
  feel: { hi: (x) => (x >= 4 ? true : x <= 2 ? false : null), hiLabel: () => 'W dni, gdy czujesz się dobrze,', loLabel: () => 'gdy źle', short: ['Czuję się dobrze', 'Czuję się źle'] },
  pain: { hi: (x) => (x >= 2 ? true : x === 0 ? false : null), hiLabel: () => 'W dni z bólem', loLabel: () => 'bez bólu', short: ['Z bólem', 'Bez bólu'] },
  headache: { hi: (x) => (x >= 2 ? true : x === 0 ? false : null), hiLabel: () => 'W dni z bólem głowy', loLabel: () => 'bez niego', short: ['Ból głowy', 'Bez'] },
  backPain: { hi: (x) => (x >= 2 ? true : x === 0 ? false : null), hiLabel: () => 'W dni z bólem pleców', loLabel: () => 'bez niego', short: ['Ból pleców', 'Bez'] },
  legPain: { hi: (x) => (x >= 2 ? true : x === 0 ? false : null), hiLabel: () => 'W dni z bólem nóg', loLabel: () => 'bez niego', short: ['Ból nóg', 'Bez'] },
  bellyPain: { hi: (x) => (x >= 2 ? true : x === 0 ? false : null), hiLabel: () => 'W dni z bólem brzucha', loLabel: () => 'bez niego', short: ['Ból brzucha', 'Bez'] },
  toothache: { hi: (x) => (x >= 2 ? true : x === 0 ? false : null), hiLabel: () => 'W dni z bólem zębów', loLabel: () => 'bez niego', short: ['Ból zębów', 'Bez'] },
  fastfood: { hi: (x) => x > 0, hiLabel: () => 'W dni z jedzeniem na mieście', loLabel: () => 'bez niego', short: ['Na mieście', 'Bez'] },
  dairy: { hi: (x) => x > 0, hiLabel: () => 'W dni z kupionym nabiałem', loLabel: () => 'bez niego', short: ['Z nabiałem', 'Bez'] },
  ready: { hi: (x) => x > 0, hiLabel: () => 'W dni z kupionym daniem gotowym', loLabel: () => 'bez niego', short: ['Danie gotowe', 'Bez'] },
  itch: { hi: (x) => (x >= 1 ? true : x === 0 ? false : null), hiLabel: () => 'W dni ze swędzeniem', loLabel: () => 'bez niego', short: ['Swędzi', 'Nie swędzi'] },
  lateEve: { hi: (x) => (x >= 30 ? true : x < 5 ? false : null), hiLabel: () => 'Po wieczorze z telefonem po 22:00 (30 min+)', loLabel: () => 'po wieczorze bez', short: ['Telefon po 22', 'Bez po 22'] },
  social: { hi: (x, m) => x > m, hiLabel: (m) => `W dni z ponad ${fmtMin(m)} w społecznościach`, loLabel: () => 'przy mniejszej', short: ['Więcej społ.', 'Mniej społ.'] },
  video: { hi: (x, m) => x > m, hiLabel: (m) => `W dni z ponad ${fmtMin(m)} wideo`, loLabel: () => 'przy mniejszej', short: ['Więcej wideo', 'Mniej wideo'] },
  games: { hi: (x, m) => x > m, hiLabel: (m) => (m > 0 ? `W dni z ponad ${fmtMin(m)} gier` : 'W dni z grami'), loLabel: (m) => (m > 0 ? 'przy mniejszej' : 'bez gier'), short: ['Z grami', 'Bez gier'] },
  chat: { hi: (x, m) => x > m, hiLabel: (m) => `W dni z ponad ${fmtMin(m)} w komunikatorach`, loLabel: () => 'przy mniejszej', short: ['Więcej czatu', 'Mniej czatu'] },
  payday: { hi: (x) => x > 0, hiLabel: () => 'W dniu wypłaty i 2 dni po', loLabel: () => 'w pozostałe dni', short: ['Po wypłacie', 'Pozostałe'] },
  weekend: { hi: (x) => x > 0, hiLabel: () => 'W weekendy', loLabel: () => 'w tygodniu', short: ['Weekend', 'Pon–pt'] },
};

// Opis skutku: "masz średnio {X} energii" / "wydajesz na słodycze {X}".
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
/** Kafel ma trzy linie (2026-12-31: ucinał sam wynik) — najpierw wynik, potem kiedy: „Humor o 0,9 pkt mniej w dni z…”. */
const shortText = (when: string, what: string, diff: string) => (diff.startsWith('a bez')
  ? `${when}: ${what} ${tr(diff)}` : `${cap(what)} ${tr(diff)} ${when.charAt(0).toLowerCase()}${when.slice(1)}`);
const OUTCOME: Record<FeatKey, string> = {
  mood: 'humor', energy: 'energia', sleep: 'sen', steps: 'kroki', spend: 'wydatki (bez stałych)', sweets: 'słodycze i przekąski',
  fastfood: 'jedzenie na mieście', shop: 'zakupy (zmienne)', work: 'praca', screen: 'czas z telefonem', fun: 'rozrywka w telefonie',
  unlocks: 'odblokowania', night: 'telefon w nocy', good: 'dobra rzecz',
  shiftLen: 'długość zmiany', shiftStart: 'początek zmiany', shiftEnd: 'koniec zmiany', workSleep: 'sen przed pracą',
  sleepQ: 'jakość snu', feel: 'samopoczucie', pain: 'ból', headache: 'ból głowy', backPain: 'ból pleców', legPain: 'ból nóg', bellyPain: 'ból brzucha', toothache: 'ból zębów', itch: 'swędzenie', dairy: 'nabiał', ready: 'dania gotowe', lateEve: 'telefon po 22:00', social: 'społeczności', video: 'wideo', games: 'gry',
  chat: 'komunikatory', payday: 'wypłata', weekend: 'weekend',
};

export interface PairDef {
  id: string; x: FeatKey; y: FeatKey; lag?: 0 | 1; group: Group; good: 1 | -1 | 0;
  label?: { hi: string; lo: string; short: [string, string] };   // gdy zdanie podziału nie pasuje (np. "dzień po")
}
// Sensowne pary (przyczyna → skutek). `lag` 1 = skutek dzień później (sen po wieczorze itd.).
// `good` = czy wzrost skutku jest dobry (kolor), 0 = neutralnie.
const AFTER_WORK = { hi: 'Dzień po pracy', lo: 'dzień po wolnym', short: ['Po dniu pracy', 'Po wolnym'] as [string, string] };
export const PAIRS: PairDef[] = [
  { id: 'work-sweets', x: 'work', y: 'sweets', group: 'praca', good: -1 },
  { id: 'work-fastfood', x: 'work', y: 'fastfood', group: 'praca', good: -1 },
  { id: 'work-shop', x: 'work', y: 'shop', group: 'praca', good: -1 },
  { id: 'work-energy', x: 'work', y: 'energy', group: 'praca', good: 1 },
  { id: 'work-mood', x: 'work', y: 'mood', group: 'praca', good: 1 },
  { id: 'work-fun', x: 'work', y: 'fun', group: 'praca', good: -1 },
  // dzień po pracy (sen pod datą D+1 = noc po pracy)
  { id: 'work-sleep-next', x: 'work', y: 'sleep', lag: 1, group: 'praca', good: 1, label: { hi: 'Po dniu pracy', lo: 'po dniu wolnym', short: AFTER_WORK.short } },
  { id: 'work-energy-next', x: 'work', y: 'energy', lag: 1, group: 'praca', good: 1, label: AFTER_WORK },
  { id: 'work-mood-next', x: 'work', y: 'mood', lag: 1, group: 'praca', good: 1, label: AFTER_WORK },
  // długa vs krótka zmiana
  { id: 'shiftLen-sweets', x: 'shiftLen', y: 'sweets', group: 'praca', good: -1 },
  { id: 'shiftLen-fastfood', x: 'shiftLen', y: 'fastfood', group: 'praca', good: -1 },
  { id: 'shiftLen-energy', x: 'shiftLen', y: 'energy', group: 'praca', good: 1 },
  { id: 'shiftLen-mood', x: 'shiftLen', y: 'mood', group: 'praca', good: 1 },
  { id: 'shiftLen-fun', x: 'shiftLen', y: 'fun', group: 'praca', good: -1 },
  // od rana vs od popołudnia
  { id: 'shiftStart-sweets', x: 'shiftStart', y: 'sweets', group: 'praca', good: -1 },
  { id: 'shiftStart-fastfood', x: 'shiftStart', y: 'fastfood', group: 'praca', good: -1 },
  { id: 'shiftStart-energy', x: 'shiftStart', y: 'energy', group: 'praca', good: 1 },
  // do późna → noc i następny dzień
  { id: 'shiftEnd-sleep', x: 'shiftEnd', y: 'sleep', lag: 1, group: 'praca', good: 1 },
  { id: 'shiftEnd-energy', x: 'shiftEnd', y: 'energy', lag: 1, group: 'praca', good: 1, label: { hi: 'Dzień po zmianie do późna (21:00+)', lo: 'po skończonej do 19:00', short: ['Po 21:00+', 'Po do 19:00'] } },
  // praca po krótkim śnie
  { id: 'workSleep-sweets', x: 'workSleep', y: 'sweets', group: 'praca', good: -1 },
  { id: 'workSleep-fastfood', x: 'workSleep', y: 'fastfood', group: 'praca', good: -1 },
  { id: 'workSleep-energy', x: 'workSleep', y: 'energy', group: 'praca', good: 1 },
  { id: 'fun-sweets', x: 'fun', y: 'sweets', group: 'wydatki', good: -1 },
  { id: 'fun-shop', x: 'fun', y: 'shop', group: 'wydatki', good: -1 },
  { id: 'fun-fastfood', x: 'fun', y: 'fastfood', group: 'wydatki', good: -1 },
  { id: 'fun-mood', x: 'fun', y: 'mood', group: 'energia', good: 1 },
  { id: 'fun-energy', x: 'fun', y: 'energy', group: 'energia', good: 1 },
  { id: 'fun-sleep', x: 'fun', y: 'sleep', lag: 1, group: 'sen', good: 1 },
  { id: 'fun-steps', x: 'fun', y: 'steps', group: 'energia', good: 1 },
  { id: 'sleep-energy', x: 'sleep', y: 'energy', group: 'sen', good: 1 },
  { id: 'sleep-mood', x: 'sleep', y: 'mood', group: 'sen', good: 1 },
  { id: 'sleep-sweets', x: 'sleep', y: 'sweets', group: 'wydatki', good: -1 },
  { id: 'sleep-fastfood', x: 'sleep', y: 'fastfood', group: 'wydatki', good: -1 },
  { id: 'sleep-fun', x: 'sleep', y: 'fun', group: 'telefon', good: -1 },
  { id: 'steps-mood', x: 'steps', y: 'mood', group: 'energia', good: 1 },
  { id: 'steps-energy', x: 'steps', y: 'energy', group: 'energia', good: 1 },
  { id: 'unlocks-mood', x: 'unlocks', y: 'mood', group: 'telefon', good: 1 },
  { id: 'unlocks-energy', x: 'unlocks', y: 'energy', group: 'telefon', good: 1 },
  { id: 'screen-spend', x: 'screen', y: 'spend', group: 'wydatki', good: -1 },
  // telefon po północy dnia D = noc PRZED dniem D, więc skutek tego samego dnia (bez lag; 2026-12-26)
  { id: 'night-energy', x: 'night', y: 'energy', group: 'sen', good: 1 },
  { id: 'night-mood', x: 'night', y: 'mood', group: 'sen', good: 1 },
  { id: 'sweets-energy', x: 'sweets', y: 'energy', lag: 1, group: 'energia', good: 1 },
  { id: 'sweets-mood', x: 'sweets', y: 'mood', lag: 1, group: 'energia', good: 1 },
  { id: 'good-mood', x: 'good', y: 'mood', group: 'energia', good: 1 },
  // 2026-12-21 — samopoczucie i ból (z kafla Samopoczucie). sleepQ dnia D = noc przed D, więc przyczyny z dnia
  // poprzedniego mają lag 1.
  { id: 'sleep-sleepQ', x: 'sleep', y: 'sleepQ', group: 'sen', good: 1 },
  { id: 'sleepQ-mood', x: 'sleepQ', y: 'mood', group: 'sen', good: 1 },
  { id: 'sleepQ-energy', x: 'sleepQ', y: 'energy', group: 'sen', good: 1 },
  { id: 'sleepQ-feel', x: 'sleepQ', y: 'feel', group: 'zdrowie', good: 1 },
  { id: 'sleepQ-sweets', x: 'sleepQ', y: 'sweets', group: 'wydatki', good: -1 },
  { id: 'sleepQ-fun', x: 'sleepQ', y: 'fun', group: 'telefon', good: -1 },
  { id: 'work-sleepQ-next', x: 'work', y: 'sleepQ', lag: 1, group: 'praca', good: 1, label: AFTER_WORK },
  { id: 'shiftEnd-sleepQ', x: 'shiftEnd', y: 'sleepQ', lag: 1, group: 'praca', good: 1 },
  { id: 'night-sleepQ', x: 'night', y: 'sleepQ', group: 'sen', good: 1 },
  { id: 'lateEve-sleep', x: 'lateEve', y: 'sleep', lag: 1, group: 'sen', good: 1 },
  { id: 'lateEve-sleepQ', x: 'lateEve', y: 'sleepQ', lag: 1, group: 'sen', good: 1 },
  { id: 'lateEve-energy', x: 'lateEve', y: 'energy', lag: 1, group: 'sen', good: 1, label: { hi: 'Dzień po wieczorze z telefonem po 22:00', lo: 'po wieczorze bez', short: ['Po telefonie po 22', 'Bez'] } },
  { id: 'steps-sleepQ', x: 'steps', y: 'sleepQ', lag: 1, group: 'sen', good: 1, label: { hi: 'Po dniu z 8 000+ kroków', lo: 'po dniu z mniej niż 5 000', short: ['Po 8 000+', 'Po < 5 000'] } },
  { id: 'steps-sleep', x: 'steps', y: 'sleep', lag: 1, group: 'sen', good: 1, label: { hi: 'Po dniu z 8 000+ kroków', lo: 'po dniu z mniej niż 5 000', short: ['Po 8 000+', 'Po < 5 000'] } },
  { id: 'feel-mood', x: 'feel', y: 'mood', group: 'zdrowie', good: 1 },
  { id: 'feel-steps', x: 'feel', y: 'steps', group: 'zdrowie', good: 1 },
  { id: 'feel-spend', x: 'feel', y: 'spend', group: 'wydatki', good: -1 },
  { id: 'pain-mood', x: 'pain', y: 'mood', group: 'zdrowie', good: 1 },
  { id: 'pain-energy', x: 'pain', y: 'energy', group: 'zdrowie', good: 1 },
  { id: 'pain-steps', x: 'pain', y: 'steps', group: 'zdrowie', good: 1 },
  { id: 'pain-screen', x: 'pain', y: 'screen', group: 'zdrowie', good: -1 },
  { id: 'pain-sleepQ', x: 'pain', y: 'sleepQ', lag: 1, group: 'zdrowie', good: 1, label: { hi: 'Po dniu z bólem', lo: 'po dniu bez bólu', short: ['Po bólu', 'Bez bólu'] } },
  { id: 'work-pain', x: 'work', y: 'pain', group: 'praca', good: -1 },
  { id: 'shiftLen-pain', x: 'shiftLen', y: 'pain', group: 'praca', good: -1 },
  { id: 'work-feel-next', x: 'work', y: 'feel', lag: 1, group: 'praca', good: 1, label: AFTER_WORK },
  { id: 'sleep-pain', x: 'sleep', y: 'pain', group: 'zdrowie', good: -1 },
  // Ciało wg miejsca (2026-12-22). Skutek z dnia D; `lag` 1 = przyczyna z dnia przed (wieczór, kroki, słodycze).
  { id: 'sleep-headache', x: 'sleep', y: 'headache', group: 'zdrowie', good: -1 },
  { id: 'sleepQ-headache', x: 'sleepQ', y: 'headache', group: 'zdrowie', good: -1 },
  { id: 'screen-headache', x: 'screen', y: 'headache', group: 'zdrowie', good: -1 },
  { id: 'lateEve-headache', x: 'lateEve', y: 'headache', lag: 1, group: 'zdrowie', good: -1, label: { hi: 'Dzień po wieczorze z telefonem po 22:00', lo: 'po wieczorze bez', short: ['Po telefonie po 22', 'Bez'] } },
  { id: 'night-headache', x: 'night', y: 'headache', group: 'zdrowie', good: -1, label: { hi: 'Dzień po nocnym telefonie', lo: 'po nocy bez', short: ['Po nocnym tel.', 'Bez'] } },
  { id: 'work-headache', x: 'work', y: 'headache', group: 'praca', good: -1 },
  { id: 'shiftLen-headache', x: 'shiftLen', y: 'headache', group: 'praca', good: -1 },
  { id: 'headache-mood', x: 'headache', y: 'mood', group: 'zdrowie', good: 1 },
  { id: 'headache-energy', x: 'headache', y: 'energy', group: 'zdrowie', good: 1 },
  { id: 'work-backPain', x: 'work', y: 'backPain', group: 'praca', good: -1 },
  { id: 'shiftLen-backPain', x: 'shiftLen', y: 'backPain', group: 'praca', good: -1 },
  { id: 'screen-backPain', x: 'screen', y: 'backPain', group: 'zdrowie', good: -1 },
  { id: 'steps-backPain', x: 'steps', y: 'backPain', group: 'zdrowie', good: -1 },
  { id: 'sleep-backPain', x: 'sleep', y: 'backPain', group: 'zdrowie', good: -1 },
  { id: 'backPain-mood', x: 'backPain', y: 'mood', group: 'zdrowie', good: 1 },
  { id: 'steps-legPain', x: 'steps', y: 'legPain', group: 'zdrowie', good: -1 },
  { id: 'steps-legPain-next', x: 'steps', y: 'legPain', lag: 1, group: 'zdrowie', good: -1, label: { hi: 'Po dniu z 8 000+ kroków', lo: 'po dniu z mniej niż 5 000', short: ['Po 8 000+', 'Po < 5 000'] } },
  { id: 'work-legPain', x: 'work', y: 'legPain', group: 'praca', good: -1 },
  { id: 'shiftLen-legPain', x: 'shiftLen', y: 'legPain', group: 'praca', good: -1 },
  { id: 'legPain-steps', x: 'legPain', y: 'steps', group: 'zdrowie', good: 1 },
  // Brzuch i zęby (2026-12-23). Jedzenie znamy z zakupów (paragony), więc zdania mówią „kupione”, nie „zjedzone”.
  { id: 'fastfood-bellyPain', x: 'fastfood', y: 'bellyPain', group: 'zdrowie', good: -1 },
  { id: 'fastfood-bellyPain-next', x: 'fastfood', y: 'bellyPain', lag: 1, group: 'zdrowie', good: -1, label: { hi: 'Dzień po jedzeniu na mieście', lo: 'po dniu bez', short: ['Po mieście', 'Bez'] } },
  { id: 'sweets-bellyPain', x: 'sweets', y: 'bellyPain', lag: 1, group: 'zdrowie', good: -1 },
  { id: 'dairy-bellyPain', x: 'dairy', y: 'bellyPain', group: 'zdrowie', good: -1 },
  { id: 'dairy-bellyPain-next', x: 'dairy', y: 'bellyPain', lag: 1, group: 'zdrowie', good: -1, label: { hi: 'Dzień po kupieniu nabiału', lo: 'po dniu bez', short: ['Po nabiale', 'Bez'] } },
  { id: 'ready-bellyPain', x: 'ready', y: 'bellyPain', group: 'zdrowie', good: -1 },
  { id: 'sleep-bellyPain', x: 'sleep', y: 'bellyPain', group: 'zdrowie', good: -1 },
  { id: 'work-bellyPain', x: 'work', y: 'bellyPain', group: 'praca', good: -1 },
  { id: 'shiftLen-bellyPain', x: 'shiftLen', y: 'bellyPain', group: 'praca', good: -1 },
  { id: 'bellyPain-mood', x: 'bellyPain', y: 'mood', group: 'zdrowie', good: 1 },
  { id: 'bellyPain-energy', x: 'bellyPain', y: 'energy', group: 'zdrowie', good: 1 },
  { id: 'bellyPain-sleepQ', x: 'bellyPain', y: 'sleepQ', lag: 1, group: 'sen', good: 1, label: { hi: 'Po dniu z bólem brzucha', lo: 'po dniu bez', short: ['Po bólu brzucha', 'Bez'] } },
  { id: 'sweets-toothache', x: 'sweets', y: 'toothache', lag: 1, group: 'zdrowie', good: -1 },
  { id: 'sleep-toothache', x: 'sleep', y: 'toothache', group: 'zdrowie', good: -1 },
  { id: 'toothache-mood', x: 'toothache', y: 'mood', group: 'zdrowie', good: 1 },
  { id: 'toothache-energy', x: 'toothache', y: 'energy', group: 'zdrowie', good: 1 },
  { id: 'toothache-sleepQ', x: 'toothache', y: 'sleepQ', lag: 1, group: 'sen', good: 1, label: { hi: 'Po dniu z bólem zębów', lo: 'po dniu bez', short: ['Po bólu zębów', 'Bez'] } },
  { id: 'sweets-itch', x: 'sweets', y: 'itch', lag: 1, group: 'zdrowie', good: -1 },
  { id: 'sleep-itch', x: 'sleep', y: 'itch', group: 'zdrowie', good: -1 },
  { id: 'itch-sleepQ', x: 'itch', y: 'sleepQ', lag: 1, group: 'zdrowie', good: 1, label: { hi: 'Po dniu ze swędzeniem', lo: 'po dniu bez', short: ['Po swędzeniu', 'Bez'] } },
  // Telefon: w jakich celach (kategorie) i kiedy — działa też bez humoru i samopoczucia.
  { id: 'social-mood', x: 'social', y: 'mood', group: 'telefon', good: 1 },
  { id: 'social-shop', x: 'social', y: 'shop', group: 'wydatki', good: -1 },
  { id: 'video-sleep', x: 'video', y: 'sleep', lag: 1, group: 'sen', good: 1, label: { hi: 'Po dniu z dużą ilością wideo', lo: 'po dniu z mniejszą', short: ['Po więcej wideo', 'Po mniej'] } },
  { id: 'games-sleep', x: 'games', y: 'sleep', lag: 1, group: 'sen', good: 1, label: { hi: 'Po dniu z grami', lo: 'po dniu bez lub z mniejszą ilością', short: ['Po grach', 'Po mniej gier'] } },
  { id: 'chat-mood', x: 'chat', y: 'mood', group: 'telefon', good: 1 },
  { id: 'work-screen', x: 'work', y: 'screen', group: 'praca', good: -1 },
  { id: 'work-unlocks', x: 'work', y: 'unlocks', group: 'praca', good: 0 },
  { id: 'work-lateEve', x: 'work', y: 'lateEve', group: 'praca', good: -1 },
  { id: 'work-steps', x: 'work', y: 'steps', group: 'praca', good: 1 },
  { id: 'shiftEnd-lateEve', x: 'shiftEnd', y: 'lateEve', group: 'praca', good: -1 },
  { id: 'screen-steps', x: 'screen', y: 'steps', group: 'telefon', good: 1 },
  { id: 'sleep-screen', x: 'sleep', y: 'screen', group: 'telefon', good: -1 },
  // Wypłata i weekend — rytm, który widać nawet bez humoru (2026-12-21, „jak jakiegoś nie będzie”).
  { id: 'payday-spend', x: 'payday', y: 'spend', group: 'wydatki', good: -1 },
  { id: 'payday-shop', x: 'payday', y: 'shop', group: 'wydatki', good: -1 },
  { id: 'payday-fastfood', x: 'payday', y: 'fastfood', group: 'wydatki', good: -1 },
  { id: 'payday-mood', x: 'payday', y: 'mood', group: 'wydatki', good: 1 },
  { id: 'weekend-spend', x: 'weekend', y: 'spend', group: 'wydatki', good: -1 },
  { id: 'weekend-screen', x: 'weekend', y: 'screen', group: 'telefon', good: -1 },
  { id: 'weekend-steps', x: 'weekend', y: 'steps', group: 'energia', good: 1 },
  { id: 'weekend-sleep', x: 'weekend', y: 'sleep', group: 'sen', good: 1 },
  { id: 'weekend-mood', x: 'weekend', y: 'mood', group: 'energia', good: 1 },
];

export interface Insight {
  id: string; group: Group; x: FeatKey; y: FeatKey;
  text: string;            // pełne zdanie
  short: string;           // krótko do kafla
  hi: { mean: number; n: number; label: string };
  lo: { mean: number; n: number; label: string };
  d: number;               // siła efektu (d Cohena, ze znakiem)
  strength: 'słaby' | 'wyraźny' | 'silny';
  tone: 'good' | 'bad' | 'neutral';
  unit: Unit;
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const variance = (xs: number[], m: number) => xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const k = Math.floor(s.length / 2); return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };

export function fmtMin(m: number): string {
  const v = Math.round(m);
  if (v < 60) return `${v} min`;
  const h = Math.floor(v / 60), r = v % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
export function fmtVal(v: number, u: Unit): string {
  switch (u) {
    case 'zł': return `${Math.round(v)} zł`;
    case 'min': return fmtMin(v);
    case 'pkt': return `${v.toFixed(1).replace('.', ',')}/5`;
    case 'h': return `${v.toFixed(1).replace('.', ',')} h`;
    case 'kroków': return `${Math.round(v / 100) * 100} kroków`;
    default: return String(Math.round(v));
  }
}

function compare(hiRaw: number, loRaw: number, u: Unit): string {
  // proporcje z liczb, które user widzi w zdaniu (zaokrąglonych), żeby się zgadzały
  const seen = (x: number) => (u === 'pkt' ? Number(x.toFixed(1)) : u === 'zł' || u === 'min' || u === 'razy' ? Math.round(x) : x);
  const hi = seen(hiRaw), lo = seen(loRaw);
  if (u === 'pkt') { const d = hi - lo; return `${d > 0 ? 'o' : 'o'} ${Math.abs(d).toFixed(1).replace('.', ',')} pkt ${d > 0 ? 'więcej' : 'mniej'}`; }
  if (lo > 0 && hi / lo >= 1.8) return `${(hi / lo).toFixed(1).replace('.', ',')}× więcej`;
  if (hi > 0 && lo / hi >= 1.8) return `${(lo / hi).toFixed(1).replace('.', ',')}× mniej`;
  if (lo === 0 && hi > 0) return 'a bez tego prawie wcale';
  const pct = lo > 0 ? Math.round(((hi - lo) / lo) * 100) : 0;
  return `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`;
}

const VERB: Record<FeatKey, (v: string) => string> = {
  mood: (v) => `humor średnio ${v}`, energy: (v) => `energia średnio ${v}`, sleep: (v) => `śpisz średnio ${v}`,
  steps: (v) => `robisz średnio ${v}`, spend: (v) => `wydajesz średnio ${v} (bez stałych)`, sweets: (v) => `na słodycze i przekąski idzie średnio ${v}`,
  fastfood: (v) => `na jedzenie na mieście idzie średnio ${v}`, shop: (v) => `na zakupy (zmienne) idzie średnio ${v}`,
  work: (v) => `pracujesz średnio ${v}`, screen: (v) => `telefon średnio ${v}`, fun: (v) => `rozrywka w telefonie średnio ${v}`,
  unlocks: (v) => `odblokowujesz średnio ${v} razy`, night: (v) => `w nocy telefon średnio ${v}`, good: (v) => v,
  shiftLen: (v) => `pracujesz średnio ${v}`, shiftStart: (v) => `zaczynasz średnio ${v}`, shiftEnd: (v) => `kończysz średnio ${v}`,
  workSleep: (v) => `przed pracą śpisz średnio ${v}`,
  sleepQ: (v) => `sen oceniasz średnio na ${v}`, feel: (v) => `samopoczucie średnio ${v}`, pain: (v) => `ból średnio ${v}`,
  headache: (v) => `ból głowy średnio ${v}`, backPain: (v) => `ból pleców średnio ${v}`, legPain: (v) => `ból nóg średnio ${v}`, bellyPain: (v) => `ból brzucha średnio ${v}`, toothache: (v) => `ból zębów średnio ${v}`,
  itch: (v) => `swędzenie średnio ${v}`, dairy: (v) => `na nabiał idzie średnio ${v}`, ready: (v) => `na dania gotowe idzie średnio ${v}`,
  lateEve: (v) => `po 22:00 telefon średnio ${v}`, social: (v) => `w społecznościach średnio ${v}`, video: (v) => `wideo średnio ${v}`,
  games: (v) => `gry średnio ${v}`, chat: (v) => `komunikatory średnio ${v}`, payday: (v) => v, weekend: (v) => v,
};

// ── Statystyka (2026-11-22, user: "rozegrać mądrze, żeby nie było bez sensu strzałów na małych
// próbkach"): test t Welcha (różne wariancje i liczności grup) + korekta wielu porównań
// Benjaminiego–Hochberga (testujemy ~30 par naraz — bez korekty część "wzorców" byłaby czystym
// przypadkiem). Do tego minimum dni w każdej grupie i łącznie.
function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200, EPS = 3e-12, FPMIN = 1e-300;
  let c = 1, d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a - 1 + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + 1 + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function lgamma(x: number): number {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x; const tmp0 = x + 5.5; const tmp = tmp0 - (x + 0.5) * Math.log(tmp0);
  let ser = 1.000000000190015;
  for (const c of g) ser += c / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}
/** Regularyzowana niepełna funkcja beta I_x(a, b). */
function ibeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}
/** Podobieństwo dnia do poprzedniego (0…0,9). */
function dayToDay(xs: (number | null | undefined)[]): number {
  const v = xs.filter((x): x is number => x != null), m = mean(v);
  const b = v.reduce((s, x) => s + (x - m) ** 2, 0);
  let a = 0, n = 0;
  for (let i = 1; i < xs.length; i++) { const p = xs[i - 1], q = xs[i]; if (p != null && q != null) { a += (q - m) * (p - m); n++; } }
  return b > 0 && n > 5 ? Math.max(0, Math.min(0.9, (a / n) / (b / v.length))) : 0;
}
/** O ile większy błąd niż przy niezależnych dniach (2026-12-27): sen, humor i kroki są podobne z dnia na dzień, więc
 *  90 dni to mniej niż 90 osobnych obserwacji — bez tego co drugi zestaw losowych danych dawał „wzorzec”. */
export function dayInflation(xs: (number | null | undefined)[], ys: (number | null | undefined)[]): number {
  const r = Math.max(0, dayToDay(xs) * dayToDay(ys));
  return (1 + r) / (1 - r);
}
/** Dwustronne p testu t Welcha; `infl` = dayInflation. */
export function welchP(a: number[], b: number[], infl = 1): number {
  const ma = mean(a), mb = mean(b);
  const va = variance(a, ma) / a.length, vb = variance(b, mb) / b.length;
  const se = Math.sqrt((va + vb) * infl);
  if (!(se > 0)) return ma === mb ? 1 : 0;
  const t = (ma - mb) / se;
  const df = (1 / infl) * (va + vb) ** 2 / ((va * va) / Math.max(1, a.length - 1) + (vb * vb) / Math.max(1, b.length - 1));
  return ibeta(df / (df + t * t), df / 2, 0.5);
}
/** Benjamini–Hochberg: które p przechodzą przy kontroli odsetka fałszywych odkryć `q`. */
export function bhPass(ps: number[], q = 0.1): boolean[] {
  const idx = ps.map((p, i) => [p, i] as const).sort((x, y) => x[0] - y[0]);
  let k = -1;
  idx.forEach(([p], r) => { if (p <= ((r + 1) / ps.length) * q) k = r; });
  const pass = ps.map(() => false);
  for (let r = 0; r <= k; r++) pass[idx[r][1]] = true;
  return pass;
}

const MIN_SYMPTOM_DAYS = 5;
// Kwoty i gry to zwykle zera: „w dniu wypłaty 0 zł na mieście” z 9 dni to traf, nie wzorzec (2026-12-27).
const MOSTLY_ZERO = new Set<FeatKey>(['fastfood', 'sweets', 'shop', 'spend', 'games', 'dairy', 'ready']);
const MIN_STRONG_DAYS = 30;
/** Wzorce: min. `minPerGroup` dni w każdej grupie i `minTotal` łącznie, test Welcha + korekta BH. */
export function computeInsights(days: DayFeat[], pairs: PairDef[] = PAIRS, minPerGroup = 5, minTotal = 14): Insight[] {
  const cand: (Insight & { p: number })[] = [];
  for (const p of pairs) {
    const split = SPLIT[p.x];
    if (!split) continue;
    const xs = days.map((d) => d.v[p.x]).filter((x): x is number => x != null);
    if (xs.length < minTotal) continue;
    const med = median(xs);
    const hi: number[] = [], lo: number[] = [];
    const sx: (number | null)[] = [], sy: (number | null)[] = [];
    days.forEach((d, i) => {
      const x = d.v[p.x];
      const yDay = days[i + (p.lag ?? 0)];
      const y = yDay?.v[p.y];
      const side = x == null || y == null ? null : split.hi(x, med);
      sx.push(side == null ? null : side ? 1 : 0); sy.push(side == null ? null : y!);
      if (side == null || y == null) return;
      (side ? hi : lo).push(y);
    });
    if (hi.length < minPerGroup || lo.length < minPerGroup || hi.length + lo.length < minTotal) continue;
    // Dolegliwość musi wystąpić w min. 5 dniach (razem w obu grupach): 1–2 dni to przypadek, a pary bez żadnego
    // wpisu (np. nigdy nie bolały zęby) tylko zaostrzałyby korektę BH dla pozostałych wzorców (2026-12-23).
    if ((p.y === 'pain' || (BODY_KEYS as readonly string[]).includes(p.y)) && [...hi, ...lo].filter((y) => y > 0).length < MIN_SYMPTOM_DAYS) continue;
    const mh = mean(hi), ml = mean(lo);
    const sd = Math.sqrt(((hi.length - 1) * variance(hi, mh) + (lo.length - 1) * variance(lo, ml)) / Math.max(1, hi.length + lo.length - 2));
    const some = (l: number[]) => l.filter((y) => y > 0).length;
    if (MOSTLY_ZERO.has(p.y) && (Math.min(some(hi), some(lo)) < 2 || some(hi) + some(lo) < 8)) continue;
    const pv = welchP(hi, lo, dayInflation(sx, sy));
    const d = sd > 0 ? (mh - ml) / sd : 0;
    const u = UNIT[p.y];
    const hiL = p.label?.hi ?? split.hiLabel(med), loL = p.label?.lo ?? split.loLabel(med);
    const up = mh > ml;
    const tone = p.good === 0 ? 'neutral' : (up ? p.good > 0 : p.good < 0) ? 'good' : 'bad';
    cand.push({
      id: p.id, group: p.group, x: p.x, y: p.y,
      text: `${tr(hiL)} ${tr(VERB[p.y](fmtVal(mh, u)))}, ${tr(loL)} ${tr(fmtVal(ml, u))} — ${tr(compare(mh, ml, u))}.`,
      short: shortText(tr(hiL).replace(/,$/, ''), tr(OUTCOME[p.y]), compare(mh, ml, u)),
      hi: { mean: mh, n: hi.length, label: (p.label?.short ?? split.short)[0] }, lo: { mean: ml, n: lo.length, label: (p.label?.short ?? split.short)[1] },
      d, strength: 'słaby', tone, unit: u, p: pv,
    });
  }
  // korekta liczona po WSZYSTKICH przetestowanych parach (także tych bez różnicy)
  const pass = bhPass(cand.map((c) => c.p));
  const shown = cand.filter((c, i) => pass[i] && Math.abs(c.d) >= 0.4 && Math.abs(c.hi.mean - c.lo.mean) >= MIN_DIFF[c.y]);
  return dropTwins(shown)
    .map(({ p, ...c }) => ({ ...c, strength: (Math.abs(c.d) >= 0.8 && p < 0.01 && c.hi.n + c.lo.n >= MIN_STRONG_DAYS ? 'silny' : Math.abs(c.d) >= 0.5 && p < 0.05 ? 'wyraźny' : 'słaby') as Insight['strength'] }))
    .sort((a, b) => Math.abs(b.d) * Math.sqrt(Math.min(b.hi.n, b.lo.n)) - Math.abs(a.d) * Math.sqrt(Math.min(a.hi.n, a.lo.n)));
}

const PAIN_PLACES = new Set<FeatKey>(['headache', 'backPain', 'legPain', 'bellyPain', 'toothache']);
/** To samo dwa razy (2026-12-27): „ból” i „ból głowy” z tych samych dni, albo para w obie strony (kroki ↔ ból nóg). */
function dropTwins<T extends Pick<Insight, 'id' | 'x' | 'y' | 'd' | 'hi' | 'lo'>>(list: T[]): T[] {
  const lagged = (c: T) => !!PAIRS.find((p) => p.id === c.id)?.lag;
  return list.filter((c) => {
    if (c.x === 'pain' && list.some((o) => PAIN_PLACES.has(o.x) && o.y === c.y && o.hi.n === c.hi.n && lagged(o) === lagged(c))) return false;
    if (c.y === 'pain' && list.some((o) => PAIN_PLACES.has(o.y) && o.x === c.x && o.hi.mean === c.hi.mean && lagged(o) === lagged(c))) return false;
    return lagged(c) || !list.some((o) => o !== c && o.x === c.y && o.y === c.x && !lagged(o) && (Math.abs(o.d) > Math.abs(c.d) || (Math.abs(o.d) === Math.abs(c.d) && o.id < c.id)));
  });
}

/** Ile dni jakich danych mamy (stan pusty: co jeszcze zbierać). */
export function coverage(days: DayFeat[]): Record<'humor' | 'sen' | 'zdrowie' | 'wydatki' | 'praca' | 'telefon', number> {
  const c = (k: FeatKey) => days.filter((d) => d.v[k] != null).length;
  return {
    humor: c('mood'), sen: days.filter((d) => d.v.sleep != null || d.v.sleepQ != null).length, zdrowie: days.filter((d) => d.v.feel != null || (d.v.pain ?? 0) > 0 || (d.v.itch ?? 0) > 0).length,
    wydatki: c('spend'), praca: days.filter((d) => (d.v.work ?? 0) > 0).length, telefon: c('screen'),
  };
}
