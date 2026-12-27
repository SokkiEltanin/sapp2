import { upcomingPayments } from '@/utils/recurringBills';
import { budgetStatus } from '@/utils/budgets';
import { workMonthProgress } from '@/utils/workMonth';
import { workHistory } from '@/utils/workSummary';
import { employerPaychecks, etatMonth, setKnownJobs } from '@/utils/etat';
import { vehicleStats } from '@/utils/vehicleMatch';
import { careStats, partStatuses } from '@/utils/vehicleDeadlines';
import { receiptItemCandidates } from '@/utils/vehicleItems';
import { allReplaceRows, carMaintItems, carReminderItems, yearlyCost } from '@/utils/replacements';
import { planReplaceReminders } from '@/utils/replaceReminders';

// Błędy z nocnego audytu 2026-12-27 (opłaty, praca, auto) — każdy test to jeden przypadek, który liczył źle.
let n = 0;
const E = (date: string, amount: number, note: string, x: any = {}): any => ({ id: 'e' + n++, type: 'expense', amount, date, note, tags: [], source: 'manual', createdAt: '', updatedAt: '', ...x });
const inc = (date: string, amount: number, note = 'JD wypłata'): any => E(date, amount, note, { type: 'income' });
const S = (name: string, amount: number, next: string, x: any = {}): any => ({ id: 's' + n++, name, amount, billingCycle: 'monthly', nextBillingDate: next, reminderDaysBefore: 3, active: true, createdAt: 0, updatedAt: 0, ...x });
const emp = (x: any = {}): any => ({ id: 'A', name: 'A', monthlySalary: 0, hoursPerMonth: 160, workMode: 'calendar', workPrefix: 'JD', payKind: 'hourly', createdAt: 1, ...x });
const ev = (date: string, s: string, e: string): any => ({ id: 'v' + n++, title: 'JD', date, startTime: s, endTime: e, allDay: false, priority: 'normal', createdAt: '' });
const V = (x: any = {}): any => ({ id: 'v1', name: 'Auto', kind: 'car', tag: 'auto', color: '#fff', maintenance: [], fuelLog: [], odometerLog: [], createdAt: 0, updatedAt: 0, ...x });
const F = (date: string, km: number, liters: number, amount: number, fuelType = 'benzyna'): any => ({ id: 'f' + n++, date, odometerKm: km, fuelType, liters, amount });
const NOW = new Date(2026, 11, 27, 12);
const up = (e: any[], s: any[], t = NOW) => upcomingPayments(e, s, t).map((p) => [p.name, p.dueDate]);
afterEach(() => setKnownJobs([]));

describe('opłaty', () => {
  test('kebab za tyle samo co Netflix nie opłaca Netfliksa', () => {
    expect(up([E('2026-12-20', 43, 'Kebab u Alego')], [S('Netflix', 43, '2027-01-05')])).toEqual([['Netflix', '2027-01-05']]);
  });
  test('dwie opłaty tej samej firmy: płatność idzie do tej z pasującą kwotą', () => {
    expect(up([E('2026-12-26', 40, 'PLAY')], [S('Play internet', 60, '2026-12-28'), S('Play telefon', 40, '2026-12-28')]))
      .toEqual([['Play internet', '2026-12-28'], ['Play telefon', '2027-01-28']]);
  });
  test('roczna opłata zapłacona 25 dni wcześniej', () => {
    expect(up([E('2026-12-07', 100, 'Domena home.pl')], [S('Domena', 100, '2027-01-01', { billingCycle: 'yearly' })])).toEqual([['Domena', '2028-01-01']]);
  });
  test('płatność w walucie bez kwoty w zł opłaca abonament', () => {
    expect(up([E('2026-12-20', 0, 'OPENAI CHATGPT', { originalAmount: 20, originalCurrency: 'USD' })], [S('ChatGPT', 90, '2026-12-20')])).toEqual([['ChatGPT', '2027-01-20']]);
  });
  test('czynsz na początku miesiąca nie mnoży się w prognozie budżetu', () => {
    const daily = [1, 2, 3, 4, 5].map((k) => E(`2026-12-0${k}`, 50, 'x'));
    const st = budgetStatus({ id: 'b', scope: 'all', limit: 5000 } as any, [E('2026-12-01', 2136, 'Czynsz', { fvOverride: 'fixed' }), ...daily], new Date(2026, 11, 6));
    expect(st.level).toBe('ok');
    expect(st.projected).toBeLessThan(4000);
  });
});

