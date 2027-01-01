import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Odświeżanie w tle (2026-11-22, user: "praca w tle spoko, tylko pewnie zżerałoby baterię —
// w ustawieniach: co 15 min, co 1 h, co 3 h, nigdy"). 0 = nigdy (tylko po otwarciu appki).
export type BgInterval = 0 | 15 | 60 | 180;

interface BgState {
  interval: BgInterval;
  lastRun: number;      // ostatni przebieg w tle (ms)
  lastOk: boolean | null;
  setInterval: (v: BgInterval) => void;
  markRun: (ok: boolean) => void;
}

export const useBackgroundStore = create<BgState>()(
  persist(
    (set) => ({
      interval: 60,
      lastRun: 0,
      lastOk: null,
      setInterval: (interval) => set({ interval }),
      markRun: (ok) => set({ lastRun: Date.now(), lastOk: ok }),
    }),
    { name: 'background-refresh-v1', storage: createJSONStorage(() => safeStorage), partialize: (st) => ({ interval: st.interval, lastRun: st.lastRun, lastOk: st.lastOk }) },
  ),
);
