import type { Task } from '@/types/calendar';
import { deadlineLabel, parseDeadline } from './taskDeadline';
import { taskProgress } from './taskProgress';
import { tr } from '@/i18n';

// Wybór i formatowanie zadań pod widget pulpitu (2026-11-13). Czyste (zero RN) —
// services/widgetSync.ts zapisuje wynik do pliku, natywny TasksWidgetProvider.kt
// tylko go renderuje. Kolejność: zaległe → z terminem rosnąco → bez terminu
// (najnowsze pierwsze). Kropka: czerwona zaległe, jasna dziś, szara reszta.
// `next` (2026-11-16): następny kamień milowy pod tytułem; `sub` zaczyna się od "2/5".
export interface WidgetTaskRow { id: string; title: string; sub: string; color: string; overdue: boolean; next: string }
/** `n`, `late`, `names`: widget sam składa nagłówek po odhaczeniu, gdy appka śpi (2026-12-27). */
export interface WidgetSnapshot { header: string; rows: WidgetTaskRow[]; n: number; late: number; names: [string, string]; /** zamiast „Brak zadań do zrobienia” */ empty?: string }

/** Po wylogowaniu: bez zadań. Starszy APK nie zna `empty`, dlatego wylogowanie jest też w nagłówku. */
export const signedOutTasks = (): WidgetSnapshot => ({ header: tr('WYLOGOWANO'), rows: [], n: 0, late: 0, names: [tr('ZADANIA'), tr('ZALEGŁE')], empty: tr('Zaloguj się, żeby zobaczyć zadania') });

export function buildWidgetSnapshot(tasks: Task[], now: Date = new Date(), limit = 6): WidgetSnapshot {
  const pending = tasks.filter((t) => t.status === 'pending');
  const sorted = [...pending].sort((a, b) => {
    if (a.deadline && b.deadline) return parseDeadline(a.deadline).getTime() - parseDeadline(b.deadline).getTime();
    if (a.deadline) return -1;
    if (b.deadline) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const rows = sorted.slice(0, limit).map((t) => {
    const p = taskProgress(t);
    const steps = p.total ? `${p.done}/${p.total}` : '';
    const next = p.next ? `› ${p.next.title}` : '';
    const join = (...xs: string[]) => xs.filter(Boolean).join(' · ');
    // Kolory kropek czytelne na ciemnym tle (2026-11-14 — #3A3A3A/#6E6E6E ginęły przy 80% czerni).
    if (!t.deadline) return { id: t.id, title: t.title, sub: steps, color: '#8A8A8A', overdue: false, next };
    const { text, overdue } = deadlineLabel(t.deadline, now);
    const d = parseDeadline(t.deadline);
    const isToday = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() === today;
    return { id: t.id, title: t.title, sub: join(steps, tr(text.replace(/^Zaległe · /, ''))), color: overdue ? '#F87171' : isToday ? '#F2F2F2' : '#B5B5B5', overdue, next };
  });
  const overdueCount = pending.filter((t) => t.deadline && deadlineLabel(t.deadline, now).overdue).length;
  // Widget nie przechodzi przez <Text> — tłumaczenie jawnie (src/i18n).
  const header = pending.length === 0 ? tr('ZADANIA')
    : `${tr('ZADANIA')} · ${pending.length}${overdueCount > 0 ? ` · ${overdueCount} ${tr('ZALEGŁE')}` : ''}`;
  return { header, rows, n: pending.length, late: overdueCount, names: [tr('ZADANIA'), tr('ZALEGŁE')] };
}