describe('praca', () => {
  const pays = [inc('2026-05-10', 5000), inc('2026-06-10', 5000), inc('2026-07-10', 5000)];
  test('zakończona praca: bez następnej wypłaty i bez miesięcy po końcu', () => {
    const e = emp({ workMode: 'manual', endDate: '2026-06-30' });
    expect(workMonthProgress(e, [], pays, NOW).nextPay).toBeNull();
    expect(workHistory(pays, [], e, NOW).map((r) => r.month)).toEqual(['2026-04', '2026-05', '2026-06']);
  });
  test('nocka w toku liczy się do teraz, nie cała', () => {
    expect(workHistory([], [ev('2026-12-15', '22:00', '06:00')], emp(), new Date(2026, 11, 16, 2, 0))[0].hours).toBe(4);
  });
  test('jedna firma, dwie umowy: każda wypłata w jednej', () => {
    const old = emp({ id: 'old', endDate: '2026-11-30' }), nw = emp({ id: 'new', startDate: '2026-12-01' });
    setKnownJobs([old, nw]);
    const p = [inc('2026-11-10', 3000), inc('2026-12-10', 3100), inc('2027-01-10', 5000)];
    expect(employerPaychecks(p, old).map((x) => x.amount)).toEqual([3100, 3000]);
    expect(employerPaychecks(p, nw).map((x) => x.amount)).toEqual([5000]);
  });
  test('etat od połowy miesiąca: pensja przeliczona na pełny miesiąc', () => {
    const e = emp({ payKind: 'etat', startDate: '2026-12-16' });
    const m = etatMonth(e, [inc('2027-01-10', 2250)], new Date(2027, 0, 29, 20));
    expect(m.salary).toBeGreaterThan(4500);
    expect(m.earned).toBeCloseTo(m.salary, 0);
  });
  test('stała pensja bez wpisanego grafiku nadal zapowiada wypłatę', () => {
    const e = emp({ rateMode: 'salary' });
    expect(workMonthProgress(e, [], [inc('2026-12-10', 5000)], NOW).nextPay).toMatchObject({ month: '2026-12', amount: 5000 });
  });
});

describe('auto', () => {
  const oil = V({
    odometerLog: [{ id: 'o1', date: '2026-06-01', km: 100000 }, { id: 'o2', date: '2026-12-01', km: 116000 }],
    maintenance: [{ id: 'm', label: 'Wymiana oleju', kind: 'olej', date: '2026-06-01', odometerKm: 100000, intervalKm: 15000 }],
  });
  test('olej po limicie km: termin stoi, przypomnienie nie wraca co dzień', () => {
    expect(carMaintItems([oil], NOW)[0].dueDate).toBe('2026-12-01');
    for (const d of [27, 28, 29]) expect(planReplaceReminders(carReminderItems(carMaintItems([oil], new Date(2026, 11, d, 12))), new Date(2026, 11, d, 12))).toEqual([]);
  });
  test('szacunek z tempa jazdy nie udaje przekroczonego terminu', () => {
    const v = { ...oil, odometerLog: [oil.odometerLog[0], { id: 'o2', date: '2026-07-01', km: 105000 }] };
    expect(allReplaceRows([], [v], NOW)[0].due.daysLeft).toBe(0);
  });
  test('gaz i benzyna: koszt 100 km to suma paliw', () => {
    const v = V({ fuelLog: [F('2026-10-01', 100000, 50, 150, 'lpg'), F('2026-10-01', 100000, 40, 240), F('2026-10-20', 100500, 50, 150, 'lpg'), F('2026-11-10', 101000, 50, 150, 'lpg'), F('2026-11-10', 101000, 15, 90)] });
    expect(vehicleStats(v, [], 'v1', NOW).fuelPer100km).toBeCloseTo(39, 5);
  });
  test('część wymieniona jako osobna praca kasuje jej termin', () => {
    const v = V({ partIntervals: { 'Filtr powietrza': { months: 12 } }, maintenance: [
      { id: 'a', label: 'Wymiana oleju', date: '2025-06-01', parts: ['Filtr powietrza'] },
      { id: 'b', label: 'Filtr powietrza', date: '2026-12-01' }] });
    expect(partStatuses(v, NOW)[0].due?.dueDate).toBe('2027-12-01');
  });
  test('części zapłacone przez kogoś innego nie są moim kosztem', () => {
    const v = V({ maintenance: [{ id: 'a', label: 'Łańcuch', date: '2026-05-01', cost: 100, expenseId: 'x' }, { id: 'b', label: 'Opona', date: '2026-06-01', cost: 50 }] });
    expect(careStats(v, NOW, (id) => (id === 'x' ? 'mama' : undefined)).yearCost).toBe(50);
  });
  test('ta sama pozycja w dwóch wierszach paragonu = dwie sztuki', () => {
    const it = { name: 'Olej 5W30 1L', price: 30, quantity: 1 };
    const [c] = receiptItemCandidates([E('2026-12-01', 60, 'x', { receiptItems: [it, it] })], [], { now: NOW });
    expect([c.units, c.unitPrice]).toEqual([2, 30]);
  });
  test('roczny koszt z ceny za sztukę, nie za opakowanie', () => {
    const e = [E('2026-12-01', 80, 'x', { receiptItems: [{ name: 'Końcówki do szczoteczki', price: 80, quantity: 4 }] })];
    expect(yearlyCost({ every: 3, unit: 'm', keywords: ['końcówki'] }, e)).toBe(80);
  });
});

