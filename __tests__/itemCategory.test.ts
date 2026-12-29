import { autoItemCategory, guessItemCategory as g } from '@/utils/itemCategory';
import { FOOD_WORDS } from '@/utils/receiptParser';
import { NON_FOOD_ITEM_TAGS } from '@/utils/nonFood';

const is = (tag: string | undefined, names: string[]) => expect(names.map((n) => [n, g(n)])).toEqual(names.map((n) => [n, tag]));

test('rzeczy z paragonów trafiają do kategorii', () => {
  is('ubrania', ['SPODNIE 61SPDMF600', 'KOSZULKA M', 'Skarpety 3-pak', 'T-SHIRT BIALY', 'Bluza z kapturem']);
  is('dom', ['TORBA PAP M 04', 'Reklamówka', 'Serwetki', 'Ręcznik papierowy', 'Worki na śmieci 60l', 'Żarówka LED E27', 'Patelnia 28cm']);
  is('remont', ['WKŁAD DO FILTRA SZNURKOWY PP10', 'KOLANO NAK/WKR 3/4 MOS', 'REDUKCJA 1x3/4 MOS', 'Ksztaltownik 80x80x4', 'OR.WKRETKA 3/4', 'Farba biała 5l', 'Taśma izolacyjna']);
  is('ogród', ['Doniczka 12cm', 'Ziemia uniwersalna 20l', 'Nawóz do kwiatów']);
  is('higiena', ['DoveMydłoPink90g', 'MydłRóżaPeon1l', 'Szampon jajeczny', 'Pasta do zębów', 'Żel pod prysznic cytryna', 'Papier toaletowy 8szt', 'CHUSTECZKI', 'Farba do włosów', 'Woda toaletowa']);
  is('chemia', ['Pink stuff śr.d.czyszcz.łazienek', 'Płyn do naczyń cytryna', 'Kapsułki do prania 30szt', 'Tabletki do zmywarki', 'Domestos 750ml', 'Płyn do płukania']);
  is('zdrowie', ['APAP 12 tabl', 'Witamina C 60 tabl', 'Plastry opatrunkowe']);
  is('elektronika', ['Baterie AA 4szt', 'Kabel USB-C', 'ŁADOWARKA 20W']);
  is('zwierzęta', ['Karma z kurczakiem', 'Whiskas saszetka', 'Żwirek 5l']);
});

test('jedzenie, części do auta i kaucja bez podpowiedzi', () => {
  expect(FOOD_WORDS.filter((w) => g(w))).toEqual([]);
  is(undefined, ['Makaron kolanka 500g', 'Ser gouda plastry', 'Kapsułki Dolce Gusto', 'Czekolada karmelowa', 'Tabliczka mleczna', 'Kremówka', 'Pianki 200g', 'Rurki waflowe', 'Woda niegazowana', 'Napój witaminowy', 'Żelki', 'Cukier puder', 'Syrop malinowy', 'Sok z buraka', 'Pasta jajeczna', 'Kiełbasa', 'Papryka', 'Drożdżówka', 'Balsamico', 'Poduszki czekoladowe', 'Sos balsamiczny', 'Papier ryżowy', 'Serek do smarowania', 'Kubuś', 'Paliwo LPG', 'EFECTA 95', 'Klocki hamulcowe', 'Świeca zapłonowa', 'Płyn do spryskiwaczy', 'Żarówka H7 12V', 'Koło przednie', 'Olej silnikowy 5W30', 'Kaucja (butelka)', 'Nasiona chia', 'Kwiaty hibiskusa', 'Rurki z kremem']);
});

test('reguła usera i ukryta kategoria są ważniejsze', () => {
  const rule = (field: 'item' | 'store', match: string): any => ({ id: '1', field, match, kind: 'var', tag: 'hobby' });
  const it = { name: 'Farba biała' };
  expect(autoItemCategory(it, 'Sklep', [])).toBe('remont');
  expect(autoItemCategory(it, 'Sklep', [rule('item', 'farba')])).toBeUndefined();
  expect(autoItemCategory(it, 'Sklep', [rule('store', 'sklep')])).toBeUndefined();
  const at = NON_FOOD_ITEM_TAGS.indexOf('remont');
  NON_FOOD_ITEM_TAGS.splice(at, 1);
  expect(g('Farba biała')).toBeUndefined();
  NON_FOOD_ITEM_TAGS.splice(at, 0, 'remont');
});
