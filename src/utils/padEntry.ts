import { odometerReadings, type OdoReading } from '@/utils/vehicleDeadlines';
import { odoOffset, toDash, toTotal } from '@/utils/odoSwap';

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

/** Ostatni odczyt do dnia `date` w liczbach zegara, który był wtedy w aucie — od niego dopisuje się końcówka. */
export const lastDash = (v: Parameters<typeof odometerReadings>[0], date: string): number | null => {
  const lo = odometerBounds(v, date).lo;
  return lo ? Math.max(0, lo.km - odoOffset(v, date)) : null;
};
/** Odczyt w liczbach zegara z tamtego dnia (podpowiedzi „ostatnio…”, „było…”). */
export const dashAt = (v: Parameters<typeof odometerReadings>[0], r: { date: string; km: number }): number => toDash(v, r.date, r.km);
/** Przebieg ŁĄCZNY z pola tekstowego (prace, terminy, części): wpisana jest liczba z zegara, końcówka jak wyżej. 0 = nie wpisano. */
export function odometerFromText(v: Parameters<typeof odometerReadings>[0], date: string, text: string): number {
  const t = text.replace(/\s/g, '');
  const raw = Math.round(parseFloat(t.replace(',', '.'))) || 0;
  const dash = /^\d+$/.test(t) ? resolveOdometer(t, lastDash(v, date)).km ?? raw : raw;
  return dash > 0 ? toTotal(v, date, dash) : dash;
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

/**
 * Liczba ze skopiowanego tekstu do pola klawiatury (2026-12-27): „2,136.09”, „2 136,09 zł”, „-45,00 PLN” → „2136,09”, „45,00”.
 * Cały tekst musi być liczbą (ew. z walutą albo jednostką): numer konta, telefon, data czy zdanie niczego nie podsuną.
 * Liczba za długa albo za dokładna dla pola (kwota przy przebiegu) też nie. `unit` = to, co stało przy liczbie.
 */
export function clipNumber(raw: string | null | undefined, o: { decimals: number; maxInt: number }): { text: string; unit: string } | null {
  if (!raw || raw.length > 40) return null;
  const UNIT = '(zł|zl|pln|eur|€|usd|\\$|gbp|£|chf|czk|kč|km|kg|l)?';
  const m = raw.trim().toLowerCase().match(new RegExp(`^[-+−–]?\\s*${UNIT}\\s*[-+−–]?\\s*(\\d[\\d\\s.,']*)${UNIT}\\.?$`));
  if (!m || (m[1] && m[3])) return null;
  const num = m[2].trim().replace(/[\s']+/g, ' ');
  // tysiące po trzy cyfry tym samym znakiem, potem najwyżej jeden INNY znak dziesiętny
  const g = num.match(/^(\d{1,3})(?:([ .,])\d{3}(?:\2\d{3})*)(?:([.,])(\d{1,3}))?$/);
  let int: string, dec: string;
  if (g && g[2] !== g[3]) {
    dec = g[4] ?? '';
    int = (dec ? num.slice(0, -dec.length - 1) : num).replace(/\D/g, '');
  } else {
    const p = num.match(/^(\d+)(?:[.,](\d{1,3}))?$/);
    if (!p) return null;
    int = p[1]; dec = p[2] ?? '';
  }
  int = int.replace(/^0+(?=\d)/, '');
  if (dec.length > o.decimals) { if (/[1-9]/.test(dec.slice(o.decimals))) return null; dec = dec.slice(0, o.decimals); }
  if (int.length > o.maxInt || !/[1-9]/.test(int + dec)) return null;
  const unit = (m[1] || m[3] || '').replace(/^zl$|^pln$/, 'zł');
  return { text: dec ? `${int},${dec}` : int, unit: /^[a-z]{3}$/.test(unit) ? unit.toUpperCase() : unit };
}
