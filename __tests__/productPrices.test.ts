import { buildPrices, fmtSize, groupPrices, missingSizes, namesToSize, priceMoves, productName, sizeOptions, storePrices } from '@/utils/productPrices';
import { fixUnits, loadWeightMemory, parseWeightFromName, productGroupKey, savePackSize } from '@/utils/productMemory';
import { useProductMemoryStore } from '@/store/productMemoryStore';
import type { Expense, ReceiptItem } from '@/types/finances';

const it1 = (name: string, price: number, quantity = 1, x: Partial<ReceiptItem> = {}): ReceiptItem => ({ name, price, quantity, unitPrice: price / quantity, foodSubcat: 'nabiał', ...x });
let n = 0;
const e = (date: string, items: ReceiptItem[], storeName = 'Lidl'): Expense => ({ id: `p${n++}`, type: 'expense', amount: 1, date, note: '', tags: [], source: 'manual', storeName, receiptItems: items, createdAt: '', updatedAt: '' });
const NOW = new Date(2026, 11, 30);
const find = (a: ReturnType<typeof buildPrices>, label: string) => a.find((p) => p.label.toLowerCase() === label.toLowerCase())!;

describe('czytanie rozmiaru', () => {
  test('pomyłki czytnika', () => {
    expect(parseWeightFromName('NAPOJ COLA 850m1')).toBe(0.85);
    expect(parseWeightFromName('NAPOJ COLA 1,51')).toBe(1.5);
    expect(parseWeightFromName('WODA NGAZ 11')).toBe(1);
    expect(parseWeightFromName('HummusKlasycz160gl')).toBe(0.16);
    expect(parseWeightFromName('Ogórki kiszone 700gF')).toBe(0.7);
    expect(parseWeightFromName('Zeszyt A5 11')).toBeUndefined();
    expect(parseWeightFromName('Mleko 3,2% 1l')).toBe(1);
    expect(fixUnits('Ser 200g')).toBe('Ser 200g');
  });
  test('nazwy zlepione z Biedronki', () => {
    expect(productName('MasłoEkstraMlek200g')).toBe('Masło Ekstra Mlek');
    expect(productGroupKey('MasłoEkstraMlek200g')).toBe(productGroupKey('Masło wiejskie'));
    expect(productGroupKey('PrzPieprzCzar16g')).not.toBe(productGroupKey('PrzBazylia10g'));
  });
});

describe('ceny za 100 g', () => {
  test('mniejsze opakowanie tańsze na paragonie, droższe za 100 g', () => {
    const all = buildPrices([
      e('2026-06-02', [it1('Masło ekstra 200g', 7)]), e('2026-07-02', [it1('Masło ekstra 200g', 14, 2)]),
      e('2026-12-10', [it1('Masło ekstra 170g', 6.5)]),
    ]);
    const m = find(all, 'Masło ekstra');
    expect(m.change).toMatchObject({ usual: 3.5, last: 3.82, pct: 9, from: 0.2, to: 0.17 });
    expect(priceMoves(all, NOW)).toHaveLength(1);
  });
  test('różne masła to różne produkty, kolejność od najtańszego za 100 g', () => {
    const all = buildPrices([e('2026-12-10', [it1('Masło ekstra 200g', 7), it1('Masło Vita 305g', 8.54), it1('Masło domowe', 5)])]);
    expect(groupPrices(all, productGroupKey('Masło')).map((p) => [p.label, p.last ? Math.round(p.last.per! * 100) / 100 : null]))
      .toEqual([['Masło Vita', 2.8], ['Masło ekstra', 3.5], ['Masło domowe', null]]);
  });
  test('ręczna waga nie nadpisuje opakowań z wagą w nazwie', () => {
    expect(namesToSize({ names: ['Masło 200g', 'Masło 170g'] }, 'Masło 170g')).toEqual(['Masło 170g']);
    expect(namesToSize({ names: ['Masło 200g', 'Masło'] }, 'Masło 200g')).toEqual(['Masło']);
  });
  test('bez rozmiaru nic nie twierdzimy, tylko pytamy', () => {
    const all = buildPrices([e('2026-06-02', [it1('Chleb żytni', 4, 1, { foodSubcat: 'pieczywo' })]), e('2026-12-02', [it1('Chleb żytni', 6, 1, { foodSubcat: 'pieczywo' })])]);
    expect(priceMoves(all, NOW)).toEqual([]);
    expect(missingSizes(all, NOW).map((p) => p.label)).toEqual(['Chleb żytni']);
    expect(sizeOptions(all[0], all)[0]).toEqual({ size: 1, unit: 'szt' });
  });
  test('ważone i na sztuki', () => {
    const all = buildPrices([e('2026-12-01', [it1('Banany', 3, 0.6), it1('Jajka L 10szt', 12)])]);
    expect(find(all, 'Banany').last).toMatchObject({ unit: 'g', per: 0.5 });
    expect(find(all, 'Jajka L').last).toMatchObject({ unit: 'szt', per: 1.2 });
    expect(missingSizes(all, NOW)).toEqual([]);
  });
  test('źle odczytana kwota to nie podwyżka', () => {
    const all = buildPrices([e('2026-06-02', [it1('Ser 100g', 5)]), e('2026-12-02', [it1('Ser 100g', 50)])]);
    expect(all[0].change).toBeUndefined();
  });
  test('gdzie taniej', () => {
    const all = buildPrices([e('2026-11-02', [it1('Ser 100g', 5)]), e('2026-12-02', [it1('Ser 100g', 4)], 'Kaufland')]);
    expect(storePrices(all[0], NOW)).toEqual([{ store: 'Kaufland', per: 4 }, { store: 'Lidl', per: 5 }]);
  });
  test('fmtSize', () => { expect([fmtSize(0.2, 'g'), fmtSize(1.5, 'ml'), fmtSize(0.5, 'ml'), fmtSize(10, 'szt')]).toEqual(['200 g', '1,5 l', '500 ml', '10 szt.']); });
});

