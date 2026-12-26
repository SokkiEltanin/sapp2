import { useCallback } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useHealthStore } from '@/store/healthStore';
import { ensureHealthConnect, readHealthDay } from '@/services/healthConnectService';
import { STEPS_HOURLY_V } from '@/utils/stepsStats';
import { dayComplete } from '@/utils/healthDay';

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
    // Poprzednie dni — brakujące, niepełne albo odczytane, zanim się skończyły (utils/healthDay.ts dayComplete).
    // 6 dni: tydzień snu (z fazami) i kroków; od 2026-11-29 do 29 dni (30 dni kroków w oknie kroków) i kroki
    // godzinowe (`stepsHourly`) — stare snapshoty bez nich czytane ponownie raz.
    const { history, setDay } = useHealthStore.getState();
    for (let i = 1; i <= 29; i++) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const have = history[key];
      const sleepOk = i > 6 || have?.sleepStages || have?.sleepMinutes == null;
      if (have && sleepOk && have.stepsHourlyV === STEPS_HOURLY_V && dayComplete(key, have.readAt)) continue;
      try {
        const past = await readHealthDay(d);
        setDay(past);
        if (past.failed?.length) break; // Health Connect teraz nie oddaje danych — spróbujemy przy następnym odświeżeniu
      } catch { /* pomiń dzień */ }
    }
  })().finally(() => { inFlight = null; });
  return inFlight;
}

// Odświeża cache Health Connect przy wejściu na ekran i powrocie do appki (2026-12-26: zakładki są montowane raz,
// więc kroki stały do zamknięcia appki) — cichy
// no-op jeśli `connected===false` (user nigdy nie połączył) albo ostatnia
// synchronizacja była mniej niż `THROTTLE_MS` temu. Nie zwraca danych — czytaj
// `useHealthStore((st) => st.today)` osobno, ten hook tylko odświeża w tle.
export function useHealthSync(): void {
  useFocusEffect(useCallback(() => {
    syncNow().catch(() => {});
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') syncNow().catch(() => {}); });
    return () => sub.remove();
  }, []));
}
