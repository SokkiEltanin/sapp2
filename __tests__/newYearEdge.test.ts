import { wearEvents } from '@/utils/wearSnapshot';
import { normHours, etatMonth } from '@/utils/etat';
import { paycheckTargetMonth } from '@/utils/paycheck';
import { computePayMonths } from '@/utils/workSummary';
import { computeRecords } from '@/utils/records';

const ev = (o: any): any => ({ id: 'x', title: 'Sylwester', date: '2026-12-31', startTime: '20:00', endTime: '03:00', ...o });
const pay = (id: string, date: string, amount: number): any => ({ id, type: 'income', amount, date, note: '[FI] wypłata', tags: ['FI'], createdAt: '', updatedAt: '' });

describe('przełom roku (2026-12-27)', () => {
  it('zegarek: wydarzenie przez północ i wyjazd kilkudniowy nie znikają w trakcie', () => {
    for (const t of ['12:00', '21:00']) expect(wearEvents([ev({})], new Date(`2026-12-31T${t}:00`)).filter((x) => x.day === 'dziś')).toHaveLength(1);
    const trip = ev({ startTime: '18:00', endTime: '10:00', endDate: '2027-01-03' });
    expect(wearEvents([trip], new Date('2027-01-02T15:00:00')).filter((x) => x.day === 'dziś')).toHaveLength(1);
    expect(wearEvents([trip], new Date('2027-01-03T11:00:00')).filter((x) => x.day === 'dziś')).toHaveLength(0);
    expect(wearEvents([ev({ startTime: '10:00', endTime: '11:00' })], new Date('2026-12-31T12:00:00'))).toHaveLength(0);
  });
  it('święto w sobotę zmniejsza wymiar etatu, a godziny nie przekraczają wymiaru', () => {
    expect([normHours({}, '2026-12'), normHours({}, '2027-01'), normHours({}, '2027-05')]).toEqual([160, 152, 144]);
    const m = etatMonth({ id: 'j', name: 'F', payKind: 'etat' } as any, [], new Date('2026-12-31T20:00:00'));
    expect([m.hoursDone, m.hoursTotal]).toEqual([160, 160]);
  });
  it('miesiąc wypłaty: poślizg na 4.01 i „za styczeń” zapłacone w grudniu', () => {
    expect(paycheckTargetMonth({ date: '2027-01-04' }, { payTiming: 'same' })).toBe('2026-12');
    expect(paycheckTargetMonth({ date: '2026-12-30' }, { payTiming: 'same' })).toBe('2026-12');
    expect(paycheckTargetMonth({ date: '2026-12-31', note: 'Wypłata za styczeń' })).toBe('2027-01');
    expect(paycheckTargetMonth({ date: '2027-01-08', note: 'Wypłata za grudzień' })).toBe('2026-12');
  });
  it('dwa przelewy za grudzień po dwóch stronach roku są rozdzielone', () => {
    const [row] = computePayMonths([{ ...pay('a', '2026-12-30', 5000), payMonth: '2026-12' }, pay('b', '2027-01-08', 500)], [], { workPrefix: 'FI' } as any);
    expect(row.amount).toBe(5500);
    expect(row.parts.map((x) => [x.date, x.amount]).sort()).toEqual([['2026-12-30', 5000], ['2027-01-08', 500]]);
  });
  it('zadania odhaczone tuż po północy liczą się do nowego dnia', () => {
    const at = new Date(2027, 0, 1, 0, 30).toISOString();
    const t = (id: string): any => ({ id, title: id, status: 'done', completedAt: at, updatedAt: at });
    expect(computeRecords([], {}, [t('a'), t('b')], []).tasksDay?.date).toBe('2027-01-01');
  });
});
