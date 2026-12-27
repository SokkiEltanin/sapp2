import type { MoodEntry } from '@/types/mood';
import type { Expense } from '@/types/finances';
import type { HealthLog } from './monthCards';
import { fvSplitOf, isOwnTransfer } from './fixedVariable';
import { foodSplitOf } from './foodStats';
import { welchP, bhPass, dayInflation } from './insights';

// Statystyki humoru (2026-11-18, user: "przy humorze mini przycisk do zakładki humoru —
// średnia, pixel year, wykresy, może zależności od zakupów"). Czyste funkcje
// (__tests__/moodStats.test.ts); widok: components/mood/MoodStatsSheet.tsx.
// Dzień = średnia ze wszystkich wpisów tego dnia (humor można zapisać kilka razy).

/** `energyKnown` = ktoś naprawdę podał energię (szybki wpis zapisuje środek skali). */
export interface DayMood { date: string; mood: number; energy: number; n: number; energyKnown?: boolean }

// Szybki humor (kropki na kaflu, powiadomienie) zapisuje energię 3, której nikt nie podał (2026-12-27).
const quickEntry = (e: MoodEntry) => e.energy === 3 && !e.tags?.length && !e.note;

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const avgOf = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function dailyMood(entries: MoodEntry[]): Map<string, DayMood> {
  const acc = new Map<string, { m: number; e: number; n: number; en: number }>();
  for (const e of entries) {
    if (!e.date) continue;
    const a = acc.get(e.date) ?? { m: 0, e: 0, n: 0, en: 0 };
    a.m += e.mood; a.n++;
    if (!quickEntry(e)) { a.e += e.energy; a.en++; }
    acc.set(e.date, a);
  }
  const out = new Map<string, DayMood>();
  for (const [date, a] of acc) out.set(date, { date, mood: a.m / a.n, energy: a.en ? a.e / a.en : 3, n: a.n, energyKnown: a.en > 0 });
  return out;
}

/** Ostatnie `span` dni (z dzisiaj) — po jednej pozycji na dzień, null = brak wpisu. */
export function lastDays(days: Map<string, DayMood>, span: number, now: Date = new Date()): { date: string; d: DayMood | null }[] {
  return Array.from({ length: span }, (_, i) => {
    const date = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (span - 1 - i)));
    return { date, d: days.get(date) ?? null };
  });
}

export interface MoodSummary { avg: number | null; energy: number | null; days: number; prevAvg: number | null; delta: number | null }
/** Średnia z ostatnich `span` dni vs poprzednie `span` dni. */
export function moodSummary(days: Map<string, DayMood>, span = 30, now: Date = new Date()): MoodSummary {
  const cur = lastDays(days, span, now).map((x) => x.d).filter(Boolean) as DayMood[];
  const prevEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - span);
  const prev = lastDays(days, span, prevEnd).map((x) => x.d).filter(Boolean) as DayMood[];
  const avg = avgOf(cur.map((d) => d.mood));
  const prevAvg = avgOf(prev.map((d) => d.mood));
  return {
    avg, energy: avgOf(cur.filter((d) => d.energyKnown !== false).map((d) => d.energy)), days: cur.length, prevAvg,
    delta: avg != null && prevAvg != null && prev.length >= 3 && cur.length >= 3 ? avg - prevAvg : null,
  };
}

export const WD_SHORT = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'];
/** Średni humor wg dnia tygodnia (pn…nd). */
export interface WeekdayAvg { label: string; avg: number | null; n: number; xs: number[] }
export function weekdayMood(days: Map<string, DayMood>): WeekdayAvg[] {
  const b = Array.from({ length: 7 }, () => [] as number[]);
  for (const d of days.values()) {
    const wd = (new Date(`${d.date}T12:00:00`).getDay() + 6) % 7;
    b[wd].push(d.mood);
  }
  return b.map((xs, i) => ({ label: WD_SHORT[i], avg: avgOf(xs), n: xs.length, xs }));
}

/** Dzień tygodnia, który najbardziej odstaje od pozostałych (≥ 0,3 od ich średniej, min. 4 wpisy) i to nie przypadkiem
 *  (test na 7 dni naraz; po miesiącu losowych danych „najlepszy dzień” miał prawie każdy, 2026-12-27) — albo null. */
