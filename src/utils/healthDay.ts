import type { HealthDaySnapshot, HealthPart } from '@/types/health';

// Zapis dnia z Health Connect (2026-12-26, przegląd). Dzień czytany w południe zostawał z połową kroków na zawsze,
// a jeden błąd odczytu zerował dobre liczby.

const FIELDS: Record<HealthPart, (keyof HealthDaySnapshot)[]> = {
  steps: ['steps', 'stepsHourly', 'stepsHourlyV'],
  sleep: ['sleepMinutes', 'sleepDeepMin', 'sleepRemMin', 'sleepLightMin', 'sleepAwakeMin', 'sleepFrom', 'sleepTo', 'sleepStages', 'sleepStartMs', 'sleepEndMs'],
  weight: ['weightKg', 'weightDate'],
  hr: ['restingHeartRate'],
  water: ['hydrationMl'],
};

/** Nowy odczyt + poprzedni: części z błędem zostają stare. */
export function mergeHealthDay(prev: HealthDaySnapshot | null | undefined, snap: HealthDaySnapshot): HealthDaySnapshot {
  const { failed, ...out } = snap;
  if (!failed?.length || prev?.date !== snap.date) return out;
  for (const part of failed) for (const f of FIELDS[part]) (out as Record<string, unknown>)[f] = prev[f];
  return out;
}

/** Dzień kompletny: odczytany po południu następnego dnia (zegarek zdąży dosłać wieczór i noc). */
export function dayComplete(date: string, readAt: string | undefined): boolean {
  if (!readAt) return false;
  const noon = new Date(`${date}T12:00:00`);
  noon.setDate(noon.getDate() + 1);
  return Date.parse(readAt) >= noon.getTime();
}
