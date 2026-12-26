// 2026-12-26 — przegląd auta i pracy: wpisy nadpisywały się nawzajem albo kasowały prawdziwe płatności.
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/services/undo', () => ({ offerUndo: jest.fn() }));
/* eslint-disable import/first */
import { useExpensesStore } from '@/store/expensesStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { deleteFuelLogEntry, editMaintenance, logFuelFillUp, logMaintenance, syncCarCosts } from '@/services/vehicleFuelLog';
import { maintKindOf, maintenanceDue } from '@/utils/vehicleDeadlines';
import { computePayMonths, workHistory } from '@/utils/workSummary';
import { computeWorkRate } from '@/utils/workRate';
import { etatSalary, employerPaychecks, etatMonth } from '@/utils/etat';
import { workMonthProgress } from '@/utils/workMonth';
import { findBuys, pendingBuy } from '@/utils/replacements';
import { todayISO } from '@/utils/date';

const car = () => useVehiclesStore.getState().vehicles[0];
const exps = () => useExpensesStore.getState().expenses;
beforeEach(() => {
  useExpensesStore.setState({ expenses: [] });
  useVehiclesStore.setState({ vehicles: [{ id: 'v', name: 'Auto', kind: 'car', tag: 'auto', color: '#fff', maintenance: [], fuelLog: [], odometerLog: [], createdAt: 1, updatedAt: 1 }] });
});
const setExp = (id: string, p: object) => useExpensesStore.setState({ expenses: exps().map((e) => (e.id === id ? { ...e, ...p } : e)) });

test('dwa różne serwisy jednego dnia zostają oba, to samo zapisane dwa razy — jeden', () => {
  logMaintenance('v', { label: 'Naprawa', date: '2026-12-01', note: 'hamulce' }, { cost: 300 });
  logMaintenance('v', { label: 'Naprawa', date: '2026-12-01', note: 'zawieszenie' }, { cost: 500 });
  expect(car().maintenance.map((m) => m.cost).sort()).toEqual([300, 500]);
  logMaintenance('v', { label: 'Naprawa', date: '2026-12-01', note: 'hamulce' }, { cost: 300 });
  expect(car().maintenance).toHaveLength(2);
  expect(exps()).toHaveLength(2);
});

test('kwota poprawiona w Finansach przechodzi do auta i edycja wpisu jej nie cofa', () => {
  logFuelFillUp('v', { date: '2026-12-01', odometerKm: 1000, fuelType: 'pb95', liters: 40, amount: 250 } as any);
  logMaintenance('v', { label: 'Opony', date: '2026-12-01' }, { cost: 100 });
  setExp(car().fuelLog[0].expenseId!, { amount: 251.3 });
  setExp(car().maintenance[0].expenseId!, { amount: 120, bankMatched: true, date: '2026-12-02T10:00:00' });
  syncCarCosts();
  expect(car().fuelLog[0].amount).toBe(251.3);
  expect(car().maintenance[0].cost).toBe(120);
  editMaintenance('v', car().maintenance[0].id, { note: 'zimowe' }, { cost: 120 });
  expect(exps().find((e) => e.id === car().maintenance[0].expenseId)).toMatchObject({ amount: 120, date: '2026-12-02T10:00:00' });
});

test('usunięcie tankowania potwierdzonego przez bank nie kasuje płatności', () => {
  logFuelFillUp('v', { date: '2026-12-01', odometerKm: 1000, fuelType: 'pb95', liters: 40, amount: 250 } as any);
  setExp(car().fuelLog[0].expenseId!, { bankMatched: true });
  deleteFuelLogEntry('v', car().fuelLog[0].id);
  expect(car().fuelLog).toHaveLength(0);
  expect(exps()).toHaveLength(1);
  logFuelFillUp('v', { date: '2026-12-01', odometerKm: 1000, fuelType: 'pb95', liters: 40, amount: 99 } as any);
  deleteFuelLogEntry('v', car().fuelLog[0].id);
  expect(exps()).toHaveLength(1); // własny, niepotwierdzony — znika razem z wpisem
});

test('koszt serwisu: wyczyszczony znika, edycja samej notatki go nie rusza', () => {
  logMaintenance('v', { label: 'Opony', date: '2026-12-01' }, { cost: 100 });
  const id = car().maintenance[0].id;
  editMaintenance('v', id, { note: 'x' });
  expect(car().maintenance[0].cost).toBe(100);
  setExp(car().maintenance[0].expenseId!, { bankMatched: true });
  editMaintenance('v', id, {}, {});
  expect(car().maintenance[0].cost).toBeUndefined();
  expect(exps()).toHaveLength(1);
});

