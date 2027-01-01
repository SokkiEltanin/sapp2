import type { Expense, ReceiptItem } from '@/types/finances';
import { fixedVariableMonths } from '@/utils/fixedVariable';
import { foodByDayOfMonth, foodByWeekOfMonth, foodSplitOf } from '@/utils/foodStats';
import { variableSplitOf } from '@/utils/expenseCategory';
import { spentInMonth } from '@/utils/budgets';
import { buildMonthCards } from '@/utils/monthCards';
import { buildExpenseTable } from '@/utils/expenseTable';
import { buildMonthDetail } from '@/utils/monthDetail';
import { buildYearCard } from '@/utils/yearCard';
import { monthlySeries, windowSum } from '@/utils/monthPace';

// Te same wydatki = ta sama suma na każdym ekranie (2027-01-01): Finanse, budżety, karty miesiąca, tabela i „Miesiąc” w Daily
// liczą osobnymi funkcjami. Losowe, ale powtarzalne dane z paragonami, zwrotami, kaucją, groszami i przelewami własnymi.
const NOW = new Date(2027, 0, 15, 12);
let r = 1;
const rnd = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
const cents = (max: number) => Math.round(rnd() * max * 100) / 100;

function make(seed: number): Expense[] {
  r = seed * 7919;
  const out: Expense[] = [];
  for (let i = 0; i < 260; i++) {
    const d = new Date(2026, 2 + Math.floor(rnd() * 11), 1 + Math.floor(rnd() * 28));
    if (d > NOW) continue;
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const items: ReceiptItem[] = rnd() < 0.5 ? Array.from({ length: 1 + Math.floor(rnd() * 8) }, (_, k) => {
      const price = rnd() < 0.06 ? 0 : cents(40);
      const kind = rnd();
      return { name: `poz ${k}`, price, quantity: 1, unitPrice: price, excluded: rnd() < 0.1 || undefined,
        ...(kind < 0.5 ? { foodSubcat: pick(['nabiał', 'słodycze', 'inne', 'mięso']) } : kind < 0.7 ? { nonFoodCategory: pick(['chemia', 'dom']) } : kind < 0.76 ? { kind: 'deposit' as const } : {}) };
    }) : [];
    const sum = items.filter((x) => !x.excluded).reduce((a, x) => a + x.price, 0);
    out.push({
      id: `e${i}`, type: rnd() < 0.1 ? 'income' : 'expense', date, note: pick(['zakupy', 'prąd PGE', 'kino', 'czynsz', '']), tags: pick([[], ['Dom'], ['Auto']]), source: 'manual',
      amount: items.length ? Math.max(0, Math.round((sum + pick([0, 0, 0, 3.33, -2.17])) * 100) / 100) : cents(900), receiptItems: items.length ? items : undefined,
      fvOverride: pick([undefined, undefined, undefined, undefined, null, 'fixed', 'variable', 'food', 'transfer'] as const), subscriptionId: rnd() < 0.07 ? 's1' : undefined,
      payer: pick([undefined, undefined, undefined, undefined, 'gift', 'partner']), expenseCategory: pick([undefined, undefined, 'rozrywka', 'dom']), linkedTo: undefined,
    } as Expense);
  }
  return out;
}

test.each([1, 2, 3, 4, 5, 6])('sumy zgadzają się na wszystkich ekranach (zestaw %i)', (seed) => {
  const ex = make(seed);
  const fv = fixedVariableMonths(ex, 11, NOW);
  const cards = new Map(buildMonthCards(ex, {} as any, NOW, true).map((c) => [c.key, c]));
  const table = buildExpenseTable(ex, 11, NOW);
  const near = (what: string, key: string, a: number, b: number) => { if (Math.abs(a - b) > 0.011) throw new Error(`${what} ${key}: ${a} ≠ ${b}`); };
  const series = (k: any) => new Map(monthlySeries(ex, k, 11, NOW).map((x) => [x.key, x.value]));
  const S = { all: series('all'), food: series('food'), variable: series('variable'), fixed: series('fixed') };
  fv.forEach((m, i) => {
    const all = m.fixed + m.variable + m.food, k = m.month, [y, mo] = k.split('-').map(Number), c = cards.get(k);
    near('budżet razem', k, spentInMonth(ex, 'all', k), all);
    near('okno miesiąca', k, windowSum(ex, 'all', y, mo - 1, 31), all);
    for (const b of ['food', 'variable', 'fixed'] as const) {
      near(`budżet ${b}`, k, spentInMonth(ex, b, k), m[b]);
      near(`seria ${b}`, k, S[b].get(k) ?? 0, m[b]);
      near(`tabela ${b}`, k, table.groups.find((g) => g.key === b)!.values[i], m[b]);
      near(`tabela ${b} podkategorie`, k, table.groups.find((g) => g.key === b)!.rows.reduce((a, x) => a + x.values[i], 0), m[b]);
      if (c) near(`karta ${b}`, k, c[b], m[b]);
    }
    near('seria razem', k, S.all.get(k) ?? 0, all);
    near('tabela razem', k, table.total.values[i], all);
    near('karta razem', k, c?.spent ?? 0, all);
    near('tygodnie jedzenia', k, foodByWeekOfMonth(ex, new Date(y, mo - 1, 1)).reduce((a, x) => a + x.value, 0), m.food);
    near('dni jedzenia', k, foodByDayOfMonth(ex, new Date(y, mo - 1, 1)).reduce((a, x) => a + x.value, 0), m.food);
    const det = c && buildMonthDetail(k, [...cards.values()], { expenses: ex, log: {} as any, tasks: [], moods: [], pains: [], vehicles: [] }, NOW);
    if (det) {
      near('dni miesiąca bez stałych', k, det.days.reduce((a, x) => a + x.v, 0), m.food + m.variable);
      near('miesiąc bez jednorazowego', k, det.usual + (det.oneoff?.amount ?? 0), all);
    }
    const inM = ex.filter((e) => e.date.startsWith(k)), sum = (f: (e: Expense) => Map<string, number>) => inM.reduce((a, e) => a + [...f(e).values()].reduce((x, v) => x + v, 0), 0);
    near('rodzaje jedzenia', k, sum(foodSplitOf), m.food);
    near('kategorie zmiennych', k, sum(variableSplitOf), m.variable);
  });
  const year = [...cards.values()].filter((c) => c.key.startsWith('2026'));
  const yc = buildYearCard(2026, { expenses: ex, log: {} as any, tasks: [], moods: [], vehicles: [], cards: [...cards.values()] }, NOW)!;
  const total = (f: 'spent' | 'income' | 'count') => year.reduce((a, c) => a + c[f], 0);
  near('rok wydatki', '2026', yc.spent, total('spent'));
  near('rok wpływy', '2026', yc.income, total('income'));
  near('rok liczba', '2026', yc.count, total('count'));
});
