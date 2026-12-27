import { billSettled } from '@/utils/billReminders';
import { replaceSettled } from '@/utils/replaceReminders';
import { planTaskReminders } from '@/utils/taskReminders';
import { guardianDecide } from '@/utils/guardian';
import { searchSettings } from '@/utils/settingsSearch';
import { hideSettled } from '@/services/staleNotifs';
import { useBudgetsStore } from '@/store/budgetsStore';

// Trzecia tura nocnego audytu (2026-12-27): powiadomienia i Ustawienia.
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}) } }));

const now = new Date(2026, 11, 10, 12);

test('opłata: powiadomienie do schowania, gdy zapłacona, wyłączona albo usunięta', () => {
  const sub: any = { id: 's1', name: 'Netflix', amount: 60, active: true, billingCycle: 'monthly', nextBillingDate: '2026-12-11', billingDay: 11, tags: [], createdAt: '2026-01-01' };
  const paid: any = { id: 'e1', type: 'expense', amount: 60, date: '2026-12-10', storeName: 'Netflix', note: '', tags: [], items: [], createdAt: '2026-12-10T10:00:00Z' };
  expect(billSettled([sub], [], 's1', '2026-12-11', now)).toBe(false);
  expect(billSettled([sub], [paid], 's1', '2026-12-11', now)).toBe(true);
  expect(billSettled([{ ...sub, active: false }], [], 's1', '2026-12-11', now)).toBe(true);
  expect(billSettled([], [], 's1', '2026-12-11', now)).toBe(true);
});

test('wymiana: wymienione = termin dalej, więc stare powiadomienie znika', () => {
  const it: any = { id: 'r1', name: 'Filtr', every: 1, unit: 'm', lastDate: '2026-11-11', history: [], remindDaysBefore: 1 };
  expect(replaceSettled([it], 'r1', '2026-12-11', now)).toBe(false);
  expect(replaceSettled([{ ...it, lastDate: '2026-12-10' }], 'r1', '2026-12-11', now)).toBe(true);
  expect(replaceSettled([], 'r1', '2026-12-11', now)).toBe(true);
});

test('chowane są tylko załatwione, bez danych (stary plan) zostaje', async () => {
  const gone: string[] = [];
  const n = { getDisplayedNotifications: async () => [{ id: 'a', notification: { data: { due: 'x' } } }, { id: 'b' }], cancelDisplayedNotification: async (id: string) => { gone.push(id); } };
  await hideSettled(n, (_id, d) => d.due === 'x');
  expect(gone).toEqual(['a']);
});

test('„Za godzinę”: treść zostaje przy godzinie zadania', () => {
  const t: any = { id: 't', title: 'Dentysta', status: 'pending', tags: [], deadline: '2026-12-10T15:00', reminderDate: '2026-12-10', reminderTime: '16:01' };
  expect(planTaskReminders([t], now)[0].body).toBe('Zadanie na 15:00');
});

test('strażnik nie namawia do kopii wyłączonej przez użytkownika', () => {
  const row = { key: 'cloud', label: 'Kopia', level: 'warn' as const, detail: '' };
  const st = { since: { cloud: 1 }, notified: {} };
  expect(guardianDecide([row], st, 10 * 86400000).notify).toHaveLength(1);
  expect(guardianDecide([{ ...row, off: true }], st, 10 * 86400000).notify).toHaveLength(0);
});

test('budżet: nowy limit zaczyna liczenie od nowa', () => {
  useBudgetsStore.setState({ budgets: [], notified: { a: { month: '2026-12', level: 'over' }, b: { month: '2026-12', level: 'warn' } } });
  useBudgetsStore.getState().resetNotified(['a'], []);
  expect(useBudgetsStore.getState().notified).toEqual({ b: { month: '2026-12', level: 'warn' } });
});

test('szukanie w Ustawieniach po słowach spoza nazwy', () => {
  const secs = [{ title: 'Konto', items: [{ key: 'profile-edit', label: 'Profil', description: 'Jan' }, { key: 'theme', label: 'Motyw', description: '' }] }];
  expect(searchSettings(secs, 'wzrost').map((i) => i.key)).toEqual(['profile-edit']);
  expect(searchSettings(secs, 'dark').map((i) => i.key)).toEqual(['theme']);
});
