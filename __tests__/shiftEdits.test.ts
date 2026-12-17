import { shiftsForEmployerInMonth } from '@/utils/workSummary';
import { editedShiftHours } from '@/utils/workEvents';
import type { CalendarEvent } from '@/types/calendar';

const ev = (id: string, date: string, title = 'P&W 6:30-14:30'): CalendarEvent => ({ id, title, date, startTime: '06:30', endTime: '14:30' } as CalendarEvent);
const events = [ev('a', '2026-12-01'), ev('b', '2026-12-02'), ev('c', '2026-12-03')];

describe('poprawki zmian (shiftEdits)', () => {
  it('bez poprawek liczy godziny z kalendarza', () => {
    expect(shiftsForEmployerInMonth(events, { workPrefix: 'P&W' }, '2026-12').reduce((s, x) => s + x.hours, 0)).toBe(24);
  });
  it('pomija wyłączone i używa poprawionych godzin', () => {
    const emp = { workPrefix: 'P&W', shiftEdits: { a: { off: true }, b: { hours: 6 } } };
    const list = shiftsForEmployerInMonth(events, emp, '2026-12');
    expect(list.map((x) => x.id)).toEqual(['b', 'c']);
    expect(list.reduce((s, x) => s + x.hours, 0)).toBe(14);
    expect(shiftsForEmployerInMonth(events, emp, '2026-12', { withOff: true })).toHaveLength(3);
    expect(editedShiftHours(events[0], emp.shiftEdits)).toBeNull();
    expect(editedShiftHours(events[1], emp.shiftEdits)).toBe(6);
  });
});
