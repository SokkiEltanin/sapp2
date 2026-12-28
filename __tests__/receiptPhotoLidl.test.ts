import { betterName, fixPhotoName, knownNames } from '@/utils/receiptNames';
import { photoReceipts } from '@/utils/receiptPhotoText';
import { parseReceiptText } from '@/utils/receiptParser';

const HEAD = 'Lidl sp. z o. o. sp. k.\nPARAGON FISKALNY\n';
const read = (t: string, known?: Map<string, string>) => {
  const p = photoReceipts([t], known)[0], r = parseReceiptText(p.text);
  return { sure: p.sure, total: p.total, items: r.items.map((i) => [i.name, i.quantity, i.unitPrice, i.price, i.discount]) };
};
// Układ i pomyłki z prawdziwego wydruku (2026-12-28), kwoty zmyślone.
test('Lidl z kasy: opusty, sklejone kwoty, litera F, kaucja w sumie', () => {
  expect(read(`${HEAD}Ser zolty 2x250g  F  4 ×10,00 40.00C
OPUST Ser żółty 2x250g  F  -5,00
35,00C
Przysnacki Chipsy AF  3 ×5.00 15.00C
OPUST Przysnacki Chipsy A  -1,00
14,00C
F&0 Ciasteczko  F  2 ×2,995,98C
OPUST F&O Ciasteczko  F  -0,98
5,00C
Ogórki_kiszone700gF  1 ×6,00 6.008
Podsuma:  60,00
SPRZEDAZ OPODATKOWANA C  60,00
SUMA PLN  60,00
OPAKOWANIA ZWROTNE WYDANIA
Kaucja PET(1234)  2,0×0,50 1,00
OPAKOWANIA ZWROTNE SUMA  1,00
DO ZAPŁATY  61,00 PLN
KARTA Karta płatnicza  61,00 PLN`)).toEqual({ sure: true, total: 61, items: [
    ['Ser żółty 2x250g', 4, 10, 35, 5], ['Przysnacki Chipsy A', 3, 5, 14, 1], ['F&O Ciasteczko', 2, 2.99, 5, 0.98],
    ['Ogórki kiszone700g', 1, 6, 6, undefined], ['Kaucja (butelka)', 1, 1, 1, undefined]] });
});
test('jedna zgubiona liczba wychodzi z pozostałych, dwie już nie', () => {
  const two = (a: string) => read(`${HEAD}${a}\nPodsuma: 8,00\nSUMA PLN  8,00`);
  const want = { sure: true, items: [['Bułka z dynią', 4, 2.5, 8, 2]] };
  expect(two('Bułka z dynią  F  4 ×2,50\nOPUST Butka z dynią  F  -2,00\n8,00C')).toMatchObject(want); // bez wartości
  expect(two('Bułka z dynią  F  4 ×2,50 10,00C\nOPUST Butka z dynią  F\n8,00C')).toMatchObject(want); // bez opustu
  expect(two('Bułka z dynią  F  4 ×2,50 10,00C\nOPUST Butka z dynią  F  -2,00')).toMatchObject(want); // bez ceny po
  expect(two('Bułka z dynią  F  4 ×2,50 10,00C\n-2,00\nOPUST Butka z dynią  F  8,00C')).toMatchObject(want); // kolejność
  expect(two('Bułka z dynią  F  4 ×2,50 10,00C\nOPUST Butka z dynią  F').sure).toBe(false);
  expect(two('Bułka z dynią  F  4 ×2,50 10,00C\nOPUST Butka z dynią  F  -2,00\n7,00C').sure).toBe(true); // opust pewny z sumy
});
// Zrzut z telefonu (2026-12-28): druk z tyłu papieru prześwitywał przez paragon.
test('śmieci z tyłu papieru: litera w nazwie zostaje, śmieć znika', () => {
  const t = (mid: string) => read(`${HEAD}Przysnacki Chipsy A  3 ×5,00 15,00C\nOPUST Przysnacki Chipsy A  F  -1,00\n${mid}14,00C\nCamembert 120g FV6M6S  4 ×2,00 8,00C\nOPUST Camembert 120g  F  -2,00\n6,00C\nSUMA PLN  20,00`);
  const want = { sure: true, items: [['Przysnacki Chipsy A', 3, 5, 14, 1], ['Camembert 120g', 4, 2, 6, 2]] };
  expect(t('')).toMatchObject(want);
  expect(t('warsztat.\n')).toMatchObject(want);
  expect(t('dom 1,2\n').items.map((i) => i[0])).toContain('Przysnacki Chipsy A'); // blok niepewny, nazwa i tak cała
});
test('ten sam produkt dwa razy = jedna nazwa, „I” przeczytane jako 1 znika', () => {
  expect(read(`${HEAD}F80 Ciasteczko  F  1 ×2,00 2,00C\nF&0 Ciasteczko  F  1 ×2,00 2,00C\nKotlin Ketchup 950g1  1 ×4,00 4,00B\nSUMA PLN  8,00`).items.map((i) => i[0]))
    .toEqual(['F&O Ciasteczko', 'F&O Ciasteczko', 'Kotlin Ketchup 950g']);
});
test('nazwy: tylko litery o tym samym kształcie', () => {
  for (const [a, b] of [['Oliuki bez pestek', 'Oliwki bez pestek'], ['Canenbert 120g', 'Camembert 120g'], ['Dzen 100x z ouoców', 'Dżem 100% z owoców'],
    ['Butka z dynią', 'Bułka z dynią'], ['BUTKA', 'BUŁKA'], ['Koto przednie', 'Koło przednie'], ['F&0 Ciasteczko', 'F&O Ciasteczko'], ['Masto extra', 'Masło extra']]) expect(fixPhotoName(a)).toBe(b);
  for (const a of ['Napoje', 'Szynka drob', 'Master', 'Tester', 'Bułka z dynia', 'Milka', 'Siedziby', 'Mleko 1,5l', 'Tarcza hamulcowa SHIMANO', 'KotlinKetchup']) expect(fixPhotoName(a)).toBe(a);
  expect(fixPhotoName('śr.d.czyszcz.tazienek 85')).toBe('śr.d.czyszcz.łazienek 85');
  expect(betterName('Dzem', 'Dżem')).toBe('Dżem');
  expect(betterName('Chipsy A', 'Chipsy B')).toBe('Chipsy A');
});
test('produkt, który już kupowałeś, dostaje znaną pisownię', () => {
  const k = knownNames(['Tarcza SHIMANO', 'Tarcza SHIMANO', 'Tarcza SHINANO', 'Kawiarka Moka 3', 'Chipsy A', 'Piwo 0,5l']);
  expect(fixPhotoName('Tarcza SHINANO', k)).toBe('Tarcza SHIMANO'); // częstsza pisownia
  expect(fixPhotoName('Kauiarka Noka 3', k)).toBe('Kawiarka Moka 3');
  expect(fixPhotoName('Kawiarka Moka 6', k)).toBe('Kawiarka Moka 6'); // inny rozmiar = inny produkt
  expect(fixPhotoName('Chipsy B', k)).toBe('Chipsy B');
  expect(fixPhotoName('Piwo 1,5l', k)).toBe('Piwo 1,5l');
  expect(read('Sklep\nPARAGON FISKALNY\nKauiarka Noka 3  20,00A\nSUMA PLN 20,00', k)).toMatchObject({ sure: true, items: [['Kawiarka Moka 3', 1, 20, 20, undefined]] });
});
