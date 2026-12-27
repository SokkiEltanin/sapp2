jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}) }));
import { firstDue, nextDue, nextTask, repeatLabel } from '@/utils/taskRepeat';
import { useCalendarStore } from '@/store/calendarStore';
import type { Task } from '@/types/calendar';

const task = (o: Partial<Task> = {}): Task => ({ id: 't', title: 'Śmieci', status: 'pending', priority: 'normal', tags: [], createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z', deadline: '2026-12-29T18:00:00', repeat: { unit: 'week', every: 1, days: [2] }, ...o });
const list = () => useCalendarStore.getState().tasks;
const upd = (id: string, u: Partial<Task>) => useCalendarStore.getState().updateTask(id, u);

describe('terminy', () => {
  test('co wtorek: w terminie, dzień wcześniej, po czasie', () => {
    const r = { unit: 'week' as const, every: 1, days: [2] };
    expect(nextDue('2026-12-29', r, '2026-12-29')).toBe('2027-01-05');
    expect(nextDue('2026-12-29', r, '2026-12-28')).toBe('2027-01-05');
    expect(nextDue('2026-12-29', r, '2027-01-07')).toBe('2027-01-12');
  });
  test('kilka dni tygodnia i co 2 tygodnie', () => {
    expect(nextDue('2026-12-28', { unit: 'week', every: 1, days: [1, 4] }, '2026-12-28')).toBe('2026-12-31');
    expect(nextDue('2026-12-31', { unit: 'week', every: 2, days: [1, 4] }, '2026-12-31')).toBe('2027-01-11');
    expect(nextDue('2026-12-29', { unit: 'week', every: 2, days: [2] }, '2027-01-05')).toBe('2027-01-12');
  });
  test('co 3 dni liczone od zrobienia; codziennie zawsze po terminie', () => {
    expect(nextDue('2026-12-20', { unit: 'day', every: 3 }, '2026-12-24')).toBe('2026-12-27');
    expect(nextDue('2026-12-28', { unit: 'day', every: 1 }, '2026-12-27')).toBe('2026-12-29');
  });
  test('co miesiąc 31. nie zjeżdża na 28.', () => {
    expect(nextDue('2027-01-31', { unit: 'month', every: 1, dom: 31 }, '2027-01-31')).toBe('2027-02-28');
    expect(nextDue('2027-02-28', { unit: 'month', every: 1, dom: 31 }, '2027-02-28')).toBe('2027-03-31');
    expect(nextDue('2026-10-10', { unit: 'month', every: 1, dom: 10 }, '2026-12-27')).toBe('2027-01-10');
  });
  test('zmiana czasu nie gubi dnia', () => expect(nextDue('2027-03-27', { unit: 'day', every: 1 }, '2027-03-27')).toBe('2027-03-28'));
  test('pierwszy termin = najbliższy pasujący dzień', () => expect(firstDue('2026-12-27', { unit: 'week', every: 1, days: [2] })).toBe('2026-12-29'));
  test('opis', () => {
    expect(repeatLabel({ unit: 'week', every: 1, days: [2] })).toBe('co wtorek');
    expect(repeatLabel({ unit: 'week', every: 2, days: [4, 1] })).toBe('co 2 tyg.: pn, czw');
    expect(repeatLabel({ unit: 'day', every: 3 })).toBe('co 3 dni');
  });
});

describe('odhaczenie', () => {
  test('następne wystąpienie: godzina zostaje, kroki od nowa, stare przypomnienie znika', () => {
    const n = nextTask(task({ subtasks: [{ id: 'a', title: 'x', done: true }], reminderDate: '2026-12-29' }), '2026-12-29', 'N')!;
    expect(n).toMatchObject({ id: 't_r2', deadline: '2027-01-05T18:00:00', status: 'pending', subtasks: [{ done: false }], repeat: { series: 't', seq: 2 } });
    expect(n.reminderDate).toBeUndefined();
  });
  test('store: tworzy jedno, cofnięcie je usuwa, ponowne odhaczenie znów tworzy', () => {
    useCalendarStore.setState({ tasks: [task()] });
    upd('t', { status: 'done', completedAt: '2026-12-29T17:00:00Z' });
    upd('t', { status: 'done' });
    expect(list().map((t) => [t.id, t.status])).toEqual([['t', 'done'], ['t_r2', 'pending']]);
    upd('t', { status: 'pending' });
    expect(list().map((t) => t.id)).toEqual(['t']);
    expect(list()[0].repeat).toBeTruthy();
    upd('t', { status: 'done', completedAt: '2026-12-29T17:00:00Z' });
    upd('t_r2', { status: 'done', completedAt: '2027-01-05T17:00:00Z' });
    expect(list().map((t) => t.id)).toEqual(['t', 't_r2', 't_r3']);
  });
  test('przywrócenie starego, gdy następne już ruszone → bez drugiej serii', () => {
    useCalendarStore.setState({ tasks: [task()] });
    upd('t', { status: 'done' });
    useCalendarStore.setState({ tasks: list().map((t) => (t.id === 't_r2' ? { ...t, updatedAt: '2027-01-02T00:00:00Z' } : t)) });
    upd('t', { status: 'pending' });
    expect(list().find((t) => t.id === 't')!.repeat).toBeUndefined();
    expect(list()).toHaveLength(2);
  });
  test('zwykłe zadanie i kosz niczego nie tworzą', () => {
    useCalendarStore.setState({ tasks: [task({ repeat: undefined }), task({ id: 'k' })] });
    upd('t', { status: 'done' }); upd('k', { status: 'deleted' });
    expect(list()).toHaveLength(2);
  });
});
