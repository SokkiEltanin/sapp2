jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
import { parseTaskWhen } from '@/utils/taskWhen';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { paidBy } from '@/utils/recurringBills';
import { stepsHourlyOf } from '@/utils/stepsStats';
import { todayISO } from '@/utils/date';
import { shiftDate } from '@/utils/wellbeing';

const NOW = new Date(2026, 11, 27, 10, 0);
test('godzina w tytule: „za prąd o 18:00” to dziś, „w przyszły piątek 18:00” zostaje w tytule', () => {
  for (const t of ['Zapłacić za prąd o 18:00', 'Rata za auto 18:00', 'Sprawdzić co słychać o 18:00', 'Spotkanie z tym gościem 18:00', 'Film o Franco Baresi 20:00'])
    expect([t, !!parseTaskWhen(t, NOW)]).toEqual([t, true]);
  for (const t of ['Dentysta w przyszły piątek 18:00', 'Raport za miesiąc 18:00', 'Basen co środę 18:00', 'Wyjazd za pół roku 18:00'])
    expect([t, !!parseTaskWhen(t, NOW)]).toEqual([t, false]);
});
test('ból dopisany wstecz dzień po dniu to jeden wpis', () => {
  for (const order of [[-6, -5, -4, -3], [-3, -4, -5, -6]]) {
    useWellbeingStore.setState({ pains: [] });
    for (const d of order) useWellbeingStore.getState().addPain({ area: 'back', kinds: [] } as any, shiftDate(todayISO(), d), 4 as any);
    const p = useWellbeingStore.getState().pains;
    expect(p).toHaveLength(1);
    expect([Object.keys(p[0].days).length, p[0].endedAt]).toEqual([4, shiftDate(todayISO(), -3)]);
  }
});
test('dwie opłaty o tej samej kwocie: płatność z imieniem zamyka właściwą', () => {
  const s = (id: string, name: string) => ({ id, name, amount: 40, billingCycle: 'monthly', nextBillingDate: '2026-12-10', tags: [] }) as any;
  const a = s('a', 'Play Ania'), b = s('b', 'Play Bartek');
  const pay = [{ id: 'p', type: 'expense', amount: 40, date: '2026-12-09', note: 'Play Bartek', tags: [] }] as any[];
  expect(paidBy(pay, '2026-12-10', NOW, a, undefined, [b])).toBeNull();
  expect(paidBy(pay, '2026-12-10', NOW, b, undefined, [a])?.id).toBe('p');
  const plain = [{ ...pay[0], note: 'Play' }];
  expect(paidBy(plain, '2026-12-10', NOW, a, undefined, [b])?.id).toBe('p');
  expect(paidBy(plain, '2026-12-10', NOW, b, undefined, [a])).toBeNull();
});
test('godziny kroków: dwa takie same odcinki liczą się raz', () => {
  const r = { count: 3000, startTime: '2026-12-20T08:00:00', endTime: '2026-12-20T09:00:00', metadata: { dataOrigin: 'x' } };
  expect(stepsHourlyOf([r, r])![8]).toBe(3000);
});
