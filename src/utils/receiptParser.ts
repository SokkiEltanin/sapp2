import type { ReceiptItem, PaymentMethod } from '@/types/finances';
import { FOOD_SUBCATS } from './food';
import { applyReceiptDiscount } from './receiptDiscount';

// Port z sapp (src/utils/receiptParser.ts) 1:1 dla całej struktury parsowania (detekcja
// sklepu/daty/płatności, rozwijanie skrótów, obsługa rabatów/kaucji/wagi, router
// Kaufland/Biedronka/generic) — to jest kategorio-NIEZALEŻNA logika, żadnych zmian.
// JEDNA realna adaptacja: sapp przypisywał każdej pozycji sztywną `category:
// ExpenseCategory` (groceries/transport/.../other) przez wielki słownik
// CATEGORY_KEYWORDS — sapp2 nie ma tej kategorii (patrz types/finances.ts). Zamiast
// tego pozycja dostaje `foodSubcat` TYLKO gdy rozpozna się jako jedzenie (przez
// FOOD_TAG_MAP, też portowany 1:1 z sapp — to właśnie jest "wyciągnięcie kategorii
// jedzenia z SAPa, żeby przypisywało artykuły"), a nie-jedzeniowe pozycje po prostu
// nie dostają żadnej kategorii — użytkownik ewentualnie doda własny tag na poziomie
// całego wydatku. `CATEGORY_KEYWORDS`/`categorize()`/`groupReceiptByCategory` (sapp's
// non-food dictionary: transport/rozrywka/zdrowie/odzież/mieszkanie/subskrypcje)
// świadomie USUNIĘTE — żadna z tych kategorii nie ma odpowiednika w nowym modelu, a
// to one były źródłem usera pierwotnej frustracji ("ciężko dostosować kategorię").

export interface ParsedReceipt {
  storeName?: string;
  date?: string;   // ISO: YYYY-MM-DD
  items: ReceiptItem[];
  subtotal: number;
  totalDiscount: number;
  total: number;
  paymentMethod: PaymentMethod;   // detected from the receipt; defaults to 'card'
  raw: string;
  /** suma wskazana przez usera albo z pamięci sklepu (`printedTotal` jej nie widzi) */
  totalSeen?: boolean;
  /** nazwa sklepu to pierwsza linia nagłówka, nie znana marka */
  storeGuess?: boolean;
}

// Card wins if any card/terminal marker is present; else cash only if a cash
// marker shows up; otherwise default to card (most shopping is card).
const CARD_RE = /karta|kart[ąa]\b|p[łl]atno[śs][ćc]\s*(?:kart|bezgot|elektron)|bezgot[óo]wkow|zbli[żz]eniow|visa|mastercard|maestro|\bblik\b|terminal|autoryzacj|p[łl]atno[śs][ćc]\s*mobiln|aps\b|płatność\s*kartą/i;
const CASH_RE = /got[óo]wk|wp[łl]at[ay]\s*got|reszta\b|got[óo]wka\s*pln/i;
/** „Karta Moja Biedronka”, „Karta stałego klienta” to nie płatność; gotówka obniża Saldo, więc musi wygrać (2026-12-31). */
const CASH_PAID_RE = /^.*got[óo]wk[^\n\d]*\d+\s?[.,]\s?\d{2}/im;
const cardPaid = (text: string) => text.split('\n').some((l) => CARD_RE.test(l) && /\d\s?[.,]\s?\d{2}(?!\d)/.test(l) && !/moja\s|sta[łl]ego|lojaln|lidl\s*plus|rabat|kupon|[-–]\s*\d+[.,]\d{2}\s*$/i.test(l));
export function detectPaymentMethod(text: string): PaymentMethod {
  if (CASH_PAID_RE.test(text) && !cardPaid(text)) return 'cash';
  if (CARD_RE.test(text)) return 'card';
  if (CASH_RE.test(text)) return 'cash';
  return 'card';
}

// ─── Known store brands ───────────────────────────────────────────────────────

