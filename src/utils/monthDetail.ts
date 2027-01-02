import type { Expense } from '@/types/finances';
import type { Task } from '@/types/calendar';
import type { MoodEntry } from '@/types/mood';
import { vehicleHasFuel, type Vehicle } from '@/types/vehicles';
import { isRealPain, type Pain } from '@/types/wellbeing';
import { trendSeries } from './trend';
import { seriesMeta } from './seriesMeta';
import { round2 } from './money';
import { fvSplitOf, isOwnTransfer } from './fixedVariable';
import { dailyMood } from './moodStats';
import { completedDay } from './taskProgress';
import { placeStats } from './bodyHistory';
import { mainCarId, vehicleStats } from './vehicleMatch';
import { healthAvg, partialMonth, type HealthLog, type MonthCard } from './monthCards';

// Karta miesiąca otwarta z albumu (2026-12-27, user: „buduj karty tak jak na obrazku”): rozwinięcie MonthCard o jednorazowy
// duży wydatek („bez tego…”), dzień po dniu, „Ty w listopadzie” i co się zmieniło. Liczone tylko dla oglądanego miesiąca,
// nic się nie zapisuje. Widok: components/daily/MonthCards.tsx, testy: __tests__/monthDetail.test.ts.

export interface Oneoff { id: string; name: string; amount: number; pct: number }
export interface SubLine { label: string; v: number }
export interface Change { label: string; cur: number; prev: number }
export interface MonthDetail {
  card: MonthCard;
  oneoff: Oneoff | null;
  /** Miesiąc bez jednorazowego wydatku. */
  usual: number;
  /** Średnia „bez jednorazowych” z maks. 3 poprzednich pełnych miesięcy i z ilu jest policzona. */
  typical: number | null; typicalN: number;
  diffPct: number | null;
  sub: { fixed: SubLine | null; variable: SubLine | null; food: SubLine | null };
  /** Dzień po dniu, bez stałych opłat; `name` = najdroższy wydatek dnia. */
  days: { d: number; v: number; name: string | null }[];
  peak: number | null;
  steps: { v: number; prev: number | null } | null;
  sleep: { v: number; prev: number | null } | null;
  mood: { avg: number; days: number; prev: number | null } | null;
  tasks: { n: number; prev: number | null } | null;
  car: { km: number; prev: number | null; cons: number | null } | null;
  body: { days: number; prev: number | null; place: string } | null;
  changes: Change[];
}
export interface MonthDetailInput { expenses: Expense[]; log: HealthLog; tasks: Task[]; moods: MoodEntry[]; pains: Pain[]; vehicles: Vehicle[] }

const pad = (n: number) => String(n).padStart(2, '0');
const mid = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 15);
const shiftMonth = (key: string, by: number) => { const d = mid(key); d.setMonth(d.getMonth() + by); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export const prevMonthKey = (key: string) => shiftMonth(key, -1);
export const monthDays = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0).getDate();

const nameOf = (e: Expense) => (e.storeName || e.note || 'Wydatek').trim();
export const ONEOFF_MIN = 500;
export const ONEOFF_PCT = 0.25;

/** Jeden duży wydatek zmienny, który przykrywa cały miesiąc (auto, meble). Nie jest nim coś, co wraca co miesiąc w podobnej
 *  kwocie w tym samym miejscu (np. czynsz nieoznaczony jako stały). `near` = wydatki z 3 miesięcy przed i 3 po. */
export function oneoffOf(month: Expense[], near: Expense[], spent: number): Oneoff | null {
  let top: { e: Expense; v: number } | null = null;
  for (const e of month) {
    if (e.type !== 'expense' || isOwnTransfer(e)) continue;
    const v = fvSplitOf(e).variable;
    if (v > (top?.v ?? 0)) top = { e, v };
  }
  if (!top || top.v < ONEOFF_MIN || top.v < spent * ONEOFF_PCT || top.v >= spent) return null;
  const { e, v } = top;
  const n = nameOf(e).toLowerCase();
  if (near.some((x) => x.type === 'expense' && nameOf(x).toLowerCase() === n && fvSplitOf(x).variable >= v / 2)) return null;
  return { id: e.id, name: nameOf(e), amount: round2(v), pct: Math.round((v / spent) * 100) };
}

