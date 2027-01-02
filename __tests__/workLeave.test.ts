import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';
import { hasLeavePrefix, isLeaveEvent, isWorkEvent } from '@/utils/workEvents';
import { jobCalendar, leaveExamples, leaveYear } from '@/utils/workLeave';
import { computePayMonths, shiftsForEmployerInMonth, workHistory } from '@/utils/workSummary';
import { upcomingShifts, workMonthProgress, workMonthsAhead } from '@/utils/workMonth';
import { computeWorkRate } from '@/utils/workRate';
import { guessWorkPrefixes } from '@/utils/workPrefixGuess';
import type { Expense } from '@/types/finances';

let n = 0;
const ev = (title: string, date: string, x: Partial<CalendarEvent> = {}): CalendarEvent => ({ id: `e${++n}`, title, date, allDay: !x.startTime, priority: 'normal', createdAt: '', ...x });
const emp = (x: Partial<Employer> = {}): Employer => ({ id: 'j', name: 'ABC', workPrefix: '[ABC]', monthlySalary: 0, hoursPerMonth: 0, rateMode: 'fixed', hourlyRate: 30, createdAt: 0, ...x });
const shift = (d: string) => ev('[ABC] 06:30-14:30', d);
const day = (title: string, x: Partial<CalendarEvent> = {}, e: Partial<Employer> = {}, more: CalendarEvent[] = []) => jobCalendar([shift('2027-01-04'), shift('2027-01-05'), shift('2027-01-07'), ...more, ev(title, '2027-01-12', x)], emp(e));

describe('co jest urlopem', () => {
  test.each([['[UABC]', true], ['[uabc] 4h', true], ['U[ABC]', true], ['[U ABC]', true], ['[ABC] urlop', true], ['Urlop [ABC]', true], ['[ABC] 06:30-14:30', false],
    ['[ABC] powrót z urlopu 8:00-16:00', false], ['urlop Kasi', false], ['[UABCD]', false], ['[ABC] urlopowicze 8:00-16:00', false]])('%s → %s', (t, yes) => {
    expect(isLeaveEvent(ev(t, '2027-01-04'), emp())).toBe(yes);
  });
  test('znak bez nawiasu: wielkość liter chroni zwykłe słowa', () => {
    expect([hasLeavePrefix('UBISTRO', 'BISTRO'), hasLeavePrefix('U BISTRO 4h', 'BISTRO'), hasLeavePrefix('UBISTRO', 'bistro')]).toEqual([true, true, true]);
    expect([hasLeavePrefix('Urząd skarbowy', 'Rząd'), hasLeavePrefix('Ul. Polna', 'L'), hasLeavePrefix('u lekarza', 'Lekarz')]).toEqual([false, false, false]);
  });
  test('urlop z godzinami nie jest zmianą, chyba że wyłączony albo „To zmiana”', () => {
    const e = ev('[ABC] urlop 8:00-16:00', '2027-01-04');
    expect([isWorkEvent(e, emp()), isWorkEvent(e, emp({ leaveOff: true })), isWorkEvent(e, emp({ shiftEdits: { [e.id]: { on: true } } }))]).toEqual([false, true, true]);
  });
  test('„[UABC]” nie jest proponowane jako nowa praca', () => {
    const xs = ['2027-01-04', '2027-01-05', '2027-01-07', '2027-01-08', '2027-01-11'].map((d) => ev('[UABC] 08:00-16:00', d));
    expect(guessWorkPrefixes(xs, [emp()], new Date(2027, 0, 10))).toEqual([]);
  });
});

describe('godziny urlopu', () => {
  const h = (title: string, x?: Partial<CalendarEvent>) => { const l = day(title, x).leave[0]; return [l.hours, l.days]; };
  test('bez godzin = zwykła zmiana, reszta z tytułu', () => {
    expect(h('[UABC]')).toEqual([8, 1]);
    expect(h('[ABC] urlop 4h')).toEqual([4, 0.5]);
    expect(h('[ABC] urlop 2,5 h')).toEqual([2.5, 0.31]);
    expect(h('[ABC] urlop 10:00-14:00')).toEqual([4, 0.5]);
    expect(h('[ABC] urlop 10-14.02')).toEqual([8, 1]); // to daty
    expect(h('[ABC] urlop 10.02-14.02')).toEqual([8, 1]);
  });
  test('godziny wydarzenia: pół dnia tak, domyślna godzina Google nie', () => {
    expect(h('[UABC]', { startTime: '08:00', endTime: '12:00' })).toEqual([4, 0.5]);
    expect(h('[UABC]', { startTime: '09:00', endTime: '10:00' })).toEqual([8, 1]);
  });
  test('kilka dni: bez weekendów i świąt, ze zmianą wpisaną w sobotę', () => {
    expect(day('[UABC]', { date: '2027-01-04', endDate: '2027-01-11' }).leave.map((l) => l.date.slice(8))).toEqual(['04', '05', '07', '08', '11']);
    expect(day('[UABC]', { date: '2027-01-08', endDate: '2027-01-11' }, {}, [shift('2027-01-09')]).leave.map((l) => l.date.slice(8))).toEqual(['08', '09', '11']);
  });
});

