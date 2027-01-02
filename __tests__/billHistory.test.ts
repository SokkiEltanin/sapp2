import type { Expense } from '@/types/finances';
import type { Subscription } from '@/types/subscriptions';
import { billHistories, flat24, tagHistory, yearOverYear } from '@/utils/billHistory';

const NOW = new Date(2027, 0, 2, 12);
let n = 0;
const ex = (date: string, amount: number, storeName: string, x: Partial<Expense> = {}): Expense => ({ id: `e${n++}`, type: 'expense', date, amount, storeName, note: '', tags: [], source: 'manual', createdAt: date, updatedAt: date, ...x }) as Expense;
const sub = (id: string, name: string, amount: number, tags: string[] = []): Subscription => ({ id, name, amount, billingCycle: 'monthly', nextBillingDate: '2027-01-10', reminderDaysBefore: 0, active: true, tags, createdAt: 0, updatedAt: 0 }) as Subscription;

describe('opłaty rok do roku', () => {
  test('12 miesięcy do bieżącego, każdy z parą sprzed roku', () => {
    const h = yearOverYear([{ date: '2026-12-10', amount: 180 }, { date: '2025-12-09', amount: 150 }, { date: '2027-01-02', amount: 200 }, { date: '2026-01-03', amount: 160 }, { date: '2027-03-01', amount: 999 }], NOW);
    expect(h.months).toHaveLength(12);
    expect(h.months[0].key).toBe('2026-02');
    expect(h.months[11]).toEqual({ key: '2027-01', prevKey: '2026-01', now: 200, prev: 160 });
    expect(h.months[10]).toEqual({ key: '2026-12', prevKey: '2025-12', now: 180, prev: 150 });
    expect(h.versus).toEqual({ now: 380, prev: 310, n: 2, delta: 23 });
    expect(h.years.map((y) => y.year)).toEqual(['2027', '2026', '2025']); // wpis z przyszłości się nie liczy
  });
  test('nieopłacony jeszcze bieżący miesiąc i miesiące sprzed pierwszego rachunku nie psują porównania', () => {
    const h = yearOverYear([{ date: '2025-11-10', amount: 100 }, { date: '2025-12-10', amount: 100 }, { date: '2026-01-10', amount: 100 }, { date: '2026-06-10', amount: 70 }, { date: '2026-11-10', amount: 110 }, { date: '2026-12-10', amount: 110 }], NOW);
    expect(h.versus).toEqual({ now: 220, prev: 200, n: 2, delta: 10 });
    expect(yearOverYear([{ date: '2026-12-10', amount: 50 }], NOW).versus).toBeNull();
    expect(yearOverYear([], NOW)).toMatchObject({ versus: null, years: [] });
  });
  test('prąd z opłaty i bez niej, czynsz z „prąd” w opisie odpada, data z godziną', () => {
    const list = [ex('2026-10-05T08:11:00', 150, 'PGE'), ex('2026-11-05', 160, 'PGE'), ex('2026-12-05', 170, 'PGE'), ex('2026-12-06', 2136, 'Administracja', { note: 'czynsz i prąd' })];
    for (const subs of [[], [sub('p', 'Prąd', 160)]]) {
      const [h] = billHistories(list, subs, NOW);
      expect(h).toMatchObject({ key: subs.length ? 'p' : 'tag:prąd', name: 'Prąd', tag: 'prąd' });
      expect(h.years).toEqual([{ year: '2026', total: 480, count: 3 }]);
    }
    const t = tagHistory(list, 'prąd', NOW);
    expect(t.years[0].total).toBe(480);
    expect(flat24(t)).toHaveLength(24);
    expect(flat24(t)[23].key).toBe('2027-01');
  });
  test('dwie opłaty z tego samego rodzaju: imię z nazwy, potem bliższa kwota', () => {
    const subs = [sub('a', 'Play Ania', 40), sub('b', 'Play Bartek', 60)];
    const list = [ex('2026-11-05', 61, 'PLAY'), ex('2026-12-05', 62, 'PLAY'), ex('2026-11-06', 41, 'PLAY'), ex('2026-12-06', 58, 'PLAY', { note: 'Ania telefon' })];
    const by = Object.fromEntries(billHistories(list, subs, NOW).map((h) => [h.key, h.years[0].total]));
    expect(by).toEqual({ a: 99, b: 123 });
  });
  test('abonament bez rodzaju rachunku: po usłudze albo nazwie i zbliżonej kwocie', () => {
    const subs = [sub('n', 'Netflix', 43), sub('l', 'Kino Plus', 20)];
    const list = [ex('2025-12-05', 43, 'NETFLIX.COM'), ex('2026-12-05', 49, 'NETFLIX.COM'), ex('2026-11-02', 320, 'Kino Plus'), ex('2026-10-02', 20, 'Kino Plus'), ex('2026-12-02', 20, 'Kino Plus')];
    const by = Object.fromEntries(billHistories(list, subs, NOW).map((h) => [h.key, h]));
    expect(by.n.months[10]).toMatchObject({ now: 49, prev: 43 });
    expect(by.l.years[0]).toEqual({ year: '2026', total: 40, count: 2 });
  });
  test('przychód, przelew własny i potrącenie z wypłaty to nie rachunek', () => {
    const list = [ex('2026-11-05', 160, 'PGE', { type: 'income' } as Partial<Expense>), ex('2026-12-05', 160, 'PGE', { fvOverride: 'transfer' } as Partial<Expense>), ex('2026-10-05', 160, 'PGE')];
    expect(billHistories(list, [], NOW)).toEqual([]);
  });
});
