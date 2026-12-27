import {
  looksLikeFuel, expenseMatchesVehicle, mainCarId, summarizeVehicle, vehicleMatchReason, attachPatch, detachPatch,
  maintenanceDueMonths, maintenanceDueLabel, maintenancePresets, costPerKm,
  vehicleYearSummary, currentOdometer, avgFuelConsumption, fuelSegments,
} from '@/utils/vehicleMatch';
import type { Expense } from '@/types/finances';
import type { Vehicle, VehicleMaintenance, OdometerReading, FuelLog } from '@/types/vehicles';

// Port z sapp (__tests__/vehicleMatch.test.ts), fixture'y dopasowane do sapp2's
// `Expense` (bez `category`/`currency`) i `Vehicle` (bez `vehicleId` na Expense —
// dopasowanie WYŁĄCZNIE przez tag, patrz src/types/vehicles.ts). `currentOdometer`/
// `avgFuelConsumption` NOWE (nie ma odpowiednika w sapp — patrz komentarz w
// src/utils/vehicleMatch.ts).

const e = (o: Partial<Expense>): Expense => ({
  id: 'x', type: 'expense', amount: 0, tags: [], note: '',
  date: '2026-08-04', source: 'manual', createdAt: '', updatedAt: '', ...o,
});
const v = (o: Partial<Vehicle>): Vehicle => ({
  id: 'v1', name: 'Auto', kind: 'car', tag: '', color: '#fff',
  maintenance: [], fuelLog: [], odometerLog: [], createdAt: 0, updatedAt: 0, ...o,
});

describe('vehicleMatch — looksLikeFuel', () => {
  test('rozpoznaje po tagu (case-insensitive)', () => {
    expect(looksLikeFuel(e({ tags: ['Paliwo'] }))).toBe(true);
  });
  test('rozpoznaje stację paliw po nazwie sklepu/notatce', () => {
    expect(looksLikeFuel(e({ storeName: 'Orlen Rzeszów', amount: 200 }))).toBe(true);
    expect(looksLikeFuel(e({ note: 'tankowanie przed trasą' }))).toBe(true);
  });
  test('zwykły wydatek transportowy (np. bilet MPK) to NIE paliwo', () => {
    expect(looksLikeFuel(e({ storeName: 'MPK Rzeszów', note: 'bilet miesięczny' }))).toBe(false);
  });
  test('"bp" jako CAŁE słowo trafia, ale nie jako fragment innego słowa', () => {
    expect(looksLikeFuel(e({ storeName: 'BP Stacja', amount: 200 }))).toBe(true);
    expect(looksLikeFuel(e({ storeName: 'Sklep' }))).toBe(false);
  });
});

describe('vehicleMatch — expenseMatchesVehicle', () => {
  test('przychód (income) nigdy nie pasuje, nawet z pasującym tagiem', () => {
    const car = v({ tag: 'auto' });
    expect(expenseMatchesVehicle(e({ type: 'income', tags: ['auto'] }), car)).toBe(false);
  });
  test('dopasowanie po tagu wydatku', () => {
    const bike = v({ id: 'v1', kind: 'bike', tag: 'rower' });
    expect(expenseMatchesVehicle(e({ tags: ['rower'] }), bike)).toBe(true);
  });
  test('dopasowanie po prefiksie #tag lub [T] w notatce', () => {
    const bike = v({ id: 'v1', kind: 'bike', tag: 'rower' });
    expect(expenseMatchesVehicle(e({ note: 'nowe opony #rower' }), bike)).toBe(true);
    expect(expenseMatchesVehicle(e({ note: '[R] łańcuch' }), bike)).toBe(true);
  });
  test('paliwo pasuje TYLKO do wyznaczonego głównego samochodu, nie do innych aut', () => {
    const mainCar = v({ id: 'main', kind: 'car', tag: '' });
    const otherCar = v({ id: 'other', kind: 'car', tag: '' });
    const fuelExp = e({ storeName: 'Orlen', amount: 200 });
    expect(expenseMatchesVehicle(fuelExp, mainCar, 'main')).toBe(true);
    expect(expenseMatchesVehicle(fuelExp, otherCar, 'main')).toBe(false);
  });
  test('paliwo NIE pasuje do roweru nawet jeśli byłby "głównym" (musi być kind=car)', () => {
    const bike = v({ id: 'main', kind: 'bike', tag: '' });
    expect(expenseMatchesVehicle(e({ storeName: 'Orlen' }), bike, 'main')).toBe(false);
  });
  test('bez tagu i bez dopasowania paliwa → false', () => {
    const car = v({ id: 'v1', tag: '' });
    expect(expenseMatchesVehicle(e({ storeName: 'Zupełnie inny sklep' }), car)).toBe(false);
  });
});

