import {
  maintKindOf, maintenanceDue, vehicleDeadlines, deadlineText, urgentDeadline, renewMaintenance, toneOf, oilPartOptions, lastPartDate,
} from '@/utils/vehicleDeadlines';
import type { VehicleMaintenance } from '@/types/vehicles';

const NOW = new Date(2026, 10, 29, 10, 0);
const fl = (date: string, km: number) => ({ id: date, date, odometerKm: km, fuelType: 'lpg' as const, liters: 40, amount: 120 });

describe('rozpoznanie rodzaju', () => {
  test('kind albo nazwa', () => {
    expect(maintKindOf({ label: 'cokolwiek', kind: 'oc' })).toBe('oc');
    expect(maintKindOf({ label: 'Przegląd techniczny' })).toBe('przeglad');
    expect(maintKindOf({ label: 'Wymiana oleju' })).toBe('olej');
    expect(maintKindOf({ label: 'OC Warta' })).toBe('oc');
    expect(maintKindOf({ label: 'Klocki hamulcowe' })).toBeNull();
  });
});

describe('termin wpisu', () => {
  const ctx = { odometer: 187000, kmPerMonth: 1000 };
  test('jawne "do kiedy" wygrywa z interwałem', () => {
    const d = maintenanceDue({ date: '2026-03-02', dueDate: '2027-03-02', intervalMonths: 6 }, ctx, NOW);
    expect(d.dueDate).toBe('2027-03-02');
    expect(d.daysLeft).toBe(93);
    expect(toneOf(d)).toBe('ok');
  });
  test('olej: limit km bliżej niż 12 miesięcy → termin z km (szacowany)', () => {
    const d = maintenanceDue({ date: '2026-06-01', intervalMonths: 12, intervalKm: 15000, odometerKm: 173000 }, ctx, NOW);
    expect(d.kmLeft).toBe(1000);
    expect(d.byKm).toBe(true);
    expect(d.dueDate).toBe('2026-12-29'); // 1000 km przy 1000 km/mies.
    expect(toneOf(d)).toBe('soon');
  });
  test('olej: przekroczony limit km = po terminie', () => {
    const d = maintenanceDue({ date: '2026-06-01', intervalMonths: 12, intervalKm: 10000, odometerKm: 175000 }, ctx, NOW);
    expect(d.kmLeft).toBe(-2000);
    expect(toneOf(d)).toBe('late');
  });
});

describe('karty terminów', () => {
  const car = {
    maintenance: [
      { id: 'a', label: 'OC', kind: 'oc', date: '2025-12-11', dueDate: '2026-12-10' },
      { id: 'b', label: 'Wymiana oleju', date: '2026-05-01', intervalMonths: 12, intervalKm: 15000, odometerKm: 180000 },
    ] as VehicleMaintenance[],
    fuelLog: [fl('2026-05-01', 180000), fl('2026-11-25', 187000)],
    odometerLog: [],
  };
  test('3 karty, brakujące puste', () => {
    const list = vehicleDeadlines(car, NOW);
    expect(list.map((d) => [d.kind, d.tone, deadlineText(d)])).toEqual([
      ['przeglad', 'none', 'brak danych'],
      ['oc', 'soon', 'za 11 dni'],
      ['olej', 'ok', 'za ~5 mies.'],
    ]);
  });
  test('najpilniejszy na Dashboard', () => {
    expect(urgentDeadline(car, NOW)).toEqual({ kind: 'oc', text: 'OC za 11 dni', tone: 'soon' });
    expect(urgentDeadline({ maintenance: [] }, NOW)).toBeNull();
  });
});

