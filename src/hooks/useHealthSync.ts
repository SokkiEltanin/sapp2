import { useEffect } from 'react';
import { useHealthStore } from '@/store/healthStore';
import { ensureHealthConnect, readHealthDay } from '@/services/healthConnectService';
import { STEPS_HOURLY_V } from '@/utils/stepsStats';

const THROTTLE_MS = 5 * 60_000; // 5 min — odśwież na focus ekranu, ale nie częściej

let inFlight: Promise<void> | null = null;

async function syncNow(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const { connected, lastSyncedAt, setToday } = useHealthStore.getState();
    if (!connected) return;
    if (lastSyncedAt && Date.now() - new Date(lastSyncedAt).getTime() < THROTTLE_MS) return;
    // `ensureHealthConnect()` tu NIE pokaże dialogu — zgoda już przyznana z
    // wcześniejszego "Połącz" w Ustawieniach, to tylko potwierdza że dalej jest
    // ważna (sprawdza `getGrantedPermissions()` przed ewentualnym promptem).
    const res = await ensureHealthConnect();
    if (!res.ok) return;
    const snap = await readHealthDay(new Date());
    setToday(snap);
    // Poprzednie dni — tylko brakujące albo niepełne; przeszłe dni się nie zmieniają, więc czytane raz.
    // 6 dni: tydzień snu (z fazami) i kroków; od 2026-11-29 do 29 dni (30 dni kroków w oknie kroków) i kroki
    // godzinowe (`stepsHourly`) — stare snapshoty bez nich czytane ponownie raz.
    const { history, setDay } = useHealthStore.getState();
    for (let i = 1; i <= 29; i++) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const have = history[key];
      const sleepOk = i > 6 || have?.sleepStages || have?.sleepMinutes == null;
      if (have && sleepOk && have.stepsHourlyV === STEPS_HOURLY_V) continue;
      try { setDay(await readHealthDay(d)); } catch { /* pomiń dzień */ }
    }
  })().finally(() => { inFlight = null; });
  return inFlight;
}

// Odświeża cache Health Connect przy montowaniu ekranu (Dashboard/Daily) — cichy
// no-op jeśli `connected===false` (user nigdy nie połączył) albo ostatnia
// synchronizacja była mniej niż `THROTTLE_MS` temu. Nie zwraca danych — czytaj
// `useHealthStore((st) => st.today)` osobno, ten hook tylko odświeża w tle.
export function useHealthSync(): void {
  useEffect(() => { syncNow().catch(() => {}); }, []);
}
