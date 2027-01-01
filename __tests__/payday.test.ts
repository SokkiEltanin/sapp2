import { cleanPayday, EMPTY_PAYDAY, fuelPerDay, nextPayday, paydayPlan, type PaydayCfg } from '@/utils/payday';
import { leftToPay, paymentsUntil, type UpcomingPayment } from '@/utils/recurringBills';
import { usePaydayStore } from '@/store/paydayStore';
import type { Employer } from '@/types/work';
import type { Expense } from '@/types/finances';

const bill = (id: string, amount: number, dueDate: string): UpcomingPayment => ({ id, kind: 'subscription', name: id, amount, daysUntil: 0, dueDate });
const B = [{ p: bill('najem', 1800, '2027-01-02'), dates: ['2027-01-02'] }, { p: bill('telefon', 45, '2027-01-05'), dates: ['2027-01-05'] }, { p: bill('potem', 99, '2027-01-20'), dates: [] }];
const plan = (cfg: Partial<PaydayCfg> = {}, x = {}) => paydayPlan({ balance: 3240, bills: B, payday: '2027-01-10', today: '2027-01-01', fuelDay: 10, cfg: { ...EMPTY_PAYDAY, ...cfg }, ...x });

describe('plan do wypłaty', () => {
  test('saldo − opłaty − paliwo, na dni', () => {
    const p = plan();
    expect(p).toMatchObject({ left: 1305, days: 9, perDay: 145 });
    expect(p.rows.map((r) => r.key)).toEqual(['najem', 'telefon', 'fuel', 'keep']);
  });
  test('wyłączone, poprawione, własne i nietknięte', () => {
    expect(plan({ off: ['najem'] }).left).toBe(3105);
    expect(plan({ amounts: { 'telefon@2027-01-05': 60 } }).left).toBe(1290);
    expect(plan({ amounts: { 'telefon@2026-12-05': 60 } }).left).toBe(1305); // poprawka innego terminu
    expect(plan({ keep: 300 }).left).toBe(1005);
    expect(plan({ own: [{ id: 'a', name: 'jedzenie', amount: 200 }, { id: 'b', name: 'zwrot', amount: 50, plus: true }, { id: 'c', name: 'stare', amount: 999, until: '2026-12-10' }] }).left).toBe(1155);
  });
  test('brakuje: bez ujemnego „dziennie”', () => { expect(plan({}, { balance: 1000 })).toMatchObject({ left: -935, perDay: 0 }); });
  test('dzień wypłaty: bez dzielenia przez zero', () => { expect(plan({}, { payday: '2027-01-01', bills: [] })).toMatchObject({ days: 0, left: 3240, perDay: 3240 }); });
  test('suma dziennych nigdy nie przekracza całości', () => { const p = plan({}, { balance: 2000.01 }); expect(p.perDay * p.days).toBeLessThanOrEqual(p.left); });
  test('opłata co tydzień liczy się tyle razy, ile wypadnie', () => {
    const sub = { id: 'w', name: 'w', amount: 10, billingCycle: 'weekly', nextBillingDate: '2027-01-02', reminderDaysBefore: 0, active: true, createdAt: 0, updatedAt: 0 } as never;
    expect(paymentsUntil([bill('w', 10, '2027-01-02')], [sub], (d) => d < '2027-01-17')[0].dates).toEqual(['2027-01-02', '2027-01-09', '2027-01-16']);
    expect(leftToPay([], [sub], new Date(2027, 0, 1))).toEqual({ sum: 50, count: 5 });
  });
});

describe('dzień wypłaty', () => {
  const emp = { id: 'e', name: 'ABC', workPrefix: '[ABC]', salary: 4000, hoursPerMonth: 160, rateMode: 'salary' } as unknown as Employer;
  const pay = (date: string): Expense => ({ id: date, type: 'income', amount: 4000, date, note: '[ABC] wypłata', tags: ['[ABC]'], source: 'manual', createdAt: '', updatedAt: '' } as Expense);
  test('10. dnia; 10 stycznia 2027 to niedziela, więc piątek 8.', () => {
    const ex = ['2026-09-10', '2026-10-09', '2026-11-10', '2026-12-10'].map(pay);
    expect(nextPayday([emp], [], ex, undefined, new Date(2027, 0, 1))).toEqual({ date: '2027-01-08', source: 'work', late: false });
    expect(nextPayday([emp], [], ex, undefined, new Date(2027, 0, 11))).toMatchObject({ source: 'work', late: true });
  });
  test('ręczny dzień wygrywa, póki nie minie', () => {
    expect(nextPayday([], [], [], '2027-01-15', new Date(2027, 0, 1))).toMatchObject({ date: '2027-01-15', source: 'manual' });
    expect(nextPayday([], [], [], '2026-12-15', new Date(2027, 0, 1))).toEqual({ date: '2027-02-01', source: 'month', late: false });
  });
});

test('paliwo: średnia dopiero od trzech tankowań, sprzedane auto się nie liczy', () => {
  const v = (n: number, soldOn?: string) => ({ soldOn, fuelLog: Array.from({ length: n }, (_, i) => ({ id: `${i}`, date: `2026-1${i % 3}-05`, amount: 300 })) }) as never;
  const now = new Date(2026, 11, 30);
  expect(fuelPerDay([v(2)], now)).toBe(0);
  expect(fuelPerDay([v(3)], now)).toBeCloseTo(900 / 86, 1);
  expect(fuelPerDay([v(3, '2026-12-01')], now)).toBe(0);
});

test('ustawienia: zapis, powrót do kwoty z appki, śmieci z chmury', () => {
  const s = usePaydayStore.getState();
  s.toggle('x'); s.toggle('y'); s.toggle('x');
  s.setAmount('a@2000-01-01', 5); s.setAmount('b@2099-01-01', 7); s.setAmount('b@2099-01-01', null);
  s.saveOwn({ name: 'jedzenie', amount: 100 });
  const st = usePaydayStore.getState();
  expect([st.off, st.amounts, st.own.length]).toEqual([['y'], {}, 1]);
  s.removeOwn(st.own[0].id);
  expect(usePaydayStore.getState().own).toEqual([]);
  expect(cleanPayday({ off: [1, 'a'], amounts: { a: 'x', b: 2 }, own: [{}, null], keep: -4, date: 'jutro' })).toEqual({ off: ['a'], amounts: { b: 2 }, own: [], keep: 0 });
});
