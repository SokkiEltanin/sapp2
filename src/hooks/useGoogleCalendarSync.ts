import { useCallback, useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useCalendarStore } from '@/store/calendarStore';
import { googleCalendarService } from '@/services/googleCalendarService';
import { fetchDeviceEvents, listDeviceCalendars, deviceCalendarsSupported } from '@/services/deviceCalendar';
import { useDeviceCalendarStore } from '@/store/deviceCalendarStore';
import { loadGcalCache, saveGcalCache } from '@/services/gcalCache';
import { withoutDuplicates, autoPickCalendars } from '@/utils/deviceCalendarMap';

// Wzorzec 1:1 z `useHealthSync.ts` (dedup `inFlight` + throttle) — wydzielone z
// `app/(tabs)/tasks.tsx`'s inline `useEffect` (2026-11-08, user: "jak wchodzę do
// apki to kalendarz sie nie ładuje na dashbordzie a powinien... tylko rozsądnie
// bez lagów") — TYLKO `tasks.tsx` wołał `googleCalendarService.fetchEvents()`,
// więc `gcalEvents` w Dashboardzie było czymkolwiek zostało w store z ostatniej
// sesji (albo puste) dopóki user nie odwiedził Zadań. `fetchEvents()` sam w
// sobie jest bezpiecznym no-opem dla niepołączonych kont (`refreshToken()`
// łapie błąd braku sesji Google i zwraca `null` → `[]`), więc hook woła go bez
// osobnego sprawdzania "czy połączone". Throttle (5 min, jak w health) —
// "rozsądnie bez lagów": każde wejście na Dashboard/Zadania odświeża, ale nie
// częściej niż raz na 5 min nawet przy szybkim przełączaniu zakładek.
const THROTTLE_MS = 2 * 60_000; // 2026-12-08: 5 → 2 min (świeższe eventy po powrocie do appki)
let lastSyncedAt = 0;
let inFlight: Promise<void> | null = null;

async function syncNow(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    if (Date.now() - lastSyncedAt < THROTTLE_MS) return;
    // Komputer: brak natywnego logowania Google — wydarzenia przychodzą z telefonu
    // (dokument synchronizacji `gcal`); pobranie tutaj zwróciłoby [] i je wyczyściło.
    if (Platform.OS === 'web') return;
    // + wybrane kalendarze telefonu (2026-12-19, services/deviceCalendar.ts) — w tej samej liście, więc widzą je
    // kalendarz, Dashboard, Praca, zegarek i kopia na komputer; bez dubli z tym, co przyszło z Google.
    // Pierwsza zgoda na kalendarz telefonu → zaznacz kalendarze same (bez świąt/urodzin), raz (deviceCalendarStore.chosen).
    if (!useDeviceCalendarStore.getState().chosen && deviceCalendarsSupported()) {
      const list = await listDeviceCalendars().catch(() => []);
      if (list.length) useDeviceCalendarStore.getState().autoPick(autoPickCalendars(list));
    }
    await loadGcalCache();
    const [g, d] = await Promise.all([
      googleCalendarService.fetchEvents().catch(() => null),
      fetchDeviceEvents(useDeviceCalendarStore.getState().ids),
    ]);
    // Źródło z błędem zostaje przy poprzednich wydarzeniach (2026-12-26).
    const prev = useCalendarStore.getState().gcalEvents;
    const fetched = g ?? prev.filter((e) => e.id.startsWith('gcal-'));
    const device = d ?? prev.filter((e) => e.id.startsWith('dev-'));
    const all = device.length ? [...fetched, ...withoutDuplicates(device, fetched)] : fetched;
    useCalendarStore.getState().setGcalEvents(all);
    if (g && d) { lastSyncedAt = Date.now(); saveGcalCache(all).catch(() => {}); }
    else lastSyncedAt = Date.now() - THROTTLE_MS + 20_000; // błąd → ponów po 20 s przy następnej okazji
  })().finally(() => { inFlight = null; });
  return inFlight;
}

/** Pobierz kalendarz od razu, z pominięciem 5-min przerwy (po zapisie w formularzu). */
export async function refreshGoogleCalendarNow(): Promise<void> {
  // Trwające pobieranie zaczęło się PRZED zmianą i przyniesie starą wersję — poczekaj na nie i pobierz jeszcze raz.
  if (inFlight) await inFlight.catch(() => {});
  lastSyncedAt = 0;
  return syncNow().catch(() => {});
}

// 2026-12-08, user: „czasami nie aktualizuje się na bieżąco zakładka eventów”: sync szedł TYLKO przy
// zamontowaniu ekranu (Dashboard montuje się raz), więc zmiany w Google Calendar nie dochodziły, dopóki
// appka nie została zabita. Teraz też przy wejściu na zakładkę, powrocie appki z tła i co 2 min,
// gdy appka jest na wierzchu (throttle bez zmian).
export function useGoogleCalendarSync(): void {
  useFocusEffect(useCallback(() => { syncNow().catch(() => {}); }, []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') syncNow().catch(() => {}); });
    const timer = setInterval(() => { if (AppState.currentState === 'active') syncNow().catch(() => {}); }, THROTTLE_MS + 1000);
    return () => { sub.remove(); clearInterval(timer); };
  }, []);
}
