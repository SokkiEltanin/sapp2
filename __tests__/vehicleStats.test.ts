import { vehicleStats, unlinkedFuelExpenses } from '@/utils/vehicleMatch';
import type { Expense } from '@/types/finances';
import type { Vehicle, FuelLog } from '@/types/vehicles';

// 2026-11-12, CLAUDE.md zasada 10 — ekran Pojazdy pokazuje liczby, nie config.
const e = (o: Partial<Expense>): Expense => ({
  id: `e${Math.random()}`, type: 'expense', amount: 0, date: '2026-11-01', note: '', tags: [],
  source: 'manual', createdAt: '', updatedAt: '', ...o,
});
const fill = (o: Partial<FuelLog>): FuelLog => ({ id: `f${Math.random()}`, date: '2026-10-01', odometerKm: 0, fuelType: 'lpg', liters: 0, amount: 0, ...o });
const car = (o: Partial<Vehicle>): Vehicle => ({
  id: 'a3', name: 'Audi', kind: 'car', tag: 'auto', color: '#fff', fuelTypes: ['benzyna', 'lpg'],
  maintenance: [], fuelLog: [], odometerLog: [], createdAt: 0, updatedAt: 0, ...o,
});

describe('vehicleStats', () => {
  const v = car({
    fuelLog: [
      fill({ id: 'f1', date: '2026-10-01', odometerKm: 100000, liters: 40, amount: 120 }),
      fill({ id: 'f2', date: '2026-10-20', odometerKm: 100400, liters: 40, amount: 124 }), // 10 l/100
      fill({ id: 'f3', date: '2026-11-05', odometerKm: 100900, liters: 50, amount: 150 }), // 10 l/100
    ],
  });
  const now = new Date(2026, 10, 12);
  const st = vehicleStats(v, [], 'a3', now);

  test('przebieg, km w tym miesiącu, km/mies.', () => {
    expect(st.odometer).toBe(100900);
    expect(st.kmThisMonth).toBe(500); // 100400 (przed 1.11) → 100900
    expect(st.kmPerMonth).toBeGreaterThan(600); // 900 km / 35 dni × 30,44 ≈ 783
    expect(st.kmPerMonth).toBeLessThan(900);
  });

  test('spalanie i cena litra głównego paliwa', () => {
    expect(st.mainFuel).toBe('lpg');
    expect(st.consumption).toBeCloseTo(10);
    expect(st.avgPricePerLiter).toBeCloseTo((120 + 124 + 150) / 130);
    expect(st.fuelPer100km).toBeCloseTo(10 * ((120 + 124 + 150) / 130));
  });

  test('spalanie w tym miesiącu: tylko odcinki zakończone tankowaniem w listopadzie', () => {
    expect(st.consumptionThisMonth).toBeCloseTo(10); // f3: 50 l / 500 km
    const v2 = car({ fuelLog: [...v.fuelLog, fill({ id: 'f4', date: '2026-11-10', odometerKm: 101400, liters: 40, amount: 120 })] });
    expect(vehicleStats(v2, [], 'a3', now).consumptionThisMonth).toBeCloseTo((50 + 40) / 1000 * 100);
    expect(vehicleStats(v, [], 'a3', new Date(2026, 11, 3)).consumptionThisMonth).toBeNull(); // grudzień: brak tankowań
  });

  test('spalanie miesiąc po miesiącu: od najnowszego, za krótki miesiąc bez liczby', () => {
    const v3 = car({ fuelLog: [...v.fuelLog,
      fill({ id: 'd', date: '2026-11-20', odometerKm: 101100, liters: 5, amount: 15, partial: true }), // dolewka do grudnia
      fill({ id: 'f4', date: '2026-12-02', odometerKm: 101400, liters: 40, amount: 120 }),             // 45 l / 500 km
      fill({ id: 'f5', date: '2027-01-02', odometerKm: 101450, liters: 5, amount: 15 }),               // tylko 50 km
    ] });
    const m = vehicleStats(v3, [], 'a3', new Date(2027, 0, 5));
    expect(m.consumptionMonths.map((x) => x.ym)).toEqual(['2027-01', '2026-12', '2026-11', '2026-10']);
    expect(m.consumptionMonths[0].value).toBeNull();
    expect(m.consumptionThisMonth).toBeNull();
    expect(m.consumptionMonths[1].value).toBeCloseTo(9);
    expect(m.consumptionMonths[1].km).toBe(500);
    // 3 miesiące w styczniu = listopad, grudzień, styczeń (przez przełom roku), bez października
    expect(m.consumptionQuarter).toBeCloseTo((50 + 45 + 5) / (500 + 500 + 50) * 100);
  });

  test('wiersze tankowań: najnowsze pierwsze, odcinkowe spalanie', () => {
    expect(st.fills.map((f) => f.id)).toEqual(['f3', 'f2', 'f1']);
    expect(st.fills[0].kmSincePrev).toBe(500);
    expect(st.fills[0].consumption).toBeCloseTo(10);
    expect(st.fills[2].consumption).toBeNull();
    expect(st.lastFillDaysAgo).toBe(7);
  });

  test('brak danych → null-e, bez wyjątków', () => {
    const empty = vehicleStats(car({}), [], 'a3', now);
    expect(empty.odometer).toBeNull();
    expect(empty.consumption).toBeNull();
    expect(empty.kmPerMonth).toBeNull();
    expect(empty.fills).toEqual([]);
  });
});

