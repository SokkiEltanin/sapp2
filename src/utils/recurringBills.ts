import type { Expense } from '@/types/finances';
import type { Subscription, BillingCycle } from '@/types/subscriptions';
import { addMonthsClipped, addYearsClipped, ymdLocal } from '@/utils/dateMath';
import { pendingFxOf, type PendingFx } from '@/utils/fx';

// Port z sapp (src/utils/recurringBills.ts). Słownik rachunków + dopasowanie tekstu
// (`looksLikeBill`/`billTagFor`) — logika 1:1, bez zmian. 2026-11-09 (user: "czy w
// sapp mozemy eksportować szablony te do łapania powiadomien i stałych... zeby w
// kafelku w stałych opłatach zaznaczyć kiedy co musimy opłacić") — DOŁĄCZONA tu też
// subskrypcyjna część portu (`advanceNextBillingDate`/`rollOverdueSubscription`/
// `isDurationExpired` + nowe `upcomingSubscriptions`/`nextDueSubscription` dla
// kafli), bo jest to DOKŁADNIE ten gap, który poprzedni komentarz w tym pliku już
// flagował jako odłożony na później ("dorzucimy to gdy ten ekran faktycznie
// powstanie" — patrz src/types/subscriptions.ts po pełny opis co z sapp'owej
// Subskrypcji portowane, a co ŚWIADOMIE nie (bank-auto-matching, martwa-sub UI,
// realne powiadomienia-przypomnienia).
//
// `detectRecurringBills`/`nextBillingDate`/`upcomingPayments` DOŁĄCZONE 2026-11-09
// (user: "a nie jest git w finansach ta ostatnia platnosc najbliższą ma być
// automatyczna po stałych i subskrypcjach łapać czy cos ma przewidywać stale
// kiedy sa") — pierwsza wersja Subskrypcji CELOWO nie portowała
// `detectRecurringBills` ("sapp2 w v1 dostaje tylko RĘCZNE dodawanie
// subskrypcji"), ale "Najbliższa opłata" licząca WYŁĄCZNIE ręcznie dodane
// Subskrypcje pomijała rachunki, które user loguje jako zwykłe wydatki (czynsz,
// prąd...) bez zakładania im osobnej Subskrypcji — dokładnie to user tu
// zgłasza. Teraz: rachunek rozpoznany (`billTagFor`) w ≥2 odrębnych miesiącach
// dostaje PRZEWIDYWANY termin (dzień miesiąca z ostatniego wystąpienia,
// `nextBillingDate`) bez potrzeby ręcznego zakładania Subskrypcji — `upcoming-
// Payments` łączy to z realnymi Subskrypcjami w jedną, posortowaną listę.
//
// Kwota przewidywanej płatności — POPRAWIONA 2026-11-11 (user, patrząc na
// "Najbliższe eventy": "czemu mi na dole pokazuje czynsz mieszkanie, i tam
// zła Kwota?... a tak to widać ile płace z historii finansów") —
// pierwsza wersja liczyła ŚREDNIĄ ze WSZYSTKICH historycznych kwot tego
// typu rachunku (`avgAmount`), co przy normalnej zmienności (podwyżka,
// jednorazowa korekta) dawało liczbę, która nie odpowiadała ŻADNEJ realnej
// płatności. Teraz `lastAmount` — kwota z OSTATNIEGO realnego wystąpienia,
// dokładnie ta sama logika co `dayOfMonth` już ma (patrz niżej).
//
// `icon` = nazwa komponentu z `lucide-react-native`, rozwiązywana dynamicznie tam
// gdzie potrzebna (ten sam wzorzec co w sapp) — Internet/Prąd/Gaz/Woda dostają WŁASNĄ
// ikonę zamiast dziedziczyć jedną wspólną "dom".
export const BILL_TYPES: { match: string[]; name: string; tag: string; icon: string }[] = [
  { match: ['czynsz', 'mieszkanie', 'administr', 'adm ', 'spółdziel', 'spoldziel', 'wspólnot', 'wspolnot'], name: 'Czynsz / mieszkanie', tag: 'czynsz', icon: 'Home' },
  { match: ['prąd', 'prad', 'pge', 'tauron', 'energa', 'enea', 'energia elektr'], name: 'Prąd', tag: 'prąd', icon: 'Zap' },
  { match: ['internet', 'play', 'upc', 'vectra', 'netia', 'inea', 'światłowód', 'swiatlowod', 'wi-fi', 'wifi'], name: 'Internet', tag: 'internet', icon: 'Wifi' },
  { match: ['gaz '], name: 'Gaz', tag: 'gaz', icon: 'Flame' },
  { match: ['woda', 'ścieki', 'scieki', 'wod-kan'], name: 'Woda', tag: 'woda', icon: 'Droplet' },
  { match: ['ogrzewani', 'ciepł', 'cieplo'], name: 'Ogrzewanie', tag: 'ogrzewanie', icon: 'Thermometer' },
  { match: ['ubezpiecz'], name: 'Ubezpieczenie', tag: 'ubezpieczenie', icon: 'Shield' },
  { match: ['abonament', 'telefon'], name: 'Telefon / abonament', tag: 'telefon', icon: 'Phone' },
];

