import ART from '@/data/factArt.json';
import { FACT_LIST, type Fact, type FactCat } from './factsData';

// Słowa-klucze są polskie — przy angielskim dopasowanie po polskim oryginale (po id).
const PL_BY_ID = new Map(FACT_LIST.map((f) => [f.id, f]));

// Ikona pixel-art konkretnej ciekawostki (2026-11-25, user: "tematyczne — mózg, sen z księżycem
// czy łóżkiem — i żeby były wygenerowane"). Rysunki generuje scripts/gen-fact-art.py
// (kształty + automatyczne cieniowanie, 16×16) do src/data/factArt.json. Tutaj tylko: która
// ciekawostka → który motyw. Kolejność: przypisanie po id → słowa kluczowe z tematu/zajawki
// (nowe ciekawostki bez wpisu) → motyw dziedziny.
export type ArtSprite = { rows: string[]; pal: Record<string, string> };
export const FACT_ART = ART as unknown as Record<string, ArtSprite>;
export const ART_SIZE = 16;

export const ART_BY_FACT: Record<string, string> = {
  // zdrowie
  'z-sen-pamiec': 'sleep', 'z-siedzenie': 'chair', 'z-swiatlo-rano': 'sun', 'z-kofeina': 'coffee',
  'z-sila-chwytu': 'dumbbell', 'z-oddech': 'lungs', 'z-cukier': 'bottle',
  'z2-ekran-sen': 'sleep', 'z2-spacer-po-jedzeniu': 'sneaker', 'z2-ruch-depresja': 'smile',
  'z2-relacje': 'people', 'z2-orzechy': 'acorn', 'z2-witamina-d': 'sun', 'z2-jetlag-spoleczny': 'alarmclock',
  // medycyna
  'm-ospa': 'virus', 'm-mrna': 'syringe', 'm-crispr': 'dna', 'm-placebo': 'pill', 'm-opornosc': 'bacteria',
  'm-rtg': 'bone', 'm-serce': 'heart', 
  'm2-narkoza': 'flask', 'm2-semmelweis': 'soap', 'm2-genom': 'dna', 'm2-polio': 'syringe',
  'm2-sluch': 'ear', 'm2-mikrobiom': 'bacteria', 'm2-przeszczep-serca': 'heart',
  // materiały
  'mat-beton-rzymski': 'bricks', 'mat-aerozel': 'cloud', 'mat-szklo-tel': 'phone', 'mat-pajeczyna': 'web',
  'mat-nitinol': 'spring', 'mat-krzem': 'chip', 'mat-tytan': 'bone', 'mat-diament': 'diamond',
  'mat2-szklo-nie-plynie': 'window', 'mat2-teflon': 'pan', 'mat2-rzepy': 'burr', 'mat2-nierdzewna': 'spoon',
  'mat2-perowskity': 'solar', 'mat2-wulkanizacja': 'tire', 'mat2-najczarniejsze': 'blackhole',
  // kosmos
  'k-voyager': 'satellite', 'k-neutronowa': 'star', 'k-mars': 'planet_red', 'k-jwst': 'hexmirror',
  'k-gwiazdy-w-nas': 'star', 'k-slady-ksiezyc': 'moon',
  'k2-olympus': 'volcano', 'k2-czarna-dziura': 'blackhole', 'k2-smieci': 'satellite', 'k2-merkury': 'planet_gray',
  'k2-lod-ksiezyc': 'moon', 'k2-predkosc': 'rocket',
  // świat wokół
  's-tlen-ocean': 'wave', 's-drzewa': 'tree', 's-grzyby': 'mushroom', 's-sahara': 'desert', 's-mrowki': 'ant',
  's-petrichor': 'raincloud', 's-doba': 'clock',
  's2-pletwal': 'whale', 's2-osmiornica': 'octopus', 's2-niesporczaki': 'bug', 's2-dno-oceanu': 'fish',
  's2-bursztyn': 'amber', 's2-platek-sniegu': 'snowflake',
  // lifehacki
  'l-2min': 'hourglass', 'l-chlodzenie': 'icecube', 'l-bateria': 'battery', 'l-cebula': 'onion',
  'l-powtorki': 'brain', 'l-telefon-obok': 'phone',
  'l2-jesli-to': 'signpost', 'l2-spacer-kreatywnosc': 'bulb', 'l2-66-dni': 'calendar',
  'l2-drzemka-kawowa': 'coffee', 'l2-lodowka': 'fridge', 'l2-pranie-30': 'washer',
  // technologie
  't-tranzystory': 'chip', 't-nanometry': 'chip', 't-gps': 'pin', 't-sms': 'bubble', 't-li-ion': 'battery',
  't-wifi': 'wifi', 't-kable': 'globe', 't-qr': 'qr', 't-centra-danych': 'server',
  't2-pierwsza-strona': 'monitor', 't2-malpa': 'at', 't2-pierwszy-dysk': 'floppy', 't2-apollo-komputer': 'rocket',
  't2-enigma': 'key', 't2-kod-kreskowy': 'barcode',
  // paczka 3 (2026-11-29)
  'z3-krotkie-zrywy': 'dumbbell', 'z3-zimny-prysznic': 'icecube', 'm3-pijawki': 'bug', 'm3-defibrylator': 'heart',
  'mat3-szyby-auta': 'window', 'mat3-superglue': 'flask', 'k3-iss-grawitacja': 'satellite', 'k3-mini-ksiezyc': 'moon',
  's3-drzewa-chlodza': 'tree', 's3-wegorz': 'fish', 'l3-lista-przed-snem': 'bed', 'l3-przelaczanie': 'brain',
  't3-usb-c-chip': 'chip', 't3-czestotliwosc-sieci': 'clock',
  // paczka 4 (2026-12-15)
  'z4-krotkowzrocznosc': 'sun', 'z4-woda': 'bottle', 'z4-tempo-chodu': 'sneaker', 'm4-aspiryna': 'pill', 'm4-grupy-krwi': 'heart',
  'm4-penicylina-melon': 'mushroom', 'mat4-papier': 'tree', 'mat4-gal': 'bulb', 'mat4-cement': 'bricks', 'k4-wenus': 'planet_gray',
  'k4-ksiezyc-oddala': 'moon', 'k4-saturn': 'planet_red', 's4-banan': 'flask', 's4-pioruny': 'raincloud', 's4-pszczoly': 'bug',
  'l4-sen-glod': 'sleep', 'l4-prysznic': 'bed', 'l4-chleb': 'fridge', 't4-bluetooth': 'wifi', 't4-bug': 'bug', 't4-hasla': 'key',
  // paczka 5
  'z5-sauna': 'heart', 'z5-kroki': 'sneaker', 'm5-wyrostek': 'bacteria', 'm5-stetoskop': 'heart', 'mat5-kevlar': 'spring', 'mat5-aluminium': 'pan', 'k5-sl9': 'planet_red', 'k5-foton': 'sun', 's5-bambus': 'tree', 's5-wrony': 'brain', 'l5-20-20-20': 'monitor', 'l5-rozmrazanie': 'icecube', 't5-emoji': 'smile', 't5-captcha': 'web',
  // paczka 6
  'z6-halas': 'ear', 'z6-herbata': 'coffee', 'm6-helicobacter': 'bacteria', 'm6-lustro': 'brain', 'mat6-ruperta': 'bubble', 'k6-plama': 'planet_red',
  'k6-nuta': 'blackhole', 's6-piasek': 'desert', 's6-chimborazo': 'volcano', 'l6-zakwasy': 'dumbbell', 'l6-nie-plucz': 'smile', 't6-2038': 'hourglass', 't6-mysz': 'monitor',
  // paczka 8 (2026-12-30)
  'z8-sila': 'dumbbell', 'z8-jedna-noga': 'leg', 'z8-filtr': 'sun', 'z8-przetworzone': 'burger', 'm8-polpasiec': 'syringe',
  'm8-rozrusznik': 'heart', 'm8-szkorbut': 'lemon', 'm8-rekawiczki': 'glove', 'mat8-grafen': 'pencil', 'mat8-celuloid': 'billiard',
  'mat8-niebieska': 'bulb', 'mat8-babelki': 'bubblewrap', 'k8-bennu': 'asteroid', 'k8-enceladus': 'geyser', 'k8-slonce': 'sun',
  'k8-gosc': 'comet', 's8-slonie': 'elephant', 's8-hyperion': 'tree', 's8-kola': 'drill', 's8-zubr': 'bison',
  'l8-plan': 'hourglass', 'l8-autostrada': 'pump', 'l8-kopia': 'floppy', 'l8-pokusa': 'headphones', 't8-aparat': 'phone',
  't8-pizza': 'pizza', 't8-pole': 'monitor', 't8-spam': 'at',
  // paczka 9 (2026-12-31)
  'c9-gage': 'skull', 'c9-pod-lodem': 'snowflake', 'c9-cienki-mozg': 'brain', 'c9-bez-strachu': 'brain', 'c9-rogozow': 'scalpel',
  'c9-wscieklizna': 'bat', 'c9-koepcke': 'plane', 'c9-hm': 'brain', 'c9-okno-zoladek': 'stomach', 'c9-382-dni': 'plate',
  'c9-demoniczny-rdzen': 'atom', 'c9-bugorski': 'atom', 'p9-udar': 'brain', 'p9-zawal-kobiet': 'heart', 'p9-nadcisnienie': 'heart',
  'p9-kolonoskopia': 'checklist', 'p9-bezdech': 'bed', 'p9-radon': 'house', 'p9-czad': 'detector', 'p9-bateryjka': 'battery',
  'p9-paracetamol': 'pill', 'p9-grejpfrut': 'grapefruit', 'p9-skret-jadra': 'clock', 'p9-demencja': 'brain', 'p9-toniecie': 'lifebuoy',
  'p9-bol-od-tabletek': 'pill', 'p9-grypa-serce': 'syringe', 'p9-nerki': 'kidneys',
  // paczka 10 (2026-12-31)
  'c10-berlinski': 'virus', 'c10-zlota-reka': 'blood', 'c10-bez-bolu': 'candy', 'c10-zapach-parkinsona': 'nose', 'c10-tyfusowa-mary': 'spoon',
  'c10-kj': 'dna', 'c10-19-lat': 'clock', 'c10-fagi': 'virus', 'c10-inkubatory': 'baby', 'c10-insulina': 'syringe',
  'c10-browar': 'burr', 'c10-emily': 'dna', 'c10-zamrozona': 'snowflake', 'c10-sahara': 'desert', 'c10-slepowidzenie': 'eye',
  'c10-waterman': 'leg', 'p10-uciskaj': 'heart', 'p10-sepsa': 'thermo', 'p10-auto-piekarnik': 'car', 'p10-pasy-z-tylu': 'car',
  'p10-kosci-mezczyzn': 'bone', 'p10-wzw-c': 'liver', 'p10-anafilaksja': 'bee', 'p10-rumien': 'tick', 'p10-tetniak': 'heart',
  'p10-znamie': 'eye',
  // paczka 11 (2026-12-31)
  't11-pietrow': 'rocket', 't11-therac': 'bug', 't11-gimli': 'plane', 'k11-orbiter': 'planet_red',
  'k11-artemis': 'moon', 'k11-rubin': 'camera', 'k11-kropka': 'star', 'k11-hubble': 'satellite', 
  's11-megatsunami': 'wave', 's11-wiosna-dinozaurow': 'fish', 's11-zamrozona-zaba': 'frog', 's11-rok-bez-lata': 'volcano', 's11-krakatau': 'radio',
  's11-najzimniej': 'icecube', 'mat11-smola': 'hourglass', 
  'mat11-bakelit': 'phone', 'mat11-lego': 'lego', 'mat11-zapalki': 'match', 'z11-rzucenie': 'cigarette', 'z11-alkohol-rak': 'wine',
  'z11-witamina-c': 'lemon', 'z11-mycie-rak': 'soap', 'z11-betakaroten': 'pill',
  // paczka 12 (2026-12-31)
  'c12-hela': 'bacteria', 'c12-banka': 'bubblewrap', 'c12-bezsenna-rodzina': 'bed', 'c12-vesna': 'plane', 'c12-auguste': 'brain',
  'c12-swinska-nerka': 'kidneys', 'c12-czkawka': 'stomach', 'c12-kuru': 'brain', 'c12-kish': 'ear', 'c12-stapp': 'rocket',
  'c12-macica': 'baby', 'p12-trojka-lekow': 'kidneys', 'p12-jaskra': 'eye', 'p12-lpa': 'blood', 'p12-przedcukrzyca': 'candy',
  'p12-zakrzep-lot': 'plane', 'p12-po-porodzie': 'baby', 'p12-kwas-foliowy': 'baby', 'p12-zapytaj': 'heart', 'p12-czujka-dymu': 'detector',
  'm12-endometrioza': 'calendar', 'm12-celiakia': 'bread', 'm12-takotsubo': 'heart', 'm12-snow': 'signpost', 'm12-jod': 'salt',
  'm12-sierpowata': 'blood', 'm12-twarze': 'mirror', 'm12-synestezja': 'bulb',
  // paczka 13 (2026-12-31)
  'm13-dna-podagra': 'bone', 'm13-sm-wirus': 'virus', 'm13-migrena': 'brain', 'm13-klaster': 'clock', 'm13-niespokojne-nogi': 'leg',
  'm13-kamyczki-ucho': 'ear', 'm13-narkolepsja': 'sleep', 'm13-zelazo-nadmiar': 'bolt', 'm13-krew-krolow': 'crown', 'm13-pcos': 'calendar',
  'm13-sny-na-jawie': 'bed', 'm13-tourette': 'people', 'm13-robak-koniec': 'bottle', 'm13-kielbasa-nerka': 'kidneys', 'm13-okruch-oka': 'eye',
  'm13-koniczyna-krew': 'leaf', 'm13-jad-jaszczurki': 'syringe', 'm13-kelsey': 'pill', 'p13-hpv': 'syringe', 'p13-polpasiec': 'bolt',
  'p13-b12': 'pill', 'p13-tezec': 'bolt', 'p13-krople-nos': 'nose', 'p13-zadlawienie': 'lungs', 'p13-kzm': 'tick',
  'p13-oparzenie': 'tap', 'p13-krwotok-nos': 'nose', 'p13-padaczka': 'hourglass',
  // paczka 14 (2026-12-31)
  'k14-bumerang': 'icecube', 'k14-uran': 'ringplanet', 'k14-tytan': 'wave', 'k14-io': 'volcano', 'k14-szum': 'tv',
  'k14-stacja': 'satellite', 'k14-leonow': 'astronaut', 'k14-apollo13': 'bubblewrap', 'k14-trappist': 'planet_red', 'k14-wow': 'dish',
  'k14-carrington': 'sun', 'k14-blizniak': 'people', 'k14-plyta': 'crown', 'k14-enceladus-sol': 'galaxy', 's14-nurek': 'whale',
  's14-metuszelach': 'tree', 's14-jonathan': 'turtle', 's14-catatumbo': 'bolt', 's14-tunguska': 'cloud', 's14-banan-klon': 'banana',
  's14-krewetka': 'shrimp', 's14-aksolotl': 'lizard', 's14-atakama': 'cactus', 's14-wostok': 'drill', 's14-lodowce-kot': 'cat',
  's14-pingwin-lista': 'penguin', 's14-baarle': 'flag', 's14-wieza-rosnie': 'tower',
  // paczka 15 (2026-12-31)
  'mat15-damast': 'sword', 'mat15-porcelana': 'cup', 'mat15-nylon': 'stocking', 'mat15-nadprzewodnik': 'magnet', 'mat15-ferrofluid': 'flask',
  'mat15-neodym': 'magnet', 'mat15-hel': 'balloon', 'mat15-inwar': 'clock', 'mat15-azbest': 'house', 'mat15-korek': 'tree',
  'mat15-zloto-kostka': 'goldring', 'mat15-zielen-arsen': 'leaf', 'mat15-benzyna-olow': 'car', 'mat15-pet-bakteria': 'bacteria',
  't15-lamarr': 'star', 't15-knight': 'shopbag', 't15-morris': 'bug',
  't15-tetris': 'gamepad', 't15-qwerty': 'keyboard', 't15-ctrl-alt-del': 'keyboard', 't15-faks': 'notebook',
  't15-lopata': 'spade', 't15-ruch-37': 'billiard', 't15-auto-1900': 'car', 't15-gps-dla-ludzi': 'satellite', 't15-kopiuj': 'floppy',
  // paczka 16 (2026-12-31)
  'z16-telefon-wc': 'phone', 'z16-samotnosc': 'people', 'z16-dziasla': 'tooth', 'z16-kreatyna': 'dumbbell', 'z16-oliwa': 'bottle',
  'z16-wedliny': 'burger', 'z16-cbti': 'bed', 'z16-kawa': 'coffee', 'z16-kuchenka': 'match', 'z16-omega': 'fish',
  'z16-multiwitamina': 'pill', 'z16-natura-120': 'tree', 'z16-nocna-zmiana': 'moon', 'z16-podloga': 'leg', 'z16-piec-porcji': 'grapefruit',
  'z16-razowiec': 'bread', 'z16-sniadanie': 'egg', 'z16-detoks': 'liver', 'z16-plecy': 'chair', 'z16-miod': 'bee',
  'l16-rosliny': 'leaf', 'l16-automat': 'coin', 'l16-karta': 'wallet', 'l16-ryz': 'spoon', 'l16-etylen': 'banana',
  'l16-stopien': 'thermo', 'l16-szary': 'phone', 'l16-palac': 'house', 'l16-kurczak': 'bacteria', 'l16-kotwica': 'cart',
  'mat16-fosfor': 'match', 't16-ada': 'notebook', 't16-glos': 'phone', 't16-y2k': 'calendar',
  // paczka 17 (2026-12-31)
  'c17-tan': 'brain', 'c17-sullivan': 'bolt', 'c17-price': 'calendar', 'c17-capgras': 'people', 'c17-obca-reka': 'glove',
  'c17-niebieski': 'bottle', 'c17-poon-lim': 'lifebuoy', 'c17-twarz-nowa': 'mirror', 'c17-desilva': 'dna', 'c17-radowe': 'clock',
  'c17-zelazne-pluco': 'lungs', 'c17-cotard': 'skull', 'c17-peek': 'book', 'c17-akcent': 'radio', 'c17-przebudzenia': 'sleep',
  'm17-daltonizm': 'eye', 'm17-raynaud': 'glove', 'm17-pelagra': 'corn', 'm17-beriberi': 'bird', 'm17-jad-captopril': 'snake',
  'm17-lit': 'battery', 'm17-viagra': 'pill', 'm17-botoks': 'syringe', 'm17-trad': 'bacteria', 'm17-luszczyca': 'soap',
  'p17-ferrytyna': 'blood', 'p17-upadki': 'stairs', 'p17-splatanie': 'sadface', 'p17-omdlenie': 'heart', 'p17-zgaga': 'stomach',
  'p17-hipotermia': 'icecube', 'p17-rak-jadra': 'tap', 'p17-wybity-zab': 'tooth', 'p17-wstrzasnienie': 'brain',
  // paczka 18 (2026-12-31)
  's18-wyspa-smieci': 'turtle', 's18-nyos': 'cow', 's18-heimaey': 'volcano', 's18-wieliczka': 'salt', 's18-nasiona': 'acorn',
  's18-eratostenes': 'sun', 's18-centralia': 'house', 's18-meduza': 'jelly', 's18-slon-rak': 'elephant', 's18-aral': 'ship',
  's18-wikingowie': 'tree', 's18-antykithira': 'gear', 's18-golec': 'mole', 'k18-ligo': 'wave', 'k18-gaia': 'galaxy',
  'k18-polacy': 'astronaut', 'k18-pluton': 'planet_gray', 'k18-czelabinsk': 'asteroid', 'k18-betelgeza': 'star', 'k18-ciemna-materia': 'blackhole',
  'k18-lajka': 'dog', 'p18-cukrzyca-dziecko': 'tap', 'p18-dziurawiec': 'flask', 'p18-muchomor': 'mushroom', 'p18-na-plecach': 'baby',
  'p18-piers': 'mirror', 'p18-tarczyca': 'thermo', 'p18-telefon-ratunek': 'phone', 'm18-weigl': 'bug', 'm18-religa': 'heart',
  'm18-soczewki': 'eye', 'm18-ilizarow': 'bone', 'm18-koprowski': 'spoon',
  // paczka 7 (2026-12-30)
  'z7-schody': 'stairs', 'z7-blonnik': 'bread', 'z7-regularny-sen': 'alarmclock', 'z7-sol-potas': 'salt', 
  'm7-ors': 'bottle', 'm7-lista': 'checklist', 'm7-forssmann': 'heart', 'mat7-miedz': 'handle', 'mat7-goretex': 'jacket',
  'mat7-sztylet': 'dagger', 'mat7-wd40': 'spray', 'k7-dart': 'asteroid', 'k7-parker': 'sun', 'k7-ingenuity': 'helicopter',
  'k7-zloto': 'goldring', 's7-rybitwa': 'bird', 's7-rekin': 'shark', 's7-pando': 'tree', 's7-chmura': 'cloud',
  'l7-notatki': 'notebook', 'l7-ryz': 'phone', 'l7-opony': 'tire', 'l7-zmywarka': 'plate', 't7-kawa': 'coffee',
  't7-ariane': 'rocket', 't7-mikrofala': 'microwave', 't7-lawa': 'lavalamp',
};

