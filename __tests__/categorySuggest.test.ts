import type { Expense } from '@/types/finances';
import { categoryHabits, suggestCategories } from '@/utils/categorySuggest';

const e = (storeName: string, expenseCategory: string | undefined, date = '2026-12-01', type = 'expense') => ({ id: storeName + date, type, amount: 10, date, storeName, expenseCategory }) as Expense;
const now = new Date('2026-12-29T12:00:00');
const KNOWN = ['rozrywka', 'transport', 'zdrowie', 'dom', 'ubrania', 'prezenty'];
const h = categoryHabits([
  e('Kino A', 'rozrywka'), e('Bus', 'transport'), e('Bus', 'transport', '2026-11-01'), e('Apteka Nowa', 'zdrowie', '2025-01-01'),
  e('Sklep', 'usunięta'), e('Pensja', 'dom', '2026-12-01', 'income'), e('Bez', undefined),
], (x) => x.expenseCategory, now);

test('najpierw sklep, potem nawyki, potem lista', () => {
  expect(suggestCategories(h, '', KNOWN, undefined, 3)).toEqual(['transport', 'rozrywka', 'zdrowie']);
  expect(suggestCategories(h, 'kino b', KNOWN, undefined, 3)).toEqual(['rozrywka', 'transport', 'zdrowie']);
  expect(suggestCategories(h, 'APTEKA', KNOWN, undefined, 2)).toEqual(['zdrowie', 'transport']); // sprzed roku, ale ten sam sklep
});

test('wybrana zawsze widoczna i nie skacze; skasowana kategoria nie wraca', () => {
  expect(suggestCategories(h, '', KNOWN, 'rozrywka', 3)).toEqual(['transport', 'rozrywka', 'zdrowie']);
  expect(suggestCategories(h, '', KNOWN, 'prezenty', 3)).toEqual(['prezenty', 'transport', 'rozrywka']);
  expect(suggestCategories(h, 'Sklep', KNOWN, undefined, 6)).not.toContain('usunięta');
});
