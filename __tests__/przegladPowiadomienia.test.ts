import AsyncStorage from '@react-native-async-storage/async-storage';
import { pruneTriggers } from '@/services/alarmTrigger';
import { planWarrantyReminders } from '@/utils/warranty';
import { planReplaceReminders } from '@/utils/replaceReminders';
import { isBackupDue } from '@/utils/backupSnapshot';
import { flatPayday, unflatPayday } from '@/utils/payday';
import { useProductMemoryStore } from '@/store/productMemoryStore';
import { useExpensesStore } from '@/store/expensesStore';
import type { Warranty } from '@/types/warranty';
import type { ReplaceItem } from '@/types/replacements';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

// Znaleziska z przeglądu powiadomień i danych (2027-01-02).
test('spóźnione przypomnienie przychodzi od razu, zamiast zniknąć przy nowym planie', async () => {
  const now = Date.now(), MIN = 60_000, done: string[] = [];
  const tr = (id: string, at: number) => ({ notification: { id }, trigger: { type: 0, timestamp: now + at * MIN } });
  const notifee = {
    getTriggerNotifications: async () => [tr('t_late', -10), tr('t_now', -1), tr('t_old', -9 * 60), tr('t_gone', 30), tr('t_keep', 60), tr('t_moved', -5), tr('x', -5)],
    displayNotification: async (n: { id: string }) => { done.push(`show ${n.id}`); },
    cancelTriggerNotification: async (id: string) => { done.push(`cancel ${id}`); },
  } as never;
  await pruneTriggers(notifee, (id) => id.startsWith('t_'), new Set(['t_keep', 't_moved']), now);
  expect(done).toEqual(['show t_late', 'cancel t_late', 'cancel t_old', 'cancel t_gone', 'show t_moved', 'cancel t_moved']);
  await AsyncStorage.clear();
});

test('gwarancja przypomina dwa razy, zwrot raz; „jutro/dziś” tylko przy rzeczy wpisanej za późno', () => {
  const w = (o: Partial<Warranty>): Warranty => ({ id: 'w', name: 'Czajnik', bought: '2026-03-01', createdAt: '2026-03-01T10:00:00Z', updatedAt: '2026-03-01T10:00:00Z', ...o } as Warranty);
  const fired = (it: Warranty, from: Date, days: number) => {
    const out = new Set<string>();
    for (let h = 0; h < days * 24; h += 6) { const now = new Date(from.getTime() + h * 3600_000); for (const p of planWarrantyReminders([it], now)) if (p.fireAt <= now.getTime() + 6 * 3600_000) out.add(p.body); }
    return out.size;
  };
  expect(fired(w({ until: '2027-03-01' }), new Date(2027, 0, 20), 45)).toBe(2);
  expect(fired(w({ returnUntil: '2026-03-31' }), new Date(2026, 2, 20), 15)).toBe(1);
  expect(fired(w({ returnUntil: '2026-03-03', createdAt: '2026-03-01T20:00:00Z', updatedAt: '2026-03-01T20:00:00Z' }), new Date(2026, 2, 1, 21), 4)).toBe(2);
});

test('termin z kilometrów nie „minął”, dopóki to szacunek', () => {
  const it = { id: 'car', name: 'Auto: olej', every: 12, unit: 'm', lastDate: '2026-06-01', history: [], remindDaysBefore: 7, dueDate: '2027-01-02', vehicleId: 'v', keywords: [], createdAt: '', updatedAt: '' } as unknown as ReplaceItem;
  const now = new Date(2027, 0, 2, 12);
  expect(planReplaceReminders([it], now)).toHaveLength(1);
  expect(planReplaceReminders([{ ...it, guess: true }], now)).toEqual([]);
});

test('kopia rusza po cofnięciu przestawionej daty telefonu', () => {
  expect(isBackupDue('2028-01-02T10:00:00Z', new Date('2027-01-02T10:00:00Z'), 6)).toBe(true);
  expect(isBackupDue('2027-01-02T09:00:00Z', new Date('2027-01-02T10:00:00Z'), 6)).toBe(false);
});

test('„do wypłaty” rozłożone na wiersze wraca takie samo', () => {
  const p = { off: ['a', 'own_1'], amounts: { 'sub:1@2027-01-10': 50 }, own: [{ id: 'own_1', name: 'Prezent', amount: 100 }], keep: 200, date: '2027-01-09' };
  expect(unflatPayday(flatPayday(p))).toEqual(p);
});

test('pamięć produktów: kolejność zostaje po danych z chmury, pusta nazwa odpada', () => {
  const st = useProductMemoryStore.getState();
  st.patch({ foodSubcat: { zupa: 'a', ananas: 'b' } });
  st.replace({ foodSubcat: { ananas: 'owoce', mleko: 'nabiał', zupa: 'a', '': 'x' } });
  expect(Object.entries(useProductMemoryStore.getState().foodSubcat)).toEqual([['zupa', 'a'], ['ananas', 'owoce'], ['mleko', 'nabiał']]);
});

test('poprawka wydatku jest zawsze nowsza niż poprzednia, też przy spóźnionym zegarze', () => {
  useExpensesStore.setState({ expenses: [{ id: 'e', type: 'expense', amount: 1, date: '2027-01-02', note: '', tags: [], source: 'manual', createdAt: '', updatedAt: '2030-01-01T00:00:00.000Z' } as never] });
  useExpensesStore.getState().updateExpense('e', { amount: 2 });
  expect(useExpensesStore.getState().expenses[0].updatedAt).toBe('2030-01-01T00:00:00.001Z');
});
