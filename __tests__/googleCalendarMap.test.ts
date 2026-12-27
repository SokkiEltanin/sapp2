
import { buildEventBody, eventRangeOk, mapEvent as mapBack } from '@/utils/googleCalendarMap';
describe('buildEventBody — zapis z formularza', () => {
  it('cały dzień, wielodniowy: koniec exclusive (+1), w obie strony zgodny z mapEvent', () => {
    const body: any = buildEventBody({ title: 'Urlop', date: '2026-11-20', endDate: '2026-11-23', allDay: true });
    expect(body.start).toEqual({ date: '2026-11-20' });
    expect(body.end).toEqual({ date: '2026-11-24' });
    const back = mapBack({ id: 'x', summary: 'Urlop', ...body });
    expect(back.date).toBe('2026-11-20');
    expect(back.endDate).toBe('2026-11-23');
  });
  it('z godziną: strefa Warszawa, koniec tego samego dnia, kolor Google', () => {
    const body: any = buildEventBody({ title: ' Dentysta ', date: '2026-11-18', startTime: '09:30', endTime: '10:15', allDay: false, color: '#E67C73' });
    expect(body.summary).toBe('Dentysta');
    expect(body.start).toEqual({ dateTime: '2026-11-18T09:30:00', timeZone: 'Europe/Warsaw' });
    expect(body.end).toEqual({ dateTime: '2026-11-18T10:15:00', timeZone: 'Europe/Warsaw' });
    expect(body.colorId).toBe('4');
  });
  it('walidacja: koniec przed początkiem = błąd', () => {
    expect(eventRangeOk({ date: '2026-11-18', startTime: '10:00', endTime: '09:00', allDay: false })).toBe(false);
    expect(eventRangeOk({ date: '2026-11-18', endDate: '2026-11-19', startTime: '22:00', endTime: '02:00', allDay: false })).toBe(true);
    expect(eventRangeOk({ date: '2026-11-18', endDate: '2026-11-17', allDay: true })).toBe(false);
  });
});

describe('opis w HTML i inna strefa (2026-12-27)', () => {
  const ev = (o: object) => mapBack({ id: 'x', summary: 'A', start: { dateTime: '2026-12-27T10:00:00+01:00' }, end: { dateTime: '2026-12-27T11:00:00+01:00' }, ...o } as any);
  test('znaczniki znikają, linki i podział na wiersze zostają', () => {
    expect(ev({ description: 'Hej<br><b>Sala 2</b><ul><li>a</li><li>b &amp; c</li></ul><a href="https://x.pl/1">Link</a> <a href="https://y.pl">https://y.pl</a>' }).description)
      .toBe('Hej\nSala 2\n- a\n- b & c\nLink (https://x.pl/1) https://y.pl');
    expect(ev({ description: 'waga < 5 i > 2 & kawa\n\n\nx' }).description).toBe('waga < 5 i > 2 & kawa\n\n\nx');
  });
  test('godzina z kalendarza w innej strefie jest w czasie telefonu', () => {
    expect(ev({ start: { dateTime: '2026-12-27T23:30:00Z' }, end: { dateTime: '2026-12-28T00:30:00Z' } })).toMatchObject({ date: '2026-12-28', startTime: '00:30', endTime: '01:30' });
  });
  test('nietknięty opis nie idzie do Google', () => {
    const e = { title: 'A', date: '2026-12-27', allDay: true };
    expect('description' in buildEventBody(e, undefined, true)).toBe(false);
    expect(buildEventBody({ ...e, description: '' }, undefined, true).description).toBe('');
  });
});
