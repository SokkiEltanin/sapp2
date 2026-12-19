import { computeWorkRate, fixedHourlyRate } from '@/utils/workRate';
import { workMonthProgress } from '@/utils/workMonth';
import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';

const ev = (id: string, date: string, title: string, startTime: string, endTime: string): CalendarEvent =>
  ({ id, title, date, allDay: false, startTime, endTime, priority: 'normal', createdAt: '' } as CalendarEvent);
const base: Employer = { id: 'e', name: 'Sklep', workPrefix: '[S]', monthlySalary: 0, hoursPerMonth: 0, createdAt: 0 };
const events = [ev('a', '2026-12-02', '[S]', '10:00', '18:00'), ev('b', '2026-12-30', '[S]', '10:00', '16:00')];

describe('stała stawka godzinowa', () => {
  it('bez wypłat: z wypłat brak stawki, stała = wpisana', () => {
    const now = new Date(2026, 11, 19, 12);
    expect(computeWorkRate(base, events, [], now).rate).toBeNull();
    const fixed = { ...base, rateMode: 'fixed' as const, hourlyRate: 31.4 };
    expect(computeWorkRate(fixed, events, [], now).rate).toBe(31.4);
    // przewidywana wypłata za grudzień = 14 h × 31,40
    expect(workMonthProgress(fixed, events, [], now).nextPay?.amount).toBeCloseTo(14 * 31.4);
  });

  it('pusta/zerowa stawka albo etat → liczone jak zwykle', () => {
    expect(fixedHourlyRate({ rateMode: 'fixed', hourlyRate: 0 })).toBeNull();
    expect(fixedHourlyRate({ rateMode: 'fixed' })).toBeNull();
    expect(fixedHourlyRate({ rateMode: 'pay', hourlyRate: 30 })).toBeNull();
    expect(fixedHourlyRate({ rateMode: 'fixed', hourlyRate: 30, payKind: 'etat' })).toBeNull();
  });
});