export function oddWeekday(week: { avg: number | null; n: number; xs?: number[] }[]): { i: number; better: boolean } | null {
  let best: { i: number; d: number } | null = null;
  week.forEach((w, i) => {
    const rest = avgOf(week.filter((x, k) => k !== i && x.avg != null && x.n >= 2).map((x) => x.avg!));
    if (w.avg == null || w.n < 4 || rest == null) return;
    if (w.xs && welchP(w.xs, week.flatMap((x, k) => (k !== i ? x.xs ?? [] : []))) > 0.05 / 7) return;
    const d = w.avg - rest;
    if (Math.abs(d) >= 0.3 && (!best || Math.abs(d) > Math.abs(best.d))) best = { i, d };
  });
  const b = best as { i: number; d: number } | null;
  return b && { i: b.i, better: b.d > 0 };
}

/** Rok w pikselach: 12 miesięcy × liczba dni, wartość = średni humor albo null. */
export function yearPixels(days: Map<string, DayMood>, year: number): (number | null)[][] {
  return Array.from({ length: 12 }, (_, m) => {
    const n = new Date(year, m + 1, 0).getDate();
    return Array.from({ length: n }, (_, i) => days.get(`${year}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`)?.mood ?? null);
  });
}

/** Rok w pikselach dla dowolnej wartości 1..5 na dzień (sen). */
export function yearValues(by: Map<string, number>, year: number): (number | null)[][] {
  return Array.from({ length: 12 }, (_, m) => Array.from({ length: new Date(year, m + 1, 0).getDate() },
    (_, i) => by.get(`${year}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`) ?? null));
}
/** Ile dni na każdym z pięciu stopni (legenda roku). */
export function levelCounts(rows: (number | null)[][]): number[] {
  const out = [0, 0, 0, 0, 0];
  for (const r of rows) for (const v of r) if (v != null) out[Math.min(5, Math.max(1, Math.round(v))) - 1]++;
  return out;
}
/** Zależności podzielone na „lepszy, gdy” / „gorszy, gdy”; różnica < 0,15 = bez znaczenia (nie pokazujemy). */
export function splitLinks(links: MoodLink[]): { up: MoodLink[]; down: MoodLink[]; same: MoodLink[] } {
  return { up: links.filter((l) => l.diff >= 0.15), down: links.filter((l) => l.diff <= -0.15), same: links.filter((l) => Math.abs(l.diff) < 0.15) };
}

export interface MoodLink {
  key: string;
  label: string;      // "Sen 7 h i więcej"
  vs: string;         // "krócej"
  a: number; b: number; // średni humor: warunek spełniony / nie
  na: number; nb: number;
  diff: number;       // a − b
}

const MIN_DAYS = 3;   // tagi
const LINK_DAYS = 5;  // zależności: 3 dni na 3 dni to zwykle przypadek (2026-12-26)
const LINK_Q = 0.1; // odsetek przypadkowych wśród pokazanych (Benjamini–Hochberg na całej liście)
type Cand = MoodLink & { p: number };
const link = (key: string, label: string, vs: string, yes: number[], no: number[], infl = 1): Cand | null => {
  if (yes.length < LINK_DAYS || no.length < LINK_DAYS) return null;
  const a = avgOf(yes)!, b = avgOf(no)!;
  return { key, label, vs, a, b, na: yes.length, nb: no.length, diff: a - b, p: welchP(yes, no, infl) };
};

