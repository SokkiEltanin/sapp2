import { readFileSync } from 'fs';
import { parseReceiptText } from '@/utils/receiptParser';
import { joinPages, photoReceipts } from '@/utils/receiptPhotoText';

// E-paragon w PDF (2026-12-29): strony długiego paragonu Biedronki czytane osobno i sklejane. Dane zmyślone, układ jak na wydruku.
const P1 = `Biedronka
Sklep 0000 TESTOWA 1
05.12.2026 12:30
NIEFISKALNY
Nazwa  PTU  Ilość  Cena  Wartość
MydłoTest1I  A  1.000 x  6,00  6,00
Rabat  -2,00
4,00
CukTestLuz;  A  0.500 x  20,00  10,00
0000/1/1111/05.12.2026  Strona 1 z 2`;
const P2 = `KapsuIkiTest1Uszt  A  1.000 x  14,00  14,00
PrzyprTest8 g  C  1.000  2,50  2,50
Sprzedaż opodatkowana A  28,00
Suma PLN  30,50
Karta płatnicza  30,50
0000/1/1111/05.12.2026  Strona 2 z 2`;

test('strony sklejają się w jeden paragon z sumą z ostatniej', () => {
  const pages = joinPages([P1, P2]);
  expect(pages).toHaveLength(1);
  const [r] = photoReceipts(pages);
  expect(r).toMatchObject({ storeName: 'Biedronka', total: 30.5, items: 4, sure: true });
  expect(parseReceiptText(r.text).date).toBe('2026-12-05');
  expect(parseReceiptText(r.text).items.map((i) => i.name)).toEqual(['MydłoTest1l', 'CukTestLuz', 'KapsułkiTest10szt', 'PrzyprTest8 g'].map((n) => n.replace('Kapsuł', 'Kapsul')));
});

test('dwa paragony w jednym pliku zostają osobno, pusta strona wypada', () => {
  const one = (n: string, z: string) => `Biedronka\n${n}  C  1 x  ${z}  ${z}\nSuma PLN  ${z}`;
  expect(joinPages([one('Chleb', '4,00'), '', 'Numer transakcji  1', one('Masło', '7,00')])).toHaveLength(2);
  expect(joinPages([])).toEqual([]);
});

test('„OPUSTY ŁĄCZNIE” nie odejmuje się drugi raz od ostatniej pozycji', () => {
  const r = parseReceiptText('Biedronka\nPARAGON FISKALNY\nKetTest 990 g  B  2 x  12,00  24,00\nOpust  -10,00\n14,00\nSerTest 300g  C  4 x  9,00  36,00\nOpust  -16,00\n20,00\nOPUSTY ŁĄCZNIE:  -26,00\nSuma PLN  34,00');
  expect(r.items.map((i) => i.price)).toEqual([14, 20]);
  expect(r.total).toBe(34);
});

test('nazwa złamana na dwie linie skleja się z gramaturą', () => {
  const r = parseReceiptText('Biedronka\nPrzyprTest 9 g  B  1.000 x  2,00  2,00\nKorzenTest16\n20g  B  1.000 x  3,00  3,00\nSuma PLN  5,00');
  expect(r.items.map((i) => i.name)).toEqual(['PrzyprTest 9 g', 'KorzenTest16 20g']);
});

test('PDF podpięty: udostępnianie, wybór pliku i rozpoznanie po zawartości', () => {
  expect(readFileSync('plugins/withReceiptShareIntent.js', 'utf8').match(/application\/pdf/g)).toHaveLength(2);
  expect(readFileSync('plugins/ocr/ReceiptOcrModule.java', 'utf8')).toMatch(/boolean pdf\(\)/);
  expect(readFileSync('plugins/ocr/OcrService.java', 'utf8')).toMatch(/%PDF-/);
});
