import { useExpensesStore } from '@/store/expensesStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { logMaintenance, editMaintenance } from '@/services/vehicleFuelLog';
import { receiptItemCandidates, unitsOf, itemsCost } from '@/utils/vehicleItems';
import type { Expense } from '@/types/finances';

const T = '2026-12-01T10:00:00.000Z';
const receipt: Expense = {
  id: 'r1', type: 'expense', amount: 120, date: '2026-11-20', storeName: 'Auto Parts', source: 'manual', createdAt: T, updatedAt: T,
  receiptItems: [
    { name: 'Olej 5W30 1L', price: 80, quantity: 2, unitPrice: 40 },
    { name: 'Filtr oleju OP526', price: 30, quantity: 1, unitPrice: 30 },
    { name: 'Chleb', price: 10, quantity: 1, unitPrice: 10, foodSubcat: 'pieczywo' },
  ],
} as Expense;

beforeEach(() => {
  useExpensesStore.setState({ expenses: [receipt] } as any);
  useVehiclesStore.setState({ vehicles: [{ id: 'v1', name: 'Auto', kind: 'car', maintenance: [], fuelLog: [] } as any] } as any);
});

describe('części z paragonu przy wymianie', () => {
  it('sztuki i cena jednostkowa; ułamek = cała pozycja', () => {
    expect(unitsOf({ quantity: 2, price: 80, unitPrice: 40 })).toEqual({ units: 2, unitPrice: 40 });
    expect(unitsOf({ quantity: 4.5, price: 27, unitPrice: 6 })).toEqual({ units: 1, unitPrice: 27 });
  });

  it('bez jedzenia, auto na górze, zużyte sztuki znikają', () => {
    const c = receiptItemCandidates([receipt], useVehiclesStore.getState().vehicles, { now: new Date('2026-12-22') });
    expect(c.map((x) => x.name)).toEqual(['Olej 5W30 1L', 'Filtr oleju OP526']);
    logMaintenance('v1', { label: 'Wymiana oleju', date: '2026-12-22' }, { items: [{ expenseId: 'r1', name: 'Olej 5W30 1L', unitPrice: 40, qty: 1 }] });
    const after = receiptItemCandidates(useExpensesStore.getState().expenses, useVehiclesStore.getState().vehicles, { now: new Date('2026-12-22') });
    expect(after.find((x) => x.name === 'Olej 5W30 1L')?.left).toBe(1);
  });

  it('koszt wpisu z paragonu, bez nowego wydatku; dopłata = własny wydatek', () => {
    const items = [{ expenseId: 'r1', name: 'Olej 5W30 1L', unitPrice: 40, qty: 1 }, { expenseId: 'r1', name: 'Filtr oleju OP526', unitPrice: 30, qty: 1 }];
    logMaintenance('v1', { label: 'Wymiana oleju', date: '2026-12-22' }, { items });
    let m = useVehiclesStore.getState().vehicles[0].maintenance[0];
    expect(m.cost).toBe(70);
    expect(m.expenseId).toBeUndefined();
    expect(useExpensesStore.getState().expenses).toHaveLength(1);
    // pozycje liczą się do auta (kategoria części)
    expect(useExpensesStore.getState().expenses[0].receiptItems!.slice(0, 2).every((x) => x.nonFoodCategory === 'części')).toBe(true);
    editMaintenance('v1', m.id, {}, { items, cost: 50 });
    m = useVehiclesStore.getState().vehicles[0].maintenance[0];
    expect(m.cost).toBe(120);
    expect(useExpensesStore.getState().expenses).toHaveLength(2);
    editMaintenance('v1', m.id, {}, { items });
    m = useVehiclesStore.getState().vehicles[0].maintenance[0];
    expect(m.cost).toBe(itemsCost(items));
    expect(useExpensesStore.getState().expenses).toHaveLength(1);
  });
});
