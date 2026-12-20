import { caughtShiftsNear, guessWorkPrefixes, rateFromShiftTitles, titleLead, titleRate, workPrefixHint } from '@/utils/workPrefixGuess';
import { mapDeviceEvent } from '@/utils/deviceCalendarMap';
import { shiftsForEmployerInMonth } from '@/utils/workSummary';
import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';

const NOW = new Date(2026, 11, 20, 12, 0);
const ev = (id: string, date: string, title: string, startTime?: string, endTime?: string, extra: Partial<CalendarEvent> = {}): CalendarEvent =>
  ({ id, title, date, allDay: !startTime, startTime, endTime, priority: 'normal', createdAt: '2026-01-01', ...extra } as CalendarEvent);
const emp = (over: Partial<Employer> = {}): Employer => ({ id: 'e', name: 'Sphinx', monthlySalary: 0, hoursPerMonth: 0, createdAt: 0, ...over } as Employer);

// Zapis jak w kalendarzu Google dziewczyny usera: godziny w wydarzeniu i w tytule.
const sphinx = ['2026-11-11', '2026-11-13', '2026-11-18', '2026-12-02', '2026-12-09', '2026-12-23'].map((d, i) =>
  ev(`gcal-s${i}`, d, 'SPHINX 12:00-17:00 5H 34 ZŁ/H', '12:00', '17:00'));
const other = [
  ev('gcal-t1', '2026-12-01', 'Trening', '18:00', '19:30'),
  ev('gcal-t2', '2026-12-08', 'Trening', '18:00', '19:30'),
  ev('gcal-d', '2026-12-05', 'Dentysta', '10:00', '10:30'),
  ev('gcal-u', '2026-12-06', 'Urodziny Ani'),
  ev('hol-off-2026-12-25', '2026-12-25', 'Boże Narodzenie'),
];

describe('prefiks pracy podpowiedziany z kalendarza', () => {
  it('pierwsze słowo tytułu', () => {
    expect(titleLead('SPHINX 12:00-17:00 5H 34 ZŁ/H')).toBe('SPHINX');
    expect(titleLead('[JD] 10:00 - 21:00. (11h)')).toBe('[JD]');
    expect(titleLead('Praca: 8-16')).toBe('Praca');
    expect(titleLead('\u200b Zmiana poranna')).toBe('Zmiana');
    expect(titleLead('12-20 sklep')).toBeNull();
    expect(titleLead('')).toBeNull();
  });

  it('SPHINX wygrywa: powtarza się, godziny w tytule; trening tylko 2×, dentysta za krótki', () => {
    const g = guessWorkPrefixes([...sphinx, ...other], [emp()], NOW);
    expect(g).toEqual([{ prefix: 'SPHINX', count: 6, hours: 30 }]);
  });

  it('podpowiedź znika, gdy prefiks już łapie; wraca przy złym prefiksie; odrzucona nie wraca', () => {
    const events = [...sphinx, ...other];
    expect(workPrefixHint(events, emp(), [emp()], NOW)?.prefix).toBe('SPHINX');
    const ok = emp({ workPrefix: 'Sphinx' });
    expect(caughtShiftsNear(events, ok, NOW)).toBe(6);
    expect(workPrefixHint(events, ok, [ok], NOW)).toBeNull();
    const bad = emp({ workPrefix: 'SFINKS' });
    expect(workPrefixHint(events, bad, [bad], NOW)?.prefix).toBe('SPHINX');
    const off = emp({ prefixGuessOff: ['sphinx'] });
    expect(workPrefixHint(events, off, [off], NOW)).toBeNull();
    expect(workPrefixHint(events, emp({ payKind: 'etat' } as Partial<Employer>), [emp()], NOW)).toBeNull();
    expect(workPrefixHint(events, emp({ endDate: '2026-06-30' }), [emp()], NOW)).toBeNull(); // była praca
    expect(workPrefixHint(events, emp({ hidden: true }), [emp()], NOW)).toBeNull();
  });

  it('cudzy prefiks (inny pracodawca) nie jest podpowiadany', () => {
    const a = emp({ id: 'a', workPrefix: 'SPHINX' });
    const b = emp({ id: 'b', name: 'Druga' });
    expect(workPrefixHint([...sphinx, ...other], b, [a, b], NOW)).toBeNull();
  });

  it('wydarzenie z kalendarza telefonu z tym tytułem liczy się po prefiksie', () => {
    const start = new Date(2026, 10, 11, 12, 0);
    const end = new Date(2026, 10, 11, 17, 0);
    const m = mapDeviceEvent({ id: '77', title: 'SPHINX 12:00-17:00 5H 34 ZŁ/H', startDate: start.toISOString(), endDate: end.toISOString(), allDay: false });
    expect(m).toMatchObject({ date: '2026-11-11', startTime: '12:00', endTime: '17:00' });
    const sh = shiftsForEmployerInMonth([m as CalendarEvent], emp({ workPrefix: 'SPHINX' }), '2026-11');
    expect(sh.map((x) => x.hours)).toEqual([5]);
  });

  it('stawka z tytułów zmian', () => {
    expect(titleRate('SPHINX 12:00-17:00 5H 34 ZŁ/H')).toBe(34);
    expect(titleRate('Bar 34,50zl/h')).toBe(34.5);
    expect(titleRate('Kawiarnia 28 PLN / godz.')).toBe(28);
    expect(titleRate('SPHINX 12:00-17:00 5H')).toBeNull();
    expect(titleRate('Wyjazd 2000 zł/h')).toBeNull();
    const events = [...sphinx, ...other];
    expect(rateFromShiftTitles(events, emp({ workPrefix: 'SPHINX' }), NOW)).toBe(34);
    expect(rateFromShiftTitles(events, emp(), NOW)).toBeNull(); // nic nie łapie = nie zgaduje
  });

  it('tytuł ze spacją / niewidocznym znakiem na początku łapie się na prefiks', () => {
    const e1 = ev('g1', '2026-12-02', ' SPHINX 12:00-17:00', '12:00', '17:00');
    const e2 = ev('g2', '2026-12-03', '\u200bSPHINX 12:00-17:00', '12:00', '17:00');
    const sh = shiftsForEmployerInMonth([e1, e2], emp({ workPrefix: 'SPHINX' }), '2026-12');
    expect(sh.map((x) => x.id)).toEqual(['g1', 'g2']);
  });
});

