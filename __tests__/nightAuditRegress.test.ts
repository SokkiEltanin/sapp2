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
  for (const t of ['Dentysta w przyszły piątek 18:00', 'Raport za miesiąc 18:00', 'Wyjazd za pół roku 18:00'])
    expect([t, !!parseTaskWhen(t, NOW)]).toEqual([t, false]);
  expect(parseTaskWhen('Basen co środę 18:00', NOW)).toMatchObject({ cleaned: 'Basen', repeat: { unit: 'week', every: 1, days: [3] } }); // od 28.12: powtarzanie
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

describe('czwarta tura', () => {
  const sub = (id: string, name: string, x = {}) => ({ id, name, amount: 50, billingCycle: 'monthly', nextBillingDate: '2026-12-20', active: true, tags: [], createdAt: '', updatedAt: '', ...x }) as any;
  const pay = (id: string, note: string, date: string, x = {}) => ({ id, type: 'expense', amount: 50, date, note, storeName: note, tags: [], source: 'manual', createdAt: '', updatedAt: '', ...x }) as any;
  const now = new Date('2026-12-21T12:00:00');
  const { nextUnpaidDue } = require('@/utils/recurringBills');
  const { billSettled } = require('@/utils/billReminders');
  const { parseTaskWhen } = require('@/utils/taskWhen');

  test('bliźniacze opłaty: podpisana i niepodpisana płatność zamykają obie', () => {
    const subs = [sub('a', 'Play Ania'), sub('b', 'Play Bartek')];
    const ex = [pay('1', 'Play Ania', '2026-12-19'), pay('2', 'Play', '2026-12-20')];
    expect(subs.map((s) => nextUnpaidDue(ex, s, now, subs).paid?.id)).toEqual(['1', '2']);
    const plain = [pay('1', 'Play', '2026-12-19'), pay('2', 'Play', '2026-12-20')];
    expect(subs.map((s) => nextUnpaidDue(plain, s, now, subs).paid?.id)).toEqual(['1', '2']);
    expect(nextUnpaidDue([plain[0]], subs[1], now, subs).paid).toBeNull();
  });
  test('ten sam tag na obu płatnościach nie jest podpisem', () => {
    const subs = [sub('a', 'Play internet'), sub('b', 'Play telefon')];
    const ex = [pay('1', 'Play', '2026-12-19', { tags: ['internet'] }), pay('2', 'Play', '2026-12-20', { tags: ['internet'] })];
    expect(subs.filter((s) => nextUnpaidDue(ex, s, now, subs).paid).length).toBeGreaterThan(0);
  });
  test('spóźniona wpłata za poprzedni miesiąc nie chowa przypomnienia', () => {
    const s = sub('n', 'Netflix', { nextBillingDate: '2026-11-11' });
    const ex = [pay('1', 'Netflix', '2026-11-22')];
    expect(billSettled([s], ex, 'n', '2026-12-11', new Date('2026-12-08T10:00:00'))).toBe(false);
    expect(billSettled([s], ex, 'n', '2026-11-11', new Date('2026-12-08T10:00:00'))).toBe(true);
  });
  test.each(['Wyjazd w przyszły weekend 18:00', 'Kontrola za sześć tygodni 18:00', 'Oddać za 2 tyg 18:00', 'Dentysta w następny pn 18:00', 'Trening co rano 7:00'])('%s: bez zgadywania „dziś”', (t) => {
    expect(parseTaskWhen(t, now)).toBeNull();
  });
  test.each(['Zapłacić za prąd o 18:00', 'Zadzwonić o 18:00'])('%s: dziś', (t) => { expect(parseTaskWhen(t, new Date('2026-12-21T12:00:00'))?.label).toContain('dziś'); });
});
