import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';
import type { Expense } from '@/types/finances';
import { endBefore, followingBody, type GMaster } from '@/utils/seriesSplit';
import { moveEnd, seriesPatch } from '@/utils/googleCalendarMap';
import { jobCalendar } from '@/utils/workLeave';
import { shiftHours } from '@/utils/workEvents';
import { shiftsForEmployerInMonth } from '@/utils/workSummary';
import { etatMonth } from '@/utils/etat';
import { workMonthProgress } from '@/utils/workMonth';
import { parseTaskWhen } from '@/utils/taskWhen';

// Znaleziska z przeglądu Pracy, zadań i kalendarza (2027-01-02).
const TZ = 'Europe/Warsaw';
const master = (until: string): GMaster => ({ id: 's', summary: 'Basen', start: { dateTime: '2027-01-04T10:00:00+01:00', timeZone: TZ }, end: { dateTime: '2027-01-04T11:00:00+01:00', timeZone: TZ }, recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=${until}`] } as GMaster);
const before = (date: string): CalendarEvent => ({ id: 'gcal-s', seriesId: 's', title: 'Basen', date, startTime: '10:00', endTime: '11:00', allDay: false, priority: 'normal', createdAt: '' });
const form = (date: string, a: string, b: string) => ({ title: 'Basen', description: '', date, startTime: a, endTime: b, allDay: false });
const untilOf = (r: unknown) => String((r as string[])[0]).match(/UNTIL=([^;]+)/)?.[1];

test('drugie „To i następne” nie przywraca uciętego dnia', () => {
  const cut = endBefore(master('20271231T225959Z'), { dateTime: '2027-02-15T10:00:00+01:00' });
  expect(untilOf(cut)).toBe('20270214T225959Z');
  // starsze cięcie „minus sekunda” (15.02 9:59:59): po zmianie godziny 15.02 dalej nie należy do serii
  const b = followingBody(before('2027-02-08'), form('2027-02-08', '11:00', '12:00'), master('20270215T085959Z'), { dateTime: '2027-02-08T10:00:00+01:00' }, 0, TZ)!;
  expect(untilOf(b.recurrence)).toBe('20270214T225959Z');
});
test('zmiana godziny całej serii przenosi też jej koniec', () => {
  const p = (until: string) => untilOf(seriesPatch(before('2027-01-11'), form('2027-01-11', '12:00', '13:00'), '2027-01-04T10:00:00+01:00', TZ, [`RRULE:FREQ=WEEKLY;UNTIL=${until}`]).recurrence);
  expect(p('20270215T090000Z')).toBe('20270215T225959Z'); // koniec = ostatnie wydarzenie, zostaje
  expect(p('20270215T085959Z')).toBe('20270214T225959Z'); // ucięta przed 15.02
  expect(seriesPatch(before('2027-01-11'), { ...form('2027-01-11', '10:00', '11:00'), title: 'Sauna' }, undefined, TZ, ['RRULE:FREQ=WEEKLY'])).toEqual({ summary: 'Sauna' });
});
test('data końca wybrana ręcznie zostaje, nocka dalej sama wraca na ten sam dzień', () => {
  expect(moveEnd({ date: '2027-01-08', endDate: '2027-01-09', startTime: '18:00', endTime: '19:00' }, '20:00')).toEqual({ endTime: '20:00' });
  expect(moveEnd({ date: '2027-01-08', endDate: '2027-01-09', startTime: '22:00', endTime: '06:00' }, '23:00')).toEqual({ endTime: '23:00', endDate: undefined });
});

let n = 0;
const ev = (title: string, date: string, x: Partial<CalendarEvent> = {}): CalendarEvent => ({ id: `e${++n}`, title, date, allDay: !x.startTime, priority: 'normal', createdAt: '', ...x });
const emp = (x: Partial<Employer> = {}): Employer => ({ id: 'j', name: 'ABC', workPrefix: '[ABC]', monthlySalary: 0, hoursPerMonth: 0, rateMode: 'fixed', hourlyRate: 30, createdAt: 0, ...x });

test('dwie umowy z tym samym znakiem: każda ma tylko swój okres', () => {
  const all = ['2026-12-10', '2026-12-20', '2027-01-05'].map((d) => ev('[ABC] 06:30-14:30', d));
  const days = (e: Employer) => jobCalendar(all, e).work.map((x) => x.date);
  expect(days(emp({ endDate: '2026-12-15' }))).toEqual(['2026-12-10']);
  expect(days(emp({ startDate: '2026-12-16' }))).toEqual(['2026-12-20', '2027-01-05']);
});
test('poprawka jednego dnia urlopu nie rusza reszty', () => {
  const u = ev('[ABC] urlop', '2027-01-11', { endDate: '2027-01-15' });
  const r = jobCalendar([u], emp({ shiftEdits: { [`${u.id}@2027-01-13`]: { off: true } } })).leave;
  expect(r.map((l) => l.off)).toEqual([false, false, true, false, false]);
});
test('etat: wypłata w niedzielę = dzień roboczy wcześniej', () => {
  const pay = (date: string): Expense => ({ id: date, type: 'income', amount: 6000, date, note: 'ZAKLADY NOWAK', tags: [], source: 'bank', createdAt: '' } as unknown as Expense);
  const e = emp({ payKind: 'etat', paySenders: ['zaklady nowak'], workPrefix: undefined } as Partial<Employer>);
  expect(etatMonth(e, [pay('2026-10-10'), pay('2026-11-10'), pay('2026-12-10')], new Date(2027, 0, 2, 12)).nextPay?.date).toBe('2027-01-08');
});
test('nocka w noc zmiany czasu kończy się o 6:00', () => {
  const p = workMonthProgress(emp(), [ev('[ABC]', '2027-03-27', { startTime: '22:00', endTime: '06:00', endDate: '2027-03-28' })], [], new Date(2027, 2, 28, 4));
  expect(p.live?.end.getHours()).toBe(6);
  expect(p.live?.hours).toBe(7);
});
test('zmiana czasu: nocka w październiku ma 9 h, w marcu 7 h; zwykła i dzienna bez zmian', () => {
  const night = (d: string, x = {}) => ({ ...ev('[ABC]', d, { startTime: '22:00', endTime: '06:00', ...x }) });
  expect(shiftHours(night('2027-10-30'))).toBe(9);
  expect(shiftHours(night('2027-03-27'))).toBe(7);
  expect(shiftHours(night('2027-10-29'))).toBe(8);
  expect(shiftHours(ev('[ABC] 22:00-6:00', '2027-10-30', { startTime: undefined, endTime: undefined }))).toBe(9);
  expect(shiftHours(ev('[ABC]', '2027-10-31', { startTime: '08:00', endTime: '16:00' }))).toBe(8);
  const list = shiftsForEmployerInMonth([night('2027-10-30'), night('2027-10-20', { id: 'x' })], emp(), '2027-10');
  expect(list.map((s) => [s.hours, s.clock])).toEqual([[8, undefined], [9, 60]]);
  const live = workMonthProgress(emp(), [night('2027-10-30')], [], new Date(2027, 9, 31, 5)).live!;
  expect([live.doneH, live.hours, live.end.getHours()]).toEqual([8, 9, 6]);
  // ręczna poprawka godzin wygrywa
  expect(shiftsForEmployerInMonth([{ ...night('2027-10-30'), id: 'n' }], emp({ shiftEdits: { n: { hours: 8 } } }), '2027-10')[0]).toMatchObject({ hours: 8 });
});
test('„na 4” to osoby, nie godzina w nocy', () => {
  const now = new Date(2027, 0, 4, 12);
  expect(parseTaskWhen('Zarezerwować stolik na 4', now)).toBeNull();
  expect(parseTaskWhen('Taksówka jutro na 4', now)?.time).toEqual({ h: 4, m: 0 });
  expect(parseTaskWhen('Fryzjer na 16', now)?.time).toEqual({ h: 16, m: 0 });
});