// `\b` nie działa przed „ż”/„ś” (to dla JS nie litera), więc granica słowa przez \p{L} (2026-12-29: e-paragon z Żabki bez sklepu).
const ZABKA = /(?<!\p{L})[żz]abka(?!\p{L})/iu;
/** Tylko w nagłówku: niżej „BP” bywa inicjałami kasjera, a „Netto” kolumną tabeli VAT. */
const HEADER_ONLY = new Set(['BP', 'Netto']);
const STORE_BRANDS: { pattern: RegExp; name: string }[] = [
  { pattern: /\blidl\b/i,             name: 'Lidl' },
  { pattern: /\bbiedronka\b/i,        name: 'Biedronka' },
  { pattern: /\bkaufland\b/i,         name: 'Kaufland' },
  { pattern: /\bauchan\b/i,           name: 'Auchan' },
  { pattern: /\bcarrefour\b/i,        name: 'Carrefour' },
  { pattern: ZABKA,                   name: 'Żabka' },
  { pattern: /(?<!brutto\s+)\bnetto\b(?!\s+(?:vat|\d))/i, name: 'Netto' },
  { pattern: /\bsinsay\b/i,          name: 'Sinsay' },
  { pattern: /\bmohito\s+\d{5,}/i,    name: 'Mohito' },
  { pattern: /\bcropp\b/i,           name: 'Cropp' },
  { pattern: /\bhouse\s+\d{5,}/i,     name: 'House' },
  { pattern: /\bpepco\b/i,            name: 'Pepco' },
  { pattern: /\brossmann?\b/i,        name: 'Rossmann' },
  { pattern: /\bdino\b/i,             name: 'Dino' },
  { pattern: /\bstokrotka\b/i,        name: 'Stokrotka' },
  { pattern: /intermarche\b/i,        name: 'Intermarché' },
  { pattern: /\bpolomarket\b/i,       name: 'Polomarket' },
  { pattern: /\borlen\b/i,            name: 'Orlen' },
  { pattern: /\baction\s+poland\b/i,  name: 'Action' },
  { pattern: /centru[mn]\s*rowerowe/i, name: 'Centrum Rowerowe' },
  { pattern: /\bbp\b/i,               name: 'BP' },
  { pattern: /\bshell\b/i,            name: 'Shell' },
  { pattern: /mcdonald/i,             name: "McDonald's" },
  { pattern: /\bkfc\b/i,              name: 'KFC' },
  { pattern: /\bsubway\b/i,           name: 'Subway' },
  { pattern: /\baldi\b/i,             name: 'Aldi' },
  { pattern: /\bspar\b/i,             name: 'Spar' },
  { pattern: /\bmakro\b/i,            name: 'Makro' },
  { pattern: /\bselgros\b/i,          name: 'Selgros' },
  { pattern: /\bhalfprice\b/i,        name: 'HalfPrice' },
  { pattern: /\bhebe\b/i,             name: 'Hebe' },
  { pattern: /\bccc\b/i,              name: 'CCC' },
  { pattern: /\bzara\b/i,             name: 'Zara' },
  { pattern: /\breserved\b/i,         name: 'Reserved' },
  { pattern: /\bempik\b/i,            name: 'Empik' },
  { pattern: /\bdecathlon\b/i,        name: 'Decathlon' },
  { pattern: /\bmedia markt\b/i,      name: 'Media Markt' },
  { pattern: /\brtv euro agd\b/i,     name: 'RTV Euro AGD' },
  { pattern: /\bmax electro\b/i,      name: 'Max Electro' },
  { pattern: /\bburger king\b/i,      name: 'Burger King' },
  { pattern: /\bpizza hut\b/i,        name: 'Pizza Hut' },
  { pattern: /\bdomin[o]?'?s\b/i,     name: "Domino's" },
  { pattern: /\bpyszne\b/i,           name: 'Pyszne.pl' },
  { pattern: /\bglovo\b/i,            name: 'Glovo' },
  { pattern: /\bwolt\b/i,             name: 'Wolt' },
  { pattern: /\bstarbucks\b/i,        name: 'Starbucks' },
  { pattern: /\bcosta\b/i,            name: 'Costa Coffee' },
  { pattern: /\bgreen cafe\b/i,       name: 'Green Caffe Nero' },
  { pattern: /\bcinema city\b/i,      name: 'Cinema City' },
  { pattern: /\bmultikino\b/i,        name: 'Multikino' },
  { pattern: /\bhelios\b/i,           name: 'Helios' },
  { pattern: /\bcircle k\b/i,         name: 'Circle K' },
  { pattern: /\blotos\b/i,            name: 'Lotos' },
];

// ─── Food sub-tags (patrz food.ts dla pełnej taksonomii FOOD_SUBCATS/kolorów —
// ten słownik to WYŁĄCZNIE dopasowanie słów-kluczy z nazwy produktu do jednego z
// tych samych tagów) ────────────────────────────────────────────────────────────

const FOOD_TAG_MAP: [string, string[]][] = [
  ['mięso', ['szponder']],
  ['mięso',      [
    'polędwica','schab','szynka','boczek','kiełbas','wędlin','drób','kurczak',
    'indyk','wieprzow','wołow','mielona','pasztet','salami','kabanos','parówk',
    'mortadel','krakowsk','karkówk','mięso','mięsn','mielonk','kotlet','golonk','udziec','łopatk','żeberk',
    'prosciutto','chorizo','kaszank','krupniok',
  ]],
  ['nabiał', ['camembert','cheddar','bez laktoz']],
  ['nabiał',     [
    'mleko','ser','jogurt','kefir','śmietana','twaróg','masło','śmietank',
    'maślanka','mascarpone','ricotta','brie','camembert','gouda','edam',
    'actimel','activia','danio','mozzarella','parmezan','feta','topiony','skyr','cottage',
  ]],
  ['jajka',      ['jaj','jajca','jajko','jajek']],
  ['ryby',       [
    'łosoś','tuńczyk','dorsz','makrela','śledź','anchois','krewetk','pstrąg',
    'tilapia','mintaj','karp','sardynk','halibut','flądra','morszczuk',
    'pangasiu','surimi','kawior','małże','kalmary','szprotki','ryba',
  ]],
  ['warzywa',    [
    'ogórek','pomidor','marchew','ziemniak','cebula','papryka','sałat','kapust',
    'burac','pieczark','czosnek','brokuł','szpinak','pietruszk','por','kalafior','seler','buraki','rzodkiewk',
    'kukurydza','fasola','groszek','szparagi','dynia','cukinia','bakłażan',
    'bataty','jarmuż','rukola','botwinka','natka','koperek',
  ]],
  ['owoce',      [
    'jabłk','banan','pomarańcz','gruszk','truskawk','malina','maliny','winogron',
    'śliwk','cytryna','cytryny','mango','kiwi','ananas','arbuz','melon','czereśni',
    'wiśni','morel','brzoskwini','figi','daktyl','borówk','jeżyn','agrest',
    'porzeczk','granat','papaja','awokado','limonka','limonki','grejpfrut',
    // 2026-11-21 (paragon Lidl: "Kaki szt." bez kategorii)
    'kaki','persymon','marakuj','liczi','mandarynk','klementynk','nektaryn','pomelo',
  ]],
  ['słodycze',   [
    'czekolad','czekoladk','cukierek','cukierk','batonik','baton','lody','wafelek','ciast','biszkopty',
    'kinder','kitkat','pralinki','toffi','galaretk','żelki','karmel',
    'ptasie mleczk','michałk','krówk','chałw','miodownik','piernik',
    'snickers','twix','mars','bounty','milky way','raffaello','ferrero',
    'lion','oreo','lotus','delicje','prince polo','prince','wawel','wedel',
    'milka','ritter','lindt','haribo','mentos','lizak','donut','muffin',
    'grześk','grzesk','jeżyk','nutella','krem czekolad','krem orzech','mus czekolad',
    'draż','landrynk','guma do żu','orbit','pianki','marshmallow',
    'sernik','brownie','ptysie','eklerk','faworki','napoleonk','wuzetk',
    'andrut','marcepan','nugat','trufl','deser','pudding','budyń','kisiel','gofr',
    'herbatnik','digestive','petit beurre','bahlsen','leibniz','princessa',
    'merci','celebrations','tic tac','skittles','m&m','smarties','nimm2','chupa',
    'sorbet','markiza','kokosank',
    'miętówk','miętow','balconi','jelly','grylaż','grylaz',
  ]],
  ['pieczywo',   [
    'rog 7d','7 days','chleb','bułk','bagietk','tost','graham','pumpernik','orkiszow','rustykalna',
    'żytni','razow','brioche','focaccia','ciabatt','croissant','rogal',
    'drożdżówk','kajzer','pączek','pączki','tortilla','chałka','sucharki','pieczywo chrup',
  ]],
  ['makarony',   [
    'makaron','spaghetti','penne','fusilli','tagliatelle','tortellini','ravioli',
    'kluski','nitki','świderki','farfalle','linguine','cannelloni','łazank',
  ]],
  ['ryż i kasze', [
    'ryż','kasza','kuskus','kus kus','bulgur','komosa','quinoa',
  ]],
  ['mąka i produkty sypkie', [
    'ciasto francus','mąka','cukier','sól','otręby','płatki owsian','płatki kukur','płatki śniad','corn flakes','owsiank','musli','muesli','skrobia',
    'drożdż','proszek do piecz','żelatyn',
  ]],
  ['oleje i tłuszcze', [
    'olej','oliwa','optima card','smalec','margaryn','tłuszcz',
  ]],
  ['przyprawy',  [
    'kardamon','przyprawa','przypraw','pieprz','cynamon','wanili','oregano','bazyli',
    'tymianek','kurkuma','majeranek','zioła prowansal','gałka muszkatoł',
    'ziele angielskie','liść laurow','kmin rzymski',
  ]],
  ['napoje',     [
    'woda','sok','piwo','wino','cola','cocacola','redbull','fanta','sprite','pepsi','energy',
    'kawa','napój','lemoniada','kombucha','smoothie','cydr','ice tea','nestea','fuze tea',
    'gatorade','powerade','red bull','monster','tiger','wódka','whisky',
    'rum','gin','brandy','likier','szampan','prosecco','napój gazow',
  ]],
  // Herbaty i napary (2026-12-19, user: przy paragonie z Lidla „nie było herbat”): kategoria istniała od 2026-11-10,
  // ale parser nie miał dla niej słów — herbata szła do „Napoje”. Mrożona herbata (ice tea) zostaje napojem
  // (napoje są wyżej w priorytecie FOOD_SUBCATS). Uwaga: „herbatnik” to słodycze — bez trzonu „herbat”.
  ['herbaty i napary', [
    'herbata','herbaty','herbatk','napar','earl grey','yerba','matcha','rooibos','rumian','melisa','mięta liść',
    'hibiskus','lipton','saga ','minutka','teekanne','dilmah','loyd','big-active','big active','ahmad','twinings',
    'zioła do zaparz','ekspresow','liściast',
  ]],
  ['przekąski',  [
    'chipsy','chips','paluszk','krakers','orzeszk','orzech','migdał','słonecznik','prażynk','prażon',
    'pistacj','popcorn','preczel','precel','nachos','cashew','nerkowc','chrupk','puff','soletti',
    'grzank','grzanki','lays',"lay's",'ovenbaked','oven baked','pringles','doritos','cheetos',
    'crunchips','tortilla chip','star chips','snack','przekąsk','w skor','w skorup','solone',
    'krakelin','wafle ryż','wafle kukurydz','sezamk','flips','bake rolls','bakerolls',
    'talarki','tuc','lajkonik','beskidzkie','monster munch','curly','sun snack',
    'peperami','twist','chrupki kukurydz','pop corn',
    'mieszanka studencka',
  ]],
  ['konserwy i przetwory', [
    'konserw','przetw','miód','hummus','dżem','powidł','kompot','marynat','kiszon','oliwki','passata',
    'koncentrat pomidor',
  ]],
  ['sosy',       [
    'sos','ketchup','majonez','musztard','chrzan','dresing','dressing','pesto',
    'sos sojow','sos worcest','tabasco','sriracha',
  ]],
  ['dania gotowe',['pierogi','naleśnik','pizza','gotow','zupa',
    'obiad gotow','potrawa gotow','danie gotow','kotlet gotow','lasagna',
    'gnocchi','risotto','paella','tikka masala','curry gotow',
  ]],
  ['mrożonki',   ['mrożon','frytki']],
];

/** Słowa ze słownika kategorii — do poprawiania liter w nazwach ze zdjęcia (receiptNames.ts). */
export const FOOD_WORDS: string[] = FOOD_TAG_MAP.flatMap(([, w]) => w);

const KW_LETTER = 'a-z0-9ąćęłńóśźż';

// getFoodTags celowo łapie SUBSTRING (bez ochrony granic) dla dłuższych trzonów, bo część
// tagów musi łapać obcięte/posklejane przez OCR nazwy bez spacji wcale. Dla KRÓTKICH
// trzonów (<=4 znaki) czysty substring fałszywie łapał się WEWNĄTRZ niepowiązanych słów
// innych kategorii ("ser" w "Serwis samochodowy", "por" w "Sport") — krótkie trzony
// wymagają granicy z LEWEJ strony, prawa strona bez ochrony u wszystkich długości (trzony
// celowo łapią polskie końcówki fleksyjne: "ser"→"serek"/"sery", "jaj"→"jajko"/"jajka").
const HIT: Record<string, RegExp> = Object.fromEntries(Object.entries({
  // krótkie słowo wewnątrz innego (audyt 2026-12-31): winogrona to nie wino, portfel nie por, Karpatka nie karp
  wino: 'wino(?!gron)', por: '(?:por(?![a-ząćęłńóśźż])|pory(?![a-ząćęłńóśźż]))', rum: 'rum(?![a-ząćęłńóśźż])', gin: 'gin(?![a-ząćęłńóśźż])', karp: 'karp(?!at|ack)', tost: 'tost(?!er)',
  tortilla: 'tortilla(?!\\s*chip)',
}).map(([k, v]) => [k, new RegExp(`(^|[^${KW_LETTER}])${v}`)]));
/** Rzeczy, które mają w nazwie jedzenie: olej napędowy, masło do ciała, płatki kosmetyczne. */
const NOT_FOOD = /olej(?:ek)?\s+(?:nap[ęe]d|silnik|[łl]a[ńn]c|hydraul|przek[łl]ad|do\s+(?:drewna|k[ąa]piel|cia|w[łl]os|masa[żz]|silnik|brody))|\b(?:on|diesel)\s+b7\b|do\s+(?:cia[łl]a|k[ąa]pieli|[żz]elaz|r[ąa]k|st[óo]p|twarzy|w[łl]os[óo]w|naczy[ńn]|prania|pod[łl][óo]g)|destylowan|demineraliz|kosmetyczn|portfel|toster|\bkubek\b|figi\s+(?:dams|baw|m[ęe]s)|dla\s+(?:psa|kota|ps[óo]w|kot[óo]w)|\bkarma\s/i;
function foodKeywordHit(lower: string, kw: string): boolean {
  if (HIT[kw]) return HIT[kw].test(lower);
  // „Przyprawa do mięsa” to przyprawa
  if (kw === 'mięso' || kw === 'mięsn') return lower.includes(kw) && !/przypr|marynat|sos |do mi[ęe]s/.test(lower);
  if (kw === 'mielona') return /mielon[ae]/.test(lower) && !/kardamon|papryk|pieprz|kaw|cynamon|kmin|siemi|imbir|ga[łl]k|przypraw/.test(lower);
  if (kw === 'wanili') return lower.includes(kw) && !/lod|jogurt|serek|pudding|budy|deser|mlek|skyr|ciast|napój|cola/.test(lower);
  // "cukier" (produkty sypkie) NIE w "cukierki"/"cukierek" (słodycze) — 2026-11-21
  if (kw === 'cukier') return /cukier(?!e?k)/.test(lower);
  if (kw === 'sos') return new RegExp(`(^|[^${KW_LETTER}])sos(?!er)`).test(lower); // „Hochland Soser” to ser w plastrach
  if (kw === 'ser') return new RegExp(`(^|[^${KW_LETTER}])ser(?![wui])`).test(lower); // nie „serwetki”, „serum”, „seria”
  if (kw.length > 4) return lower.includes(kw);
  const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^${KW_LETTER}])${esc}`, 'i').test(lower);
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
/**
 * Kasa bez polskich znaków (Żabka: „NAPOJ”, „MASLO”, 2026-12-29): słowa też bez ogonków. Krótkie nie, bo „mąka” łapałaby
 * „makaron”, a „sól” „solone”; wyjątki sprawdzone ręcznie.
 */
const PLAIN_TAGS: [string, string[]][] = FOOD_TAG_MAP.map(([tag, kws]) => [tag, kws.filter((k) => plain(k) !== k && (k.length >= 5 || k === 'dżem' || k === 'bułk')).map(plain)]);

/** Kaufland i Biedronka drukują „WarkoczSerowyWędz95g”: krótkie słowa („ser”) widać dopiero po rozdzieleniu. */
export const splitGlued = (name: string) => name.replace(/(?<=\p{Ll})(?=\p{Lu})|(?<=\p{Ll}{3})(?=\d)|(?<=\p{Ll}\p{Lu})(?=\p{Lu}\p{Ll})/gu, ' ');

export function getFoodTags(name: string): string[] {
  if (NOT_FOOD.test(name)) return [];
  const apart = splitGlued(name);
  if (apart !== name) { const hits = new Set([...tagsOf(name), ...tagsOf(apart)]); return FOOD_TAG_MAP.map(([t]) => t).filter((t, i, all) => hits.has(t) && all.indexOf(t) === i); }
  return tagsOf(name);
}
function tagsOf(name: string): string[] {
  const lower = name.toLowerCase();
  if (plain(lower) === lower) {
    const more = new Set(PLAIN_TAGS.filter(([, kws]) => kws.some((k) => foodKeywordHit(lower, k))).map(([t]) => t));
    return FOOD_TAG_MAP.filter(([tag, kws]) => more.has(tag) || kws.some((k) => foodKeywordHit(lower, k))).map(([tag]) => tag);
  }
  return FOOD_TAG_MAP
    .filter(([, kws]) => kws.some(kw => foodKeywordHit(lower, kw)))
    .map(([tag]) => tag);
}

// Nazwa może trafić w WIELE tagów naraz (np. "Sos pomidorowy" = warzywa + sosy) —
// rozstrzyga priorytet z FOOD_SUBCATS (food.ts), NIE kolejność w FOOD_TAG_MAP powyżej
// (ta jest tylko zbiorem dopasowań, bez znaczenia porządku). `undefined` = nazwa nie
// czyta się jako jedzenie wcale.
export function categorizeFoodSubcat(name: string): string | undefined {
  const tags = getFoodTags(name);
  if (tags.length === 0) return undefined;
  // Herbata ze smakiem („Herbata owoc. malina”, „z cytryną”) to herbata, nie owoc; mrożona (ice tea) = napój.
  if (tags.includes('herbaty i napary') && !tags.includes('napoje') && FOOD_SUBCATS.some((c) => c.tag === 'herbaty i napary')) return 'herbaty i napary';
  // Smak na paczce („Nachos Ser”, „Prażynki Sól”, „Chipsy papryka”) nie robi z chipsów nabiału ani warzyw.
  if (tags.includes('przekąski') && /chipsy|crunchips|nachos|pra[żz]ynk|chrupk|doritos|pringles|cheetos/i.test(name)) return 'przekąski';
  for (const s of FOOD_SUBCATS) if (tags.includes(s.tag)) return s.tag;
  return undefined;
}

// ─── Promotion detection ──────────────────────────────────────────────────────

function detectPromotion(line: string): string | undefined {
  if (/1\s*\+\s*1/i.test(line)) return '1+1';
  if (/2\s*za\s*cen[ęe]\s*1/i.test(line)) return '2 za cenę 1';
  if (/3\s*za\s*cen[ęe]\s*2/i.test(line)) return '3 za cenę 2';
  if (/opust\s+promocyjn/i.test(line)) return 'Promo';
  const pctMatch = line.match(/-(\d+(?:[.,]\d+)?)\s*%/);
  if (pctMatch) return `-${pctMatch[1]}%`;
  if (/gratis|bezpłatn|free/i.test(line)) return 'gratis';
  return undefined;
}

// ─── VAT code stripping ───────────────────────────────────────────────────────

function stripVatCode(line: string): string {
  let s = line.replace(/(\d+[.,]\d{1,3})\s*[A-E]\s*$/, '$1');
  s = s.replace(/\s{2,}[A-E]\s{2,}(\d+[.,]\d{1,3}\s*$)/, '  $1');
  return s;
}

// ─── Regex patterns ───────────────────────────────────────────────────────────

const FULL_RE = /^(.+?)\s{2,}(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+[.,]\d{2})\s+(\d+[.,]\d{1,3})\s*$/i;
const SIMPLE_RE = /^(.+?)\s{1,}(\d+[.,]\d{2})\s*$/;
// Cena za kg z 1–3 miejscami po przecinku (2026-11-21: Lidl drukuje "0,494kg x 62.9 31.07 A" —
// wcześniej \d{2,3} gubiło "62.9" i linia wagi stawała się osobnym produktem "0,494kg x 62.9").
const WEIGHT_RE = /^(\d+[.,]\d+)\s*(?:kg|g|dag|l|ml|szt)\.?\s*[x×*]\s*(\d+(?:[.,]\d{1,3})?)(?:[/\\](?:kg|g|dag|l|szt))?/i;
const PRODUCT_INFO_RE = /^(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+[.,]\d{2})\s+(\d+[.,]\d{1,3})\s*$/;
const WEIGHT_INLINE_RE = /^(\d+[.,]\d+)\s*kg\s*[x×*]\s*(\d+(?:[.,]\d{1,2})?)\/kg\s+(\d+[.,]\d{2})/i;
const DISCOUNT_KW_RE = /^(?:RABAT(?:\s+\w+)?|OPUST|ZNIZKA|ZNIZK|PROMOCJA|OBNIŻKA|OBN|UPUST|KDR|LIDL\s*PLUS|PLUS\s*KUPON|KUPON|BON|VOUCHER|APLIKACJA|APP|MOJA\s*BIEDRONKA|BIEDRONKA\s*APP|GRATIS(?:\s+ZA)?\s+[-–]?(\d+[.,]\d{2})|HAPPY\s*HOUR|OFERTA|KARTA\s*STAŁ|KARTA\s*RABAT|ZWROT)\s*[-–]?\s*(\d+[.,]\d{2})/i;
// „Lidl Plus kupon -3,00”, „Rabat 10% -2,00”: słowo rabatowe na początku i minus z kwotą na końcu, cokolwiek pomiędzy.
// Wiersz zbiorczy („Rabaty razem −2,00”, „Lidl Plus zaoszczędzono −2,00”) powtarza rabaty z pozycji.
const DISCOUNT_SUM_RE = /^opusty\b|razem|[łl][ąa]czn|suma|oszcz|udzielono/i;
const DISCOUNT_LINE_RE = /^(?:rabat|opust|upust|zni[żz]k|obni[żz]k|kupon|promocj|lidl\s*plus|moja\s*biedronka)[^\n]*?[-–]\s*(\d+[.,]\d{2})\s*$/i;
const DISCOUNT_NEG_RE = /^[#*]?\s*[-–]\s*(\d+[.,]\d{2})\s*$/;
const INLINE_DISC_RE = /^.+\s{2,}[-–]\s*(\d+[.,]\d{2})\s*$/;
const PRICE_ONLY_RE = /^\s*(\d+[.,]\d{1,3})\s*$/;

const DEPOSIT_RETURN_RE = /opakowan(?:ia|ie)?\s*zwrotn|zwrot\s*kaucj|\bopak\.?\s*bez\s*kau/i;
const DEPOSIT_SECTION_TOTAL_RE = /przyj[ęe]|wydan|\bsuma\b|\brazem\b/i;
const TRAIL_NEG_RE = /[-–]\s*(\d+[.,]\d{1,2})\s*$/;

const DEPOSIT_CHARGE_RE = /\bkaucj/i;
const TRAIL_POS_RE = /(\d+[.,]\d{1,2})\s*$/;

const SKIP_RE = /^(SUMA|PODSUM|WARTO[ŚS][ĆC]\s+PARAGONU|TOTAL\b|SUMME\b|GESAMT|BEZAHLT|CELKEM\b|PLATBA\b|RAZEM|DO ZAP[ŁL]ATY|[ŁL][AĄ]CZNIE|PTU|KWOTA|VAT\s+[A-E]|PARAGON|DZIE[NK]UJEMY|DZIE[NK]\.?|THANK|KOD\s|NIP|DATA\s|KASJER|ZAPRASZAMY|ZMIANA|GOT[ÓO]WKA|KARTA|P[ŁL]ATNO|FISKALNY|WYDRUK|POKWITOWANIE|ORYGINA[ŁL]|KOPIA|NUMER(?!K)|TERMINAL|TRANSAKCJA|APPROVED|AUTORYZ|POWROT|POWRÓT|CASHBACK|SPRZEDAŻ|SPRZEDAZ|SALDO|ODBIÓR|ODBIORY|SERIA(?!L)|KASY|KAS\s|CZĄSTK|CZASTK|SUMA\s+CZĄSTK|NADRUK|PARAGON FISKALN|KOPIĘ|NIEFISKALN)/i;

// ─── Abbreviation expansion ───────────────────────────────────────────────────

const ABBR_MAP: [RegExp, string][] = [
  [/\bpier\.?\s*z\.?\s*kurcz\.?\b/i,   'Pierś z kurczaka'],
  [/\bpol\.?\s*z\.?\s*kurcz\.?\b/i,    'Polędwica z kurczaka'],
  [/\bfil\.?\s*z\.?\s*kurcz\.?\b/i,    'Filet z kurczaka'],
  [/\bpier\.?\s*ind\.?\b/i,            'Pierś z indyka'],
  [/\bpol\.?\s*wieprzow\.?\b/i,        'Polędwica wieprzowa'],
  [/\bschab\s+b\.?\s*k\.?\b/i,         'Schab bez kości'],
  [/\bschab\s+bez\.?\b/i,              'Schab bez kości'],
  [/\bkarkówk\.?\b/i,                  'Karkówka'],
  [/\bmiel\.?\s+wieprzow\.?\b/i,       'Mielona wieprzowa'],
  [/\bmiel\.?\s+mieszana\.?\b/i,       'Mielona mieszana'],
  [/\bwędl\.?\b/i,                     'Wędlina'],
  [/\bkiełb\.?\b/i,                    'Kiełbasa'],
  [/\bpasztet\.?\b/i,                  'Pasztet'],
  [/\bwołow\.?\b/i,                    'Wołowina'],
  [/\bwieprzow\.?\b/i,                 'Wieprzowina'],
  [/\bdrob\.?\b/i,                     'Drób'],
  [/\bkurcz\.?\b/i,                    'Kurczak'],
  [/\bindyk\.?\b/i,                    'Indyk'],
  [/\bjogurt\s+nat\.?\b/i,             'Jogurt naturalny'],
  [/\bjogurt\s+pit\.?\b/i,             'Jogurt pitny'],
  [/\bjogurt\s+greck\.?\b/i,           'Jogurt grecki'],
  [/(?<!\p{L})śmiet\.?(?!\p{L})/iu,                    'Śmietana'],
  [/(?<!\p{L})śmietank\.?(?!\p{L})/iu,                 'Śmietanka'],
  [/\bser\s+żółt\.?\b/i,              'Ser żółty'],
  [/\bser\s+twarog\.?\b/i,            'Ser twarogowy'],
  [/\btwaróg\s+chud\.?\b/i,           'Twaróg chudy'],
  [/\bmasło\s+ekstr\.?\b/i,           'Masło extra'],
  [/\bziem\.?\b/i,                     'Ziemniaki'],
  [/\bogórk\.?\b/i,                    'Ogórki'],
  [/\bpom\.?\s+gruntow\.?\b/i,        'Pomidory gruntowe'],
  [/\bpap\.?\s+czerw\.?\b/i,          'Papryka czerwona'],
  [/\bpap\.?\s+żółt\.?\b/i,           'Papryka żółta'],
  [/\bpap\.?\s+ziel\.?\b/i,           'Papryka zielona'],
  [/\bsałat\.?\b/i,                    'Sałata'],
  [/\bkapust\.?\b/i,                   'Kapusta'],
  [/\bbrokuł\.?\b/i,                   'Brokuł'],
  [/\bszpinak\.?\b/i,                  'Szpinak'],
  [/\bbanan\.?\b/i,                    'Banan'],
  [/\bjabłk\.?\b/i,                    'Jabłka'],
  [/\bpomarańcz\.?\b/i,               'Pomarańcze'],
  [/\bbułk\.?\s+kajz\.?\b/i,          'Bułka kajzerka'],
  [/\bchleb\s+razow\.?\b/i,           'Chleb razowy'],
  [/\bchleb\s+żytn\.?\b/i,            'Chleb żytni'],
  [/\bchleb\s+orkisz\.?\b/i,          'Chleb orkiszowy'],
  [/\bpap\.?\s+toal\.?\b/i,           'Papier toaletowy'],
  [/\bpap\.?\s+kuch\.?\b/i,           'Papier kuchenny'],
  [/\bchust\.?\s+nawil\.?\b/i,        'Chusteczki nawilżane'],
  [/\bchust\.?\s+hyg\.?\b/i,          'Chusteczki higieniczne'],
  [/\bchust\.?\s+kosm\.?\b/i,         'Chusteczki kosmetyczne'],
  [/\bszamp\.?\b/i,                    'Szampon'],
  [/\bpast\.?\s+z\.?\s*zęb\.?\b/i,   'Pasta do zębów'],
  [/\bdezod\.?\b/i,                    'Dezodorant'],
  [/(?<!\p{L})żel\s+p\.?\s*prysz\.?(?!\p{L})/iu,     'Żel pod prysznic'],
  [/\bpłyn\s+do\s+nacz\.?\b/i,       'Płyn do naczyń'],
  [/\bpłyn\s+do\s+płuk\.?\b/i,       'Płyn do płukania'],
  [/\bproszek\s+do\s+pran\.?\b/i,    'Proszek do prania'],
  [/\bkaps\.?\s+do\s+pran\.?\b/i,    'Kapsułki do prania'],
  [/\bdet\.?\s+kaps\.?\b/i,           'Detergent kapsułki'],
  [/\bwoda\s+min\.?\s+nieg\.?\b/i,   'Woda mineralna niegazowana'],
  [/\bwoda\s+min\.?\s+gaz\.?\b/i,    'Woda mineralna gazowana'],
  [/\bwoda\s+min\.?\b/i,              'Woda mineralna'],
  [/\bwoda\s+sm\.?\b/i,               'Woda smakowa'],
  [/\bnap\.?\s+gaz\.?\b/i,            'Napój gazowany'],
  [/\bnap\.?\s+energet\.?\b/i,        'Napój energetyczny'],
  [/\bpierogi\s+ru\.?\b/i,            'Pierogi ruskie'],
  [/\bpierogi\s+z\s+m\.?\b/i,        'Pierogi z mięsem'],
  [/\bnaleśn\.?\b/i,                  'Naleśniki'],
  [/\bzupa\s+krem\.?\b/i,             'Zupa krem'],
  [/\.{1,2}\s*$/, ''],   // strip trailing dots
];

// `\b` nie widzi polskich liter („Kurczę” → „Kurczakę”) i zostawiał kropkę („naturalny. 400g”), 2026-12-31
const ABBR: [RegExp, string][] = ABBR_MAP.map(([re, to]) => [new RegExp(re.source.replace(/\\\.\?\\b$/, '(?:\\.|(?![\\p{L}\\d]))').replace(/\\b$/, '(?![\\p{L}\\d])'), 'iu'), to]);
function expandAbbreviations(name: string): string {
  let s = name;
  for (const [pattern, replacement] of ABBR) {
    s = s.replace(pattern, replacement);
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function cleanName(raw: string): string {
  let s = raw.replace(/^[*#@]\s*/, '').trim();
  s = s.replace(/\s+[A-E]\s*$/, '').trim();
  s = s.replace(/^\d{6,13}\s+/, '');
  s = s.replace(/\s+(?:PLN|Z[ŁL])$/i, '').trim();
  // Dopisek jednostki na końcu nazwy (Lidl: "Śliwka Nałęczow. kg", "Kaki szt.") — 2026-11-21
  s = s.replace(/\s+(?:kg|szt)\.?$/i, '').trim();
  s = expandAbbreviations(s);
  return s;
}

// ─── Shared detectors (used by every store parser) ────────────────────────────

function parsePrice(s: string): number {
  const m = s.match(/(\d+)\s*[.,]\s*(\d{2})\b/);
  if (m) return parseFloat(`${m[1]}.${m[2]}`);
  const n = parseFloat(s.replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

export type StoreKey = 'kaufland' | 'biedronka' | 'lidl' | 'generic';

function storeKeyFromText(text: string): StoreKey {
  const head = text.slice(0, 400);
  if (/\bkaufland\b/i.test(head) || /\bkaufland\b/i.test(text)) return 'kaufland';
  if (/\bbiedronka\b|jeronimo\s*martins/i.test(head) || /\bbiedronka\b|jeronimo\s*martins/i.test(text)) return 'biedronka';
  if (/\blidl\b/i.test(head) || /\blidl\b/i.test(text)) return 'lidl';
  return 'generic';
}

function detectStoreName(text: string, lines: string[]): string | undefined {
  const headerText = lines.slice(0, 12).join(' ');
  for (const brand of STORE_BRANDS) if (brand.pattern.test(headerText)) return brand.name;
  for (const brand of STORE_BRANDS) if (!HEADER_ONLY.has(brand.name) && brand.pattern.test(text)) return brand.name;
  return undefined;
}

function detectDate(text: string): string | undefined {
  const iso = [...text.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)].map((m) => m[1]);
  const dmy = [...text.matchAll(/\b(\d{2})[./-](\d{2})[./-](\d{4})\b/g)].map((m) => `${m[3]}-${m[2]}-${m[1]}`);
  // „ZWROT DO 2027-01-20” to nie dzień zakupu (2026-12-31): najpierw daty do jutra
  const all = [...iso, ...dmy], limit = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  return all.find((d) => d <= limit) ?? all[0];
}

/** Kwota z linii „Płatność …”. Kilka płatności (bon + karta) albo reszta z gotówki → 0, wtedy liczy się „SUMA PLN”. */
function detectPaymentTotal(text: string, any = false): number {
  const all = [...text.matchAll(/P[łl]atno[śs][ćc][^\n\d]*?(\d+\s*[.,]\s*\d{2})/gi)].map((m) => parsePrice(m[1]));
  if (!all.length) return 0;
  if (any) return all[0];
  return new Set(all).size > 1 || /\breszta\b[^\n\d]*(?!0+\s*[.,]\s*00)\d+\s*[.,]\s*\d{2}/i.test(text) ? 0 : all[0];
}

function detectTotal(text: string): number {
  const paymentTotal = detectPaymentTotal(text);
  if (paymentTotal > 0) return paymentTotal;
  // Kaucja za butelki (Lidl, wydruk z kasy 2026-12-28): „SUMA PLN” jest bez niej, zapłacone jest niższe „DO ZAPŁATY”.
  const paid = /opakowania?\s*zwrotn/i.test(text) ? text.match(/DO\s+ZAP[ŁL]ATY\s+(?:PLN\s+)?(\d+\s*[.,]\s*\d{2})/i) : null;
  if (paid) return parsePrice(paid[1]);
  const totalPatterns = [
    /SUMA\s+PLN\s+(\d+\s*[.,]\s*\d{2})/i,
    /DO\s+ZAP[ŁL]ATY\s+(?:PLN\s+)?(\d+\s*[.,]\s*\d{2})/i,
    /RAZEM\s+(?:PLN\s+)?(\d+\s*[.,]\s*\d{2})/i,
    /SUMA\s*:?\s*(\d+\s*[.,]\s*\d{2})/i,
    /[ŁL][AĄ]CZNIE\s+(?:PLN\s+)?(\d+\s*[.,]\s*\d{2})/i,
    /(?:SUMME|GESAMT\S*|CELKEM|BEZAHLT)[^\d\n]*(\d+\s*[.,]\s*\d{2})/i,
    /TOTAL\s+PLN\s+(\d+\s*[.,]\s*\d{2})/i,
    /TOTAL\s+(?:PLN\s+|EUR\s+|[€£$]\s*)?(\d+\s*[.,]\s*\d{2})/i,
  ];
  for (const pat of totalPatterns) {
    const m = text.match(pat);
    if (m) return parsePrice(m[1]);
  }
  return detectPaymentTotal(text, true);
}

/** Suma wydrukowana na paragonie; 0 = nie widać (`ParsedReceipt.total` daje wtedy sumę pozycji, która zawsze „się zgadza”). */
export function printedTotal(rawText: string): number {
  return detectTotal(normalizeTotals(rawText));
}

/**
 * Rabat pod pozycją (2026-12-31). Mieści się w ostatniej → na nią. Większy od niej albo pod „PODSUMA” (`whole`) dotyczy całego
 * paragonu, więc dzieli się na wszystkie: wcześniej był ucinany do zera i wydatek wychodził za drogi. Zwraca, ile zdjął.
 */
function takeOff(items: ReceiptItem[], disc: number, whole = false, label?: string): number {
  const li = items[items.length - 1];
  if (!li || !(disc > 0)) return 0;
  if (!whole && disc <= li.price + 0.005) {
    li.discount = Math.round(((li.discount ?? 0) + disc) * 100) / 100;
    li.price = Math.max(0, Math.round((li.price - disc) * 100) / 100);
    li.promotion = li.promotion ?? label ?? `−${disc.toFixed(2).replace('.', ',')} zł`;
    return disc;
  }
  const sum = (a: ReceiptItem[]) => a.reduce((x, it) => x + it.price, 0), before = sum(items);
  applyReceiptDiscount(items, disc).forEach((it, i) => Object.assign(items[i], it));
  return Math.round((before - sum(items)) * 100) / 100;
}
const SUBTOTAL_RE = /^\s*(?:podsum|warto[śs][ćc]\s+paragonu)/i;
const FOREIGN_RE = /(?:summe|gesamt|bezahlt|celkem|platba|total|suma|to\s+pay)[^\d\n]*\b(EUR|CZK|HUF|GBP|USD|DKK|SEK|NOK|K[čc])\b|(?:summe|gesamt|bezahlt|total|to\s+pay)[^\d\n]*([€£$])/i;
/** Suma w obcej walucie i nigdzie PLN: kwota nie jest w złotych. */
export function foreignCurrency(text: string): string | null {
  const m = /\bPLN\b|\d\s?z[łl]\b/i.test(text) ? null : text.match(FOREIGN_RE);
  return m ? ({ 'KČ': 'CZK', KC: 'CZK', '€': 'EUR', '£': 'GBP', $: 'USD' } as Record<string, string>)[(m[1] ?? m[2]).toUpperCase()] ?? (m[1] ?? m[2]).toUpperCase() : null;
}

function isDepositName(s: string): boolean {
  return /butelka\s*pet|kaucja|opłat[ay]?\s*depoz|depozyt|\bpet\b/i.test(s);
}

// ─── Store router ─────────────────────────────────────────────────────────────

const SUSPECT_NAME_RE = /^(sprzed[.,]|sp\.\s?op|wp[łl]acono|zap[łl]acono|total|suma|razem|price\s*in\s*pln|ptu|taxed|none|do\s*zap|reszta|sprzeda|p[łl]atno|got[óo]wk|karta|kwota|vat|paragon|niefiskal|fiskaln)/i;

function stripPrintMarkup(text: string): string {
  return text.replace(/&\d/g, '');
}

function parseByStore(text: string): ParsedReceipt {
  switch (storeKeyFromText(text)) {
    case 'kaufland':  return parseKaufland(text);
    case 'biedronka': return parseBiedronka(text);
    default:          return parseGeneric(text);
  }
}

const normalizeTotals = (t: string) => stripPrintMarkup(t).replace(/\bDO\s+ZAP[ŁLK]ATY\s*:?\s*/gi, 'DO ZAPŁATY ').replace(/^(\s*SUMA)\s*:\s*(?=PLN)/gim, '$1 ')
  // „SUMA PLN: 52,00”, „Razem: 52,00”, „DO ZAPŁATY (PLN) 33,20”: dwukropek i nawias chowały sumę (2026-12-31)
  .replace(/^([^\S\n]*(?:SUMA|RAZEM|TOTAL|[ŁL][AĄ]CZNIE|DO ZAPŁATY))[^\S\n]*:?[^\S\n]*(?:\((PLN)\)|(PLN))?[^\S\n]*:?[^\S\n]*(?=\d)/gim, (_, a, p, q) => `${a} ${p || q ? 'PLN ' : ''}`)
  // Tysiące z odstępem: „SUMA PLN 1 249,00”
  .replace(/((?:SUMA|RAZEM|ZAP[ŁL]ATY|P[ŁL]ATNO[ŚS][ĆC]|TOTAL)[^\d\n]*)(\d{1,3}) (\d{3}[.,]\d{2})(?!\d)/gi, '$1$2$3');

// „26,71 litry * 6,75 zł 180,29 B” (Circle K, 2026-12-29): pełne słowo i waluta przy cenie; ze zdjęcia „1itry” i „z”.
const FISCAL_ITEM = /^(.*?)\s*(\d+(?:[.,]\d{1,3})?)\s?(?:kg|szt(?:uk[ai]?)?|[l1I|]itr(?:y|[óo]w|a)?|l|m2|mb|m|g|op|opak|kpl|par)?[.,]?\s{0,3}[x×*]\s?(\d+[.,]\d{2})\s?(?:z[łl]?|PLN)?\s?=?\s*(\d+[.,]\d{2})\s?[A-G8]?$/i;
const FISCAL_END = /^(?:sprzed|sp\.?\s?op|suma|podsum|razem|ptu|do\s*zap|opusty\b|opust\S*\s+[łl][ąa]cz)/i;
/** Zdjęcie zgubiło samotną jedynkę („1   * 19,99 19,99 A”): ilość wychodzi z dzielenia. */
const FISCAL_NO_QTY = /^[x×*]\s?(\d+[.,]\d{2})\s+(\d+[.,]\d{2})\s?[A-G8]?$/;
/** Kaufland drukuje po nazwie znacznik kasy („t”, „H”, „i”; ze zdjęcia też „1”), bywa sklejony z „Luz”. */
const KFL_MARK = /(?<=Luz)t$|\*?\s+[tHiIl1]$/;
/**
 * Zwykła kasa fiskalna (2026-12-29: mały sklep, stacja BP, sieciówka): „nazwa 2szt. x5,00 10,00A” albo nazwa w jednej linii,
 * a „1szt. x6,00 6,00A” pod nią, opust też w jednej albo w dwóch liniach. Pozycja wchodzi tylko, gdy ilość × cena = wartość.
 */
function parseFiscal(text: string): ReceiptItem[] {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const from = lines.findIndex((l) => /^PARAGON\s*F/i.test(l)) + 1, items: ReceiptItem[] = [], kaufland = /\bkaufland\b/i.test(text);
  let above = '', i = from;
  for (; i < lines.length && !FISCAL_END.test(lines[i]); i++) {
    const l = lines[i], minus = l.match(/(?:^|\s)[-–]\s?(\d+[.,]\d{2})\s?[A-G8]?$/), last = items[items.length - 1];
    if (minus) {
      const off = parsePrice(minus[1]);
      if (!last || off > last.price + 0.001) return [];
      last.discount = Math.round(((last.discount ?? 0) + off) * 100) / 100;
      last.price = Math.round((last.price - off) * 100) / 100;
      last.promotion = 'opust';
      above = '';
      continue;
    }
    const lone = above ? l.match(FISCAL_NO_QTY) : null, n = lone ? parsePrice(lone[2]) / parsePrice(lone[1]) : 0;
    const m = lone && Number.isInteger(n) && n > 0 ? [l, '', String(n), lone[1], lone[2]] : l.match(FISCAL_ITEM);
    if (!m) { above = l; continue; }
    const quantity = parseFloat(m[2].replace(',', '.')), unitPrice = parsePrice(m[3]), price = parsePrice(m[4]);
    const raw = (/\p{L}{2}/u.test(m[1]) ? m[1] : above).trim();
    const name = cleanName((kaufland ? raw.replace(KFL_MARK, '').replace(/\*$/, '') : raw).replace(/\s*(?:pompa\s*(?:nr\s*)?#?\s*\d+|\(P\d{1,2}\))$/i, '').replace(/^\.(?=\p{L})/u, '').replace(/^\d{6,13}\s+/, '').replace(/^(?=\S*\d)(?=\S{8})[A-Z0-9]+(?:-[A-Z0-9]+)+\s+(?=\p{L}{3})/u, '')); // „539KT-00X-S KOSZULKA” = kod artykułu
    above = '';
    if (!/\p{L}{2}/u.test(name) || Math.abs(quantity * unitPrice - price) > 0.02) return [];
    items.push({ name, quantity, unitPrice, price, foodSubcat: categorizeFoodSubcat(name) });
  }
  for (; i < lines.length; i++) {
    const d = DEPOSIT_CHARGE_RE.test(lines[i]) && lines[i].match(/\s(\d+[.,]\d{2})(?:\s?PLN)?$/);
    if (d) items.push({ name: /puszk/i.test(lines[i]) ? 'Kaucja (puszka)' : 'Kaucja (butelka)', quantity: 1, unitPrice: parsePrice(d[1]), price: parsePrice(d[1]), kind: 'deposit' });
  }
  return items;
}

/** Nieznany sklep: pierwsza linia nagłówka paragonu fiskalnego („PHU …”). Logo i nazwa pod nim to to samo, bierzemy tę pod nim. */
function headerName(text: string): string | undefined {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean), end = lines.findIndex((l) => /^(?:NIP|PARAGON)/i.test(l));
  if (end < 1 || !/PARAGON\s*FISK/i.test(text)) return undefined;
  const ok = (l?: string) => !!l && l.length <= 40 && !/\d{3}|^(?:ul|al|pl|os|tel|kom|bdo|www)\b/i.test(l) && (l.match(/\p{L}/gu) ?? []).length >= 3;
  const letters = (l = '') => l.toLowerCase().replace(/[^\p{L}]/gu, '');
  const at = lines.slice(0, Math.min(end, 3)).findIndex(ok);
  return at < 0 ? undefined : letters(lines[at]) === letters(lines[at + 1]) && at + 1 < end ? lines[at + 1] : lines[at];
}

function markSuspects(r: ParsedReceipt) {
  for (const it of r.items) if (it.kind !== 'deposit' && (SUSPECT_NAME_RE.test(it.name) || /^[\d\s.,]+$/.test(it.name))) it.suspect = true;
}

/**
 * Nieznany sklep albo zmieniony wygląd paragonu (2026-12-29): gdy pozycje nie dają wydrukowanej sumy, próbuje wszystkich układów
 * i bierze ten, w którym dają ją co do grosza. Żaden nie pasuje = zostaje odczyt według sklepu.
 */
function otherLayout(text: string, r: ParsedReceipt): ParsedReceipt | null {
  const total = detectTotal(text), sum = (x: ParsedReceipt) => x.items.reduce((a, i) => a + (i.suspect ? 0 : Math.round(i.price * 100)), 0);
  // Nazwa z drugiej linii („1szt. x6,00”) = suma się zgadza, ale układ był zły.
  const halfRead = r.items.some((i) => /^\d+(?:[.,]\d+)?\s?(?:szt(?:uk[ai]?)?|kg|[l1I|]itr\S{0,2}|l)?[.,]?\s{0,3}[x×*]|\d\s?(?:szt|kg|l)?[.,]?\s?[x×*]\s?\d+[.,]\d{2}$/i.test(i.name));
  if (total <= 0 || (sum(r) === Math.round(total * 100) && !halfRead)) return null;
  const fiscal = parseFiscal(text);
  if (fiscal.length && fiscal.reduce((a, i) => a + Math.round(i.price * 100), 0) === Math.round(total * 100)) {
    return { ...r, items: fiscal, subtotal: total, totalDiscount: fiscal.reduce((a, i) => a + (i.discount ?? 0), 0), total };
  }
  if (sum(r) === Math.round(total * 100)) return null;
  const real = (x: ParsedReceipt) => x.items.filter((i) => !i.suspect).length, need = Math.max(1, Math.ceil(real(r) / 2)); // jedna „pozycja” = cała kwota to nie paragon
  for (const parse of [parseGeneric, parseBiedronka, parseKauflandReceiptCopy]) {
    const x = parse(text);
    markSuspects(x);
    if (real(x) < need || sum(x) !== Math.round(total * 100)) continue;
    const { storeName, date, paymentMethod } = r; // sklep i data z odczytu według sklepu: tamte układy wpisują własną nazwę
    return { ...x, storeName, date, paymentMethod, items: x.items.filter((i) => !i.suspect), total };
  }
  return null;
}

export function parseReceiptText(rawText: string): ParsedReceipt {
  // Tysiące z odstępem (2026-12-27: „SUMA PLN 1 249,00” czytało się jako 249). Suma bez wątpliwości, przy pozycjach
  // „Woda 1 249,00” może znaczyć 1 szt. — bierzemy odczyt bliższy sumie z paragonu.
  // „SUMA: PLN 16.98”, „DO ZAPŁATY: 16.98” (kasy Orlen, Action, 2026-12-28): dwukropek psuł sumę, a linia wchodziła jako produkt.
  let text = normalizeTotals(rawText);
  if (ZABKA.test(text)) text = text.replace(/(?<=[\p{L}\d.%]) ?-[A-G](?=\s+[-\d]|\s*$)/gmu, ''); // „COLA 1,5l-A” = litera VAT przy nazwie
  let r = parseByStore(text);
  const off = (x: ParsedReceipt) => Math.abs(x.items.reduce((a, it) => a + it.price, 0) - x.total);
  if (r.total >= 1000 && off(r) > 0.011) {
    const joined = parseByStore(text.replace(/(?<![\d.,*x×])(\d{1,3}) (\d{3}[.,]\d{2})(?=\s*[A-E]?\s*$)/gm, '$1$2'));
    if (off(joined) < off(r)) r = joined;
  }
  markSuspects(r);
  const out = otherLayout(text, r) ?? r;
  const guess = out.storeName ? undefined : headerName(text);
  return guess ? { ...out, storeName: guess, storeGuess: true } : out;
}

// ─── Kaufland — app "Receipt copy" (digital, byte-exact) ───────────────────────

const KFL_COPY_HEADER_RE = /^Cena\s+PLN$/i;
const KFL_COPY_SUBTOTAL_RE = /^Suma(?:\s*cz[ąa]stkowa|\s*PLN)?\s+(\d+[.,]\d{2})$/i;
const KFL_COPY_VAT_TABLE_RE = /^Vat\s*%/i;
const KFL_COPY_ITEM_QTY_RE = /^(.+?)\s+(\d+)\s*\*\s*(\d+[.,]\d{2})\s+(\d+[.,]\d{2})\s*[A-E]$/;
const KFL_COPY_CONT_QTY_RE = /^(\d+)\s*\*\s*(\d+[.,]\d{2})\s+(\d+[.,]\d{2})\s*[A-E]$/;
const KFL_COPY_CONT_WEIGHT_RE = /^(\d+[.,]\d+)\s*KG\s+(\d+[.,]\d{2})\s*[A-E]$/i;
const KFL_COPY_ITEM_PRICE_RE = /^(.+?)\s+(\d+[.,]\d{2})\s*[A-E]$/;
const KFL_COPY_DISCOUNT_RE = /-(\d+[.,]\d{2})\s*$/;

function isKauflandReceiptCopy(text: string): boolean {
  return text.split('\n').some(l => KFL_COPY_HEADER_RE.test(l.trim()));
}

function parseKauflandReceiptCopy(text: string): ParsedReceipt {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const items: ReceiptItem[] = [];

  const emit = (name: string, quantity: number, unitPrice: number, price: number) => {
    if (price <= 0 || price > 5000) return;
    if (isDepositName(name)) {
      items.push({ name: 'Kaucja (butelka)', quantity: 1, unitPrice: price, price, kind: 'deposit' });
      return;
    }
    const clean = cleanName(name.replace(/\s*\*$/, ''));
    if (clean.length < 2) return;
    items.push({ name: clean, quantity, unitPrice, price, foodSubcat: categorizeFoodSubcat(clean) });
    if (/\*$/.test(name.trim())) starred.add(items[items.length - 1]);
  };

  const startIdx = lines.findIndex(l => KFL_COPY_HEADER_RE.test(l));
  const endIdx = lines.findIndex(l => KFL_COPY_SUBTOTAL_RE.test(l));
  const itemLines = endIdx > startIdx ? lines.slice(startIdx + 1, endIdx) : [];
  const starred = new Set<ReceiptItem>(); // „*” = pozycja bez rabatu, kupon na cały paragon jej nie obejmuje

  let pendingName: string | null = null;
  for (let i = 0; i < itemLines.length; i++) {
    const raw = itemLines[i];

    if (pendingName) {
      const cq = raw.match(KFL_COPY_CONT_QTY_RE);
      if (cq) { emit(pendingName, parseInt(cq[1], 10), parsePrice(cq[2]), parsePrice(cq[3])); pendingName = null; continue; }
      const cw = raw.match(KFL_COPY_CONT_WEIGHT_RE);
      if (cw) {
        const weight = parseFloat(cw[1].replace(',', '.'));
        const price = parsePrice(cw[2]);
        const unitPrice = weight > 0 ? Math.round((price / weight) * 100) / 100 : 0;
        emit(pendingName, weight, unitPrice, price);
        pendingName = null; continue;
      }
      pendingName = null;
    }

    const iq = raw.match(KFL_COPY_ITEM_QTY_RE);
    if (iq) { emit(iq[1], parseInt(iq[2], 10), parsePrice(iq[3]), parsePrice(iq[4])); continue; }

    const ip = raw.match(KFL_COPY_ITEM_PRICE_RE);
    if (ip) { emit(ip[1], 1, parsePrice(ip[2]), parsePrice(ip[2])); continue; }

    const next = itemLines[i + 1];
    if (next && (KFL_COPY_CONT_QTY_RE.test(next) || KFL_COPY_CONT_WEIGHT_RE.test(next))) {
      pendingName = raw;
    }
  }

  // Checkout-level promos ("Kup 2 płać za 1 -11,97" + "Pozycje:3,4") allocated
  // proportionally onto the referenced items' price (1-indexed), tak żeby subtotal
  // (suma price) od razu zgadzała się z total, bez osobnego pola na "rabat ogólny".
  const vatIdx = lines.findIndex((l, idx) => idx > endIdx && KFL_COPY_VAT_TABLE_RE.test(l));
  const promoBand = endIdx >= 0 ? lines.slice(endIdx + 1, vatIdx >= 0 ? vatIdx : undefined) : [];
  const posRe = /^Pozycje:\s*([\d,\s]+)$/i;
  let totalDiscount = 0;
  const whole: { amount: number; name: string }[] = [];
  for (let i = 0; i < promoBand.length; i++) {
    const dm = promoBand[i].match(KFL_COPY_DISCOUNT_RE);
    if (!dm) continue;
    const amount = parsePrice(dm[1]);
    totalDiscount += amount;

    const pm = promoBand[i + 1]?.match(posRe);
    if (!pm) { whole.push({ amount, name: promoBand[i].replace(KFL_COPY_DISCOUNT_RE, '').trim() }); continue; }
    const indices = [...new Set(pm[1].split(',').map(n => parseInt(n.trim(), 10)))]
      .filter(n => n >= 1 && n <= items.length);
    if (!indices.length) continue;
    const promoName = promoBand[i].replace(KFL_COPY_DISCOUNT_RE, '').trim();
    const weightSum = indices.reduce((s, idx) => s + items[idx - 1].price, 0);
    if (weightSum <= 0) continue;
    let allocated = 0;
    indices.forEach((idx, j) => {
      const it = items[idx - 1];
      const isLast = j === indices.length - 1;
      const share = isLast ? Math.round((amount - allocated) * 100) / 100 : Math.round((it.price / weightSum) * amount * 100) / 100;
      allocated += share;
      it.discount = Math.round(((it.discount ?? 0) + share) * 100) / 100;
      it.price = Math.max(0, Math.round((it.price - share) * 100) / 100);
      it.promotion = it.promotion ?? promoName;
    });
  }

  // Kupon na cały paragon („Kupon XTRA −10,00” bez „Pozycje:”, 2026-12-29): rozłożony po pozycjach proporcjonalnie do ceny,
  // ale tylko gdy dokładnie tyle brakuje do wydrukowanej sumy.
  const total = detectTotal(text);
  const cents = (n: number) => Math.round(n * 100);
  const off = whole.reduce((s, w) => s + cents(w.amount), 0);
  if (off > 0 && cents(items.reduce((s, p) => s + p.price, 0)) - off === cents(total)) {
    const open = items.filter((i) => i.kind !== 'deposit' && !starred.has(i));
    const base = open.reduce((s, i) => s + cents(i.price), 0);
    const on = base >= off ? open : items.filter((i) => i.kind !== 'deposit');
    const sum = on.reduce((s, i) => s + cents(i.price), 0);
    let seen = 0, given = 0;
    for (const it of on) {
      seen += cents(it.price);
      const share = Math.round((off * seen) / sum) - given; // narastająco, więc grosze zawsze się domykają
      given += share;
      if (!share) continue;
      it.discount = Math.round((it.discount ?? 0) * 100 + share) / 100;
      it.price = (cents(it.price) - share) / 100;
      it.promotion = it.promotion ?? whole[0].name;
    }
  }

  const subtotal = items.reduce((s, p) => s + p.price, 0);

  return {
    storeName: detectStoreName(text, lines) ?? 'Kaufland',
    date: detectDate(text),
    paymentMethod: detectPaymentMethod(text),
    items, subtotal, totalDiscount, total: total || subtotal, raw: text,
  };
}

// ─── Kaufland — OCR photo scan ─────────────────────────────────────────────────

const KFL_PRICE_RE = /^\d+\s*[.,]\s*\d{2}$/;

function parseKaufland(text: string): ParsedReceipt {
  const copy = parseKauflandReceiptCopy(text);
  if (isKauflandReceiptCopy(text)) return copy;
  // Ten sam układ bez nagłówka „Cena PLN” (papier, ucięte zdjęcie): tylko gdy pozycje dają wydrukowaną sumę.
  if (copy.items.length > 0 && copy.total > 0 && Math.abs(copy.subtotal - copy.total) < 0.01) return copy;
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const items: ReceiptItem[] = [];
  const totalDiscount = 0;
  let pendingName: string | null = null;
  let pendingDeposit = false;
  const strayPrices: number[] = [];

  const emit = (name: string, price: number, deposit: boolean) => {
    if (price <= 0 || price > 5000) return;
    if (deposit) {
      items.push({ name: 'Kaucja (butelka)', quantity: 1, unitPrice: price, price, kind: 'deposit' });
    } else {
      const clean = cleanName(name);
      if (clean.length < 2) return;
      items.push({ name: clean, quantity: 1, unitPrice: price, price, foodSubcat: categorizeFoodSubcat(clean) });
    }
  };

  const flushPending = () => {
    if (pendingName !== null && strayPrices.length) {
      emit(pendingName, strayPrices.shift()!, pendingDeposit);
    }
    pendingName = null; pendingDeposit = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (i === 0) continue;
    if (/^price in pln$/i.test(raw)) continue;
    if (/^(total|suma|razem|do zap|p[łl]atno|got[óo]wka|karta)\b/i.test(raw)) { flushPending(); break; }
    if (/^none$/i.test(raw)) continue;

    if (KFL_PRICE_RE.test(raw)) {
      const price = parsePrice(raw);
      if (pendingName !== null) { emit(pendingName, price, pendingDeposit); pendingName = null; pendingDeposit = false; }
      else strayPrices.push(price);
      continue;
    }

    const inlineM = raw.match(/^(.+?)\s+(\d+[.,]\d{2})$/);
    if (inlineM && /[A-Za-zżźćńółęąśŻŹĆĄŚĘÓŁŃ]/.test(inlineM[1]) && !SKIP_RE.test(raw)) {
      flushPending();
      emit(inlineM[1], parsePrice(inlineM[2]), isDepositName(inlineM[1]));
      continue;
    }

    if (raw.length < 2 || !/[A-Za-zżźćńółęąśŻŹĆĄŚĘÓŁŃ]/.test(raw)) continue;
    flushPending();
    pendingName = raw;
    pendingDeposit = isDepositName(raw);
  }
  flushPending();

  const subtotal = items.reduce((s, p) => s + p.price, 0);
  const total = detectTotal(text);
  return {
    storeName: detectStoreName(text, lines) ?? 'Kaufland',
    date: detectDate(text),
    paymentMethod: detectPaymentMethod(text),
    items, subtotal, totalDiscount, total: total || subtotal, raw: text,
  };
}

// ─── Biedronka ────────────────────────────────────────────────────────────────

const BIE_ITEM_RE = /([A-Za-zżźćńółęąśŻŹĆĄŚĘÓŁŃ][^\n]*?)\s+([ABC])\s*(\d+[.,]\d{1,3})\s*[x×*]\s*(\d+[.,]\d{1,2})/g;

// ─── Biedronka — zeskanowany/poszarpany OCR (np. Samsung "skopiuj tekst" ze
// screena paragonu) — user: "pokazało mi tylko ser jeden 8.99", bo
// BIE_ITEM_RE wyżej wymaga nazwy+litery-VAT+ilości×ceny na JEDNEJ nieprzerwanej
// linii, a ten format tabeli ("Nazwa" / VAT / "ilość x cena" / "Rabat" / "Suma")
// czytany przez zewnętrzny OCR wizualnie wiersz-po-wierszu rozsypuje się na
// osobne linie, czasem ze SKLEJONYMI resztkami z SĄSIEDNIEJ pozycji (OCR gubi
// kolumnowy układ). Przetestowane na dokładnym stringu ze zrzutu (CLAUDE.md
// zasada #5) — zero dopasowań ze starym regexem na realnym paragonie
// Biedronki (2x Ketchup Pikantny Pudliszki, 4x Ser Gouda Holenderski).
//
// Jedyne NIEZAWODNE sygnały w tym chaosie:
// 1. Linia nazwy ZAWSZE kończy się słowem "Discount" (ten konkretny
//    format kasy drukuje nagłówki po angielsku, mimo polskiego adresu) —
//    liczba takich linii = liczba pozycji na paragonie.
// 2. Para "cena_jednostkowa+litera_VAT  -rabat" (np. "8,99C -3,99") występuje
//    DOKŁADNIE RAZ NA POZYCJĘ, w kolejności pozycji — nawet gdy poprzedzona
//    resztką SUMY poprzedniej pozycji przesuniętą o wiersz do przodu przez OCR
//    (np. "7.99B 12,99B -5,00" — pierwsza liczba to suma POPRZEDNIEJ pozycji,
//    reszta linii to jednostkowa+rabat TEJ pozycji). Regex dopasowuje tylko
//    końcówkę "cenaLitera -rabat", więc ten śmieć z przodu linii nic nie psuje.
// Kolumnę "Suma" (najbardziej poszarpaną, czasem zdublowaną) ŚWIADOMIE
// pomijamy — liczymy sumę sami: cena = jednostkowa - rabat (ilość w tym
// formacie zawsze "1.0", nie widzieliśmy dotąd paragonu z inną).
const BIE_OCR_NAME_RE = /^(.+?)\s+Discount\s*$/i;
const BIE_OCR_UNIT_DISCOUNT_RE = /(\d+[.,]\s?\d{1,3})\s*([ABC])\s*[-–]\s*(\d+[.,]\d{2})/g;

function parseBiedronkaScrambledOcr(text: string, lines: string[]): ReceiptItem[] {
  const names: string[] = [];
  for (const l of lines) {
    const m = l.match(BIE_OCR_NAME_RE);
    if (m) names.push(cleanName(m[1].replace(/\s+discount\s*$/i, '')));
  }

  const pairs: { unit: number; discount: number }[] = [];
  let m: RegExpExecArray | null;
  BIE_OCR_UNIT_DISCOUNT_RE.lastIndex = 0;
  while ((m = BIE_OCR_UNIT_DISCOUNT_RE.exec(text)) !== null) {
    pairs.push({ unit: parsePrice(m[1].replace(/\s+/g, '')), discount: parsePrice(m[3]) });
  }

  const items: ReceiptItem[] = [];
  const n = Math.min(names.length, pairs.length);
  for (let i = 0; i < n; i++) {
    const name = names[i];
    if (name.length < 2) continue;
    const { unit, discount } = pairs[i];
    if (unit <= 0 || unit > 5000) continue;
    const price = Math.max(0, Math.round((unit - discount) * 100) / 100);
    items.push({
      name, quantity: 1, unitPrice: unit, price,
      discount: discount > 0 ? discount : undefined,
      foodSubcat: categorizeFoodSubcat(name),
    });
  }
  return items;
}

// Wydruk z kasy: „Mleko UHT 3,2%  C 2 x  3,49  6,98”, pod spodem czasem „Rabat -1,00” i cena po rabacie (2026-12-28, ze zdjęcia).
const BIE_PRINTED_RE = /^(.{2,}?)\s+([A-D])\s*(\d+(?:[.,]\d{1,3})?)\s*[x×*]\s*(\d+[.,]\d{2})\s+(\d+[.,]\d{2})(?:\s*[A-D])?$/i;
const BIE_NO_X_RE = /^(.{2,}?)\s+([A-D])\s+(\d+[.,]\d{3})\s+(\d+[.,]\d{2})\s+(\d+[.,]\d{2})(?:\s*[A-D])?$/;
function parseBiedronkaPrinted(lines: string[]): ReceiptItem[] {
  const items: ReceiptItem[] = [];
  let any = false, prev = '', sub = false;
  for (const l of lines) {
    const above = prev;
    prev = l;
    if (/^(?:suma|sprzeda[żz]\s+op|razem)/i.test(l)) break;
    // Zgubiony „x” (2026-12-29): „C 1.000 2,49 2,49” tylko, gdy ilość × cena = wartość.
    const bare = l.match(BIE_NO_X_RE);
    const m = l.match(BIE_PRINTED_RE) ?? (bare && Math.abs(parseFloat(bare[3].replace(',', '.')) * parsePrice(bare[4]) - parsePrice(bare[5])) < 0.02 ? bare : null);
    if (m) {
      const quantity = parseFloat(m[3].replace(',', '.')), unitPrice = parsePrice(m[4]), price = parsePrice(m[5]);
      // Nazwa złamana na dwie linie (2026-12-29): przy cenie została sama gramatura, początek stoi wyżej.
      const name = cleanName(/^\d{1,4}\s?[a-z]{1,2}$/i.test(m[1]) && /^\p{L}{3}[^:]*$/u.test(above) && !/\d[.,]\d{2}$|^(?:rabat|opust|nazwa)/i.test(above) ? `${above} ${m[1]}` : m[1]);
      if (Math.abs(quantity * unitPrice - price) < 0.02) any = true;
      if (name.length >= 2 && price > 0) items.push({ name, quantity, unitPrice, price, foodSubcat: categorizeFoodSubcat(name) });
      continue;
    }
    if (SUBTOTAL_RE.test(l)) sub = true;
    const d = l.match(/^(?:rabat|opust|upust|zni[żz]k)\D*(\d+[.,]\d{2})/i), li = items[items.length - 1];
    if (d && li && !DISCOUNT_SUM_RE.test(l)) { // „OPUSTY ŁĄCZNIE” powtarza rabaty, nie jest kolejnym
      const more = li.discount != null;
      takeOff(items, parsePrice(d[1]), sub);
      if (more && !sub) li.promotion = `−${li.discount!.toFixed(2).replace('.', ',')} zł`;
    }
  }
  return any ? items : [];
}

function parseBiedronka(text: string): ParsedReceipt {
  const flat = text.replace(/\r/g, '');
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  let items: ReceiptItem[] = [];
  let totalDiscount = 0;

  const printed = parseBiedronkaPrinted(lines);
  const ocrItems = printed.length > 0 ? [] : parseBiedronkaScrambledOcr(flat, lines);
  if (printed.length > 0) {
    items = printed;
    totalDiscount = items.reduce((s, it) => s + (it.discount ?? 0), 0);
  } else if (ocrItems.length > 0) {
    items = ocrItems;
    totalDiscount = items.reduce((s, it) => s + (it.discount ?? 0), 0);
  } else {
    let m: RegExpExecArray | null;
    BIE_ITEM_RE.lastIndex = 0;
    const BIE_DISC = /(?:rabat|opust|upust|zni[żz]k)[^\n]*?[-–]\s*(\d+[.,]\d{2})/gi;
    let from = 0;
    // Rabat stoi w liniach pod swoją pozycją (2026-12-27: był pomijany i paragon wychodził drożej niż płatność).
    const takeDiscount = (seg: string) => {
      const li = items[items.length - 1];
      if (!li) return;
      for (const d of seg.matchAll(BIE_DISC)) {
        if (DISCOUNT_SUM_RE.test(d[0]) || /[łl][ąa]czn\S*\s*$|udzielono\s*$/i.test(seg.slice(0, d.index))) continue;
        totalDiscount += takeOff(items, parseFloat(d[1].replace(',', '.')), /podsum/i.test(seg.slice(0, d.index)));
      }
    };
    while ((m = BIE_ITEM_RE.exec(flat)) !== null) {
      takeDiscount(flat.slice(from, m.index + m[0].length - m[0].trimStart().length));
      from = m.index + m[0].length;
      let rawName = m[1].trim();
      rawName = rawName.replace(/^.*?\d+[.,]\d{2}[A-C]?\s+/, '');
      rawName = rawName.replace(/^.*[x×*]\s*\d+[.,]\d{1,2}\s+/i, '');
      rawName = rawName.replace(/^(discount|rabat|opust)\s+/i, '');
      rawName = rawName.trim();
      const qty = parseFloat(m[3].replace(',', '.'));
      const unit = parseFloat(m[4].replace(',', '.'));
      if (unit <= 0 || unit > 5000) continue;
      const name = cleanName(rawName);
      if (name.length < 2) continue;
      const price = Math.round(qty * unit * 100) / 100;
      if (price <= 0 || price > 5000) continue;
      items.push({ name, quantity: qty, unitPrice: unit, price, foodSubcat: categorizeFoodSubcat(name) });
    }
    // rabaty pod sumą („Rabaty razem -2,00”) to powtórzenie, nie kolejna zniżka
    takeDiscount(flat.slice(from).split(/\n[^\n]*(?:suma|razem|zap[łl]aty|sprzeda[żz]\s+op)/i)[0]);
  }

  const subtotal = items.reduce((s, p) => s + p.price, 0);
  const total = detectTotal(text);
  return {
    storeName: detectStoreName(text, lines) ?? 'Biedronka',
    date: detectDate(text),
    paymentMethod: detectPaymentMethod(text),
    items, subtotal, totalDiscount, total: total || subtotal, raw: text,
  };
}

// ─── Generic parser (fallback for all other stores) ───────────────────────────

function parseGeneric(text: string): ParsedReceipt {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  const items: ReceiptItem[] = [];
  let subtotal = 0;
  let totalDiscount = 0;
  let storeName: string | undefined;
  let lastItem: ReceiptItem | null = null;
  let pendingName: string | null = null;

  const headerText = lines.slice(0, 12).join(' ');
  for (const brand of STORE_BRANDS) {
    if (brand.pattern.test(headerText)) { storeName = brand.name; break; }
  }
  if (!storeName) {
    for (const brand of STORE_BRANDS) { // „BP” tylko w nagłówku: niżej bywają to inicjały kasjera
      if (!HEADER_ONLY.has(brand.name) && brand.pattern.test(text)) { storeName = brand.name; break; }
    }
  }

  const date = detectDate(text);

  const total = detectTotal(text);

  const addItem = (it: ReceiptItem) => {
    // Ilość i cena w nazwie („EFECTA 95 CN27101245 (B)D(1) 23.5*5.93”), gdy iloczyn zgadza się z kwotą.
    const q = it.quantity === 1 && it.name.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*(?:szt\.?\s*)?[x×*]\s*(\d+[.,]\d{2})$/i);
    if (q) {
      const qty = parseFloat(q[2].replace(',', '.')), u = parseFloat(q[3].replace(',', '.'));
      if (Math.abs(qty * u - it.price) < 0.011) { it.name = q[1]; it.quantity = qty; it.unitPrice = u; }
    }
    it.name = it.name.replace(/\s*\bCN\s?\d{8}\b.*$/, '').replace(/(\d)CN\d{8}.*$/, '$1').replace(/\s*\([A-E]\)$/, '').trim(); // kod celny paliwa, litera VAT
    if (it.name.length < 2 || it.name.endsWith(':')) return; // „Gotówka: 50,00” z literówką to nie produkt
    if (it.price > 5000) return;
    items.push(it);
    lastItem = it;
    subtotal += it.price;
  };

  let subSeen = false; // po „PODSUMA” rabat jest na cały paragon
  let totalSeen = false; // za linią sumy, gdy pozycje już się zgadzają: rabaty niżej to tylko podsumowanie
  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx];
    if (/^\s*(?:suma|razem|do\s+zap[łl]aty)\b/i.test(raw) && total > 0 && Math.abs(subtotal - total) < 0.005) totalSeen = true;

    const wil = raw.match(WEIGHT_INLINE_RE);
    if (wil && lastItem !== null && pendingName === null) {
      const li  = lastItem as ReceiptItem;
      const qty = parseFloat(wil[1].replace(',', '.'));
      const u   = parseFloat(wil[2].replace(',', '.'));
      const tot = parseFloat(wil[3].replace(',', '.'));
      if (tot > 0 && tot < 5000) {
        subtotal -= li.price;
        li.quantity = qty; li.unitPrice = u; li.price = tot;
        subtotal += tot;
        continue;
      }
    }

    const wm = raw.match(WEIGHT_RE);
    if (wm && lastItem !== null && pendingName === null) {
      const li  = lastItem as ReceiptItem;
      const qty = parseFloat(wm[1].replace(',', '.'));
      const u   = parseFloat(wm[2].replace(',', '.'));
      const tot = Math.round(qty * u * 100) / 100;
      subtotal -= li.price;
      li.quantity = qty;
      li.unitPrice = u;
      li.price = tot;
      subtotal += tot;
      continue;
    }

    const line = stripVatCode(raw);

    if (SUBTOTAL_RE.test(line)) subSeen = true;
    if (SKIP_RE.test(line) || /\bPTU\s+[A-E]\s+\d+\s*%/i.test(line)) continue;
    if (/^\d{8,}$/.test(line)) continue;
    if (/^\d{2}:\d{2}(:\d{2})?$/.test(line)) continue;
    if (/^\d+\s+\d+\s+nr:/i.test(line)) continue;

    if (DEPOSIT_RETURN_RE.test(line)) {
      if (DEPOSIT_SECTION_TOTAL_RE.test(line)) { pendingName = null; continue; }
      const neg = line.match(TRAIL_NEG_RE);
      if (neg) {
        const amt = -parseFloat(neg[1].replace(',', '.'));
        const depName = /zwrot|kaucj/i.test(line) ? 'Zwrot kaucji' : 'Opakowanie zwrotne';
        items.push({ name: depName, quantity: 1, unitPrice: amt, price: amt, kind: 'deposit' });
        lastItem = null;
        subtotal += amt;
      }
      pendingName = null;
      continue;
    }

    if (DEPOSIT_CHARGE_RE.test(line)) {
      const pos = line.match(TRAIL_POS_RE);
      if (pos) {
        const amt = parseFloat(pos[1].replace(',', '.'));
        if (amt > 0 && amt < 5000) {
          items.push({ name: /puszk/i.test(line) ? 'Kaucja (puszka)' : 'Kaucja (butelka)', quantity: 1, unitPrice: amt, price: amt, kind: 'deposit' });
          lastItem = null;
          subtotal += amt;
        }
      }
      pendingName = null;
      continue;
    }

    const promo = detectPromotion(line);

    const dkm = line.match(DISCOUNT_KW_RE);
    const dnm = line.match(DISCOUNT_NEG_RE);
    const dim = line.match(INLINE_DISC_RE);
    const dlm = dkm || totalSeen || DISCOUNT_SUM_RE.test(line) ? null : line.match(DISCOUNT_LINE_RE);
    if ((dkm || dnm || dim || dlm) && lastItem !== null) {
      const li   = lastItem as ReceiptItem;
      const dkmVal = dkm ? (dkm[2] ?? dkm[1]) : undefined;
      const disc = parseFloat((dkmVal ?? (dlm ?? dnm ?? dim)![1]).replace(',', '.'));
      if (disc > 0 && li) {
        const off = takeOff(items, disc, subSeen, detectPromotion(raw));
        subtotal -= off;
        totalDiscount += off;
      }
      pendingName = null;
      continue;
    }

    if (pendingName) {
      const wm2 = raw.match(WEIGHT_RE);
      if (wm2) {
        const qty  = parseFloat(wm2[1].replace(',', '.'));
        const u    = parseFloat(wm2[2].replace(',', '.'));
        const totalM = line.match(/(\d+[.,]\d{1,3})\s*$/);
        const tot  = totalM
          ? parseFloat(totalM[1].replace(',', '.'))
          : Math.round(qty * u * 100) / 100;
        if (tot > 0 && tot < 5000) {
          addItem({ name: pendingName, quantity: qty, unitPrice: u, price: tot, foodSubcat: categorizeFoodSubcat(pendingName), promotion: promo });
          pendingName = null; continue;
        }
      }
      const wil2 = raw.match(WEIGHT_INLINE_RE);
      if (wil2) {
        const qty = parseFloat(wil2[1].replace(',', '.'));
        const u   = parseFloat(wil2[2].replace(',', '.'));
        const tot = parseFloat(wil2[3].replace(',', '.'));
        if (tot > 0 && tot < 5000) {
          addItem({ name: pendingName, quantity: qty, unitPrice: u, price: tot, foodSubcat: categorizeFoodSubcat(pendingName), promotion: promo });
          pendingName = null; continue;
        }
      }
      const pm = line.match(PRICE_ONLY_RE);
      if (pm) {
        const price = parseFloat(pm[1].replace(',', '.'));
        if (price > 0 && price < 5000) {
          addItem({ name: pendingName, quantity: 1, unitPrice: price, price, foodSubcat: categorizeFoodSubcat(pendingName), promotion: promo });
          pendingName = null; continue;
        }
      }
      const pim = line.match(PRODUCT_INFO_RE);
      if (pim) {
        const qty = parseFloat(pim[1].replace(',', '.'));
        const u   = parseFloat(pim[2].replace(',', '.'));
        const tot = parseFloat(pim[3].replace(',', '.'));
        if (tot > 0 && tot < 5000) {
          addItem({ name: pendingName, quantity: qty, unitPrice: u, price: tot, foodSubcat: categorizeFoodSubcat(pendingName), promotion: promo });
          pendingName = null; continue;
        }
      }
      pendingName = null;
    }

    const fm = line.match(FULL_RE);
    if (fm) {
      const name = cleanName(fm[1]);
      const qty  = parseFloat(fm[2].replace(',', '.'));
      const u    = parseFloat(fm[3].replace(',', '.'));
      const tot  = parseFloat(fm[4].replace(',', '.'));
      if (tot < 5000 && name.length >= 2) {
        addItem({ name, quantity: qty, unitPrice: u, price: tot, foodSubcat: categorizeFoodSubcat(name), promotion: promo });
      }
      continue;
    }

    const sm = line.match(SIMPLE_RE);
    if (sm) {
      const name  = cleanName(sm[1]);
      const price = parseFloat(sm[2].replace(',', '.'));
      if (price > 0 && price < 5000 && name.length >= 2 &&
          !/^(PLN|ZŁ|ZL|\d+|[A-E]|PTU|VAT|SUMA|RAZEM|KARTA|KASJER|ZMIANA)$/i.test(name) &&
          !/^\d+$/.test(name)) {
        addItem({ name, quantity: 1, unitPrice: price, price, foodSubcat: categorizeFoodSubcat(name), promotion: promo });
      }
      continue;
    }

    if (promo && lastItem !== null && !(lastItem as ReceiptItem).promotion) {
      (lastItem as ReceiptItem).promotion = promo;
      continue;
    }

    if (line.length >= 2 && !/^\d/.test(line) && !/^[A-E]\s/.test(line)) {
      const nextRaw = lines[idx + 1];
      if (nextRaw) {
        const nextClean = stripVatCode(nextRaw.trim());
        if (
          PRICE_ONLY_RE.test(nextClean) ||
          nextClean.match(WEIGHT_RE) ||
          nextClean.match(WEIGHT_INLINE_RE) ||
          PRODUCT_INFO_RE.test(nextClean)
        ) {
          pendingName = cleanName(line);
        }
      }
    }
  }

  return {
    storeName,
    date,
    items,
    subtotal: subtotal || total,
    totalDiscount,
    total: total || subtotal,
    paymentMethod: detectPaymentMethod(text),
    raw: text,
  };
}
