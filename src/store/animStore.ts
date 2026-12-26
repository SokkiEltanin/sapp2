import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Animacje kafli (pogoda, pieniądze — components/design/pixelAnim.tsx). 2026-11-24, user: "na
// komputerze animacje zamrożone" — Windows z wyłączonymi "Efektami animacji" zgłasza przeglądarce
// "ogranicz ruch", a sceny słuchały systemu. Teraz domyślnie WŁĄCZONE; "według systemu" przywraca
// stare zachowanie, "wyłączone" = spokojne, nieruchome kafle. Lokalnie (per urządzenie).
export type AnimMode = 'on' | 'system' | 'off';
export const ANIM_ORDER: AnimMode[] = ['on', 'system', 'off'];
export const ANIM_LABEL: Record<AnimMode, string> = { on: 'Włączone', system: 'Według systemu', off: 'Wyłączone' };

// `rest` (2026-12-26, bateria): bez dotyku przez 30 s animacje stają (services/rest.ts).
interface AnimState { mode: AnimMode; rest: boolean; setMode: (m: AnimMode) => void; setRest: (v: boolean) => void }

export const useAnimStore = create<AnimState>()(
  persist(
    (set) => ({ mode: 'on', rest: true, setMode: (mode) => set({ mode }), setRest: (rest) => set({ rest }) }),
    { name: 'anim-v1', storage: createJSONStorage(() => safeStorage), partialize: (s) => ({ mode: s.mode, rest: s.rest }) },
  ),
);
