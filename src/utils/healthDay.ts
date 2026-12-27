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
  if (!failed?.length) return out;
  const old = prev?.date === snap.date ? prev : null;
  // Dzień z błędem nie jest kompletny — `readAt` zostaje poprzedni (albo pusty), więc odczytamy go jeszcze raz (2026-12-27).
  if (old?.readAt) out.readAt = old.readAt; else delete out.readAt;
  if (!old) return out;
  for (const part of failed) for (const f of FIELDS[part]) (out as Record<string, unknown>)[f] = old[f];
  return out;
}

/** Dzień kompletny: odczytany po południu następnego dnia (zegarek zdąży dosłać wieczór i noc). */
export function dayComplete(date: string, readAt: string | undefined): boolean {
  if (!readAt) return false;
  const noon = new Date(`${date}T12:00:00`);
  noon.setDate(noon.getDate() + 1);
  return Date.parse(readAt) >= noon.getTime();
}
