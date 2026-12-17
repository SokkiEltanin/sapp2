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

// Nawigacja (2026-12-17, user: „w ustawieniach styl poruszania się”): 'bar' = tylko pasek na dole,
// 'swipe' = dodatkowo przesunięcie palcem w bok zmienia zakładkę (app/(tabs)/_layout.tsx, utils/swipeLock.ts).
export type NavStyle = 'bar' | 'swipe';

interface AnimState { mode: AnimMode; setMode: (m: AnimMode) => void; nav: NavStyle; setNav: (n: NavStyle) => void }

export const useAnimStore = create<AnimState>()(
  persist(
    (set) => ({ mode: 'on', setMode: (mode) => set({ mode }), nav: 'bar', setNav: (nav) => set({ nav }) }),
    { name: 'anim-v1', storage: createJSONStorage(() => safeStorage), partialize: (s) => ({ mode: s.mode, nav: s.nav }) },
  ),
);
