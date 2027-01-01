import { activeDeadlines, leftText, monthsOf, picksOf, planWarrantyReminders, plusDays, plusMonths, recentPicks, sortWarranties, warrantyEvents, warrantySettled } from '@/utils/warranty';
import type { Warranty } from '@/types/warranty';
import type { Expense } from '@/types/finances';

const w = (id: string, x: Partial<Warranty> = {}): Warranty => ({ id, name: `Rzecz ${id}`, bought: '2026-11-14', createdAt: '', updatedAt: '', ...x });
const e = (x: Partial<Expense>): Expense => ({ id: 'e', type: 'expense', amount: 300, date: '2026-12-20', note: '', tags: [], source: 'manual', createdAt: '', updatedAt: '', ...x });
const T = '2027-01-01';

test('okres od zakupu, także z godziną w dacie i końcem miesiąca', () => {
  expect(plusMonths('2026-11-14T08:12:00', 24)).toBe('2028-11-14');
  expect(plusMonths('2027-08-31', 6)).toBe('2028-02-29');
  expect(plusDays('2026-12-21', 14)).toBe('2027-01-04');
  expect(monthsOf('2026-11-14', '2028-11-14')).toBe(24);
  expect(monthsOf('2027-08-31', '2028-02-29')).toBe(6);
  expect(monthsOf('2026-11-14', '2028-11-15')).toBeNull();
});

test('terminy: najbliższy pierwszy, miniony zwrot znika, kolejność listy', () => {
  const a = w('a', { until: '2028-11-14', returnUntil: '2027-01-04' }), b = w('b', { until: '2027-02-02' }), c = w('c', { until: '2026-12-31' }), d = w('d', { until: '2028-11-14', returnUntil: '2026-11-28' });
  expect(activeDeadlines(a, T).map((x) => [x.kind, x.days])).toEqual([['return', 3], ['warranty', 683]]);
  expect(activeDeadlines(d, T).map((x) => x.kind)).toEqual(['warranty']);
  const s = sortWarranties([c, d, b, a], T);
  expect([s.active.map((x) => x.id), s.ended.map((x) => x.id)]).toEqual([['a', 'b', 'd'], ['c']]);
  const t = (until: string) => leftText(activeDeadlines(w('x', { until }), T)[0], T);
  expect([T, '2027-01-02', '2027-02-02', '2027-09-15', '2028-11-14', '2029-01-01'].map(t)).toEqual(['dziś', '1 dzień', '32 dni', '8 mies.', '1 rok 10 mies.', '2 lata']);
});

test('Start: zwrot od 14 dni, gwarancja od 30', () => {
  const items = [w('a', { until: '2028-11-14', returnUntil: '2027-01-04' }), w('b', { until: '2027-02-02' }), w('c', { until: '2027-01-31' }), w('d', { returnUntil: '2027-01-20' })];
  expect(warrantyEvents(items, T).map((x) => x.title)).toEqual(['Termin zwrotu: Rzecz a', 'Koniec gwarancji: Rzecz c']);
});

test('przypomnienia: miesiąc, tydzień i 3 dni; dodane za późno przypomina dzień przed', () => {
  const now = new Date(2027, 0, 1, 12, 0);
  const plan = (x: Partial<Warranty>) => planWarrantyReminders([w('a', x)], now).map((p) => { const d = new Date(p.fireAt); return `${p.kind} ${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; });
  expect(plan({ until: '2028-11-14', returnUntil: '2027-01-14' })).toEqual(['return 11.1.2027', 'warranty 15.10.2028', 'warranty 7.11.2028']);
  expect(plan({ until: '2027-01-20' })).toEqual(['warranty 13.1.2027']);
  expect(plan({ returnUntil: '2027-01-03' })).toEqual(['return 2.1.2027']);
  expect(plan({ returnUntil: '2027-01-02' })).toEqual(['return 2.1.2027']);
  expect(plan({ until: '2026-12-01' })).toEqual([]);
  expect(new Set(planWarrantyReminders([w('a', { until: '2028-11-14', returnUntil: '2027-01-14' })], now).map((p) => p.id)).size).toBe(3);
  const it = w('a', { until: '2027-02-02' });
  expect([warrantySettled([it], 'a', 'warranty', '2027-02-02', T), warrantySettled([it], 'a', 'warranty', '2027-01-20', T), warrantySettled([], 'a', 'warranty', '2027-02-02', T), warrantySettled([it], 'a', 'warranty', '2027-02-02', '2027-02-03')]).toEqual([false, true, true, true]);
});

test('co można pilnować z wydatku', () => {
  const it = (name: string, price: number, x = {}) => ({ name, price, quantity: 1, unitPrice: price, ...x });
  const r = e({ id: 'r', date: '2026-12-20T18:22:10', storeName: 'Sklep', receiptItems: [it('Kabel', 20), it('Słuchawki', 250), it('Baton', 4, { foodSubcat: 'słodycze' })] });
  expect(picksOf(r).map((p) => [p.name, p.bought])).toEqual([['Słuchawki', '2026-12-20'], ['Kabel', '2026-12-20']]);
  expect(picksOf(e({ storeName: 'Sklep', description: 'Buty' }))[0]).toMatchObject({ name: 'Buty', price: 300 });
  const all = [r, e({ id: 'b', storeName: 'Buty24', amount: 199 }), e({ id: 'f', storeName: 'Bistro', foodSubcat: 'fast food' }), e({ id: 'o', date: '2026-10-01', storeName: 'Stare' }), e({ id: 's', storeName: 'Czynsz', subscriptionId: 'x' })];
  expect(recentPicks(all, [], T).map((p) => p.name)).toEqual(['Słuchawki', 'Buty24']);
  expect(recentPicks(all, [w('1', { expenseId: 'r', name: 'Słuchawki' }), w('2', { expenseId: 'b', name: 'Nowe buty' })], T)).toEqual([]);
});
