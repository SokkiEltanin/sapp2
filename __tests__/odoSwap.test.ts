jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}) }));
import { addSwap, dropLastSwap, odoOffset, toDash, toTotal } from '@/utils/odoSwap';
import { lastDash, odometerFromText, odometerProblem } from '@/utils/padEntry';
import { dashOf, kmPerMonthOf, odometerOf, vehicleDeadlines, vehicleLamps } from '@/utils/vehicleDeadlines';
import { carMaintItems } from '@/utils/replacements';
import { expenseMatchesVehicle, fuelSegments, mainCarId, mainCarIn, setKnownVehicles, vehicleShare } from '@/utils/vehicleMatch';
import { filterBook, serviceBook } from '@/utils/serviceBook';
import { useVehiclesStore } from '@/store/vehiclesStore';
import type { Vehicle } from '@/types/vehicles';

const car = (o: Partial<Vehicle> = {}): Vehicle => ({ id: 'a', name: 'A', kind: 'car', tag: 'auto', color: '#fff', fuelTypes: ['LPG'], maintenance: [], fuelLog: [], odometerLog: [], createdAt: 0, updatedAt: 0, ...o }) as Vehicle;
const fuel = (id: string, date: string, odometerKm: number) => ({ id, date, odometerKm, fuelType: 'LPG' as any, liters: 30, amount: 90 });
const base = car({ fuelLog: [fuel('1', '2026-11-01', 278000), fuel('2', '2026-12-01', 278500)] });
const swap = (v: Vehicle, date = '2026-12-10', oldKm = 278600, newKm = 0, id = 's1') => ({ ...v, ...addSwap(v, { id, date, oldKm, newKm }) });

describe('wymiana licznika', () => {
  const v = swap(base);
  test('wpisujesz z nowego zegara, liczy się przebieg łączny', () => {
    expect(odometerOf(v)).toBe(278600);
    expect(dashOf(v)).toBe(0);
    expect(odometerFromText(v, '2026-12-20', '300')).toBe(278900);
    expect(toDash(v, '2026-12-20', 278900)).toBe(300);
    const w = { ...v, fuelLog: [...v.fuelLog, fuel('3', '2026-12-20', 278900)] };
    expect(odometerFromText(w, '2026-12-27', '450')).toBe(279050);
    expect(odometerFromText(w, '2026-12-27', '50')).toBe(278950); // końcówka od 300 → 350
    expect(lastDash(w, '2026-12-27')).toBe(300);
    expect(odometerProblem(w, '2026-12-27', odometerFromText(w, '2026-12-27', '250'))?.kind).toBe('low');
    expect(fuelSegments(w, 'LPG').get('3')).toMatchObject({ km: 400 });
    expect(kmPerMonthOf(w)!).toBeGreaterThan(0);
  });
  test('przed wymianą i w dniu wymiany działa stary zegar', () => {
    expect(odoOffset(v, '2026-12-05')).toBe(0);
    expect(odometerFromText(v, '2026-12-05', '278550')).toBe(278550);
    expect(toTotal(v, '2026-12-10', 278580)).toBe(278580);
    expect(toTotal(v, '2026-12-10', 12)).toBe(278612);
    expect(toDash(v, '2026-12-10', 278580)).toBe(278580);
  });
  test('odczyty już wpisane z nowego zegara dostają brakujące km, poranne tankowanie nie', () => {
    const had = car({ ...base, fuelLog: [...base.fuelLog, fuel('r', '2026-12-10', 278590), fuel('n', '2026-12-15', 120)], maintenance: [{ id: 'm', label: 'Olej', date: '2026-12-16', odometerKm: 200 }] });
    const w = swap(had);
    expect(w.fuelLog.map((f) => f.odometerKm)).toEqual([278000, 278500, 278590, 278720]);
    expect(w.maintenance[0].odometerKm).toBe(278800);
    const back = { ...w, ...dropLastSwap(w) };
    expect(back.fuelLog).toEqual(had.fuelLog);
    expect(back.maintenance).toEqual(had.maintenance);
    expect(back.odoSwaps).toBeUndefined();
  });
  test('druga wymiana i zegar z większym przebiegiem', () => {
    const w = swap(v, '2027-02-01', 5000, 300000, 's2');
    expect(odometerOf(w)).toBe(283600);
    expect(odometerFromText(w, '2027-02-10', '300100')).toBe(283700);
    expect(dashOf(w)).toBeGreaterThanOrEqual(0);
    const one = { ...w, ...dropLastSwap(w) };
    expect(one.odoSwaps).toEqual(v.odoSwaps);
  });
  test('oś czasu: zegar przy wpisach, wymiana w serwisie', () => {
    const w = { ...v, fuelLog: [...v.fuelLog, fuel('3', '2026-12-20', 278900)] };
    const items = serviceBook(w, { withFuel: true }).flatMap((y) => y.items);
    expect(items.map((i) => i.type)).toEqual(['fuel', 'swap', 'fuel', 'fuel']);
    expect(items[0].dashKm).toBe(300);
    expect(items[1].lines[0].replace(/\s/g, ' ')).toBe('278 600 km → 0 km');
    expect(filterBook(serviceBook(w, { withFuel: true }), 'service').flatMap((y) => y.items)).toHaveLength(1);
  });
  test('bez wymiany nic się nie zmienia', () => {
    expect(toDash(base, '2026-12-20', 278900)).toBe(278900);
    expect(odometerFromText(base, '2026-12-20', '900')).toBe(278900);
    expect(dropLastSwap(base)).toEqual({});
  });
});

