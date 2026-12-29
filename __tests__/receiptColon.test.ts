import { parseReceiptText } from '@/utils/receiptParser';

const items = (t: string) => parseReceiptText(t).items.map((i) => [i.name, i.quantity, i.unitPrice, Math.round(i.price * 100) / 100]);
test('stacja: litry i cena w nazwie, obniżka, „SUMA : PLN”, „DO ZAPLATY :”', () => {
  const t = 'ORLEN S.A.\nPARAGON FISKALNY\nEFECTA 95 CN27101245 (B)D(1) 20.5*6.00\n123.00B\nOBNIŻKA  -4.10B\nSuma obniżek:  4.10\nSprzedaż opodatkowana B:  118.90\nKwota PTU B 8%  8.81\nSUMA PTU  8.81\nSUMA :  PLN  118.90\nDO  ZAPŁATY :  118.90\nKarta:  118.90\n05-11-2026 10:00';
  const r = parseReceiptText(t);
  expect([r.storeName, r.date, r.total]).toEqual(['Orlen', '2026-11-05', 118.9]);
  expect(items(t)).toEqual([['EFECTA 95', 20.5, 6, 118.9]]);
});
test('stacja z produktami', () => {
  const t = 'ORLEN S.A.\nPARAGON FISKALNY\nEFECTA 95 CN27101245 (B)D(4) 20*6.00  120.00B\nHOT DOG KABANOS (C) 2*9.99  19.98C\nKAWA LATTE DUŻA (B) 1*12.99  12.99B\nOBNIŻKA  -3.00B\nSUMA PTU  9.90\nSUMA:  PLN  149.97\nDO ZAPŁATY:  149.97';
  expect(parseReceiptText(t).total).toBe(149.97);
  expect(items(t).map((i) => [i[1], i[2], i[3]])).toEqual([[20, 6, 120], [2, 9.99, 19.98], [1, 12.99, 9.99]]);
});
test('Action: ilość w nazwie, urwana pierwsza litera w „Kwota PTU”', () => {
  const t = 'Action Poland Sp. Z O.O.\nPARAGON FISKALNY\n1234567 środek do łazienek 10001 2*8.49  16.98A\nSprzedaż opodatkowana A:  16.98\nwota PTU A 23%  3.18\nSUMA PTU  3.18\nSUMA:  PLN 16.98\nDO ZAPKATY:  16.98\nKarta:  16.98\n05-11-2026 10:00';
  expect(parseReceiptText(t)).toMatchObject({ storeName: 'Action', total: 16.98, date: '2026-11-05' });
  expect(items(t)).toEqual([['Środek do łazienek 10001', 2, 8.49, 16.98]]);
});
test('sztuki w nazwie: „1.00 szt*189.99”', () => {
  const t = 'Sklep rowerowy\nPARAGON FISKALNY\nAB100200 Koło przednie Draft Di 1.00 szt*189.99  189.99A\nAB10030 Tarcza hamulcowa Deor 2.00 szt*74.99  149.98A\nSprzedaż opodatkowana A:  339.97\nKwota PTU A 23%  63.57\nSUMA PTU  63.57\nSUMA:  PLN 339.97\nDO ZAPŁATY:  339.97\nGotówka:  339.97';
  expect(parseReceiptText(t).total).toBe(339.97);
  expect(items(t)).toEqual([['AB100200 Koło przednie Draft Di', 1, 189.99, 189.99], ['AB10030 Tarcza hamulcowa Deor', 2, 74.99, 149.98]]);
});
test('inicjały kasjera „BP” na dole to nie stacja, w nagłówku tak', () => {
  const low = 'Sklep A\nul. B 1\n00-000 C\nx1\nx2\nx3\nx4\nPARAGON FISKALNY\nKoło  189.99A\nSprzedaż opodatkowana A:  189.99\nKwota PTU A 23%  35.53\nSUMA PTU  35.53\nSUMA: PLN 189.99\nGolówka:  189.99\nF0001 #RZ BP  05-11-2026 10:00';
  expect(parseReceiptText(low)).toMatchObject({ total: 189.99, date: '2026-11-05' });
  expect(parseReceiptText(low)).toMatchObject({ storeName: 'Sklep A', storeGuess: true }); // nieznany sklep = pierwsza linia nagłówka
  expect(items(low)).toHaveLength(1);
  expect(parseReceiptText('BP Europa SE\nPARAGON FISKALNY\nKawa  9.99A\nSUMA PLN 9.99').storeName).toBe('BP');
});
