import { useEffect } from 'react';
import { useCalendarStore } from '@/store/calendarStore';
import { useTaskNudgeStore } from '@/store/taskNudgeStore';
import { syncMoodReminders } from '@/services/moodReminders';
import { useHydrated, type Persisted } from './useReplaceReminderSync';

// Wieczorna zachęta do zadań zgodna z listą i ustawieniem (2026-11-29): po hydracji i przy każdej zmianie zadań
// (odhaczenie kasuje dzisiejszą, nowe zadanie zmienia podpowiedź).
export function useTaskNudgeSync() {
  const tasks = useCalendarStore((st) => st.tasks);
  const enabled = useTaskNudgeStore((st) => st.enabled);
  const hour = useTaskNudgeStore((st) => st.hour);
  const minute = useTaskNudgeStore((st) => st.minute);
  const a = useHydrated(useCalendarStore as unknown as Persisted);
  const b = useHydrated(useTaskNudgeStore as unknown as Persisted);
  useEffect(() => {
    if (!a || !b) return;
    const t = setTimeout(() => { syncMoodReminders(); }, 1200);
    return () => clearTimeout(t);
  }, [a, b, tasks, enabled, hour, minute]);
}
