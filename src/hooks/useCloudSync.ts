import { useEffect } from 'react';
import { AppState, InteractionManager } from 'react-native';
import { startCloudSync, stopCloudSync } from '@/services/cloudSync';
import { bgLog } from '@/services/bgActivity';

// Synchronizacja włączona, dopóki ktoś jest zalogowany (2026-11-13) — patrz
// services/cloudSync.ts. Wylogowanie zatrzymuje nasłuch.
// Start odłożony (2026-11-13, wydajność): pierwsze porównanie liczy skróty WSZYSTKICH
// elementów (przy tysiącach wydatków to zauważalna chwila na JS) — najpierw pierwszy
// ekran i animacje, potem synchronizacja w tle.
// Bateria (2026-12-11, user: „Sapp 17,8% baterii przy 7 min na ekranie”): proces żyje cały dzień
// (nasłuch powiadomień banku trzyma go w pamięci), więc nasłuch Firestore też trwał non stop.
// Teraz minutę po zejściu appki w tło nasłuch się zatrzymuje, a po powrocie startuje od nowa
// (porównanie skrótów dogania zmiany). W tle chmurę odświeża zadanie co godzinę (backgroundRefresh).
const START_DELAY_MS = 2500;
const STOP_AFTER_BG_MS = 60_000;

export function useCloudSync(uid: string | null | undefined): void {
  useEffect(() => {
    if (!uid || uid === 'web-preview') { stopCloudSync(); return; } // atrapa podglądu web
    let cancelled = false;
    let running = false;
    let task: { cancel: () => void } | null = null;
    let startT: ReturnType<typeof setTimeout> | null = null;
    let stopT: ReturnType<typeof setTimeout> | null = null;
    const start = (delay: number) => {
      if (running || startT) return;
      startT = setTimeout(() => {
        startT = null;
        task = InteractionManager.runAfterInteractions(() => {
          if (cancelled || AppState.currentState !== 'active') return;
          running = true;
          startCloudSync(uid).catch(() => {});
        });
      }, delay);
    };
    start(START_DELAY_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        if (stopT) { clearTimeout(stopT); stopT = null; }
        start(500);
      } else if (s === 'background' && !stopT) {
        if (startT) { clearTimeout(startT); startT = null; }
        const bgAt = Date.now();
        stopT = setTimeout(() => {
          stopT = null;
          if (running) { running = false; stopCloudSync(); bgLog('chmura', 'nasłuch chmury po zejściu w tło', Date.now() - bgAt, undefined, bgAt); }
        }, STOP_AFTER_BG_MS);
      }
    });
    return () => {
      cancelled = true; sub.remove();
      if (startT) clearTimeout(startT);
      if (stopT) clearTimeout(stopT);
      task?.cancel(); stopCloudSync();
    };
  }, [uid]);
}
