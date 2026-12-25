import type { Task } from '@/types/calendar';
import type { MoodEntry } from '@/types/mood';
import { planMoodReminders, type MoodReminderPlan } from './moodReminder';
import { planTaskNudges, type TaskNudgePlan } from './taskNudge';

// Wieczór w jednym powiadomieniu (2026-12-25, user: „możesz robić łączone powiadomienia, tylko żeby dało się je
// modyfikować w ustawieniach”). Humor i zachęta do zadań przychodzą razem o godzinie humoru; w dni, kiedy brakuje
// tylko jednego, przychodzi samo to jedno. Wyłączone = osobno, każde o swojej godzinie. Czysta funkcja
// (__tests__/eveningPlan.test.ts), powiadomienia: services/moodReminders.ts + services/taskNudge.ts.
type Cfg = { enabled: boolean; hour: number; minute: number };

/** Łączenie działa tylko, gdy oba przypomnienia są włączone. */
export const eveningTogether = (mood: Cfg & { together: boolean }, tasks: Cfg, moodModule: boolean): boolean =>
  moodModule && mood.together && mood.enabled && tasks.enabled;

export function eveningPlans(o: {
  entries: Pick<MoodEntry, 'date'>[]; tasks: Task[]; now: Date;
  mood: Cfg & { together: boolean }; nudge: Cfg; moodModule: boolean;
}): { mood: MoodReminderPlan[]; tasks: TaskNudgePlan[] } {
  const mood = o.moodModule ? planMoodReminders(o.entries, o.now, o.mood) : [];
  if (!eveningTogether(o.mood, o.nudge, o.moodModule)) return { mood, tasks: planTaskNudges(o.tasks, o.now, o.nudge) };
  const tasks = planTaskNudges(o.tasks, o.now, { enabled: true, hour: o.mood.hour, minute: o.mood.minute });
  const byDate = new Map(tasks.map((t) => [t.date, t]));
  const merged = new Set<string>();
  const both = mood.map((m) => {
    const t = byDate.get(m.date);
    if (!t) return m;
    merged.add(t.date);
    return { ...m, extra: t.what ? `Do zrobienia: ${t.what}` : 'Do tego jedno małe zadanie i dzień zaliczony.' };
  });
  return { mood: both, tasks: tasks.filter((t) => !merged.has(t.date)) };
}