// Dla nowych ciekawostek bez wpisu wyżej: pierwsze pasujące słowo (rdzeń) z tematu i zajawki.
const KEYWORDS: [RegExp, string][] = [
  [/\bsn(u|em|ie)?\b|\bsen\b|śpi|drzem/i, 'sleep'], [/sypial|łóżk/i, 'bed'], [/mózg|pamię|nauk/i, 'brain'],
  [/serc/i, 'heart'], [/kaw|kofein|herbat/i, 'coffee'], [/płuc|oddech/i, 'lungs'], [/kość|kości|szkielet/i, 'bone'],
  [/bakteri|mikrob/i, 'bacteria'], [/wirus|ospa|gryp/i, 'virus'], [/szczepion|zastrzyk|insulin/i, 'syringe'],
  [/gen(y|ów|om)|dna/i, 'dna'], [/lek|tablet|placebo/i, 'pill'], [/słońc|witamin.*d|światł/i, 'sun'],
  [/księżyc/i, 'moon'], [/gwiazd/i, 'star'], [/mars|planet/i, 'planet_red'], [/rakiet|lot w kosmos/i, 'rocket'],
  [/satelit|orbit/i, 'satellite'], [/czarn.*dziur/i, 'blackhole'], [/ocean|morz|wod/i, 'wave'],
  [/drzew|las/i, 'tree'], [/grzyb/i, 'mushroom'], [/deszcz|chmur/i, 'raincloud'], [/śnieg|lód|zim/i, 'snowflake'],
  [/telefon|smartfon|ekran/i, 'phone'], [/bater|akumul/i, 'battery'], [/chip|procesor|tranzystor/i, 'chip'],
  [/internet|wi-?fi|sieć/i, 'wifi'], [/komputer|stron/i, 'monitor'], [/nawyk|dni\b|kalendarz/i, 'calendar'],
  [/czas|godzin|minut|zegar/i, 'clock'], [/spacer|chodz|krok/i, 'sneaker'], [/ruch|ćwicz|trening|mięś/i, 'dumbbell'],
  [/cukier|napój|słodk/i, 'bottle'], [/pomysł|kreatyw/i, 'bulb'], [/ludzi|przyjaci|relac/i, 'people'],
];

