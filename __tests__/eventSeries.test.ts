import { mapEvent, seriesDayMoved, seriesPatch, seriesTimeMoved } from '@/utils/googleCalendarMap';
import type { CalendarEvent } from '@/types/calendar';

const ev = (o: Partial<CalendarEvent> = {}): CalendarEvent => ({ id: 'gcal-s_1', seriesId: 's', title: 'Angielski', date: '2026-07-14', startTime: '17:00', endTime: '18:00', allDay: false, priority: 'normal', color: '#039BE5', createdAt: '', ...o });
const form = (o = {}) => ({ title: 'Angielski', description: '', date: '2026-07-14', startTime: '17:00', endTime: '18:00', allDay: false, color: '#039BE5', ...o });

test('id serii z Google', () => {
  expect(mapEvent({ id: 's_1', recurringEventId: 's', start: { date: '2026-12-28' }, end: { date: '2026-12-29' } }).seriesId).toBe('s');
  expect(mapEvent({ id: 'x', start: { date: '2026-12-28' }, end: { date: '2026-12-29' } })).not.toHaveProperty('seriesId');
});
test('bez zmian nic nie leci, zmieniony tytuł leci sam', () => {
  expect(seriesPatch(ev(), form())).toEqual({});
  expect(seriesPatch(ev(), form({ title: 'Niemiecki ' }))).toEqual({ summary: 'Niemiecki' });
  expect(seriesPatch(ev({ description: 'a' }), form())).toEqual({ description: '' });
});
test('godzina: dzień zostaje pierwszego wydarzenia, także przy zmianie czasu i nocnej zmianie', () => {
  const f = form({ startTime: '18:30', endTime: '19:30' });
  expect(seriesTimeMoved(ev(), f)).toBe(true);
  expect(seriesPatch(ev(), f, '2026-01-13T16:00:00Z', 'Europe/Warsaw')).toEqual({
    start: { dateTime: '2026-01-13T18:30:00', timeZone: 'Europe/Warsaw' }, end: { dateTime: '2026-01-13T19:30:00', timeZone: 'Europe/Warsaw' } });
  const night = form({ startTime: '22:00', endTime: '06:00', endDate: '2026-07-15' });
  expect((seriesPatch(ev(), night, '2026-01-31T17:00:00+01:00', 'Europe/Warsaw').end as any).dateTime).toBe('2026-02-01T06:00:00');
});
test('przesunięty dzień i „cały dzień” nie dla serii', () => {
  expect(seriesDayMoved(ev(), form())).toBe(false);
  expect(seriesDayMoved(ev(), form({ startTime: '20:00', endTime: '21:00' }))).toBe(false);
  expect(seriesDayMoved(ev(), form({ date: '2026-07-15' }))).toBe(true);
  expect(seriesDayMoved(ev(), form({ allDay: true }))).toBe(true);
  expect(seriesDayMoved(ev({ allDay: true, startTime: undefined, endTime: undefined }), form({ allDay: true, startTime: undefined, endTime: undefined, endDate: '2026-07-16' }))).toBe(true);
});
