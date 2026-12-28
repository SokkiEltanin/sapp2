import { upcomingAllDay } from '@/utils/upcomingAllDay';
import { mapEvent } from '@/utils/googleCalendarMap';
import type { CalendarEvent } from '@/types/calendar';

const ev = (o: Partial<CalendarEvent>): CalendarEvent => ({ id: 'e', title: 'x', date: '2026-12-28', allDay: true, priority: 'normal', createdAt: '', ...o });
test('całodniowe: dziś i później tak, wczoraj nie, trwające pod dzisiaj', () => {
  expect(upcomingAllDay(ev({}), '2026-12-28')).toEqual({ day: '2026-12-28', running: false });
  expect(upcomingAllDay(ev({ date: '2027-01-02' }), '2026-12-28')).toEqual({ day: '2027-01-02', running: false });
  expect(upcomingAllDay(ev({ date: '2026-12-27' }), '2026-12-28')).toBeNull();
  expect(upcomingAllDay(ev({ date: '2026-12-20', endDate: '2026-12-28' }), '2026-12-28')).toEqual({ day: '2026-12-28', running: true });
  expect(upcomingAllDay(ev({ startTime: '10:00', allDay: false }), '2026-12-28')).toBeNull();
});
test('odrzucone zaproszenie ma znacznik tylko przy MOJEJ odmowie', () => {
  const g = (attendees?: any) => mapEvent({ id: '1', start: { date: '2026-12-28' }, end: { date: '2026-12-29' }, attendees });
  expect(g([{ self: true, responseStatus: 'declined' }]).declined).toBe(true);
  expect(g([{ responseStatus: 'declined' }, { self: true, responseStatus: 'accepted' }])).not.toHaveProperty('declined');
  expect(g()).not.toHaveProperty('declined');
});