/** `cards` = lista z buildMonthCards (najnowsza pierwsza), `key` = otwierany miesiąc. */
export function buildMonthDetail(key: string, cards: MonthCard[], d: MonthDetailInput, now: Date = new Date()): MonthDetail | null {
  const card = cards.find((c) => c.key === key);
  if (!card) return null;

  const by = new Map<string, Expense[]>();
  let first = '9999-99-99';
  for (const e of d.expenses) {
    const day = (e.date ?? '').slice(0, 10);
    if (!day) continue;
    if (day < first) first = day;
    const a = by.get(day.slice(0, 7)); if (a) a.push(e); else by.set(day.slice(0, 7), [e]);
  }
  const of = (k: string) => by.get(k) ?? [];
  const near = (k: string) => [-3, -2, -1, 1, 2, 3].flatMap((i) => of(shiftMonth(k, i)));
  // Miesiąc, w którym appka dopiero ruszyła (od 10. dnia), zaniżałby porównania.
  const started = partialMonth(first), partial = (k: string) => k === started;

  const oneoff = oneoffOf(of(key), near(key), card.spent);
  const usual = round2(card.spent - (oneoff?.amount ?? 0));
  const base = cards.filter((c) => c.key < key && !c.running && c.spent > 0 && !partial(c.key)).slice(0, 3)
    .map((c) => c.spent - (oneoffOf(of(c.key), near(c.key), c.spent)?.amount ?? 0));
  const typical = base.length ? round2(base.reduce((a, b) => a + b, 0) / base.length) : null;
  const diffPct = typical && !card.running ? Math.round(((usual - typical) / typical) * 100) : null;

  // Dzień po dniu bez stałych (czynsz i tak przychodzi co miesiąc, a zasłaniałby resztę).
  const n = card.running ? Math.min(now.getDate(), monthDays(key)) : monthDays(key);
  const acc = Array.from({ length: monthDays(key) }, () => ({ v: 0, name: null as string | null, best: 0 }));
  for (const e of of(key)) {
    if (e.type !== 'expense' || isOwnTransfer(e)) continue;
    const s = fvSplitOf(e), v = s.food + s.variable;
    const slot = acc[Number(e.date.slice(8, 10)) - 1];
    if (!(v > 0) || !slot) continue;
    slot.v += v;
    if (v > slot.best) { slot.best = v; slot.name = nameOf(e); }
  }
  const days = acc.map((x, i) => ({ d: i + 1, v: round2(x.v), name: x.name })).filter((x) => x.d <= n || x.v > 0);
  const peak = days.reduce<number | null>((m, x, i) => (x.v > (m == null ? 0 : days[m].v) ? i : m), null);

  // Największa część każdej grupy; prąd i słodycze mają pierwszeństwo, bo te dwie liczby user śledzi.
  const { series } = trendSeries([...of(key), ...of(prevMonthKey(key))], 2, mid(key));
  const lead = (prefix: string, fav: string | null): SubLine | null => {
    const all = [...series.entries()].filter(([k, a]) => k.startsWith(prefix) && a[1] > 0).map(([k, a]) => ({ k, v: a[1] })).sort((a, b) => b.v - a.v);
    const hit = all.find((x) => x.k === fav) ?? all.find((x) => x.k !== 'cat:__none' && x.k !== 'food:inne');
    return hit ? { label: seriesMeta(hit.k).label, v: hit.v } : null;
  };
  const sub = { fixed: lead('fixed:', 'fixed:prąd'), variable: lead('cat:', null), food: lead('food:', 'food:słodycze') };

  // Co się zmieniło: kategorie wobec poprzedniego pełnego miesiąca, bez jednorazowych po obu stronach.
  const pk = prevMonthKey(key);
  const prevCard = cards.find((c) => c.key === pk && !c.running && c.spent > 0) ?? null;
  const prevOk = !!prevCard && !partial(pk);
  const changes: Change[] = [];
  if (prevOk && !card.running) {
    const skip = new Set([oneoff?.id, oneoffOf(of(pk), near(pk), prevCard!.spent)?.id]);
    const { series: cs } = trendSeries([...of(key), ...of(pk)].filter((e) => !skip.has(e.id)), 2, mid(key));
    const all = [...cs.entries()].filter(([k]) => /^(cat|food|fixed):/.test(k) && k !== 'cat:__none' && k !== 'food:inne')
      .map(([k, [prev, cur]]) => ({ label: seriesMeta(k).label, cur, prev }));
    changes.push(...all.filter((x) => Math.abs(x.cur - x.prev) >= 10).sort((a, b) => Math.abs(b.cur - b.prev) - Math.abs(a.cur - a.prev)).slice(0, 3));
  }

  // Ty. Średnie porównujemy zawsze, sumy (zadania, km, dni bólu) tylko między pełnymi miesiącami.
  const inK = (k: string) => (s?: string | null) => (s ?? '').startsWith(k);
  const sums = prevOk && !card.running;
  const hPrev = healthAvg(d.log, pk);
  const moodOf = (k: string) => { const v = [...dailyMood(d.moods).values()].filter((m) => m.date.startsWith(k) && m.mood > 0).map((m) => m.mood); return v.length ? { avg: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10, days: v.length } : null; };
  const m = moodOf(key), mp = moodOf(pk);
  const doneIn = (k: string) => d.tasks.filter((t) => !!t.completedAt && inK(k)(completedDay(t))).length;
  const done = doneIn(key), doneP = doneIn(pk);
  const hurt = (k: string) => {
    const real = d.pains.filter(isRealPain).map((p) => ({ ...p, days: Object.fromEntries(Object.entries(p.days).filter(([x]) => inK(k)(x))) }));
    return { days: new Set(real.flatMap((p) => Object.keys(p.days))).size, place: (placeStats(real, null)[0]?.label ?? '').split(' — ')[0] };
  };
  const b = hurt(key), bp = hurt(pk);
  const main = mainCarId(d.vehicles);
  const drive = (k: string) => {
    const end = `${k}-${pad(monthDays(k))}`;
    let km: number | null = null, cons: number | null = null;
    for (const v of d.vehicles.filter((x) => vehicleHasFuel(x.kind))) {
      const upTo = <T extends { date: string }>(xs?: T[]) => (xs ?? []).filter((x) => x.date.slice(0, 10) <= end);
      // Stan z końca tamtego miesiąca: te same liczby, które wtedy pokazywał ekran Pojazdy.
      const st = vehicleStats({ ...v, fuelLog: upTo(v.fuelLog), odometerLog: upTo(v.odometerLog), maintenance: upTo(v.maintenance), odoSwaps: upTo(v.odoSwaps) }, [], main, new Date(`${end}T12:00:00`));
      if (st.kmThisMonth) km = (km ?? 0) + st.kmThisMonth;
      if (st.consumptionThisMonth != null && (cons == null || v.id === main)) cons = st.consumptionThisMonth;
    }
    return { km, cons };
  };
  const car = drive(key), carP = drive(pk);

  return {
    card, oneoff, usual, typical, typicalN: base.length, diffPct, sub, days, peak, changes,
    steps: card.steps != null ? { v: card.steps, prev: hPrev.steps } : null,
    sleep: card.sleepMin != null ? { v: card.sleepMin, prev: hPrev.sleep } : null,
    mood: m ? { ...m, prev: mp?.avg ?? null } : null,
    tasks: done > 0 ? { n: done, prev: sums && doneP > 0 ? doneP : null } : null,
    car: car.km ? { km: car.km, prev: sums ? carP.km : null, cons: car.cons } : null,
    body: b.days > 0 ? { ...b, prev: sums && bp.days > 0 ? bp.days : null } : null,
  };
}

