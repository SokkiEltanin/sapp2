import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Pierwsze uruchomienie (2026-12-12, pod sprzedaż): przewodnik app/onboarding.tsx — imię, moduły, uprawnienia.
// `done` = przewodnik przejdzie/pominięty. Istniejące instalacje (są wydatki albo imię) bramka w app/_layout.tsx
// oznacza jako `done` bez pokazywania przewodnika.
interface OnboardingState {
  done: boolean;
  finish: () => void;
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({ done: false, finish: () => set({ done: true }) }),
    { name: 'onboarding-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);
