import { canSplit, endBefore, followingBody, type GMaster } from '@/utils/seriesSplit';
import type { CalendarEvent } from '@/types/calendar';

const mockStore: Record<string, string> = { gcal_access_token: 't' };
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: async (k: string) => mockStore[k] ?? null, setItem: async () => {}, removeItem: async () => {} } }));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/services/googleAuth', () => ({ calendarConnected: async () => true, configureGoogle: async () => {} }));

const TZ = 'Europe/Warsaw';
const master = (rule: string, o = {}): GMaster => ({ id: 's', summary: 'Angielski', location: 'Szkoła', start: { dateTime: '2026-01-13T17:00:00+01:00', timeZone: TZ }, end: { dateTime: '2026-01-13T18:00:00+01:00', timeZone: TZ }, recurrence: [rule], organizer: { self: true }, ...o });
const ev = (o: Partial<CalendarEvent> = {}): CalendarEvent => ({ id: 'gcal-s_1', seriesId: 's', title: 'Angielski', date: '2026-07-14', startTime: '17:00', endTime: '18:00', allDay: false, priority: 'normal', color: '#039BE5', createdAt: '', ...o } as CalendarEvent);
const form = (o = {}) => ({ title: 'Angielski', description: '', date: '2026-07-14', startTime: '17:00', endTime: '18:00', allDay: false, color: '#039BE5', ...o });
const at = { dateTime: '2026-07-14T17:00:00+02:00', timeZone: TZ };

test('stara seria kończy się sekundę przed tym wydarzeniem', () => {
  expect(endBefore(master('RRULE:FREQ=WEEKLY;COUNT=40;BYDAY=TU'), at)).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20260714T145959Z']);
  expect(endBefore(master('RRULE:FREQ=DAILY;UNTIL=20261231'), { date: '2026-03-01' })).toEqual(['RRULE:FREQ=DAILY;UNTIL=20260228']);
});
test('sam tytuł: reszta z serii, zostaje tyle razy, ile było', () => {
  const b = followingBody(ev(), form({ title: 'Niemiecki' }), master('RRULE:FREQ=WEEKLY;COUNT=40;BYDAY=TU'), at, 26, TZ)!;
  expect(b).toMatchObject({ summary: 'Niemiecki', location: 'Szkoła', start: at, recurrence: ['RRULE:FREQ=WEEKLY;COUNT=14;BYDAY=TU'] });
  expect(new Date((b.end as any).dateTime).toISOString()).toBe('2026-07-14T16:00:00.000Z');
});
test('nowy dzień i godzina: reguła idzie za dniem, koniec serii nie ucina ostatniego', () => {
  const b = followingBody(ev(), form({ date: '2026-07-15', startTime: '19:00', endTime: '20:30' }), master('RRULE:FREQ=WEEKLY;UNTIL=20261229T160000Z;BYDAY=TU', { }), at, 0, TZ)!;
  expect(b.start).toMatchObject({ dateTime: '2026-07-15T19:00:00' });
  expect(b.end).toMatchObject({ dateTime: '2026-07-15T20:30:00' });
  expect(b.recurrence).toEqual(['RRULE:FREQ=WEEKLY;UNTIL=20261230T225959Z;BYDAY=WE']);
});
test('kilka dni w tygodniu albo „drugi wtorek”: dnia nie da się przesunąć, godzinę tak', () => {
  for (const rule of ['RRULE:FREQ=WEEKLY;BYDAY=TU,TH', 'RRULE:FREQ=MONTHLY;BYDAY=2TU']) {
    expect(followingBody(ev(), form({ date: '2026-07-15' }), master(rule), at, 0, TZ)).toBeNull();
    expect(followingBody(ev(), form({ startTime: '18:00', endTime: '19:00' }), master(rule), at, 0, TZ)!.recurrence).toEqual([rule]);
  }
});
test('przesunięte osobno wydarzenie: nietknięty dzień wraca do dnia serii', () => {
  const b = followingBody(ev({ date: '2026-07-16' }), form({ date: '2026-07-16', title: 'X' }), master('RRULE:FREQ=WEEKLY;BYDAY=TU'), at, 0, TZ)!;
  expect(b.start).toEqual(at);
});
test('cały dzień', () => {
  const m = master('RRULE:FREQ=YEARLY', { start: { date: '2020-07-14' }, end: { date: '2020-07-15' } });
  const e = ev({ allDay: true, startTime: undefined, endTime: undefined });
  const f = { ...form({ allDay: true, date: '2026-07-20' }), startTime: undefined, endTime: undefined };
  expect(followingBody(e, f, m, { date: '2026-07-14' }, 0, TZ)).toMatchObject({ start: { date: '2026-07-20' }, end: { date: '2026-07-21' }, recurrence: ['RRULE:FREQ=YEARLY'] });
});
test('cudza seria albo dopisane daty → bez podziału', () => {
  expect(canSplit(master('RRULE:FREQ=DAILY'))).toBe(true);
  expect(canSplit(master('RRULE:FREQ=DAILY', { organizer: {} }))).toBe(false);
  expect(canSplit(master('RRULE:FREQ=DAILY', { recurrence: ['RRULE:FREQ=DAILY', 'RDATE:20260101'] }))).toBe(false);
});

describe('zapis w Google', () => {
  const { googleCalendarService: g } = require('@/services/googleCalendarService');
  const calls: string[] = [];
  let cutOk = true;
  beforeEach(() => {
    calls.length = 0; cutOk = true;
    (globalThis as any).fetch = async (url: string, o: any = {}) => {
      const path = url.split('/primary/events')[1], method = o.method ?? 'GET';
      calls.push(`${method} ${path.split('?')[0]}`);
      const ok = !(method === 'PATCH' && !cutOk);
      const json = path === '/s' ? master('RRULE:FREQ=WEEKLY;COUNT=40;BYDAY=TU') : path === '/s_1' ? { originalStartTime: at }
        : path.startsWith('/s/instances') ? { items: [{ originalStartTime: { dateTime: '2026-07-07T17:00:00+02:00' } }, { originalStartTime: at }] } : { id: 'nowa' };
      if (method === 'POST') expect(JSON.parse(o.body).recurrence).toEqual(['RRULE:FREQ=WEEKLY;COUNT=39;BYDAY=TU']);
      return { ok, status: ok ? 200 : 500, json: async () => json };
    };
  });
  test('najpierw nowa seria, potem koniec starej', async () => {
    expect(await g.saveFollowing(ev(), form({ title: 'X' }))).toBe('ok');
    expect(calls.slice(-2)).toEqual(['POST ', 'PATCH /s']);
  });
  test('stara nie dała się skrócić → nowa znika', async () => {
    cutOk = false;
    expect(await g.saveFollowing(ev(), form({ title: 'X' }))).toBe('fail');
    expect(calls.at(-1)).toBe('DELETE /nowa');
  });
  test('usunięcie od tego dnia tylko skraca serię', async () => {
    expect(await g.deleteFollowing(ev())).toBe('ok');
    expect(calls.filter((c) => !c.startsWith('GET'))).toEqual(['PATCH /s']);
  });
});
