import { dailyMood } from './moodStats';
import type { Expense } from '@/types/finances';
import type { Task } from '@/types/calendar';
import type { MoodEntry } from '@/types/mood';
import type { Vehicle } from '@/types/vehicles';
import { trendSeries } from './trend';
import { seriesMeta } from './seriesMeta';
import { round2 } from './money';
import { completedDay } from './taskProgress';
import { computeRecords, type RecordKey, type Rec } from './records';
import { ownReadings } from './vehicleDeadlines';
import { carPurchase, COST_MIN_KM, vehicleShare, mainCarId } from './vehicleMatch';
import { vehicleHasFuel } from '@/types/vehicles';
import { isOthersMoney } from './payer';
import { fvSplitOf, isOwnTransfer } from './fixedVariable';
import { monthLabel, type HealthLog, type MonthCard } from './monthCards';

// Podsumowanie roku (2026-12-06, user: "karta w stylu kart miesięcy… wydatki (suma i top
// kategorie), km i koszt auta, średni sen i kroki, zrobione zadania, najlepszy miesiąc humoru,
// rekordy roku. Pokazuje się 31.12 / 1.01, potem zostaje w Kolekcji"). Wszystko liczone na
// żywo z istniejących danych — nic nowego się nie zapisuje (poza `yearSeen` w collectionStore).
export interface YearCard {
  year: number;
  spent: number; income: number; balance: number; count: number;
  top: { label: string; color: string; v: number }[];
  /** `cost` = paliwo i serwis; `buy` = zakup auta w tym roku, osobno (`carPurchase`). */
  /** `rate` = zł za km liczone między pierwszym a ostatnim odczytem (jak Pojazdy), null przy małym przebiegu; `n` = ile pojazdów z przebiegiem. */
  car: { km: number | null; cost: number; buy: number; rate: number | null; n: number } | null;
  steps: number | null;        // średnio dziennie
  sleepMin: number | null;     // średnio na noc
  tasksDone: number;
  bestMood: { key: string; label: string; avg: number } | null;
  records: Partial<Record<RecordKey, Rec>>;
}

/** Karta roku jest dostępna od 31.12 tego roku (dzień podsumowania) — wcześniej rok trwa. */
export const yearCardAvailable = (year: number, now: Date = new Date()) =>
  now.getFullYear() > year || (now.getFullYear() === year && now.getMonth() === 11 && now.getDate() === 31);

/** Rok do popupu: 31.12 → bieżący, cały styczeń → poprzedni (gdyby 31.12/1.01 appka nie była otwarta). */
export function yearPopupFor(now: Date = new Date()): number | null {
  if (now.getMonth() === 11 && now.getDate() === 31) return now.getFullYear();
  if (now.getMonth() === 0) return now.getFullYear() - 1;
  return null;
}

export interface YearCardInput {
  expenses: Expense[]; log: HealthLog; tasks: Task[]; moods: MoodEntry[]; vehicles: Vehicle[]; cards: MonthCard[];
}

