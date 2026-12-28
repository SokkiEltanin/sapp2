import type { OdoSwap, Vehicle } from '@/types/vehicles';

// Wymiana licznika (2026-12-28). W danych KAŻDY przebieg to przebieg łączny auta, więc spalanie, km/miesiąc i termin oleju
// liczą się bez zmian. User wpisuje i widzi to, co pokazuje zegar w aucie: `toTotal` przy zapisie, `toDash` przy wyświetlaniu.
// Bez wymiany oba nic nie robią. Testy: __tests__/odoSwap.test.ts.
type Src = Partial<Pick<Vehicle, 'odoSwaps' | 'fuelLog' | 'odometerLog' | 'maintenance' | 'ownedSince' | 'ownedKm'>>;

const day = (d: string) => d.slice(0, 10);
export const swapsOf = (v: Src): OdoSwap[] => [...(v.odoSwaps ?? [])].sort((a, b) => a.date.localeCompare(b.date) || a.totalKm - b.totalKm);
export const lastSwap = (v: Src): OdoSwap | null => swapsOf(v).pop() ?? null;
const gain = (s: OdoSwap) => s.totalKm - s.newKm;

/** Ile km dołożyć do zegara, który był w aucie tego dnia (w dniu wymiany: nowego). */
export function odoOffset(v: Src, date: string): number {
  const s = swapsOf(v).filter((x) => day(x.date) <= day(date)).pop();
  return s ? gain(s) : 0;
}
/** Zegar sprzed ostatniej wymiany z tego dnia. */
const offsetBefore = (v: Src, date: string) => odoOffset({ odoSwaps: swapsOf(v).filter((x) => day(x.date) < day(date)) }, date);

/** Przebieg łączny → to, co pokazywał wtedy zegar. */
export function toDash(v: Src, date: string, total: number): number {
  const today = swapsOf(v).filter((x) => day(x.date) === day(date));
  // Wpis z dnia wymiany, ale sprzed niej (tankowanie rano).
  if (today.length && total < today[0].totalKm) return total - offsetBefore(v, date);
  return total - odoOffset(v, date);
}
/** Zegar → przebieg łączny. W dniu wymiany stary zegar poznajemy po tym, że liczba pasuje do niego, a nie do nowego. */
export function toTotal(v: Src, date: string, dash: number): number {
  const s = swapsOf(v).filter((x) => day(x.date) === day(date)).pop();
  if (s) {
    const old = dash + offsetBefore(v, date);
    if (old <= s.totalKm && s.totalKm - old < Math.abs(dash - s.newKm)) return old;
  }
  return dash + odoOffset(v, date);
}

/** Przesuń odczyty od dnia `date`, które `pick` uzna za zrobione nowym zegarem. */
function shift(v: Vehicle, date: string, by: number, pick: (total: number) => boolean): Pick<Vehicle, 'fuelLog' | 'odometerLog' | 'maintenance' | 'ownedKm'> {
  const fix = (d: string, km: number) => (km > 0 && day(d) >= day(date) && pick(km) ? km + by : km);
  return {
    fuelLog: v.fuelLog.map((f) => ({ ...f, odometerKm: fix(f.date, f.odometerKm) })),
    odometerLog: v.odometerLog.map((o) => ({ ...o, km: fix(o.date, o.km) })),
    maintenance: v.maintenance.map((m) => (m.odometerKm != null ? { ...m, odometerKm: fix(m.date, m.odometerKm) } : m)),
    ownedKm: v.ownedKm && v.ownedSince ? fix(v.ownedSince, v.ownedKm) : v.ownedKm,
  };
}

/**
 * Dopisz wymianę: `oldKm` i `newKm` tak, jak pokazywały zegary. Odczyty wpisane już z nowego zegara (bliżej nowego niż
 * starego) dostają brakujące km; reszta zostaje. Wymiany dopisuje się po kolei — tylko po ostatniej.
 */
export function addSwap(v: Vehicle, s: { id: string; date: string; oldKm: number; newKm: number }): Partial<Vehicle> {
  const prev = odoOffset(v, s.date);
  const swap: OdoSwap = { id: s.id, date: day(s.date), totalKm: s.oldKm + prev, newKm: s.newKm };
  const near = (total: number) => Math.abs(total - prev - s.newKm) < Math.abs(total - prev - s.oldKm);
  return { ...shift(v, s.date, gain(swap) - prev, near), odoSwaps: [...swapsOf(v), swap] };
}
/** Usuń ostatnią wymianę: późniejsze odczyty wracają do liczb z zegara. */
export function dropLastSwap(v: Vehicle): Partial<Vehicle> {
  const all = swapsOf(v), s = all.pop();
  if (!s) return {};
  const prev = odoOffset({ odoSwaps: all }, s.date);
  return { ...shift(v, s.date, prev - gain(s), (total) => total >= s.totalKm), odoSwaps: all.length ? all : undefined };
}