describe('odnowienie', () => {
  test('OC: nowa polisa od dnia po końcu starej, na rok', () => {
    const next = renewMaintenance({ id: 'a', label: 'OC', kind: 'oc', date: '2025-12-11', dueDate: '2026-12-10' }, '2026-11-29', null);
    expect(next).toMatchObject({ kind: 'oc', date: '2026-12-11', dueDate: '2027-12-10' });
  });
  test('przegląd: od dziś na ten sam okres', () => {
    const next = renewMaintenance({ id: 'p', label: 'Przegląd techniczny', date: '2025-11-20', dueDate: '2026-11-20' }, '2026-11-29', null);
    expect(next).toMatchObject({ kind: 'przeglad', date: '2026-11-29', dueDate: '2027-11-29' });
  });
  test('olej: przebieg z licznika, te same interwały', () => {
    const next = renewMaintenance({ id: 'o', label: 'Wymiana oleju', date: '2025-11-20', intervalMonths: 12, intervalKm: 15000, odometerKm: 172000 }, '2026-11-29', 187400);
    expect(next).toEqual({ label: 'Wymiana oleju', kind: 'olej', date: '2026-11-29', intervalMonths: 12, intervalKm: 15000, odometerKm: 187400, parts: ['Filtr oleju'] });
  });
  test('olej: ten sam olej i filtr, z części zostaje tylko filtr oleju', () => {
    const next = renewMaintenance({ id: 'o', label: 'Wymiana oleju', kind: 'olej', date: '2025-11-20', intervalMonths: 12, intervalKm: 12500, odometerKm: 172000,
      oil: '5W-30', filter: 'OP 526/1', parts: ['Filtr oleju', 'Filtr kabinowy'] }, '2026-11-29', 187400);
    expect(next).toMatchObject({ oil: '5W-30', filter: 'OP 526/1', parts: ['Filtr oleju'], intervalKm: 12500 });
  });
  test('części do zaznaczenia: LPG tylko z LPG, własne z historii, data ostatniej', () => {
    const v = { fuelTypes: ['benzyna' as const], maintenance: [
      { id: 'a', label: 'Wymiana oleju', date: '2025-05-02', parts: ['Filtr powietrza', 'Pasek klinowy'] },
      { id: 'b', label: 'Wymiana oleju', date: '2026-05-02', parts: ['Filtr powietrza'] },
    ] };
    expect(oilPartOptions(v)).toEqual(['Filtr oleju', 'Filtr powietrza', 'Filtr kabinowy', 'Filtr paliwa', 'Świece', 'Pasek klinowy']);
    expect(oilPartOptions({ ...v, fuelTypes: ['benzyna', 'lpg'] })).toContain('Filtry LPG');
    expect(lastPartDate(v, 'Filtr powietrza')).toBe('2026-05-02');
    expect(lastPartDate(v, 'Filtr powietrza', 'b')).toBe('2025-05-02');
    expect(lastPartDate(v, 'Świece')).toBeNull();
  });
});

import { findLinkableExpense, linkedVehicleExpenseIds } from '@/utils/vehicleMatch';
import type { Expense } from '@/types/finances';

describe('bez dubli z bankiem', () => {
  const ex = (id: string, amount: number, date: string, extra: Partial<Expense> = {}): Expense =>
    ({ id, type: 'expense', amount, date, note: '', tags: [], source: 'bank-auto', createdAt: '', updatedAt: '', ...extra } as Expense);
  const bankFuel = ex('b1', 210, '2026-11-28T17:40:00', { storeName: 'ORLEN STACJA 123' });
  const other = ex('b2', 210, '2026-11-28T12:00:00', { storeName: 'MEDIA EXPERT' });
  test('tankowanie łączy się z płatnością ze stacji (ta sama kwota, ±1 dzień)', () => {
    expect(findLinkableExpense([other, bankFuel], { amount: 210, date: '2026-11-29', linked: new Set(), fuel: true })?.id).toBe('b1');
    expect(findLinkableExpense([bankFuel], { amount: 209.5, date: '2026-11-28', linked: new Set(), fuel: true })).toBeNull();
    expect(findLinkableExpense([bankFuel], { amount: 210, date: '2026-12-01', linked: new Set(), fuel: true })).toBeNull();
  });
  test('już podpięta płatność nie łączy się drugi raz', () => {
    const linked = linkedVehicleExpenseIds([{ fuelLog: [{ id: 'f', date: '', odometerKm: 1, fuelType: 'lpg', liters: 1, amount: 210, expenseId: 'b1' }], maintenance: [] }]);
    expect(findLinkableExpense([bankFuel], { amount: 210, date: '2026-11-28', linked, fuel: true })).toBeNull();
  });
  test('serwis: dowolna płatność o tej kwocie', () => {
    expect(findLinkableExpense([other], { amount: 210, date: '2026-11-28', linked: new Set() })?.id).toBe('b2');
  });
});