test('OC opłacone przed początkiem polisy: jeden wydatek; bez wcześniejszej płatności — z dzisiejszą datą', () => {
  useExpensesStore.setState({ expenses: [{ id: 'b', type: 'expense', amount: 823.45, date: '2026-11-20T10:00:00', note: '', storeName: 'PZU', tags: [], source: 'bank', bankMatched: true, createdAt: '', updatedAt: '' } as any] });
  logMaintenance('v', { label: 'OC', kind: 'oc', date: '2026-12-10' }, { cost: 823.45 });
  expect(exps()).toHaveLength(1);
  expect(car().maintenance[0]).toMatchObject({ expenseId: 'b', linkedExisting: true });
  logMaintenance('v', { label: 'OC', kind: 'oc', date: '2999-01-01' }, { cost: 900 });
  expect(exps().find((e) => e.amount === 900)!.date).toBe(todayISO());
});

test('olej skrzyni to nie wymiana oleju silnika', () => {
  for (const l of ['Olej', 'Wymiana oleju', 'Olej silnikowy 5W30', 'Wymiana oleju i filtrów']) expect(maintKindOf({ label: l })).toBe('olej');
  for (const l of ['Olej w skrzyni biegów', 'Filtr oleju', 'Wyciek oleju', 'Uszczelniacz oleju']) expect(maintKindOf({ label: l })).toBeNull();
});

test('termin z km liczy się od dnia odczytu licznika', () => {
  const m = { date: '2026-01-01', intervalKm: 15000, odometerKm: 100000 };
  const ctx = { odometer: 114000, kmPerMonth: 1000, odometerAt: '2026-06-01' };
  const a = maintenanceDue(m, ctx, new Date(2026, 5, 5)).dueDate, b = maintenanceDue(m, ctx, new Date(2026, 5, 20)).dueDate;
  expect(a).toBe('2026-07-01'); expect(b).toBe(a);
});

test('zakup z godziną z dnia wymiany nie pyta „wymienione?”', () => {
  const e = [{ id: 'e', type: 'expense', amount: 10, date: '2026-12-01T22:15:00', note: 'filtr do wody', tags: [] }] as any;
  const it = { keywords: ['filtr'], lastDate: '2026-12-01', history: [] } as any;
  expect(findBuys(it, e)[0].date).toBe('2026-12-01');
  expect(pendingBuy(it, e)).toBeNull();
});

describe('wypłaty', () => {
  const pay = (id: string, date: string, amount: number) => ({ id, type: 'income', amount, date, note: '', storeName: 'FIRMA SA', tags: ['wypłata'], source: 'bank', createdAt: '', updatedAt: '' }) as any;
  const emp = (p: object = {}) => ({ id: 'e', name: 'F', workPrefix: '[F]', monthlySalary: 0, hoursPerMonth: 0, paySenders: ['firma sa'], ...p }) as any;
  const ev = (date: string, startTime = '08:00', endTime = '16:00') => ({ id: date, title: '[F] zmiana', date, startTime, endTime }) as any;
  const two = [pay('a', '2026-11-05', 3000), pay('b', '2026-11-07', 500), pay('c', '2026-10-06', 3500), pay('d', '2026-09-05', 3500)];
  test('dwa przelewy za miesiąc = suma', () => {
    expect(etatSalary(emp(), employerPaychecks(two, emp())).amount).toBe(3500);
    expect(computePayMonths(two, [ev('2026-10-10')], emp())[0]).toMatchObject({ month: '2026-10', amount: 3500, count: 2 });
    expect(computeWorkRate(emp(), [ev('2026-10-10')], two.slice(0, 2), new Date(2026, 11, 1)).rate).toBe(3500 / 8);
  });
  test('wypłata w trakcie miesiąca nie zawyża stawki tego miesiąca', () => {
    const r = workHistory([pay('a', '2026-12-05', 3000)], [ev('2026-12-01'), ev('2026-12-28')], emp({ payTiming: 'same' }), new Date(2026, 11, 6));
    expect(r.at(-1)).toMatchObject({ pay: 3000, rate: null });
  });
  test('nocka z ostatniego dnia miesiąca liczy się na żywo po północy', () => {
    expect(workMonthProgress(emp(), [ev('2026-11-30', '22:00', '06:00')], [], new Date(2026, 11, 1, 1, 0)).live).toMatchObject({ doneH: 3, hours: 8 });
  });
  test('spóźniona wypłata za poprzedni miesiąc nie znika 1. dnia', () => {
    const m = etatMonth(emp({ payKind: 'etat', payTiming: 'same' }), [pay('a', '2026-10-28', 4000)], new Date(2026, 11, 2));
    expect(m.nextPay).toMatchObject({ month: '2026-11', late: true });
  });
});
