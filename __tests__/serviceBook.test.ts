import { serviceBook, maintLines } from '@/utils/serviceBook';
import type { VehicleMaintenance } from '@/types/vehicles';

const maint: VehicleMaintenance[] = [
  { id: 'o', label: 'Wymiana oleju', kind: 'olej', date: '2025-09-29', odometerKm: 271000, intervalKm: 10000, intervalMonths: 24, oil: '5W-40', parts: ['Filtr oleju', 'Filtr kabinowy'], cost: 320 },
  { id: 'k', label: 'Klocki hamulcowe', date: '2026-03-02', odometerKm: 274500, shop: 'Auto-Serwis Kowalski', note: 'przód', cost: 450 },
  { id: 'p', label: 'Przegląd techniczny', kind: 'przeglad', date: '2026-03-05', dueDate: '2027-03-05', cost: 162 },
];
const fuel = [{ id: 'f', date: '2026-11-25', odometerKm: 278036, fuelType: 'lpg' as const, liters: 45, amount: 132 }];

describe('książka serwisowa', () => {
  test('po latach od najnowszych, z sumą serwisu', () => {
    const book = serviceBook({ maintenance: maint, fuelLog: fuel });
    expect(book.map((y) => [y.year, y.service, y.items.map((i) => i.id)])).toEqual([['2026', 612, ['p', 'k']], ['2025', 320, ['o']]]);
  });
  test('z tankowaniami: osobna suma paliwa', () => {
    const book = serviceBook({ maintenance: maint, fuelLog: fuel }, { withFuel: true });
    expect(book[0].items.map((i) => i.id)).toEqual(['f', 'p', 'k']);
    expect(book[0].fuel).toBe(132);
    expect(book[0].items[0].lines).toEqual(['45 l · 2,93 zł/l']);
  });
  test('szczegóły wpisów', () => {
    expect(maintLines(maint[0]).map((x) => x.replace(/\u00a0/g, ' '))).toEqual(['5W-40', '+ filtr oleju, filtr kabinowy', 'co 10 000 km lub 24 mies.']);
    expect(maintLines(maint[1])).toEqual(['Auto-Serwis Kowalski', 'przód']);
    expect(maintLines(maint[2])).toEqual(['ważny do 05.03.2027']);
  });
});