test('szukanie w Ustawieniach: każde słowo osobno, z nazwą sekcji', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { searchSettings } = require('@/utils/settingsSearch');
  const secs = [{ title: 'Aplikacja', items: [{ label: 'Motyw', description: 'wygląd', options: [{ label: 'Jasny' }] }] }, { title: 'Dane', items: [{ label: 'Kopia do pliku', description: 'wszystko' }] }];
  const f = (q: string) => searchSettings(secs, q).map((i: { label: string }) => i.label);
  expect(f('motyw jasny')).toEqual(['Motyw']);
  expect(f('dane kopia')).toEqual(['Kopia do pliku']);
  expect(f('eksport')).toEqual(['Kopia do pliku']);
  expect(f('drukarka')).toEqual([]);
});

describe('druga tura nocnego audytu (2026-12-27)', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const pay = (id: string, date: string, amount: number, extra: object = {}) => ({ id, type: 'income', amount, date, note: 'wynagrodzenie', tags: ['wypłata', 'ABC'], createdAt: '', updatedAt: '', ...extra }) as never;
  test('jedna firma, dwie umowy: przelew liczy się raz', () => {
    const { setKnownJobs, employerPaychecks } = require('@/utils/etat');
    const old = { id: 'zlec', workPrefix: 'ABC', endDate: '2026-11-30' }, next = { id: 'etat', workPrefix: 'ABC', startDate: '2026-12-01', payTiming: 'same' };
    const all = [pay('a', '2026-11-10', 3000), pay('b', '2026-12-10', 3000), pay('c', '2026-12-28', 5000)];
    setKnownJobs([old, next]);
    const ids = (j: object) => employerPaychecks(all, j).map((p: { id: string }) => p.id).sort();
    expect([ids(old), ids(next)]).toEqual([['a', 'b'], ['c']]);
    // zmiana umowy w środku miesiąca
    const o2 = { ...old, endDate: '2026-11-15' }, n2 = { id: 'etat', workPrefix: 'ABC', startDate: '2026-11-16' };
    setKnownJobs([o2, n2]);
    expect([ids(o2), ids(n2)]).toEqual([['a', 'b'], ['c']]);
    setKnownJobs([]);
  });
  test('części z jednego paragonu: każdy pojazd płaci za swoje sztuki, reszta idzie na główne auto', () => {
    const { setKnownVehicles, vehicleShare } = require('@/utils/vehicleMatch');
    const auto = { id: 'auto', kind: 'car', isMainCar: true, tag: 'auto', maintenance: [] as object[] }, moto = { id: 'moto', kind: 'motorcycle', tag: 'moto', maintenance: [{ items: [{ expenseId: 'e', name: 'Olej', unitPrice: 40, qty: 1 }] }] };
    const e = { id: 'e', type: 'expense', amount: 80, date: '2026-12-01', receiptItems: [{ name: 'Olej', price: 80, quantity: 2, unitPrice: 40, nonFoodCategory: 'części' }] };
    const both = () => [vehicleShare(e, auto, 'auto'), vehicleShare(e, moto, 'auto')];
    setKnownVehicles([auto, moto]); expect(both()).toEqual([40, 40]);
    setKnownVehicles([auto, { ...moto, maintenance: [] }]); expect(both()).toEqual([80, 0]);
    const orlen = { id: 'o', type: 'expense', amount: 200, date: '2026-12-01', storeName: 'Orlen', tags: ['moto'] };
    expect([vehicleShare(orlen, auto, 'auto'), vehicleShare(orlen, moto, 'auto')]).toEqual([0, 200]);
    setKnownVehicles([]);
  });
  test('opłata płacona z wyprzedzeniem nie wraca jako zaległa; dwie równe opłaty = dwie płatności', () => {
    const { nextUnpaidDue } = require('@/utils/recurringBills');
    const sub = { id: 'a', name: 'Czynsz', amount: 2000, billingCycle: 'monthly', nextBillingDate: '2027-01-10', active: true, missedCycles: 2, tags: ['czynsz'] };
    const ex = (id: string, date: string, amount: number, note: string) => ({ id, type: 'expense', amount, date, note, tags: [], createdAt: '', updatedAt: '' });
    const paid = [ex('1', '2026-10-25', 2000, 'Czynsz'), ex('2', '2026-11-25', 2000, 'Czynsz'), ex('3', '2026-12-25', 2000, 'Czynsz')];
    expect(nextUnpaidDue(paid, sub, new Date(2027, 0, 15), [sub]).due).toBe('2027-02-10');
    const p = (id: string, name: string) => ({ id, name, amount: 50, billingCycle: 'monthly', nextBillingDate: '2026-12-28', active: true, tags: [] });
    const two = [p('a', 'Play internet'), p('b', 'Play telefon')];
    const dues = (l: object[]) => two.map((s) => nextUnpaidDue(l, s, new Date(2026, 11, 28), two).due);
    expect(dues([ex('1', '2026-12-28', 50, 'Play')])).toEqual(['2027-01-28', '2026-12-28']);
    expect(dues([ex('1', '2026-12-28', 50, 'Play'), ex('2', '2026-12-28', 50, 'Play')])).toEqual(['2027-01-28', '2027-01-28']);
  });
});
