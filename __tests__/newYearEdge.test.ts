import { wearEvents } from '@/utils/wearSnapshot';
import { normHours, etatMonth } from '@/utils/etat';
import { paycheckTargetMonth } from '@/utils/paycheck';
import { computePayMonths } from '@/utils/workSummary';
import { computeRecords } from '@/utils/records';
import { employerPaychecks } from '@/utils/etat';
import { workMonthProgress } from '@/utils/workMonth';
import { detectRecurringBills, leftToPay, upcomingPayments } from '@/utils/recurringBills';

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
  it('przelew 31.12 zamiast 1.01 jest za grudzień, nie drugi raz za listopad', () => {
    const emp = { id: 'j', name: 'F', workPrefix: 'FI' } as any;
    const all = [pay('a', '2026-11-01', 4000), pay('b', '2026-12-01', 4100), pay('c', '2026-12-31', 4200)];
    const months = (l: any[], e = emp) => employerPaychecks(l, e).map((p) => p.month);
    expect(months(all)).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(computePayMonths(all, [], emp).map((x) => [x.month, x.amount])).toEqual([['2026-12', 4200], ['2026-11', 4100], ['2026-10', 4000]]);
    // 30.04 zamiast 1.05, a dwa przelewy przed czasem z rzędu też się rozpoznają
    expect(months([pay('a', '2026-03-02', 1), pay('b', '2026-04-01', 1), pay('c', '2026-04-30', 1), pay('d', '2026-05-29', 1)])).toEqual(['2026-05', '2026-04', '2026-03', '2026-02']);
    // kto płaci zawsze pod koniec miesiąca, a także pierwsza w życiu wypłata: bez zmian
    expect(months([pay('a', '2026-10-30', 1), pay('b', '2026-11-30', 1), pay('c', '2026-12-30', 1)])).toEqual(['2026-11', '2026-10', '2026-09']);
    expect(months([pay('c', '2026-12-31', 1)])).toEqual(['2026-11']);
    // ręczny wybór wygrywa
    expect(months([all[0], all[1], { ...all[2], payMonth: '2026-11' }])[0]).toBe('2026-11');
  });
  it('miesiąc opłacony przed czasem: następna wypłata jest za kolejny', () => {
    const all = [pay('a', '2026-11-01', 4000), pay('b', '2026-12-01', 4100), pay('c', '2026-12-31', 4200)];
    for (const [day, month, date] of [['2026-12-31T20:00:00', '2027-01', '2027-02-01'], ['2027-01-02T10:00:00', '2027-01', '2027-02-01']]) {
      const m = etatMonth({ id: 'j', name: 'F', payKind: 'etat', workPrefix: 'FI' } as any, all, new Date(day));
      expect([m.nextPay?.month, m.nextPay?.date, m.nextPay?.late]).toEqual([month, date, false]);
    }
    const sh = (d: string): any => ({ id: d, title: '[FI] 8:00-16:00', date: d, startTime: '08:00', endTime: '16:00' });
    const ev2 = ['2026-10-05', '2026-11-05', '2026-12-07', '2026-12-08', '2027-01-04', '2027-01-05', '2027-01-06'].map(sh);
    const w = workMonthProgress({ id: 'j', name: 'F', workMode: 'calendar', workPrefix: '[FI]' } as any, ev2, all.map((e) => ({ ...e, tags: ['[FI]'] })), new Date('2026-12-31T20:00:00'));
    expect(w?.nextPay?.month).toBe('2027-01');
  });
  it('potrącenie z wypłaty nie jest rachunkiem, a zaległa opłata z grudnia zostaje do zapłacenia w styczniu', () => {
    const ded = (m: string): any => ({ id: m, type: 'expense', amount: 89, date: `${m}-28`, storeName: 'LuxMed', note: 'LuxMed (z wypłaty)', tags: ['potrącenie'], fvOverride: 'fixed', payroll: { emp: 'j', ded: 'd', month: m, side: 'expense' } });
    const now = new Date('2027-01-01T09:00:00');
    expect(detectRecurringBills(['2026-09', '2026-10', '2026-11', '2026-12'].map(ded), [], [], now)).toEqual([]);
    const sub = (id: string, amount: number, next: string, x = {}): any => ({ id, name: id, amount, billingCycle: 'monthly', nextBillingDate: next, reminderDaysBefore: 0, active: true, createdAt: '', updatedAt: '', ...x });
    // internet 31.12 nieopłacony → w styczniu dwa razy (zaległy i 31.01); drugi 5.01 raz; roczny w lutym wcale
    expect(leftToPay([], [sub('Internet', 59, '2026-12-31', { billingDay: 31 }), sub('Netflix', 49, '2027-01-05'), sub('Polisa', 640, '2027-02-02', { billingCycle: 'yearly' })], now)).toEqual({ sum: 167, count: 3 });
    // czynsz 1. dnia: 1.01 bez przelewu to „dziś”, nie luty
    const rent = ['2026-10-01', '2026-11-01', '2026-12-01'].map((d): any => ({ id: d, type: 'expense', amount: 1800, date: d, storeName: 'Najem mieszkania', tags: [] }));
    expect(upcomingPayments(rent, [], now).map((p) => p.dueDate)).toEqual(['2027-01-01']);
  });
  it('zadania odhaczone tuż po północy liczą się do nowego dnia', () => {
    const at = new Date(2027, 0, 1, 0, 30).toISOString();
    const t = (id: string): any => ({ id, title: id, status: 'done', completedAt: at, updatedAt: at });
    expect(computeRecords([], {}, [t('a'), t('b')], []).tasksDay?.date).toBe('2027-01-01');
  });
});
