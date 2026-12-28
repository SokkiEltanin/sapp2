import type { Task, TaskRepeat } from '@/types/calendar';
import { tr } from '@/i18n';
import { plural } from './plural';

// Zadania powtarzalne (2026-12-27). Na liście jest zawsze JEDNO wystąpienie; odhaczenie tworzy następne (calendarStore.updateTask,
// więc działa z listy, powiadomienia, widgetu i zegarka). Niezrobione po prostu jest po terminie — kolejne się nie piętrzą.
//   - tygodnie i miesiące trzymają się kalendarza (śmieci we wtorek zostają we wtorek, nawet zrobione w środę),
//   - „co N dni” liczy się od dnia zrobienia (podlewanie co 3 dni).
// Id następnego = `<seria>_r<numer>`: dwa urządzenia tworzą ten sam wpis, bez dubla. Testy: __tests__/taskRepeat.test.ts.

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`);
const addDays = (iso: string, n: number) => { const d = at(iso); d.setDate(d.getDate() + n); return ymd(d); };
/** 1 = poniedziałek … 7 = niedziela */
export const weekdayOf = (iso: string) => at(iso).getDay() || 7;
const mondayOf = (iso: string) => addDays(iso, 1 - weekdayOf(iso));
const weeksBetween = (a: string, b: string) => Math.round((at(b).getTime() - at(a).getTime()) / (7 * 86400000));
const monthDay = (y: number, m: number, dom: number) => { const last = new Date(y, m + 1, 0).getDate(); return ymd(new Date(y, m, Math.min(dom, last), 12)); };

const every = (r: TaskRepeat) => Math.max(1, Math.round(r.every || 1));
const daysOf = (r: TaskRepeat, day: string) => (r.days?.length ? r.days : [weekdayOf(day)]);

/** Pierwszy termin: wybrany dzień albo najbliższy pasujący dzień tygodnia. */
export function firstDue(day: string, r: TaskRepeat): string {
  if (r.unit !== 'week' || !r.days?.length) return day;
  for (let i = 0; i < 7; i++) { const d = addDays(day, i); if (r.days.includes(weekdayOf(d))) return d; }
  return day;
}

/** Dzień następnego wystąpienia: po terminie i po dniu zrobienia. */
export function nextDue(due: string, r: TaskRepeat, doneDay: string): string {
  const n = every(r), day = due.slice(0, 10);
  const after = doneDay > day ? doneDay : day;
  if (r.unit === 'day') { const d = addDays(doneDay, n); return d > day ? d : addDays(after, 1); }
  if (r.unit === 'week') {
    const days = daysOf(r, day), start = mondayOf(day);
    for (let d = addDays(after, 1), i = 0; i < 7 * n + 7; d = addDays(d, 1), i++) {
      if (days.includes(weekdayOf(d)) && weeksBetween(start, mondayOf(d)) % n === 0) return d;
    }
    return addDays(after, 7 * n);
  }
  const base = at(day), dom = r.dom ?? base.getDate();
  for (let k = n; ; k += n) { const d = monthDay(base.getFullYear(), base.getMonth() + k, dom); if (d > after) return d; }
}

/** Dni kolejnych powtórzeń w zakresie [from, to], bez bieżącego terminu. Zakłada odhaczanie w terminie; zaległe liczy od dziś. */
export function futureDues(t: Pick<Task, 'status' | 'deadline' | 'repeat'>, from: string, to: string, today: string): string[] {
  if (t.status !== 'pending' || !t.repeat || !t.deadline) return [];
  const due = t.deadline.slice(0, 10), out: string[] = [];
  let d = nextDue(due, t.repeat, today > due ? today : due);
  for (let i = 0; i < 1500 && d <= to; i++) { if (d >= from) out.push(d); d = nextDue(d, t.repeat, d); }
  return out;
}

/** Następne wystąpienie po odhaczeniu; null = zadanie się nie powtarza. */
export function nextTask(t: Task, doneDay: string, now: string): Task | null {
  if (!t.repeat || !t.deadline) return null;
  const { id, completedAt, deletedAt, snoozedUntil, reminderDate, reminderTime, ...rest } = t;
  const series = t.repeat.series ?? id, seq = (t.repeat.seq ?? 1) + 1;
  return {
    ...rest, id: `${series}_r${seq}`, status: 'pending',
    deadline: nextDue(t.deadline, t.repeat, doneDay) + t.deadline.slice(10),
    ...(t.subtasks ? { subtasks: t.subtasks.map((x) => ({ ...x, done: false })) } : {}),
    repeat: { ...t.repeat, series, seq }, createdAt: now, updatedAt: now,
  };
}

/** Id następnego wystąpienia (do cofnięcia odhaczenia). */
export const nextId = (t: Task): string | null => (t.repeat ? `${t.repeat.series ?? t.id}_r${(t.repeat.seq ?? 1) + 1}` : null);

const SHORT = ['pn', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'];
const NAMES = ['poniedziałek', 'wtorek', 'środę', 'czwartek', 'piątek', 'sobotę', 'niedzielę'];
export const WEEKDAY_CHIPS = SHORT.map((label, i) => ({ day: i + 1, label }));

/** „co wtorek”, „co 2 tyg.: pn, czw”, „co 3 dni”, „co miesiąc”. */
export function repeatLabel(r: TaskRepeat, due?: string): string {
  const n = every(r);
  if (r.unit === 'day') return n === 1 ? 'codziennie' : `co ${n} ${plural(n, 'dzień', 'dni', 'dni')}`;
  if (r.unit === 'month') return n === 1 ? 'co miesiąc' : `co ${n} mies.`;
  const days = [...(r.days?.length ? r.days : due ? [weekdayOf(due)] : [])].sort((a, b) => a - b);
  if (n === 1 && days.length === 7) return 'codziennie';
  if (n === 1 && days.length === 1) return `co ${NAMES[days[0] - 1]}`;
  const list = days.map((d) => tr(SHORT[d - 1])).join(', ');
  return n === 1 ? (list ? `co tydzień: ${list}` : 'co tydzień') : `co ${n} tyg.${list ? `: ${list}` : ''}`;
}
