import { vehicleShare, summarizeVehicle, vehicleMatchReason, detachPatch, partsItemsAmount } from '@/utils/vehicleMatch';
import type { Expense, ReceiptItem } from '@/types/finances';
import type { Vehicle } from '@/types/vehicles';

const item = (name: string, price: number, cat?: string): ReceiptItem => ({ name, price, quantity: 1, unitPrice: price, ...(cat ? { nonFoodCategory: cat } : {}) });
const e = (o: Partial<Expense>): Expense => ({ id: 'a1', type: 'expense', amount: 0, tags: [], note: '', date: '2026-12-18', source: 'manual', createdAt: '', updatedAt: '', ...o });
const car: Vehicle = { id: 'car', name: 'Octavia', kind: 'car', tag: 'octavia', color: '#fff', maintenance: [], fuelLog: [], odometerLog: [], createdAt: 0, updatedAt: 0 };
const bike: Vehicle = { ...car, id: 'bike', name: 'Rower', kind: 'bike', tag: 'rower' };

describe('części do auta z paragonu', () => {
  const amazon = e({ storeName: 'AMAZON MARKETPLACE', amount: 92.81, receiptItems: [item('Półka na buty', 37.59), item('Ścierki', 12.39), item('Pokrowiec na szybę do auta', 25.99, 'części'), item('Gąbki', 16.84)] });

  it('główne auto dostaje tylko kwotę pozycji części', () => {
    expect(partsItemsAmount(amazon)).toBe(25.99);
    expect(vehicleShare(amazon, car, 'car')).toBe(25.99);
    expect(vehicleShare(amazon, bike, 'car')).toBe(0);
    expect(vehicleMatchReason(amazon, car, 'car')).toBe('parts');
    const sum = summarizeVehicle(car, [amazon], 'car', new Date('2026-12-20'));
    expect(sum).toMatchObject({ total: 25.99, other: 25.99, fuel: 0, thisMonth: 25.99, count: 1 });
    expect(sum.share.a1).toBe(25.99);
  });

  it('cały wydatek w kategorii części liczy się w całości', () => {
    const shop = e({ id: 'b', storeName: 'Inter Cars', amount: 120, expenseCategory: 'części' });
    expect(vehicleShare(shop, car, 'car')).toBe(120);
  });

  it('odpięcie albo przypięcie do innego pojazdu wygrywa', () => {
    expect(vehicleShare({ ...amazon, ...detachPatch(amazon, 'car') }, car, 'car')).toBe(0);
    expect(vehicleShare({ ...amazon, vehicleId: 'bike' }, car, 'car')).toBe(0);
    expect(vehicleShare({ ...amazon, vehicleId: 'bike' }, bike, 'car')).toBe(92.81);
  });

  it('bez głównego auta nic się nie zgaduje', () => {
    expect(vehicleShare(amazon, car, undefined)).toBe(0);
  });
});
