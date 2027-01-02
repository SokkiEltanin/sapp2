jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/services/undo', () => ({ offerUndo: jest.fn() }));
/* eslint-disable import/first */
import { useExpensesStore } from '@/store/expensesStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { editMaintenance, logMaintenance } from '@/services/vehicleFuelLog';
import { costPerKm } from '@/utils/vehicleMatch';
import { detectRecurringBills } from '@/utils/recurringBills';
import { buildPrices } from '@/utils/productPrices';
import { savePackSize, unskipPack, loadWeightMemory } from '@/utils/productMemory';
import type { Expense } from '@/types/finances';
import type { Subscription } from '@/types/subscriptions';

// Znaleziska z przeglądu auta, opłat i produktów (2027-01-02).
const car = () => useVehiclesStore.getState().vehicles[0];
const exps = () => useExpensesStore.getState().expenses;
const exp = (o: object): Expense => ({ id: 'x', type: 'expense', amount: 60, date: '2026-12-10', note: '', tags: [], source: 'manual', createdAt: '', ...o } as unknown as Expense);
beforeEach(() => {
  useExpensesStore.setState({ expenses: [] });
  useVehiclesStore.setState({ vehicles: [{ id: 'v', name: 'Auto', kind: 'car', tag: 'auto', color: '#fff', maintenance: [], fuelLog: [], odometerLog: [], createdAt: 1, updatedAt: 1 }] });
});

describe('usunięte części z paragonu nie wracają', () => {
  const part = { expenseId: 'p', name: 'Filtr', unitPrice: 40, qty: 1 };
  test.each([['z dopłatą', 100, 100], ['bez dopłaty', undefined, 0]] as const)('%s', (_, extra, left) => {
    useExpensesStore.setState({ expenses: [exp({ id: 'p', amount: 40, receiptItems: [{ name: 'Filtr', price: 40, quantity: 1, unitPrice: 40 }] })] });
    logMaintenance('v', { label: 'Filtr', date: '2026-12-10' }, { items: [part], cost: extra } as never);
    const id = car().maintenance[0].id;
    expect(car().maintenance[0].items).toHaveLength(1);
    editMaintenance('v', id, {}, { items: [], cost: extra } as never);
    expect(car().maintenance[0].items).toBeUndefined();
    expect(car().maintenance[0].cost ?? 0).toBe(left);
    editMaintenance('v', id, {}, { items: [], cost: extra } as never);
    expect(exps().filter((e) => e.id !== 'p').reduce((a, e) => a + e.amount, 0)).toBe(left);
  });
});

test('„wszystko na 100 km” nie liczy tankowania otwierającego okno', () => {
  const fuel = [['a', '2026-10-01', 1000], ['b', '2026-10-15', 1600], ['c', '2026-11-01', 2200]] as const;
  const v = { ...car(), fuelLog: fuel.map(([id, date, odometerKm]) => ({ id: `f${id}`, date, odometerKm, liters: 36, amount: 216, fuelType: 'pb95', expenseId: id })) } as never;
  const r = costPerKm(v, fuel.map(([id, date]) => exp({ id, date, amount: 216, tags: ['auto'] })));
  expect([r!.spendDelta, r!.kmDelta]).toEqual([432, 1200]);
});

test('wstrzymana opłata nie wraca jako wykryta, dopóki nie przyjdzie nowa płatność', () => {
  const at = new Date(2027, 0, 2), pays = ['2026-11-10', '2026-12-10'].map((date) => exp({ id: date, note: 'Internet PLAY', date }));
  const sub = (o: object) => ({ id: 's', name: 'Internet', amount: 60, billingCycle: 'monthly', nextBillingDate: '2027-01-10', reminderDaysBefore: 0, active: false, tags: ['internet'], createdAt: 1, updatedAt: new Date(2026, 11, 31).getTime(), ...o } as unknown as Subscription);
  expect(detectRecurringBills(pays, [], [], at)).toHaveLength(1);
  expect(detectRecurringBills(pays, [sub({})], [], at)).toEqual([]);
  expect(detectRecurringBills(pays, [sub({ updatedAt: new Date(2026, 10, 20).getTime() })], [], at)).toHaveLength(1);
});

test('„nie porównuj” da się cofnąć przy dwóch rozmiarach', async () => {
  const buy = (date: string, name: string) => exp({ id: date, date, storeName: 'Lidl', receiptItems: [{ name, price: 7, quantity: 1, unitPrice: 7, foodSubcat: 'nabiał' }] });
  const all = [buy('2026-11-02', 'Masło ekstra 200g'), buy('2026-12-02', 'Masło ekstra 170g')];
  const p = () => loadWeightMemory().then((mem) => buildPrices(all, {}, mem)[0]);
  const names = (await p()).names;
  await savePackSize(names, { pcs: 0 });
  expect((await p()).skipped).toBe(true);
  await unskipPack(names);
  expect((await p()).skipped).toBe(false);
});
