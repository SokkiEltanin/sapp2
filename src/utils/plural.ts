import { isEn, tr } from '@/i18n';

// Odmiana liczebników po polsku: 1 wydatek, 2–4 wydatki (poza 12–14), 5+ wydatków.
// Po angielsku (2026-12-16): 1 → tłumaczenie formy `one`, reszta → tłumaczenie formy `many` (słownik en/*).
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n);
  if (isEn) return tr(a === 1 ? one : many);
  if (a === 1) return one;
  const d = a % 10, t = a % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

export const nWydatkow = (n: number) => `${n} ${plural(n, 'wydatek', 'wydatki', 'wydatków')}`;
/** Wiek: 31 lat, 32 lata, 35 lat. Po angielsku zostaje „{n} lat” → „{n} y/o” ze słownika. */
export const nLat = (n: number) => `${n} ${isEn ? 'lat' : plural(n, 'rok', 'lata', 'lat')}`;
