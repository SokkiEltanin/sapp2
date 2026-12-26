import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { HealthDaySnapshot } from '@/types/health';
import { safeStorage } from '@/services/safeStorage';
import { mergeHealthDay } from '@/utils/healthDay';

// Cache Health Connect — ten sam wzorzec co `moodStore.ts`
// (zustand+persist+AsyncStorage). `connected` = user raz pomyślnie przeszedł
// `ensureHealthConnect()` z Ustawień (patrz `healthConnectService.ts`) — UI czyta
// TYLKO store, nie woła Health Connect bezpośrednio (patrz `hooks/useHealthSync.ts`).
//
// 2026-11-13 (Daily: szczegóły snu, tydzień kroków): `history` = snapshoty ostatnich
// dni (klucz YYYY-MM-DD, max 30), `manualWeights` = waga wpisana ręcznie w appce
// (Health Connect tylko do odczytu — nie prosimy o zapis).
export interface ManualWeight { date: string; kg: number; at: string }

interface HealthState {
  connected: boolean;
  today: HealthDaySnapshot | null;
  history: Record<string, HealthDaySnapshot>;
  manualWeights: ManualWeight[];
  hcWeights: Record<string, number>; // waga z zegarka/wagi, dzień → kg, na zawsze (`history` trzyma tylko 30 dni)
  lastSyncedAt: string | null; // ISO
  brand: string | null;        // marka zegarka (utils/watchBrands.ts), 2026-12-12
  setBrand: (b: string | null) => void;
  setConnected: (v: boolean) => void;
  setToday: (snap: HealthDaySnapshot) => void;
  setDay: (snap: HealthDaySnapshot) => void;
  addWeight: (kg: number, date: string) => void;
  removeWeight: (at: string) => void;
}

const trim = (h: Record<string, HealthDaySnapshot>) => {
  const keys = Object.keys(h).sort().slice(-30);
  return Object.fromEntries(keys.map((k) => [k, h[k]]));
};

const logWeight = (log: Record<string, number>, s: HealthDaySnapshot) =>
  (s.weightKg && s.weightDate && log[s.weightDate] !== s.weightKg ? { ...log, [s.weightDate]: s.weightKg } : log);

export const useHealthStore = create<HealthState>()(
  persist(
    (set) => ({
      connected: false,
      today: null,
      history: {},
      manualWeights: [],
      hcWeights: {},
      lastSyncedAt: null,
      brand: null,
      setBrand: (b) => set({ brand: b }),
      setConnected: (v) => set({ connected: v }),
      setToday: (raw) => set((st) => {
        const snap = mergeHealthDay(st.history[raw.date], raw);
        return { today: snap, history: trim({ ...st.history, [snap.date]: snap }), hcWeights: logWeight(st.hcWeights, snap), lastSyncedAt: new Date().toISOString() };
      }),
      setDay: (raw) => set((st) => {
        const snap = mergeHealthDay(st.history[raw.date], raw);
        return { history: trim({ ...st.history, [snap.date]: snap }), hcWeights: logWeight(st.hcWeights, snap) };
      }),
      addWeight: (kg, date) => set((st) => ({ manualWeights: [...st.manualWeights, { date, kg, at: new Date().toISOString() }].slice(-5000) })),
      removeWeight: (at) => set((st) => ({ manualWeights: st.manualWeights.filter((w) => w.at !== at) })),
    }),
    {
      name: 'health-store-v1',
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => ({
        connected: state.connected, today: state.today, history: state.history,
        manualWeights: state.manualWeights, hcWeights: state.hcWeights, lastSyncedAt: state.lastSyncedAt, brand: state.brand,
      }),
    },
  ),
);
