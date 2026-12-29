import { dueInGroup, groupTasks } from '@/utils/taskGroups';
import { deadlineLabel } from '@/utils/taskDeadline';
import type { Task } from '@/types/calendar';

const now = new Date(2026, 5, 10, 12, 0);
const t = (id: string, deadline?: string) => ({ id, title: id, tags: [], status: 'pending', deadline } as unknown as Task);

test('zadania w grupach po terminie, bez pustych grup', () => {
  const list = [t('wczoraj', '2026-06-09'), t('rano', '2026-06-10T09:00:00'), t('dzis', '2026-06-10'), t('wieczor', '2026-06-10T18:00:00'),
    t('jutro', '2026-06-11'), t('6dni', '2026-06-16'), t('tydzien', '2026-06-17'), t('bez')];
  expect(groupTasks(list, now).map((g) => [g.title, g.items.map((x) => x.id)])).toEqual([
    ['Zaległe', ['wczoraj', 'rano']], ['Dziś', ['dzis', 'wieczor']], ['Najbliższe dni', ['jutro', '6dni']], ['Później', ['tydzien']], ['Bez terminu', ['bez']],
  ]);
  expect(groupTasks([t('bez')], now).map((g) => g.key)).toEqual(['none']);
});

test('termin w wierszu nie powtarza nagłówka grupy', () => {
  const lab = (d: string) => deadlineLabel(d, now).text;
  expect(dueInGroup(lab('2026-06-01'), 'overdue')).toBe('1 cze');
  expect(dueInGroup(lab('2026-06-10T09:00:00'), 'overdue')).toBe('Dziś · 09:00');
  expect(dueInGroup(lab('2026-06-10'), 'today')).toBe('');
  expect(dueInGroup(lab('2026-06-10T18:00:00'), 'today')).toBe('18:00');
  expect(dueInGroup(lab('2026-06-11'), 'week')).toBe('Jutro');
});