import { dedupeMaintenance } from '@/utils/vehicleDeadlines';

describe('zdublowane wpisy serwisu', () => {
  test('ten sam rodzaj i dzień = jeden wpis, najpełniejszy, z uzupełnionymi polami', () => {
    const list: VehicleMaintenance[] = [
      { id: 'a', label: 'Wymiana oleju', kind: 'olej', date: '2026-11-29', intervalMonths: 24 },
      { id: 'b', label: 'Wymiana oleju', kind: 'olej', date: '2026-11-29', intervalMonths: 24, parts: ['Filtr oleju', 'Filtr kabinowy'] },
      { id: 'c', label: 'Wymiana oleju', date: '2026-11-29T10:00:00', odometerKm: 278036 },
      { id: 'd', label: 'Wymiana oleju', kind: 'olej', date: '2025-09-29' },
      { id: 'e', label: 'Klocki hamulcowe', date: '2026-11-29' },
    ];
    const out = dedupeMaintenance(list);
    expect(out.map((m) => m.id)).toEqual(['b', 'd', 'e']);
    expect(out[0]).toMatchObject({ parts: ['Filtr oleju', 'Filtr kabinowy'], odometerKm: 278036, intervalMonths: 24 });
  });
  test('bez dubli — ta sama tablica', () => {
    const list: VehicleMaintenance[] = [{ id: 'a', label: 'OC', kind: 'oc', date: '2025-12-11' }, { id: 'b', label: 'OC', kind: 'oc', date: '2026-12-11' }];
    expect(dedupeMaintenance(list)).toBe(list);
  });
});

import { odometerReadings } from '@/utils/vehicleDeadlines';
import { currentOdometer, vehicleStats } from '@/utils/vehicleMatch';

describe('przebieg z wpisów serwisu (np. licznik przy przeglądzie)', () => {
  const v = {
    id: 'c', kind: 'car' as const, tag: 'c', odometerLog: [],
    fuelLog: [fl('2026-11-25', 278036)],
    maintenance: [{ id: 'p', label: 'Przegląd techniczny', kind: 'przeglad', date: '2025-11-25', dueDate: '2026-11-25', odometerKm: 266036 }] as VehicleMaintenance[],
  };
  test('odczyt z przeglądu jest w historii licznika i w km/miesiąc', () => {
    expect(odometerReadings(v).map((r) => r.km)).toEqual([266036, 278036]);
    expect(currentOdometer(v)).toBe(278036);
    expect(Math.round((vehicleStats(v, [], undefined, NOW).kmPerMonth ?? 0) / 10)).toBe(100); // 12 000 km / 365 dni ≈ 1000/mies.
  });
});

import { kmThisMonthInfo } from '@/utils/vehicleMatch';

describe('km w tym miesiącu', () => {
  const r = (date: string, km: number) => ({ date, km });
  const now = new Date(2026, 10, 29, 12);
  test('stary odczyt bazowy (przegląd sprzed pół roku) nie zalicza całej przerwy do tego miesiąca', () => {
    const info = kmThisMonthInfo([r('2026-05-20', 275179), r('2026-11-23', 278036)], now);
    expect(info.km).toBeNull();
    expect(info.note).toContain('sprzed');
  });
  test('świeży odczyt przed miesiącem — różnica', () => {
    expect(kmThisMonthInfo([r('2026-10-28', 277000), r('2026-11-23', 278036)], now).km).toBe(1036);
  });
  test('tylko odczyty z tego miesiąca, gdy bazowy za stary', () => {
    expect(kmThisMonthInfo([r('2026-05-20', 275179), r('2026-11-05', 277900), r('2026-11-23', 278036)], now).km).toBe(136);
  });
});

