import { guessItemCategory } from './itemCategory';
import { useProductMemoryStore, productMemoryReady, type ProductMemField, type MemMap } from '@/store/productMemoryStore';

// Port z sapp (src/utils/productMemory.ts) — fuzzy-matching/grupowanie/aliasy/pamięć
// wag i cen PORTOWANE 1:1 (kategorio-niezależne, nic tu nie wymagało adaptacji).
// JEDNA zmiana: sapp's "pamięć kategorii" (`ProductMemory = Record<string,
// ExpenseCategory>`) przemianowana na "pamięć podkategorii jedzenia"
// (`Record<string, string>` → klucz z FOOD_SUBCATS) — sapp2 nie ma sztywnej
// kategorii (patrz types/finances.ts), ale podkategoria jedzenia per-produkt wciąż
// jest użytecznym, powtarzalnym sygnałem (ten sam "Chleb" zawsze → pieczywo).
// ŚWIADOMIE POMINIĘTE z sapp: pamięć tagów (`loadTagMemory`/`allKnownTags`/
// `tagsMatchingWords`/`getTagFrequency`) — w sapp2 tagi żyją na poziomie CAŁEGO
// wydatku, nie pojedynczego produktu (patrz Expense.tags), więc sugerowanie tagów
// per-nazwa-produktu nie ma tu zastosowania; pamięć kcal (sapp's "Co zjadłem" — sapp2
// świadomie nie ma tej funkcji, patrz food.ts).
// Od 2026-12-06 wszystko w store/productMemoryStore.ts (sync telefon ↔ komputer); te stałe = pola store'a.
const FOOD_SUBCAT_KEY: ProductMemField = 'foodSubcat';
const NAME_KEY: ProductMemField = 'aliases';
const WEIGHT_KEY: ProductMemField = 'weight';
const PRICE_KEY: ProductMemField = 'price';
const NONFOOD_KEY: ProductMemField = 'nonFood';
async function getMap<T = MemMap>(f: ProductMemField): Promise<T> {
  await productMemoryReady();
  return { ...useProductMemoryStore.getState()[f] } as T;
}
function setMaps(p: Partial<Record<ProductMemField, MemMap>>): void {
  useProductMemoryStore.getState().patch(p);
}
const MAX_ENTRIES = 500;

function normalize(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, ' ');
}

// Silna normalizacja dla TOŻSAMOŚCI produktu (grupowanie w statystykach). Składa szum
// OCR tak, że ten sam produkt zapisany lekko inaczej zwija się do jednego klucza.
// Rozmiary ZOSTAJĄ (user chce różne rozmiary liczone osobno).
const DIACRITICS: Record<string, string> = {
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ż: 'z', ź: 'z',
};
export function normalizeProductName(name: string): string {
  let s = name.toLowerCase().trim();
  s = s.replace(/[ąćęłńóśżź]/g, (c) => DIACRITICS[c] ?? c);
  s = s.replace(/[^a-z0-9]+/g, ' ').trim();
  s = s.replace(/\s+/g, ' ');
  return s;
}

// ─── Grupowanie produktów dla statystyk ───────────────────────────────────────
// "Serek wiejski lekki" / "Serek wiejski Pilos" → grupa "serek". Rozmiary/
// kwalifikatory (lekki, bio, XXL…) i liczby ignorowane. Paragony dalej pokazują
// pełne nazwy, tylko zestawienia grupują.
const GROUP_STOP = new Set([
  'lekki', 'lekkie', 'light', 'bio', 'eko', 'duzy', 'duza', 'maly', 'mala', 'mini',
  'maxi', 'xxl', 'xl', 'xxxl', 'classic', 'klasyczny', 'naturalny', 'naturalna',
  'swiezy', 'swieza', 'czerwony', 'zielony', 'bezglutenowy',
]);
// „MasłoEkstraMlek200g” z Biedronki to „Masło Ekstra Mlek 200g” (2027-01-01) — bez tego każde masło było osobną grupą.
export const splitCamel = (name: string) => name
  .replace(/([a-ząćęłńóśżź])(?=[A-ZĄĆĘŁŃÓŚŻŹ])/g, '$1 ')
  .replace(/([A-Za-zĄĆĘŁŃÓŚŻŹąćęłńóśżź]{3})(?=\d)/g, '$1 ');
