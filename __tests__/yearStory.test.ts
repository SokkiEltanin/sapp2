import { buildYearStory, storyYear, spread } from '@/utils/yearStory';

const E = (date: string, amount: number, x: any = {}): any => ({ id: date + amount + (x.storeName ?? ''), type: 'expense', amount, date, note: '', tags: [], source: 'manual', createdAt: '', updatedAt: '', fvOverride: 'variable', ...x });
const item = (name: string, price: number, foodSubcat?: string) => ({ name, price, quantity: 1, unitPrice: price, foodSubcat });
const base: any = { log: {}, tasks: [], moods: [], vehicles: [], cards: [], events: [], employers: [], goods: [], pains: [], expenses: [] };
const NOW = new Date(2026, 11, 26, 12);

describe('Twój rok', () => {
  const expenses = [
    E('2026-05-20', 900, { storeName: 'Ikea' }),
    E('2026-06-01', 50, { storeName: 'Lidl', receiptItems: [item('Mleko 2%', 4, 'nabiał'), item('Kaucja', 0.5, 'napoje')] }),
    E('2026-06-08', 60, { storeName: 'Lidl', receiptItems: [item('Mleko UHT', 4, 'nabiał'), item('Kaucja', 0.5, 'napoje')] }),
    E('2026-07-08', 200, { storeName: 'lidl', receiptItems: [item('Mleko 3,2%', 5, 'nabiał'), item('Kaucja', 0.5, 'napoje')] }),
    E('2026-08-02', 300), E('2026-12-10', 20), E('2025-08-02', 9999, { storeName: 'Lidl' }),
    E('2026-08-05', 5000, { fvOverride: 'transfer' }),
  ];
  const y = buildYearStory(2026, { ...base, expenses, goods: [{ id: 'g', date: '2026-07-01', text: ' spacer ' }, { id: 'h', date: '2025-07-01', text: 'stare' }],
    pains: [{ id: 'p', area: 'legL', part: 'knee', kinds: [], days: { '2026-02-01': 2, '2026-02-02': 2, '2025-02-02': 2 }, createdAt: '', updatedAt: '' }],
    log: { '2026-06-01': [8000, 400], '2026-06-02': [2000, null] } }, NOW)!;
  it('miesiące: najdroższy z całości, najtańszy bez trwającego i zaczętego w połowie', () => {
    expect(y.running).toBe(true);
    expect(y.dear).toEqual({ label: 'maj', spent: 900 });
    expect(y.cheap).toEqual({ label: 'cze', spent: 110 });
    expect(y.card.spent).toBe(1530);
  });
  it('sklep, produkt (bez kaucji), kroki, ciało, dobre rzeczy tylko z roku', () => {
    expect(y.shop).toEqual({ name: 'Lidl', visits: 3, spent: 310 });
    expect(y.product).toMatchObject({ times: 3, spent: 13 });
    expect(y.product!.name.toLowerCase()).toContain('mleko');
    expect(y.totalSteps).toBe(10000);
    expect(y.body).toEqual({ label: 'lewa noga — kolano', days: 2 });
    expect(y.goods).toEqual([{ date: '2026-07-01', text: 'spacer' }]);
    expect(y.from).toBe('2026-05-20');
  });
  it('bez danych sekcje znikają, pusty rok = null', () => {
    expect([y.work, y.mood]).toEqual([null, null]);
    expect(buildYearStory(2024, { ...base, expenses }, NOW)).toBeNull();
  });
  it('kiedy pokazać i rozkład', () => {
    expect(storyYear(new Date(2026, 11, 19))).toBeNull();
    expect(storyYear(NOW)).toBe(2026);
    expect(storyYear(new Date(2027, 0, 3))).toBe(2026);
    expect(spread([1, 2, 3, 4, 5, 6, 7], 4)).toEqual([1, 3, 5, 7]);
    expect(buildYearStory(2026, { ...base, expenses }, new Date(2026, 11, 31, 9))!.running).toBe(false);
  });
});
