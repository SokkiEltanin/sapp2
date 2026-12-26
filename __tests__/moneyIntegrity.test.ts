jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
import { acceptPendingBankTx } from '@/services/bankCommit';
import { runUndo } from '@/services/undo';
import { useExpensesStore as X } from '@/store/expensesStore';
import { useVehiclesStore as V } from '@/store/vehiclesStore';
import { useWorkStore as W } from '@/store/workStore';
import { useBankQueue as Q } from '@/store/bankQueueStore';
import { mergeReceiptInto } from '@/utils/duplicateExpense';
import { summarizeVehicle } from '@/utils/vehicleMatch';
import { groupTransactions } from '@/utils/txGroup';
import * as F from '@/services/vehicleFuelLog';

const E = (o: any): any => ({ id: 'e1', type: 'expense', amount: 100, date: '2026-12-10', note: '', tags: [], createdAt: '', updatedAt: '', ...o });
const p = (o: any): any => ({ id: 'p1', amount: 60, currency: 'PLN', dateISO: '2026-12-10T09:00:00', store: 'LIDL', storeKey: 'lidl', method: 'card', direction: 'out', raw: '', tags: [], suggestedTags: [], addedAt: 1, ...o });
const hist = (o: any = {}): any => ({ id: 'p1', at: 1, store: '', storeKey: '', amount: 60, currency: 'PLN', direction: 'out', tags: [], auto: false, ...o });
const car = (o: any = {}): any => ({ id: 'v1', name: 'Auto', kind: 'car', tag: 'auto', color: '#fff', isMainCar: true, fuelLog: [], odometerLog: [], maintenance: [], updatedAt: 1, ...o });
const NOW = new Date('2026-12-20T12:00:00');
const flush = () => new Promise((r) => setTimeout(r, 20));
const sum = (v: any) => summarizeVehicle(v, X.getState().expenses, 'v1', NOW);
beforeEach(() => {
  X.setState({ expenses: [] }); W.setState({ employers: [] } as any); V.setState({ vehicles: [car()] } as any);
  Q.setState({ pending: [], history: [], enabled: true } as any);
});

describe('zapis nie psuje kwoty (2026-12-27)', () => {
  const items = [{ name: 'Ser', price: 80, quantity: 1, unitPrice: 80 }];
  it('niepełny paragon nie zaniża płatności z banku; odznaczona pozycja — tak', () => {
    const b = E({ amount: 92.4, bankMatched: true });
    expect(mergeReceiptInto(b, { amount: 80, receiptItems: items }).amount).toBe(92.4);
    expect(mergeReceiptInto(b, { amount: 80, receiptItems: [...items, { name: 'X', price: 12.4, quantity: 1, unitPrice: 12.4, excluded: true }] }).amount).toBe(80);
  });
  it('płatność w obcej walucie dalej czeka na kwotę w zł', () => {
    expect(mergeReceiptInto(E({ amount: 0, bankMatched: true, originalAmount: 12, originalCurrency: 'EUR' }), { amount: 12, receiptItems: items }).amount).toBe(0);
  });
  it('tankowanie na samo paliwo nie zmienia płatności z banku i nie wraca do jej kwoty', () => {
    X.setState({ expenses: [E({ amount: 252.35, storeName: 'Orlen', bankMatched: true })] });
    F.logFuelForExistingExpense('v1', 'e1', { date: '2026-12-10', odometerKm: 1000, fuelType: 'pb95', liters: 40, amount: 230.36 } as any);
    expect(X.getState().expenses[0].amount).toBe(252.35);
    F.syncCarCosts();
    expect(V.getState().vehicles[0].fuelLog[0].amount).toBe(230.36);
  });
});