describe('vehicleMatch — mainCarId', () => {
  test('samochód oflagowany isMainCar wygrywa', () => {
    const vehicles = [v({ id: 'a', kind: 'car' }), v({ id: 'b', kind: 'car', isMainCar: true })];
    expect(mainCarId(vehicles)).toBe('b');
  });
  test('brak flagi, ale DOKŁADNIE jeden samochód → ten jest głównym', () => {
    const vehicles = [v({ id: 'a', kind: 'car' }), v({ id: 'bike1', kind: 'bike' })];
    expect(mainCarId(vehicles)).toBe('a');
  });
  test('kilka aut bez flagi → niejednoznaczne, undefined', () => {
    const vehicles = [v({ id: 'a', kind: 'car' }), v({ id: 'b', kind: 'car' })];
    expect(mainCarId(vehicles)).toBeUndefined();
  });
  test('brak żadnego auta → undefined', () => {
    expect(mainCarId([v({ id: 'a', kind: 'bike' })])).toBeUndefined();
  });
});

describe('vehicleMatch — summarizeVehicle', () => {
  test('sumuje paliwo/inne osobno, liczy tylko pasujące wydatki, sortuje najnowsze pierwsze', () => {
    const car = v({ id: 'v1', tag: 'auto' });
    const exps = [
      e({ id: '1', tags: ['auto'], amount: 100, storeName: 'Orlen', date: '2026-01-01' }),
      e({ id: '2', tags: ['auto'], amount: 50, storeName: 'Warsztat', date: '2026-03-01' }),
      e({ id: '3', tags: ['inny'], amount: 999, date: '2026-02-01' }),
    ];
    const s = summarizeVehicle(car, exps);
    expect(s.count).toBe(2);
    expect(s.total).toBe(150);
    expect(s.fuel).toBe(100);
    expect(s.other).toBe(50);
    expect(s.expenses.map((x) => x.id)).toEqual(['2', '1']);
  });
});

describe('vehicleMatch — maintenanceDueMonths', () => {
  const m = (o: Partial<VehicleMaintenance>): VehicleMaintenance => ({ id: 'm1', label: 'Serwis', date: '2026-01-01', ...o });

  test('brak interwału → null', () => {
    expect(maintenanceDueMonths(m({ intervalMonths: undefined }))).toBeNull();
  });
  test('termin dziś + 1 miesiąc interwału → ok. +1 miesiąc do terminu (dodatnie)', () => {
    const now = new Date(2026, 0, 1);
    const result = maintenanceDueMonths(m({ date: '2026-01-01', intervalMonths: 1 }), now);
    expect(result).toBeGreaterThan(0.8);
    expect(result).toBeLessThan(1.2);
  });
  test('serwis 2 miesiące temu + interwał 1 miesiąc → przeterminowane ok. -1 miesiąc', () => {
    const now = new Date(2026, 2, 1);
    const result = maintenanceDueMonths(m({ date: '2026-01-01', intervalMonths: 1 }), now);
    expect(result).toBeLessThan(-0.8);
    expect(result).toBeGreaterThan(-1.2);
  });
  test('31.01 + 1 mies. interwału, "dziś" = 1.03 → przeterminowane (przycięty termin 28.02), NIE przewinięty 3.03', () => {
    const now = new Date(2026, 2, 1, 12);
    const result = maintenanceDueMonths(m({ date: '2026-01-31', intervalMonths: 1 }), now);
    expect(result).toBeLessThan(0);
  });
});

