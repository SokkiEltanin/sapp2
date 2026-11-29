import { planTaskNudges, pickNudgeTask, nudgeText, TASK_NUDGE_PREFIX } from '../src/utils/taskNudge';
import type { Task } from '../src/types/calendar';

const NOW = new Date(2026, 10, 29, 15, 0, 0); // 29.11.2026 15:00
const cfg = { enabled: true, hour: 20, minute: 0 };
let n = 0;
const task = (p: Partial<Task>): Task => ({
  id: `t${++n}`, title: `Zadanie ${n}`, status: 'pending', priority: 'medium', tags: [],
  createdAt: `2026-11-${String(10 + n).padStart(2, '0')}T10:00:00.000Z`, updatedAt: '2026-11-20T10:00:00.000Z', ...p,
} as Task);
const doneOn = (y: number, m: number, d: number) => task({ status: 'done', completedAt: new Date(y, m, d, 12).toISOString() });

describe('wieczorna zachęta do zadań', () => {
  it('nic, gdy wyłączone albo brak zadań w toku', () => {
    expect(planTaskNudges([task({})], NOW, { ...cfg, enabled: false })).toEqual([]);
    expect(planTaskNudges([doneOn(2026, 10, 28)], NOW, cfg)).toEqual([]);
  });

  it('dziś z serią, gdy nic nie odhaczone; kolejne dni ogólnie', () => {
    const tasks = [doneOn(2026, 10, 28), doneOn(2026, 10, 27), doneOn(2026, 10, 26), task({ title: 'Pranie' })];
    const plan = planTaskNudges(tasks, NOW, cfg);
    expect(plan).toHaveLength(7);
    expect(plan[0].id).toBe(`${TASK_NUDGE_PREFIX}2026-11-29`);
    expect(plan[0].title).toBe('Seria 3 dni — zrób jedno zadanie');
    expect(plan[0].body).toContain('Pranie');
    expect(plan[0].fireAt).toBe(new Date(2026, 10, 29, 20, 0).getTime());
    expect(plan[1].date).toBe('2026-11-30');
    expect(plan[1].taskId).toBeUndefined();
  });

  it('dziś odhaczone = bez dzisiejszej, reszta zostaje', () => {
    const plan = planTaskNudges([doneOn(2026, 10, 29), task({})], NOW, cfg);
    expect(plan[0].date).toBe('2026-11-30');
    expect(plan).toHaveLength(6);
  });

  it('po godzinie zachęty — dzisiejszej już nie ma', () => {
    const late = new Date(2026, 10, 29, 20, 30);
    expect(planTaskNudges([task({})], late, cfg)[0].date).toBe('2026-11-30');
  });

  it('bez serii — inny tytuł', () => {
    expect(nudgeText([task({})], NOW)?.title).toBe('Jedno zadanie i dzień zaliczony');
  });

  it('podpowiedź: zaplanowane na dziś przed resztą, potem po terminie, potem rozpoczęte', () => {
    const old = task({ title: 'Stare' });
    const started = task({ title: 'Rozpoczęte', subtasks: [{ id: 'a', title: 'krok 1', done: true }, { id: 'b', title: 'krok 2', done: false }] });
    const overdue = task({ title: 'Po terminie', deadline: '2026-11-20' });
    const today = task({ title: 'Na dziś', scheduledDate: '2026-11-29' });
    expect(pickNudgeTask([old, started, overdue, today], NOW)?.title).toBe('Na dziś');
    expect(pickNudgeTask([old, started, overdue], NOW)?.title).toBe('Po terminie');
    expect(pickNudgeTask([old, started], NOW)?.title).toBe('Rozpoczęte');
    expect(nudgeText([old, started], NOW)?.body).toBe('Na przykład: Rozpoczęte — krok: krok 2');
  });

  it('odłożone do jutra i usunięte się nie liczą', () => {
    const snoozed = task({ status: 'snoozed', snoozedUntil: '2026-12-01' });
    const deleted = task({ status: 'deleted' });
    expect(planTaskNudges([snoozed, deleted], NOW, cfg)).toEqual([]);
  });
});
