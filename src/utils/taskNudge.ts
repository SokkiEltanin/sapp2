import type { Task } from '@/types/calendar';
import { doneStats, completedDay, taskProgress } from './taskProgress';

// Wieczorna zachęta do zadań (2026-11-29, user zatwierdził: "seria X dni — zrób jedno zadanie"). Tylko w dni, kiedy
// nic jeszcze nie odhaczono, i tylko gdy są zadania w toku. Dziś: seria + podpowiedź jednego zadania (zaplanowane na
// dziś / po terminie / z rozpoczętymi krokami / najstarsze). Czyste funkcje (__tests__/taskNudge.test.ts);
// powiadomienia: services/taskNudge.ts, ustawienie: store/taskNudgeStore.ts (Ustawienia → Powiadomienia).
export const TASK_NUDGE_PREFIX = 'task-nudge-';

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const isOpen = (t: Task, today: string) =>
  (t.status === 'pending' || (t.status === 'snoozed' && (!t.snoozedUntil || t.snoozedUntil.slice(0, 10) <= today)));

/** Jedno zadanie do podpowiedzenia: zaplanowane na dziś lub wcześniej, po terminie, rozpoczęte, najstarsze. */
export function pickNudgeTask(tasks: Task[], now: Date = new Date()): Task | null {
  const today = ymd(now);
  const open = tasks.filter((t) => isOpen(t, today));
  if (!open.length) return null;
  const rank = (t: Task) => {
    if (t.scheduledDate && t.scheduledDate <= today) return 0;
    if (t.deadline && t.deadline.slice(0, 10) <= today) return 1;
    const p = taskProgress(t);
    if (p.total && p.done > 0) return 2;
    if (t.deadline) return 3;
    return 4;
  };
  return [...open].sort((a, b) => rank(a) - rank(b)
    || (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999')
    || a.createdAt.localeCompare(b.createdAt))[0];
}

export interface TaskNudgePlan { id: string; date: string; fireAt: number; title: string; body: string; taskId?: string; /** samo zadanie, bez „Na przykład” (utils/eveningPlan.ts) */ what?: string }

const dni = (n: number) => (n === 1 ? 'dzień' : 'dni');

/** Treść na dziś (bez daty): tytuł + body. Pusta, gdy dziś coś zrobione albo nie ma zadań. */
export function nudgeText(tasks: Task[], now: Date = new Date()): { title: string; body: string; taskId?: string; what: string } | null {
  const stats = doneStats(tasks, now);
  if (stats.today > 0) return null;
  const t = pickNudgeTask(tasks, now);
  if (!t) return null;
  const p = taskProgress(t);
  const what = p.next ? `${t.title} — krok: ${p.next.title}` : t.title;
  return {
    title: stats.streak > 0 ? `Seria ${stats.streak} ${dni(stats.streak)} — zrób jedno zadanie` : 'Jedno zadanie i dzień zaliczony',
    body: `Na przykład: ${what}`,
    taskId: t.id,
    what,
  };
}

/**
 * Plan na `days` dni o hh:mm. Dziś — tylko gdy nic nie odhaczono (z serią i podpowiedzią). Kolejne dni — ogólna
 * zachęta (treść odświeża się przy każdej zmianie zadań i w pracy w tle). Brak zadań w toku = nic.
 */
export function planTaskNudges(tasks: Task[], now: Date, cfg: { enabled: boolean; hour: number; minute: number }, days = 7): TaskNudgePlan[] {
  if (!cfg.enabled) return [];
  const today = ymd(now);
  if (!tasks.some((t) => isOpen(t, today))) return [];
  const doneToday = tasks.some((t) => completedDay(t) === today);
  const out: TaskNudgePlan[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, cfg.hour, cfg.minute, 0, 0);
    if (d.getTime() <= now.getTime()) continue;
    const date = ymd(d);
    if (i === 0) {
      if (doneToday) continue;
      const txt = nudgeText(tasks, now);
      if (txt) out.push({ id: TASK_NUDGE_PREFIX + date, date, fireAt: d.getTime(), ...txt });
      continue;
    }
    out.push({ id: TASK_NUDGE_PREFIX + date, date, fireAt: d.getTime(), title: 'Jedno zadanie na dziś?', body: 'Jedno małe zadanie i dzień zaliczony — seria rośnie.' });
  }
  return out;
}