// Krótkie słowa, które same coś znaczą; inne („Kap”, „Prz”) to skróty i idą z następnym słowem.
const SHORT_WORDS = new Set(['ser', 'sok', 'sos', 'ryz', 'lod', 'mak', 'mus', 'dip', 'por', 'rum', 'gin', 'sol']);
function groupTokens(name: string): string[] {
  const split = splitCamel(name);
  const toks = normalizeProductName(split).split(' ').filter((t) => t.length >= 2 && !/^\d/.test(t) && !GROUP_STOP.has(t));
  if (split !== name && toks.length > 1 && toks[0].length <= 3 && !SHORT_WORDS.has(toks[0])) return [toks[0] + toks[1], ...toks.slice(2)];
  return toks;
}
export function productGroupKey(name: string): string {
  const toks = groupTokens(name);
  return toks[0] ?? normalizeProductName(name) ?? name.toLowerCase();
}
export function productGroupLabel(names: string[]): string {
  if (names.length === 0) return '';
  const norm = names.map(groupTokens);
  let plen = norm[0]?.length ?? 0;
  for (const tl of norm.slice(1)) {
    let i = 0;
    while (i < plen && i < tl.length && norm[0][i] === tl[i]) i++;
    plen = i;
    if (plen === 0) break;
  }
  plen = Math.max(1, plen);
  const base = splitCamel([...names].sort((a, b) => a.length - b.length)[0]);
  // tyle słów, żeby zmieścić `plen` znaczących: „Pierś z kurczaka” kończyło się na „Pierś z” (2026-12-26)
  const all = base.split(/\s+/);
  let k = 1;
  while (k < all.length && groupTokens(all.slice(0, k).join(' ')).length < plen) k++;
  const words = all.slice(0, k).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// ─── Fuzzy matching (podobieństwo trójgramowe) ────────────────────────────────

export function trigrams(s: string): Set<string> {
  const result = new Set<string>();
  const padded = `  ${s}  `;
  for (let i = 0; i < padded.length - 2; i++) result.add(padded.slice(i, i + 3));
  return result;
}

function trigramSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const ta = trigrams(a);
  const tb = trigrams(b);
  let intersection = 0;
  for (const t of ta) if (tb.has(t)) intersection++;
  return (2 * intersection) / (ta.size + tb.size);
}

const FUZZY_THRESHOLD = 0.60; // minimalne podobieństwo żeby zastosować pamięć

function findFuzzyMatch<V>(key: string, memory: Record<string, V>): V | undefined {
  const keys = Object.keys(memory);
  if (keys.length === 0) return undefined;
  let bestScore = FUZZY_THRESHOLD;
  let bestVal: V | undefined;
  for (const k of keys) {
    const score = trigramSimilarity(key, k);
    if (score > bestScore) { bestScore = score; bestVal = memory[k]; }
  }
  return bestVal;
}

export function productNameSimilarity(a: string, b: string): number {
  return trigramSimilarity(normalizeProductName(a), normalizeProductName(b));
}

// "Czy to jest to samo co X?" — szuka znanej nazwy PODOBNEJ do `name`, ale w pasmie
// niepewności [lo, FUZZY_THRESHOLD): za blisko żeby ignorować, za daleko żeby
// auto-scalić. Parser DELIKATNIE sugeruje scalenie, user potwierdza.
export function suggestSimilarName(name: string, knownNames: string[], lo = 0.45): string | null {
  const key = normalizeProductName(name);
  if (!key) return null;
  let best: string | null = null;
  let bestScore = lo;
  for (const kn of knownNames) {
    const nk = normalizeProductName(kn);
    if (nk === key) return null;
    const score = trigramSimilarity(key, nk);
    if (score >= bestScore && score < FUZZY_THRESHOLD) { bestScore = score; best = kn; }
  }
  return best;
}

// ─── Pamięć podkategorii jedzenia (per nazwa produktu) ────────────────────────

type FoodSubcatMemory = Record<string, string>; // znormalizowana nazwa → tag z FOOD_SUBCATS

export async function loadFoodSubcatMemory(): Promise<FoodSubcatMemory> {
  try { return await getMap(FOOD_SUBCAT_KEY); } catch { return {}; }
}

