import { useExpensesStore } from '@/store/expensesStore';
import { setRefundIndex, refundOf, isLinkedIncome, countsAsIncome, netSpent, linkCandidates, refundTarget } from '@/utils/refund';
import { fvSplitOf, bucketOf } from '@/utils/fixedVariable';
import { trendSeries } from '@/utils/trend';
import { filterTransactions, summarize, EMPTY_FILTER } from '@/utils/txFilter';
import { txDetail } from '@/utils/txGroup';
import { transactionsCsv } from '@/utils/csvExport';
import type { Expense } from '@/types/finances';

const E = (x: Partial<Expense>): Expense => ({
  id: Math.random().toString(36).slice(2), type: 'expense', amount: 10, date: '2026-12-10', note: '', tags: [],
  source: 'manual', createdAt: '', updatedAt: '', ...x,
} as Expense);

afterEach(() => setRefundIndex([]));

describe('zwrot pod wydatek', () => {
  const shop = E({ id: 'shop', storeName: 'Biedronka', amount: 100, fvOverride: 'food', date: '2026-12-02' });
  const back = E({ id: 'back', type: 'income', storeName: 'Olesia', amount: 40, date: '2026-12-05', linkedTo: 'shop' });
  const pay = E({ id: 'pay', type: 'income', storeName: 'Firma', amount: 5000, date: '2026-12-10' });

  it('tylko informacja: wydatek w całości, zwrot zwykłym przychodem, podpis zostaje', () => {
    setRefundIndex([shop, back, pay]);
    expect(refundOf(shop)).toBe(40);
    expect(fvSplitOf(shop).food).toBeCloseTo(100);
    expect(netSpent(shop)).toBe(100);
    expect(isLinkedIncome(back)).toBe(true);
    expect(countsAsIncome(back)).toBe(true);
    expect(countsAsIncome(pay)).toBe(true);
    expect(refundTarget(back)).toEqual({ id: 'shop', label: 'Biedronka', date: '2026-12-02' });
    const { months, series } = trendSeries([shop, back, pay], 2, new Date(2026, 11, 15));
    const i = months.indexOf('2026-12');
    expect(series.get('income')![i]).toBe(5040);
    expect(series.get('food')![i]).toBe(100);
    expect(summarize(filterTransactions([shop, back, pay], EMPTY_FILTER))).toEqual({ count: 3, out: 100, in: 5040 });
  });

  it('całość oddana: wydatek dalej w całości w swoim kuble', () => {
    const all = E({ id: 'all', type: 'income', amount: 130, linkedTo: 'shop' });
    setRefundIndex([shop, all]);
    expect(netSpent(shop)).toBe(100);
    expect(fvSplitOf(shop)).toEqual({ fixed: 0, variable: 0, food: 100 });
    expect(bucketOf(shop)).toBe('food');
    expect(countsAsIncome(all)).toBe(true);
  });

  it('wydatek usunięty albo przelew własny → link nieważny, przychód znów przychodem', () => {
    setRefundIndex([back, pay]);
    expect(countsAsIncome(back)).toBe(true);
    setRefundIndex([{ ...shop, fvOverride: 'transfer' }, back]);
    expect(countsAsIncome(back)).toBe(true);
    expect(refundOf(shop)).toBe(0);
  });

  it('indeks liczy się sam przy zmianie listy w store', () => {
    useExpensesStore.setState({ expenses: [shop, back] });
    expect(refundOf(shop)).toBe(40);
    useExpensesStore.setState({ expenses: [shop] });
    expect(refundOf(shop)).toBe(0);
  });

  it('kandydaci: najbliższe datą, bez przelewów własnych, cudzych i już podpiętych gdzie indziej', () => {
    const own = E({ id: 'own', amount: 50, fvOverride: 'transfer', date: '2026-12-04' });
    const gift = E({ id: 'gift', amount: 50, payer: 'gift', date: '2026-12-04' });
    const old = E({ id: 'old', storeName: 'Lidl', amount: 70, date: '2026-09-01' });
    const near = E({ id: 'near', storeName: 'Żabka', amount: 20, date: '2026-12-04' });
    const list = [shop, own, gift, old, near, back, pay];
    setRefundIndex(list);
    const forIncome = linkCandidates(list, { id: 'x', type: 'income', date: '2026-12-05' });
    expect(forIncome.map((e) => e.id)).toEqual(['near', 'shop']);
    expect(linkCandidates(list, { id: 'x', type: 'income', date: '2026-12-05' }, '70').map((e) => e.id)).toEqual(['old']);
    expect(linkCandidates(list, { id: 'x', type: 'income', date: '2026-12-05' }, 'zabka').map((e) => e.id)).toEqual(['near']);
    // Wydatek szuka przychodów: „back” podpięty pod „shop” — widać go tylko z „shop”.
    expect(linkCandidates(list, { id: 'near', type: 'expense', date: '2026-12-04' }).map((e) => e.id)).toEqual(['pay']);
    expect(linkCandidates(list, { id: 'shop', type: 'expense', date: '2026-12-02' }).map((e) => e.id)).toEqual(['back', 'pay']);
  });

  it('wiersz listy i CSV: zwrot i opis na początku', () => {
    const withDesc = { ...shop, description: 'zakupy na święta\nz Olesią' };
    setRefundIndex([withDesc, back]);
    expect(txDetail(withDesc).startsWith('zwrot 40,00 zł · zakupy na święta z Olesią')).toBe(true);
    expect(txDetail(back)).toBe('zwrot za Biedronka');
    const csv = transactionsCsv([withDesc, back]).slice(1).trim().split('\r\n');
    expect(csv[1]).toContain(';zakupy na święta z Olesią;40,00;');
    expect(csv[2]).toContain(';za: Biedronka 2026-12-02;');
  });
});
