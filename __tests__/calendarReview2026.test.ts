// 2026-12-26 — przegląd kalendarza i zadań.
import { buildEventBody, mapEvent, moveDate, moveEnd, moveStart, nextHourSpan } from '@/utils/googleCalendarMap';

const f = (p: object = {}) => ({ date: '2026-12-10', startTime: '22:00', endTime: '23:00', ...p });

test('koniec po północy = następny dzień, i z powrotem', () => {
  expect(moveEnd(f(), '06:00')).toEqual({ endTime: '06:00', endDate: '2026-12-11' });
  expect(moveEnd(f({ endDate: '2026-12-11', endTime: '06:00' }), '23:30')).toEqual({ endTime: '23:30', endDate: undefined });
  expect(moveEnd(f({ endDate: '2026-12-14' }), '06:00')).toEqual({ endTime: '06:00' });
});
test('zmiana początku zachowuje długość przez północ', () => {
  expect(moveStart(f(), '23:30')).toEqual({ startTime: '23:30', endTime: '00:30', endDate: '2026-12-11' });
  expect(moveStart(f({ endDate: '2026-12-11', endTime: '06:00' }), '08:00')).toEqual({ startTime: '08:00', endTime: '16:00', endDate: undefined });
});
test('przesunięcie dat przez zmianę czasu nie gubi dnia', () => {
  expect(moveDate(f({ date: '2026-03-28', endDate: '2026-03-30' }), '2026-10-24')).toEqual({ date: '2026-10-24', endDate: '2026-10-26' });
});
test('nowe wydarzenie późnym wieczorem', () => {
  expect(nextHourSpan('2026-12-10', new Date('2026-12-10T22:30:00'))).toEqual({ date: '2026-12-10', startTime: '23:00', endTime: '00:00', endDate: '2026-12-11' });
  expect(nextHourSpan('2026-12-10', new Date('2026-12-10T23:30:00'))).toEqual({ date: '2026-12-11', startTime: '00:00', endTime: '01:00', endDate: undefined });
  expect(nextHourSpan('2026-12-20', new Date('2026-12-10T10:30:00'))).toMatchObject({ date: '2026-12-20', startTime: '11:00', endTime: '12:00' });
});
test('zmiana godzinowego na całodniowe kasuje godzinę w Google', () => {
  const b: any = buildEventBody({ title: 'x', date: '2026-12-10', allDay: true }, undefined, true);
  expect(b.start).toEqual({ date: '2026-12-10', dateTime: null, timeZone: null });
  expect(b.end).toEqual({ date: '2026-12-11', dateTime: null, timeZone: null });
  expect((buildEventBody({ title: 'x', date: '2026-12-10', allDay: true }) as any).start).toEqual({ date: '2026-12-10' });
});
test('to samo wydarzenie pobrane dwa razy jest identyczne', () => {
  const e = { id: 'a', start: { dateTime: '2026-12-10T10:00:00+01:00' }, end: { dateTime: '2026-12-10T11:00:00+01:00' } };
  expect(mapEvent(e)).toEqual(mapEvent(e));
  expect(mapEvent(e).createdAt).toBe('2026-12-10T10:00:00+01:00');
});