export function applyFoodSubcatMemory(names: string[], memory: FoodSubcatMemory): Record<number, string> {
  const result: Record<number, string> = {};
  for (let i = 0; i < names.length; i++) {
    const key = normalize(names[i]);
    const val = memory[key] ?? findFuzzyMatch(key, memory);
    if (val) result[i] = val;
  }
  return result;
}


// ─── Kategoria pozycji poprawiona przez usera (2026-12-03) ───────────────────
// User: "jak poprawiam paragony, to później i tak nie łapie tego, jak poprawiłem z produktów".
// Dotąd pamięć podkategorii była tylko FALLBACKIEM (parser zawsze wygrywał), a niejedzeniowe
// kategorie nie były pamiętane wcale. Teraz DOKŁADNE trafienie w pamięć (nazwa po aliasie albo
// surowa nazwa z paragonu) wygrywa z parserem; fuzzy dalej tylko jako fallback.
// Jedzenie i nie-jedzenie wzajemnie się wykluczają — zapis jednego kasuje drugie dla tej nazwy.
type NonFoodMemory = Record<string, string>; // znormalizowana nazwa → tag z NON_FOOD_SUBCATS

/** Poprawki paragonów dla sklepów (2026-12-29, utils/receiptLines.ts). */
export async function loadReceiptRules(): Promise<Record<string, string>> {
  try { return await getMap('receipts'); } catch { return {}; }
}
export function saveReceiptRules(rules: Record<string, string>): void { setMaps({ receipts: rules }); }

export async function loadNonFoodMemory(): Promise<NonFoodMemory> {
  try { return await getMap(NONFOOD_KEY); } catch { return {}; }
}

export type ItemCategory = { foodSubcat?: string; nonFoodCategory?: string };
/** Kategoria zapamiętana DOKŁADNIE dla tej nazwy (kanonicznej albo surowej z paragonu), inaczej null. */
export function recallItemCategory(name: string, raw: string | undefined, food: FoodSubcatMemory, nonFood: NonFoodMemory): ItemCategory | null {
  for (const k of [normalize(name), raw ? normalize(raw) : '']) {
    if (!k) continue;
    if (nonFood[k]) return { nonFoodCategory: nonFood[k] };
    if (nonFood[k] === '') return {}; // user wybrał „Brak”: ani parser, ani podpowiedź tego nie zmienia
    if (food[k]) return { foodSubcat: food[k] };
  }
  return null;
}

const trimMem = <V>(m: Record<string, V>) => {
  const e = Object.entries(m);
  return e.length > MAX_ENTRIES ? Object.fromEntries(e.slice(-MAX_ENTRIES)) : m;
};
/** Zapis = nauka: kategoria każdej pozycji pod nazwą końcową ORAZ surową z paragonu. `auto` = podpowiedzi włączone, same w sobie nie są nauką. */
export async function saveItemCategoryMemory(items: { name: string; parsedName?: string; foodSubcat?: string; nonFoodCategory?: string; catCleared?: boolean }[], auto = false): Promise<void> {
  const valid = items.filter((i) => i.name.trim() && (i.foodSubcat || i.nonFoodCategory || i.catCleared));
  if (valid.length === 0) return;
  try {
    const [food, nonFood] = await Promise.all([loadFoodSubcatMemory(), loadNonFoodMemory()]);
    for (const i of valid) {
      const keys = [...new Set([normalize(i.name), i.parsedName ? normalize(i.parsedName) : ''].filter(Boolean))];
      for (const k of keys) {
        if (i.foodSubcat) { delete food[k]; food[k] = i.foodSubcat; delete nonFood[k]; }
        else if (i.nonFoodCategory && auto && !(k in food) && !(k in nonFood) && guessItemCategory(i.name) === i.nonFoodCategory) continue;
        else if (i.nonFoodCategory) { delete nonFood[k]; nonFood[k] = i.nonFoodCategory; delete food[k]; }
        else { delete food[k]; delete nonFood[k]; nonFood[k] = ''; }
      }
    }
    setMaps({ [FOOD_SUBCAT_KEY]: trimMem(food), [NONFOOD_KEY]: trimMem(nonFood) });
  } catch {}
}

// ─── Aliasy nazw (kanoniczna tożsamość produktu dla statystyk) ────────────────
// Gdy user przemianuje sparsowany produkt, pamiętamy zniekształcona→kanoniczna, żeby
// ten sam produkt zapisany inaczej (OCR / sklep) scalał się w jedną pozycję statystyk.

