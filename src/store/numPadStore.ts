import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Klawiatura do liczb (2026-12-25, zasada 12 w CLAUDE.md: nowa rzecz musi dać się zmienić): nasza w arkuszu
// (components/design/NumPad.tsx) albo zwykła z telefonu. Ustawienia → Wygląd. Lokalnie, wybór per telefon.
export type NumPadMode = 'sapp' | 'system';
interface NumPadState {
  mode: NumPadMode; setMode: (m: NumPadMode) => void;
  /** liczba ze schowka nad klawiaturą (2026-12-27, components/design/usePadClip.ts) */
  clip: boolean; setClip: (v: boolean) => void;
}

export const useNumPadStore = create<NumPadState>()(
  persist(
    (set) => ({ mode: 'sapp', setMode: (mode) => set({ mode }), clip: true, setClip: (clip) => set({ clip }) }),
    { name: 'numpad-v1', storage: createJSONStorage(() => safeStorage), partialize: (s) => ({ mode: s.mode, clip: s.clip }) },
  ),
);