// Dopasowanie (2026-11-16, user: "prądu mi nie łapie po tagach — pge, PGE, prąd; internet,
// play PLAY też nie"): (1) krótkie słowa (≤4 litery: pge, play, upc, gaz, adm…) tylko jako
// CAŁE słowo — "play" nie łapie "playstation", "gaz" nie łapie "gazeta"; dłuższe jako
// fragment ("energia elektr…"). (2) Ogólny "Czynsz / mieszkanie" sprawdzany OSTATNI —
// import ze starej appki dał rachunkom tag "mieszkanie" (housing), więc PGE z tym tagiem
// lądowało w Czynszu zamiast w Prądzie. (3) "Google Play" to nie internet.
const WORD = 'a-z0-9ąćęłńóśźż';
const wordRe = new Map<string, RegExp>();
function hits(hay: string, m: string): boolean {
  const t = m.trim();
  if (t.length > 4) return hay.includes(t);
  let re = wordRe.get(t);
  // słowa ze słownika to same litery — bez escapowania
  if (!re) { re = new RegExp(`(^|[^${WORD}])${t}($|[^${WORD}])`); wordRe.set(t, re); }
  return re.test(hay);
}
const MATCH_ORDER = [...BILL_TYPES.filter((b) => b.tag !== 'czynsz'), ...BILL_TYPES.filter((b) => b.tag === 'czynsz')];
// Te same opisy sprawdzane są setki razy (najbliższe opłaty, tabela, trend, tempo miesiąca) → wynik na tekst w pamięci.
const typeCache = new Map<string, (typeof BILL_TYPES)[number] | null>();
function billTypeOf(text: string) {
  const known = typeCache.get(text);
  if (known !== undefined) return known;
  const hay = text.toLowerCase().replace(/google play/g, ' ');
  const t = MATCH_ORDER.find((bt) => bt.match.some((m) => hits(hay, m))) ?? null;
  if (typeCache.size > 20_000) typeCache.clear();
  typeCache.set(text, t);
  return t;
}

// Czy tekst (note + storeName + tags złączone) brzmi jak rachunek stały.
export function looksLikeBill(text: string): boolean {
  return !!billTypeOf(text);
}

// Który BILL_TYPE (jeśli jakiś) pasuje do wydatku — sprawdzane po note + storeName +
// tags, więc wydatek z samym storeName="PGE" (bez note/tagu) i tak złapie "Prąd".
export function billTagFor(e: { note?: string; storeName?: string; tags?: string[] }): { tag: string; name: string; icon: string } | null {
  const t = billTypeOf(`${e.note ?? ''} ${e.storeName ?? ''} ${(e.tags ?? []).join(' ')}`);
  return t ? { tag: t.tag, name: t.name, icon: t.icon } : null;
}

// Port 1:1 sapp's `advanceNextBillingDate` (day-overflow-safe — patrz dateMath.ts).
// `day` = właściwy dzień miesiąca (31.): po lutym opłata wraca na 31., zamiast zostać na 28. (2026-12-26).
const daysIn = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
export function advanceNextBillingDate(current: string, cycle: BillingCycle, day?: number): string {
  const start = new Date(`${current}T00:00:00`);
  let d = start;
  switch (cycle) {
    case 'weekly':    d = new Date(start); d.setDate(d.getDate() + 7); break;
    case 'monthly':   d = addMonthsClipped(start, 1); break;
    case 'bimonthly': d = addMonthsClipped(start, 2); break;
    case 'quarterly': d = addMonthsClipped(start, 3); break;
    case 'halfyearly': d = addMonthsClipped(start, 6); break;
    case 'yearly':    d = addYearsClipped(start, 1); break;
  }
  if (day && cycle !== 'weekly' && start.getDate() === Math.min(day, daysIn(start))) d.setDate(Math.min(day, daysIn(d)));
  return ymdLocal(d);
}

// Cicho przesuwa zaległą `nextBillingDate` w przyszłość (bez pytania usera — ten
// sam wybór co sapp: dopytywanie "czy opłaciłeś?" dwa razy dziennie było
// uciążliwe). `null` gdy sub nie jest zaległa. `missedCycles` tylko PRZYRASTA
// tutaj — jeśli/kiedy sapp2 dostanie bank-auto-match dla subskrypcji, zerowanie
// będzie tam, analogicznie do sapp's bankCommit.ts (na razie: czyste dane, bez
// UI "martwa subskrypcja", patrz types/subscriptions.ts).
export const billingDayOf = (s: Pick<Subscription, 'nextBillingDate' | 'billingDay'>): number => {
  const d = new Date(`${s.nextBillingDate}T00:00:00`);
  return s.billingDay && d.getDate() === Math.min(s.billingDay, daysIn(d)) ? s.billingDay : d.getDate();
};
export const OVERDUE_GRACE_DAYS = 10;
export function rollOverdueSubscription(
  sub: Pick<Subscription, 'nextBillingDate' | 'billingCycle' | 'missedCycles' | 'billingDay'>,
  todayISO: string,
  toFuture = false, // import z innej appki: bez zaległości, od razu najbliższy przyszły termin
): { nextBillingDate: string; missedCycles: number; billingDay?: number } | null {
  // Termin z ostatnich OVERDUE_GRACE_DAYS (łącznie z dzisiejszym) zostaje — nieopłacony ma wisieć jako
  // „zaległy”, a nie cicho przeskakiwać na kolejny miesiąc (2026-12-10, user: „prąd dziś nieopłacony,
  // a pokazało, że opłacony”). Opłacony przesuwa `upcomingPayments` przez `paidBy`.
  const grace = new Date(`${todayISO}T00:00:00`); grace.setDate(grace.getDate() - OVERDUE_GRACE_DAYS);
  if (sub.nextBillingDate >= ymdLocal(grace)) return null;
  let next = sub.nextBillingDate;
  let missed = 0;
  const day = billingDayOf(sub);
  do { next = advanceNextBillingDate(next, sub.billingCycle, day); missed++; } while (toFuture ? next <= todayISO : next < ymdLocal(grace));
  return { nextBillingDate: next, missedCycles: (sub.missedCycles ?? 0) + missed, ...(day > 28 ? { billingDay: day } : {}) };
}

// Port 1:1 sapp's `isDurationExpired` — subskrypcja z ograniczonym czasem trwania
// (np. "3 mies. próbnie") kwalifikuje się do auto-wyłączenia.
export function isDurationExpired(sub: Pick<Subscription, 'durationMonths' | 'startDate' | 'endDate'>, now: Date = new Date()): boolean {
  if (sub.endDate) return sub.endDate < ymdLocal(now);
  if (!sub.durationMonths || sub.durationMonths === 0 || !sub.startDate) return false;
  const end = addMonthsClipped(new Date(`${sub.startDate}T00:00:00`), sub.durationMonths);
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  return end <= today;
}