type NameAliases = Record<string, string>;

export async function loadNameAliases(): Promise<NameAliases> {
  try { return await getMap(NAME_KEY); } catch { return {}; }
}

export async function saveNameAliases(products: { name: string }[], editedNames: Record<number, string>): Promise<void> {
  const entries = Object.entries(editedNames);
  if (entries.length === 0) return;
  try {
    const aliases = await loadNameAliases();
    for (const [idxStr, editedRaw] of entries) {
      const idx = parseInt(idxStr, 10);
      const canonical = editedRaw.trim();
      const original = products[idx]?.name;
      if (!canonical) continue;
      if (original) {
        // Łańcuch (2026-12-03): "jezykicherry" → "Jeżyki" było, teraz "Jeżyki" → "Jeżyki Cherry" —
        // wszystkie aliasy wskazujące na starą nazwę idą na nową, inaczej surowa nazwa z
        // następnego paragonu wracałaby do starej poprawki.
        const oldKey = normalizeProductName(aliases[normalizeProductName(original)] ?? original);
        for (const k of Object.keys(aliases)) if (normalizeProductName(aliases[k]) === oldKey) aliases[k] = canonical;
        if (normalizeProductName(original)) aliases[normalizeProductName(original)] = canonical;
      }
      if (normalizeProductName(canonical)) aliases[normalizeProductName(canonical)] = canonical;
    }
    const all = Object.entries(aliases);
    const trimmed = all.length > MAX_ENTRIES ? Object.fromEntries(all.slice(-MAX_ENTRIES)) : aliases;
    setMaps({ [NAME_KEY]: trimmed });
  } catch {}
}


// ─── Znane bazy produktów (marki) ──────────────────────────────────────────────
// Wiele przekąsek/słodyczy pojawia się pod dziesiątkami lekko innych nazw OCR/
// smaków ("Jeżyki", "jeżyki cherry", "jezykicherry"…). Gdy rozpoznawalny token-baza
// pojawia się w nazwie, cała rodzina składa się do JEDNEJ kanonicznej nazwy.
const BRAND_CANON: { tokens: string[]; name: string; tag?: string }[] = [
  { tokens: ['jezyki'], name: 'Jeżyki', tag: 'słodycze' },
  { tokens: ['grzeski'], name: 'Grześki', tag: 'słodycze' },
  { tokens: ['princepolo'], name: 'Prince Polo', tag: 'słodycze' },
  { tokens: ['delicje'], name: 'Delicje', tag: 'słodycze' },
  { tokens: ['ptasiemleczko'], name: 'Ptasie mleczko', tag: 'słodycze' },
  { tokens: ['michalki'], name: 'Michałki', tag: 'słodycze' },
  { tokens: ['krowki', 'krowka'], name: 'Krówki', tag: 'słodycze' },
  { tokens: ['lays'], name: "Lay's", tag: 'przekąski' },
  { tokens: ['pringles'], name: 'Pringles', tag: 'przekąski' },
  { tokens: ['doritos'], name: 'Doritos', tag: 'przekąski' },
  { tokens: ['cheetos'], name: 'Cheetos', tag: 'przekąski' },
  { tokens: ['chrupki'], name: 'Chrupki', tag: 'przekąski' },
  { tokens: ['krakers', 'krakersy'], name: 'Krakersy', tag: 'przekąski' },
  { tokens: ['paluszki'], name: 'Paluszki', tag: 'przekąski' },
  { tokens: ['precle', 'precelki'], name: 'Precle', tag: 'przekąski' },
  { tokens: ['nachos'], name: 'Nachos', tag: 'przekąski' },
  { tokens: ['orzeszki', 'orzeszkiwskorupkach'], name: 'Orzeszki', tag: 'przekąski' },
  { tokens: ['grzanki'], name: 'Grzanki', tag: 'przekąski' },
  { tokens: ['ovenbaked'], name: 'Ovenbaked', tag: 'przekąski' },
  { tokens: ['snickers'], name: 'Snickers', tag: 'słodycze' },
  { tokens: ['twix'], name: 'Twix', tag: 'słodycze' },
  { tokens: ['kitkat'], name: 'KitKat', tag: 'słodycze' },
  { tokens: ['kinder'], name: 'Kinder', tag: 'słodycze' },
  { tokens: ['milka'], name: 'Milka', tag: 'słodycze' },
  { tokens: ['wedel'], name: 'Wedel', tag: 'słodycze' },
  { tokens: ['oreo'], name: 'Oreo', tag: 'słodycze' },
  { tokens: ['lubella'], name: 'Lubella' },
  { tokens: ['coca', 'cocacola'], name: 'Coca-Cola', tag: 'napoje' },
  { tokens: ['pepsi'], name: 'Pepsi', tag: 'napoje' },
  { tokens: ['redbull'], name: 'Red Bull', tag: 'napoje' },
  { tokens: ['monster'], name: 'Monster', tag: 'napoje' },
  { tokens: ['tymbark'], name: 'Tymbark', tag: 'napoje' },
];

