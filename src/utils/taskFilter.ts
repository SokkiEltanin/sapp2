import type { Task } from '@/types/calendar';
import { normText } from './categoryRules';
import { deadlineLabel } from './taskDeadline';
import { todayISO } from './date';
import { ymdLocal } from '@/utils/dateMath';

// Szukanie i filtry zadań (2026-11-14, z listy "czego brakuje" — wzór: Finanse →
// Transakcje). Też jedyne miejsce, gdzie widać UKOŃCZONE zadania (wcześniej znikały
// bez śladu po odhaczeniu). Czysta logika — testy __tests__/taskFilter.test.ts.
export type TaskStatusFilter = 'pending' | 'done' | 'all';
export type TaskDueFilter = 'any' | 'now' | 'overdue' | 'today' | 'week' | 'none';

// `from`/`to` = zakres dat terminu (YYYY-MM-DD), `color` = własny kolor zadania (krawędź albo tekst) — 2026-12-06.
export interface TaskFilter { q: string; status: TaskStatusFilter; due: TaskDueFilter; tag: string | null; from?: string; to?: string; color?: string | null }
export const EMPTY_TASK_FILTER: TaskFilter = { q: '', status: 'pending', due: 'any', tag: null };

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return ymdLocal(d);
};

export function matchesDue(t: Task, due: TaskDueFilter, today: string): boolean {
  const d = t.deadline?.slice(0, 10);
  switch (due) {
    case 'any': return true;
    case 'none': return !d;
    case 'now': return !!d && d <= today;
    // Dziś z godziną, która minęła, też jest zaległe — tak samo koloruje je lista (2026-12-26).
    case 'overdue': return !!d && (d < today || (d === today && today === todayISO() && deadlineLabel(t.deadline!).overdue));
    case 'today': return d === today;
    case 'week': return !!d && d >= today && d <= addDays(today, 6);
  }
}

export function filterTasks(tasks: Task[], f: TaskFilter, today: string): Task[] {
  const q = normText(f.q);
  const out = tasks.filter((t) => {
    if (t.status === 'deleted') return false; // kosz — tylko w Historii zadań
    if (f.status !== 'all' && (f.status === 'done' ? t.status !== 'done' : t.status === 'done')) return false;
    if (f.tag && !t.tags.includes(f.tag)) return false;
    if (!matchesDue(t, f.due, today)) return false;
    if (f.from || f.to) {
      const d = t.deadline?.slice(0, 10);
      if (!d || (f.from && d < f.from) || (f.to && d > f.to)) return false;
    }
    if (f.color && t.edgeColor?.toUpperCase() !== f.color.toUpperCase() && t.textColor?.toUpperCase() !== f.color.toUpperCase()) return false;
    if (q && !normText(`${t.title} ${t.description ?? ''} ${t.tags.join(' ')} ${(t.subtasks ?? []).map((x) => x.title).join(' ')}`).includes(q)) return false;
    return true;
  });
  // Ukończone: najświeższe na górze; do zrobienia: najbliższy termin, potem bez terminu.
  return out.sort((a, b) => {
    if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1;
    if (a.status === 'done') return (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt);
    const da = a.deadline, db = b.deadline;   // z godziną — bez godziny idzie pierwsze, jak na widgecie
    if (da && db) return da.localeCompare(db);
    if (da) return -1;
    if (db) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function taskFilterCount(f: TaskFilter): number {
  return (f.q.trim() ? 1 : 0) + (f.status !== 'pending' ? 1 : 0) + (f.due !== 'any' ? 1 : 0) + (f.tag ? 1 : 0) + (f.from || f.to ? 1 : 0) + (f.color ? 1 : 0);
}