describe('vehicleMatch — maintenanceDueLabel', () => {
  test('przeterminowane (due <= 0) → "zaległe"', () => {
    expect(maintenanceDueLabel(0)).toBe('zaległe');
    expect(maintenanceDueLabel(-0.5)).toBe('zaległe');
  });
  test('due < 1 miesiąc → dni, NIE "za ~0 mies."', () => {
    expect(maintenanceDueLabel(0.2)).toBe('za 6 dni');
    expect(maintenanceDueLabel(0.03)).toBe('za 1 dzień');
  });
  test('due >= 1 miesiąc → miesiące jak dotychczas', () => {
    expect(maintenanceDueLabel(1)).toBe('za ~1 mies.');
    expect(maintenanceDueLabel(11.4)).toBe('za ~11 mies.');
  });
});

describe('vehicleMatch — maintenancePresets', () => {
  test('rower ma presety specyficzne dla roweru (smarowanie łańcucha)', () => {
    expect(maintenancePresets('bike').map((p) => p.label)).toContain('Smarowanie łańcucha');
  });
  test('samochód ma presety specyficzne dla auta (klocki hamulcowe)', () => {
    expect(maintenancePresets('car').map((p) => p.label)).toContain('Klocki hamulcowe');
  });
  test('inny rodzaj pojazdu dostaje generyczny fallback', () => {
    expect(maintenancePresets('other').map((p) => p.label)).toContain('Serwis');
  });
});

describe('vehicleMatch — costPerKm', () => {
  const odo = (o: Partial<OdometerReading>): OdometerReading => ({ id: 'o', date: '2026-08-01', km: 0, ...o });

  test('< 2 odczyty → null', () => {
    expect(costPerKm(v({}), [])).toBeNull();
    expect(costPerKm(v({ odometerLog: [odo({ km: 100 })] }), [])).toBeNull();
  });
  test('licznik się nie zmienił albo spadł → null, nie ujemny/NaN koszt', () => {
    const car = v({ odometerLog: [odo({ date: '2026-08-01', km: 500 }), odo({ date: '2026-08-15', km: 500 })] });
    expect(costPerKm(car, [])).toBeNull();
    const backwards = v({ odometerLog: [odo({ date: '2026-08-01', km: 500 }), odo({ date: '2026-08-15', km: 480 })] });
    expect(costPerKm(backwards, [])).toBeNull();
  });
  test('liczy z PIERWSZEGO i OSTATNIEGO odczytu (nieposortowane), łącząc odometerLog+fuelLog', () => {
    const car = v({
      tag: 'auto',
      odometerLog: [odo({ id: 'a', date: '2026-08-20', km: 13500 }), odo({ id: 'b', date: '2026-08-01', km: 12000 })],
    });
    const expenses = [
      e({ date: '2026-08-01', amount: 150, tags: ['auto'] }),
      e({ date: '2026-08-05', amount: 600, tags: ['auto'] }),
      e({ date: '2026-08-25', amount: 999, tags: ['auto'] }),
    ];
    const r = costPerKm(car, expenses);
    expect(r).not.toBeNull();
    expect(r!.kmDelta).toBe(1500);
    expect(r!.spendDelta).toBe(750);
    expect(r!.value).toBeCloseTo(0.5);
  });
  test('sumuje paliwo I części (te same zasady dopasowania co summarizeVehicle)', () => {
    const bike = v({ kind: 'bike', tag: 'rower', odometerLog: [odo({ date: '2026-08-01', km: 1 }), odo({ date: '2026-08-31', km: 1001 })] });
    const expenses = [e({ date: '2026-08-01', amount: 40, tags: ['rower'] }), e({ date: '2026-08-20', amount: 60, tags: ['rower'] })];
    const r = costPerKm(bike, expenses);
    expect(r!.spendDelta).toBe(100);
    expect(r!.value).toBeCloseTo(0.1);
  });
  test('regresja 2026-12-03: 31 km między odczytami + duża naprawa → null, nie 26 tys. zł/100 km', () => {
    const car = v({
      tag: 'auto',
      odometerLog: [odo({ date: '2026-11-27', km: 278036 })],
      fuelLog: [{ id: 'f', date: '2026-12-02', odometerKm: 278067, liters: 40, amount: 240, fuelType: 'benzyna' } as FuelLog],
    });
    const expenses = [e({ date: '2026-11-28', amount: 7930, tags: ['auto'] }), e({ date: '2026-12-02', amount: 240, tags: ['auto'] })];
    expect(costPerKm(car, expenses)).toBeNull();
  });
  test('okno od pierwszego śledzonego wydatku; liczy też odczyty z wpisów serwisu', () => {
    const car = v({
      tag: 'auto',
      maintenance: [
        { id: 'm0', label: 'Rozrząd', date: '2022-02-28', odometerKm: 202150 } as VehicleMaintenance,
        { id: 'm1', label: 'Przegląd', date: '2026-05-20', odometerKm: 275179 } as VehicleMaintenance,
      ],
      odometerLog: [odo({ date: '2026-11-27', km: 278036 })],
    });
    // Wydatki śledzone dopiero od 2026 → okno 20.05 → 27.11, nie od 2022 (bo tam zero kosztów = zaniżony wynik).
    const expenses = [e({ date: '2026-03-01', amount: 100, tags: ['auto'] }), e({ date: '2026-06-01', amount: 2857, tags: ['auto'] })];
    const r = costPerKm(car, expenses);
    expect(r!.fromDate).toBe('2026-05-20');
    expect(r!.kmDelta).toBe(278036 - 275179);
    expect(r!.spendDelta).toBe(2857);
  });
  test('bez wydatków auta → null', () => {
    const car = v({ tag: 'auto', odometerLog: [odo({ date: '2026-01-01', km: 1000 }), odo({ date: '2026-06-01', km: 9000 })] });
    expect(costPerKm(car, [])).toBeNull();
  });
});

