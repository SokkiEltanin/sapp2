import { eveningPlans } from '@/utils/eveningPlan';
import type { Task } from '@/types/calendar';

const now = new Date(2026, 11, 25, 12, 0);
const iso = now.toISOString();
const task = { id: 't1', title: 'Odkurzyć', status: 'pending', priority: 'medium', tags: [], createdAt: iso, updatedAt: iso } as unknown as Task;
const mood = { enabled: true, hour: 21, minute: 0, together: true };
const nudge = { enabled: true, hour: 20, minute: 0 };
const run = (o: Partial<Parameters<typeof eveningPlans>[0]> = {}) => eveningPlans({ entries: [], tasks: [task], now, mood, nudge, moodModule: true, ...o });

test('razem: jedno powiadomienie na dzień, o godzinie humoru, z zadaniem w drugiej linijce', () => {
  const p = run();
  expect(p.tasks).toEqual([]);
  expect(p.mood).toHaveLength(7);
  expect(p.mood[0].extra).toBe('Do zrobienia: Odkurzyć');
  expect(new Date(p.mood[0].fireAt).getHours()).toBe(21);
});

test('humor już wpisany: dziś przychodzi samo zadanie, o godzinie humoru', () => {
  const p = run({ entries: [{ date: '2026-12-25' }] });
  expect(p.mood.some((m) => m.date === '2026-12-25')).toBe(false);
  expect(p.tasks.map((t) => t.date)).toEqual(['2026-12-25']);
  expect(new Date(p.tasks[0].fireAt).getHours()).toBe(21);
});

test('brak zadań: sam humor bez dopisku', () => {
  const p = run({ tasks: [] });
  expect(p.tasks).toEqual([]);
  expect(p.mood[0].extra).toBeUndefined();
});

test('wyłączone łączenie albo jedno z przypomnień: osobno, każde o swojej godzinie', () => {
  const p = run({ mood: { ...mood, together: false } });
  expect(p.mood).toHaveLength(7);
  expect(p.tasks).toHaveLength(7);
  expect(p.mood[0].extra).toBeUndefined();
  expect(new Date(p.tasks[0].fireAt).getHours()).toBe(20);
  expect(run({ mood: { ...mood, enabled: false } }).tasks).toHaveLength(7);
  expect(run({ nudge: { ...nudge, enabled: false } })).toMatchObject({ tasks: [] });
  expect(run({ moodModule: false })).toMatchObject({ mood: [] });
});
