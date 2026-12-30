// Wykresy do ciekawostek (2026-12-15, user: „żeby nie był sam tekst, tylko wykresy też, wizualizacje”).
// Osobno od treści (jak ikony w factArt.ts): id ciekawostki → jeden wykres, rysowany przez
// components/daily/FactViz.tsx po akapicie `at` (domyślnie po drugim). Typy:
//   • bars   — porównanie wielkości (`hi` = wyróżniony słupek w kolorze ikony; `log` dla rzędów wielkości),
//   • waffle — kratka 10×10: jaki procent całości (1–99),
//   • line   — oś czasu, 2–5 dat (`hi` domyślnie ostatnia).
// Liczby muszą zgadzać się z treścią ciekawostki — wykres tylko pokazuje to, co jest w tekście.
export type FactViz = { at?: number; title: string } & (
  | { k: 'bars'; items: { l: string; v: number; t: string }[]; hi?: number; log?: boolean }
  | { k: 'waffle'; v: number; l: string; t?: string; rest?: string }
  | { k: 'line'; items: { y: string; l: string }[]; hi?: number }
);

/** Liczby na wykresach nie mają wpisu w słowniku, więc zapis zmieniamy tutaj: „8,4” → „8.4”, „70 900” → „70,900”. */
export const numEn = (t: string) =>
  /\p{L}{3}/u.test(t) ? t : t.replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s(?=\d{3}(?!\d))/g, '$1,');

/** Długość słupka w % (log: rzędy wielkości liczone od 1). */
export function barPct(viz: FactViz, i: number): number {
  if (viz.k !== 'bars') return 0;
  const max = Math.max(...viz.items.map((x) => x.v));
  const v = viz.items[i].v;
  if (!viz.log) return (v / max) * 100;
  const min = Math.min(...viz.items.map((x) => x.v));
  const lo = Math.log10(min) - 0.5;
  return ((Math.log10(v) - lo) / (Math.log10(max) - lo)) * 100;
}

const b = (title: string, items: [string, number, string][], o: { hi?: number; log?: boolean; at?: number } = {}): FactViz =>
  ({ k: 'bars', title, items: items.map(([l, v, t]) => ({ l, v, t })), ...o });
const w = (title: string, v: number, l: string, o: { t?: string; rest?: string; at?: number } = {}): FactViz =>
  ({ k: 'waffle', title, v, l, ...o });
const ln = (title: string, items: [string, string][], o: { hi?: number; at?: number } = {}): FactViz =>
  ({ k: 'line', title, items: items.map(([y, l]) => ({ y, l })), ...o });