// Marki własne sklepów (Lidl, Biedronka, Kaufland…) obejmują WIELE różnych produktów,
// więc NIE składamy ich do jednej nazwy — tylko podpowiadamy podkategorię (np.
// cokolwiek "Pikok" to wędlina → mięso, "Milbona" to nabiał).
const STORE_LABELS: { tokens: string[]; tag: string }[] = [
  { tokens: ['pikok'], tag: 'mięso' },
  { tokens: ['dulano'], tag: 'mięso' },
  { tokens: ['milbona'], tag: 'nabiał' },
  { tokens: ['pilos'], tag: 'nabiał' },
  { tokens: ['sondey'], tag: 'słodycze' },
  { tokens: ['snackday', 'snack'], tag: 'przekąski' },
  { tokens: ['alesto'], tag: 'przekąski' },
  { tokens: ['chefselect', 'chef'], tag: 'dania gotowe' },
  { tokens: ['freshona'], tag: 'warzywa' },
  { tokens: ['oceansea'], tag: 'ryby' },
  { tokens: ['kclassic', 'kklassik'], tag: 'dania gotowe' },
];

function findInList<T extends { tokens: string[] }>(key: string, list: T[]): T | undefined {
  const words = key.split(' ');
  const flat = key.replace(/ /g, '');
  for (const b of list) {
    for (const t of b.tokens) {
      if (words.includes(t)) return b;
      if (t.length >= 4 && flat.startsWith(t)) return b;
      if (t.length >= 6 && flat.includes(t)) return b;
    }
  }
  return undefined;
}

// „Paluszki rybne”, „Chrupki dla psa”, roślina „Monstera” to nie te marki (2026-12-31)
const matchBrand = (key: string) => (/rybn|krab|surimi|dla (?:psa|kota)|monstera/.test(key) ? undefined : findInList(key, BRAND_CANON));

// Podkategoria jedzenia sugerowana przez rozpoznaną markę/markę sklepu — fallback
// gdy dopasowanie po słowach kluczowych (receiptParser.ts, Faza 2.2) nic nie znalazło.
export function brandFoodSubcat(raw: string): string | undefined {
  const key = normalizeProductName(raw);
  return matchBrand(key)?.tag ?? findInList(key, STORE_LABELS)?.tag;
}

/**
 * Rozmyty alias tylko dla literówek (audyt 2026-12-31): „Papryka zielona” nie jest „czerwoną”, „niegazowana” „gazowaną”, „3,2%” „2%”.
 * Tyle samo słów, te same liczby, każde słowo niemal takie samo.
 */
function sameProduct(a: string, b: string): boolean {
  const x = a.split(' '), y = b.split(' ');
  return x.length === y.length && x.every((w, i) => {
    const v = y[i];
    if (w === v) return true;
    if (/\d/.test(w + v) || w.replace(/^(?:nie|bez)/, '') === v || v.replace(/^(?:nie|bez)/, '') === w) return false;
    return trigramSimilarity(w, v) >= 0.5;
  });
}
export function canonicalProductName(raw: string, aliases: NameAliases): string {
  const key = normalizeProductName(raw);
  if (aliases[key]) return aliases[key];
  const brand = matchBrand(key);
  if (brand) return brand.name;
  const flat = key.replace(/ /g, '');
  for (const k of Object.keys(aliases)) {
    if (k.replace(/ /g, '') === flat) return aliases[k];
  }
  const fuzzy = findFuzzyMatch(key, Object.fromEntries(Object.entries(aliases).filter(([k]) => sameProduct(key, k))));
  if (fuzzy) return fuzzy;
  return raw.trim();
}

