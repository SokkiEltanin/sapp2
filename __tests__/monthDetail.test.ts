import { buildMonthCards } from '@/utils/monthCards';
import { albumYears, barHeights, buildMonthDetail, oneoffOf, type MonthDetailInput } from '@/utils/monthDetail';
import type { Expense } from '@/types/finances';

const E = (date: string, amount: number, extra: Partial<Expense> = {}): Expense => ({ id: `${date}-${amount}-${extra.storeName ?? ''}`, type: 'expense', amount, date, note: '', tags: [], source: 'manual', createdAt: '', updatedAt: '', ...extra } as unknown as Expense);
const NOW = new Date(2026, 11, 27, 12);
const inp = (expenses: Expense[], o: Partial<MonthDetailInput> = {}): MonthDetailInput => ({ expenses, log: {}, tasks: [], moods: [], pains: [], vehicles: [], ...o });
const open = (key: string, expenses: Expense[], o: Partial<MonthDetailInput> = {}) => {
  const d = inp(expenses, o);
  return buildMonthDetail(key, buildMonthCards(expenses, d.log, NOW, true), d, NOW)!;
};
const base = [E('2026-08-01', 1000), E('2026-09-02', 1100), E('2026-10-03', 900)];

describe('karta miesiąca z albumu', () => {
  it('jednorazowy duży wydatek: miesiąc bez niego i porównanie ze zwykłym', () => {
    const m = open('2026-11', [...base, E('2026-11-14', 8000, { storeName: 'Auto' }), E('2026-11-05', 950)]);
    expect(m.oneoff).toMatchObject({ name: 'Auto', amount: 8000, pct: 89 });
    expect(m.usual).toBe(950);
    expect(m.typical).toBe(1000);
    expect(m.diffPct).toBe(-5);
    expect(m.days[m.peak!]).toMatchObject({ d: 14, v: 8000, name: 'Auto' });
    expect(m.days).toHaveLength(30);
  });
  it('jednorazowy wydatek z wcześniejszego miesiąca nie podnosi „zwykle”', () => {
    const m = open('2026-11', [...base, E('2026-09-20', 5000, { storeName: 'Meble' }), E('2026-11-05', 1000)]);
    expect(m.typical).toBe(1000);
    expect(m.oneoff).toBeNull();   // 1000 z „Wydatek” wraca co miesiąc
  });
  it('co miesiąc w tym samym miejscu to nie jednorazowy; mały też nie', () => {
    const rent = (d: string) => E(d, 1800, { storeName: 'Najem' });
    expect(oneoffOf([rent('2026-11-01')], [rent('2026-10-01')], 2000)).toBeNull();
    expect(oneoffOf([rent('2026-11-01')], [], 2000)?.amount).toBe(1800);
    expect(oneoffOf([rent('2026-11-01')], [], 1800)).toBeNull();   // cały miesiąc: „bez tego 0,00 zł” nic nie mówi
    expect(oneoffOf([E('2026-11-01', 300)], [], 400)).toBeNull();
  });
  it('pierwszy, niepełny miesiąc nie wchodzi do porównań', () => {
    const m = open('2026-11', [E('2026-10-25', 100), E('2026-11-05', 1000)]);
    expect(m.typical).toBeNull();
    expect(m.diffPct).toBeNull();
    expect(m.changes).toEqual([]);
  });
  it('trwający miesiąc: bez procentów, dni do dziś, bez odznak', () => {
    const ex = [...base, E('2026-12-10', 10)];
    const cards = buildMonthCards(ex, {}, NOW, true);
    expect(cards[0]).toMatchObject({ key: '2026-12', running: true, badges: [] });
    expect(buildMonthCards(ex, {}, NOW).some((c) => c.key === '2026-12')).toBe(false);
    const m = open('2026-12', ex);
    expect(m.diffPct).toBeNull();
    expect(m.days).toHaveLength(27);
  });
  it('Ty: humor, zadania i ból wobec poprzedniego miesiąca', () => {
    const ex = [...base, E('2026-11-05', 1000)];
    const mood = (date: string, v: number) => ({ id: date, date, mood: v, energy: 3, tags: [], createdAt: '', updatedAt: '' });
    const task = (d: string) => ({ id: d, title: 'x', status: 'done', completedAt: `${d}T12:00:00.000Z` });
    const m = open('2026-11', ex, {
      log: { '2026-11-02': [8000, 480], '2026-10-02': [6000, null] },
      moods: [mood('2026-11-02', 4), mood('2026-11-03', 3), mood('2026-10-02', 2)] as any,
      tasks: [task('2026-11-02'), task('2026-11-03'), task('2026-10-02')] as any,
    });
    expect(m.steps).toEqual({ v: 8000, prev: 6000 });
    expect(m.sleep).toEqual({ v: 480, prev: null });
    expect(m.mood).toEqual({ avg: 3.5, days: 2, prev: 2 });
    expect(m.tasks).toEqual({ n: 2, prev: 1 });
    expect(m.car).toBeNull();
    expect(m.body).toBeNull();
  });
});

describe('album i słupki', () => {
  it('rząd = kwartał, tylko kwartały z danymi, najnowszy rok pierwszy', () => {
    const y = albumYears(buildMonthCards([E('2025-12-02', 5), ...base, E('2026-12-10', 10)], {}, NOW, true));
    expect(y.map((x) => x.year)).toEqual(['2026', '2025']);
    expect(y[0].cells.map((c) => c.key.slice(5))).toEqual(['07', '08', '09', '10', '11', '12']);
    expect(y[0].cells[0].card).toBeNull();
    expect(y[0].avg).toBe(1000);       // bez trwającego
  });
  it('jeden wielki dzień jest ucięty, a reszta zostaje czytelna', () => {
    const b = barHeights([10, 8000, 100, 50]);
    expect(b[1]).toEqual({ h: 1, cut: true });
    expect(b[2].h).toBeGreaterThan(0.5);
    expect(barHeights([10, 20, 15]).some((x) => x.cut)).toBe(false);
    expect(barHeights([0, 0])).toEqual([{ h: 0, cut: false }, { h: 0, cut: false }]);
  });
});
