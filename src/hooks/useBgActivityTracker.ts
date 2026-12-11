import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { bgLog, batteryPct, flushBgLog } from '@/services/bgActivity';

// Rejestr pracy appki (2026-12-11): sesje na ekranie z poziomem baterii na końcu. (Tyknięcie co 5 min w tle
// usunięte — zegary JS w tle na Androidzie stoją, więc zawsze pokazywało „nie”, choć appka pracowała.)

export function useBgActivityTracker(): void {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let fgStart = AppState.currentState === 'active' ? Date.now() : 0;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        if (!fgStart) fgStart = Date.now();
      } else if (s === 'background') {
        if (fgStart) {
          const from = fgStart; fgStart = 0;
          batteryPct().then((b) => { bgLog('ekran', 'na ekranie', Date.now() - from, b, from); flushBgLog().catch(() => {}); });
        }
      }
    });
    return () => { sub.remove(); };
  }, []);
}
