import { computeWorkRate } from '@/utils/workRate';
import type { Employer } from '@/types/work';
import type { Expense } from '@/types/finances';
import type { CalendarEvent } from '@/types/calendar';

// NOWY (nie ma odpowiednika w sapp — `computeWorkRate` to statyczny port tylko RDZENIA
// priorytetu stawek z sapp's `useWorkEarnings.ts`'s `perSecond`, bez żywego tickera,
// patrz komentarz w src/utils/workRate.ts). Testuje TĘ SAMĄ kolejność pierwszeństwa.

const emp = (o: Partial<Employer>): Employer => ({
  id: 'e', name: 'Firma X', createdAt: 0, monthlySalary: 5000, hoursPerMonth: 168, ...o,
});
const income = (o: Partial<Expense>): Expense => ({
  id: `e-${Math.random()}`, type: 'income', amount: 0, tags: [], note: '',
  date: '2026-01-01', source: 'manual', createdAt: '', updatedAt: '', ...o,
});
const shift = (o: Partial<CalendarEvent>): CalendarEvent => ({
  id: `c-${Math.random()}`, title: '', date: '2026-01-01', allDay: false, priority: 'normal', createdAt: '', ...o,
});

describe('workRate — stawka tylko z wpływów ÷ godziny (2026-12-07)', () => {
  test('nadpisania i pensja z umowy są ignorowane', () => {
    const e = emp({ workPrefix: '[JD]', rateOverride: 99, salaryOverride: 9999, hoursOverride: 10, confirmedMonths: { '2026-08': { salary: 1, hours: 1 } } });
    expect(computeWorkRate(e, [], [], new Date(2026, 9, 1)).rate).toBeNull();
  });

  test('średnia: Σwypłata ÷ Σgodziny kalendarza miesiąca, za który jest', () => {
    const e = emp({ workPrefix: '[JD]' });
    const events = [shift({ title: '[JD] 08:00 - 16:00', date: '2026-08-10' })]; // 8h w sierpniu
    const expenses = [income({ amount: 800, tags: ['[jd]'], date: '2026-09-05' })]; // target: 2026-08
    const r = computeWorkRate(e, events, expenses, new Date(2026, 9, 1));
    expect(r.rate).toBeCloseTo(100);
    expect(r.salaryUsed).toBe(800);
  });

  test('wyłączony (excludedPayMonths) miesiąc pomijany', () => {
    const e = emp({ workPrefix: '[JD]', excludedPayMonths: ['2026-07'] });
    const events = [shift({ title: '[JD] 08:00 - 16:00', date: '2026-07-10' }), shift({ title: '[JD] 08:00 - 16:00', date: '2026-08-10' })];
    const expenses = [income({ amount: 500, tags: ['[jd]'], date: '2026-08-05' }), income({ amount: 800, tags: ['[jd]'], date: '2026-09-05' })];
    expect(computeWorkRate(e, events, expenses, new Date(2026, 9, 1)).rate).toBeCloseTo(100);
  });

  test('wypłata po szablonie (nadawca), godziny ręcznie', () => {
    const e = emp({ workMode: 'manual', hoursPerMonth: 160, paySenders: ['jd sports'] });
    const expenses = [income({ amount: 4000, note: 'JD SPORTS FASHION', date: '2026-09-05' }), income({ amount: 1000, note: 'KATARZYNA R', date: '2026-09-06' })];
    const r = computeWorkRate(e, [], expenses, new Date(2026, 9, 1));
    expect(r.rate).toBeCloseTo(25);
    expect(r.isCalendarMode).toBe(false);
  });

  test('wypłata bez godzin w kalendarzu → brak stawki (bez zgadywania)', () => {
    const e = emp({ workPrefix: '[JD]' });
    expect(computeWorkRate(e, [], [income({ amount: 800, tags: ['[jd]'], date: '2026-09-05' })], new Date(2026, 9, 1)).rate).toBeNull();
  });
});