// Ostatni dzień trwania (YYYY-MM-DD) albo null = bezterminowo — `endDate`
// wprost, inaczej start + N miesięcy (dzień przed rocznicą).
export function subscriptionEndDate(sub: Pick<Subscription, 'durationMonths' | 'startDate' | 'endDate'>): string | null {
  if (sub.endDate) return sub.endDate;
  if (!sub.durationMonths || !sub.startDate) return null;
  const end = addMonthsClipped(new Date(`${sub.startDate}T00:00:00`), sub.durationMonths);
  end.setDate(end.getDate() - 1);
  return ymdLocal(end);
}

export interface UpcomingSubscription {
  sub: Subscription;
  daysUntil: number; // ujemne = zaległa (nie powinno się zdarzyć po rollOverdueSubscription, ale defensywnie)
}

// Aktywne subskrypcje posortowane po najbliższej płatności — zasila "Najbliższa
// opłata" (Finanse) i Dashboard's "Stałe opłaty" wśród "Najbliższych eventów".
export function upcomingSubscriptions(subs: Subscription[], now: Date = new Date()): UpcomingSubscription[] {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  return subs
    .filter((s) => s.active && !(subscriptionEndDate(s) && s.nextBillingDate > subscriptionEndDate(s)!))
    .map((sub) => ({ sub, daysUntil: Math.round((new Date(`${sub.nextBillingDate}T00:00:00`).getTime() - today.getTime()) / 86400000) }))
    .sort((a, b) => a.daysUntil - b.daysUntil);
}

export function nextDueSubscription(subs: Subscription[], now: Date = new Date()): UpcomingSubscription | null {
  return upcomingSubscriptions(subs, now)[0] ?? null;
}

export interface BillCandidate {
  tag: string;
  name: string;
  icon: string;
  // Kwota do przewidzenia następnej płatności — kwota z OSTATNIEGO
  // wystąpienia, NIE średnia z całej historii (2026-11-11, user: "czemu mi
  // na dole pokazuje czynsz mieszkanie i tam zła kwota... a tak to widać
  // ile płacę z historii finansów" — avgAmount [stara wersja] mieszał
  // zwykłą zmienność kwot w jedną uśrednioną liczbę, która nie odpowiadała
  // żadnej realnej płatności; user oczekuje konkretnej, realnej ostatniej
  // kwoty, nie statystyki).
  lastAmount: number;
  months: number;     // distinct months it appeared in
  lastDate: string;   // YYYY-MM-DD
  everyMonths?: number; // co ile miesięcy (brak = co miesiąc) — ubezpieczenie raz w roku, woda co kwartał
  dayOfMonth: number; // day to predict the next occurrence on (from the last one)
  // 'bill' = rachunek z BILL_TYPES (czynsz/prąd...), 'subscription' = serwis z
  // SUB_SERVICES albo ogólnie powtarzalna płatność u tego samego sprzedawcy.
  kind?: 'bill' | 'subscription';
}

// Subskrypcje (2026-11-12, user: "do najbliższych płatności dodaj jeszcze
// subskrypcję itp"). Znane serwisy wystarczy zobaczyć RAZ w ostatnich ~2 mies.
// (to prawie zawsze abonament); `tag` = klucz bez spacji, idzie też jako tag
// prefillu "Dodaj jako stałą opłatę".
export const SUB_SERVICES: { match: string[]; name: string; tag: string; icon: string }[] = [
  { match: ['netflix'], name: 'Netflix', tag: 'netflix', icon: 'Tv' },
  { match: ['spotify'], name: 'Spotify', tag: 'spotify', icon: 'Music' },
  { match: ['youtube', 'google *youtube', 'yt premium'], name: 'YouTube Premium', tag: 'youtube', icon: 'Tv' },
  { match: ['disney'], name: 'Disney+', tag: 'disney', icon: 'Tv' },
  { match: ['hbo', 'max.com', 'hbomax'], name: 'Max (HBO)', tag: 'max', icon: 'Tv' },
  { match: ['prime video', 'amazon prime', 'primevideo'], name: 'Prime Video', tag: 'prime', icon: 'Tv' },
  { match: ['canal+', 'canal plus'], name: 'Canal+', tag: 'canalplus', icon: 'Tv' },
  { match: ['skyshowtime'], name: 'SkyShowtime', tag: 'skyshowtime', icon: 'Tv' },
  { match: ['apple.com/bill', 'icloud', 'apple music'], name: 'Apple / iCloud', tag: 'apple', icon: 'Cloud' },
  { match: ['google one', 'google storage'], name: 'Google One', tag: 'googleone', icon: 'Cloud' },
  { match: ['openai', 'chatgpt'], name: 'ChatGPT', tag: 'chatgpt', icon: 'Bot' },
  { match: ['anthropic', 'claude.ai'], name: 'Claude', tag: 'claude', icon: 'Bot' },
  { match: ['xbox', 'game pass'], name: 'Xbox Game Pass', tag: 'xbox', icon: 'Gamepad2' },
  { match: ['playstation', 'psn'], name: 'PlayStation Plus', tag: 'psplus', icon: 'Gamepad2' },
  { match: ['tidal'], name: 'Tidal', tag: 'tidal', icon: 'Music' },
  { match: ['audioteka', 'storytel', 'legimi', 'empik go'], name: 'Audiobooki / e-booki', tag: 'ksiazki', icon: 'BookOpen' },
  { match: ['zdrofit', 'cityfit', 'city fit', 'calypso', 'just gym', 'justgym', 'smartgym', 'fitness', 'siłownia', 'silownia', 'multisport', 'medicover sport'], name: 'Siłownia / karnet', tag: 'silownia', icon: 'Dumbbell' },
];

