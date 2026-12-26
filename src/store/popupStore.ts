import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Podsumowania, które otwierają się same (2026-12-26): karta miesiąca 1. dnia i „Twój rok” 31.12. Wyłącznik w Ustawieniach →
// Ekrany i moduły; wyłączone = dalej do obejrzenia w Daily → Miesiąc → karty. Lokalnie (per telefon).
interface PopupState { summaries: boolean; setSummaries: (v: boolean) => void }

export const usePopupStore = create<PopupState>()(
  persist(
    (set) => ({ summaries: true, setSummaries: (summaries) => set({ summaries }) }),
    { name: 'popups-v1', storage: createJSONStorage(() => safeStorage), partialize: (s) => ({ summaries: s.summaries }) },
  ),
);
