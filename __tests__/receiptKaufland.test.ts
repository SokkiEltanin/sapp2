import { parseReceiptText } from '@/utils/receiptParser';
import { photoReceipts } from '@/utils/receiptPhotoText';

// Kaufland, kupon na cały paragon (2026-12-29). Dane zmyślone, układ jak w „Receipt copy”.
const BODY = `Beauty / Zdrowie / Dziecko
MydłoTestPink90g  5,00 A
Myd}oTestCocon90g
2 * 5,00  10,00 A
Delikatesy/Dania gotowe/Marynaty
KluskiTest400g *  4,00 C
0szczędzasz 25% lub 1,50 PLN!
KaszaTest  2 * 7,50  15,00 C`;
const END = `-Promocja--
Kupon XTRA  -10,00
Suma  24,00
Płatność kartą  24,00
Reszta  0,00
Vat %  Brutto  Netto  VAT`;
const prices = (t: string) => parseReceiptText(t).items.map((i) => i.price);

test('kupon na cały paragon rozkłada się po pozycjach, bez tych z „*”', () => {
  const [r] = photoReceipts([`Kaufland Polska Markety\n05.12.2026 - 09:43\nCena PLN\n${BODY}\nSuma cząstkowa  34,00\n${END}`]);
  expect(r).toMatchObject({ storeName: 'Kaufland', total: 24, sure: true });
  const p = parseReceiptText(r.text);
  expect(p.items.map((i) => [i.name, i.price, i.discount ?? 0])).toEqual([
    ['MydłoTestPink90g', 3.33, 1.67], ['MydłoTestCocon90g', 6.67, 3.33], ['KluskiTest400g', 4, 0], ['KaszaTest', 10, 5],
  ]);
  expect(p.totalDiscount).toBe(10);
  expect(p.items[0].promotion).toBe('Kupon XTRA');
});

test('gdy kupon nie tłumaczy różnicy, ceny zostają i formularz pokaże różnicę', () => {
  expect(prices(`Kaufland\nCena PLN\n${BODY}\nSuma cząstkowa  34,00\n${END.replace(/24,00/g, '20,00')}`)).toEqual([5, 10, 4, 15]);
});

test('ten sam układ bez „Cena PLN” (papier, ucięte zdjęcie)', () => {
  expect(prices(`Kaufland Polska Markety\nPARAGON FISKALNY\n${BODY}\nSuma PLN  34,00\nPłatność kartą  34,00`)).toEqual([5, 10, 4, 15]);
});