export function subServiceFor(e: { note?: string; storeName?: string; tags?: string[] }): { tag: string; name: string; icon: string } | null {
  const hay = `${e.note ?? ''} ${e.storeName ?? ''} ${(e.tags ?? []).join(' ')}`.toLowerCase();
  const t = SUB_SERVICES.find((sv) => sv.match.some((m) => hay.includes(m)));
  return t ? { tag: t.tag, name: t.name, icon: t.icon } : null;
}

// Sklepy codzienne — nawet jeśli raz w miesiącu wydasz tam podobną kwotę, to
// nie abonament (ogólne wykrywanie niżej je pomija).
const NOT_RECURRING = /lidl|biedronka|kaufland|auchan|carrefour|żabka|zabka|aldi|netto|dino|stokrotka|lewiatan|rossmann|hebe|orlen|shell|\bbp\b|circle|moya|lotos|amic|mcdonald|kfc|uber|bolt|allegro|pyszne|glovo|wolt|apteka|blik/;
const DAY_MS = 86400000;

// Port z sapp's `detectRecurringBills` — rachunki, które user loguje ręcznie co
// miesiąc (czynsz, prąd, internet...) BEZ założenia im osobnej Subskrypcji.
// Potrzebuje ≥2 odrębnych miesięcy, żeby uznać coś za cykliczne (jedno
// wystąpienie to zbyt mało, żeby zgadywać dzień miesiąca). Pomija typ już
// pokryty przez AKTYWNĄ Subskrypcję z pasującym tagiem/nazwą — ten sam rachunek
// nie ma liczyć się podwójnie w `upcomingPayments` niżej.
/** Co ile miesięcy: mediana odstępów między miesiącami z płatnością (jeden miesiąc = co miesiąc). */
const everyOf = (months: Set<string>): number => {
  const idx = [...months].sort().map((m) => +m.slice(0, 4) * 12 + +m.slice(5, 7));
  const gaps = idx.slice(1).map((x, i) => x - idx[i]).sort((a, b) => a - b);
  return gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)] : 1;
};
/** Znany serwis (Netflix): przerwa w płaceniu to nie rzadszy cykl — rok z jednego odstępu, inny dopiero z dwóch równych. */
const everyOfService = (months: Set<string>): number => {
  const idx = [...months].sort().map((m) => +m.slice(0, 4) * 12 + +m.slice(5, 7));
  const gaps = idx.slice(1).map((x, i) => x - idx[i]);
  if (gaps.length === 1) return gaps[0] >= 11 && gaps[0] <= 13 ? 12 : 1;
  const every = everyOf(months);
  return gaps.filter((g) => g === every).length >= 2 ? every : 1;
};
/** Dzień rachunku 1–31 (2026-12-31: czynsz płacony ostatniego dnia miał zawsze termin 28.). 28 lutego po 31 stycznia to dalej 31. */
const dayOfBill = (g: { lastDate: string; prevDate?: string }): number => {
  const n = (x?: string) => (x ? Number(x.slice(8, 10)) : 0);
  const d = n(g.lastDate) || 10;
  return d === daysIn(new Date(`${g.lastDate}T00:00:00`)) ? Math.max(d, n(g.prevDate)) : d;
};
const dueIn = (y: number, m: number, day: number) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));
export function detectRecurringBills(expenses: Expense[], subs: Subscription[], dismissed: readonly string[] = [], now: Date = new Date()): BillCandidate[] {
  const byTag: Record<string, { months: Set<string>; lastDate: string; prevDate?: string; lastAmount: number }> = {};
  const raw: Record<string, { date: string; amount: number }[]> = {};
  for (const e of expenses) {
    if (e.type === 'income' || e.fvOverride === 'transfer' || e.payroll) continue; // przelew własny to nie rachunek
    const t = billTagFor(e);
    if (!t) continue;
    const date = (e.date ?? '').slice(0, 10);
    if (!date) continue;
    (raw[t.tag] ??= []).push({ date, amount: e.amount });
  }
  // Odstające kwoty (2026-12-09, user: „nie opłaciłem prądu, a zniknął”): czynsz 2136 zł z „prąd” w opisie nie
  // jest płatnością za prąd (~160 zł) — liczą się wpisy w 0,4–2,5× mediany, reszta nie przesuwa terminu.
  for (const [tag, list] of Object.entries(raw)) {
    const am = list.map((x) => x.amount).sort((a, b) => a - b);
    const med = am[Math.floor(am.length / 2)];
    for (const x of list) {
      if (list.length >= 3 && med > 0 && (x.amount < med * 0.4 || x.amount > med * 2.5)) continue;
      const g = (byTag[tag] ??= { months: new Set(), lastDate: '', lastAmount: 0 });
      g.months.add(x.date.slice(0, 7));
      if (x.date > g.lastDate) { g.prevDate = g.lastDate; g.lastDate = x.date; g.lastAmount = x.amount; }
    }
  }

  const out: BillCandidate[] = [];
  for (const t of BILL_TYPES) {
    const g = byTag[t.tag];
    if (!g || g.months.size < 2) continue;
    if (dismissed.includes(t.tag)) continue; // user: "to nie stała opłata"
    if (subs.some((s) => blocks(s, g.lastDate) && ((s.tags ?? []).includes(t.tag) || s.name.toLowerCase().includes(t.tag) || billTypeOf(s.name)?.tag === t.tag))) continue;
    // Rzadsze rachunki (ubezpieczenie raz w roku) przewidywało co miesiąc; dawno nieopłacane — wciąż (2026-12-26).
    const every = everyOf(g.months);
    if (now.getTime() - new Date(`${g.lastDate}T12:00:00`).getTime() > (every + 1) * 31 * DAY_MS) continue;
    out.push({
      tag: t.tag, name: t.name, icon: t.icon, lastAmount: g.lastAmount, months: g.months.size, ...(every > 1 ? { everyMonths: every } : {}),
      lastDate: g.lastDate, dayOfMonth: dayOfBill(g),
      kind: 'bill',
    });
  }
  return [...out, ...detectRecurringSubscriptions(expenses, subs, dismissed, now)].sort((a, b) => b.months - a.months);
}

