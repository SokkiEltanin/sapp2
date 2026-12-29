// Paragony z kas Kauflandu, Biedronki i sklepów LPP (2026-12-29). Układ jak na wydruku, wszystkie dane zmyślone.
import { guessItemCategory } from '@/utils/itemCategory';
import { categorizeFoodSubcat, parseReceiptText, splitGlued } from '@/utils/receiptParser';
import { cleanPhotoText, photoReceipts } from '@/utils/receiptPhotoText';

const read = (text: string) => { const p = photoReceipts([text])[0]; return { ...p, r: parseReceiptText(p.text) }; };
const rows = (text: string) => read(text).r.items.map((i) => [i.name, i.quantity, i.unitPrice, i.price]);

const KAUFLAND = `Kaufland Polska
NIP 0000000000
PARAGON FISKALNY
CzerwoneWino0,75L*  H
1SZT ×10,00 10,00A
CiastoKruche300G  t 2SZT ×3,00 6,00C
Opłata za plastik  t 3SZT x0,20 0,60C
SzponderWotowyLuzt  0,500KG ×30,00 15,00C
MiksOrzechów  1 1SZT_x4,00 4,00B
Łaciaty Kefir natura* t 1SZT x3,50 3.50C
OPUST Nowa cena  -1,00C
Bari11aMakaron500g  t 2SZT x5,00 10,00C
OPUST Kup 1+1 gratis  -2,50C
OPUSTY LACZNIE  -3,50
SPRZEDAŻ OPODATKOWANA A  10,00
SUMA PTU  2,00
SUMA PLN  45,60
VOUCHER  5,00 PLN
Gotówka  50,00 PLN
RESZTA Gotówka  9,40 PLN
2026-01-02 10:20`;

test('Kaufland z kasy: znacznik, złamana nazwa, opusty, suma co do grosza', () => {
  const x = read(KAUFLAND);
  expect([x.sure, x.r.storeName, x.r.total, x.r.date]).toEqual([true, 'Kaufland', 45.6, '2026-01-02']);
  expect(rows(KAUFLAND)).toEqual([
    ['CzerwoneWino0,75L', 1, 10, 10], ['CiastoKruche300G', 2, 3, 6], ['Opłata za plastik', 3, 0.2, 0.6], ['SzponderWołowyLuz', 0.5, 30, 15],
    ['MiksOrzechów', 1, 4, 4], ['Łaciaty Kefir natura', 1, 3.5, 2.5], ['BarillaMakaron500g', 2, 5, 7.5],
  ]);
});

const BIEDRONKA = `Biedronka
JERONIMO MARTINS POLSKA S.A.  K.
NIP 0000000000  Po
PARAGON FISKALNY
SerekWiejski150g  C  1 ×5,00 5.00C  Sz
OPUST  -1,50C  Pa
3.50  01
ChipsySolone180g  C  3 ×6,00 18,00C  Su
OPUST  -6.00C  DU
12,00
OPUSTY EACZNIE  -7,50
Sp:C=15.50  OF
SUMA PLN  15,50  OF
KARTA  15,50 PLN  T
2026-01-02 12:10  H`;

test('Biedronka z kasy: opust, cena po nim i skrawek sąsiedniego paragonu', () => {
  expect(read(BIEDRONKA).sure).toBe(true);
  expect(rows(BIEDRONKA)).toEqual([['SerekWiejski150g', 1, 5, 3.5], ['ChipsySolone180g', 3, 6, 12]]);
});

test('skrawek zdejmowany dopiero, gdy jest go dużo; litera VAT i jednostka zostają', () => {
  expect(cleanPhotoText('Chleb  4,00  Sz\nMasło  7,00  B')).toBe('Chleb  4,00  Sz\nMasło  7,00  B');
  const many = Array.from({ length: 6 }, () => 'Chleb  4,00  Sz').join('\n');
  expect(cleanPhotoText(`${many}\nMasło  7,00  B\nSer  2,00  kg`)).toBe(`${many.replace(/ {2}Sz/g, '')}\nMasło  7,00  B\nSer  2,00  kg`);
});

const LPP = (line: string) => `SINSAY 0000000
NIP 0000000000
PARAGON FISKALNY
123AB-00X-M KOSZULKA MESKA
${line}
Sprzed. opod, PTU A  30,00
SUMA PLN  30,00
Karta kredytowa  30,00
Wpłacono razem  30,00
2026-01-02  15:25`;

test('Sinsay: kod artykułu wypada, zgubiona ilość wychodzi z dzielenia', () => {
  expect(read(LPP('1   * 30,00 30,00 A')).r.storeName).toBe('Sinsay');
  expect(rows(LPP('1   * 30,00 30,00 A'))).toEqual([['KOSZULKA MĘSKA', 1, 30, 30]]);
  expect(rows(LPP('* 15,00 30,00 A'))).toEqual([['KOSZULKA MĘSKA', 2, 15, 30]]);
  expect(guessItemCategory('KOSZULKA MĘSKA')).toBe('ubrania');
});

test('kategoria ze sklejonej nazwy', () => {
  expect(splitGlued('WarkoczSerowyWędz95g')).toBe('Warkocz Serowy Wędz 95g');
  const cat = (n: string) => categorizeFoodSubcat(n);
  expect(['WarkoczSerowyWędz95g', 'HochlandSoserCheddar175g', 'SurimiPaluszki', 'KardamonMielony10g', 'NachosSerŻółty100g', 'PrażynkiSól125g', 'Sos czosnkowy'].map(cat))
    .toEqual(['nabiał', 'nabiał', 'ryby', 'przyprawy', 'przekąski', 'przekąski', 'sosy']);
});
