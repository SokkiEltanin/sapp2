import { photoReceipts } from '@/utils/receiptPhotoText';
import { parseReceiptText } from '@/utils/receiptParser';

// E-paragon Żabki (2026-12-29): układ jak prawdziwy, dane zmyślone.
const T = (cola: string, sok: string, when: string) => `Żabka eParagon
Sklep Żabka nr Z0000
ul. Polna 1, 00-000 Miasto
NIP 0000000000  nr:1
PARAGON FISKALNY
NAPOJ COLA ${cola}-A  2szt. x10.50 21.00A
OPUST NAPOJ COLA ${cola}-A  -4.00A
SOK ${sok}-A  3szt. x5.00 15.00A
OPUST SOK ${sok}-A  -1.50A
SPRZEDAŻ OPODATKOWANA A  30.50
PTU A 23%  5.70
SUMA PTU  5.70
SUMA PLN  30.50
OPAKOWANIA ZWROTNE WYDANIA
KAUCJA ZA BUT. PLASTIKOWA  2.50
OPAKOWANIA ZWROTNE SUMA  2.50 PLN
DO ZAPŁATY  33.00 PLN
ROZLICZENIE PŁATNOŚCI
INNA Karta kred.  33.00 PLN
00001 #z0000-1 kasjer_1  ${when}`;
const items = [['NAPOJ COLA 1,5l', 2, 17, 4], ['SOK 850ml', 3, 13.5, 1.5], ['Kaucja (butelka)', 1, 2.5, undefined]];
const short = (r: ReturnType<typeof parseReceiptText>) => r.items.map((i) => [i.name, i.quantity, i.price, i.discount]);

test('zdjęcie / zrzut e-paragonu: sklep, data sklejona z godziną, litry i mililitry', () => {
  const [r] = photoReceipts([T('1,51', '850m1', '2026-12-0518:00')]);
  expect(r).toMatchObject({ sure: true, total: 33, storeName: 'Żabka' });
  const p = parseReceiptText(r.text);
  expect(p.date).toBe('2026-12-05');
  expect(short(p)).toEqual(items);
});
test('wklejony tekst: to samo', () => {
  const p = parseReceiptText(T('1,5l', '850ml', '2026-12-05 18:00').replace(/ {2}/g, ' '));
  expect([p.storeName, p.date, p.total]).toEqual(['Żabka', '2026-12-05', 33]);
  expect(short(p)).toEqual(items);
});
test('jedna puszka: „-A” po spacji, kaucja za puszkę', () => {
  const [r] = photoReceipts([`Sklep Żabka Z0000\nPARAGON FISKALNY\nNAPOJ ENERGY FREE -A  1szt. x7.10 7.10A\nSUMA PTU  1.33\nSUMA PLN  7.10\nOPAKOWANIA ZWROTNE WYDANIA\nKAUCJA ZA PUSZKE  0.50\nOPAKOWANIA ZWROTNE SUMA  0.50 PLN\nDO ZAPLATY  7.60 PLN\n00001 #z0000-1  2026-12-0511:59`]);
  expect(r).toMatchObject({ sure: true, total: 7.6 });
  expect(short(parseReceiptText(r.text))).toEqual([['NAPOJ ENERGY FREE', 1, 7.1, undefined], ['Kaucja (puszka)', 1, 0.5, undefined]]);
});
