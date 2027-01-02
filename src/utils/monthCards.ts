import type { Expense } from '@/types/finances';
import { trendSeries, lastMonthKeys } from './trend';
import { seriesMeta } from './seriesMeta';
import { round2 } from './money';
import { fvSplitOf, isOwnTransfer } from './fixedVariable';

// Karty miesięcy (2026-11-17, user: "podsumowanie miesiąca w Daily przy karcie miesiąca,
// pokazuje się pierwszego — wszystko: STAŁE, ZMIENNE… i zapisuje się w formie KARTY do
// kolekcji"). Każdy ZAKOŃCZONY miesiąc od pierwszego z danymi = jedna karta. Liczone na
// żywo z wydatków (poprawki danych od razu widać), zdrowie z dziennika kroków/snu
// (store/collectionStore.ts — Health Connect trzyma tylko 30 dni).
export type HealthLog = Record<string, [number | null, number | null]>; // data → [kroki, sen min]

export interface MonthCard {
  key: string;                 // YYYY-MM
  label: string;               // "październik 2026"
  spent: number; fixed: number; variable: number; food: number; sweets: number; prad: number;
  income: number; balance: number;
  top: { label: string; color: string; v: number }[];
  // Najdroższe wydatki BEZ stałych (2026-11-18, user: "mieszkanie to stała, bez sensu w karcie")
  biggest: { id: string; name: string; amount: number; date: string }[];
  count: number;
  steps: number | null;        // średnio dziennie
  sleepMin: number | null;     // średnio na noc
  badges: string[];
  running?: boolean;           // bieżący miesiąc, tylko w albumie (`withRunning`)
}

const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
export const monthLabel = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

export function healthAvg(log: HealthLog, key: string): { steps: number | null; sleep: number | null } {
  let ss = 0, sn = 0, ls = 0, ln = 0;
  for (const [d, [st, sl]] of Object.entries(log)) {
    if (!d.startsWith(key)) continue;
    if (st != null && st > 0) { ss += st; sn++; }
    if (sl != null && sl > 0) { ls += sl; ln++; }
  }
  return { steps: sn ? Math.round(ss / sn) : null, sleep: ln ? Math.round(ls / ln) : null };
}

/** Miesiąc, w którym appka dopiero ruszyła (pierwszy wydatek po 3. dniu): ma parę wydatków i nie jest „najtańszy” (2027-01-02). */
export const partialMonth = (firstDay: string): string | null => (Number(firstDay.slice(8, 10)) > 3 ? firstDay.slice(0, 7) : null);
export const partialFirstMonth = (expenses: Expense[]): string | null =>
  partialMonth(expenses.reduce((m, e) => (e.date && e.date.slice(0, 10) < m ? e.date.slice(0, 10) : m), '9999-99-00'));

export function buildMonthCards(expenses: Expense[], log: HealthLog, now: Date = new Date(), withRunning = false): MonthCard[] {
  const firstKey = expenses.reduce<string | null>((m, e) => { const k = (e.date ?? '').slice(0, 7); return k && (!m || k < m) ? k : m; }, null);
  if (!firstKey) return [];
  const curKey = lastMonthKeys(1, now)[0];
  const span = (Number(curKey.slice(0, 4)) - Number(firstKey.slice(0, 4))) * 12 + Number(curKey.slice(5, 7)) - Number(firstKey.slice(5, 7)) + 1;
  const n = Math.min(Math.max(span, 1), 60);
  const { months, series } = trendSeries(expenses, n, now);
  const get = (k: string, i: number) => series.get(k)?.[i] ?? 0;

  // raz przed pętlą — pełny przegląd listy dla każdego miesiąca trwał ~0,2 s po każdej płatności
  const byMonth = new Map<string, Expense[]>();
  for (const e of expenses) { const k = (e.date ?? '').slice(0, 7); const a = byMonth.get(k); if (a) a.push(e); else byMonth.set(k, [e]); }
  const cards: MonthCard[] = [];
  for (let i = 0; i < months.length - (withRunning ? 0 : 1); i++) { // bieżący (niepełny) tylko na życzenie
    const key = months[i];
    const spent = get('all', i), income = get('income', i);
    if (spent === 0 && income === 0) continue;
    const top = [...series.keys()]
      .filter((k) => (k.startsWith('cat:') || k.startsWith('food:')) && k !== 'cat:__none' && k !== 'food:inne')
      .map((k) => ({ ...seriesMeta(k), v: get(k, i) }))
      .filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 3);
    let count = 0;
    const pool: MonthCard['biggest'] = [];
    for (const e of byMonth.get(key) ?? []) {
      if (e.type !== 'expense' || isOwnTransfer(e)) continue;
      const s = fvSplitOf(e);
      if (s.fixed + s.food + s.variable <= 0) continue;
      count++;
      const amt = s.food + s.variable;            // bez stałych opłat (czynsz, prąd…)
      if (amt > 0) pool.push({ id: e.id, name: e.storeName || e.note || 'Wydatek', amount: round2(amt), date: e.date.slice(0, 10) });
    }
    const biggest = pool.sort((a, b) => b.amount - a.amount).slice(0, 3);
    const h = healthAvg(log, key);
    cards.push({
      key, label: monthLabel(key),
      spent, fixed: get('fixed', i), variable: get('variable', i), food: get('food', i),
      sweets: get('food:słodycze', i), prad: get('fixed:prąd', i),
      income, balance: round2(income - spent),
      top, biggest, count, steps: h.steps, sleepMin: h.sleep, badges: [], ...(key === curKey ? { running: true } : null),
    });
  }

  // Odznaki względem całej kolekcji (min. 3 karty, żeby miały sens).
  const done = cards.filter((c) => !c.running), startedIn = partialFirstMonth(expenses);
  if (done.length >= 3) {
    const pick = (f: (c: MonthCard) => number, best: 'min' | 'max', label: string, ok: (c: MonthCard) => boolean = () => true) => {
      const pool = done.filter(ok);
      if (pool.length < 3) return;
      const c = pool.reduce((a, b) => (best === 'min' ? (f(b) < f(a) ? b : a) : (f(b) > f(a) ? b : a)));
      c.badges.push(label);
    };
    pick((c) => c.spent, 'min', 'Najtańszy miesiąc', (c) => c.spent > 0 && c.key !== startedIn);
    pick((c) => c.spent, 'max', 'Najdroższy miesiąc');
    pick((c) => c.balance, 'max', 'Najwięcej odłożone', (c) => c.income > 0);
    pick((c) => c.sweets, 'min', 'Najmniej słodyczy', (c) => c.food > 0);
    pick((c) => c.steps ?? 0, 'max', 'Najwięcej kroków', (c) => c.steps != null);
  }
  return cards.reverse();                                      // najnowsza pierwsza
}