// ─── Pamięć wagi produktu (kg) ──────────────────────────────────────────────────

export type WeightMemory = Record<string, number>;

export async function loadWeightMemory(): Promise<WeightMemory> {
  try { return await getMap(WEIGHT_KEY); } catch { return {}; }
}

const trimWeights = (mem: WeightMemory): WeightMemory => {
  const entries = Object.entries(mem);
  return entries.length > MAX_ENTRIES * 2 ? Object.fromEntries(entries.slice(-MAX_ENTRIES * 2)) : mem;
};

// Obok wagi w tej samej mapie (2027-01-01, ta sama synchronizacja i kopia), klucz = nazwa + końcówka:
//   „|szt”  liczba sztuk w paczce (1 = sprzedawane na sztuki, 0 = nie pytaj i nie porównuj)
//   „|ml”   waga wpisana w ml
//   „|do:2026-12-10”  waga PRZED tym dniem (opakowanie się zmieniło); bez końcówki zawsze waga dzisiejsza.
const EXTRA = /\|(?:szt|ml|do:[\d-]+)$/;
const plainCache = new WeakMap<WeightMemory, WeightMemory>();
const plainWeights = (mem: WeightMemory): WeightMemory => {
  let p = plainCache.get(mem);
  if (!p) { p = Object.fromEntries(Object.entries(mem).filter(([k]) => !EXTRA.test(k))); plainCache.set(mem, p); }
  return p;
};

/** Waga sztuki wpisana w Produktach; `date` = dzień zakupu (starsze opakowanie mogło ważyć inaczej). */
export function weightFor(name: string, mem: WeightMemory, date?: string): number | undefined {
  const key = normalize(name);
  if (date) {
    const old = Object.keys(mem).filter((k) => k.startsWith(`${key}|do:`) && date.slice(0, 10) < k.slice(key.length + 4)).sort()[0];
    if (old) return mem[old];
  }
  return mem[key] ?? (mem[`${key}|szt`] != null ? undefined : findFuzzyMatch(key, plainWeights(mem)));
}
export const exactWeight = (name: string, mem: WeightMemory): number | undefined => mem[normalize(name)];
export const piecesFor = (name: string, mem: WeightMemory): number | undefined => mem[`${normalize(name)}|szt`];
export const isMlMemory = (name: string, mem: WeightMemory): boolean => mem[`${normalize(name)}|ml`] === 1;

export type PackSize = { kg: number; ml?: boolean } | { pcs: number };
/** Rozmiar opakowania wpisany w Produktach. `since` = od tego dnia zakupu; wcześniejsze zostają przy `before`. */
export async function savePackSize(names: string[], size: PackSize, since?: { date: string; before: number }): Promise<void> {
  const mem = { ...(await loadWeightMemory()) };
  for (const n of names) {
    const key = normalize(n);
    if (!key) continue;
    for (const k of [key, `${key}|szt`, `${key}|ml`]) delete mem[k];
    if (since) mem[`${key}|do:${since.date}`] = since.before;
    else for (const k of Object.keys(mem)) if (k.startsWith(`${key}|do:`)) delete mem[k];
    if ('pcs' in size) mem[`${key}|szt`] = size.pcs;
    else { mem[key] = size.kg; if (size.ml) mem[`${key}|ml`] = 1; }
  }
  setMaps({ [WEIGHT_KEY]: trimWeights(mem) });
}

/** Cofa „nie porównuj” (zero sztuk) przy wszystkich nazwach produktu. */
export async function unskipPack(names: string[]): Promise<void> {
  const mem = { ...(await loadWeightMemory()) };
  for (const n of names) { const k = `${normalize(n)}|szt`; if (mem[k] === 0) delete mem[k]; }
  setMaps({ [WEIGHT_KEY]: mem });
}

function unitToKg(n: number, unit: string): number | undefined {
  if (!(n > 0)) return undefined;
  const kg = unit === 'kg' || unit === 'l' ? n : n / 1000;
  if (kg <= 0 || kg > 50) return undefined;
  return Math.round(kg * 1000) / 1000;
}

