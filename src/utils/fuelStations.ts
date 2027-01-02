import type { Expense } from '@/types/finances';
import type { FuelLog, FuelType } from '@/types/vehicles';

// Stacja i rabat przy tankowaniu (2027-01-02). `FuelLog.amount` to zawsze kwota zapłacona; `discount` mówi, ile zdjął
// rabat, więc cena z pylonu = (amount + discount) / litry. Ceny są tylko własne: nic nie wychodzi z telefonu.
const BRANDS: [RegExp, string][] = [
  [/\borlen\b/i, 'Orlen'], [/\bshell\b/i, 'Shell'], [/\bbp\b/i, 'BP'], [/circle\s*k\b/i, 'Circle K'], [/\bmoya\b/i, 'Moya'],
  [/\bamic\b/i, 'Amic'], [/\blotos\b/i, 'Lotos'], [/\bmol\b/i, 'MOL'], [/auchan/i, 'Auchan'], [/intermarche|intermarché/i, 'Intermarché'],
  [/carrefour/i, 'Carrefour'], [/\bavia\b/i, 'Avia'], [/\bhuzar\b/i, 'Huzar'],
];
/** Podpowiedzi, zanim zbierze się własna historia. */
const COMMON = ['Orlen', 'Shell', 'BP', 'Circle K', 'Moya'];

const key = (s: string) => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const brandOf = (s?: string | null) => BRANDS.find(([re]) => re.test(s ?? ''))?.[1] ?? null;
const r2 = (n: number) => Math.round(n * 100) / 100;
const newest = (a: FuelLog, b: FuelLog) => b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm;

/** Nazwa stacji z płatności („ORLEN STACJA NR 123” → „Orlen”); nieznana sieć → null, bo sklep to nie stacja. */
export const stationFromStore = (storeName?: string | null): string | null => brandOf(storeName);

/** Stacja wpisu: wpisana ręcznie, a bez niej odczytana z podpiętej płatności. */
export const stationOf = (f: FuelLog, expenses: Map<string, Pick<Expense, 'storeName'>>): string | null =>
  f.station?.trim() || (f.expenseId ? stationFromStore(expenses.get(f.expenseId)?.storeName) : null);

/** Cena litra przed rabatem; bez rabatu to samo co zapłacona. */
export const pumpPrice = (f: Pick<FuelLog, 'amount' | 'liters' | 'discount'>): number | null =>
  f.liters > 0 ? (f.amount + (f.discount ?? 0)) / f.liters : null;

/** Przyciski w formularzu: własne stacje od ostatniej, dalej znane sieci, razem `max`. */
export function stationChoices(logs: FuelLog[], expenses: Map<string, Pick<Expense, 'storeName'>>, max = 4): string[] {
  const out: string[] = [];
  const add = (s: string | null) => { if (s && out.length < max && !out.some((x) => key(x) === key(s))) out.push(s); };
  for (const f of [...logs].sort(newest)) add(stationOf(f, expenses));
  for (const c of COMMON) if (!out.some((x) => brandOf(x) === c)) add(c);
  return out;
}

/** Stacja dla płatności z banku: ostatnio wpisana z tej samej sieci („Orlen Główna”), inaczej sama sieć. */
export function guessStation(storeName: string | undefined, logs: FuelLog[], expenses: Map<string, Pick<Expense, 'storeName'>>): string | null {
  const brand = stationFromStore(storeName);
  if (!brand) return null;
  return [...logs].sort(newest).map((f) => stationOf(f, expenses)).find((s) => s && brandOf(s) === brand) ?? brand;
}

/** Ta sama stacja wpisana inaczej („orlen główna”) → zapis, który już mamy. */
export function sameSpelling(name: string, known: string[]): string {
  const t = name.replace(/\s+/g, ' ').trim();
  return known.find((k) => key(k) === key(t)) ?? t;
}

export interface StationRow { station: string; fuelType: FuelType; fills: number; date: string; paid: number; pump: number | null }
export interface StationStats { rows: StationRow[]; saved: number; savedFills: number }

/** Ostatnia cena na każdej stacji i rodzaju paliwa, od ostatnio odwiedzonej, oraz suma rabatów. */
export function stationStats(logs: FuelLog[], expenses: Map<string, Pick<Expense, 'storeName'>>): StationStats {
  const rows = new Map<string, StationRow>();
  let saved = 0, savedFills = 0;
  for (const f of [...logs].sort(newest)) {
    if (f.discount && f.discount > 0) { saved += f.discount; savedFills++; }
    const station = stationOf(f, expenses), pump = pumpPrice(f);
    if (!station || pump == null) continue;
    const k = `${key(station)}|${f.fuelType}`, had = rows.get(k);
    if (had) { had.fills++; continue; }
    rows.set(k, { station, fuelType: f.fuelType, fills: 1, date: f.date.slice(0, 10), paid: r2(f.amount / f.liters), pump: f.discount ? r2(pump) : null });
  }
  return { rows: [...rows.values()], saved: r2(saved), savedFills };
}
