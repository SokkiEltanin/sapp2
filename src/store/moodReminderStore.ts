import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Wieczorne przypomnienie o humorze (2026-11-18) — tylko lokalnie (powiadomienia są per
// telefon). Ustawienia → Powiadomienia. Plan: utils/moodReminder.ts.
interface MoodReminderState {
  enabled: boolean;
  hour: number;
  minute: number;
  /** Rano: „Jak się spało?” (2026-12-24) — opcja, domyślnie wyłączona. */
  sleepOn: boolean;
  sleepHour: number;
  sleepMinute: number;
  /** Humor i zachęta do zadań w jednym powiadomieniu (2026-12-25, utils/eveningPlan.ts). */
  together: boolean;
  set: (p: Partial<Omit<MoodReminderState, 'set'>>) => void;
}

export const useMoodReminderStore = create<MoodReminderState>()(
  persist(
    (set) => ({ enabled: true, hour: 21, minute: 0, sleepOn: false, sleepHour: 9, sleepMinute: 0, together: true, set: (p) => set(p) }),
    { name: 'mood-reminder-v1', storage: createJSONStorage(() => safeStorage), partialize: (s) => ({ enabled: s.enabled, hour: s.hour, minute: s.minute, sleepOn: s.sleepOn, sleepHour: s.sleepHour, sleepMinute: s.sleepMinute, together: s.together }) },
  ),
);
