import { filterTasks, EMPTY_TASK_FILTER, taskFilterCount } from '@/utils/taskFilter';
import type { Task } from '@/types/calendar';

const T = (id: string, x: Partial<Task> = {}): Task =>
  ({ id, title: id, status: 'pending', priority: 'normal', tags: [], createdAt: '2026-11-01', updatedAt: '2026-11-01', ...x } as Task);
const today = '2026-11-14';
const tasks = [
  T('Zapłacić czynsz', { deadline: '2026-11-10', tags: ['dom'] }),
  T('Wymienić olej', { deadline: '2026-11-14T18:00' , tags: ['auto'] }),
  T('Kupić prezent', { deadline: '2026-11-19' }),
  T('Przeczytać książkę'),
  T('Umyć auto', { status: 'done', tags: ['auto'], updatedAt: '2026-11-13' }),
  T('Odkurzyć', { status: 'done', updatedAt: '2026-11-12' }),
];
const ids = (f: any) => filterTasks(tasks, { ...EMPTY_TASK_FILTER, ...f }, today).map((t) => t.id);

describe('filtry zadań', () => {
  it('domyślnie: do zrobienia, najbliższy termin pierwszy', () => {
    expect(ids({})).toEqual(['Zapłacić czynsz', 'Wymienić olej', 'Kupić prezent', 'Przeczytać książkę']);
  });
  it('zrobione — najświeższe na górze', () => {
    expect(ids({ status: 'done' })).toEqual(['Umyć auto', 'Odkurzyć']);
  });
  it('termin: zaległe / dziś / tydzień / bez', () => {
    expect(ids({ due: 'overdue' })).toEqual(['Zapłacić czynsz']);
    expect(ids({ due: 'today' })).toEqual(['Wymienić olej']);
    expect(ids({ due: 'week' })).toEqual(['Wymienić olej', 'Kupić prezent']);
    expect(ids({ due: 'none' })).toEqual(['Przeczytać książkę']);
  });
  it('tag i tekst bez polskich znaków', () => {
    expect(ids({ status: 'all', tag: 'auto' })).toEqual(['Wymienić olej', 'Umyć auto']);
    expect(ids({ q: 'ksiazk' })).toEqual(['Przeczytać książkę']);
  });
  it('licznik aktywnych filtrów', () => {
    expect(taskFilterCount(EMPTY_TASK_FILTER)).toBe(0);
    expect(taskFilterCount({ q: 'a', status: 'done', due: 'week', tag: 'x' })).toBe(4);
  });
});

describe('filtry listy zadań (2026-12-06)', () => {
  const T = (id: string, deadline?: string, extra: Record<string, unknown> = {}) => ({ id, title: id, tags: [], status: 'pending', priority: 'normal', deadline, createdAt: '2026-01-01', updatedAt: '2026-01-01', ...extra }) as any;
  const tasks = [T('a', '2026-12-01'), T('b', '2026-12-06'), T('c', '2026-12-20', { edgeColor: '#60A5FA' }), T('d', undefined, { textColor: '#60a5fa' })];
  const base = { q: '', status: 'pending' as const, due: 'any' as const, tag: null };
  test('Teraz = zaległe + dziś', () => {
    expect(filterTasks(tasks, { ...base, due: 'now' }, '2026-12-06').map((t) => t.id)).toEqual(['a', 'b']);
  });
  test('zakres dat terminu', () => {
    expect(filterTasks(tasks, { ...base, from: '2026-12-05', to: '2026-12-31' }, '2026-12-06').map((t) => t.id)).toEqual(['b', 'c']);
  });
  test('kolor: krawędź albo tekst, bez wielkości liter', () => {
    expect(filterTasks(tasks, { ...base, color: '#60A5FA' }, '2026-12-06').map((t) => t.id)).toEqual(['c', 'd']);
    expect(taskFilterCount({ ...base, color: '#60A5FA', from: '2026-12-01' })).toBe(2);
  });
});