/** Wydatki "na bieżąco" danego dnia — bez stałych opłat i przelewów własnych. */
function dailySpend(expenses: Expense[]): { spend: Map<string, number>; sweets: Set<string> } {
  const spend = new Map<string, number>();
  const sweets = new Set<string>();
  for (const e of expenses) {
    if (e.type !== 'expense' || isOwnTransfer(e) || !e.date) continue;
    const d = e.date.slice(0, 10);
    const sp = fvSplitOf(e); // bez cudzych i podarowanych (2026-12-27), jak reszta appki
    if (sp.food + sp.variable > 0) spend.set(d, (spend.get(d) ?? 0) + sp.food + sp.variable);
    if ((foodSplitOf(e).get('słodycze') ?? 0) > 0) sweets.add(d);
  }
  return { spend, sweets };
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Zależności: średni humor w dni "z" vs "bez" (sen, kroki, wydatki, słodycze, czas z telefonem, weekend,
 * dzień po dużych zakupach). Tylko te z ≥5 dniami po obu stronach i różnicą większą niż przypadkowa, posortowane wg siły.
 */
export function moodLinks(days: Map<string, DayMood>, expenses: Expense[], health: HealthLog, screen: Record<string, { total: number }> = {}, goodDates?: Set<string>): MoodLink[] {
  const list = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  const { spend, sweets } = dailySpend(expenses);
  // Dni sprzed pierwszego wydatku w appce to nie „dni bez wydatków”.
  const from = expenses.reduce<string | null>((m, e) => { const d = e.type === 'expense' ? e.date?.slice(0, 10) : null; return d && (!m || d < m) ? d : m; }, null);
  const since = (d: DayMood, x: boolean) => (from && d.date >= from ? x : null);
  const out: (Cand | null)[] = [];
  const split = (pred: (d: DayMood) => boolean | null) => {
    const yes: number[] = [], no: number[] = [], xs: (number | null)[] = [];
    for (const d of list) { const p = pred(d); xs.push(p == null ? null : p ? 1 : 0); if (p == null) continue; (p ? yes : no).push(d.mood); }
    return [yes, no, dayInflation(xs, list.map((d) => d.mood))] as const;
  };

  out.push(link('sleep', 'Sen 7 h i więcej', 'krócej', ...split((d) => {
    const m = health[d.date]?.[1]; return m != null && m > 0 ? m >= 420 : null;
  })));
  out.push(link('steps', 'Ponad 8 000 kroków', 'mniej', ...split((d) => {
    const s = health[d.date]?.[0]; return s != null && s > 0 ? s >= 8000 : null;
  })));
  const nonZero = list.map((d) => spend.get(d.date) ?? 0).filter((v) => v > 0);
  const thr = Math.max(20, Math.round(median(nonZero) / 10) * 10);
  out.push(link('spend', `Wydatki ponad ${thr} zł`, 'mniej lub nic', ...split((d) => since(d, (spend.get(d.date) ?? 0) > thr))));
  out.push(link('nospend', 'Dzień bez wydatków', 'z wydatkami', ...split((d) => since(d, !spend.has(d.date)))));
  out.push(link('sweets', 'Kupione słodycze', 'bez słodyczy', ...split((d) => since(d, sweets.has(d.date)))));
  // Czas z telefonem (2026-11-22): próg = mediana dni z danymi, zaokrąglona do 30 min (min. 1 h).
  const scr = list.map((d) => screen[d.date]?.total).filter((v): v is number => v != null && v > 0);
  if (scr.length) {
    const sthr = Math.max(60, Math.round(median(scr) / 30) * 30);
    const hl = sthr % 60 ? `${Math.floor(sthr / 60)},5 h` : `${sthr / 60} h`;
    out.push(link('screen', `Ponad ${hl} z telefonem`, 'mniej', ...split((d) => { const v = screen[d.date]?.total; return v != null && v > 0 ? v > sthr : null; })));
  }
  // Jedna dobra rzecz z dnia (2026-11-22): dni z zapisaną dobrą rzeczą vs bez (od pierwszego wpisu).
  if (goodDates?.size) {
    const first = [...goodDates].sort()[0];
    out.push(link('good', 'Zapisana dobra rzecz dnia', 'bez', ...split((d) => (d.date >= first ? goodDates.has(d.date) : null))));
  }
  out.push(link('weekend', 'Weekend', 'dni robocze', ...split((d) => { const w = new Date(`${d.date}T12:00:00`).getDay(); return w === 0 || w === 6; })));

  // Do 9 porównań naraz: bez korekty co druga osoba z losowym humorem widziała „przyczynę” (2026-12-27).
  const cand = out.filter(Boolean) as Cand[];
  const pass = bhPass(cand.map((c) => c.p), LINK_Q);
  return cand.filter((_, i) => pass[i]).map(({ p: _p, ...l }): MoodLink => l).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
}

/** Tagi z wpisów: średni humor przy tagu (≥3 użycia), od najlepszego. */
export function tagMood(entries: MoodEntry[]): { tag: string; avg: number; n: number }[] {
  const m = new Map<string, number[]>();
  for (const e of entries) for (const t of e.tags ?? []) { const a = m.get(t) ?? []; a.push(e.mood); m.set(t, a); }
  return [...m.entries()].filter(([, xs]) => xs.length >= MIN_DAYS)
    .map(([tag, xs]) => ({ tag, avg: avgOf(xs)!, n: xs.length }))
    .sort((a, b) => b.avg - a.avg);
}
