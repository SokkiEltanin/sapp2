import { useEffect } from 'react';
import { AppState, InteractionManager, Platform } from 'react-native';
import { startCloudSync, stopCloudSync, pauseCloudSync, pushPendingNow, reloadSyncedStores, watchEarlyExpenses } from '@/services/cloudSync';
import { bgLog } from '@/services/bgActivity';
import { freezeStores } from '@/services/safeStorage';
import { logError } from '@/services/errorLog';
import { ensureDataOwner, ownerChangedElsewhere, restartApp } from '@/services/dataOwner';
import { resumeAfterSignIn } from '@/services/signedOut';

// Synchronizacja włączona, dopóki ktoś jest zalogowany (2026-11-13) — patrz
// services/cloudSync.ts. Wylogowanie zatrzymuje nasłuch.
// Start odłożony (2026-11-13, wydajność): pierwsze porównanie liczy skróty WSZYSTKICH
// elementów (przy tysiącach wydatków to zauważalna chwila na JS) — najpierw pierwszy
// ekran i animacje, potem synchronizacja w tle.
// Bateria (2026-12-11): proces żyje cały dzień (nasłuch powiadomień banku), a Firestore z long pollingiem
// odpytywał serwer non stop (Samsung: 9 h w tle, 1 h 55 min CPU, 126 tys. pakietów). Pierwsza wersja wyłączała
// „minutę po schowaniu” — ale zegary JS w tle na Androidzie stoją, więc nigdy się nie wyłączała. Teraz od razu:
// schowanie → wypchnij zmiany, zatrzymaj nasłuch, wyłącz sieć Firestore; powrót → start od nowa.
// W tle chmurę odświeża zadanie co godzinę (backgroundRefresh).
const START_DELAY_MS = 2500;
const MAX_WAIT_MS = 3000;

export function useCloudSync(uid: string | null | undefined): void {
  useEffect(() => watchEarlyExpenses(), []);
  // Web, dwie karty: każda miała w pamięci swoją wersję danych, a pamięć przeglądarki jest wspólna — karta otwarta
  // wcześniej uznawała nowe wpisy z drugiej za usunięte i kasowała je w chmurze (2026-12-26).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const waiting = new Map<string, ReturnType<typeof setTimeout>>();
    const onStorage = (e: StorageEvent) => {
      if (!e.key) return;
      if (ownerChangedElsewhere(e.key, e.newValue)) { freezeStores(true); window.location.reload(); return; }
      const key = e.key.replace(/__c\d+$/, '');
      clearTimeout(waiting.get(key));
      waiting.set(key, setTimeout(() => { waiting.delete(key); reloadSyncedStores(key).catch(() => {}); }, 300));
    };
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener('storage', onStorage); waiting.forEach((t) => clearTimeout(t)); };
  }, []);

  useEffect(() => {
    if (!uid || uid === 'web-preview') { stopCloudSync(); return; } // atrapa podglądu web
    let cancelled = false;
    let running = false;
    let task: { cancel: () => void } | null = null;
    let startT: ReturnType<typeof setTimeout> | null = null;
    // Inne konto niż właściciel danych w telefonie → wyczyść i restart, zanim cokolwiek pójdzie do chmury.
    const owner: Promise<boolean> = ensureDataOwner(uid).then((r) => {
      if (r === 'wiped') { restartApp(); return false; }
      // Plan wieczorny liczony na ekranie logowania nie widział jeszcze właściciela danych (2026-12-27).
      resumeAfterSignIn().then(() => import('@/services/moodReminders')).then((m) => m.syncMoodReminders()).catch(() => {});
      return true;
    }).catch((e) => { logError('zmiana konta: czyszczenie danych', e); return false; }); // bez pewności, czyje to dane, nic nie wysyłamy (2027-01-02)
    const start = (delay: number) => {
      if (running || startT) return;
      startT = setTimeout(() => {
        startT = null;
        // Po animacjach, ale najpóźniej po MAX_WAIT_MS (2026-12-19, user: web „Stan: wyłączona”, dane sprzed tygodnia):
        // zapętlone animacje (pogoda, monety w Saldzie — na komputerze widoczne naraz) trzymają InteractionManager
        // bez końca, więc `runAfterInteractions` nigdy nie ruszał i nasłuch po powrocie do karty już nie wstawał.
        let fired = false;
        const run = () => {
          if (fired) return;
          fired = true;
          clearTimeout(maxT);
          task = null;
          if (cancelled || AppState.currentState !== 'active') return;
          running = true;
          owner.then((ok) => {
            if (ok && !cancelled && running) startCloudSync(uid).catch(() => {});
          });
        };
        const maxT = setTimeout(run, MAX_WAIT_MS);
        const ia = InteractionManager.runAfterInteractions(run);
        task = { cancel: () => { fired = true; clearTimeout(maxT); ia.cancel(); } };
      }, delay);
    };
    start(START_DELAY_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') { if (Platform.OS === 'web') reloadSyncedStores().catch(() => {}); start(300); }
      else if (s === 'background') {
        const pendingStart = !!startT || !!task;
        if (startT) { clearTimeout(startT); startT = null; }
        task?.cancel(); task = null;
        // Mikrozadanie: najpierw inne obsługi schowania (np. edytor auta zapisuje szkic do store'a), potem wysyłka.
        if (running) { running = false; Promise.resolve().then(() => pauseCloudSync()).catch(() => {}); bgLog('chmura', 'chmura wyłączona po schowaniu', 0); }
        // Schowane przed startem synchronizacji (np. otwarte na chwilę, odhaczone zadanie, wyjście) → wyślij same zmiany.
        else if (pendingStart) owner.then((ok) => { if (ok && !cancelled) pushPendingNow(uid).catch(() => {}); });
      }
    });
    return () => {
      cancelled = true; sub.remove();
      if (startT) clearTimeout(startT);
      task?.cancel(); stopCloudSync();
    };
  }, [uid]);
}
