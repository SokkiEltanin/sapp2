import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Wieczorna zachęta do zadań (2026-11-29) — tylko lokalnie (powiadomienia są per telefon). Ustawienia →
// Powiadomienia. Plan: utils/taskNudge.ts, powiadomienia: services/taskNudge.ts.
interface TaskNudgeState {
  enabled: boolean;
  hour: number;
  minute: number;
  set: (p: Partial<Pick<TaskNudgeState, 'enabled' | 'hour' | 'minute'>>) => void;
}

export const useTaskNudgeStore = create<TaskNudgeState>()(
  persist(
    (set) => ({ enabled: true, hour: 20, minute: 0, set: (p) => set(p) }),
    { name: 'task-nudge-v1', storage: createJSONStorage(() => safeStorage), partialize: (s) => ({ enabled: s.enabled, hour: s.hour, minute: s.minute }) },
  ),
);
