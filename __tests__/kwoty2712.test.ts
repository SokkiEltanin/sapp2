import { accountBalance, accountOut } from '@/utils/balance';
import { filterTransactions, summarize, EMPTY_FILTER } from '@/utils/txFilter';
import { groupTransactions } from '@/utils/txGroup';
import { changeDeduction, payrollDiff, payrollPlan } from '@/utils/payroll';
import { incomeTwin, unansweredTwin, type ParsedBankTx } from '@/utils/bankNotification';
import { findIncomeDuplicate, mergeIncomeInto } from '@/utils/duplicateExpense';
import type { Expense, ReceiptItem } from '@/types/finances';
import type { Employer, PayDeduction } from '@/types/work';

const e = (o: Partial<Expense>): Expense => ({ id: 'x', type: 'expense', amount: 10, date: '2026-12-29', note: '', tags: [], source: 'bank', createdAt: '2026-12-29T10:00:00Z', updatedAt: '', ...o });
const it = (name: string, price: number, o: Partial<ReceiptItem> = {}): ReceiptItem => ({ name, price, quantity: 1, unitPrice: price, ...o });

describe('filtr rodzaju liczy tylko swoją część paragonu', () => {
  const mixed = e({ id: 'm', amount: 100, storeName: 'Lidl', receiptItems: [it('Chleb', 30, { foodSubcat: 'pieczywo' }), it('Proszek', 70, { nonFoodCategory: 'chemia' })] });
  const food = e({ id: 'f', amount: 20, fvOverride: 'food' });
  test('Jedzenie: 30 z 100, całe 20', () => {
    const hits = filterTransactions([mixed, food], { ...EMPTY_FILTER, bucket: 'food' });
    expect(hits.map((h) => h.part)).toEqual(expect.arrayContaining([30, undefined]));
    expect(summarize(hits).out).toBe(50);
    expect(groupTransactions(hits, 'day')[0].out).toBe(50);
  });
  test('kategoria Chemia: 70', () => expect(summarize(filterTransactions([mixed, food], { ...EMPTY_FILTER, bucket: 'cat:chemia' })).out).toBe(70));
  test('bez filtra całe kwoty', () => expect(summarize(filterTransactions([mixed, food], EMPTY_FILTER)).out).toBe(120));
});

describe('odznaczona pozycja nie podnosi salda', () => {
  const items = [it('A', 80), it('Współlokator', 12.4, { excluded: true })];
  const bank = e({ amount: 80, bankMatched: true, bankPaid: 92.4, receiptItems: items });
  test('z konta zeszło 92,40', () => { expect(accountOut(bank)).toBe(92.4); expect(accountBalance([bank], 100)).toBeCloseTo(7.6); });
  test('bez banku liczy się kwota wpisu', () => expect(accountOut(e({ amount: 80, receiptItems: items }))).toBe(80));
  test('starsze wpisy bez zmian (saldo już wyrównane ręcznie)', () => expect(accountOut({ ...bank, createdAt: '2026-12-20T10:00:00Z' })).toBe(80));
});

describe('zmiana kwoty potrącenia', () => {
  const ded: PayDeduction = { id: 'd1', name: 'LuxMed', amount: 50, since: '2026-10' };
  const emp = (deductions: PayDeduction[]) => ({ id: 'e1', name: 'P', workPrefix: 'P', paySenders: ['acme'], deductions } as unknown as Employer);
  const pay = (id: string, date: string) => e({ id, type: 'income', amount: 5000, date, note: 'ACME', tags: ['wypłata', 'P'], createdAt: `${date}T10:00:00Z` });
  const pays = [pay('a', '2026-11-10'), pay('b', '2026-12-10')];
  const withOld = [...pays, ...payrollPlan([emp([ded])], pays)];
  test('poprzednie miesiące zostają ze starą kwotą', () => {
    expect(withOld.filter((x) => x.payroll).length).toBeGreaterThan(0);
    const next = changeDeduction([ded], 'd1', 60, '2026-12', withOld, 'd2');
    expect(next.from).toBe('2026-12');
    expect(next.list).toEqual([{ ...ded, until: '2026-11' }, { id: 'd2', name: 'LuxMed', amount: 60, since: '2026-12' }]);
    const diff = payrollDiff(payrollPlan([emp(next.list)], withOld), withOld);
    expect([diff.update.length, diff.remove.length]).toEqual([0, 0]);
  });
  test('wypłata za bieżący miesiąc już jest → od następnego', () => {
    const paid = [e({ payroll: { emp: 'e1', ded: 'd1', month: '2026-12', side: 'expense' } })];
    expect(changeDeduction([ded], 'd1', 60, '2026-12', paid, 'd2').from).toBe('2027-01');
  });
  test('bez historii poprawka w miejscu', () => expect(changeDeduction([{ ...ded, since: '2026-12' }], 'd1', 60, '2026-12', [], 'd2').list).toEqual([{ ...ded, since: '2026-12', amount: 60 }]));
});

describe('ten sam przychód pod inną nazwą', () => {
  const tx = { amount: 100, currency: 'PLN', dateISO: '2026-12-29T09:00:00', store: 'ANNA NOWAK', storeKey: 'anna', method: 'transfer', direction: 'in', raw: '' } as ParsedBankTx;
  const mom = e({ id: 'mama', type: 'income', amount: 100, date: '2026-12-28', note: 'Od mamy', source: 'manual' });
  test('karta z banku pyta', () => {
    expect(incomeTwin(tx, [mom])?.id).toBe('mama');
    expect(unansweredTwin({ ...tx, sameIncome: null }, [mom])).toBeNull();
    expect(incomeTwin(tx, [{ ...mom, date: '2026-12-20' }])).toBeNull();
    expect(incomeTwin(tx, [{ ...mom, paymentMethod: 'cash' }])).toBeNull();
  });
  test('wpisywany ręcznie po przelewie', () => {
    const bank = e({ id: 'b', type: 'income', amount: 100, date: '2026-12-29T09:00:00', note: 'ANNA NOWAK', bankMatched: true });
    expect(findIncomeDuplicate({ amount: 100, date: '2026-12-30' }, [bank])?.id).toBe('b');
    expect(mergeIncomeInto(bank, { note: 'Od mamy', tags: [] })).toMatchObject({ description: 'Od mamy' });
  });
});