describe('unlinkedFuelExpenses', () => {
  const now = new Date(2026, 10, 12);
  test('paliwo głównego auta bez wpisu tankowania → do uzupełnienia; podpięte i nie-paliwo pomijane', () => {
    const orlen = e({ id: 'o', storeName: 'ORLEN STACJA 123', amount: 200, date: '2026-11-10T08:00:00' });
    const linked = e({ id: 'l', storeName: 'Shell', amount: 150, date: '2026-11-02' });
    const myjnia = e({ id: 'm', storeName: 'Myjnia', amount: 30, date: '2026-11-03', tags: ['auto'] });
    const v = car({ fuelLog: [fill({ expenseId: 'l' })] });
    expect(unlinkedFuelExpenses(v, [orlen, linked, myjnia], 'a3', 90, now).map((x) => x.id)).toEqual(['o']);
  });
});

// Prognoza na rok i tankowania nie do pełna (2026-12-30, user: „grudzień × 12 to za mała próbka”).
describe('odcinki poza średnią i prognoza na rok', () => {
  const { oddSegments, vehicleYearForecast, FUEL_SEASON } = require('@/utils/vehicleMatch');
  const fill = (id: string, date: string, odometerKm: number, liters: number, extra = {}) => ({ id, date, odometerKm, liters, amount: liters * 6, fuelType: 'benzyna', ...extra });
  const car = (fuelLog: any[], extra = {}): any => ({ id: 'v', kind: 'car', tag: 'auto', odometerLog: [], fuelLog, ...extra });
  const now = new Date('2026-12-30T12:00:00');

  it('17 l po 34 km nie podnosi średniej', () => {
    const v = car([fill('a', '2026-12-02', 1000, 17), fill('b', '2026-12-12', 1034, 17), fill('c', '2026-12-27', 1334, 24), fill('d', '2026-12-30', 1734, 28)]);
    const st = vehicleStats(v, [], undefined, now);
    expect([...oddSegments(v, 'benzyna')]).toEqual(['b']);
    expect(st.consumption).toBeCloseTo((52 / 700) * 100, 5);
    expect(st.consumptionThisMonth).toBeCloseTo(st.consumption!, 5);
    expect(st.fills.find((f) => f.id === 'b')).toMatchObject({ odd: true, consumption: null });
  });

  it('niezaznaczona dolewka i pełne po niej zostają razem', () => {
    const v = car([fill('a', '2026-10-01', 0, 40), fill('b', '2026-10-10', 500, 35), fill('c', '2026-10-20', 1000, 35), fill('d', '2026-10-25', 1500, 10), fill('e', '2026-10-30', 1700, 39)]);
    expect(oddSegments(v, 'benzyna').size).toBe(0);
    expect(vehicleStats(v, [], undefined, now).consumption).toBeCloseTo(7, 5);
  });

  it('pytanie „do pełna czy dolewka”: za dużo → poprzednie, za mało → to, zwykłe → bez pytania', () => {
    const { fillDoubt } = require('@/utils/vehicleMatch');
    const a = fill('a', '2026-12-02', 1000, 17), b = fill('b', '2026-12-12', 1034, 17);
    expect(fillDoubt(car([a, b]), 'b')).toMatchObject({ kind: 'prev', prev: { id: 'a' }, cons: 50 });
    expect(fillDoubt(car([a, fill('c', '2026-12-12', 1500, 6)]), 'c')).toMatchObject({ kind: 'this', prev: { id: 'a' } });
    expect(fillDoubt(car([a, fill('c', '2026-12-12', 1300, 21)]), 'c')).toBeNull();
    expect(fillDoubt(car([{ ...a, partial: true }, b]), 'b')).toBeNull();
    expect(fillDoubt(car([a, b]), 'a')).toBeNull();
  });

  it('zwykła różnica miasto i trasa nie wypada', () => {
    const v = car([fill('a', '2026-10-01', 0, 40), fill('b', '2026-10-10', 400, 36), fill('c', '2026-10-20', 1000, 36), fill('d', '2026-10-30', 1400, 38)]);
    expect(oddSegments(v, 'benzyna').size).toBe(0);
  });

  it('paliwo z poprawką na zimę, olej raz w roku, akumulator wcale', () => {
    const v = car([fill('a', '2026-12-01', 1000, 30), fill('b', '2026-12-31', 1600, 48)], {
      maintenance: [
        { id: 'o', label: 'Wymiana oleju', kind: 'olej', date: '2026-12-10', cost: 200, intervalMonths: 12, intervalKm: 10000 },
        { id: 'k', label: 'Akumulator', date: '2026-12-05', cost: 390 },
        { id: 'oc', label: 'OC', kind: 'oc', date: '2026-12-05' },
      ],
    });
    const f = vehicleYearForecast(v, vehicleStats(v, [], undefined, now));
    expect(f.kmYear).toBeCloseTo(7300, 3);
    expect(f.consumption).toBeCloseTo(8 / 1.05, 5);
    expect(f.service).toBeCloseTo(200, 5);
    expect(f.noCost).toEqual(['OC']);
    expect(f.total).toBeCloseTo(73 * (8 / 1.05) * 6 + 200, 3);
  });

  it('bez czterech tygodni licznika nie zgaduje, a pory roku się równoważą', () => {
    const v = car([fill('a', '2026-12-10', 1000, 30), fill('b', '2026-12-30', 1600, 48)]);
    expect(vehicleYearForecast(v, vehicleStats(v, [], undefined, now))).toBeNull();
    expect(FUEL_SEASON.reduce((a: number, b: number) => a + b, 0) / 12).toBeCloseTo(1, 2);
  });
});