// Wstrzymana albo zakończona opłata też zasłania „Wykryte” (2027-01-02: wstrzymany internet od razu wracał niżej jako wykryty),
// dopóki po wstrzymaniu nie przyjdzie nowa płatność.
const blocks = (s: Subscription, lastPaid: string): boolean => {
  if (s.active) return true;
  const stop = [subscriptionEndDate(s), s.updatedAt ? ymdLocal(new Date(s.updatedAt)) : null].filter((x): x is string => !!x).sort()[0];
  return !!stop && lastPaid <= stop;
};

// Subskrypcje z historii: (1) znane serwisy (SUB_SERVICES) — wystarczy 1 raz w
// ostatnich 62 dniach; (2) OGÓLNIE: ten sam sprzedawca (pierwsze słowo nazwy) w
// ≥3 różnych miesiącach, ~raz w miesiącu (≤1,34 płatności/mies.), kwoty w ±15%
// mediany, ostatnia w ostatnich 62 dniach (inaczej pewnie anulowana).
function detectRecurringSubscriptions(expenses: Expense[], subs: Subscription[], dismissed: readonly string[], now: Date): BillCandidate[] {
  const recentCut = new Date(now.getTime() - 62 * DAY_MS).toISOString().slice(0, 10);
  const covered = (tag: string, name: string, last = '') => subs.some((sb) => blocks(sb, last) && (
    (sb.tags ?? []).some((t) => t.toLowerCase() === tag) || subServiceFor({ note: sb.name })?.tag === tag || sb.name.toLowerCase().includes(tag) || sb.name.toLowerCase().includes(name.toLowerCase())));
  type G = { name: string; icon: string; months: Set<string>; count: number; amounts: number[]; lastDate: string; prevDate?: string; lastAmount: number };
  const known: Record<string, G> = {};
  const generic: Record<string, G> = {};
  for (const e of expenses) {
    if (e.type === 'income' || e.fvOverride === 'transfer' || e.payroll || billTagFor(e)) continue; // potrącenie z wypłaty to nie rachunek (2026-12-29: LuxMed był „zaległy”)
    const date = (e.date ?? '').slice(0, 10);
    if (!date || !(e.amount > 0)) continue;
    const sv = subServiceFor(e);
    let g: G;
    if (sv) {
      g = (known[sv.tag] ??= { name: sv.name, icon: sv.icon, months: new Set(), count: 0, amounts: [], lastDate: '', lastAmount: 0 });
    } else {
      const store = (e.storeName || e.note || '').trim();
      const key = store.toLowerCase().split(/\s+/)[0]?.replace(/[^a-z0-9ąćęłńóśźż.+]/g, '') ?? '';
      if (key.length < 3 || NOT_RECURRING.test(store.toLowerCase()) || e.fvOverride === 'food' || (e.receiptItems?.length ?? 0) > 1) continue;
      g = (generic[key] ??= { name: store.split(/\s+/).slice(0, 2).join(' '), icon: 'Repeat', months: new Set(), count: 0, amounts: [], lastDate: '', lastAmount: 0 });
    }
    g.months.add(date.slice(0, 7)); g.count++; g.amounts.push(e.amount);
    if (date > g.lastDate) { g.prevDate = g.lastDate; g.lastDate = date; g.lastAmount = e.amount; }
  }
  const out: BillCandidate[] = [];
  const push = (tag: string, g: G, every = everyOf(g.months)) => out.push({
    tag, name: g.name, icon: g.icon, lastAmount: g.lastAmount, months: g.months.size, lastDate: g.lastDate, ...(every > 1 ? { everyMonths: every } : {}),
    dayOfMonth: dayOfBill(g), kind: 'subscription',
  });
  for (const [tag, g] of Object.entries(known)) {
    // Serwis płacony raz w roku (2026-12-27: Amazon Prime przewidywany co miesiąc) — świeżość liczona od jego odstępu.
    const every = everyOfService(g.months);
    const cut = every > 1 ? new Date(now.getTime() - (every + 1) * 31 * DAY_MS).toISOString().slice(0, 10) : recentCut;
    if (g.lastDate < cut || dismissed.includes(tag) || covered(tag, g.name, g.lastDate)) continue;
    push(tag, g, every);
  }
  for (const [tag, g] of Object.entries(generic)) {
    if (g.months.size < 3 || g.count > g.months.size * 1.34 || g.lastDate < recentCut) continue;
    if (dismissed.includes(tag) || covered(tag, g.name, g.lastDate)) continue;
    const sorted = [...g.amounts].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    if (!g.amounts.every((a) => Math.abs(a - med) <= med * 0.15)) continue;
    push(tag, g);
  }
  return out;
}

// Port 1:1 sapp's `nextBillingDate` — najbliższe wystąpienie dnia miesiąca (ten
// miesiąc, jeśli jeszcze nie minął, inaczej następny). `dayOfMonth` przychodzi
// zawsze przycięty do 1-28 (patrz `detectRecurringBills` wyżej), więc `setMonth`
// nigdy nie przewija miesiąca — każdy ma co najmniej 28 dni.
/** Przewidywany następny termin wykrytej opłaty (też rzadszej niż co miesiąc). */
export const billNextDue = (b: BillCandidate, now: Date = new Date()): string =>
  b.everyMonths ? ymdLocal(addMonthsClipped(new Date(`${b.lastDate}T00:00:00`), b.everyMonths)) : nextBillingDate(b.dayOfMonth, now);