const BY_CAT: Record<FactCat, string> = {
  zdrowie: 'heart', medycyna: 'pill', przypadki: 'bone', wazne: 'checklist', materialy: 'diamond', kosmos: 'star', swiat: 'tree', lifehacki: 'bulb', tech: 'chip',
};

export function artKeyFor(f: Pick<Fact, 'id' | 'cat' | 'topic' | 'teaser'>): string {
  const byId = ART_BY_FACT[f.id];
  if (byId && FACT_ART[byId]) return byId;
  const pl = PL_BY_ID.get(f.id) ?? f;
  const text = `${pl.topic} ${pl.teaser}`;
  for (const [re, k] of KEYWORDS) if (re.test(text) && FACT_ART[k]) return k;
  return BY_CAT[f.cat] ?? 'bulb';
}

/** Motyw strony „Twój rok” dla kategorii, na którą poszło najwięcej; bez dopasowania koszyk. */
const SPEND_ART: [RegExp, string][] = [
  [/transport|motoryz/i, 'car'], [/jedzeni/i, 'burger'], [/opłat|rachun/i, 'house'], [/paliw|tankow/i, 'pump'], [/słodk|słodycz|lod/i, 'candy'], [/kaw|herbat/i, 'coffee'], [/piecz/i, 'bread'], [/napoj|alkohol|woda/i, 'bottle'],
  [/auto|samoch|opon/i, 'tire'], [/dom|mieszk|najem|czynsz|remont|meble/i, 'house'], [/zdrow|lek|aptek/i, 'pill'], [/kosmet|higien|chemi/i, 'soap'],
  [/(^|[^n])sport|siłow/i, 'dumbbell'], [/elektron|telefon|abonam/i, 'phone'], [/ubran|buty|odzież/i, 'sneaker'], [/podróż|wakac/i, 'globe'], [/dzieci|rodzin|prezent/i, 'people'],
];
/** Buźka do podsumowania humoru: wesoła, neutralna przy remisie (40–60% dobrych), smutna, gdy gorszych dni było więcej. */
export function moodArt(good: number, bad: number): string {
  const p = good + bad ? good / (good + bad) : 0.5;
  return p >= 0.6 ? 'smile' : p >= 0.4 ? 'neutralface' : 'sadface';
}

export const spendArtKey = (label: string): string => SPEND_ART.find(([re]) => re.test(label))?.[1] ?? 'cart';
/** Motyw po nazwie. */
export const artByKey = (key: string): ArtSprite => FACT_ART[key] ?? FACT_ART.bulb;

export function artFor(f: Pick<Fact, 'id' | 'cat' | 'topic' | 'teaser'>): ArtSprite {
  return FACT_ART[artKeyFor(f)];
}