describe('wypłata', () => {
  const sum = (e: Partial<Employer>, xs: CalendarEvent[]) => shiftsForEmployerInMonth(xs, emp(e), '2027-01').reduce((a, x) => a + x.hours, 0);
  const week = [shift('2027-01-04'), shift('2027-01-05'), shift('2027-01-07')];
  test('płatny wchodzi do godzin, bezpłatny nie', () => {
    expect(sum({}, [...week, ev('[UABC]', '2027-01-08')])).toBe(32);
    expect(sum({ leavePaid: false }, [...week, ev('[UABC]', '2027-01-08')])).toBe(24);
    expect(sum({}, [...week, ev('[ABC] urlop bezpłatny', '2027-01-08')])).toBe(24);
  });
  test('zmiana została w grafiku: dzień nie liczy się dwa razy', () => {
    expect(sum({}, [...week, ev('[UABC]', '2027-01-07')])).toBe(24);
    expect(sum({ leavePaid: false }, [...week, ev('[UABC]', '2027-01-07')])).toBe(16);
    expect(sum({}, [...week, ev('[ABC] urlop 4h', '2027-01-07')])).toBe(24);
    expect(sum({}, [...week, ev('[UABC]', '2027-01-08'), ev('[ABC] urlop', '2027-01-08')])).toBe(32);
  });
  test('poprawki: nie licz i inne godziny', () => {
    const l = ev('[UABC]', '2027-01-08');
    expect(sum({ shiftEdits: { [l.id]: { off: true } } }, [...week, l])).toBe(24);
    expect(sum({ shiftEdits: { [l.id]: { hours: 6 } } }, [...week, l])).toBe(30);
  });
  test('ten sam wynik we wszystkich miejscach', () => {
    const xs = [...week, ev('[UABC]', '2027-01-08')], now = new Date(2027, 0, 8, 7);
    const p = workMonthProgress(emp(), xs, [], now);
    expect([p.hoursPlanned, p.hoursDone, p.nextPay?.amount]).toEqual([32, 32, 960]);
    expect(workMonthsAhead(emp(), xs, 30, now, 1)[0]).toMatchObject({ hours: 32, shifts: 3, leave: 1, pay: 960 });
    expect(workHistory([], xs, emp(), new Date(2027, 0, 9))[0]).toMatchObject({ hours: 32, shifts: 3 });
    expect(upcomingShifts(emp(), xs, new Date(2027, 0, 7, 6))).toHaveLength(1);
    const pay = [{ id: 'p', type: 'income', amount: 1120, date: '2027-02-10', note: '[ABC] wypłata', tags: ['wypłata', '[ABC]'] } as unknown as Expense];
    const e = emp({ rateMode: 'pay' });
    expect(computePayMonths(pay, xs, e)[0].hours).toBe(32);
    expect(computeWorkRate(e, xs, pay, new Date(2027, 1, 12)).rate).toBe(35);
  });
});

test('rok: wykorzystane, zaplanowane, zostaje, terminy', () => {
  const xs = [shift('2027-01-04'), ev('[UABC]', '2026-12-29'), ev('[UABC]', '2027-01-07', { endDate: '2027-01-08' }), ev('[ABC] urlop 4h', '2027-01-12'), ev('[UABC]', '2027-07-05', { endDate: '2027-07-16' })];
  const y = leaveYear(xs, emp({ leaveDays: 20 }), '2027-01-12');
  expect(y).toMatchObject({ used: 2.5, planned: 10, left: 7.5 });
  expect(y.periods.map((p) => [p.from, p.to, p.days])).toEqual([['2027-01-07', '2027-01-08', 2], ['2027-01-12', '2027-01-12', 0.5], ['2027-07-05', '2027-07-16', 10]]);
  expect(leaveYear(xs, emp(), '2027-01-12').left).toBeNull();
  const free = leaveYear([...xs, ev('[ABC] urlop bezpłatny', '2027-01-11')], emp({ leaveDays: 20 }), '2027-01-12'); // nie schodzi z puli
  expect([free.used, free.periods.length]).toEqual([2.5, 4]);
  expect(leaveYear(xs, emp({ payKind: 'etat', etatFraction: 0.5 }), '2027-01-12').used).toBe(3); // 4 h to cały dzień przy pół etatu
});

test('podpowiedź, co wpisać', () => {
  expect(leaveExamples('[ABC]')).toEqual(['[UABC]', '[ABC] urlop']);
  expect(leaveExamples('BISTRO')).toEqual(['UBISTRO', 'BISTRO urlop']);
});
