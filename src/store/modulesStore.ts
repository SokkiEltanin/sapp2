import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Moduły (2026-12-12, pod sprzedaż): części appki, które nie każdemu są potrzebne. Wyłączony moduł znika z
// Dashboardu, Finansów, Daily i Ustawień — bez pustych kafli (sąsiedni kafel zajmuje miejsce). Domyślnie wszystko
// włączone (istniejące instalacje bez zmian); nowy użytkownik wybiera w pierwszym uruchomieniu.
export type ModuleKey = 'vehicles' | 'work' | 'watch' | 'screenTime' | 'mood' | 'body' | 'facts' | 'insights';
export const MODULES: { key: ModuleKey; label: string; hint: string }[] = [
  { key: 'vehicles', label: 'Pojazdy', hint: 'auto/rower: przebieg, spalanie, tankowania, terminy OC i przeglądu' },
  { key: 'work', label: 'Praca', hint: 'godziny, zmiany z kalendarza, wypłaty' },
  { key: 'watch', label: 'Zegarek i zdrowie', hint: 'zegarek lub opaska (Health Connect): kroki, sen, bateria zegarka' },
  { key: 'screenTime', label: 'Czas z telefonem', hint: 'ile czasu w appkach, odblokowania' },
  { key: 'mood', label: 'Humor', hint: 'jak minął dzień, rano jak się spało, przypomnienie wieczorem' },
  { key: 'body', label: 'Ciało', hint: 'co boli i jak długo, zaznaczane na ludziku' },
  { key: 'facts', label: 'Ciekawostki', hint: 'jedna dziennie w Daily; wyłączone = w tym miejscu tylko notatka' },
  { key: 'insights', label: 'Wzorce', hint: 'co wpływa na Twój sen, humor i wydatki' },
];

interface ModulesState {
  on: Record<ModuleKey, boolean>;
  set: (k: ModuleKey, v: boolean) => void;
  setAll: (on: Partial<Record<ModuleKey, boolean>>) => void;
  // Tryb deweloperski (2026-12-12, pod sprzedaż): ekrany testowe/diagnostyczne i import ze starej appki w
  // Ustawieniach. Włącza się 7 stuknięciami w „Wersja” (Ustawienia → Aplikacja); istniejące instalacje dostają
  // go w bramce app/_layout.tsx razem z pominięciem przewodnika.
  dev: boolean;
  setDev: (v: boolean) => void;
}

const ALL_ON: Record<ModuleKey, boolean> = { vehicles: true, work: true, watch: true, screenTime: true, mood: true, body: true, facts: true, insights: true };
/** Ciało było do 2026-12-31 częścią Humoru: kto go wyłączył, nie dostaje ludzika z powrotem. */
export const withBody = (on: Partial<Record<ModuleKey, boolean>>): Partial<Record<ModuleKey, boolean>> =>
  (on.body === undefined && on.mood === false ? { ...on, body: false } : on);

export const useModulesStore = create<ModulesState>()(
  persist(
    (set, get) => ({
      on: ALL_ON,
      set: (k, v) => set({ on: { ...get().on, [k]: v } }),
      setAll: (on) => set({ on: { ...get().on, ...on } }),
      dev: false,
      setDev: (v) => set({ dev: v }),
    }),
    {
      name: 'modules-v1', storage: createJSONStorage(() => safeStorage),
      merge: (p: any, cur) => ({ ...cur, on: { ...ALL_ON, ...withBody(p?.on ?? {}) }, dev: p?.dev === true }),
    },
  ),
);

export function useModule(k: ModuleKey): boolean {
  return useModulesStore((s) => s.on[k] !== false);
}
export function moduleOn(k: ModuleKey): boolean {
  return useModulesStore.getState().on[k] !== false;
}
