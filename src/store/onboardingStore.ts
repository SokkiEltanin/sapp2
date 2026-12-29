import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';
import { TOUR_TABS } from '@/utils/tours';

// Pierwsze uruchomienie (2026-12-12, pod sprzedaż): przewodnik app/onboarding.tsx — imię, moduły, uprawnienia.
// `done` = przewodnik przejdzie/pominięty. Istniejące instalacje (są wydatki albo imię) bramka w app/_layout.tsx
// oznacza jako `done` bez pokazywania przewodnika.
interface OnboardingState {
  done: boolean;
  /** Zakładki, na których podpowiedzi (components/TourOverlay.tsx) pokażą się same przy najbliższym wejściu (2026-12-29). */
  tours: string[];
  /** `guide` = nowa osoba po przewodniku startowym; istniejąca instalacja podpowiedzi sama nie dostaje. */
  finish: (guide?: boolean) => void;
  setTours: (tours: string[]) => void;
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({ done: false, tours: [], finish: (guide) => set(guide ? { done: true, tours: [...TOUR_TABS] } : { done: true }), setTours: (tours) => set({ tours }) }),
    { name: 'onboarding-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);