// Wyciąga jawną wagę/objętość wpisaną W nazwę produktu, w kg. "Ogórki 700g" → 0.7,
// "Ser Gouda 0,5 kg" → 0.5, "Woda 1,5l" → 1.5, "Chipsy 6x40g" → 0.24 (paczki
// wielokrotne). `undefined` gdy nazwa nie niesie żadnego tokenu wagi.
/** Czytnik myli „l” z „1” („850m1”, „1,51”) i dokleja literę podatku („160gF”) — 2027-01-01. */
export function fixUnits(name: string): string {
  const s = name.replace(/(\d\s*)m[1I|](?![a-z0-9])/gi, '$1ml').replace(/(\d\s*(?:kg|g|ml))[FlI|1](?=\s|$)/g, '$1');
  if (/\d\s*(?:kg|g|ml|l)(?![a-ząćęłńóśżź])/i.test(s) || !/nap[oó]j|wod[ay]|\bsok|piwo|mleko|cola/i.test(s)) return s;
  return s.replace(/(^|\s)(\d(?:[.,]\d{1,2})?)[1|I]\s*$/, '$1$2l');
}

export function parseWeightFromName(name: string): number | undefined {
  if (!name) return undefined;
  const s = fixUnits(name).toLowerCase().replace(/,/g, '.');
  const mult = s.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|l)\b/);
  if (mult) return unitToKg(parseFloat(mult[1]) * parseFloat(mult[2]), mult[3]);
  const all = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(kg|g|ml|l)\b/g)];
  if (all.length === 0) return undefined;
  const m = all[all.length - 1];
  return unitToKg(parseFloat(m[1]), m[2]);
}

// ─── Pamięć ceny produktu (typowa cena jednostkowa) ────────────────────────────
// Uczy się typowej ceny/jednostkę każdego produktu z zapisanych paragonów, żeby
// skaner mógł oflagować pozycję z bezsensowną ceną (OCR złapał złą liczbę, albo
// linia "SUMA/RAZEM" wkradła się jako produkt).

export interface PriceStat { n: number; mean: number; min: number; max: number; last: number }
export type PriceMemory = Record<string, PriceStat>;

export async function loadPriceMemory(): Promise<PriceMemory> {
  try { return await getMap(PRICE_KEY); } catch { return {}; }
}

export async function savePriceMemory(items: { name: string; unitPrice: number }[]): Promise<void> {
  const valid = items.filter((i) => i.name.trim() && i.unitPrice > 0 && i.unitPrice < 100000);
  if (valid.length === 0) return;
  try {
    const mem = await loadPriceMemory();
    for (const i of valid) {
      const key = normalize(i.name);
      const p = Math.round(i.unitPrice * 100) / 100;
      const cur = mem[key];
      if (!cur) mem[key] = { n: 1, mean: p, min: p, max: p, last: p };
      else {
        const n = Math.min(cur.n + 1, 20);
        mem[key] = { n, mean: cur.mean + (p - cur.mean) / n, min: Math.min(cur.min, p), max: Math.max(cur.max, p), last: p };
      }
    }
    const entries = Object.entries(mem);
    setMaps({ [PRICE_KEY]: entries.length > MAX_ENTRIES ? Object.fromEntries(entries.slice(-MAX_ENTRIES)) : mem });
  } catch {}
}

export function priceFor(name: string, mem: PriceMemory): PriceStat | undefined {
  const key = normalize(name);
  return mem[key] ?? findFuzzyMatch(key, mem);
}

// Flaguje TYLKO rażąco WYSOKĄ cenę (potrzeba ≥3 próbek). Rabaty obniżają cenę, więc
// nigdy nie flagujemy taniej/promocyjnej ceny. Wysoki odstający wynik vs cena
// regularna (max widziana) to niemal zawsze OCR złapał złą liczbę albo wkradła się
// linia "SUMA/RAZEM".
export type PriceFlag = { kind: 'high'; typical: number } | null;
export function priceAnomaly(unitPrice: number, stat: PriceStat | undefined): PriceFlag {
  if (!stat || stat.n < 3 || !(unitPrice > 0)) return null;
  const typical = Math.round(stat.mean * 100) / 100;
  if (unitPrice > stat.max * 2.5 && unitPrice - stat.max >= 5) return { kind: 'high', typical };
  return null;
}