describe('vehicleMatch — vehicleYearSummary', () => {
  const NOW = new Date(2026, 8, 29);

  test('sumuje ostatnie 12 miesięcy, dzieli na paliwo/inne, bez danych sprzed roku → prevTotal null', () => {
    const car = v({ tag: 'auto' });
    const expenses = [
      e({ date: '2026-06-01', amount: 200, tags: ['auto'], storeName: 'Orlen' }),
      e({ date: '2026-03-01', amount: 300, tags: ['auto'] }),
      e({ date: '2023-01-01', amount: 999, tags: ['auto'] }),
    ];
    const r = vehicleYearSummary(car, expenses, undefined, NOW);
    expect(r.total).toBe(500);
    expect(r.fuel).toBe(200);
    expect(r.other).toBe(300);
    expect(r.count).toBe(2);
    expect(r.prevTotal).toBeNull();
    expect(r.deltaPct).toBeNull();
  });
  test('liczy % zmiany względem poprzednich 12 miesięcy, gdy jest historia', () => {
    const car = v({ tag: 'auto' });
    const expenses = [e({ date: '2026-06-01', amount: 600, tags: ['auto'] }), e({ date: '2025-06-01', amount: 400, tags: ['auto'] })];
    const old = e({ date: '2024-01-01', amount: 100, tags: ['auto'] });
    const r = vehicleYearSummary(car, [...expenses, old], undefined, NOW);
    expect(r.total).toBe(600);
    expect(r.prevTotal).toBe(400);
    expect(r.deltaPct).toBe(50);
    expect(vehicleYearSummary(car, expenses, undefined, NOW).deltaPct).toBeNull(); // poprzedni rok zapisany tylko w części
  });
  test('wydatki innego pojazdu / przychody nie wliczają się', () => {
    const car = v({ id: 'v1', tag: 'auto' });
    const expenses = [e({ date: '2026-06-01', amount: 100, tags: ['rower'] }), e({ date: '2026-06-01', amount: 50, type: 'income', tags: ['auto'] })];
    const r = vehicleYearSummary(car, expenses, undefined, NOW);
    expect(r.total).toBe(0);
  });
});

// NOWE (nie ma odpowiednika w sapp) — currentOdometer/avgFuelConsumption korzystają
// z bogatszego FuelLog (przebieg+litry RAZEM), patrz src/types/vehicles.ts.
describe('vehicleMatch — currentOdometer', () => {
  test('bierze MAX km ze wszystkich odczytów (odometerLog + fuelLog), nie ostatni chronologicznie', () => {
    const car = v({
      odometerLog: [{ id: 'o1', date: '2026-08-01', km: 10000 }],
      fuelLog: [{ id: 'f1', date: '2026-08-10', odometerKm: 10500, fuelType: 'benzyna', liters: 40, amount: 200 } as FuelLog],
    });
    expect(currentOdometer(car)).toBe(10500);
  });
  test('brak jakichkolwiek odczytów → null', () => {
    expect(currentOdometer(v({}))).toBeNull();
  });
});

