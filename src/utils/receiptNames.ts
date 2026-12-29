import { FOOD_WORDS } from './receiptParser';

// Nazwy produktów ze zdjęcia (2026-12-28). Model myli litery o tym samym kształcie: „Oliuki” (w), „Canenbert” (m), „Dzen” (ż, m),
// „Butka” (ł), „F80” (&O). Porównujemy więc kształt, nie podobieństwo: poprawka wchodzi tylko, gdy różnią się wyłącznie takie
// litery. „Chipsy A” i „Chipsy B” albo „0,5 l” i „1,5 l” to dalej inne produkty. Wklejony tekst tu nie trafia.
const SHAPE: Record<string, string> = {
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ż: 'z', ź: 'z', w: 'u', v: 'u', m: 'n', i: 'l', t: 'l',
};
const shape = (s: string) => s.toLowerCase().replace(/rn/g, 'n').replace(/[ąćęłńóśżźwvmit]/g, (c) => SHAPE[c]);
/** Cała nazwa: dodatkowo cyfry podobne do liter i znaki, które raz są, raz nie. */
const nameShape = (s: string) => shape(s).replace(/o/g, '0').replace(/l|\|/g, '1').replace(/[&b]/g, '8').replace(/%/g, 'x').replace(/[^a-z0-9]/g, '');
const bareAccents = (s: string) => s.replace(/[ąćęłńóśżź]/g, (c) => SHAPE[c]);
const accents = (s: string) => (s.match(/[ąćęłńóśżź&%]/gi) ?? []).length;

// Częste słowa z paragonów, których nie ma w słowniku kategorii jedzenia.
const WORDS = ('oliwki oliwek ogórki ogórków bułka bułki bułeczka dżem dżemy kluseczki ciasteczko ciasteczka owoców owocowy mleczny mleczna mleczno masło '
  + 'śmietana śmietanka jajka serek serki wiejski twarogowy zielona zielony czerwona czerwony biały biała żółty czarna czarny naturalny naturalna '
  + 'truskawkowy truskawka malinowy waniliowy czekoladowy pomidorowy pomidory wędzony wędzona mielone mięso świeży świeże krojony plastry '
  + 'gazowana niegazowana mineralna owsiane owsiany pszenny pszenna żytni razowy pestek kapusta marchew cebula ziemniaki jabłka banany '
  + 'winogrona pomarańcze mandarynki cytryny płatki kukurydza kukurydziane kurczaka kurczak indyka wołowe wieprzowe kiełbasa kabanosy szynka '
  + 'papier toaletowy ręcznik ręczniki chusteczki worki śmieci proszek prania płukania zmywania naczyń mydło szampon żel pasta zębów '
  + 'wołowy wołowa bagietka francuskie camembert barilla prażynki łaciaty laktozy męska męski '
  + 'reklamówka torba żarówka baterie świeca świeczka łazienek łazienka koło łańcuch dętka łożysko śruba śruby '
  + 'kubuś łaciate żywiec łowicz jeżyki grześki michałki krówki').split(' ');
type Entry = { word: string; stem: boolean };
let words: Map<string, Entry | null> | null = null; // null = kilka słów o tym samym kształcie, nie zgadujemy
function dictionary(): Map<string, Entry | null> {
  if (words) return words;
  words = new Map();
  const add = (word: string, stem: boolean) => {
    const k = shape(word), old = words!.get(k);
    if (old === undefined) words!.set(k, { word, stem });
    else if (old && old.word !== word) words!.set(k, null);
  };
  for (const w of WORDS) add(w, false);
  for (const w of FOOD_WORDS) if (/^\p{L}{4,}$/u.test(w) && !words.has(shape(w))) add(w, true);
  return words;
}

const like = (from: string, to: string) =>
  from === from.toUpperCase() && from.length > 1 ? to.toUpperCase() : from[0] === from[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to;

/** „napój” → „napoje”, „drób” → „drob.”: samo ó/o albo odczyt z większą liczbą ogonków („dynią”) to nie pomyłka. */
const plainer = (read: string, word: string) => word.replace(/ó/g, 'o') === read || (accents(read) > accents(word) && bareAccents(read) === bareAccents(word));

/** „SzponderWotowyLuz”: słowa sklejone na wydruku poprawiamy osobno. */
const fixGlued = (w: string) => (/\p{Ll}\p{Lu}/u.test(w) ? w.replace(/\p{Lu}?\p{Ll}{3,}/gu, fixWord) : fixWord(w));
/** Cyfra w środku słowa: „Podudz1e”, „Bari11a”, „01iwki”, „m1×”. Ilości i gramatury („x1szt”, „100g1”) zostają. */
const digitsOut = (s: string) => s.replace(/(?<![\p{L}\d])0(?=[1il]\p{Ll}{2})/gu, 'O').replace(/(?<=O)1(?=\p{Ll}{2})/gu, 'l')
  .replace(/(?<=\p{L}\p{Ll})11(?=\p{Ll})/gu, 'll').replace(/(?<=\p{L}\p{Ll})1(?=\p{Ll})(?!szt|kg|ml|g\b|l\b)/gu, 'i').replace(/(?<=\bm)1[×x](?=\s|$)/g, 'ix');

function fixWord(w: string): string {
  const d = dictionary(), k = shape(w), low = w.toLowerCase();
  const full = d.get(k);
  if (full) return full.stem && plainer(low, full.word) ? w : like(w, full.word);
  for (let n = k.length - 1; n >= Math.max(4, k.length - 3); n--) { // trzon + końcówka: „kiszon|one”, „bułk|a”
    const s = d.get(k.slice(0, n));
    if (!s || !s.stem || s.word.length !== n || (n < 6 && k.length > n + n - 3)) continue;
    return plainer(low.slice(0, n), s.word) ? w : like(w, s.word + low.slice(n));
  }
  return w;
}

export type KnownNames = Map<string, string>;
/** Nazwy z zapisanych paragonów według kształtu; przy kilku pisowniach wygrywa częstsza, potem ta z ogonkami. */
export function knownNames(names: Iterable<string>): KnownNames {
  const n = new Map<string, number>();
  for (const x of names) { const t = x.trim(); if (t.length >= 4) n.set(t, (n.get(t) ?? 0) + 1); }
  const best: KnownNames = new Map();
  for (const [name, c] of n) {
    const k = nameShape(name), old = best.get(k);
    if (k.length < 4) continue;
    if (!old || c > n.get(old)! || (c === n.get(old)! && accents(name) > accents(old))) best.set(k, name);
  }
  return best;
}

/** Nazwa ze zdjęcia: najpierw produkt, który już kupowałeś, potem pojedyncze słowa ze słownika. */
export function fixPhotoName(raw: string, known?: KnownNames): string {
  const name = raw.replace(/_/g, ' ').replace(/\b100x(?=\s|$)/g, '100%').replace(/&0(?=\s|$)/g, '&O').replace(/\s+/g, ' ').trim();
  const read = digitsOut(name);
  const mine = known?.get(nameShape(name));
  if (mine) return mine;
  return read.replace(/\p{L}{4,}/gu, fixGlued);
}

/** Dwa odczyty tej samej nazwy (pozycja i „OPUST …” pod nią): lepszy ma więcej ogonków i mniej cyfr w środku słów. */
export function betterName(a: string, b: string | undefined): string {
  if (!b || nameShape(a) !== nameShape(b)) return a;
  return accents(b) > accents(a) ? b : a;
}