export function buildYearCard(year: number, d: YearCardInput, now: Date = new Date()): YearCard | null {
  const Y = String(year);
  const inY = (s?: string | null) => (s ?? '').startsWith(Y);

  // Wydatki — ta sama definicja co karty miesięcy (trendSeries: bez przelewów własnych).
  const { series } = trendSeries(d.expenses, 12, new Date(year, 11, 15));
  const sum = (k: string) => round2((series.get(k) ?? []).reduce((a, b) => a + b, 0));
  const spent = sum('all'), income = sum('income');
  const top = [...series.keys()]
    .filter((k) => (k.startsWith('cat:') || k.startsWith('food:')) && k !== 'cat:__none' && k !== 'food:inne')
    .map((k) => ({ ...seriesMeta(k), v: sum(k) }))
    .filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 5);
  const yExp = d.expenses.filter((e) => inY(e.date));
  // jak karty miesięcy: bez przelewów własnych, cudzych i waluty bez kwoty w zł
  const count = yExp.filter((e) => { if (e.type !== 'expense' || isOwnTransfer(e)) return false; const s = fvSplitOf(e); return s.fixed + s.food + s.variable > 0; }).length;

  // Auto: km z przebiegu (max w roku − ostatni odczyt przed rokiem albo pierwszy w roku),
  // koszt = wydatki przypisane do pojazdu (bez cudzych pieniędzy), jak summarizeVehicle.
  const mainId = mainCarId(d.vehicles);
  let km = 0, kmKnown = false, cost = 0, buy = 0, rideKm = 0, rideCost = 0, n = 0, anyCar = false;
  for (const v of d.vehicles.filter((x) => vehicleHasFuel(x.kind))) {
    const r = ownReadings(v);
    const inYear = r.filter((x) => inY(x.date));
    let from = '', to = '';
    if (inYear.length) {
      const before = r.filter((x) => x.date < `${Y}-01-01`).pop();
      const start = before?.km ?? Math.min(...inYear.map((x) => x.km));
      const end = Math.max(...inYear.map((x) => x.km));
      if (end > start) {
        km += end - start; kmKnown = true; n++;
        rideKm += end - start; from = before ? `${Y}-01-01` : inYear[0].date.slice(0, 10); to = inYear[inYear.length - 1].date.slice(0, 10);
      }
    }
    const bought = carPurchase(v, yExp, mainId);
    if (bought) { buy += bought.amount; anyCar = true; }
    for (const e of yExp) {
      if (bought?.ids.includes(e.id)) continue;
      if (e.type !== 'expense' || isOthersMoney(e)) continue;
      const x = vehicleShare(e, v, mainId);   // też same pozycje „Części i motoryzacja”
      if (x > 0) { cost += x; anyCar = true; const day = e.date.slice(0, 10); if (from && day >= from && day <= to) rideCost += x; }
    }
  }
  const car = kmKnown || anyCar ? { km: kmKnown ? km : null, cost: round2(cost), buy: round2(buy), rate: rideKm >= COST_MIN_KM && rideCost > 0 ? round2(rideCost / rideKm) : null, n } : null;

  // Zdrowie z długiego dziennika kolekcji.
  let ss = 0, sn = 0, ls = 0, ln = 0;
  for (const [day, [st, sl]] of Object.entries(d.log)) {
    if (!inY(day)) continue;
    if (st != null && st > 0) { ss += st; sn++; }
    if (sl != null && sl > 0) { ls += sl; ln++; }
  }

  const yTasks = d.tasks.filter((t) => !!t.completedAt && inY(completedDay(t) ?? undefined));

  // Najlepszy miesiąc humoru — średnia z dni (min. 5 dni), żeby trzy wpisy z jednego dobrego dnia nie wygrały.
  const byMonth = new Map<string, { s: number; n: number }>();
  for (const m of dailyMood(d.moods).values()) {
    if (!inY(m.date) || !(m.mood > 0)) continue;
    const k = m.date.slice(0, 7);
    const a = byMonth.get(k) ?? { s: 0, n: 0 };
    a.s += m.mood; a.n++; byMonth.set(k, a);
  }
  let bestMood: YearCard['bestMood'] = null;
  for (const [k, a] of byMonth) {
    if (a.n < 5) continue;
    const avg = a.s / a.n;
    if (!bestMood || avg > bestMood.avg) bestMood = { key: k, label: monthLabel(k), avg: Math.round(avg * 10) / 10 };
  }

  // Rekordy roku — te same reguły co Rekordy, tylko na danych z tego roku.
  const yLog: HealthLog = Object.fromEntries(Object.entries(d.log).filter(([k]) => inY(k)));
  const yEnd = new Date(year, 11, 31, 12);
  const records = computeRecords(yExp, yLog, yTasks, d.cards.filter((c) => inY(c.key)), now < yEnd ? now : yEnd);

  // Sam wpływ sprzed używania appki to nie rok do podsumowania („0,00 zł wydatków”, 2026-12-27).
  if (spent === 0 && !sn && !yTasks.length && !byMonth.size) return null;
  return {
    year, spent, income, balance: round2(income - spent), count, top, car,
    steps: sn ? Math.round(ss / sn) : null, sleepMin: ln ? Math.round(ls / ln) : null,
    tasksDone: yTasks.length, bestMood, records,
  };
}

/** Lata do pokazania w Kolekcji (najnowszy pierwszy), tylko dostępne: od pierwszego wydatku albo innego zapisu (`dates`: humor, kroki, zadania). */
export function yearCardYears(expenses: Expense[], now: Date = new Date(), dates: string[] = []): number[] {
  const older = (m: number, d?: string) => { const y = Number((d ?? '').slice(0, 4)); return y > 2000 && y < m ? y : m; };
  const first = dates.reduce(older, expenses.reduce((m, e) => older(m, e.date), Infinity));
  if (!Number.isFinite(first)) return [];
  const out: number[] = [];
  for (let y = now.getFullYear(); y >= first; y--) if (yearCardAvailable(y, now)) out.push(y);
  return out;
}
