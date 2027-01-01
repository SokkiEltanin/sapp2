import { workMonthProgress, upcomingShifts, workMonthsAhead, WORK_MONTHS_AHEAD } from '@/utils/workMonth';
import type { Employer } from '@/types/work';
import type { Expense } from '@/types/finances';
import type { CalendarEvent } from '@/types/calendar';

const emp = (o: Partial<Employer>): Employer => ({
  id: 'e', name: 'Firma X', createdAt: 0, monthlySalary: 5000, hoursPerMonth: 168, ...o,
});
const income = (o: Partial<Expense>): Expense => ({
  id: `e-${Math.random()}`, type: 'income', amount: 0, tags: [], note: '',
  date: '2026-01-01', source: 'manual', createdAt: '', updatedAt: '', ...o,
});
const shift = (date: string, range = '08:00 - 16:00'): CalendarEvent => ({
  id: `c-${Math.random()}`, title: `[JD] ${range}`, date, allDay: false, priority: 'normal', createdAt: '',
});

describe('workMonthProgress — kafel Praca', () => {
  // Stawka tylko z wpływów (2026-12-07): 200 zł za wrzesień ÷ 8 h wrześniowej zmiany = 25 zł/h.
  const e = emp({ workPrefix: '[JD]' });
  const sept = [shift('2026-09-10')];
  const pay0 = income({ amount: 200, tags: ['[jd]'], date: '2026-10-05' });
  const events = [...sept, shift('2026-11-03'), shift('2026-11-11'), shift('2026-11-20')]; // 3 × 8h w listopadzie

  test('godziny: minione zmiany w całości, trwająca częściowo, przyszłe 0', () => {
    const r = workMonthProgress(e, events, [pay0], new Date(2026, 10, 11, 12, 0)); // 11.11 12:00
    expect(r.hoursPlanned).toBe(24);
    expect(r.hoursDone).toBeCloseTo(12); // 8 + 4
    expect(r.rate).toBe(25);
  });

  test('bez zmian w poprzednim miesiącu → prognoza za bieżący z zaplanowanych godzin', () => {
    const r = workMonthProgress(e, events, [pay0], new Date(2026, 10, 11, 12));
    expect(r.nextPay).toEqual({ month: '2026-11', amount: 600 });
  });

  test('wypłata za poprzedni miesiąc jeszcze nie wpłynęła → najbliższa = za poprzedni', () => {
    const exp = [pay0]; // za wrzesień
    const r = workMonthProgress(e, [...events, shift('2026-10-10'), shift('2026-10-12')], exp, new Date(2026, 10, 2));
    expect(r.nextPay).toEqual({ month: '2026-10', amount: 400 });
  });

  test('wypłata za poprzedni już jest → najbliższa = za bieżący', () => {
    const exp = [pay0, income({ amount: 200, tags: ['[jd]'], date: '2026-11-05' })]; // za październik
    const r = workMonthProgress(e, [...events, shift('2026-10-10')], exp, new Date(2026, 10, 11));
    expect(r.nextPay).toEqual({ month: '2026-11', amount: 600 });
  });

  test('wypłata za bieżący miesiąc już wpłynęła → najbliższa = za następny (nie „brak stawki”)', () => {
    const t = emp({ workPrefix: '[JD]', payTiming: 'same' });
    const ev = [shift('2026-10-10'), shift('2026-11-03'), shift('2026-11-11'), shift('2026-11-20')];
    const exp = [income({ amount: 200, tags: ['[jd]'], date: '2026-10-28' }), income({ amount: 600, tags: ['[jd]'], date: '2026-11-25' })];
    expect(workMonthProgress(t, [...ev, shift('2026-12-02'), shift('2026-12-03')], exp, new Date(2026, 10, 26)).nextPay).toEqual({ month: '2026-12', amount: 400 });
    expect(workMonthProgress(t, ev, exp, new Date(2026, 10, 26)).nextPay).toEqual({ month: '2026-12', amount: 600 });
    expect(workMonthProgress(t, ev, exp.slice(0, 1), new Date(2026, 10, 20)).nextPay).toEqual({ month: '2026-11', amount: 600 });
  });

  test('stała pensja (umowa o pracę): przewidywana = typowa wypłata, niezależnie od godzin', () => {
    const t = emp({ workPrefix: '[JD]', rateMode: 'salary' });
    const exp = [income({ amount: 4600, tags: ['[jd]'], date: '2026-10-10' }), income({ amount: 4627.48, tags: ['[jd]'], date: '2026-11-10' })];
    const r = workMonthProgress(t, events, exp, new Date(2026, 10, 11, 12));
    expect(r.nextPay).toEqual({ month: '2026-11', amount: 4613.74 });
    expect(workMonthsAhead(t, events, r.rate, new Date(2026, 10, 11), 2, 4613.74).map((m) => m.pay)).toEqual([4613.74, null]);
  });

  test('godziny ręcznie: plan = godziny/mies., wypłata = stawka z wpływów × plan (pensja z umowy ignorowana)', () => {
    const m = emp({ workMode: 'manual', workPrefix: '[JD]', hoursPerMonth: 160 });
    const r = workMonthProgress(m, events, [income({ amount: 4000, tags: ['[jd]'], date: '2026-11-05' })], new Date(2026, 10, 11));
    expect(r.hoursDone).toBeNull();
    expect(r.hoursPlanned).toBe(160);
    expect(r.rate).toBe(25);
    expect(r.nextPay).toEqual({ month: '2026-11', amount: 4000 });
    expect(workMonthProgress(emp({ workMode: 'manual' }), events, [], new Date(2026, 10, 11)).nextPay).toBeNull();
  });
});

describe('upcomingShifts', () => {
  test('pomija zakończone, bierze trwającą i następny miesiąc', () => {
    const e = emp({ workPrefix: '[JD]' });
    const ev = [shift('2026-11-03'), shift('2026-11-11'), shift('2026-11-20'), shift('2026-12-01'), shift('2026-12-05')];
    const r = upcomingShifts(e, ev, new Date(2026, 10, 11, 12), 3);
    expect(r.map((x) => x.date)).toEqual(['2026-11-11', '2026-11-20', '2026-12-01']);
  });
});

describe('workMonthsAhead — kolejne miesiące', () => {
  const e = emp({ workPrefix: '[JD]' });
  const events = [shift('2026-12-15'), shift('2027-01-05'), shift('2027-01-06', '06:30 - 14:30'), shift('2027-03-01')];
  test('godziny, zmiany i prognoza per miesiąc, pusty miesiąc = 0', () => {
    const r = workMonthsAhead(e, events, 25, new Date(2026, 11, 15));
    expect(r).toEqual([
      { month: '2026-12', hours: 8, shifts: 1, leave: 0, pay: 200 },
      { month: '2027-01', hours: 16, shifts: 2, leave: 0, pay: 400 },
      { month: '2027-02', hours: 0, shifts: 0, leave: 0, pay: null },
    ]);
  });
  test('grafik na rok w przód łapie dalsze miesiące, przeszłość nie przeszkadza', () => {
    const far = workMonthsAhead(e, [shift('2025-12-20'), ...events, shift('2027-11-03')], 25, new Date(2026, 11, 15), WORK_MONTHS_AHEAD);
    expect(far).toHaveLength(13);
    expect(far.filter((m) => m.shifts).map((m) => m.month)).toEqual(['2026-12', '2027-01', '2027-03', '2027-11']);
  });
  test('bez stawki prognoza null', () => {
    expect(workMonthsAhead(e, events, null, new Date(2026, 11, 15))[1].pay).toBeNull();
  });
});
