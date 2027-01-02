import { receiptFuel, receiptFuelVehicle } from '@/utils/receiptFuel';
import { setKnownVehicles } from '@/utils/vehicleMatch';

const item = (name: string, price: number, quantity = 1, o = {}) => ({ name, price, quantity, unitPrice: price / quantity, ...o });
const exp = (items: any[], o = {}): any => ({ id: 'e', type: 'expense', amount: 200, date: '2026-12-20', storeName: 'Orlen', note: '', tags: [], receiptItems: items, ...o });
const car = (id: string, fuelTypes: string[], o = {}): any => ({ id, name: id, kind: 'car', tag: id, fuelTypes, fuelLog: [], odometerLog: [], maintenance: [], ...o });

test('litry i kwota samego paliwa, rabat nie psuje ceny litra', () => {
  expect(receiptFuel(exp([item('EFECTA 95', 170, 30, { discount: 6 }), item('HOT DOG', 9.99)]))).toEqual({ liters: 30, amount: 170, type: 'benzyna', discount: 6 });
  expect(receiptFuel(exp([item('VERVA ON', 250.5, 40.12)]))?.type).toBe('diesel');
  expect(receiptFuel(exp([item('LPG', 90, 30)]))?.type).toBe('lpg');
});
test('bez litrów, bez paliwa, AdBlue, „nie paliwo” → nic', () => {
  expect(receiptFuel(exp([item('PB95', 170)]))).toBeNull();
  expect(receiptFuel(exp([item('KAWA', 12)]))).toBeNull();
  expect(receiptFuel(exp([item('ADBLUE', 40, 10)]))).toBeNull();
  expect(receiptFuel(exp([item('PB95', 170, 30)], { notFuel: true }))).toBeNull();
  expect(receiptFuel(exp([item('PB95', 170, 30, { excluded: true })]))).toBeNull();
});
test('auto: główne, a gdy nie jeździ na tym paliwie, jedyne pasujące; już podpięte → nic', () => {
  const a = car('a', ['benzyna'], { isMainCar: true }), b = car('b', ['diesel']);
  setKnownVehicles([a, b]);
  expect(receiptFuelVehicle(exp([item('PB95', 170, 30)]), [a, b])?.id).toBe('a');
  expect(receiptFuelVehicle(exp([item('VERVA ON', 170, 30)]), [a, b])?.id).toBe('b');
  expect(receiptFuelVehicle(exp([item('VERVA ON', 170, 30)], { vehicleId: 'a' }), [a, b])?.id).toBe('a');
  expect(receiptFuelVehicle(exp([item('PB95', 170, 30)]), [{ ...a, isMainCar: false }, b])?.id).toBe('a');
  expect(receiptFuelVehicle(exp([item('PB95', 170, 30)]), [{ ...a, fuelLog: [{ id: 'f', expenseId: 'e' }] }, b])).toBeNull();
});