export function nextBillingDate(dayOfMonth: number, now: Date = new Date()): string {
  let d = dueIn(now.getFullYear(), now.getMonth(), dayOfMonth);
  if (d.getTime() <= now.getTime()) d = dueIn(now.getFullYear(), now.getMonth() + 1, dayOfMonth);
  return ymdLocal(d);
}

export interface UpcomingPayment {
  id: string;   // sub.id dla 'subscription', `bill_<tag>` dla 'bill' — stabilny React key
  kind: 'subscription' | 'bill';
  name: string;
  amount: number;
  daysUntil: number;
  dueDate: string; // YYYY-MM-DD
  icon?: string; // tylko 'bill' (BILL_TYPES'owa ikona) — subskrypcja nie ma własnej
  // Subskrypcja w obcej walucie jeszcze bez kwoty PLN (utils/fx.ts) — `amount` 0,
  // wołający pokazuje oryginał zamiast "0,00".
  fx?: PendingFx;
}

// Łączy realne Subskrypcje z PRZEWIDYWANYMI terminami rozpoznanych rachunków
// stałych w JEDNĄ, posortowaną listę — zasila "Najbliższa opłata" (Finanse) i
// Dashboard's "Stałe opłaty" wśród "Najbliższych eventów", zamiast każde z osobna
// czytać tylko Subskrypcje.
// Już opłacone w tym cyklu (2026-12-09, user: „jak opłaciłem internet, prąd, mieszkanie, to w najbliższych płatnościach
// nie pokazuj — tylko kolejne, których nie opłaciłem”). Płatność za termin `due` = wydatek z ostatnich dni przed nim
// (od due − PAID_WINDOW_DAYS do dziś), który pasuje do opłaty: ten sam rachunek z BILL_TYPES (PGE → prąd), słowo
// z nazwy (≥4 litery) w opisie/sklepie/tagach albo ta sama kwota (±1%). Wtedy termin przeskakuje o cykl dalej.
// Dotyczy też Subskrypcji dodanych ręcznie (ich `nextBillingDate` sam przesuwa się dopiero po terminie).
export const PAID_WINDOW_DAYS = 20;
const PAID_WINDOW_WEEKLY = 3; // przy opłacie co tydzień 20 dni łapało też trzy poprzednie płatności
const AMOUNT_ONLY_DAYS = 4;   // sama zgodna kwota (bez nazwy) liczy się tylko tuż przed terminem — kebab za 43 zł „opłacał” Netflixa
const CYCLE_MONTHS: Partial<Record<BillingCycle, number>> = { monthly: 1, bimonthly: 2, quarterly: 3, halfyearly: 6, yearly: 12 };
// Ile dni przed terminem można zapłacić: polisę roczną kupuje się nawet półtora miesiąca wcześniej.
const windowOf = (c?: BillingCycle) => (c === 'weekly' ? PAID_WINDOW_WEEKLY : c === 'yearly' ? 45 : c === 'quarterly' || c === 'halfyearly' ? 30 : PAID_WINDOW_DAYS);
export const tokensOf = (name: string) => name.toLowerCase().split(/[^a-z0-9ąćęłńóśźż]+/).filter((w) => w.length >= 4);
export interface PayMatch { id?: string; nextBillingDate?: string; name: string; tags?: string[]; amount: number; billTag?: string; billingCycle?: BillingCycle }
export function paidInCycle(
  expenses: Expense[], due: string, today: Date,
  m: PayMatch,
): boolean {
  return !!paidBy(expenses, due, today, m);
}