describe('vehicleMatch — avgFuelConsumption', () => {
  test('< 2 tankowania (danego typu) → null', () => {
    const car = v({ fuelLog: [{ id: 'f1', date: '2026-08-01', odometerKm: 1000, fuelType: 'benzyna', liters: 40, amount: 200 } as FuelLog] });
    expect(avgFuelConsumption(car)).toBeNull();
  });
  test('liczy L/100km między kolejnymi tankowaniami wg przebiegu (nie daty dodania)', () => {
    const car = v({
      fuelLog: [
        { id: 'f2', date: '2026-08-20', odometerKm: 1500, fuelType: 'benzyna', liters: 35, amount: 180 } as FuelLog,
        { id: 'f1', date: '2026-08-01', odometerKm: 1000, fuelType: 'benzyna', liters: 40, amount: 200 } as FuelLog,
      ],
    });
    // 500km przejechane między tankowaniami, drugie tankowanie wlało 35l → 7 L/100km
    expect(avgFuelConsumption(car)).toBeCloseTo(7);
  });
  test('filtruje po typie paliwa gdy pojazd tankuje dwa (np. LPG+benzyna)', () => {
    const car = v({
      fuelLog: [
        { id: 'b1', date: '2026-08-01', odometerKm: 1000, fuelType: 'benzyna', liters: 10, amount: 60 } as FuelLog,
        { id: 'l1', date: '2026-08-05', odometerKm: 1100, fuelType: 'lpg', liters: 8, amount: 30 } as FuelLog,
        { id: 'l2', date: '2026-08-10', odometerKm: 1300, fuelType: 'lpg', liters: 18, amount: 64 } as FuelLog,
      ],
    });
    expect(avgFuelConsumption(car, 'lpg')).toBeCloseTo(9); // 200km, 18l LPG
  });
  test('za krótki odcinek albo nierealny wynik → brak spalania (2026-12-12: 17 l po 34 km = 50 l/100)', () => {
    const short = v({ fuelLog: [
      { id: 'a', date: '2026-12-02', odometerKm: 278067, fuelType: 'benzyna', liters: 17, amount: 99 } as FuelLog,
      { id: 'b', date: '2026-12-12', odometerKm: 278101, fuelType: 'benzyna', liters: 17.2, amount: 100 } as FuelLog,
    ] });
    expect(avgFuelConsumption(short)).toBeNull();
    const odd = v({ fuelLog: [
      { id: 'a', date: '2026-12-02', odometerKm: 1000, fuelType: 'benzyna', liters: 40, amount: 240 } as FuelLog,
      { id: 'b', date: '2026-12-12', odometerKm: 1200, fuelType: 'benzyna', liters: 80, amount: 480 } as FuelLog,
    ] });
    expect(avgFuelConsumption(odd)).toBeNull(); // 40 l/100
  });
});

// 2026-11-14 — batonik na stacji to nie tankowanie.
describe('vehicleMatch — looksLikeFuel: zakupy na stacji', () => {
  const st = (o: any) => ({ tags: [], note: '', storeName: 'ORLEN Stacja nr 123', ...o });
  test('sama stacja: od 30 zł paliwo, poniżej nie', () => {
    expect(looksLikeFuel(st({ amount: 250 }))).toBe(true);
    expect(looksLikeFuel(st({ amount: 6.99 }))).toBe(false);
  });
  test('paragon z pozycjami decyduje', () => {
    expect(looksLikeFuel(st({ amount: 45, receiptItems: [{ name: 'Hot dog' }, { name: 'Kawa duża' }] }))).toBe(false);
    expect(looksLikeFuel(st({ amount: 45, receiptItems: [{ name: 'PB95 DYSTR 3' }] }))).toBe(true);
    expect(looksLikeFuel(st({ amount: 200, receiptItems: [{ name: 'ON EFECTA' }, { name: 'Baton' }] }))).toBe(true);
  });
  test('"To nie paliwo" zawsze wygrywa; słowo "tankowanie" zawsze paliwo', () => {
    expect(looksLikeFuel(st({ amount: 250, notFuel: true }))).toBe(false);
    expect(looksLikeFuel({ tags: [], note: 'tankowanie', storeName: '', amount: 20 } as any)).toBe(true);
  });
});

