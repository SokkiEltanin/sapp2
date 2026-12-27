import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Kilka opłat z przypomnieniem tego samego dnia = jedno powiadomienie (2026-12-27, utils/billReminders.ts). Wyłącznik:
// Ustawienia → Powiadomienia → „Opłaty razem”. Lokalnie (powiadomienia są per telefon).
interface BillReminderState { together: boolean; setTogether: (v: boolean) => void }

export const useBillReminderStore = create<BillReminderState>()(
  persist(
    (set) => ({ together: true, setTogether: (together) => set({ together }) }),
    { name: 'bill-reminder-v1', storage: createJSONStorage(() => safeStorage), partialize: (s) => ({ together: s.together }) },
  ),
);
