import { fvSplitOf } from '@/utils/fixedVariable';
import { summarize } from '@/utils/txFilter';
import { summarizeVehicle } from '@/utils/vehicleMatch';
import { serviceBook } from '@/utils/serviceBook';
import { payerLabel, isOthersMoney, setSharedPayers } from '@/utils/payer';
import { affectsBalance } from '@/utils/balance';
import type { Expense } from '@/types/finances';

const ex = (id: string, amount: number, extra: Partial<Expense> = {}): Expense =>
  ({ id, type: 'expense', amount, date: '2026-03-02', note: 'Akumulator', tags: ['octavia'], source: 'manual', createdAt: '', updatedAt: '', vehicleId: 'c', ...extra } as Expense);

describe('kto zapłacił: podarowane / inna osoba', () => {
  const gift = ex('g', 450, { payer: 'gift' });
  const owner = ex('o', 450, { payer: 'p_owner' });
  const olesia = ex('ol', 100, { payer: 'partner' });
  const mine = ex('m', 200);

  test('etykiety i rozpoznanie', () => {
    const people = [{ id: 'p_owner', name: 'Poprzedni właściciel' }];
    expect(payerLabel(undefined, people)).toBe('Ja');
    expect(payerLabel('partner', people)).toBe('Partner'); // brak osoby → ogólna etykieta
    expect(payerLabel('partner', [{ id: 'partner', name: 'Olesia' }])).toBe('Olesia');
    expect(payerLabel('gift', people)).toBe('Podarowane');
    expect(payerLabel('p_owner', people)).toBe('Poprzedni właściciel');
    expect(payerLabel('p_usunieta', people)).toBe('Inna osoba');
    expect([gift, owner, olesia, mine].map(isOthersMoney)).toEqual([true, true, false, false]);
  });
  test('nie liczy się do Stałe/Zmienne/Jedzenie ani sumy transakcji', () => {
    expect(fvSplitOf(gift)).toEqual({ fixed: 0, variable: 0, food: 0 });
    expect(fvSplitOf(olesia).variable).toBe(100);
    expect(summarize([gift, owner, olesia, mine].map((e) => ({ e }))).out).toBe(300);
  });
  test('saldo rusza tylko moja płatność', () => {
    expect([gift, owner, olesia, mine].map(affectsBalance)).toEqual([false, false, false, true]);
  });
  test('koszty auta bez cudzych pieniędzy, ale wydatek widać na liście', () => {
    const s = summarizeVehicle({ id: 'c', kind: 'car', tag: 'octavia' }, [gift, mine], 'c', new Date(2026, 2, 10));
    expect(s.total).toBe(200);
    expect(s.expenses.map((e) => e.id).sort()).toEqual(['g', 'm']);
  });
  test('książka serwisowa: wpis zostaje, suma roku bez podarowanego', () => {
    const book = serviceBook({ fuelLog: [], maintenance: [{ id: 'a', label: 'Akumulator', date: '2026-03-02', cost: 450, expenseId: 'g' }] },
      { payerOf: (id) => (id === 'g' ? 'gift' : undefined) });
    expect(book[0].items[0].payer).toBe('gift');
    expect(book[0].service).toBe(0);
  });
});

describe('osoby ze wspólnym budżetem (2026-12-11)', () => {
  afterEach(() => setSharedPayers(['partner']));
  test('przełącznik „wspólny” decyduje, czy to cudze pieniądze', () => {
    setSharedPayers(['p_ania']);
    expect(isOthersMoney({ payer: 'p_ania' })).toBe(false);
    expect(isOthersMoney({ payer: 'partner' })).toBe(true);
    expect(isOthersMoney({ payer: 'me' })).toBe(false);
    expect(isOthersMoney({ payer: 'gift' })).toBe(true);
  });
});
