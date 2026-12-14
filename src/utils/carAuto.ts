import type { CarBlinker, CarLights } from '@/types/vehicles';

// Auto światła / awaryjne na renderze auta (2026-12-14, user: „w dzień jest dzień, wieczorem zapalają się
// światła jak ciemno za oknem (wschód/zachód z pogody), a awaryjne świecą, jak coś jest do wymiany pilne”).
// `lights` brak/'auto' → mijania od zachodu do wschodu; `blinker` brak/'off' → awaryjne przy przekroczonym terminie.

type Sun = { date: string; sunrise: string; sunset: string };

// Przybliżony wschód/zachód (Polska, czas lokalny z DST) — gdy nie ma pogody.
const RISE = [7.7, 7.0, 6.0, 5.9, 4.9, 4.3, 4.5, 5.2, 6.0, 6.9, 6.9, 7.6];
const SET = [15.6, 16.5, 17.4, 19.3, 20.1, 20.7, 20.6, 19.9, 18.8, 17.6, 15.6, 15.3];

const pad = (n: number) => String(n).padStart(2, '0');
const localIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Czy jest ciemno: z dziennego wschodu/zachodu pogody (czas lokalny "YYYY-MM-DDTHH:MM"), inaczej z tabeli. */
export function isDarkAt(daily: Sun[] | null | undefined, now: Date = new Date()): boolean {
  const t = localIso(now);
  const d = daily?.find((x) => x.date === t.slice(0, 10));
  if (d?.sunrise && d?.sunset) return t < d.sunrise || t >= d.sunset;
  const h = now.getHours() + now.getMinutes() / 60, m = now.getMonth();
  return h < RISE[m] || h >= SET[m];
}

/** Światła i migacz do narysowania (ręczny wybór ma pierwszeństwo). */
export function resolveCarLights(lights: CarLights | undefined, blinker: CarBlinker | undefined, dark: boolean, urgent: boolean):
  { lights: Exclude<CarLights, 'auto'>; blinker: CarBlinker } {
  return {
    lights: !lights || lights === 'auto' ? (dark ? 'low' : 'off') : lights,
    blinker: !blinker || blinker === 'off' ? (urgent ? 'hazard' : 'off') : blinker,
  };
}
