import type { Task } from '@/types/calendar';
import { deadlineLabel, parseDeadline } from './taskDeadline';

export type TaskGroupKey = 'overdue' | 'today' | 'week' | 'later' | 'none';
export interface TaskGroup { key: TaskGroupKey; title: string; items: Task[] }
const TITLES: [TaskGroupKey, string][] = [['overdue', 'Zaległe'], ['today', 'Dziś'], ['week', 'Najbliższe dni'], ['later', 'Później'], ['none', 'Bez terminu']];

export function taskGroup(t: Task, now: Date = new Date()): TaskGroupKey {
  if (!t.deadline) return 'none';
  if (deadlineLabel(t.deadline, now).overdue) return 'overdue';
  const d = parseDeadline(t.deadline), day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(now)) / 86400000);
  return diff <= 0 ? 'today' : diff < 7 ? 'week' : 'later';
}

/** Lista zadań w podpisanych grupach (2026-12-29); kolejność wewnątrz grupy bez zmian, pustych grup nie ma. */
export function groupTasks(list: Task[], now: Date = new Date()): TaskGroup[] {
  return TITLES.map(([key, title]) => ({ key, title, items: list.filter((t) => taskGroup(t, now) === key) })).filter((g) => g.items.length > 0);
}

/** Termin w wierszu grupy: nagłówek mówi już „Zaległe” albo „Dziś”, więc zostaje sama data lub godzina ('' = nic do dodania). */
export function dueInGroup(text: string, key: TaskGroupKey): string {
  if (key === 'overdue') return text.replace(/^Zaległe · /, '');
  if (key === 'today') return text.replace(/^Dziś( · )?/, '');
  return text;
}