describe('sprzedany', () => {
  const old = car({ id: 'old', isMainCar: true, soldOn: '2026-12-10', maintenance: [{ id: 'oc', label: 'OC', kind: 'oc', date: '2026-01-01', dueDate: '2026-12-31' }] });
  const neu = car({ id: 'new', ownedSince: '2026-12-12' });
  const exp = (date: string, o = {}) => ({ id: date, type: 'expense', amount: 100, date, storeName: 'Orlen', tags: [], ...o }) as any;
  beforeAll(() => setKnownVehicles([old, neu]));
  afterAll(() => setKnownVehicles([]));
  test('paliwo: do dnia sprzedaży stare auto, potem nowe', () => {
    const main = mainCarId([old, neu]);
    expect(main).toBe('new');
    expect(expenseMatchesVehicle(exp('2026-12-10'), old, main)).toBe(true);
    expect(expenseMatchesVehicle(exp('2026-12-10'), neu, main)).toBe(false);
    expect(expenseMatchesVehicle(exp('2026-12-15'), old, main)).toBe(false);
    expect(expenseMatchesVehicle(exp('2026-12-15'), neu, main)).toBe(true);
  });
  test('ten sam tag dzieli data; ręczne przypięcie wygrywa', () => {
    const t = { storeName: 'Myjnia', tags: ['auto'] };
    expect(vehicleShare(exp('2026-12-01', t), old, 'new')).toBe(100);
    expect(vehicleShare(exp('2026-12-01', t), neu, 'new')).toBe(0);
    expect(vehicleShare(exp('2026-12-20', t), neu, 'new')).toBe(100);
    expect(vehicleShare(exp('2026-12-20', t), old, 'new')).toBe(0);
    expect(vehicleShare(exp('2026-12-20', { vehicleId: 'old' }), old, 'new')).toBe(100);
  });
  test('jedyne auto sprzedane: paliwo potem niczyje', () => expect(mainCarId([old])).toBeUndefined());
  test('bez terminów, kontrolek i przypomnień', () => {
    expect(vehicleDeadlines(old)).toEqual([]);
    expect(vehicleLamps(old)).toEqual([]);
    expect(carMaintItems([old])).toEqual([]);
    expect(carMaintItems([{ ...old, soldOn: undefined }])).toHaveLength(1);
  });
  test('podsumowanie roku pokazuje auto z tamtego czasu', () => {
    expect(mainCarIn([old, neu], '2026')).toBe('old');
    expect(mainCarIn([old, neu], '2027')).toBe('new');
  });
  test('nowe główne nie zdejmuje flagi sprzedanemu', () => {
    useVehiclesStore.setState({ vehicles: [old, neu] });
    useVehiclesStore.getState().setMainCar('new');
    expect(useVehiclesStore.getState().vehicles.map((x) => x.isMainCar)).toEqual([true, true]);
  });
});
