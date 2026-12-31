import { variableSplitOf } from '@/utils/expenseCategory';
import { monthPace, yearPace } from '@/utils/monthPace';
import { carPurchase } from '@/utils/vehicleMatch';
import { buildYearCard } from '@/utils/yearCard';
import { computeWydatkiData, vsPrevText } from '@/utils/wydatkiData';

// Audyt 2026-12-31 (pieniądze): dane wymyślone.
let n = 0;
const E = (date: string, amount: number, x: any = {}): any => ({ id: `e${n++}`, type: 'expense', amount, date, note: '', tags: [], source: 'manual', createdAt: date, updatedAt: date, ...x });
const car = (x: any = {}): any => ({ id: 'v', name: 'A', kind: 'car', tag: 'auto', isMainCar: true, maintenance: [], fuelLog: [], odometerLog: [], ...x });
const T = { vehicleId: 'v', expenseCategory: 'transport', fvOverride: 'variable' };

test('pozycja za 0 zł nie gubi kategorii następnych', () => {
  const it = (name: string, price: number, c: string) => ({ name, price, quantity: 1, nonFoodCategory: c });
  const m = variableSplitOf(E('2026-12-01', 50, { receiptItems: [it('Szampon', 12, 'higiena'), it('Szampon', 0, 'higiena'), it('Proszek', 30, 'chemia'), it('Worki', 8, 'dom')] }));
  expect([m.get('higiena'), m.get('chemia'), m.get('dom'), m.get('__none')]).toEqual([12, 30, 8, undefined]);
});
test('start w październiku: styczeń bez „rok temu 0” i bez pustego października w średniej', () => {
  const ex = [E('2026-10-20', 30), ...['2026-11', '2026-12', '2027-01'].flatMap((m) => [E(`${m}-02`, 100), E(`${m}-04`, 100)])];
  const now = new Date(2027, 0, 5);
  expect(yearPace(ex, 'all', now).last).toBeNull();
  expect(monthPace(ex, 'all', now)).toMatchObject({ avg: 200, delta: 0 });
});
test('zakup auta: dwa przelewy razem, OC to nie zakup', () => {
  const v = car({ ownedSince: '2026-11-10' });
  expect(carPurchase(v, [E('2026-11-08', 10000, { ...T, storeName: 'Komis X' }), E('2026-11-10', 8000, { ...T, storeName: 'Komis X' }), E('2026-11-12', 200, { ...T, storeName: 'Orlen' })], 'v')?.amount).toBe(18000);
  expect(carPurchase(v, [E('2026-11-10', 2400, { ...T, fvOverride: 'fixed', storeName: 'Ubezpieczyciel' })], 'v')).toBeNull();
});
test('rok auta: za kilometr tylko z okresu odczytów, kilka pojazdów policzonych', () => {
  const v = car({ odometerLog: [{ id: 'a', date: '2026-06-01', km: 1000 }, { id: 'b', date: '2026-12-01', km: 5000 }] });
  const m = car({ id: 'm', tag: 'moto', kind: 'motorcycle', isMainCar: false, odometerLog: [{ id: 'c', date: '2026-05-01', km: 100 }, { id: 'd', date: '2026-09-01', km: 3100 }] });
  const d = (vehicles: any[]): any => ({ expenses: [E('2026-02-10', 4000, T), E('2026-08-01', 2000, T)], vehicles, tasks: [], moods: [], log: {}, cards: [] });
  expect(buildYearCard(2026, d([v]))?.car).toMatchObject({ km: 4000, cost: 6000, rate: 0.5, n: 1 });
  expect(buildYearCard(2026, d([v, m]))?.car).toMatchObject({ km: 7000, n: 2 });
});
test('trwający miesiąc bez procentu wobec całego poprzedniego', () => {
  const ex = [E('2026-12-10', 500, { fvOverride: 'variable' }), E('2027-01-03', 80, { fvOverride: 'variable' })];
  expect(computeWydatkiData(ex, new Date(2027, 0, 5), new Date(2027, 0, 5)).variable.changePercent).toBeNull();
  expect(computeWydatkiData(ex, new Date(2027, 0, 31), new Date(2027, 1, 2)).variable.changePercent).toBe(-84);
  expect(vsPrevText(null, '500,00 zł')).toBe('miesiąc temu 500,00 zł');
});
