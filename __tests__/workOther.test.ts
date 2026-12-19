import { otherTimedEventsInMonth, shiftsForEmployerInMonth, workHistory } from '@/utils/workSummary';
import { isWorkEvent } from '@/utils/workEvents';
import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';

const ev = (id: string, date: string, title: string, startTime?: string, endTime?: string, extra: Partial<CalendarEvent> = {}): CalendarEvent =>
  ({ id, title, date, allDay: !startTime, startTime, endTime, priority: 'medium', createdAt: 0, ...extra } as CalendarEvent);

const emp = (edits?: Employer['shiftEdits']): Employer => ({ id: 'e', name: 'Kawiarnia', workPrefix: '[K]', monthlySalary: 0, hoursPerMonth: 0, createdAt: 0, shiftEdits: edits });

describe('inne wydarzenia z godzinami + „Licz jako pracę”', () => {
  const events = [
    ev('a', '2026-11-03', '[K] zmiana', '10:00', '15:00'),
    ev('b', '2026-11-05', 'Kawiarnia', '09:00', '17:00'),
    ev('c', '2026-11-06', 'Kawiarnia 12-20'),            // godziny w tytule, cały dzień
    ev('d', '2026-11-07', 'Urodziny Ani'),                // bez godzin — pomijane
    ev('hol-off-2026-11-11', '2026-11-11', 'Narodowe Święto Niepodległości'),
    ev('e', '2026-12-01', 'Kawiarnia', '09:00', '17:00'), // inny miesiąc
  ];

  it('pokazuje tylko niepasujące wydarzenia z godzinami w miesiącu', () => {
    const other = otherTimedEventsInMonth(events, emp(), '2026-11');
    expect(other.map((x) => x.id)).toEqual(['b', 'c']);
    expect(other.map((x) => x.hours)).toEqual([8, 8]);
  });

  it('dołączone (`on`) liczą się jako praca wszędzie i znikają z „innych”', () => {
    const e = emp({ b: { on: true } });
    expect(isWorkEvent(events[1], { workPrefix: '[k]', shiftEdits: e.shiftEdits })).toBe(true);
    expect(otherTimedEventsInMonth(events, e, '2026-11').map((x) => x.id)).toEqual(['c']);
    const shifts = shiftsForEmployerInMonth(events, e, '2026-11');
    expect(shifts.map((x) => [x.id, x.hours, !!x.added])).toEqual([['a', 5, false], ['b', 8, true]]);
    const nov = workHistory([], events, e, new Date(2026, 11, 19)).find((r) => r.month === '2026-11');
    expect(nov?.hours).toBe(13);
  });

  it('dołączone z poprawką godzin zostają pracą', () => {
    const e = emp({ b: { on: true, hours: 7.5 } });
    expect(shiftsForEmployerInMonth(events, e, '2026-11').find((x) => x.id === 'b')?.hours).toBe(7.5);
  });
});
