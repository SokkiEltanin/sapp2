import { agrees, applyRules, itemsFromLines, learnLines, learnShop, readLines, setRole, sumOf, totalOf } from '@/utils/receiptLines';
import { parseReceiptText } from '@/utils/receiptParser';

// Poprawianie linii i próbowanie układów (2026-12-29). Dane zmyślone; NIP 1234563218 ma tylko poprawną cyfrę kontrolną.
const HEAD = 'Sklepik Testowy\nNIP 123-456-32-18\nPARAGON FISKALNY\n';
const at = (ls: ReturnType<typeof readLines>, re: RegExp) => ls.findIndex((l) => re.test(l.text));

test('bez zmian linie dają te same pozycje i tę samą sumę', () => {
  const r = parseReceiptText(`${HEAD}Chleb  4,00 C\nSer żółty  2 x 5,00  10,00 C\nRabat  -1,00\nSUMA PLN  13,00\nKarta  13,00`);
  const ls = readLines(r);
  expect(itemsFromLines(r.items, ls)).toEqual(r.items);
  expect([sumOf(r.items), totalOf(ls)]).toEqual([13, 13]);
  expect(ls.filter((l) => l.noise).map((l) => l.text)).toEqual(['Karta  13,00']);
});

test('zła linia: pomiń, rabat, produkt i suma', () => {
  const r = parseReceiptText(`${HEAD}Chleb  4,00 C\nPunkty stałego klienta  7,00\nMasło  9,00 C\nBonifikata  2,00\nNależność ogółem  11,00`);
  let ls = readLines(r);
  expect(agrees(itemsFromLines(r.items, ls), totalOf(ls))).toBe(false);
  ls = setRole(ls, at(ls, /^Punkty/), 'skip');
  ls = setRole(ls, at(ls, /^Bonif/), 'discount');
  ls = setRole(ls, at(ls, /^Należ/), 'total');
  const items = itemsFromLines(r.items, ls);
  expect(items.map((i) => [i.name, i.price, i.discount ?? 0])).toEqual([['Chleb', 4, 0], ['Masło', 7, 2]]);
  expect(agrees(items, totalOf(ls))).toBe(true);

  // zapamiętane: następny paragon z tego sklepu (ten sam NIP) wychodzi od razu, inny sklep bez zmian
  const rules = learnLines({}, r, ls)!;
  const next = (nip: string) => applyRules(parseReceiptText(`Inny napis\nNIP ${nip}\nPARAGON FISKALNY\nWoda  3,00 A\nPunkty stałego klienta  3,00\nKawa  20,00 A\nBonifikata  5,00\nNależność ogółem  18,00`), rules);
  expect(next('1234563218').items.map((i) => [i.name, i.price])).toEqual([['Woda', 3], ['Kawa', 15]]);
  expect(next('1234563218')).toMatchObject({ total: 18, totalSeen: true });
  expect(next('5260250995').items).toHaveLength(parseReceiptText('Woda  3,00 A\nPunkty stałego klienta  3,00\nKawa  20,00 A\nBonifikata  5,00\nNależność ogółem  18,00').items.length);
});

test('reguła, która psułaby sumę, nie działa; zła suma niczego nie uczy', () => {
  const r = parseReceiptText(`${HEAD}Chleb  4,00 C\nTorba  1,00 A\nSUMA PLN  5,00`);
  const skip = { 'nip:1234563218|torba': 'skip' };
  expect(applyRules(r, skip).items).toHaveLength(2);
  const ls = readLines(r);
  expect(learnLines({}, r, setRole(ls, at(ls, /^Torba/), 'skip'))).toBeNull();
});

test('nazwa sklepu wraca po NIP; źle odczytany NIP nie uczy', () => {
  const text = `${HEAD}Chleb  4,00 C\nSUMA PLN  4,00`;
  const rules = learnShop({}, text, 'Piekarnia')!;
  expect(applyRules(parseReceiptText(text), rules).storeName).toBe('Piekarnia');
  expect(learnShop(rules, text, 'Piekarnia')).toBeNull();
  expect(learnShop({}, text.replace('32-18', '32-19'), 'Piekarnia')).toBeNull();
});

test('nieznany sklep z układem Kauflandu i Biedronki czyta się po sumie', () => {
  const k = parseReceiptText('Sklepik\nCena PLN\nMydłoTest\n2 * 5,00  10,00 A\nKaszaTest  2 * 7,50  15,00 C\nSuma cząstkowa  25,00\nPromocja\nKupon  -5,00\nSuma  20,00\nPłatność kartą  20,00\nVat %  Brutto  Netto  VAT\nA=23,00%  8,00  6,50  1,50');
  expect([k.storeName, k.items.map((i) => i.price)]).toEqual([undefined, [8, 12]]);
  const b = parseReceiptText('Sklepik\nNazwa  PTU  Ilość  Cena  Wartość\nKetTest 990 g  B  2 x  12,00  24,00\nOpust  -10,00\n14,00\nSerTest 300g  C  4 x  9,00  36,00\nOpust  -16,00\n20,00\nOPUSTY ŁĄCZNIE:  -26,00\nSuma PLN  34,00');
  expect(b.items.map((i) => i.price)).toEqual([14, 20]);
});