/** Wysokości słupków 0–1. Gdy jeden dzień jest dużo wyższy od reszty, skala kończy się na reszcie, a ten słupek jest `cut`
 *  (rysowany z przerwą) — inaczej zakup auta robi z całego miesiąca płaską kreskę. */
export function barHeights(vs: number[]): { h: number; cut: boolean }[] {
  const s = [...vs].sort((a, b) => b - a);
  const top = s[0] ?? 0, second = s[1] ?? 0;
  const max = second > 0 && top > second * 2.5 ? second * 1.7 : top;
  return vs.map((v) => ({ h: max > 0 ? Math.min(1, v / max) : 0, cut: v > max }));
}

/** Lata z kartami (najnowsze pierwsze); w każdym całe kwartały, w których coś jest — rząd siatki = kwartał. */
export function albumYears(cards: MonthCard[]): { year: string; avg: number | null; cells: { key: string; card: MonthCard | null }[] }[] {
  const by = new Map(cards.map((c) => [c.key, c]));
  return [...new Set(cards.map((c) => c.key.slice(0, 4)))].sort().reverse().map((year) => {
    const cells: { key: string; card: MonthCard | null }[] = [];
    for (let q = 0; q < 4; q++) {
      const row = [1, 2, 3].map((i) => { const key = `${year}-${pad(q * 3 + i)}`; return { key, card: by.get(key) ?? null }; });
      if (row.some((x) => x.card)) cells.push(...row);
    }
    const full = cells.filter((x) => x.card && !x.card.running).map((x) => x.card!.spent);
    return { year, avg: full.length ? round2(full.reduce((a, b) => a + b, 0) / full.length) : null, cells };
  });
}