describe('vehicleMatch — ręczne przypięcie / odpięcie', () => {
  const car = { id: 'audi', kind: 'car' as const, tag: '' };
  const bike = { id: 'rower', kind: 'bike' as const, tag: 'rower' };
  test('przypięty wydatek liczy się tylko do swojego pojazdu', () => {
    const x = e({ storeName: 'Myjnia', ...attachPatch({}, 'audi') });
    expect(expenseMatchesVehicle(x, car)).toBe(true);
    expect(vehicleMatchReason(x, car)).toBe('manual');
    expect(expenseMatchesVehicle({ ...x, tags: ['rower'] }, bike)).toBe(false);
  });
  test('odpięty nie liczy się mimo tagu albo automatyki paliwa', () => {
    const fuel = e({ storeName: 'Orlen', amount: 200 });
    expect(vehicleMatchReason(fuel, car, 'audi')).toBe('fuel');
    expect(expenseMatchesVehicle({ ...fuel, ...detachPatch(fuel, 'audi') }, car, 'audi')).toBe(false);
    const tagged = e({ tags: ['rower'] });
    expect(vehicleMatchReason(tagged, bike)).toBe('tag');
    expect(expenseMatchesVehicle({ ...tagged, ...detachPatch(tagged, 'rower') }, bike)).toBe(false);
  });
  test('ponowne przypięcie zdejmuje odpięcie', () => {
    const off = e({ storeName: 'Orlen', amount: 200, vehicleOff: ['audi'] });
    expect(expenseMatchesVehicle({ ...off, ...attachPatch(off, 'audi') }, car, 'audi')).toBe(true);
  });
});

describe('vehicleMatch — fuelSegments (od pełnego do pełnego, 2026-12-03)', () => {
  const f = (id: string, km: number, liters: number, partial?: boolean, fuelType: FuelLog['fuelType'] = 'benzyna'): FuelLog =>
    ({ id, date: '2026-12-01', odometerKm: km, liters, amount: liters * 6, fuelType, ...(partial ? { partial: true } : {}) });

  test('pierwsze do pełna = tylko punkt startu', () => {
    expect(fuelSegments(v({ fuelLog: [f('a', 1000, 40)] })).size).toBe(0);
    expect(avgFuelConsumption(v({ fuelLog: [f('a', 1000, 40)] }))).toBeNull();
  });
  test('dolewki doliczane do następnego pełnego, km od poprzedniego pełnego', () => {
    const car = v({ fuelLog: [f('a', 1000, 40), f('b', 1200, 10, true), f('c', 1500, 20)] });
    const seg = fuelSegments(car).get('c')!;
    expect(seg).toEqual({ liters: 30, km: 500, fills: 2 });
    expect(fuelSegments(car).has('b')).toBe(false);
    expect(avgFuelConsumption(car)).toBeCloseTo(6);
  });
  test('przypadek usera: pół baku + 17,1 l jako dolewka → start dopiero od pierwszego pełnego', () => {
    const car = v({ fuelLog: [f('a', 278067, 17.1, true), f('b', 278400, 30), f('c', 278900, 32)] });
    const segs = fuelSegments(car);
    expect(segs.has('b')).toBe(false); // dolewka przed pierwszym pełnym nie ma punktu startu
    expect(segs.get('c')).toEqual({ liters: 32, km: 500, fills: 1 });
    expect(avgFuelConsumption(car)).toBeCloseTo(6.4);
  });
  test('stare wpisy bez pola = do pełna (jak dotąd), paliwa liczone osobno', () => {
    const car = v({ fuelLog: [f('a', 1000, 40), f('l1', 1100, 30, false, 'lpg'), f('b', 1400, 28), f('l2', 1500, 35, false, 'lpg')] });
    expect(avgFuelConsumption(car, 'benzyna')).toBeCloseTo(7);
    expect(avgFuelConsumption(car, 'lpg')).toBeCloseTo(8.75);
  });
});
