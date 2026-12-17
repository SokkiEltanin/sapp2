import { workHistory } from '@/utils/workSummary';
import type { CalendarEvent } from '@/types/calendar';
import type { Expense } from '@/types/finances';
import type { Employer } from '@/types/work';

const ev = (id: string, date: string): CalendarEvent => ({ id, title: 'P&W 6:30-14:30', date, startTime: '06:30', endTime: '14:30' } as CalendarEvent);
const pay = (date: string, amount: number): Expense => ({ id: date, type: 'income', amount, date, tags: ['P&W'], note: 'wypłata' } as unknown as Expense);
const emp = { id: 'e', name: 'P&W', workPrefix: 'P&W', payKind: 'hourly', workMode: 'calendar' } as unknown as Employer;

describe('workHistory — porównanie miesięcy', () => {
  it('godziny, zmiany i wypłata za miesiąc; bieżący miesiąc tylko do dziś', () => {
    const events = [ev('a', '2026-10-05'), ev('b', '2026-10-06'), ev('c', '2026-11-03'), ev('d', '2026-12-01'), ev('e', '2026-12-28')];
    const rows = workHistory([pay('2026-11-10', 320), pay('2026-12-10', 160)], events, emp, new Date(2026, 11, 17));
    expect(rows.map((r) => r.month)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(rows[0]).toMatchObject({ hours: 16, shifts: 2, pay: 320, rate: 20, current: false });
    expect(rows[1]).toMatchObject({ hours: 8, shifts: 1, pay: 160 });
    expect(rows[2]).toMatchObject({ hours: 8, shifts: 1, pay: null, current: true });
  });
  it('miesiąc bez zmian w środku zostaje jako 0 h', () => {
    const rows = workHistory([], [ev('a', '2026-09-05'), ev('b', '2026-11-05')], emp, new Date(2026, 10, 20));
    expect(rows.map((r) => [r.month, r.hours])).toEqual([['2026-09', 8], ['2026-10', 0], ['2026-11', 8]]);
  });
});
