import { guessStation, pumpPrice, sameSpelling, stationChoices, stationFromStore, stationOf, stationStats } from '@/utils/fuelStations';
import { receiptFuel } from '@/utils/receiptFuel';
import { serviceBook } from '@/utils/serviceBook';
import { logFuelFillUp, logFuelForExistingExpense, updateFuelLogEntry } from '@/services/vehicleFuelLog';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useExpensesStore } from '@/store/expensesStore';
import type { FuelLog } from '@/types/vehicles';

const log = (id: string, date: string, x: Partial<FuelLog> = {}): FuelLog => ({ id, date, odometerKm: 1000, fuelType: 'benzyna', liters: 40, amount: 240, ...x });
const exps = new Map([['e1', { storeName: 'ORLEN STACJA NR 123' }], ['e2', { storeName: 'Lidl' }]]);

describe('stacja z płatności', () => {
  it('zna sieci, a sklepu nie bierze za stację', () => {
    expect(stationFromStore('ORLEN STACJA NR 123')).toBe('Orlen');
    expect(stationFromStore('BP Testowo 7')).toBe('BP');
    expect(stationFromStore('Lidl')).toBeNull();
    expect(stationOf(log('a', '2026-12-01', { expenseId: 'e1' }), exps)).toBe('Orlen');
    expect(stationOf(log('a', '2026-12-01', { expenseId: 'e1', station: 'Orlen Główna' }), exps)).toBe('Orlen Główna');
  });
  it('podpowiada ostatnio wpisaną stację tej samej sieci', () => {
    const logs = [log('a', '2026-12-01', { station: 'Orlen Główna' }), log('b', '2026-12-10', { station: 'Shell' })];
    expect(guessStation('ORLEN 99', logs, exps)).toBe('Orlen Główna');
    expect(guessStation('MOYA 1', logs, exps)).toBe('Moya');
    expect(guessStation('Lidl', logs, exps)).toBeNull();
  });
  it('przyciski: własne od ostatniej, potem znane sieci bez powtórek', () => {
    const logs = [log('a', '2026-12-01', { station: 'Orlen Główna' }), log('b', '2026-12-10', { station: 'Tania Stacja' })];
    expect(stationChoices(logs, exps)).toEqual(['Tania Stacja', 'Orlen Główna', 'Shell', 'BP']);
    expect(stationChoices([], exps)).toEqual(['Orlen', 'Shell', 'BP', 'Circle K']);
    expect(sameSpelling(' orlen  glowna ', ['Orlen Główna'])).toBe('Orlen Główna');
  });
});

describe('ceny', () => {
  it('przed rabatem i po, ostatnia na każdej stacji, suma rabatów', () => {
    expect(pumpPrice({ amount: 240, liters: 40, discount: 12 })).toBeCloseTo(6.3);
    const r = stationStats([
      log('a', '2026-11-01', { station: 'Orlen', amount: 250 }),
      log('b', '2026-12-01', { station: 'orlen', amount: 240, discount: 12 }),
      log('c', '2026-12-05', { station: 'Shell', amount: 260 }),
      log('d', '2026-12-06', { discount: 4 }),
    ], exps);
    expect(r.rows).toEqual([
      { station: 'Shell', fuelType: 'benzyna', fills: 1, date: '2026-12-05', paid: 6.5, pump: null },
      { station: 'orlen', fuelType: 'benzyna', fills: 2, date: '2026-12-01', paid: 6, pump: 6.3 },
    ]);
    expect([r.saved, r.savedFills]).toEqual([16, 2]);
  });
  it('rabat z paragonu', () => {
    const e = { receiptItems: [{ name: 'BENZYNA 95', quantity: 40, price: 240, discount: 12 }] } as never;
    expect(receiptFuel(e)).toEqual({ type: 'benzyna', liters: 40, amount: 240, discount: 12 });
  });
});

describe('zapis', () => {
  const V = { id: 'v', name: 'Auto', kind: 'car', tag: 'moto', fuelTypes: ['benzyna'], fuelLog: [], maintenance: [], odometerLog: [], createdAt: '', updatedAt: 0 };
  const input = { date: '2026-12-10', odometerKm: 1500, fuelType: 'benzyna' as const, liters: 40, amount: 240 };
  beforeEach(() => { useVehiclesStore.setState({ vehicles: [V] as never }); useExpensesStore.setState({ expenses: [] }); });
  const entry = () => useVehiclesStore.getState().vehicles[0].fuelLog[0];

  it('nowe tankowanie: stacja idzie też do wydatku, a wyczyszczenie pól je usuwa', () => {
    logFuelFillUp('v', { ...input, station: 'Shell', discount: 8 });
    expect(entry()).toMatchObject({ station: 'Shell', discount: 8, amount: 240 });
    expect(useExpensesStore.getState().expenses[0]).toMatchObject({ storeName: 'Shell', amount: 240 });
    updateFuelLogEntry('v', entry().id, input);
    expect('station' in entry()).toBe(false);
    expect('discount' in entry()).toBe(false);
    expect(useExpensesStore.getState().expenses[0].storeName).toBeUndefined();
  });
  it('płatność z banku zachowuje swoją nazwę, a puste pola nie trafiają do zapisu', () => {
    useExpensesStore.setState({ expenses: [{ id: 'b', type: 'expense', amount: 240, date: '2026-12-10', storeName: 'ORLEN 5', bankMatched: true, createdAt: '', updatedAt: '' }] as never });
    logFuelForExistingExpense('v', 'b', { ...input, station: 'Orlen Główna', discount: undefined });
    expect(entry().station).toBe('Orlen Główna');
    expect('discount' in entry()).toBe(false);
    updateFuelLogEntry('v', entry().id, { ...input, station: 'Shell' });
    expect(useExpensesStore.getState().expenses[0].storeName).toBe('ORLEN 5');
  });
  it('oś czasu pokazuje stację i rabat', () => {
    const [y] = serviceBook({ maintenance: [], fuelLog: [log('a', '2026-12-01', { station: 'Shell', discount: 12 })] }, { withFuel: true });
    expect(y.items[0].lines).toEqual(['Shell · 40 l · 6,00 zł/l', 'rabat 12,00 zł']);
  });
});
