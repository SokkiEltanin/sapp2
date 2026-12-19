import { mapDeviceEvent, withoutDuplicates, isDeviceEvent } from '@/utils/deviceCalendarMap';
import type { CalendarEvent } from '@/types/calendar';

describe('kalendarze telefonu → wydarzenia appki', () => {
  it('wydarzenie z godziną: czas lokalny, kolor kalendarza, id z początkiem (powtórzenia)', () => {
    const s = new Date(2026, 10, 6, 10, 0), e = new Date(2026, 10, 6, 18, 30);
    const m = mapDeviceEvent({ id: '42', title: ' Praca ', startDate: s.toISOString(), endDate: e.toISOString(), allDay: false }, '#ff8800')!;
    expect(m).toMatchObject({ date: '2026-11-06', startTime: '10:00', endTime: '18:30', allDay: false, title: 'Praca', color: '#ff8800' });
    expect(m.endDate).toBeUndefined();
    expect(m.id).toBe(`dev-42-${s.getTime()}`);
    expect(isDeviceEvent(m)).toBe(true);
  });

  it('zmiana przez północ ma dzień końca', () => {
    const m = mapDeviceEvent({ id: '1', title: 'Nocka', startDate: new Date(2026, 10, 6, 22, 0), endDate: new Date(2026, 10, 7, 6, 0), allDay: false })!;
    expect(m).toMatchObject({ date: '2026-11-06', endDate: '2026-11-07', startTime: '22:00', endTime: '06:00' });
  });

  it('całodniowe: data UTC, koniec wyłączny', () => {
    expect(mapDeviceEvent({ id: '2', title: 'Urlop', startDate: '2026-11-06T00:00:00.000Z', endDate: '2026-11-07T00:00:00.000Z', allDay: true })).toMatchObject({ date: '2026-11-06', allDay: true });
    expect(mapDeviceEvent({ id: '2', title: 'Urlop', startDate: '2026-11-06T00:00:00.000Z', endDate: '2026-11-07T00:00:00.000Z', allDay: true })?.endDate).toBeUndefined();
    expect(mapDeviceEvent({ id: '3', title: 'Wyjazd', startDate: '2026-11-06T00:00:00.000Z', endDate: '2026-11-09T00:00:00.000Z', allDay: true })).toMatchObject({ date: '2026-11-06', endDate: '2026-11-08' });
  });

  it('odwołane i bez daty pomija', () => {
    expect(mapDeviceEvent({ id: '4', title: 'x', startDate: new Date(2026, 0, 1), endDate: new Date(2026, 0, 1, 1), allDay: false, status: 'canceled' })).toBeNull();
    expect(mapDeviceEvent({ id: '5', title: 'x', startDate: 'zła', endDate: 'zła', allDay: false })).toBeNull();
  });

  it('bez dubli z Google i między kalendarzami', () => {
    const ev = (id: string, title: string): CalendarEvent => ({ id, title, date: '2026-11-06', startTime: '10:00', endTime: '18:00', allDay: false, priority: 'normal', createdAt: '' } as CalendarEvent);
    const google = [ev('gcal-a', 'Praca')];
    const device = [ev('dev-1', 'praca '), ev('dev-2', 'Siłownia'), ev('dev-3', 'Siłownia')];
    expect(withoutDuplicates(device, google).map((e) => e.id)).toEqual(['dev-2']);
  });
});