/** Wydatek, który opłacił termin `due` (do pokazania „opłacone · czym”), albo null. */
export function paidBy(
  expenses: Expense[], due: string, today: Date,
  m: PayMatch, used?: Set<string>, rivals: PayMatch[] = [],
): Expense | null {
  const back = (n: number) => { const d = new Date(`${due}T00:00:00`); d.setDate(d.getDate() - n); return ymdLocal(d); };
  const fromS = back(windowOf(m.billingCycle)), toS = ymdLocal(today), nearS = back(AMOUNT_ONLY_DAYS);
  const tag = m.billTag ?? billTypeOf(`${m.name} ${(m.tags ?? []).join(' ')}`)?.tag;
  // Tylko słowa z NAZWY opłaty — tagi bywają wspólne (np. „mieszkanie” na prądzie i czynszu, i na zakupach do domu),
  // więc łapały cudze wydatki (2026-12-09, user: „prąd dalej niewidoczny, choć nieopłacony”).
  const words = tokensOf(m.name).filter((w) => !GENERIC_WORDS.has(w));
  const service = subServiceFor({ note: m.name, tags: m.tags })?.tag;
  // Inne opłaty, które mogą brać te same płatności (Play internet 60 zł i Play telefon 40 zł): płatność idzie do tej o bliższej kwocie.
  const near = rivals.map((x) => ({ id: x.id, next: x.nextBillingDate, amount: x.amount, tag: x.billTag ?? billTypeOf(`${x.name} ${(x.tags ?? []).join(' ')}`)?.tag, words: tokensOf(x.name).filter((w) => !GENERIC_WORDS.has(w)) }))
    .filter((x) => x.amount > 0 && ((tag && x.tag === tag) || x.words.some((w) => words.includes(w))));
  // Dwie opłaty o tej samej kwocie i terminie: pierwsza płatność zamyka tę o mniejszym id, druga — następną (2026-12-27).
  const twins = near.filter((x) => x.next === m.nextBillingDate && Math.abs(x.amount - m.amount) < 0.005);
  // „Play Ania” i „Play Bartek”: płatność z imieniem zamyka TĘ opłatę, kolejność jest tylko dla niepodpisanych.
  // Podpis tylko z tytułu i sklepu: tag bywa z pamięci sklepu i jest wspólny dla obu.
  const nameOf = (e: Expense) => `${e.note ?? ''} ${e.storeName ?? ''}`.toLowerCase();
  const textOf = (e: Expense) => `${nameOf(e)} ${(e.tags ?? []).join(' ')}`.toLowerCase();
  const signed = (e: Expense, mineOnly: boolean) => twins.length > 0 && (mineOnly
    ? words.some((w) => nameOf(e).includes(w) && !twins.some((x) => x.words.includes(w)))
    : twins.some((x) => x.words.some((w) => !words.includes(w) && nameOf(e).includes(w))));
  // Bliźniaczka z własną podpisaną płatnością nie stoi już w kolejce po niepodpisane.
  const servedByName = (x: (typeof twins)[number]) => expenses.some((e) => {
    const d = (e.date ?? '').slice(0, 10);
    return e.type !== 'income' && e.fvOverride !== 'transfer' && !e.payroll && d >= fromS && d <= toS && !(e.amount < m.amount * 0.4 || e.amount > m.amount * 2.5)
      && x.words.some((w) => nameOf(e).includes(w) && !words.includes(w) && !twins.some((y) => y !== x && y.words.includes(w)));
  });
  const ahead = twins.filter((x) => x.id && m.id && x.id < m.id && !servedByName(x)).length;
  // Najwcześniejsza pasująca: przy kilku płatnościach każda idzie na swój termin (`used` = już policzone).
  const fits = expenses.filter((e) => {
    if (e.type === 'income' || e.fvOverride === 'transfer' || e.payroll || used?.has(e.id)) return false;
    if (signed(e, false) && !signed(e, true)) return false;
    const d = (e.date ?? '').slice(0, 10);
    if (d < fromS || d > toS) return false;
    // 2026-12-09 (user: „nie opłaciłem prądu, a zniknął”): płatność za INNY rachunek (np. czynsz z „prąd” w opisie)
    // albo o zupełnie innej kwocie (2136 zł ≠ ~160 zł za prąd) nie opłaca tego terminu.
    const other = billTagFor(e)?.tag;
    if (tag && other && other !== tag) return false;
    // Płatność w obcej walucie czeka na złotówki (kwota 0) — wtedy decyduje nazwa.
    const waiting = !!e.originalCurrency && !(e.amount > 0);
    if (!waiting && m.amount > 0 && (e.amount < m.amount * 0.4 || e.amount > m.amount * 2.5)) return false;
    if (!waiting && m.amount > 0 && near.some((x) => Math.abs(e.amount - x.amount) < Math.abs(e.amount - m.amount))) return false;
    if (tag && other === tag) return true;
    // Sama kwota tylko dla opłat BEZ rodzaju rachunku (np. Claude płacony jako „Anthropic”) — prąd/czynsz/internet
    // muszą być rozpoznane jako ten rachunek albo mieć jego nazwę (2026-12-09: przelew do Urzędu Skarbowego
    // „opłacił” prąd samą kwotą).
    if (!tag && m.amount > 0 && d >= nearS && Math.abs(e.amount - m.amount) <= m.amount * 0.01) {
      const known = subServiceFor(e);
      const store = (e.storeName || e.note || '').toLowerCase();
      const foreign = (known && known.tag !== service && !words.some((w) => w === known.tag || known.name.toLowerCase().includes(w)))
        || !!e.receiptItems?.length || e.fvOverride === 'food' || NOT_RECURRING.test(store);
      if (!foreign) return true;
    }
    const hay = textOf(e);
    return words.some((w) => hay.includes(w));
  }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return fits.find((e) => signed(e, true)) ?? fits[ahead] ?? null;
}

/** Najbliższy NIEopłacony termin subskrypcji i ostatnia płatność, która opłaciła poprzedni (2026-12-26). */
export function nextUnpaidDue(expenses: Expense[], sub: Subscription, today: Date, all: Subscription[] = []): { due: string; paid: Expense | null } {
  const rivals = rivalsOf(sub, all);
  const used = new Set<string>();
  const day = billingDayOf(sub);
  let due = sub.nextBillingDate, paid: Expense | null = null;
  // Starsze niż najdłuższe okno płatności nic nie zamkną; bez tego każda zmiana wydatku przeliczała całą historię (2026-12-31).
  const cut = new Date(`${due}T00:00:00`); cut.setDate(cut.getDate() - (sub.missedCycles ? 420 : 46));
  const cutS = ymdLocal(cut);
  expenses = expenses.filter((e) => (e.date ?? '') >= cutS);
  for (let i = 0; i < 60; i++) { // opłata tygodniowa: rok bez wejścia w Stałe opłaty
    const e = paidBy(expenses, due, today, sub, used, rivals);
    if (!e) break;
    // Termin przesunięty z zaległego (`missedCycles`): płatność bliższa staremu terminowi zamyka tamten, nie ten.
    if (i === 0 && sub.missedCycles && !['weekly', 'yearly'].includes(sub.billingCycle)) {
      const prev = ymdLocal(addMonthsClipped(new Date(`${due}T00:00:00`), -CYCLE_MONTHS[sub.billingCycle]!));
      const gap = (a: string) => Math.abs(new Date(`${a}T12:00:00`).getTime() - new Date(`${e.date.slice(0, 10)}T12:00:00`).getTime());
      if (gap(prev) < gap(due) && !paidBy(expenses, prev, today, sub, new Set([e.id]), rivals)) { used.add(e.id); if (!paidBy(expenses, due, today, sub, used, rivals)) return { due, paid: null }; i--; continue; }
    }
    used.add(e.id); paid = e;
    due = advanceNextBillingDate(due, sub.billingCycle, day);
  }
  return { due, paid };
}
/** Pozostałe aktywne opłaty — do rozdzielenia płatności u tego samego dostawcy. */
export const rivalsOf = (sub: Subscription, all: Subscription[]): Subscription[] => all.filter((x) => x.active && x.id !== sub.id);
const GENERIC_WORDS = new Set(['opłata', 'oplata', 'rachunek', 'abonament', 'mieszkanie', 'media', 'subskrypcja']);

export function upcomingPayments(expenses: Expense[], subs: Subscription[], now: Date = new Date(), dismissed: readonly string[] = []): UpcomingPayment[] {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const days = (due: string) => Math.round((new Date(`${due}T00:00:00`).getTime() - today.getTime()) / 86400000);
  const out: UpcomingPayment[] = [];
  for (const { sub } of upcomingSubscriptions(subs, now)) {
    const { due } = nextUnpaidDue(expenses, sub, today, subs);
    const end = subscriptionEndDate(sub);
    if (end && due > end) continue; // ostatnia płatność już poszła
    out.push({ id: sub.id, kind: 'subscription', name: sub.name, amount: sub.amount, daysUntil: days(due), dueDate: due, fx: pendingFxOf(sub) });
  }
  for (const b of detectRecurringBills(expenses, subs, dismissed, now)) {
    if (b.everyMonths) {
      const dueDate = ymdLocal(addMonthsClipped(new Date(`${b.lastDate}T00:00:00`), b.everyMonths));
      if (days(dueDate) >= -OVERDUE_GRACE_DAYS) out.push({ id: `bill_${b.tag}`, kind: 'bill', name: b.name, amount: b.lastAmount, daysUntil: days(dueDate), dueDate, icon: b.icon });
      continue;
    }
    const bm = { name: b.name, amount: b.lastAmount, billTag: b.kind === 'bill' ? b.tag : undefined };
    // Termin w tym miesiącu (też dzisiejszy i zaległy do OVERDUE_GRACE_DAYS) zostaje, dopóki nie ma płatności —
    // wcześniej w dniu terminu skakał na następny miesiąc, jakby był opłacony (2026-12-10).
    let dueDate = ymdLocal(dueIn(today.getFullYear(), today.getMonth(), b.dayOfMonth));
    const prev = ymdLocal(dueIn(today.getFullYear(), today.getMonth() - 1, b.dayOfMonth));
    if (days(prev) >= -OVERDUE_GRACE_DAYS && !paidInCycle(expenses, prev, today, bm)) dueDate = prev;
    else if (days(dueDate) < -OVERDUE_GRACE_DAYS) dueDate = nextBillingDate(b.dayOfMonth, today);
    if (paidInCycle(expenses, dueDate, today, bm)) {
      const p = new Date(`${dueDate}T00:00:00`);
      dueDate = ymdLocal(dueIn(p.getFullYear(), p.getMonth() + 1, b.dayOfMonth));
    }
    out.push({ id: `bill_${b.tag}`, kind: 'bill', name: b.name, amount: b.lastAmount, daysUntil: days(dueDate), dueDate, icon: b.icon });
  }
  return out.sort((a, b) => a.daysUntil - b.daysUntil);
}

/** Ile jeszcze do zapłacenia do końca miesiąca `now`: też zaległe, także z poprzedniego miesiąca (2026-12-29: internet z 31.12
 *  znikał 1.01), a opłata tyle razy, ile razy jeszcze wypadnie (co tydzień; zaległa miesięczna i jej następny termin). */
/**
 * Aktywne opłaty w grupach po terminie (2026-12-29): do zapłaty (ten miesiąc albo najbliższe 7 dni), opłacone, później.
 * Jedna grupa „później” nie ma podpisu, bo nic by nie mówił.
 */
export function splitSubs<T extends { nextBillingDate: string }>(subs: T[], isPaid: (x: T) => boolean, today: string): { key: string; title: string | null; items: T[] }[] {
  const week = new Date(`${today}T12:00:00`); week.setDate(week.getDate() + 7);
  const soon = (x: T) => x.nextBillingDate.slice(0, 7) <= today.slice(0, 7) || x.nextBillingDate <= ymdLocal(week);
  const paid = subs.filter(isPaid), open = subs.filter((x) => !isPaid(x));
  const all = [
    { key: 'due', title: 'Do zapłaty', items: open.filter(soon) },
    { key: 'paid', title: 'Opłacone', items: paid },
    { key: 'later', title: 'Później', items: open.filter((x) => !soon(x)) },
  ].filter((g) => g.items.length);
  return all.length === 1 && all[0].key === 'later' ? [{ ...all[0], title: null as string | null }] : all;
}

export function leftToPay(expenses: Expense[], subs: Subscription[], now: Date = new Date(), dismissed: readonly string[] = []): { sum: number; count: number } {
  const ym = ymdLocal(now).slice(0, 7);
  const list = paymentsUntil(upcomingPayments(expenses, subs, now, dismissed), subs, (d) => d.slice(0, 7) <= ym);
  return { sum: list.reduce((a, x) => a + x.p.amount * x.dates.length, 0), count: list.reduce((a, x) => a + x.dates.length, 0) };
}

/** Terminy każdej opłaty, póki `fits` (od 2027-01-01 wspólne dla „zostało w tym miesiącu” i „do wypłaty”, utils/payday.ts). */
export function paymentsUntil(list: UpcomingPayment[], subs: Subscription[], fits: (date: string) => boolean): { p: UpcomingPayment; dates: string[] }[] {
  return list.map((p) => {
    const sub = p.kind === 'subscription' ? subs.find((x) => x.id === p.id) : undefined, end = sub && subscriptionEndDate(sub);
    const dates: string[] = [];
    for (let d = p.dueDate; dates.length < 12 && fits(d) && !(end && d > end); d = advanceNextBillingDate(d, sub!.billingCycle, billingDayOf(sub!))) {
      dates.push(d);
      if (!sub) break;
    }
    return { p, dates };
  });
}

export function nextUpcomingPayment(expenses: Expense[], subs: Subscription[], now: Date = new Date(), dismissed: readonly string[] = []): UpcomingPayment | null {
  return upcomingPayments(expenses, subs, now, dismissed)[0] ?? null;
}