describe('rozmiar wpisany ręcznie', () => {
  beforeEach(() => useProductMemoryStore.getState().patch({ weight: {} }));
  const ex = [e('2026-06-02', [it1('Masło domowe', 7)]), e('2026-12-10', [it1('Masło domowe', 6.5)])];
  test('od dnia zakupu: starsze zostają przy starej wadze', async () => {
    await savePackSize(['Masło domowe'], { kg: 0.2 });
    await savePackSize(['Masło domowe'], { kg: 0.17 }, { date: '2026-12-10', before: 0.2 });
    expect(buildPrices(ex, {}, await loadWeightMemory())[0].change).toMatchObject({ pct: 9, from: 0.2, to: 0.17 });
    await savePackSize(['Masło domowe'], { kg: 0.2 }); // „zawsze tyle” czyści starą
    expect(buildPrices(ex, {}, await loadWeightMemory())[0].change).toMatchObject({ pct: -7 });
  });
  test('sztuki, ml i „nie porównuj”', async () => {
    await savePackSize(['Masło domowe'], { pcs: 2 });
    expect(buildPrices(ex, {}, await loadWeightMemory())[0].last).toMatchObject({ unit: 'szt', per: 3.25 });
    await savePackSize(['Masło domowe'], { kg: 0.5, ml: true });
    expect(buildPrices(ex, {}, await loadWeightMemory())[0].last).toMatchObject({ unit: 'ml', per: 1.3 });
    await savePackSize(['Masło domowe'], { pcs: 0 });
    const all = buildPrices(ex, {}, await loadWeightMemory());
    expect(all[0].skipped).toBe(true);
    expect(missingSizes(all, NOW)).toEqual([]);
  });
});

test('5 lat zakupów liczy się szybko', () => {
  const ex = Array.from({ length: 800 }, (_, i) => e(`202${2 + (i % 5)}-${String(1 + (i % 12)).padStart(2, '0')}-1${i % 9}`, Array.from({ length: 15 }, (_, j) => it1(`Produkt nr ${(i * 7 + j) % 400} rodzaj 200g`, 5 + (i % 3)))));
  const t = Date.now(); buildPrices(ex);
  expect(Date.now() - t).toBeLessThan(1500);
});

// 2027-01-01: wydatek z banku ma w dacie godzinę. Zakładka Produkty robiła z tego czarny ekran („Date value out of bounds”).
test('data z godziną liczy się tak samo jak sam dzień', () => {
  const rows = [e('2026-09-10', [it1('Masło 200g', 6)]), e('2026-10-10', [it1('Masło 200g', 6)], 'Biedronka'), e('2026-12-20', [it1('Masło 170g', 6.5), it1('Chleb', 5)]), e('2026-12-22', [it1('Chleb', 5)])];
  const timed = rows.map((x, i) => ({ ...x, date: `${x.date}T0${i}:37:30` }));
  const mem = { maslo: 0.2, 'maslo|do:2026-12-20': 0.25 };
  const a = buildPrices(rows, {}, mem), b = buildPrices(timed, {}, mem);
  expect(b).toEqual(a);
  expect(a.some((p) => p.change)).toBe(true);
  expect([missingSizes(b, NOW), priceMoves(b, NOW)]).toEqual([missingSizes(a, NOW), priceMoves(a, NOW)]);
});
