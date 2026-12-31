import { buildYearCard, yearPopupFor, yearCardAvailable, yearCardYears } from '@/utils/yearCard';
import type { Expense } from '@/types/finances';

const E = (date: string, amount: number, extra: Partial<Expense> = {}): Expense => ({ id: date + amount, type: 'expense', amount, date, note: '', tags: [], source: 'manual', createdAt: '', updatedAt: '', fvOverride: 'variable', ...extra } as unknown as Expense);
const car: any = {
  id: 'c1', kind: 'car', name: 'Auto', isMainCar: true, maintenance: [], fuelLog: [],
  odometerLog: [{ id: 'a', date: '2025-12-20', km: 100000 }, { id: 'b', date: '2026-06-01', km: 106000 }, { id: 'c', date: '2026-12-10', km: 112500 }],
};

describe('karta roku', () => {
  const NOW = new Date(2026, 11, 31, 12);
  const card = buildYearCard(2026, {
    expenses: [E('2026-03-02', 100), E('2026-07-10', 300, { vehicleId: 'c1' }), E('2025-12-30', 999), E('2026-05-01', 5000, { type: 'income' })],
    log: { '2026-01-02': [8000, 420], '2026-01-03': [12000, 480], '2025-12-31': [50000, 600] },
    tasks: [{ status: 'done', completedAt: '2026-04-01T10:00:00' }, { status: 'done', completedAt: '2025-04-01T10:00:00' }] as any,
    moods: ['01', '02', '03', '04', '05'].map((d) => ({ date: `2026-02-${d}`, mood: 4 })).concat(['01', '02', '03', '04', '05'].map((d) => ({ date: `2026-08-${d}`, mood: 5 }))) as any,
    vehicles: [car], cards: [],
  }, NOW)!;
  test('tylko dane z roku', () => {
    expect(card.spent).toBe(400);
    expect(card.income).toBe(5000);
    expect(card.steps).toBe(10000);
    expect(card.sleepMin).toBe(450);
    expect(card.tasksDone).toBe(1);
    expect(card.records.steps?.value).toBe(12000);
  });
  test('auto: km od ostatniego odczytu przed rokiem, koszt przypiętych', () => {
    expect(card.car).toMatchObject({ km: 12500, cost: 300, buy: 0, n: 1 });
  });
  test('najlepszy miesiąc humoru', () => {
    expect(card.bestMood?.key).toBe('2026-08');
  });
  test('kiedy pokazać', () => {
    expect(yearPopupFor(new Date(2026, 11, 31))).toBe(2026);
    expect(yearPopupFor(new Date(2027, 0, 1))).toBe(2026);
    expect(yearPopupFor(new Date(2026, 11, 30))).toBeNull();
    expect(yearCardAvailable(2026, new Date(2026, 11, 30))).toBe(false);
    expect(yearCardYears([E('2025-03-01', 1)], new Date(2026, 11, 6))).toEqual([2025]);
  });
});
