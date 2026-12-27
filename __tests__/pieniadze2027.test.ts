import { parseBankNotification, isAtmWithdrawal, findExpenseForBankTx } from '@/utils/bankNotification';
import { planBillReminders, mergeBillReminders, billNotifSettled } from '@/utils/billReminders';
import { learnableKey } from '@/utils/merchantMemory';
import type { Subscription } from '@/types/subscriptions';

const p = (t: string) => parseBankNotification('Bank', t, new Date(2026, 11, 27, 12).getTime());

describe('wypłata z bankomatu', () => {
  test.each([
    ['Wypłata z bankomatu 200,00 PLN kartą *1234 dnia 27-12-2026 godz. 10:11:12. EURONET KRAKOW', 200, 'Bankomat'],
    ['Wypłata gotówki 200,00 PLN z karty *1234, EURONET', 200, 'Bankomat'],
    ['Transakcja kartą *1234 na kwotę 300,00 PLN w BANKOMAT PEKAO SA', 300, 'Bankomat'],
    ['Wypłaciłeś 200,00 zł z bankomatu', 200, 'Bankomat'],
    ['Zrealizowano wypłatę BLIK 100,00 PLN w bankomacie PLANET CASH', 100, 'Bankomat'],
    ['Wypłata BLIK 100,00 zł', 100, 'Bankomat'],
    ['Cash withdrawal 200,00 PLN ATM EURONET', 200, 'Bankomat'],
    ['Wypłata gotówki 200,00 PLN z konta na rachunek karty *12', 200, 'Bankomat'],
  ])('%s', (t, amount, store) => {
    const r = p(t)!;
    expect(r).toMatchObject({ amount, atm: true, direction: 'out', storeKey: 'bankomat' });
    expect(r.store.startsWith(store)).toBe(true);
  });
  test.each([
    'Prowizja za wypłatę z bankomatu 5,00 PLN. Obciążenie rachunku',
    'Zapłacono 23,00 PLN kartą w ATMOSFERA CAFE',
    'Wpłata gotówki 500,00 PLN we wpłatomacie. Rachunek *12',
    'Wpłynęło 5000,00 PLN od FIRMA tytuł wypłata za listopad',
  ])('to nie bankomat: %s', (t) => { expect(isAtmWithdrawal(t)).toBe(false); expect(p(t)?.atm).toBeUndefined(); });
  test('nie łączy się z zakupem za tę samą kwotę, z wpisem o wypłacie tak', () => {
    const tx = p('Wypłata z bankomatu 200,00 PLN kartą *1234')!;
    const e = { id: 'a', type: 'expense', amount: 200, date: tx.dateISO };
    expect(findExpenseForBankTx(tx, [{ ...e, note: 'Prezent' }])).toBeNull();
    expect(findExpenseForBankTx(tx, [{ ...e, note: 'Wypłata' }])?.id).toBe('a');
    expect(learnableKey(tx.storeKey)).toBe(false);
  });
});

describe('opłaty w jednym powiadomieniu', () => {
  const sub = (id: string, x: Partial<Subscription> = {}): Subscription => ({
    id, name: id, amount: 10, billingCycle: 'monthly', nextBillingDate: '2026-11-20', reminderDaysBefore: 3, active: true, createdAt: 0, updatedAt: 0, ...x,
  });
  const now = new Date(2026, 10, 11, 12);
  test('ten sam dzień: lista i suma; inny dzień osobno', () => {
    const m = mergeBillReminders(planBillReminders([sub('Prąd', { amount: 120.5 }), sub('Netflix'), sub('Czynsz', { nextBillingDate: '2026-11-25' })], now));
    expect(m).toHaveLength(2);
    expect(m[0]).toMatchObject({ id: 'bill_day_2026-11-17', title: '2 opłaty — za 3 dni · 130,50 zł', body: 'Prąd · 120,50 zł\nNetflix · 10,00 zł' });
    expect(m[1].id).toBe('bill_Czynsz');
  });
  test('różne terminy, ta sama pora przypomnienia', () => {
    const [m] = mergeBillReminders(planBillReminders([sub('A'), sub('B', { nextBillingDate: '2026-11-18', reminderDaysBefore: 1 })], now));
    expect(m.title).toBe('2 opłaty w najbliższych dniach · 20,00 zł');
    expect(m.body).toBe('A · 10,00 zł · za 3 dni\nB · 10,00 zł · jutro');
  });
  test('waluta obca bez kwoty: bez sumy', () => {
    const [m] = mergeBillReminders(planBillReminders([sub('A'), sub('B', { amount: 0, originalAmount: 5, originalCurrency: 'EUR' })], now));
    expect(m.title).toBe('2 opłaty — za 3 dni');
  });
  test('chowa się dopiero, gdy załatwione wszystkie', () => {
    const d = { members: JSON.stringify([{ id: 'A', due: '2026-11-20' }, { id: 'B', due: '2026-11-20' }]) };
    expect(billNotifSettled([sub('A', { active: false }), sub('B')], [], 'bill_day_2026-11-17', d, now)).toBe(false);
    expect(billNotifSettled([sub('A', { active: false }), sub('B', { active: false })], [], 'bill_day_2026-11-17', d, now)).toBe(true);
  });
});