describe('Cofnij oddaje stan sprzed', () => {
  it('cofnięta wypłata zdejmuje nadawcę z pracodawcy', async () => {
    W.setState({ employers: [{ id: 'j1', name: 'Firma', paySenders: ['stary'] }] } as any);
    const tx = p({ direction: 'in', store: 'Anna Nowak', storeKey: 'anna', isPaycheck: true, paycheckEmployerId: 'j1' });
    Q.setState({ pending: [tx], history: [hist({ direction: 'in' })] } as any);
    await acceptPendingBankTx(tx, { undo: true });
    expect(W.getState().employers[0].paySenders).toHaveLength(2);
    runUndo(); await flush();
    expect(W.getState().employers[0].paySenders).toEqual(['stary']);
    expect(X.getState().expenses).toHaveLength(0);
  });
  it('płatność połączona z ręcznym wpisem: grupa i kategoria wracają', async () => {
    X.setState({ expenses: [E({ amount: 60, storeName: 'Lidl' })] });
    const tx = p({ fvOverride: 'fixed', expenseCategory: 'dom' });
    Q.setState({ pending: [tx], history: [hist()] } as any);
    await acceptPendingBankTx(tx, { undo: true });
    expect(X.getState().expenses[0].fvOverride).toBe('fixed');
    runUndo(); await flush();
    const e = X.getState().expenses[0];
    expect([e.fvOverride ?? null, e.expenseCategory, e.bankMatched]).toEqual([null, undefined, false]);
  });
  it('usunięty serwis odpina płatność od auta, a Cofnij ją przypina', () => {
    X.setState({ expenses: [E({ amount: 200, storeName: 'Allegro', bankMatched: true, tags: ['zakupy'] })] });
    F.logMaintenance('v1', { label: 'Klocki', date: '2026-12-10' } as any, { cost: 200, linkExpenseId: 'e1' });
    expect(sum(car()).total).toBe(200);
    F.deleteMaintenanceEntry('v1', V.getState().vehicles[0].maintenance[0].id);
    expect(sum(car()).total).toBe(0);
    expect(X.getState().expenses[0].tags).toEqual(['zakupy']);
    runUndo();
    expect(sum(car()).total).toBe(200);
  });
  it('wydatek skasowany w Finansach: poprawiona kwota tankowania i serwisu tworzy go od nowa', () => {
    const f = { date: '2026-12-10', odometerKm: 1000, fuelType: 'pb95', liters: 40, amount: 250 } as any;
    F.logFuelFillUp('v1', f);
    X.setState({ expenses: [] });
    F.updateFuelLogEntry('v1', V.getState().vehicles[0].fuelLog[0].id, { ...f, odometerKm: 1100 });
    expect(X.getState().expenses).toHaveLength(0);                    // sam licznik nie wskrzesza
    F.updateFuelLogEntry('v1', V.getState().vehicles[0].fuelLog[0].id, { ...f, amount: 260 });
    expect(X.getState().expenses.map((e) => e.amount)).toEqual([260]);
    X.setState({ expenses: [] });
    F.logMaintenance('v1', { label: 'Olej', date: '2026-12-11' } as any, { cost: 400 });
    X.setState({ expenses: [] });
    F.editMaintenance('v1', V.getState().vehicles[0].maintenance[0].id, {}, { cost: 410 });
    expect(X.getState().expenses.map((e) => e.amount)).toEqual([410]);
  });
});

describe('ta sama liczba wszędzie', () => {
  it('części użyte w motocyklu idą na jego koszt, nie głównego auta', () => {
    const moto = car({ id: 'v2', name: 'Moto', kind: 'motorcycle', tag: 'moto', isMainCar: false });
    V.setState({ vehicles: [car(), moto] } as any);
    X.setState({ expenses: [E({ amount: 100, storeName: 'Castorama', receiptItems: [{ name: 'Olej 10W40', price: 60, quantity: 1, unitPrice: 60 }, { name: 'Farba', price: 40, quantity: 1, unitPrice: 40 }] })] });
    F.logMaintenance('v2', { label: 'Olej', date: '2026-12-10' } as any, { items: [{ expenseId: 'e1', name: 'Olej 10W40', unitPrice: 60, qty: 1 }] });
    expect([sum(car()).total, sum(moto).total]).toEqual([0, 60]);
  });
  it('przelew własny nie jest kosztem auta; na stacji paliwem jest tylko paliwo', () => {
    X.setState({ expenses: [
      E({ id: 'a', amount: 300, tags: ['auto'], fvOverride: 'transfer' }),
      E({ id: 'b', amount: 252.35, storeName: 'Orlen', receiptItems: [{ name: 'Olej napędowy ON', price: 230.36, quantity: 1, unitPrice: 230.36 }, { name: 'Hot dog', price: 21.99, quantity: 1, unitPrice: 21.99, foodSubcat: 'na mieście' }] }),
    ] });
    const s = sum(car());
    expect([s.total, s.fuel, Math.round(s.other * 100) / 100]).toEqual([252.35, 230.36, 21.99]);
  });
  it('nagłówek dnia w Transakcjach nie liczy cudzych pieniędzy', () => {
    const g = groupTransactions([E({ amount: 50 }), E({ id: 'g', amount: 350, payer: 'gift' })].map((e) => ({ e })) as any, 'day' as any, NOW);
    expect(g[0].out).toBe(50);
  });
});