export const VIZ_BY_FACT: Record<string, FactViz> = {
  // ── zdrowie ──
  'z-sen-pamiec': b('Zapamiętane nowe obrazy', [['Po nocy bez snu', 60, '~60%'], ['Po przespanej nocy', 100, '100%']], { hi: 0 }),
  'z-siedzenie': b('Ruch, który równoważy 8 h siedzenia', [['Potrzebny ruch dziennie', 75, '60–75 min'], ['Typowe zalecenie WHO (dziennie)', 21, '~21 min']]),
  'z-swiatlo-rano': b('Jasność w luksach', [['Pełne słońce', 100000, '100 000'], ['Pochmurny dzień', 10000, '1 000–10 000'], ['Biuro', 500, '300–500']], { hi: 1, log: true }),
  'z-kofeina': b('Kofeina we krwi po kawie o 15:00', [['15:00', 100, '100%'], ['20:00', 50, '~50%'], ['01:00', 25, '~25%']], { hi: 2 }),
  'z-sila-chwytu': b('Ryzyko na każde 5 kg słabszego chwytu', [['Zgon z dowolnej przyczyny', 16, '+16%'], ['Zgon z przyczyn sercowych', 17, '+17%']]),
  'z-oddech': ln('Cykliczne westchnienie', [['1', 'wdech nosem'], ['2', 'krótki dowdech'], ['3', 'długi wydech ustami']], { hi: 2 }),
  'z-cukier': b('Cukier (g)', [['Butelka coli 0,5 l', 53, '~53 g'], ['Limit WHO na dzień', 50, '50 g'], ['Zalecenie WHO na dzień', 25, '~25 g']]),
  'z2-ekran-sen': b('Melatonina wieczorem', [['Po czytaniu z tabletu', 45, '~55% mniej'], ['Po papierowej książce', 100, 'normalnie']]),
  'z2-spacer-po-jedzeniu': ln('Po posiłku', [['0′', 'jedzenie'], ['≤ 60′', '2–5 min spaceru'], ['60–90′', 'cukier najwyżej']], { hi: 1 }),
  'z2-ruch-depresja': b('Zmniejszenie objawów depresji', [['Ruch', 1.5, '~1,5×'], ['Terapia rozmową lub leki', 1, '1×']]),
  'z2-relacje': b('Szansa przeżycia w okresie badania', [['Silne więzi społeczne', 150, '+50%'], ['Słabe więzi', 100, 'punkt odniesienia']]),
  'z2-orzechy': b('Ryzyko chorób serca', [['Garść orzechów dziennie', 78, '−22%'], ['Bez orzechów', 100, '100%']]),
  'z2-witamina-d': w('Miesiące bez witaminy D ze słońca', 50, 'roku (październik–marzec) słońce w Polsce prawie nie daje UVB', { t: '6 z 12', rest: 'kwiecień–wrzesień' }),
  'z2-jetlag-spoleczny': w('Ma weekendowy jet lag', 70, 'badanych śpi w weekend przesunięty co najmniej o godzinę', { rest: 'bez przesunięcia' }),
  'z3-krotkie-zrywy': b('Ryzyko zgonu', [['3 minutowe zrywy dziennie', 61, '−38–40%'], ['Bez zrywów', 100, '100%']]),
  'z3-zimny-prysznic': b('Dni nieobecności w pracy', [['Zimna końcówka prysznica', 71, '−29%'], ['Zwykły prysznic', 100, '100%']]),
  'z4-krotkowzrocznosc': w('Krótkowzroczni maturzyści', 85, 'w miastach Azji Wschodniej (80–90%)', { t: '80–90%' }),
  'z4-woda': b('Zapotrzebowanie na wodę (l/dobę)', [['Najmniejsze zmierzone', 1, '~1 l'], ['Mit 8 szklanek', 2, '2 l'], ['Największe zmierzone', 6, '6+ l']], { hi: 2 }),
  'z4-tempo-chodu': b('Ryzyko zgonu', [['Tempo szybsze o 0,1 m/s', 88, '−12%'], ['Punkt odniesienia', 100, '100%']]),
  // ── medycyna ──
  'm-ospa': ln('Koniec ospy', [['1796', 'Jenner i ospa krowia'], ['1967', 'start programu WHO'], ['1977', 'ostatni przypadek'], ['1980', 'ospy już nie ma']]),
  'm-mrna': ln('Szczepionka w rekordowym czasie', [['11.01.2020', 'kod wirusa w sieci'], ['13.01.2020', 'projekt szczepionki'], ['12.2020', 'pierwsze szczepienia']]),
  'm-crispr': b('Pacjenci z anemią sierpowatą bez kryzysów', [['Po terapii CRISPR', 29, '29 z 31'], ['Wszyscy w badaniu', 31, '31']]),
  'm-placebo': w('Poprawa po jawnym placebo', 59, 'osób czuło poprawę, choć wiedziało, że w tabletce nie ma leku'),
  'm-opornosc': b('Zgony bezpośrednio z opornych bakterii (2019)', [['Oporne bakterie', 1.27, '1,27 mln'], ['Malaria', 0.64, '~0,64 mln'], ['HIV/AIDS', 0.86, '~0,86 mln']]),
  'm-rtg': ln('Promienie X', [['XI 1895', 'odkrycie'], ['XII 1895', 'zdjęcie dłoni z obrączką'], ['1896', 'pierwsze szpitale'], ['1901', 'Nobel']], { hi: 1 }),
  'm-serce': b('Przepływ krwi (litry na minutę)', [['Wysiłek', 22, '20–25'], ['Spoczynek', 5, '~5']], { hi: 1 }),
  'm-insulina': ln('Insulina', [['1921', 'odkrycie w Toronto'], ['1922', 'pierwszy pacjent'], ['1923', 'patent za 1 dolara'], ['1982', 'insulina z bakterii']], { hi: 2 }),
  'm2-narkoza': ln('Narkoza', [['1846', 'eter w Bostonie'], ['1847', 'chloroform'], ['dziś', 'rutyna w szpitalu']], { hi: 0 }),
  'm2-semmelweis': b('Śmiertelność matek w klinice (1847)', [['Przed myciem rąk', 10, '~10%'], ['Po wprowadzeniu chloru', 1.5, '~1–2%']]),
  'm2-genom': b('Koszt odczytania genomu', [['Projekt poznania genomu (2003)', 2700000000, '2,7 mld $'], ['Dziś', 500, 'kilkaset $']], { hi: 1, log: true }),
  'm2-polio': ln('Polio', [['1955', 'zastrzyk Salka'], ['1961', 'doustna Sabina'], ['1988', 'start akcji WHO'], ['dziś', '2 kraje z dzikim wirusem']], { hi: 0 }),
  'm2-sluch': b('Bezpieczny czas słuchania', [['85 dB (ruchliwa ulica)', 480, '8 h'], ['91 dB', 120, '2 h'], ['100 dB (koncert)', 15, '15 min']], { hi: 2 }),
  'm2-mikrobiom': b('Liczba komórek w ciele (bln)', [['Bakterie', 38, '~38 bln'], ['Komórki człowieka', 30, '~30 bln']]),
  'm2-przeszczep-serca': ln('Przeszczep serca', [['1967', 'Barnard, Kapsztad'], ['1985', 'Religa, Zabrze'], ['dziś', 'ok. 12 lat z nowym sercem']], { hi: 1 }),
  'm3-pijawki': ln('Po przyszyciu palca', [['dzień 0', 'tętnice zszyte'], ['pijawka', 'odciąga 5–15 ml'], ['kilka dni', 'żyły odrastają']], { hi: 1 }),
  'm3-defibrylator': b('Szansa przeżycia zatrzymania krążenia', [['AED w 3–5 minut', 60, '50–70%'], ['Spadek na każdą minutę bez pomocy', 8.5, '−7–10%']]),
  'm4-aspiryna': ln('Od wierzby do tabletki', [['1550 p.n.e.', 'kora wierzby w papirusie'], ['1897', 'aspiryna Bayera'], ['1971', 'odkrycie, jak działa']], { hi: 1 }),
  'm4-grupy-krwi': w('Najczęstsza grupa w Polsce', 32, 'osób ma A Rh+', { rest: 'pozostałe grupy' }),
  'm4-penicylina-melon': b('Wydajność penicyliny', [['Pleśń z melona z Peorii', 1000, '~1000×'], ['Szczep Fleminga', 1, '1×']], { log: true }),
  // ── materiały ──
  'mat-beton-rzymski': b('Wiek budowli z betonu', [['Panteon (bez zbrojenia)', 1900, '~1900 lat'], ['Typowy beton zbrojony', 100, '50–100 lat']]),
  'mat-aerozel': w('Aerożel to powietrze', 99.8, 'objętości bloku aerożelu zajmuje powietrze', { t: '99,8%', rest: 'krzemionka' }),
  'mat-szklo-tel': ln('Szkło hartowane chemicznie', [['lata 60.', 'projekt Chemcor'], ['2007', 'w telefonach'], ['dziś', 'prawie każdy smartfon']], { hi: 1 }),
  'mat-pajeczyna': b('Energia pochłaniana do zerwania', [['Nić C. darwini', 350, '~350 MJ/m³'], ['Inne pajęczyny', 170, '~170'], ['Kevlar', 35, '~35']]),
  'mat-nitinol': b('Odkształcenie, z którego materiał wraca', [['Nitinol', 8, '~8%'], ['Stal', 0.5, '~0,5%']]),
  'mat-krzem': w('Czystość krzemu do chipów', 99, 'na miliard atomów najwyżej jeden obcy', { t: '99,9999999%' }),
  'mat-tytan': b('Gęstość (g/cm³)', [['Tytan', 4.5, '4,5'], ['Stal', 7.9, '7,9']]),
  'mat-diament': b('Przewodzenie ciepła (W/mK)', [['Diament', 2000, '~2 000'], ['Miedź', 400, '~400'], ['Aluminium', 237, '~237']]),
  'mat2-szklo-nie-plynie': b('Czas (lata, skala log)', [['Widoczne płynięcie szkła', 1e32, '10³²'], ['Wiek wszechświata', 1.38e10, '1,4 × 10¹⁰']], { log: true }),
  'mat2-teflon': b('Współczynnik tarcia', [['Teflon', 0.05, '~0,05'], ['Stal po stali', 0.6, '~0,6'], ['Guma po asfalcie', 0.8, '~0,8']]),
  'mat2-rzepy': ln('Rzepy', [['1941', 'spacer w Alpach'], ['1955', 'patent Velcro'], ['1969', 'skafandry Apollo']], { hi: 1 }),
  'mat2-nierdzewna': b('Grubość warstwy ochronnej', [['Tlenek chromu', 3, '1–3 nm'], ['Ludzki włos (dla skali)', 70000, '~70 000 nm']], { log: true }),
  'mat2-perowskity': b('Sprawność ogniw', [['Tandem perowskit + krzem', 34, '~34%'], ['Perowskit dziś', 26, '>26%'], ['Perowskit 2009', 3.8, '3,8%']], { hi: 1 }),
  'mat2-wulkanizacja': ln('Guma', [['1839', 'kauczuk na piecu'], ['1844', 'patent'], ['1860', 'śmierć Goodyeara'], ['1898', 'firma jego imienia']], { hi: 0 }),
  'mat2-najczarniejsze': b('Odbite światło', [['Vantablack', 0.035, '0,035%'], ['Czarna farba', 5, '~5%'], ['Asfalt', 7, '~7%']], { log: true }),
  'mat3-szyby-auta': b('Wytrzymałość szkła', [['Hartowane (boczne)', 4.5, '4–5×'], ['Zwykłe', 1, '1×']]),
  'mat3-superglue': ln('Superglue', [['1942', 'odrzucony'], ['1951', 'drugie podejście'], ['1958', 'w sklepach'], ['1998', 'klej do ran']], { hi: 3 }),
  'mat4-papier': w('Odzysk papieru w Europie', 70, 'papieru wraca do obiegu — każde włókno najwyżej 5–7 razy', { rest: 'nie wraca' }),
  'mat4-gal': b('Temperatura topnienia (°C)', [['Gal', 29.8, '29,8'], ['Ciało człowieka', 37, '~37']]),
  'mat4-cement': w('Udział cementu w emisjach', 8, 'światowych emisji CO₂ pochodzi z produkcji cementu', { rest: 'reszta emisji' }),
  // ── kosmos ──
  'k-voyager': b('Odległość od Ziemi (mld km)', [['Voyager 1 (koniec 2026)', 25.9, '~25,9'], ['Pluton', 5.9, '~5,9'], ['Neptun', 4.5, '~4,5']]),
  'k-neutronowa': b('Masa łyżeczki (mld ton)', [['Gwiazda neutronowa', 2.5, '2–3'], ['Cała ludzkość', 0.5, '~0,5']]),
  'k-mars': b('Długość doby', [['Mars', 24.67, '24 h 40 min'], ['Ziemia', 24, '24 h']]),
  'k-jwst': b('Średnica lustra (m)', [['Webb', 6.5, '6,5'], ['Hubble', 2.4, '2,4']]),
  'k-gwiazdy-w-nas': w('Wodór w ciele', 62, 'atomów w ludzkim ciele to wodór z Wielkiego Wybuchu', { rest: 'tlen, węgiel, azot i reszta' }),
  'k-slady-ksiezyc': ln('Na Księżycu', [['1969', 'Apollo 11'], ['1972', 'Apollo 17'], ['2011', 'LRO widzi ślady']], { hi: 2 }),
  'k2-olympus': b('Wysokość (km)', [['Olympus Mons', 22, '~22'], ['Mount Everest', 8.8, '8,8'], ['Rysy', 2.5, '2,5']]),
  'k2-czarna-dziura': b('Masa (mln Słońc)', [['M87*', 6500, '6 500'], ['Sagittarius A*', 4, '4']], { log: true }),
  'k2-smieci': b('Śmieci na orbicie', [['1 mm – 1 cm', 130000000, '~130 mln'], ['1–10 cm', 1000000, '~1 mln'], ['> 10 cm', 36500, '~36 500']], { hi: 2, log: true }),
  'k2-merkury': b('Na Merkurym (dni ziemskie)', [['Od wschodu do wschodu', 176, '176'], ['Obrót wokół osi', 59, '59'], ['Rok', 88, '88']]),
  'k2-lod-ksiezyc': b('Temperatura (°C poniżej zera)', [['Zacienione kratery', 240, '−240'], ['Antarktyda, rekord', 89, '−89']]),
  'k2-predkosc': b('Prędkość (km/s)', [['Słońce wokół Galaktyki', 230, '~230'], ['Ziemia wokół Słońca', 30, '~30'], ['Najszybsza rakieta z ludźmi', 11, '~11']], { hi: 1 }),
  'k3-iss-grawitacja': w('Grawitacja na ISS', 89, 'ziemskiej grawitacji działa na wysokości 400 km', { rest: 'ubytek przez odległość' }),
  'k3-mini-ksiezyc': b('Czas przy Ziemi (dni)', [['2024 PT5', 57, '57'], ['Pełne okrążenie Księżyca', 27, '27']]),
  'k4-wenus': b('Na Wenus (dni ziemskie)', [['Obrót wokół osi', 243, '243'], ['Rok', 225, '225']]),
  'k4-ksiezyc-oddala': b('Oddalanie się Księżyca', [['Rocznie', 3.8, '3,8 cm'], ['Paznokcie rosną rocznie', 3.5, '~3,5 cm']]),
  'k4-saturn': b('Gęstość (g/cm³)', [['Saturn', 0.69, '0,69'], ['Woda', 1, '1,00'], ['Ziemia', 5.5, '5,5']]),
  // ── świat ──
  's4-banan': b('Dawka promieniowania (µSv)', [['Banan', 0.1, '~0,1'], ['Lot Warszawa–Nowy Jork', 45, '40–50'], ['Roczna dawka naturalna', 2400, '~2 400'], ['Tomografia klatki', 7000, '~7 000']], { log: true }),
  's4-pioruny': ln('Od błysku do grzmotu', [['3 s', '1 km'], ['6 s', '2 km'], ['9 s', '3 km']], { hi: 0 }),
  's4-pszczoly': ln('Taniec wywijany', [['kąt', 'kierunek wobec Słońca'], ['czas', 'odległość'], ['zapach', 'rodzaj kwiatu']]),
  // ── lifehacki ──
  'l4-sen-glod': b('Dodatkowe kalorie dziennie', [['Po krótkim śnie', 385, '+385 kcal'], ['Dla skali: batonik', 250, '~250 kcal']]),
  'l4-prysznic': ln('Wieczór przed snem', [['−2 h', 'ciepły prysznic'], ['−1 h', 'ciało oddaje ciepło'], ['0', 'łatwiej zasnąć']]),
  'l4-chleb': b('Czerstwienie chleba', [['Lodówka (4 °C)', 100, 'najszybciej'], ['Blat (20 °C)', 50, 'wolniej'], ['Zamrażarka (−18 °C)', 3, 'prawie stoi']]),
  // ── tech ──
  't4-bluetooth': ln('Bluetooth', [['X w.', 'król Harald'], ['1997', 'robocza nazwa'], ['1999', 'pierwsza wersja']]),
  't4-bug': ln('Bug', [['1878', 'Edison pisze o „bugach”'], ['1947', 'ćma w Harvard Mark II']]),
  't4-hasla': b('Możliwe kombinacje (skala log)', [['4 losowe słowa', 3.6e15, '3,6 biliarda'], ['8 małych liter', 2e11, '~200 mld']], { log: true }),
  // ── świat (2) ──
  's-tlen-ocean': w('Skąd tlen', 50, 'tlenu na Ziemi wytwarza fitoplankton w oceanie', { t: '~50%', rest: 'lasy i reszta lądu' }),
  's-drzewa': b('Drzewa na Ziemi', [['Dziś', 3.04, '~3 bln'], ['Przed rolnictwem', 5.6, '~5,6 bln']]),
  's-grzyby': b('Powierzchnia (km²)', [['Jedna opieńka w Oregonie', 9.6, '~9,6'], ['1 300 boisk piłkarskich', 9.3, '~9,3']]),
  's-sahara': b('Pył z Sahary rocznie (mln ton)', [['Spada na Amazonię', 28, '~28'], ['Opuszcza Saharę', 182, '~182']]),
  's-mrowki': b('Biomasa (mln ton węgla)', [['Mrówki', 12, '~12'], ['Ludzie', 60, '~60']]),
  's-petrichor': ln('Zapach deszczu', [['1964', 'nazwa petrichor'], ['2015', 'MIT: krople jak bąbelki']], { hi: 1 }),
  's-doba': b('Długość doby (h)', [['1,4 mld lat temu', 18.68, '18 h 41 min'], ['Dziś', 24, '24 h']], { hi: 0 }),
  's2-pletwal': b('Tętno płetwala (uderzenia/min)', [['Nurkowanie', 2, '~2'], ['Wynurzenie', 37, '~37'], ['Człowiek w spoczynku', 70, '~70']]),
  's2-osmiornica': w('Neurony ośmiornicy', 67, 'neuronów jest w ramionach, nie w mózgu', { t: '~2/3', rest: 'mózg' }),
  's2-niesporczaki': b('Dawka śmiertelna promieniowania (Gy)', [['Niesporczak', 5000, '~5 000'], ['Człowiek', 5, '~5']], { log: true }),
  's2-dno-oceanu': w('Zmapowane dno oceanów', 26, 'dna oceanów zmapowano dokładnie sonarem', { t: '~26%', rest: 'tylko z satelity' }),
  's2-bursztyn': w('Złoża bursztynu', 90, 'światowych złóż leży w rejonie Bałtyku', { t: '~90%', rest: 'reszta świata' }),
  's2-platek-sniegu': ln('Płatek śniegu', [['1885', 'pierwsze zdjęcie'], ['−15 °C', 'najładniejsze gwiazdki'], ['5 000+', 'zdjęć Bentleya']], { hi: 0 }),
  's3-drzewa-chlodza': b('Chłodniej w cieniu drzew o (°C)', [['Powierzchnia chodnika', 25, '11–25'], ['Powietrze w okolicy', 5, '1–5']]),
  's3-wegorz': b('Młode węgorze docierające do Europy', [['Dziś', 8, '<10%'], ['Lata 80.', 100, '100%']]),
  // ── lifehacki (2) ──
  'l-2min': ln('Reguła dwóch minut', [['< 2 min', 'zrób od razu'], ['> 2 min', 'zapisz z terminem']], { hi: 0 }),
  'l-chlodzenie': b('Schłodzenie puszki', [['Lód + woda + sól', 5, '~5 min'], ['Zamrażarka', 30, '~30 min']]),
  'l-bateria': b('Liczba cykli ładowania', [['Do ~85–90% (4,10 V)', 2, '~2×'], ['Do 100% (4,20 V)', 1, '1×']]),
  'l-cebula': ln('Cebula bez łez', [['15 min', 'do lodówki'], ['ostry nóż', 'mniej soku'], ['korzeń', 'na sam koniec']], { hi: 0 }),
  'l-powtorki': b('Ile zostaje w pamięci', [['Po 20 minutach', 58, '~58%'], ['Po godzinie', 44, '~44%'], ['Po dobie', 34, '~34%']], { hi: 1 }),
  'l-telefon-obok': b('Wynik w testach pamięci', [['Telefon w innym pokoju', 3, 'najlepszy'], ['W kieszeni', 2, 'średni'], ['Na biurku', 1, 'najgorszy']], { hi: 2 }),
  'l2-jesli-to': b('Wielkość efektu (d Cohena)', [['Plan „jeśli–to”', 0.65, '0,65'], ['Próg dużego efektu', 0.8, '0,8'], ['Próg średniego', 0.5, '0,5']]),
  'l2-spacer-kreatywnosc': b('Kreatywne pomysły', [['Podczas marszu', 160, '+60%'], ['Na siedząco', 100, '100%']]),
  'l2-temperatura-sypialni': b('Temperatura (°C)', [['Sypialnia — zalecana', 17.5, '16–19'], ['Typowy pokój zimą', 22, '~21–23']]),
  'l2-66-dni': b('Dni do automatycznego nawyku', [['Najszybciej', 18, '18'], ['Mediana', 66, '66'], ['Najdłużej', 254, '254']], { hi: 1 }),
  'l2-drzemka-kawowa': ln('Drzemka kawowa', [['0′', 'kawa'], ['0–15′', 'drzemka'], ['20′', 'kofeina działa']], { hi: 2 }),
  'l2-lodowka': ln('Temperatury w kuchni', [['−18 °C', 'zamrażarka'], ['≤ 4 °C', 'lodówka'], ['4–60 °C', 'bakterie ×2 co 20 min']], { hi: 1 }),
  'l2-pranie-30': w('Gdzie idzie prąd pralki', 90, 'energii zużywa grzanie wody', { rest: 'silnik i pompa' }),
  'l3-lista-przed-snem': ln('Przed snem', [['5 min', 'lista na jutro'], ['zgaś', 'światło'], ['−9 min', 'szybsze zasypianie']], { hi: 2 }),
  'l3-przelaczanie': w('Koszt przełączania', 40, 'czasu pracy może zjadać częste skakanie między zadaniami', { t: 'do 40%', rest: 'praca' }),
  // ── tech (2) ──
  't-tranzystory': b('Tranzystory w chipie (skala log)', [['Nvidia Blackwell (2024)', 2.08e11, '208 mld'], ['Intel 4004 (1971)', 2300, '2 300']], { log: true }),
  't-nanometry': b('Proces „3 nm” — naprawdę (nm)', [['Rozstaw bramek', 48, '~48'], ['Rozstaw ścieżek metalu', 23, '~23'], ['Nazwa', 3, '3']]),
  't-gps': b('Zegary satelity GPS na dobę (µs)', [['Przyspieszenie (grawitacja)', 45, '+45'], ['Spowolnienie (prędkość)', 7, '−7'], ['Razem', 38, '+38']], { hi: 2 }),
  't-sms': ln('SMS', [['1985', 'limit 160 znaków'], ['1992', '„Merry Christmas”'], ['2021', 'sprzedany jako NFT']], { hi: 1 }),
  't-li-ion': ln('Akumulator Li-ion', [['1980', 'katoda z kobaltu'], ['1985', 'anoda z grafitu'], ['1991', 'Sony sprzedaje'], ['2019', 'Nobel']], { hi: 2 }),
  't-wifi': ln('Wi-Fi z astronomii', [['1970s', 'szukanie czarnych dziur'], ['1992', 'patent CSIRO'], ['dziś', 'w każdym routerze']], { hi: 1 }),
  't-kable': w('Ruch między kontynentami', 99, 'danych płynie kablami po dnie mórz', { t: '~99%', rest: 'satelity' }),
  't-qr': w('Odporność kodu QR', 30, 'kodu może być zniszczone, a nadal się odczyta', { rest: 'musi zostać' }),
  't-centra-danych': b('Prąd rocznie (TWh)', [['Centra danych 2030 (prognoza)', 945, '~945'], ['Centra danych 2024', 415, '~415'], ['Cała Polska', 170, '~170']], { hi: 1 }),
  't2-pierwsza-strona': ln('WWW', [['1989', 'propozycja Bernersa-Lee'], ['1991', 'pierwsza strona'], ['1993', 'za darmo dla świata']], { hi: 1 }),
  't2-malpa': ln('E-mail', [['1971', 'pierwszy mail i @'], ['dziś', '~350 mld maili dziennie']], { hi: 0 }),
  't2-pierwszy-dysk': b('Pojemność (skala log)', [['Karta microSD', 1e12, '1 TB'], ['IBM 350 (1956)', 3.75e6, '3,75 MB']], { hi: 1, log: true }),
  't2-apollo-komputer': b('Pamięć komputera Apollo (KB)', [['Stała (programy)', 72, '~72'], ['RAM', 4, '~4']], { hi: 1 }),
  't2-enigma': ln('Enigma', [['1932', 'Rejewski łamie szyfr'], ['1938', 'pierwsza bomba'], ['VII 1939', 'Pyry: dar dla aliantów'], ['1940', 'Bletchley Park']], { hi: 0 }),
  't2-kod-kreskowy': ln('Kod kreskowy', [['1952', 'patent Woodlanda'], ['1974', 'pierwsze skanowanie'], ['590', 'prefiks Polski']], { hi: 1 }),
  't3-usb-c-chip': b('Maksymalna moc kabla USB-C', [['Z chipem e-marker', 240, '240 W'], ['Bez chipu', 60, '60 W']], { hi: 1 }),
  't3-czestotliwosc-sieci': ln('Zegary w Europie 2018', [['I–II', 'spóźnione o 6 min'], ['III', 'sieć nadrabia czas']], { hi: 0 }),
  // ── paczka 5 ──
  'z5-sauna': b('Ryzyko zgonu', [['Sauna 4–7 razy w tygodniu', 60, '−40%'], ['Raz w tygodniu', 100, '100%']]),
  'z5-kroki': b('Kroki dziennie — gdzie korzyść się wypłaszcza', [['Po 60. roku życia', 7000, '6–8 tys.'], ['Młodsi', 9000, '8–10 tys.'], ['Hasło z reklamy', 10000, '10 tys.']]),
  'm5-wyrostek': w('Wyrostek po antybiotykach', 70, 'leczonych antybiotykami nadal miało wyrostek po 90 dniach', { t: '~7 z 10', rest: 'jednak operacja' }),
  'm5-stetoskop': ln('Stetoskop', [['1816', 'rulon papieru'], ['1819', 'książka Laenneca'], ['1850s', 'na dwoje uszu']], { hi: 0 }),
  'mat5-kevlar': b('Wytrzymałość przy tej samej masie', [['Kevlar', 5, '~5×'], ['Stal', 1, '1×']]),
  'mat5-aluminium': b('Energia na kilogram aluminium', [['Z przetopionej puszki', 5, '~5%'], ['Z rudy', 100, '100%']]),
  'k5-sl9': ln('Shoemaker-Levy 9', [['1992', 'rozpad przy Jowiszu'], ['1993', 'odkrycie'], ['VII 1994', '21 uderzeń']], { hi: 2 }),
  'k5-foton': b('Droga światła (skala log, minuty)', [['Z jądra na powierzchnię', 5.3e10, '10–170 tys. lat'], ['Z powierzchni do Ziemi', 8.3, '8 min 20 s']], { hi: 1, log: true }),
  's5-bambus': b('Wzrost na dobę (cm, skala log)', [['Bambus (rekord)', 91, '91 cm'], ['Ludzki włos', 0.04, '0,04 cm'], ['Paznokieć', 0.01, '0,01 cm']], { log: true }),
  's5-wrony': ln('Eksperyment z maskami', [['2006', 'łapanie w masce'], ['potem', 'łają i nurkują'], ['5+ lat', 'nadal pamiętają']], { hi: 2 }),
  'l5-20-20-20': b('Mrugnięcia na minutę', [['Normalnie', 17, '15–20'], ['Przy ekranie', 7, 'nawet o połowę mniej']], { hi: 1 }),
  'l5-rozmrazanie': b('Rozmrażanie 0,5 kg mięsa', [['Zimna woda', 1, '~1 h'], ['Lodówka', 5, '~5 h']]),
  't5-emoji': b('Liczba emoji', [['Dziś', 3700, '3 700+'], ['1999, NTT Docomo', 176, '176']], { hi: 1 }),
  't5-captcha': ln('reCAPTCHA', [['2000', 'CAPTCHA'], ['2007', 'reCAPTCHA'], ['2009', 'kupuje Google']], { hi: 1 }),
  // ── paczka 6 ──
  'z6-halas': w('Mieszka przy szkodliwym hałasie drogowym', 20, 'mieszkańców UE — co najmniej co piąty', { t: '20%+', rest: 'ciszej' }),
  'z6-herbata': b('Ryzyko raka przełyku', [['700+ ml dziennie, 60 °C i więcej', 190, '+90%'], ['Mniej i chłodniejsza', 100, '100%']]),
  'm6-helicobacter': ln('Helicobacter pylori', [['1982', 'udana hodowla'], ['1984', 'Marshall pije bakterie'], ['2005', 'Nobel']], { hi: 1 }),
  'm6-lustro': b('Mniejszy ból po 4 tygodniach', [['Ćwiczenia z lustrem', 6, '6 z 6'], ['Zasłonięte lustro', 1, '1 z 6']], { hi: 0 }),
  'mat6-nierdzewna': b('Skład stali 18/10 na sztućcach', [['Żelazo i dodatki', 72, '~72%'], ['Chrom', 18, '18%'], ['Nikiel', 10, '10%']], { hi: 1 }),
  'mat6-ruperta': b('Prędkość', [['Pęknięcie w kropli', 1.65, '1,4–1,9 km/s'], ['Pocisk karabinowy', 0.85, '0,7–1 km/s'], ['Dźwięk w powietrzu', 0.34, '0,34 km/s']], { hi: 0 }),
  'k6-plama': b('Szerokość Wielkiej Czerwonej Plamy', [['Koniec XIX w.', 40, '~40 tys. km'], ['1979, Voyager', 23, '~23 tys. km'], ['2017', 16, '~16 tys. km'], ['Średnica Ziemi', 12.7, '12,7 tys. km']], { hi: 2 }),
  'k6-nuta': ln('Śpiewająca czarna dziura', [['2003', 'Chandra widzi fale'], ['10 mln lat', 'jedno drganie'], ['2022', 'NASA: nagranie']], { hi: 1 }),
  's6-piasek': b('Wydobycie rocznie (mld ton)', [['Piasek i żwir', 45, '40–50'], ['Węgiel', 8, '~8']], { hi: 0 }),
  's6-chimborazo': b('Który szczyt jest najwyżej?', [['Mauna Kea, od dna oceanu', 10200, '~10 200 m'], ['Everest, od morza', 8849, '8849 m'], ['Chimborazo, od morza', 6263, '6263 m']], { hi: 0, at: 2 }),
  'l6-nie-plucz': ln('Wieczorne mycie', [['2 min', 'szczotkowanie'], ['potem', 'wypluj pianę'], ['do rana', 'fluor działa']], { hi: 1 }),
  'l6-zakwasy': ln('Po ciężkim treningu', [['~1 h', 'mleczan już zniknął'], ['24–72 h', 'szczyt bólu'], ['kolejne tygodnie', 'ten sam trening boli mniej']], { hi: 1 }),
  't6-2038': ln('Czas uniksowy (32 bity)', [['1.01.1970', 'start licznika'], ['19.01.2038', 'koniec skali'], ['13.12.1901', 'cofnie się tutaj']], { hi: 1 }),
  't6-mysz': ln('Mysz komputerowa', [['1964', 'drewniany prototyp'], ['1968', 'wielki pokaz'], ['1970', 'patent'], ['1972', 'kulka']], { hi: 0 }),
  // ── paczka 7 ──
  'z7-schody': b('Ryzyko zawału, udaru i podobnych chorób', [['Bez schodów', 100, '100%'], ['6–10 wejść dziennie', 84, '−16%'], ['16–20 wejść dziennie', 77, '−23%']], { hi: 2 }),
  'z7-blonnik': b('Błonnik dziennie (g)', [['Najlepszy wynik w badaniach', 29, '25–29 g'], ['Zjada większość ludzi', 20, 'poniżej 20 g']], { hi: 0, at: 2 }),
  'z7-regularny-sen': b('Ryzyko zgonu w okresie badania', [['Najbardziej rozchwiany sen', 100, '100%'], ['Regularny sen', 66, '−20 do −48%']], { hi: 1 }),
  'z7-sol-potas': b('Udary po podmianie soli', [['Zwykła sól', 100, '100%'], ['Sól z potasem', 86, '−14%']], { hi: 1 }),
  'm7-hpv': b('Rak szyjki macicy na 100 tys. kobiet', [['Bez szczepienia', 8.4, '8,4'], ['Szczepione w wieku 14–22 lat', 3.2, '3,2'], ['Szczepione w wieku 12–13 lat', 0.01, '0']], { hi: 2 }),
  'm7-ors': b('Zgony chorych na cholerę', [['Przed: brak kroplówek', 30, '~30%'], ['Po: woda, cukier i sól', 3.6, '3,6%']], { hi: 1 }),
  'm7-lista': b('Po operacjach, przed listą i z listą', [['Powikłania bez listy', 11, '11%'], ['Powikłania z listą', 7, '7%'], ['Zgony bez listy', 1.5, '1,5%'], ['Zgony z listą', 0.8, '0,8%']], { hi: 3 }),
  'm7-forssmann': ln('Od wybryku do Nobla', [['1929', 'cewnik we własnym sercu'], ['lata 40.', 'metoda wraca w USA'], ['1956', 'Nobel dla trójki']], { hi: 0 }),
  'mat7-miedz': b('Jak długo wykrywano koronawirusa (godziny)', [['Plastik', 72, 'do 72 h'], ['Stal nierdzewna', 48, 'do 48–72 h'], ['Miedź', 4, 'do 4 h']], { hi: 2, at: 2 }),
  'mat7-goretex': b('Rozciągnięcie teflonu', [['Delikatnie: pęka', 10, '~10%'], ['Szarpnięcie: działa', 800, '~800%']], { hi: 1 }),
  'mat7-sztylet': b('Nikiel w żelazie', [['Sztylet Tutanchamona', 10.8, '10,8%'], ['Żelazo z dawnych rud', 4, 'do ~4%']], { hi: 0 }),
  'mat7-wd40': ln('Od rakiety do garażu', [['1953', 'udana próba nr 40'], ['potem', 'pociski Atlas'], ['1958', 'puszki w sklepach']], { hi: 0 }),
  'k7-dart': b('Skrócenie okrążenia Dimorphosa (minuty)', [['Wynik', 33, '33 min'], ['Samo uderzenie dałoby', 7, '~7 min'], ['Próg sukcesu NASA', 1.2, '73 s']], { hi: 0, at: 2 }),
  'k7-parker': b('Prędkość (km/s, skala log)', [['Parker Solar Probe', 192, '192'], ['Stacja ISS', 7.7, '7,7'], ['Pocisk karabinowy', 0.9, '~0,9']], { hi: 0, log: true }),
  'k7-ingenuity': b('Loty na Marsie', [['Wykonane', 72, '72'], ['Planowane', 5, '5']], { hi: 0, at: 2 }),
  'k7-zloto': ln('17 sierpnia 2017', [['0 s', 'drżenie przestrzeni'], ['1,7 s', 'błysk gamma'], ['11 godzin', 'widać źródło']], { hi: 1 }),
  's7-rybitwa': b('Kilometry rocznie', [['Rybitwa popielata', 70900, '70 900'], ['Obwód Ziemi', 40075, '40 075'], ['Przeciętny kierowca', 12000, '~12 000']], { hi: 0 }),
  's7-rekin': b('Najdłuższe życie (lata)', [['Rekin polarny', 392, '272–512'], ['Wal grenlandzki', 211, '~200'], ['Żółw Jonathan', 193, '190+'], ['Człowiek', 122, '122']], { hi: 0 }),
  's7-pando': b('Masa (tony)', [['Pando', 6000, '~6000'], ['Sekwoja General Sherman', 1900, '~1900'], ['Płetwal błękitny', 150, '~150']], { hi: 0 }),
  's7-chmura': b('Masa (tony)', [['Mała chmura', 500, '~500'], ['Samolot Airbus A380', 575, 'do 575'], ['Słoń', 5, '~5']], { hi: 0 }),
  'l7-notatki': ln('Co naprawdę wiadomo', [['2014', 'ręką lepiej'], ['2019', 'powtórka: mała różnica'], ['2024', 'mózg bardziej aktywny']], { hi: 1 }),
  'l7-ryz': ln('Mokry telefon', [['od razu', 'wyłącz, stuknij gniazdem w dół'], ['potem', 'przewiew, bez kabla'], ['suchy', 'dopiero ładuj']], { hi: 1, at: 1 }),
  'l7-opony': b('Ciśnienie w tej samej oponie (bar)', [['We wrześniu, 20 °C', 2.3, '2,3'], ['W styczniu, −10 °C', 2.0, '~2,0']], { hi: 1, at: 0 }),
  'l7-zmywarka': b('Woda na 12 kompletów naczyń (litry)', [['Mycie ręczne, średnio', 103, '103 l'], ['Najoszczędniejsi', 20, '~20 l'], ['Zmywarka', 13, '10–15 l']], { hi: 2 }),
  't7-kawa': ln('Najsłynniejszy dzbanek', [['1991', 'kamera w pracowni'], ['1993', 'obraz w internecie'], ['2001', 'aukcja: 3350 £']], { hi: 1 }),
  't7-ariane': ln('Lot 501', [['0 s', 'zapłon'], ['36 s', 'liczba się nie mieści'], ['37 s', 'rakieta skręca'], ['~39 s', 'wybuch']], { hi: 1 }),
  't7-mikrofala': b('Waga kuchenki (kg)', [['Pierwsza, 1947', 340, '300+'], ['Dzisiejsza', 12, '~12']], { hi: 0 }),
  't7-lawa': ln('Od lampy do klucza', [['1', 'bąble w lampach'], ['2', 'zdjęcie'], ['3', 'losowe liczby'], ['4', 'klucz']], { hi: 3 }),
};
