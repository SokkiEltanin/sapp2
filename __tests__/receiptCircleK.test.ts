// Stacja Circle K (2026-12-29): ilość słowem („litry”), „zł” przy cenie, numer pompy i opust z nazwą. Układ jak na wydruku, dane zmyślone.
import { receiptFuel } from '@/utils/receiptFuel';
import { parseReceiptText } from '@/utils/receiptParser';
import { photoReceipts } from '@/utils/receiptPhotoText';

const slip = (items: string, total: string) => `Circle K Polska Sp. z o.o.
Circle K Express nr 00000
NIP 0000000000
nr wydr. 000001/0001
PARAGON FISKALNY
${items}
Suma Opustów  -1,00
Sprzed, opod. PTU B  ${total}
Kwota PTU B 08,00%  1,00
SUMA PTU  1,00
SUMA PLN  ${total}
ROZLICZENIE PŁATNOSCI
Karta kredytowa  ${total}
Wpłacono razem  ${total}
2026-01-02  10:20
Sprzedaz  PLN${total.replace(',', '.')}
TSI:05/01/2026 12:00`;
const read = (text: string) => { const p = photoReceipts([text])[0]; return { sure: p.sure, r: parseReceiptText(p.text) }; };

test.each([['ze zdjęcia', '1itry', 'z'], ['czysto', 'litry', 'zł']])('Circle K %s: litry, cena, opust, suma co do grosza', (_, unit, cur) => {
  const { sure, r } = read(slip(`.MILES DIESEL (P2)\n20,50 ${unit} * 6,00 ${cur} 123,00 B\nOPUST .MILES DIESEL (P2)  -1,00 B`, '122,00'));
  expect([sure, r.storeName, r.date, r.total]).toEqual([true, 'Circle K', '2026-01-02', 122]);
  expect(r.items.map((i) => [i.name, i.quantity, i.unitPrice, i.price, i.discount])).toEqual([['MILES DIESEL', 20.5, 6, 122, 1]]);
  expect(receiptFuel({ receiptItems: r.items })).toEqual({ type: 'diesel', liters: 20.5, amount: 122, discount: 1 });
});

test('Circle K: benzyna razem z hot dogiem', () => {
  const { sure, r } = read(slip('.MILES 95 (P11)\n10,00 litrów * 6,50 zł 65,00 B\nOPUST .MILES 95 (P11)  -1,00 B\nHOT DOG\n2 sztuki * 9,50 zł 19,00 B', '83,00'));
  expect(sure).toBe(true);
  expect(r.items.map((i) => [i.name, i.quantity, i.price])).toEqual([['MILES 95', 10, 64], ['HOT DOG', 2, 19]]);
  expect(receiptFuel({ receiptItems: r.items })).toEqual({ type: 'benzyna', liters: 10, amount: 64, discount: 1 });
});
