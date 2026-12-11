import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { bgLog, batteryPct, flushBgLog } from '@/services/bgActivity';

// Rejestr pracy appki (2026-12-11): sesje na ekranie (z baterią na początku i końcu) i tyknięcie co 5 min,
// gdy JS żyje w tle — ile tyknięć, tyle ~5-minutowych okresów pracy JS przy schowanej appce.
const TICK_MS = 5 * 60_000;

export function useBgActivityTracker(): void {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let fgStart = AppState.currentState === 'active' ? Date.now() : 0;
    let tick: ReturnType<typeof setInterval> | null = null;
    const startTick = () => {
      if (tick) return;
      tick = setInterval(() => { batteryPct().then((b) => bgLog('tlo', 'JS żyje w tle', undefined, b)); }, TICK_MS);
    };
    const stopTick = () => { if (tick) { clearInterval(tick); tick = null; } };
    if (!fgStart) startTick();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        stopTick();
        if (!fgStart) fgStart = Date.now();
      } else if (s === 'background') {
        if (fgStart) {
          const from = fgStart; fgStart = 0;
          batteryPct().then((b) => { bgLog('ekran', 'na ekranie', Date.now() - from, b, from); flushBgLog().catch(() => {}); });
        }
        startTick();
      }
    });
    return () => { sub.remove(); stopTick(); };
  }, []);
}
