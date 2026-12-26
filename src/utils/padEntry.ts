import { odometerReadings, type OdoReading } from '@/utils/vehicleDeadlines';

// Wpisywanie liczb klawiaturą w arkuszu (2026-12-25, FuelSheet) — czyste funkcje, testy: __tests__/padEntry.test.ts.
export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | 'back';

/** Tekst po klawiszu. `fresh` = pole właśnie wybrane, ma już wartość: cyfra zaczyna od nowa, ⌫ poprawia końcówkę. */
export function padPress(text: string, key: PadKey, o: { decimals: number; maxInt: number; fresh?: boolean }): string {
  if (key === 'back') return text.slice(0, -1);
  const t = o.fresh ? '' : text;
  if (key === ',') return o.decimals === 0 || t.includes(',') ? t : `${t || '0'},`;
  const [int, dec] = t.split(',');
  if (dec != null) return dec.length >= o.decimals ? t : t + key;
  if (int === '0') return key;
  return int.length >= o.maxInt ? t : t + key;
}
export const padValue = (text: string): number | null => {
  const n = parseFloat(text.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
export const padText = (n: number | null | undefined, decimals: number): string =>
  n == null || !(n > 0) ? '' : n.toFixed(decimals).replace('.', ',');

/** Końcówka przebiegu nie może oznaczać skoku większego niż to — dłuższą trasę wpisuje się całą liczbą. */
const MAX_TAIL_KM = 2000;
/**
 * Przebieg z wpisanych cyfr. Licznik tylko rośnie, więc wystarczy końcówka: ostatnio 278 336, wpisane „587” →
 * 278 587, „120” → 279 120 (najbliższa liczba nie mniejsza od ostatniej). Tyle cyfr co na liczniku (lub więcej)
 * = cała liczba. `prefix` = cyfry dopisane przez appkę (przygaszone). null = jeszcze nie wiadomo.
 */
export function resolveOdometer(digits: string, last: number | null): { km: number | null; prefix: string } {
  if (!digits) return { km: null, prefix: '' };
  const n = parseInt(digits, 10);
  if (last == null || !(last > 0) || digits.length >= String(last).length) return { km: n > 0 ? n : null, prefix: '' };
  const mod = 10 ** digits.length;
  let km = Math.floor(last / mod) * mod + n;
  if (km < last) km += mod;
  if (km - last > MAX_TAIL_KM) return { km: null, prefix: '' };
  return { km, prefix: String(km).slice(0, -digits.length) };
}

/** Przebieg z pola tekstowego (prace, terminy, części): końcówka jak wyżej, cała liczba bez zmian. 0 = nie wpisano. */
export function odometerFromText(v: Parameters<typeof odometerReadings>[0], date: string, text: string): number {
  const t = text.replace(/\s/g, '');
  const raw = Math.round(parseFloat(t.replace(',', '.'))) || 0;
  if (!/^\d+$/.test(t)) return raw;
  return resolveOdometer(t, odometerBounds(v, date).lo?.km ?? null).km ?? raw;
}
export const groupDigits = (t: string): string => t.replace(/^\d+/, (int) => int.replace(/\B(?=(\d{3})+(?!\d))/g, ' '));

/** Odczyty, między którymi musi być przebieg z dnia `date`: ostatni do tego dnia i pierwszy późniejszy. */
export function odometerBounds(v: Parameters<typeof odometerReadings>[0], date: string): { lo: OdoReading | null; hi: OdoReading | null } {
  const all = odometerReadings(v);
  const lo = all.filter((r) => r.date <= date).reduce<OdoReading | null>((a, r) => (!a || r.km >= a.km ? r : a), null);
  const hi = all.filter((r) => r.date > date).reduce<OdoReading | null>((a, r) => (!a || r.km < a.km ? r : a), null);
  return { lo, hi: hi && lo && hi.km < lo.km ? null : hi };   // sprzeczna historia → górnej granicy nie pilnujemy
}
/**
 * Czy przebieg pasuje do historii. Mniej niż odczyt z WCZEŚNIEJSZEGO dnia = błąd (licznik się nie cofa); mniej niż
 * odczyt z tego samego dnia przechodzi (tankowanie rano, licznik wpisany wieczorem).
 */
export function odometerProblem(v: Parameters<typeof odometerReadings>[0], date: string, km: number): { kind: 'low' | 'high'; than: OdoReading } | null {
  const before = odometerReadings(v).filter((r) => r.date < date).reduce<OdoReading | null>((a, r) => (!a || r.km >= a.km ? r : a), null);
  if (before && km < before.km) return { kind: 'low', than: before };
  const { hi } = odometerBounds(v, date);
  return hi && km > hi.km ? { kind: 'high', than: hi } : null;
}

/**
 * Podejrzany skok licznika (2026-12-26, przegląd UX: 999 999 przechodziło po cichu i blokowało każdy następny odczyt).
 * Nie blokuje — formularz pyta „Zapisz mimo to”. Zwraca różnicę km albo null.
 */
export function odometerJump(v: Parameters<typeof odometerReadings>[0], date: string, km: number): number | null {
  const { lo } = odometerBounds(v, date);
  if (!lo || !(km > lo.km)) return null;
  const days = Math.max(0, Math.round((Date.parse(date.slice(0, 10)) - Date.parse(lo.date)) / 86400000));
  return km - lo.km > 3000 + days * 100 ? km - lo.km : null;
}

/** Spalanie, które raczej jest literówką (l/100; prąd ma inne jednostki). */
export const oddConsumption = (cons: number | null | undefined, electric = false): boolean =>
  cons != null && (electric ? cons < 5 || cons > 60 : cons < 1.5 || cons > 25);

/** Przebieg w formularzu po zmianie daty: dzisiejszy stan licznika nie pasuje do wpisu z przeszłości. */
export const odoForDate = (text: string, current: number | null, date: string, today: string): string =>
  date >= today ? (text || (current != null ? String(current) : '')) : text === String(current ?? '') ? '' : text;
