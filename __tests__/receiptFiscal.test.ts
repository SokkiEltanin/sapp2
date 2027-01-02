import { parseReceiptText } from '@/utils/receiptParser';
import { photoReceipts } from '@/utils/receiptPhotoText';
import { receiptFuel } from '@/utils/receiptFuel';

// Zwykła kasa fiskalna w małym sklepie, na stacji i w sieciówce (2026-12-29). Dane zmyślone, układy jak na wydrukach.
const rows = (t: string) => parseReceiptText(t).items.map((i) => [i.name, i.quantity, i.price, i.discount ?? 0]);

test('nazwa w jednej linii, ilość i cena pod nią', () => {
  const t = `SKLEPTEST\nSKLEP-TEST\n00-001 Testowo, ul. Zmyślona 3\nNIP 1234563218  nr:1\nPARAGON FISKALNY\nProfil 80x80x4 S1\n3kg ×6.00 18.00A\nKolanko 3/4 MOS 2szt, x5,00 10,00A\nWKŁAD DO FILTRA PP10\n1szt. x6,00 6,00A\nSPRZEDAZ OPODATKOWANA A  34,00\nPTU A 23%  6.36\nSUMA PTU  6.36\nSUMA PLN  34,00\nGOTOWKA  34,00 PLN\n00004 #001  2026-02-18 09:38`;
  expect(rows(t)).toEqual([['Profil 80x80x4 S1', 3, 18, 0], ['Kolanko 3/4 MOS', 2, 10, 0], ['WKŁAD DO FILTRA PP10', 1, 6, 0]]);
  expect(parseReceiptText(t)).toMatchObject({ storeName: 'SKLEP-TEST', storeGuess: true, paymentMethod: 'cash', total: 34 });
  expect(photoReceipts([t])[0].sure).toBe(true);
});

test('stacja: opust pod paliwem, litry do tankowania', () => {
  const t = `BP Europa SE\nNIP 1234563218\nPARAGON FISKALNY\nBENZ95 ACT. Pompa # 4  20,4L * 6,51 132.80 B\nOPUST BENZ95 ACT. Pompa # 4  -2,04 B\nSuma Opustów  -2,04\nSprzed. opod. PTU B  130,76\nKwota PTU B 08,00%  9,69\nSUMA PTU  9,69\nSUMA PLN  130,76\nPłatność  Mastercard-C 130,76\nWpłacono razem  130,76`;
  expect(rows(t)).toEqual([['BENZ95 ACT', 20.4, 130.76, 2.04]]);
  expect(receiptFuel({ receiptItems: parseReceiptText(t).items })).toEqual({ liters: 20.4, amount: 130.76, type: 'benzyna', discount: 2.04 });
  expect(rows(t.replace(/BENZ95 ACT\./g, 'PALIWO LPG'))[0][0]).toBe('PALIWO LPG');
});

test('kod przed nazwą, „1 * 55,00 = 55,00”, opust w osobnej linii', () => {
  const t = `HALFPRICE\nNIP:1234563218\nPARAGON FISKALNY\n5900000000000 SPODNIE X1\n1 * 55,00 = 55,00 A\nOPUST DO 5900000000000 SPODNIE X1\n-22,00\n2200000000000 TORBA PAP\n1*1,00 = 1,00 A\nOPUST DO 2200000000000 TORBA PAP\n-0,99\nOpusty łącznie  -22,99\nSp.op.A  33,01\nPTU A=23,00%  6,17\nSUMA PTU  6,17\nSUMA PLN  33,01\nZAPŁACONO KARTA PLN  33,01`;
  expect(rows(t)).toEqual([['SPODNIE X1', 1, 33, 22], ['TORBA PAP', 1, 0.01, 0.99]]);
  expect(parseReceiptText(t).storeName).toBe('HalfPrice');
});

test('gdy ilość × cena się nie zgadza, układ kasy fiskalnej nie zgaduje', () => {
  const p = parseReceiptText('SKLEPIK\nNIP 1234563218\nPARAGON FISKALNY\nKabel\n2szt. x5,00 11,00A\nSUMA PLN  11,00');
  expect(p.items.reduce((s, i) => s + i.price, 0)).toBe(11);
});
