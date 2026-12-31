import type { Employer } from '@/types/work';
import type { Expense } from '@/types/finances';
import { etatMonth } from '@/utils/etat';
import { fixedSalary, workMonthProgress } from '@/utils/workMonth';

// Nowa osoba bez historii (2026-12-31): wpisana pensja działa do pierwszej prawdziwej wypłaty.
const emp = (p: Partial<Employer> = {}): Employer => ({ id: 'e', name: 'X', monthlySalary: 0, hoursPerMonth: 168, createdAt: 0, payKind: 'etat', startSalary: 5000, paySenders: ['firma testowa'], ...p });
const pay = (date: string, amount: number) => ({ id: date, type: 'income', date, amount, storeName: 'Firma Testowa', note: 'Firma Testowa', tags: ['wypłata'] } as unknown as Expense);
const at = (d: string) => new Date(`${d}T12:00:00`);

test('etat: pensja, stawka i najbliższa wypłata bez historii; żadnej „spóźnionej”', () => {
  const late = etatMonth(emp(), [], at('2026-12-30'));
  expect(late).toMatchObject({ salary: 5000, salarySource: 'umowa' });
  expect(late.earned).toBeGreaterThan(4000);
  expect(late.nextPay).toMatchObject({ date: '2027-01-10', month: '2026-12', amount: 5000, late: false });
  expect(etatMonth(emp(), [], at('2027-01-05')).nextPay).toMatchObject({ date: '2027-01-10', month: '2026-12', late: false });
  expect(etatMonth(emp({ payTiming: 'same' }), [], at('2026-12-30')).nextPay).toMatchObject({ date: '2027-01-10', late: false });
});

test('po pierwszym wpływie liczy się wpływ, nie wpisana kwota', () => {
  expect(etatMonth(emp(), [pay('2027-01-08', 4321)], at('2027-01-15'))).toMatchObject({ salary: 4321, salarySource: 'wypłaty' });
});

test('nic nie wpisane = jak dotąd', () => {
  expect(etatMonth(emp({ startSalary: undefined }), [], at('2026-12-30'))).toMatchObject({ salary: 0, salarySource: 'brak', nextPay: null });
});

test('stała pensja przy godzinach ręcznych', () => {
  const e = emp({ payKind: 'hourly', workMode: 'manual', rateMode: 'salary' });
  expect(fixedSalary(e, [])).toBe(5000);
  expect(workMonthProgress(e, [], [], at('2026-12-30')).nextPay).toMatchObject({ amount: 5000 });
});