import { ownReadings } from '@/utils/vehicleDeadlines';
import { serviceBook } from '@/utils/serviceBook';

describe('Moje od (data zakupu)', () => {
  const car = {
    id: 'c', kind: 'car' as const, tag: 'c', odometerLog: [], ownedSince: '2026-11-20', ownedKm: 277900,
    fuelLog: [fl('2026-12-20', 279100)],
    maintenance: [
      { id: 'p', label: 'Przegląd techniczny', kind: 'przeglad', date: '2026-05-20', dueDate: '2027-05-20', odometerKm: 275179, cost: 160 },
      { id: 'a', label: 'Akumulator', date: '2026-11-23', odometerKm: 278036, cost: 390 },
    ] as VehicleMaintenance[],
  };
  test('przebieg przy zakupie jest odczytem; średnie tylko od zakupu', () => {
    expect(ownReadings(car).map((r) => r.km)).toEqual([277900, 278036, 279100]);
    const st = vehicleStats(car, [], undefined, new Date(2026, 11, 28));
    expect(Math.round((st.kmPerMonth ?? 0) / 10)).toBe(122); // 1200 km / 30 dni ≈ 1218/mies.
    expect(st.kmThisMonth).toBe(1064); // 279100 − 278036 (ostatni odczyt przed grudniem ≤45 dni)
  });
  test('książka: wpis sprzed zakupu oznaczony i poza sumą roku', () => {
    const book = serviceBook(car);
    const items = book[0].items;
    expect(items.find((i) => i.id === 'p')?.beforeOwned).toBe(true);
    expect(items.find((i) => i.id === 'a')?.beforeOwned).toBe(false);
    expect(book[0].service).toBe(390);
  });
});

import { partStatuses, partText } from '@/utils/vehicleDeadlines';
import { carMaintItems, carReminderItems } from '@/utils/replacements';

describe('przypomnienia dla części', () => {
  const car = {
    id: 'c', name: 'Octavia', color: '#fff', odometerLog: [],
    fuelLog: [fl('2026-05-01', 271000), fl('2026-11-25', 278000)],
    partIntervals: { 'Filtr kabinowy': { months: 12, km: 15000 } },
    maintenance: [
      { id: 'o1', label: 'Wymiana oleju', kind: 'olej', date: '2025-12-10', odometerKm: 270000, parts: ['Filtr oleju', 'Filtr kabinowy', 'Filtr powietrza'] },
      { id: 'o0', label: 'Wymiana oleju', kind: 'olej', date: '2024-12-10', odometerKm: 255000, parts: ['Filtr kabinowy'] },
    ] as VehicleMaintenance[],
  };
  test('ostatnia wymiana każdej części, termin tylko z interwałem; filtr oleju idzie z olejem', () => {
    const list = partStatuses(car, NOW);
    expect(list.map((p) => [p.name, p.last.id, p.tone])).toEqual([['Filtr kabinowy', 'o1', 'soon'], ['Filtr powietrza', 'o1', 'none']]);
    expect(list[0].due?.dueDate).toBe('2026-12-10');
    expect(partText(list[0])).toBe('za 11 dni');
    expect(partText(list[1])).toBe('bez przypomnienia');
  });
  test('przypomnienie w Wymianach dla części z interwałem', () => {
    const items = carReminderItems(carMaintItems([car], NOW));
    const p = items.find((i) => i.id === 'car_c_part_Filtrkabinowy');
    expect(p?.name).toBe('Octavia: Filtr kabinowy');
    expect(p?.dueDate).toBe('2026-12-10');
  });
});
