import { workingDays, plHolidays, etatMonth, employerPaychecks, detectPaySources, startFromFirstPay, normHours, templateTagPatches } from '@/utils/etat';
import type { Expense } from '@/types/finances';
import type { Employer } from '@/types/work';

const I = (date: string, amount: number, note: string, extra: Partial<Expense> = {}): Expense => ({ id: note + date, type: 'income', amount, date, note, tags: [], source: 'bank', createdAt: '', updatedAt: '', ...extra } as unknown as Expense);
const emp = (p: Partial<Employer>): Employer => ({ id: 'e', name: 'X', monthlySalary: 0, hoursPerMonth: 168, createdAt: 0, payKind: 'etat', ...p });

describe('etat', () => {
  test('święta i dni robocze', () => {
    expect(plHolidays(2026).has('2026-04-06')).toBe(true);   // Poniedziałek Wielkanocny
    expect(plHolidays(2026).has('2026-06-04')).toBe(true);   // Boże Ciało
    expect(plHolidays(2026).has('2026-12-24')).toBe(true);   // Wigilia od 2025
    expect(workingDays('2026-12').length).toBe(21);
    expect(normHours(emp({ startDate: '2026-12-14' }), '2026-12')).toBe(11 * 8);
  });

  const pays = [
    I('2026-10-10', 6100, 'ZAKLADY NOWAK WARSZAWA'), I('2026-11-10', 6200, 'ZAKLADY NOWAK WARSZAWA'),
    I('2026-08-28', 3500, 'STARA FIRMA SP Z O O'), I('2026-09-28', 3500, 'STARA FIRMA SP Z O O'),
    I('2026-11-03', 120, 'MAMA'),
  ];
  test('propozycje szablonu tylko z przelewów oznaczonych jako wypłata (mama się nie łapie)', () => {
    const mama = [I('2026-07-10', 1000, 'KATARZYNA R'), I('2026-08-10', 1000, 'KATARZYNA R'), I('2026-09-10', 1000, 'KATARZYNA R')];
    const tagged = pays.map((p) => (p.note.startsWith('ZAKLADY') ? { ...p, tags: ['wypłata'] } : p));
    const src = detectPaySources([...tagged, ...mama], [{ paySenders: ['stara firma sp z o o'] }]);
    expect(src.map((x) => x.key)).toEqual(['zaklady nowak warszawa']);
    expect(src[0]).toMatchObject({ count: 2, avg: 6150, first: '2026-10-10' });
    expect(startFromFirstPay('2026-10-10')).toBe('2026-09-01');
  });
  test('szablon dopisuje i zdejmuje tag wypłaty', () => {
    const e = emp({ workPrefix: '[PW]' });
    const on = templateTagPatches(pays, e, 'zaklady nowak warszawa', true);
    expect(on.map((p) => p.tags)).toEqual([['wypłata', '[PW]'], ['wypłata', '[PW]']]);
    const tagged = pays.map((p) => ({ ...p, tags: on.find((x) => x.id === p.id)?.tags ?? p.tags }));
    expect(templateTagPatches(tagged, e, 'zaklady nowak warszawa', true)).toEqual([]);
    expect(templateTagPatches(tagged, e, 'zaklady nowak warszawa', false).map((p) => p.tags)).toEqual([[], []]);
  });
  test('wypłaty byłej i aktualnej pracy rozdzielone nadawcą i okresem', () => {
    const cur = emp({ paySenders: ['zaklady nowak warszawa'], startDate: '2026-09-01' });
    const old = emp({ paySenders: ['stara firma sp z o o'], startDate: '2026-03-01', endDate: '2026-08-31' });
    expect(employerPaychecks(pays, cur).map((p) => p.amount)).toEqual([6200, 6100]);
    expect(employerPaychecks(pays, old).map((p) => p.date)).toEqual(['2026-09-28', '2026-08-28']);
    expect(employerPaychecks([...pays, I('2026-12-01', 3500, 'STARA FIRMA SP Z O O')], old)).toHaveLength(2); // > 45 dni po końcu
  });
  test('miesiąc: wymiar, przepracowane, zarobione, następna wypłata', () => {
    const cur = emp({ paySenders: ['zaklady nowak warszawa'], startDate: '2026-09-01' });
    const m = etatMonth(cur, pays, new Date(2026, 11, 7, 12)); // pn 7.12, 4 h dnia
    expect(m.hoursTotal).toBe(160); // 26.12 w sobotę = dzień wolny
    expect(m.daysDone).toBe(4);
    expect(m.hoursDone).toBe(36);
    expect(m.salary).toBe(6150);
    expect(m.earned).toBeCloseTo(6150 * 36 / 160, 1);
    expect(m.nextPay).toMatchObject({ date: '2026-12-10', month: '2026-11', late: false });
  });
  test('wypłata za bieżący miesiąc: następna w tym miesiącu za ten miesiąc, po wpływie — za kolejny', () => {
    const cur = emp({ paySenders: ['zaklady nowak warszawa'], startDate: '2026-09-01', payTiming: 'same' });
    const m = etatMonth(cur, pays, new Date(2026, 11, 7, 12));
    expect(employerPaychecks(pays, cur)[0].month).toBe(pays.filter((p) => p.amount === 6200)[0].date.slice(0, 7));
    expect(m.nextPay?.month).toBe('2026-12');
    const paid = etatMonth(cur, [...pays, I('2026-12-22', 6200, 'ZAKLADY NOWAK WARSZAWA')], new Date(2026, 11, 23, 12));
    expect(paid.nextPay?.month).toBe('2027-01');
  });
});
