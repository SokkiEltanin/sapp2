// Treść ciekawostek (2026-11-16, user: "temat max 3 słowa, treść zachęcająca jako skrót,
// wyjaśnienie oparte na badaniach, liczbach, realnych danych"; dziedziny usera: zdrowie,
// medycyna, materiały, kosmos, otaczający nas świat, lifehacki, elektronika i technologie).
// Każda pokazuje się RAZ (utils/facts.ts) — dopisując nowe, dawaj NOWE `id` (nigdy nie
// zmieniaj istniejących: id są w historii przeczytanych na obu urządzeniach).
// 2026-11-17 (user: "sporo znam — wywal oczywiste, jak grafen z taśmą i 8 min światła"):
// usunięte 22 najbardziej znane (Fleming, lód pływa, niebo, 16 wschodów na ISS, pomodoro…).
// Nowe dawać MNIEJ oczywiste — liczba/szczegół, którego nie ma w każdym quizie.
// Paczka 3 (2026-11-29): +14, praktyczne (AED, szyby auta, kable USB-C, lista przed snem) — ikony w utils/factArt.ts.
export type FactCat = 'zdrowie' | 'medycyna' | 'materialy' | 'kosmos' | 'swiat' | 'lifehacki' | 'tech';

export interface Fact {
  id: string;
  cat: FactCat;
  topic: string;                     // max 3 słowa
  teaser: string;                    // jedno zdanie, które ma zaciekawić
  nums: { v: string; l: string }[];  // stare: 2–3 liczby (od 2026-12-15 niepokazywane); nowe: [] — ważne w body jako **…**
  body: string[];                    // akapity rozwinięcia
  src: string;
}

export const FACT_CATS: { k: FactCat; l: string }[] = [
  { k: 'zdrowie', l: 'Zdrowie' },
  { k: 'medycyna', l: 'Medycyna' },
  { k: 'materialy', l: 'Materiały' },
  { k: 'kosmos', l: 'Kosmos' },
  { k: 'swiat', l: 'Świat wokół' },
  { k: 'lifehacki', l: 'Lifehacki' },
  { k: 'tech', l: 'Technologie' },
];

export const FACT_LIST: Fact[] = [
  // ───────── ZDROWIE ─────────
  {
    id: 'z-sen-pamiec', cat: 'zdrowie', topic: 'Sen zapisuje pamięć',
    teaser: 'Noc po nauce jest równie ważna jak sama nauka — a nieprzespana kosztuje prawie połowę zdolności zapamiętywania.',
    nums: [],
    body: [
      'W głębokim śnie (faza N3) hipokamp „odtwarza” wzorce z dnia i przekazuje je do kory mózgowej, gdzie zostają na dłużej. W zapisie EEG widać to jako wolne fale zsynchronizowane z tzw. wrzecionami snu.',
      'W badaniu Yoo i Walkera (2007) osoby po nocy bez snu zapamiętywały nowe obrazy o **ok. 40% gorzej** niż wyspani. Skan mózgu pokazał u nich słabszą aktywność hipokampa w trakcie nauki — tak jakby „skrzynka odbiorcza” pamięci była zapchana.',
      'Sen działa w obie strony: przed nauką robi miejsce na nowe informacje, a po nauce je utrwala. Nawet **krótka drzemka** po południu poprawia zapamiętywanie w porównaniu z czuwaniem.',
      'Wniosek praktyczny: zarwana noc przed egzaminem odbiera to, co miało się utrwalić. Dorosły potrzebuje **7–9 godzin snu** — lepiej przerwać naukę i się wyspać.',
    ],
    src: 'Yoo i in., Nature Neuroscience 2007; American Academy of Sleep Medicine',
  },
  {
    id: 'z-siedzenie', cat: 'zdrowie', topic: 'Antidotum na siedzenie',
    teaser: 'Godzina ruchu dziennie potrafi wyzerować ryzyko całego dnia za biurkiem.',
    nums: [],
    body: [
      'Ekelund i współpracownicy (Lancet 2016) połączyli dane z 16 badań obejmujących **ponad milion dorosłych**. Ludzie siedzący ponad 8 godzin dziennie i mało aktywni mieli najwyższe ryzyko przedwczesnej śmierci.',
      'Ale u osób, które miały **60–75 minut umiarkowanego ruchu** dziennie (szybki marsz, rower), podwyższone ryzyko związane z siedzeniem praktycznie znikało — nawet przy 8 godzinach za biurkiem.',
      'Przy samym oglądaniu telewizji ponad 5 godzin dziennie ruch tylko częściowo równoważył ryzyko. Podejrzewa się, że to przez **podjadanie i wieczorne siedzenie** po całym dniu siedzenia w pracy.',
      'Nie trzeba siłowni — liczą się spacery, dojazd rowerem, schody. Ruch można **rozbić na kawałki** w ciągu dnia: trzy kwadranse marszu działają podobnie jak jeden długi trening.',
    ],
    src: 'Ekelund i in., The Lancet 2016',
  },
  {
    id: 'z-swiatlo-rano', cat: 'zdrowie', topic: 'Poranne światło',
    teaser: 'Nawet pochmurne niebo jest kilka razy jaśniejsze niż oświetlone biuro — i to ono nastawia twój zegar.',
    nums: [],
    body: [
      'W siatkówce są komórki z melanopsyną, które nie służą do widzenia. Mierzą tylko jasność i wysyłają sygnał prosto do **zegara biologicznego** w podwzgórzu.',
      'Pochmurny dzień na zewnątrz to **1 000–10 000 luksów**, a pełne słońce nawet 100 000. Typowe biuro ma 300–500 luksów — oczom wydaje się jasne, ale dla zegara biologicznego to prawie półmrok.',
      'Jasne światło rano przesuwa zegar wcześniej: łatwiej zasnąć wieczorem i wstać rano. Jasne światło wieczorem działa odwrotnie — **hamuje melatoninę** i opóźnia sen.',
      'Kilkanaście minut na dworze przed południem daje mózgowi więcej sygnału niż cały dzień przy lampach. Zimą, gdy dni są krótkie, **poranny spacer** pomaga szczególnie.',
    ],
    src: 'Przegląd: Blume i in., Somnologie 2019; normy oświetlenia PN-EN 12464-1',
  },
  {
    id: 'z-kofeina', cat: 'zdrowie', topic: 'Kofeina zostaje długo',
    teaser: 'Kawa wypita o 17:00 o 22:00 wciąż działa w połowie.',
    nums: [],
    body: [
      'Kofeina blokuje receptory adenozyny — cząsteczki, która przez cały dzień buduje „presję snu”. Kawa nie daje energii, tylko **zakrywa zmęczenie**, które dalej się zbiera.',
      'Okres półtrwania kofeiny to średnio **ok. 5 godzin** (u różnych osób od 2 do 10). Kawa wypita o 17:00 o 22:00 działa jeszcze w połowie, a o 3 w nocy w jednej czwartej.',
      'W badaniu Drake’a i in. (2013) 400 mg kofeiny (ok. 3–4 kawy) przyjęte nawet 6 godzin przed snem skróciło sen o **ponad godzinę**. Badani często nie zauważali, że śpią gorzej.',
      'Wolniej kofeinę rozkładają m.in. kobiety stosujące antykoncepcję hormonalną i kobiety w ciąży. Praktycznie: przy zasypianiu ok. 23:00 **ostatnia kawa przed 14:00–15:00**.',
    ],
    src: 'Drake i in., Journal of Clinical Sleep Medicine 2013',
  },
  {
    id: 'z-sila-chwytu', cat: 'zdrowie', topic: 'Siła dłoni',
    teaser: 'Siła uścisku dłoni przewiduje ryzyko zgonu lepiej niż ciśnienie krwi.',
    nums: [],
    body: [
      'Badanie PURE (Leong i in., Lancet 2015) śledziło przez 4 lata **prawie 140 tysięcy dorosłych** z 17 krajów, od Kanady po Indie. Mierzono im siłę uścisku zwykłym dynamometrem.',
      'Każde 5 kg mniejszej siły chwytu wiązało się z **o 16% wyższym ryzykiem zgonu** z dowolnej przyczyny i o 17% z przyczyn sercowych. Siła dłoni okazała się mocniejszym predyktorem niż ciśnienie skurczowe.',
      'Nie chodzi o same dłonie — to prosty miernik **ogólnej masy i jakości mięśni**. Mięśnie po 30. roku życia zaczynają powoli zanikać, jeśli się ich nie używa.',
      'Da się je budować w każdym wieku. WHO zaleca **2 treningi siłowe w tygodniu** — pompki, przysiady, gumy oporowe też się liczą.',
    ],
    src: 'Leong i in., The Lancet 2015 (PURE); WHO 2020',
  },
  {
    id: 'z-oddech', cat: 'zdrowie', topic: 'Westchnienie na stres',
    teaser: 'Pięć minut specjalnego oddychania dziennie poprawiło nastrój bardziej niż medytacja.',
    nums: [],
    body: [
      'W badaniu Stanforda (Balban i in., Cell Reports Medicine 2023) 108 osób przez miesiąc ćwiczyło **5 minut dziennie** różne techniki oddechu albo medytację uważności.',
      'Najlepiej wypadło **„cykliczne westchnienie”**: dwa wdechy nosem (drugi krótki, dopełniający płuca) i długi, powolny wydech ustami. Ta grupa miała największą poprawę nastroju i spadek częstości oddechu w spoczynku.',
      'Mechanizm: długi wydech pobudza nerw błędny i układ przywspółczulny, więc serce zwalnia. Oddech w tempie **ok. 6 razy na minutę** maksymalizuje zmienność rytmu serca (HRV).',
      'Ten sam podwójny wdech robimy spontanicznie przed płaczem i we śnie — tak organizm sam **rozpręża zapadnięte pęcherzyki** płucne. Kilka takich oddechów działa od razu przy stresie.',
    ],
    src: 'Balban i in., Cell Reports Medicine 2023',
  },
  {
    id: 'z-cukier', cat: 'zdrowie', topic: 'Cukier w butelce',
    teaser: 'Jedna półlitrowa cola to ponad dwa razy więcej cukru, niż WHO uznaje za idealną dawkę na cały dzień.',
    nums: [],
    body: [
      'WHO zaleca, by cukry wolne (dodane oraz z soków i miodu) dawały mniej niż 10% energii, a najlepiej poniżej 5%. Przy 2000 kcal to odpowiednio **50 g i ok. 25 g** dziennie.',
      'Klasyczna cola ma ok. 10,6 g cukru na 100 ml, więc butelka 0,5 l to **ok. 53 g**, czyli ok. 13 łyżeczek — ponad dwa razy więcej niż idealna dawka na cały dzień.',
      'Sok owocowy nie jest dużo lepszy: **ok. 9–10 g na 100 ml**. Owoc w całości to co innego — błonnik spowalnia wchłanianie i syci.',
      'Płynny cukier nie syci, bo mózg nie „liczy” kalorii z napojów tak jak z jedzenia. Dlatego **napoje słodzone** są jednym z głównych źródeł nadmiaru cukru w diecie.',
    ],
    src: 'WHO Guideline: Sugars intake 2015',
  },

  // ───────── MEDYCYNA ─────────
  {
    id: 'm-ospa', cat: 'medycyna', topic: 'Koniec ospy',
    teaser: 'Choroba, która w XX wieku zabiła więcej ludzi niż wszystkie wojny razem, dziś istnieje tylko w dwóch zamrażarkach.',
    nums: [],
    body: [
      'Ospa prawdziwa zabijała **ok. 30% zakażonych**, a ocalali często zostawali z bliznami albo ślepotą. Szacuje się, że w samym XX wieku spowodowała ok. 300 milionów zgonów — więcej niż wszystkie wojny tego stulecia.',
      'Pierwszą szczepionkę stworzył Edward Jenner w **1796 r.**, wykorzystując łagodną ospę krowią (stąd słowo „wakcyna” — od łac. vacca, krowa).',
      'WHO od 1967 r. prowadziło kampanię **„szczepienia pierścieniowego”**: zamiast szczepić wszystkich, szczepiono otoczenie każdego chorego. Ostatni naturalny przypadek: Ali Maow Maalin, Somalia, 1977.',
      'W 1980 r. ospę ogłoszono wytępioną — to **jedyna ludzka choroba**, której się to udało. Próbki wirusa są oficjalnie tylko w dwóch laboratoriach: w USA i w Rosji.',
    ],
    src: 'WHO, Smallpox eradication; Henderson, Vaccine 2011',
  },
  {
    id: 'm-mrna', cat: 'medycyna', topic: 'Szczepionki mRNA',
    teaser: 'Projekt szczepionki na COVID powstał w 2 dni — ale wymagał 15 lat odrzucanej pracy.',
    nums: [],
    body: [
      'Katalin Karikó i Drew Weissman w 2005 r. odkryli, że zamiana jednej „litery” w mRNA (urydyny na pseudourydynę) sprawia, że organizm **nie atakuje go jako intruza**. Przez lata ich prace odrzucały czasopisma i grantodawcy.',
      'Gdy 11 stycznia 2020 r. opublikowano sekwencję koronawirusa, Moderna miała projekt szczepionki **już 13 stycznia** — po dwóch dniach. Reszta czasu to produkcja i badania bezpieczeństwa.',
      'Badanie fazy 3 Pfizer/BioNTech na ok. 43 tysiącach osób pokazało **95% skuteczności** przeciw objawowej chorobie. mRNA rozkłada się w komórce w ciągu kilku dni i nie trafia do jądra z DNA.',
      'W 2023 r. Karikó i Weissman dostali **Nobla z medycyny**. Ta sama technologia jest dziś testowana w spersonalizowanych szczepionkach przeciw nowotworom.',
    ],
    src: 'Nobel Prize 2023; Polack i in., NEJM 2020',
  },
  {
    id: 'm-crispr', cat: 'medycyna', topic: 'Nożyczki do genów',
    teaser: 'W 2023 r. po raz pierwszy zatwierdzono lek, który poprawia DNA pacjenta — i wyleczył prawie wszystkich badanych.',
    nums: [],
    body: [
      'CRISPR-Cas9 to bakteryjny system obrony przed wirusami. Jennifer Doudna i Emmanuelle Charpentier zamieniły go w **precyzyjne nożyczki do DNA**, które można zaprogramować na dowolny fragment genu (Nobel 2020).',
      'Casgevy, pierwszy zatwierdzony lek tego typu, leczy anemię sierpowatą. Komórki szpiku pacjenta pobiera się, edytuje tak, by produkowały **hemoglobinę płodową**, i podaje z powrotem.',
      'W badaniu **29 z 31 pacjentów** przez co najmniej rok nie miało ani jednego ciężkiego kryzysu bólowego — wcześniej trafiali przez nie do szpitala kilka razy w roku.',
      'Zatwierdzenie: Wielka Brytania (listopad 2023), USA (grudzień 2023). Na razie terapia kosztuje **ok. 2 mln dolarów** za pacjenta i wymaga chemioterapii przed podaniem komórek.',
    ],
    src: 'FDA, 8.12.2023; Frangoul i in., NEJM 2024',
  },
  {
    id: 'm-placebo', cat: 'medycyna', topic: 'Jawne placebo',
    teaser: 'Placebo działa nawet wtedy, gdy pacjent wie, że to tylko cukier.',
    nums: [],
    body: [
      'Ted Kaptchuk z Harvardu (2010) dał pacjentom z zespołem jelita drażliwego tabletki z napisem „placebo” i powiedział wprost: w środku **nie ma leku**, ale sam rytuał przyjmowania może pomagać.',
      'Po 3 tygodniach odpowiednią ulgę zgłosiło **59% osób** z jawnym placebo wobec 35% w grupie bez tabletek. Podobne wyniki powtórzono przy przewlekłym bólu pleców.',
      'Placebo nie zmniejsza guzów ani nie zabija bakterii, ale realnie wpływa na **odczuwanie objawów**: ból, zmęczenie, dolegliwości jelitowe. W mózgu uruchamia m.in. naturalne opioidy.',
      'Działa też w drugą stronę: **efekt nocebo**. Ludzie uprzedzeni o skutkach ubocznych częściej je zgłaszają, nawet gdy dostali placebo.',
    ],
    src: 'Kaptchuk i in., PLoS ONE 2010; Carvalho i in., Pain 2016',
  },
  {
    id: 'm-opornosc', cat: 'medycyna', topic: 'Bakterie oporne',
    teaser: 'Bakterie odporne na antybiotyki zabijają rocznie więcej ludzi niż HIV i malaria.',
    nums: [],
    body: [
      'Badanie GRAM (The Lancet, 2022) policzyło, że w 2019 r. oporność bakterii bezpośrednio spowodowała **1,27 mln zgonów**, a przyczyniła się do 4,95 mln. To więcej niż HIV (ok. 860 tys.) czy malaria (ok. 640 tys.).',
      'Każde użycie antybiotyku daje przewagę bakteriom, które przypadkiem przeżyły. Szczególnie szkodzi branie antybiotyków **na infekcje wirusowe** (przeziębienie, grypa), na które w ogóle nie działają.',
      'Ogromna część antybiotyków na świecie trafia nie do ludzi, tylko do **hodowli zwierząt**. Unia Europejska zakazała ich podawania „na przyrost masy” w 2006 r.',
      'Nowych klas antybiotyków prawie nie przybywa — ostatnią szeroko stosowaną nową klasę odkryto **pod koniec lat 80.** Dlatego tak ważne jest dokończenie kuracji i niebranie leków „na zapas”.',
    ],
    src: 'Antimicrobial Resistance Collaborators, The Lancet 2022',
  },
  {
    id: 'm-rtg', cat: 'medycyna', topic: 'Pierwsze prześwietlenie',
    teaser: 'Pierwsze zdjęcie rentgenowskie w historii przedstawia dłoń żony odkrywcy — z obrączką.',
    nums: [],
    body: [
      'W listopadzie **1895 r.** Wilhelm Röntgen badał lampy katodowe i zauważył, że ekran w ciemnym pokoju świeci, choć lampa była przykryta czarnym kartonem. Nazwał nieznane promienie „X”.',
      'Dwa tygodnie później zrobił zdjęcie dłoni swojej żony Anny Berthy — widać kości i **obrączkę**. Podobno powiedziała: „Widziałam swoją śmierć”.',
      'Wiadomość rozeszła się błyskawicznie: już w **1896 r.** lekarze na wojnie używali promieni X do szukania kul w ciele. Nikt wtedy nie wiedział o szkodliwości promieniowania.',
      'Röntgen dostał pierwszą w historii **Nagrodę Nobla z fizyki** (1901) i celowo nie opatentował odkrycia, żeby każdy szpital mógł z niego korzystać.',
    ],
    src: 'Nobel Prize 1901; Deutsches Röntgen-Museum',
  },
  {
    id: 'm-serce', cat: 'medycyna', topic: 'Pompa w piersi',
    teaser: 'Twoje serce dziennie przepompowuje tyle krwi, że napełniłoby nią cysternę.',
    nums: [],
    body: [
      'Serce w spoczynku tłoczy ok. 5 litrów krwi na minutę — prawie całą krew w ciele. Dziennie daje to **ok. 7 000 litrów**, czyli zawartość małej cysterny.',
      'Przy ok. 70 uderzeniach na minutę wychodzi **ok. 100 tysięcy uderzeń** na dobę i 2,5–3 miliardy w ciągu życia. Przy wysiłku przepływ rośnie nawet 4–5 razy.',
      'Serce ma własny rozrusznik — **węzeł zatokowy** — więc bije nawet po odcięciu od nerwów. Dlatego przeszczepione serce pracuje, choć nie jest połączone z mózgiem.',
      'Komórki mięśnia sercowego prawie się nie odnawiają — u dorosłego wymienia się **mniej niż 1% rocznie**. Dlatego zawał zostawia trwałą bliznę.',
    ],
    src: 'Bergmann i in., Science 2009; podręczniki fizjologii (Guyton & Hall)',
  },
  {
    id: 'm-insulina', cat: 'medycyna', topic: 'Patent za dolara',
    teaser: 'Wynalazcy insuliny sprzedali patent za 1 dolara, bo uważali, że lek ratujący życie powinien należeć do wszystkich.',
    nums: [],
    body: [
      'Przed insuliną cukrzyca typu 1 była wyrokiem: dzieci umierały w ciągu miesięcy, a jedynym „leczeniem” była **skrajna głodówka**, która tylko odsuwała koniec.',
      'W styczniu **1922 r.** w Toronto 14-letni Leonard Thompson dostał pierwszy zastrzyk oczyszczonej insuliny z trzustki cielęcej. Jego cukier spadł, a chłopiec przeżył kolejne 13 lat.',
      'Frederick Banting, Charles Best i James Collip sprzedali patent Uniwersytetowi w Toronto **za symbolicznego dolara** każdy. Banting powiedział: „Insulina nie należy do mnie, należy do świata”.',
      'Już w 1923 r. Banting i Macleod dostali Nobla — jeden z najszybszych w historii. Dziś insulinę produkują **genetycznie zmienione bakterie i drożdże**, a nie zwierzęce trzustki.',
    ],
    src: 'University of Toronto, Discovery of Insulin; Nobel Prize 1923',
  },

  // ───────── MATERIAŁY ─────────
  {
    id: 'mat-beton-rzymski', cat: 'materialy', topic: 'Samoleczący się beton',
    teaser: 'Rzymski beton sam łata swoje pęknięcia — dlatego Panteon stoi od prawie 1900 lat.',
    nums: [{ v: '43,3 m', l: 'średnica kopuły Panteonu' }, { v: '~1900 lat', l: 'bez zbrojenia' }],
    body: [
      'Badacze z MIT (Seymour i in., Science Advances 2023) zauważyli w rzymskim betonie białe grudki wapna, które wcześniej brano za błąd mieszania.',
      'Okazało się, że Rzymianie mieszali beton „na gorąco” z wapnem palonym. Gdy pojawia się rysa i wnika woda, grudki rozpuszczają się i krystalizuje węglan wapnia, który zamyka pęknięcie.',
      'Kopuła Panteonu (43,3 m) to wciąż największa na świecie kopuła z niezbrojonego betonu. Badacze testują tę metodę w nowoczesnym betonie.',
    ],
    src: 'Seymour i in., Science Advances 2023',
  },
  {
    id: 'mat-aerozel', cat: 'materialy', topic: 'Zamrożony dym',
    teaser: 'Materiał, który w ponad 99% jest powietrzem, złapał pył z warkocza komety.',
    nums: [{ v: '99,8%', l: 'objętości to powietrze' }, { v: '2006', l: 'próbki komety wróciły na Ziemię' }],
    body: [
      'Aerożel krzemionkowy powstaje, gdy z żelu usuwa się ciecz tak delikatnie, że szkielet zostaje. Wygląda jak niebieskawy dym i jest jednym z najlepszych izolatorów cieplnych.',
      'NASA w misji Stardust użyła bloków aerożelu jak siatki: w 2004 r. sonda przeleciała przez warkocz komety Wild 2, a cząstki pyłu lecące z prędkością ok. 6 km/s wyhamowały w aerożelu bez spalenia. Kapsuła wróciła w 2006 r.',
      'Kilka centymetrów aerożelu chroni przed palnikiem — kwiat położony na nim nie więdnie.',
    ],
    src: 'NASA Stardust mission; NASA JPL',
  },
  {
    id: 'mat-szklo-tel', cat: 'materialy', topic: 'Szkło w telefonie',
    teaser: 'Szybka twojego telefonu jest mocniejsza, bo kąpano ją w stopionej soli.',
    nums: [{ v: '~400 °C', l: 'kąpiel w stopionym azotanie potasu' }, { v: '2007', l: 'pierwszy telefon z takim szkłem' }],
    body: [
      'Szkło hartowane chemicznie zanurza się w stopionej soli potasowej. Duże jony potasu wchodzą w miejsce mniejszych jonów sodu na powierzchni i „wciskają się” ciasno.',
      'Powstaje warstwa ściśnięta jak sprężyna — żeby pęknięcie się zaczęło, najpierw musi pokonać to ściskanie. Corning opracował metodę w latach 60. (projekt Chemcor), ale masowo trafiła do telefonów w 2007 r.',
      'Dlatego szkło telefonu częściej pęka od uderzenia w krawędź niż od nacisku na środek.',
    ],
    src: 'Corning Inc., historia Gorilla Glass; Varshneya, Int. J. Applied Glass Science 2010',
  },
  {
    id: 'mat-pajeczyna', cat: 'materialy', topic: 'Najmocniejsza pajęczyna',
    teaser: 'Nić pewnego pająka z Madagaskaru pochłania 10 razy więcej energii przed zerwaniem niż kevlar.',
    nums: [{ v: '~350 MJ/m³', l: 'wiązkość nici C. darwini' }, { v: '10×', l: 'więcej niż kevlar' }, { v: '25 m', l: 'długość sieci nad rzeką' }],
    body: [
      'Pająk Caerostris darwini rozciąga sieci nad rzekami — linie kotwiczne mają do 25 metrów. Agnarsson i in. (2010) zmierzyli, że jego nić ma wiązkość (energię pochłanianą do zerwania) ok. 350 MJ/m³.',
      'To ok. dwa razy więcej niż u innych pająków i ok. 10 razy więcej niż kevlar w kamizelkach kuloodpornych. Nić jest jednocześnie mocna i bardzo rozciągliwa.',
      'Firmy próbują produkować pajęczy jedwab przez bakterie i drożdże, bo pająków nie da się hodować jak jedwabników — zjadają się nawzajem.',
    ],
    src: 'Agnarsson i in., PLoS ONE 2010',
  },
  {
    id: 'mat-nitinol', cat: 'materialy', topic: 'Metal z pamięcią',
    teaser: 'Zgnieciony drut z nitinolu w ciepłej wodzie sam wraca do dawnego kształtu.',
    nums: [{ v: '~8%', l: 'odkształcenia wraca bez śladu' }, { v: '~0,5%', l: 'to samo dla zwykłej stali' }],
    body: [
      'Nitinol to stop niklu i tytanu, odkryty w amerykańskim Naval Ordnance Laboratory (stąd nazwa: Ni-Ti-NOL). Ma dwie struktury krystaliczne i przełącza się między nimi zależnie od temperatury.',
      'Dzięki temu można go odkształcić nawet o ok. 8%, a po ogrzaniu wraca do zapamiętanego kształtu. Stal przy ok. 0,5% odkształca się już trwale.',
      'Najważniejsze użycie: stenty naczyniowe. Ściśnięty stent wprowadza się cewnikiem, a w temperaturze ciała sam się rozpręża i otwiera tętnicę.',
    ],
    src: 'Buehler i in., J. Applied Physics 1963; Duerig i in., Materials Science and Engineering A 1999',
  },
  {
    id: 'mat-krzem', cat: 'materialy', topic: 'Polak w chipach',
    teaser: 'Prawie każdy procesor na świecie zaczyna się od metody, którą polski chemik odkrył przez pomyłkę.',
    nums: [{ v: '1916', l: 'metoda Czochralskiego' }, { v: '99,9999999%', l: 'czystość krzemu do chipów' }],
    body: [
      'Jan Czochralski w 1916 r. zamiast pióra w atramencie zanurzył je w tyglu ze stopioną cyną. Wyciągnął cienki pręt metalu — pojedynczy kryształ.',
      'Dziś tą metodą wyciąga się z roztopionego krzemu walce monokryształu o średnicy 300 mm i wadze kilkuset kilogramów. Kroi się je na wafle, z których powstają procesory.',
      'Krzem do elektroniki musi być czysty w 99,9999999% (tzw. „dziewięć dziewiątek”) i więcej — na miliard atomów najwyżej jeden obcy.',
    ],
    src: 'Tomaszewski, Journal of Crystal Growth 2002; SEMI standards',
  },
  {
    id: 'mat-tytan', cat: 'materialy', topic: 'Tytan zrasta się',
    teaser: 'Implanty zębowe istnieją, bo szwedzki naukowiec nie mógł odczepić tytanowej kamery od kości królika.',
    nums: [{ v: '1952', l: 'odkrycie osteointegracji' }, { v: '4,5 g/cm³', l: 'gęstość tytanu (stal: 7,9)' }],
    body: [
      'Per-Ingvar Brånemark wkręcał tytanowe komory w kości królików, by obserwować krążenie. Po zakończeniu badań nie dało się ich wyjąć — kość zrosła się z metalem.',
      'To zjawisko nazwał osteointegracją. W 1965 r. pierwszy pacjent dostał tytanowe implanty zębów — działały ponad 40 lat.',
      'Tytan jest prawie dwa razy lżejszy od stali, nie koroduje w organizmie i pokrywa się cienką warstwą tlenku, którą komórki kości „akceptują”.',
    ],
    src: 'Brånemark, J. Prosthetic Dentistry 1983',
  },
  {
    id: 'mat-diament', cat: 'materialy', topic: 'Diament przemija powoli',
    teaser: 'Diament w temperaturze pokojowej powinien zamienić się w grafit — tylko trwałoby to dłużej niż wiek wszechświata.',
    nums: [{ v: '~2 000 W/mK', l: 'przewodność cieplna (miedź: ~400)' }, { v: '1954', l: 'pierwszy syntetyczny diament' }],
    body: [
      'W zwykłych warunkach trwalszą formą węgla jest grafit. Diament jest „metastabilny”: przemiana wymaga tak dużej energii, że praktycznie nie zachodzi.',
      'Diament przewodzi ciepło ok. 5 razy lepiej niż miedź, bo jego sztywna sieć atomów świetnie przenosi drgania. Dlatego testery jubilerskie sprawdzają przewodność ciepła.',
      'General Electric wyprodukował syntetyczny diament w 1954 r. Dziś diamenty z laboratorium są chemicznie identyczne z naturalnymi.',
    ],
    src: 'Wei i in., Physical Review Letters 1993; GE Research',
  },

  // ───────── KOSMOS ─────────
  {
    id: 'k-voyager', cat: 'kosmos', topic: 'Dzień świetlny Voyagera',
    teaser: 'Właśnie teraz sonda z 1977 r. staje się pierwszym obiektem ludzi oddalonym od Ziemi o cały dzień świetlny.',
    nums: [{ v: '1977', l: 'start Voyagera 1' }, { v: '~17 km/s', l: 'prędkość względem Słońca' }, { v: '~25,9 mld km', l: 'jeden dzień świetlny' }],
    body: [
      'Voyager 1 wystartował we wrześniu 1977 r. i w 2012 r. jako pierwszy opuścił heliosferę — „bańkę” wiatru słonecznego.',
      'Leci ok. 17 km/s. Według NASA pod koniec 2026 r. przekroczy odległość jednego dnia świetlnego (ok. 25,9 mld km): sygnał radiowy wysłany do sondy dociera do niej po 24 godzinach, a odpowiedź wraca po kolejnych 24.',
      'Komputer sondy ma ok. 70 KB pamięci, a nadajnik ok. 22 W — tyle co słaba żarówka. Mimo to wciąż wysyła dane.',
    ],
    src: 'NASA JPL, Voyager mission status',
  },
  {
    id: 'k-neutronowa', cat: 'kosmos', topic: 'Łyżeczka gwiazdy',
    teaser: 'Łyżeczka materii z gwiazdy neutronowej ważyłaby tyle, co wszyscy ludzie na Ziemi razy kilka.',
    nums: [{ v: '~20 km', l: 'średnica gwiazdy' }, { v: '1,4 M☉', l: 'masa (1,4 Słońca)' }, { v: '716/s', l: 'rekordowe obroty pulsara' }],
    body: [
      'Gwiazda neutronowa to jądro gwiazdy, która wybuchła jako supernowa. Masa większa od Słońca jest ściśnięta do kuli o średnicy ok. 20 km — wielkości miasta.',
      'Gęstość jest taka, że łyżeczka tej materii (5 ml) ważyłaby ok. 2–3 miliardów ton — kilka razy więcej niż cała ludzkość (ok. 0,5 mld ton).',
      'Niektóre gwiazdy neutronowe wirują jak bąki. Rekordzista PSR J1748−2446ad obraca się 716 razy na sekundę — jego równik pędzi z prędkością ponad 40 000 km/s.',
    ],
    src: 'NASA Goddard; Hessels i in., Science 2006',
  },
  {
    id: 'k-mars', cat: 'kosmos', topic: 'Niebieski zachód Marsa',
    teaser: 'Na czerwonej planecie zachody Słońca są niebieskie.',
    nums: [{ v: '24 h 40 min', l: 'doba na Marsie (sol)' }, { v: '~−60 °C', l: 'średnia temperatura' }],
    body: [
      'Atmosfera Marsa jest pełna drobnego pyłu z tlenkami żelaza. Za dnia rozprasza światło tak, że niebo jest żółto-brązowe.',
      'O zachodzie, gdy światło przechodzi przez grubszą warstwę atmosfery, pył mocniej przepuszcza światło niebieskie w kierunku jego biegu. Wokół Słońca pojawia się niebieska poświata — łaziki Spirit i Curiosity ją sfotografowały.',
      'Doba na Marsie trwa ok. 24 h 40 min. Zespoły łazików przez pierwsze miesiące pracują na „czasie marsjańskim” i co dzień przesuwają pobudkę o 40 minut.',
    ],
    src: 'NASA JPL, Curiosity/Spirit imaging',
  },
  {
    id: 'k-jwst', cat: 'kosmos', topic: 'Złote lustro Webba',
    teaser: 'Lustro największego teleskopu kosmicznego pokrywa złoto o wadze mniejszej niż piłka golfowa.',
    nums: [{ v: '6,5 m', l: 'średnica lustra (18 segmentów)' }, { v: '~48 g', l: 'złota na całym lustrze' }, { v: '1,5 mln km', l: 'od Ziemi (punkt L2)' }],
    body: [
      'Teleskop Jamesa Webba ma lustro z 18 sześciokątnych segmentów z berylu. Pokryto je warstwą złota grubą ok. 100 nm, bo złoto najlepiej odbija podczerwień — łącznie ok. 48 gramów.',
      'Webb krąży wokół punktu L2, ok. 1,5 mln km od Ziemi. Osłona przeciwsłoneczna wielkości kortu tenisowego chłodzi instrumenty do ok. −230 °C.',
      'Wystartował 25 grudnia 2021 r. Widzi galaktyki, których światło wyruszyło ponad 13 mld lat temu.',
    ],
    src: 'NASA / ESA, James Webb Space Telescope',
  },
  {
    id: 'k-gwiazdy-w-nas', cat: 'kosmos', topic: 'Jesteśmy pyłem gwiazd',
    teaser: 'Większość atomów w twoim ciele ma prawie 14 miliardów lat.',
    nums: [{ v: '~62%', l: 'atomów w ciele to wodór' }, { v: '13,8 mld lat', l: 'wiek wodoru (Wielki Wybuch)' }],
    body: [
      'Wodór powstał w ciągu kilku minut po Wielkim Wybuchu, 13,8 mld lat temu. Licząc same atomy, ok. 62% atomów w ciele człowieka to właśnie wodór — głównie w wodzie.',
      'Węgiel, tlen, azot czy wapń powstały później we wnętrzach gwiazd. Gdy gwiazdy umierały, rozsiewały je w kosmos, a z tej materii powstał Układ Słoneczny.',
      'Cięższe pierwiastki, np. złoto i jod, powstały najpewniej w zderzeniach gwiazd neutronowych i wybuchach supernowych.',
    ],
    src: 'Johnson, Science 2019 (układ okresowy pochodzenia pierwiastków); NASA',
  },
  {
    id: 'k-slady-ksiezyc', cat: 'kosmos', topic: 'Ślady na zawsze',
    teaser: 'Ślady butów astronautów na Księżycu mogą przetrwać miliony lat.',
    nums: [{ v: '12', l: 'ludzi chodziło po Księżycu' }, { v: '1969–1972', l: 'misje Apollo' }],
    body: [
      'Na Księżycu nie ma wiatru, deszczu ani życia, które zatarłyby ślady. Powierzchnię zmieniają głównie mikrometeoryty — bardzo powoli.',
      'Regolit, czyli księżycowy pył, ma ostre ziarna (nie są szlifowane przez wodę ani wiatr), więc ślady bardzo dobrze trzymają kształt.',
      'Między 1969 a 1972 r. po Księżycu chodziło 12 astronautów. Sonda LRO z orbity sfotografowała ich ścieżki i lądowniki jeszcze po 40 latach.',
    ],
    src: 'NASA Lunar Reconnaissance Orbiter',
  },

  // ───────── ŚWIAT WOKÓŁ ─────────
  {
    id: 's-tlen-ocean', cat: 'swiat', topic: 'Oddech z oceanu',
    teaser: 'Co drugi wdech zawdzięczasz mikroskopijnym organizmom w oceanie, nie lasom.',
    nums: [{ v: '~50%', l: 'tlenu na Ziemi z oceanu' }, { v: 'do 20%', l: 'robi jedna bakteria: Prochlorococcus' }],
    body: [
      'Fitoplankton — glony i sinice unoszące się przy powierzchni oceanu — fotosyntezują jak rośliny. Według NOAA odpowiadają za ok. połowę produkcji tlenu na Ziemi.',
      'Najmniejszy z nich, Prochlorococcus, to najliczniejszy organizm fotosyntetyczny na planecie. Sam może wytwarzać do 20% tlenu biosfery.',
      'Odkryto go dopiero w 1986 r., bo jest tak mały (ok. 0,6 µm), że przelatywał przez filtry badaczy.',
    ],
    src: 'NOAA Ocean Service; Chisholm i in., Nature 1988',
  },
  {
    id: 's-drzewa', cat: 'swiat', topic: 'Trzy biliony drzew',
    teaser: 'Na Ziemi rośnie ok. 400 drzew na każdego człowieka — i jest ich prawie połowę mniej niż na początku rolnictwa.',
    nums: [{ v: '~3 bln', l: 'drzew na Ziemi (3 × 10¹²)' }, { v: '~422', l: 'drzew na człowieka' }, { v: '−46%', l: 'od początku rolnictwa' }],
    body: [
      'Crowther i in. (Nature 2015) połączyli zdjęcia satelitarne z pomiarami z 430 tys. poletek i policzyli drzewa na całej planecie: ok. 3,04 biliona.',
      'Wcześniejsze szacunki mówiły o 400 miliardach — prawie 8 razy za mało. Na osobę wypada ok. 422 drzew.',
      'Ludzie wycinają rocznie ok. 15 miliardów drzew, a od początku rolnictwa liczba drzew spadła o ok. 46%.',
    ],
    src: 'Crowther i in., Nature 2015',
  },
  {
    id: 's-grzyby', cat: 'swiat', topic: 'Grzyby to krewni',
    teaser: 'Grzyby są bliżej spokrewnione z tobą niż z roślinami.',
    nums: [{ v: '~9,6 km²', l: 'największy organizm: opieńka w Oregonie' }, { v: '2,4–8,6 tys. lat', l: 'jej szacowany wiek' }],
    body: [
      'Analizy DNA pokazują, że grzyby i zwierzęta mają wspólnego przodka, którego nie mają rośliny (grupa Opisthokonta). Ściany komórek grzybów buduje chityna — ta sama, co pancerze owadów.',
      'Grzyby, tak jak my, nie robią fotosyntezy — trawią gotowy pokarm i oddychają tlenem.',
      'Największym znanym organizmem na Ziemi jest opieńka ciemna (Armillaria ostoyae) w Oregonie: jeden osobnik zajmuje pod ziemią ok. 9,6 km² — więcej niż 1 300 boisk piłkarskich.',
    ],
    src: 'Baldauf & Palmer, PNAS 1993; Ferguson i in., Can. J. Forest Research 2003',
  },
  {
    id: 's-sahara', cat: 'swiat', topic: 'Sahara nawozi Amazonię',
    teaser: 'Największa pustynia świata co roku wysyła nawóz dla największego lasu deszczowego — przez ocean.',
    nums: [{ v: '~182 mln t', l: 'pyłu opuszcza Saharę rocznie' }, { v: '~28 mln t', l: 'spada na Amazonię' }, { v: '~22 tys. t', l: 'fosforu rocznie' }],
    body: [
      'Satelita NASA CALIPSO (Yu i in., 2015) mierzył chmury pyłu nad Atlantykiem przez 7 lat. Wiatr unosi z Sahary ok. 182 mln ton pyłu rocznie, a ok. 28 mln ton spada na dorzecze Amazonki.',
      'Duża część pochodzi z depresji Bodélé w Czadzie — dna wyschniętego jeziora pełnego szczątków mikroorganizmów bogatych w fosfor.',
      'Do Amazonii trafia ok. 22 tys. ton fosforu rocznie — mniej więcej tyle, ile las traci przez deszcze wypłukujące glebę.',
    ],
    src: 'Yu i in., Geophysical Research Letters 2015 (NASA)',
  },
  {
    id: 's-mrowki', cat: 'swiat', topic: 'Planeta mrówek',
    teaser: 'Mrówki na Ziemi ważą więcej niż wszystkie dzikie ptaki i ssaki razem.',
    nums: [{ v: '~20 biliardów', l: 'mrówek (2 × 10¹⁶)' }, { v: '~2,5 mln', l: 'mrówek na człowieka' }],
    body: [
      'Schultheiss i in. (PNAS 2022) zebrali 489 badań z całego świata i oszacowali liczbę mrówek na ok. 20 biliardów (20 000 000 000 000 000).',
      'Ich łączna biomasa to ok. 12 mln ton węgla — więcej niż dzikie ptaki i dzikie ssaki razem wzięte, i ok. 20% biomasy ludzi.',
      'Mrówki przenoszą nasiona, napowietrzają glebę i rozkładają materię — bez nich wiele ekosystemów by się zawaliło.',
    ],
    src: 'Schultheiss i in., PNAS 2022',
  },
  {
    id: 's-petrichor', cat: 'swiat', topic: 'Zapach deszczu',
    teaser: 'Zapach deszczu robią bakterie, a twój nos wyczuje go w stężeniu jak kropla w ogromnym jeziorze.',
    nums: [{ v: '~5 ppt', l: 'próg wyczucia geosminy (części na bilion)' }, { v: '1964', l: 'nadanie nazwy „petrichor”' }],
    body: [
      'Za zapach ziemi po deszczu odpowiada głównie geosmina — związek wytwarzany przez bakterie z rodzaju Streptomyces żyjące w glebie.',
      'Ludzki nos wyczuwa ją już w stężeniu ok. 5 części na bilion — czulej niż rekin krew w wodzie. Badacze sądzą, że to ewolucyjny sygnał „tu jest woda”.',
      'Nazwę „petrichor” wymyślili w 1964 r. australijscy chemicy Bear i Thomas. Z badań MIT wiadomo, że krople deszczu wyrzucają zapach w powietrze jak mikroskopijne bąbelki szampana.',
    ],
    src: 'Bear & Thomas, Nature 1964; Joung & Buie, Nature Communications 2015',
  },
  {
    id: 's-doba', cat: 'swiat', topic: 'Doba się wydłuża',
    teaser: 'Dawno temu doba na Ziemi trwała 18 godzin — i wciąż się wydłuża.',
    nums: [{ v: '~18 h 41 min', l: 'doba 1,4 mld lat temu' }, { v: '~2 ms', l: 'wydłużenie doby na 100 lat' }],
    body: [
      'Pływy wywołane przez Księżyc działają jak hamulec: tarcie wody o dno oceanów spowalnia obrót Ziemi.',
      'Meyers i Malinverno (PNAS 2018) na podstawie warstw skał osadowych policzyli, że 1,4 mld lat temu doba trwała ok. 18 h 41 min.',
      'Dziś doba wydłuża się średnio o ok. 1,7–2 ms na stulecie. Dlatego co jakiś czas do zegarów atomowych dodawano sekundę przestępną.',
    ],
    src: 'Meyers & Malinverno, PNAS 2018; Stephenson i in., Proc. Royal Society A 2016',
  },

  // ───────── LIFEHACKI ─────────
  {
    id: 'l-2min', cat: 'lifehacki', topic: 'Reguła dwóch minut',
    teaser: 'Niezałatwione drobiazgi zjadają uwagę — a mózg uspokaja się już po zapisaniu planu.',
    nums: [{ v: '2 min', l: 'jeśli zajmie mniej — zrób od razu' }, { v: '1927', l: 'efekt Zeigarnik' }],
    body: [
      'David Allen w metodzie GTD proponuje prostą zasadę: jeśli coś zajmie mniej niż 2 minuty, zrób to od razu, zamiast zapisywać.',
      'Bluma Zeigarnik w 1927 r. zauważyła, że lepiej pamiętamy zadania przerwane niż skończone — niedokończone sprawy „wiszą” w głowie.',
      'Masicampo i Baumeister (2011) pokazali, że nie trzeba ich kończyć: wystarczy zapisać konkretny plan (co, kiedy, jak), a natrętne myśli o zadaniu słabną. Do tego służy twoja lista Zadań.',
    ],
    src: 'Allen, Getting Things Done 2001; Masicampo & Baumeister, JPSP 2011',
  },
  {
    id: 'l-chlodzenie', cat: 'lifehacki', topic: 'Napój zimny błyskawicznie',
    teaser: 'Zapomniałeś schłodzić napój? Lód, woda i sól zrobią to szybciej niż zamrażarka.',
    nums: [{ v: 'do −10 °C', l: 'może osiągnąć woda z lodem i solą' }, { v: '~5 min', l: 'zamiast ok. 30 w zamrażarce' }],
    body: [
      'Powietrze słabo przewodzi ciepło, dlatego puszka w zamrażarce stygnie powoli. Woda odbiera ciepło ok. 20 razy szybciej.',
      'Sól obniża temperaturę topnienia lodu — mieszanina lodu, wody i soli schodzi poniżej 0 °C, nawet do ok. −10 °C i niżej.',
      'Zanurz puszkę lub butelkę w misce z lodem, wodą i 2–3 garściami soli i co chwilę nią obracaj. Po kilku minutach napój jest zimny.',
    ],
    src: 'Zasady termodynamiki (obniżenie temperatury topnienia roztworu)',
  },
  {
    id: 'l-bateria', cat: 'lifehacki', topic: 'Bateria 20–80%',
    teaser: 'Ładowanie telefonu do pełna co noc może skrócić życie baterii prawie o połowę.',
    nums: [{ v: '2×', l: 'więcej cykli przy ładowaniu do ~4,1 V zamiast 4,2 V' }, { v: '85%', l: 'limit „Chroń baterię” w Samsungu' }],
    body: [
      'Ogniwa litowo-jonowe najszybciej się zużywają, gdy są długo naładowane do pełna i ciepłe. Wysokie napięcie przyspiesza reakcje uboczne na elektrodach.',
      'Według danych Battery University obniżenie napięcia ładowania z 4,20 V do ok. 4,10 V (ok. 85–90% pojemności) mniej więcej podwaja liczbę cykli.',
      'W Samsungu: Ustawienia → Bateria → Ochrona baterii. Unikaj też ładowania pod poduszką i grania podczas szybkiego ładowania — ciepło szkodzi najbardziej.',
    ],
    src: 'Battery University BU-808; Samsung One UI',
  },
  {
    id: 'l-cebula', cat: 'lifehacki', topic: 'Cebula bez łez',
    teaser: 'Za łzy przy krojeniu cebuli odpowiada enzym odkryty dopiero w 2002 r. — i da się go spowolnić.',
    nums: [{ v: '2002', l: 'odkrycie enzymu LFS' }, { v: '~15 min', l: 'w lodówce lub zamrażarce przed krojeniem' }],
    body: [
      'Gdy nóż przecina komórki cebuli, uwalniają się związki siarki. Enzym LFS (opisany w Nature w 2002 r.) zamienia je w lotny gaz drażniący oczy.',
      'Zimno spowalnia reakcje, więc schłodzona cebula „gazuje” słabiej. Ostry nóż niszczy mniej komórek niż tępy, który miażdży.',
      'Pomaga też krojenie przy okapie lub wentylatorze i zostawienie korzenia na koniec — tam jest najwięcej związków siarki.',
    ],
    src: 'Imai i in., Nature 2002',
  },
  {
    id: 'l-powtorki', cat: 'lifehacki', topic: 'Krzywa zapominania',
    teaser: 'Po godzinie zapominasz ponad połowę tego, czego się nauczyłeś — chyba że zrobisz powtórkę we właściwym momencie.',
    nums: [{ v: '1885', l: 'eksperymenty Ebbinghausa' }, { v: '~56%', l: 'uleciało po godzinie' }, { v: '~66%', l: 'po dobie' }],
    body: [
      'Hermann Ebbinghaus uczył się na pamięć ciągów bezsensownych sylab i mierzył, ile zostało. Po 20 minutach pamiętał ok. 58%, po godzinie ok. 44%, po dniu ok. 34%.',
      'Każda powtórka spłaszcza krzywą: wiedza zostaje dłużej, a odstęp do następnej powtórki można wydłużyć (np. 1 dzień → 3 → 7 → 21).',
      'Na tym opierają się aplikacje do fiszek, np. Anki. Najlepiej działa samodzielne przypominanie, a nie ponowne czytanie.',
    ],
    src: 'Ebbinghaus, Über das Gedächtnis 1885; Murre & Dros, PLoS ONE 2015 (replikacja)',
  },
  {
    id: 'l-telefon-obok', cat: 'lifehacki', topic: 'Telefon za drzwi',
    teaser: 'Sam widok telefonu na biurku — nawet wyciszonego i ekranem w dół — obniża twoją pamięć roboczą.',
    nums: [{ v: '~800', l: 'badanych w eksperymentach' }, { v: '3', l: 'warunki: biurko, kieszeń, inny pokój' }],
    body: [
      'Ward i in. (2017) prosili studentów o rozwiązywanie testów pamięci i inteligencji. Telefon leżał na biurku ekranem w dół, w kieszeni lub w innym pokoju — zawsze wyciszony.',
      'Najlepiej wypadła grupa z telefonem w innym pokoju, a najgorzej ta z telefonem na biurku. Efekt był największy u osób najbardziej przywiązanych do smartfona.',
      'Hipoteza „drenażu mózgu”: część uwagi cały czas zajmuje pilnowanie, żeby nie sięgnąć po telefon. Do nauki i głębokiej pracy — telefon za drzwi.',
    ],
    src: 'Ward i in., Journal of the Association for Consumer Research 2017',
  },

  // ───────── TECHNOLOGIE ─────────
  {
    id: 't-tranzystory', cat: 'tech', topic: 'Miliardy przełączników',
    teaser: 'Pierwszy procesor miał 2 300 tranzystorów. Dzisiejsze chipy AI mają ich 90 milionów razy więcej.',
    nums: [{ v: '2 300', l: 'tranzystorów w Intel 4004 (1971)' }, { v: '208 mld', l: 'w Nvidia Blackwell (2024)' }, { v: '1947', l: 'pierwszy tranzystor' }],
    body: [
      'Pierwszy tranzystor zbudowano w Bell Labs w grudniu 1947 r. — był wielkości dłoni. W 1971 r. Intel 4004, pierwszy mikroprocesor, miał 2 300 tranzystorów.',
      'Chip Nvidia Blackwell (2024) ma ok. 208 mld tranzystorów. Gdyby każdy był ziarnkiem piasku, wypełniłyby ok. 10 ciężarówek.',
      'Każdy tranzystor to przełącznik 0/1. W twoim telefonie jest ich kilkanaście miliardów w samym procesorze.',
    ],
    src: 'Intel; Nvidia (GTC 2024); Computer History Museum',
  },
  {
    id: 't-nanometry', cat: 'tech', topic: 'Marketingowe 3 nanometry',
    teaser: 'W chipie „3 nm” nie ma niczego, co miałoby 3 nanometry.',
    nums: [{ v: '1965', l: 'prawo Moore’a' }, { v: '~48 nm', l: 'rzeczywisty rozstaw bramek w „3 nm”' }],
    body: [
      'Gordon Moore w 1965 r. przewidział, że liczba tranzystorów w układzie będzie się podwajać co rok; w 1975 r. poprawił to na co 2 lata. Ta reguła napędzała przemysł przez pół wieku.',
      'Kiedyś nazwa procesu (np. 90 nm) mówiła o długości bramki tranzystora. Od ok. 2000 r. to już tylko nazwa handlowa: w procesie „3 nm” TSMC rozstaw bramek to ok. 48 nm, a ścieżek metalu ok. 23 nm.',
      'Liczba oznacza dziś raczej „generację”: o ile gęściej upakowano tranzystory względem poprzedniej.',
    ],
    src: 'Moore, Electronics 1965; IEEE Spectrum, „The Node is Nonsense” 2020; IRDS',
  },
  {
    id: 't-gps', cat: 'tech', topic: 'GPS i Einstein',
    teaser: 'Bez teorii względności nawigacja w telefonie myliłaby się o 10 km dziennie.',
    nums: [{ v: '+38 µs', l: 'na dobę spieszą się zegary satelitów' }, { v: '~10 km', l: 'błędu dziennie bez korekty' }],
    body: [
      'Satelity GPS lecą ok. 14 000 km/h — według szczególnej teorii względności ich zegary przez to zwalniają o ok. 7 µs na dobę.',
      'Ale są ok. 20 000 km nad Ziemią, gdzie grawitacja jest słabsza — według ogólnej teorii względności ich zegary przyspieszają o ok. 45 µs. W sumie spieszą się ok. 38 µs na dobę.',
      'Światło w 38 µs przelatuje ok. 11 km. Bez korekty błąd pozycji rósłby o ok. 10 km dziennie. Dlatego zegary satelitów celowo ustawiono przed startem na odrobinę wolniejsze tempo.',
    ],
    src: 'Ashby, Living Reviews in Relativity 2003',
  },
  {
    id: 't-sms', cat: 'tech', topic: 'Pierwszy SMS',
    teaser: 'Pierwszy SMS w historii wysłano z komputera — i nikt na niego nie odpowiedział.',
    nums: [{ v: '1992', l: 'pierwszy SMS (3 grudnia)' }, { v: '160', l: 'znaków — limit wiadomości' }],
    body: [
      '3 grudnia 1992 r. inżynier Neil Papworth wysłał z komputera na telefon Orbitel w sieci Vodafone wiadomość „Merry Christmas”. Odbiorca, Richard Jarvis, nie miał jak odpisać — telefony nie umiały jeszcze pisać SMS-ów.',
      'Limit 160 znaków zaproponował w 1985 r. Friedhelm Hillebrand. Pisał na maszynie losowe zdania i pocztówki — prawie wszystkie mieściły się w 160 znakach.',
      'W 2021 r. oryginalny SMS sprzedano jako NFT na aukcji za ok. 107 tys. euro.',
    ],
    src: 'Vodafone; Hillebrand (GSM); Aguttes, aukcja 2021',
  },
  {
    id: 't-li-ion', cat: 'tech', topic: 'Bateria w kieszeni',
    teaser: 'Najstarszy laureat Nobla w historii dostał nagrodę za baterię, która jest w twoim telefonie.',
    nums: [{ v: '1991', l: 'pierwszy akumulator Li-ion w sprzedaży (Sony)' }, { v: '−97%', l: 'spadek ceny od 1991' }, { v: '97 lat', l: 'wiek Goodenougha przy Noblu' }],
    body: [
      'Stanley Whittingham w latach 70. zbudował pierwszy akumulator litowy, John Goodenough w 1980 r. wymyślił katodę z tlenku kobaltu, a Akira Yoshino w 1985 r. stworzył bezpieczną wersję z grafitową anodą.',
      'Sony zaczęło sprzedawać akumulatory Li-ion w 1991 r. Ziegler i Trancik (2021) policzyli, że ich cena za kWh spadła od tego czasu o ok. 97%.',
      'Nobel z chemii w 2019 r. trafił do całej trójki. Goodenough miał wtedy 97 lat — to najstarszy laureat w historii.',
    ],
    src: 'Nobel Prize 2019; Ziegler & Trancik, Energy & Environmental Science 2021',
  },
  {
    id: 't-wifi', cat: 'tech', topic: 'Wi-Fi od astronomów',
    teaser: 'Kluczowy patent Wi-Fi pochodzi z prób wykrycia eksplodujących czarnych dziur.',
    nums: [{ v: '1992', l: 'patent CSIRO' }, { v: '~430 mln AUD', l: 'z licencji' }],
    body: [
      'Australijski radioastronom John O’Sullivan w latach 70. szukał słabych sygnałów od parujących czarnych dziur. Opracował metody wyciągania sygnału z echa i zakłóceń.',
      'Gdy jego zespół w CSIRO budował sieć bezprzewodową, ten sam problem — odbicia od ścian — rozwiązały te same metody matematyczne. Patent z 1992 r. stał się częścią standardu Wi-Fi.',
      'CSIRO wygrało procesy z firmami technologicznymi i zarobiło z licencji ok. 430 mln dolarów australijskich. Samych czarnych dziur nie znaleziono.',
    ],
    src: 'CSIRO, „The history of WiFi”',
  },
  {
    id: 't-kable', cat: 'tech', topic: 'Internet pod wodą',
    teaser: 'Prawie cały internet między kontynentami płynie nie przez satelity, tylko kablami po dnie oceanu.',
    nums: [{ v: '~99%', l: 'ruchu międzykontynentalnego' }, { v: '1,4 mln km', l: 'kabli podmorskich' }, { v: '~200 000 km/s', l: 'prędkość światła w szkle' }],
    body: [
      'Według TeleGeography ok. 99% danych między kontynentami płynie światłowodami po dnie mórz. Łącznie to ponad 1,4 mln km kabli — można by nimi 35 razy opasać Ziemię.',
      'Kabel na dnie oceanu jest gruby jak wąż ogrodowy. Światło w szkle leci ok. 200 000 km/s — dwie trzecie prędkości w próżni.',
      'Charles Kao dostał w 2009 r. Nobla za pokazanie, że czyste szkło może przesyłać światło na tysiące km. Kable czasem uszkadzają kotwice statków, a nawet rekiny.',
    ],
    src: 'TeleGeography, Submarine Cable Map; Nobel Prize 2009',
  },
  {
    id: 't-qr', cat: 'tech', topic: 'Kod z planszówki',
    teaser: 'Kod QR wymyślono, by śledzić części samochodowe, a inspiracją była gra Go.',
    nums: [{ v: '1994', l: 'wynalezienie (Denso Wave)' }, { v: '30%', l: 'kodu może być zniszczone' }, { v: '7 089', l: 'cyfr — maksymalna pojemność' }],
    body: [
      'Masahiro Hara z firmy Denso Wave (z grupy Toyoty) szukał kodu, który da się odczytać szybciej niż kreskowy. Patrząc na czarno-białe kamienie na planszy do Go, wpadł na dwuwymiarową siatkę.',
      'Trzy duże kwadraty w rogach mówią skanerowi, gdzie jest kod i jak jest obrócony. Dzięki korekcji błędów na najwyższym poziomie odczyt działa nawet przy ok. 30% zniszczenia — dlatego na środek można wstawić logo.',
      'Denso nie egzekwowało patentu, więc każdy mógł używać QR za darmo.',
    ],
    src: 'Denso Wave, QRcode.com; ISO/IEC 18004',
  },
  {
    id: 't-centra-danych', cat: 'tech', topic: 'Głodne centra danych',
    teaser: 'Centra danych zużywają już tyle prądu co cała Francja — a do 2030 r. ma być ponad dwa razy więcej.',
    nums: [{ v: '~415 TWh', l: 'zużycie w 2024 r.' }, { v: '~1,5%', l: 'światowego prądu' }, { v: '~945 TWh', l: 'prognoza na 2030 r.' }],
    body: [
      'Według Międzynarodowej Agencji Energetycznej (raport „Energy and AI”, 2025) centra danych zużyły w 2024 r. ok. 415 TWh — ok. 1,5% światowego prądu.',
      'Główny powód wzrostu to sztuczna inteligencja: serwery z akceleratorami zużywają dużo więcej energii i potrzebują intensywnego chłodzenia. Prognoza IEA na 2030 r.: ok. 945 TWh.',
      'Dla porównania: Polska zużywa rocznie ok. 170 TWh prądu.',
    ],
    src: 'IEA, Energy and AI 2025; PSE',
  },

  // ═════════ PACZKA 2 (2026-11-17) ═════════
  // ───────── ZDROWIE ─────────
  {
    id: 'z2-ekran-sen', cat: 'zdrowie', topic: 'Ekran przed snem',
    teaser: 'Czytanie z tabletu przed snem przesuwa zegar biologiczny tak, że rano czujesz się, jakbyś spał krócej.',
    nums: [],
    body: [
      'Chang i in. (PNAS 2015) przez 5 wieczorów dawali badanym do czytania przez 4 godziny przed snem **tablet albo papierową książkę**, a potem zamieniali grupy.',
      'Po tablecie wieczorny wyrzut melatoniny był o **ok. 55% mniejszy**, zasypianie trwało ok. 10 minut dłużej, było mniej snu REM, a rano badani byli mniej czujni.',
      'Najsilniej działa jasne, niebieskawe światło **z bliska** — dokładnie to, które mierzą komórki z melanopsyną. Telewizor po drugiej stronie pokoju działa dużo słabiej niż telefon przy twarzy.',
      'Pomaga tryb nocny, przyciemniony ekran i odłożenie telefonu na **ostatnie 30–60 minut**. Treść też ma znaczenie: emocjonujące scrollowanie pobudza bardziej niż sam ekran.',
    ],
    src: 'Chang i in., PNAS 2015',
  },
  {
    id: 'z2-spacer-po-jedzeniu', cat: 'zdrowie', topic: 'Spacer po obiedzie',
    teaser: 'Już 2–5 minut spaceru po jedzeniu łagodzi skok cukru we krwi.',
    nums: [],
    body: [
      'Buffey i in. (Sports Medicine 2022) zebrali 7 badań, w których ludzie po posiłku **siedzieli, stali albo krótko chodzili**, i mierzyli im poziom cukru.',
      'Lekki spacer, nawet **2–5 minut** w ciągu godziny po jedzeniu, wyraźnie obniżał szczyt glukozy i insuliny w porównaniu z siedzeniem. Samo stanie dawało mniejszy efekt.',
      'Pracujące mięśnie nóg zabierają glukozę z krwi **bez dodatkowej insuliny**. To najbardziej przydaje się osobom z insulinoopornością i cukrzycą.',
      'Najlepiej ruszyć się w ciągu **60–90 minut** od posiłku, gdy cukier rośnie najszybciej. Wystarczy zmywanie, krótki spacer z psem albo schody.',
    ],
    src: 'Buffey i in., Sports Medicine 2022',
  },
  {
    id: 'z2-ruch-depresja', cat: 'zdrowie', topic: 'Ruch na nastrój',
    teaser: 'Największy przegląd badań wyszedł z wnioskiem, że ruch działa na depresję mocniej niż popularne leki czy rozmowa z terapeutą.',
    nums: [],
    body: [
      'Singh i in. (British Journal of Sports Medicine 2023) zebrali 97 przeglądów obejmujących **1 039 badań** i ok. 128 tysięcy osób — to największe takie zestawienie.',
      'Aktywność fizyczna zmniejszała objawy depresji, lęku i stresu średnio **ok. 1,5 raza skuteczniej** niż terapia rozmową czy najczęściej stosowane leki.',
      'Najlepsze efekty dawał ruch o średniej i wysokiej intensywności, **już po 12 tygodniach**. Krótsze programy działały lepiej niż bardzo długie — prawdopodobnie łatwiej je było utrzymać.',
      'To nie znaczy, że trzeba odstawić leczenie — ruch **świetnie je uzupełnia**. Liczy się każdy rodzaj: marsz, siłownia, joga, taniec.',
    ],
    src: 'Singh i in., British Journal of Sports Medicine 2023',
  },
  {
    id: 'z2-relacje', cat: 'zdrowie', topic: 'Ludzie przedłużają życie',
    teaser: 'Silne więzi z ludźmi wpływają na długość życia tak mocno jak rzucenie palenia.',
    nums: [],
    body: [
      'Holt-Lunstad i in. (PLoS Medicine 2010) przeanalizowali 148 badań, w których **ok. 308 tysięcy osób** obserwowano średnio przez 7,5 roku.',
      'Osoby z silnymi relacjami społecznymi miały **o ok. 50% większą szansę** przeżycia okresu badania niż osoby osamotnione.',
      'Efekt był porównywalny z **rzuceniem palenia** i większy niż z otyłością czy brakiem ruchu. Samotność podnosi poziom hormonów stresu i nasila stany zapalne.',
      'Najdłuższe badanie szczęścia — **Harvard Study of Adult Development**, prowadzone od 1938 r. — doszło do podobnego wniosku: najlepiej przewiduje zdrową starość jakość relacji, nie pieniądze ani cholesterol.',
    ],
    src: 'Holt-Lunstad i in., PLoS Medicine 2010',
  },
  {
    id: 'z2-orzechy', cat: 'zdrowie', topic: 'Garść orzechów',
    teaser: 'Garść orzechów dziennie wiąże się z niższym ryzykiem przedwczesnej śmierci aż o jedną piątą.',
    nums: [],
    body: [
      'Aune i in. (BMC Medicine 2016) zebrali 20 badań obserwacyjnych z **ponad 800 tysiącami** uczestników z różnych krajów.',
      'Osoby jedzące ok. 28 g orzechów dziennie (mała garść) miały **o 22% niższe ryzyko** zgonu z dowolnej przyczyny i o 21% niższe ryzyko chorób serca niż te, które ich nie jadły.',
      'Garść to ok. 170 kcal, ale też **zdrowe tłuszcze**, błonnik, magnez i witamina E. Mimo kaloryczności osoby jedzące orzechy nie tyły bardziej — orzechy dobrze sycą.',
      'Najlepiej niesolone i nieprażone w cukrze. Działały różne rodzaje: włoskie, laskowe, migdały, a nawet **orzeszki ziemne**, które botanicznie są strączkami.',
    ],
    src: 'Aune i in., BMC Medicine 2016',
  },
  {
    id: 'z2-witamina-d', cat: 'zdrowie', topic: 'Zimowa witamina D',
    teaser: 'Od października do marca słońce w Polsce jest za nisko, żeby skóra wytworzyła witaminę D.',
    nums: [],
    body: [
      'Witamina D powstaje w skórze pod wpływem promieni UVB. Polska leży na ok. **50° szerokości północnej**, więc od października do marca słońce stoi tak nisko, że UVB prawie nie przechodzi przez atmosferę.',
      'Dlatego polskie wytyczne (aktualizacja 2023) zalecają dorosłym **1000–2000 j.m. dziennie** od września do kwietnia, a przy małej ilości słońca przez cały rok.',
      'Przed większymi dawkami warto zbadać poziom **25(OH)D** we krwi. Witamina D rozpuszcza się w tłuszczu i odkłada w organizmie, więc da się ją przedawkować.',
      'Latem wystarcza ok. **15 minut na słońcu** z odkrytymi rękami i nogami między 10 a 15, bez kremu z filtrem. Przez szybę to nie działa — szkło zatrzymuje UVB.',
    ],
    src: 'Płudowski i in., Nutrients 2018 / 2023 (wytyczne dla Polski)',
  },
  {
    id: 'z2-jetlag-spoleczny', cat: 'zdrowie', topic: 'Weekendowy jet lag',
    teaser: 'Spanie do południa w weekend działa na organizm jak lot przez kilka stref czasowych.',
    nums: [],
    body: [
      'Roenneberg i in. (Current Biology 2012) porównali godziny snu w dni robocze i wolne u **ponad 65 tysięcy osób**. Różnicę nazwali „społecznym jet lagiem”.',
      'Ok. **70% badanych** miało co najmniej godzinę przesunięcia — jakby co weekend lecieli przez strefę czasową i w poniedziałek wracali.',
      'Każda godzina takiego przesunięcia wiązała się z **ok. 33% większą szansą** nadwagi. Najbardziej cierpią „sowy”, którym praca narzuca wczesne wstawanie.',
      'Zegar biologiczny lubi regularność. Wstawanie w weekend **najwyżej godzinę później** niż w tygodniu i poranne światło to najprostszy sposób na lepsze poniedziałki.',
    ],
    src: 'Roenneberg i in., Current Biology 2012',
  },

  // ───────── MEDYCYNA ─────────
  {
    id: 'm2-narkoza', cat: 'medycyna', topic: 'Pierwsza narkoza',
    teaser: 'Do 1846 r. operacje robiono na przytomnych pacjentach — chirurg musiał być przede wszystkim szybki.',
    nums: [],
    body: [
      'Przed anestezją pacjentów przytrzymywano siłą, a najlepsi chirurdzy, jak Robert Liston, amputowali nogę w **niecałe 3 minuty**, żeby skrócić cierpienie.',
      '**16 października 1846 r.** w Bostonie dentysta William Morton uśpił eterem pacjenta, któremu chirurg John Warren usunął guz szyi. Pacjent nic nie czuł.',
      'Warren powiedział do widowni: „Panowie, to nie jest humbug”. Sala, w której to się stało, do dziś nazywa się **Ether Dome**. W ciągu kilku miesięcy narkoza trafiła do szpitali w Europie.',
      'Rok później w Edynburgu wprowadzono **chloroform**. Upowszechnił się, gdy w 1853 r. podano go królowej Wiktorii przy porodzie.',
    ],
    src: 'Massachusetts General Hospital, Ether Dome; Wood Library-Museum of Anesthesiology',
  },
  {
    id: 'm2-semmelweis', cat: 'medycyna', topic: 'Lekarz od mycia',
    teaser: 'Lekarz, który kazał myć ręce przed porodem i zmniejszył śmiertelność matek dziewięć razy, został wyśmiany.',
    nums: [],
    body: [
      'Ignaz Semmelweis w wiedeńskim szpitalu zauważył, że na oddziale prowadzonym przez lekarzy gorączka połogowa zabijała **wielokrotnie więcej matek** niż na oddziale położnych. Lekarze przychodzili tam prosto z sekcji zwłok.',
      'Przełomem była śmierć kolegi, który zaciął się przy sekcji i zmarł z objawami jak u matek. Semmelweis uznał, że lekarze przenoszą na rękach **„cząstki trupie”**.',
      'W **1847 r.** wprowadził mycie rąk w roztworze wapna chlorowanego. Śmiertelność spadła z ok. 18% do ok. 2% w ciągu kilku miesięcy.',
      'Środowisko lekarskie odrzuciło jego pomysł — nikt jeszcze nie znał bakterii. Semmelweis zmarł w 1865 r. w zakładzie dla psychicznie chorych. Kilkanaście lat później **Pasteur i Lister** potwierdzili, że miał rację.',
    ],
    src: 'Semmelweis, Die Ätiologie… 1861; Best & Neuhauser, BMJ Quality & Safety 2004',
  },
  {
    id: 'm2-genom', cat: 'medycyna', topic: 'Cena twojego genomu',
    teaser: 'Pierwsze odczytanie ludzkiego DNA kosztowało miliardy dolarów. Dziś to cena dobrego telefonu.',
    nums: [],
    body: [
      'Projekt Poznania Genomu Człowieka trwał 13 lat (1990–2003) i kosztował **ok. 2,7 mld dolarów**. Odczytano ok. 3 miliardy „liter” (par zasad) DNA.',
      'Dzięki nowym sekwenatorom cena spadła szybciej niż ceny układów scalonych w prawie Moore’a — dziś pełny genom kosztuje **kilkaset dolarów** i trwa ok. doby.',
      'Ludzie różnią się genetycznie zaledwie o **ok. 0,1%**. A geny kodujące białka to tylko ok. 1–2% całego DNA — reszta to m.in. przełączniki, które decydują, kiedy dany gen działa.',
      'Według NHGRI wydrukowany ludzki genom zapełniłby **ok. 200 tomów** grubości tysiącstronicowej książki telefonicznej.',
    ],
    src: 'NHGRI, The Cost of Sequencing a Human Genome',
  },
  {
    id: 'm2-polio', cat: 'medycyna', topic: 'Patent na Słońce',
    teaser: 'Wynalazca szczepionki na polio nie opatentował jej — i dziś tę chorobę prawie wytępiono.',
    nums: [],
    body: [
      'Polio co roku paraliżowało dziesiątki tysięcy dzieci; najciężej chorzy oddychali tylko dzięki **„żelaznym płucom”** — metalowym komorom, w których leżeli całymi miesiącami.',
      'W **1955 r.** ogłoszono, że szczepionka Jonasa Salka działa — w całych Stanach biły dzwony. Zapytany w telewizji o patent, Salk odpowiedział: „Ludzie. Nie ma patentu. Czy można opatentować Słońce?”.',
      'Pierwszą doustną szczepionkę przetestował już w 1950 r. polski wirusolog **Hilary Koprowski**. Upowszechniła się wersja Alberta Sabina — kropla na kostce cukru, dzięki której dało się szczepić masowo.',
      'W 1988 r. notowano ok. 350 tysięcy przypadków rocznie. Dziś dzikie polio występuje już tylko w **Pakistanie i Afganistanie** — spadek o ponad 99%.',
    ],
    src: 'WHO / Global Polio Eradication Initiative',
  },
  {
    id: 'm2-sluch', cat: 'medycyna', topic: 'Słuch nie odrasta',
    teaser: 'Komórki, którymi słyszysz, nie odrastają — każdy głośny koncert może zabrać ich trochę na zawsze.',
    nums: [],
    body: [
      'W ślimaku każdego ucha jest **ok. 16 tysięcy komórek rzęsatych**, które zamieniają drgania w sygnał nerwowy. U ptaków i ryb odrastają, u ssaków — nie.',
      'Według NIOSH bezpieczny poziom to **85 dB przez 8 godzin**. Każde +3 dB skraca bezpieczny czas o połowę: 100 dB (głośny koncert, słuchawki na maksa) to ok. 15 minut.',
      'Szum w uszach po imprezie to sygnał, że część komórek została uszkodzona. Nawet gdy słuch „wróci” następnego dnia, mogą zostać **trwale zniszczone połączenia nerwowe** — tzw. ukryty niedosłuch.',
      'Zatyczki koncertowe obniżają głośność o **ok. 15–20 dB**, nie psując brzmienia. W telefonie warto włączyć limit głośności w słuchawkach.',
    ],
    src: 'NIOSH Criteria for a Recommended Standard: Occupational Noise Exposure 1998',
  },
  {
    id: 'm2-mikrobiom', cat: 'medycyna', topic: 'Bakterie w nas',
    teaser: 'Słynne „10 razy więcej bakterii niż komórek ciała” to mit — prawdziwy stosunek jest prawie jeden do jednego.',
    nums: [],
    body: [
      'Liczba „10 bakterii na 1 komórkę” pochodziła z szacunku z lat 70. Sender, Fuchs i Milo (PLoS Biology 2016) **przeliczyli ją dokładnie**.',
      'Wyszło ok. **38 bilionów bakterii** (głównie w jelicie grubym) wobec ok. 30 bilionów ludzkich komórek — z czego większość to czerwone krwinki. Stosunek jest prawie jeden do jednego.',
      'Wszystkie te bakterie ważą razem **ok. 0,2 kg**. Przy każdym wypróżnieniu tracimy sporą ich część, więc stosunek zmienia się w ciągu dnia.',
      'Mikrobiom trawi błonnik, którego sami nie umiemy rozłożyć, i wytwarza z niego **krótkołańcuchowe kwasy tłuszczowe** — paliwo dla komórek jelita. Dlatego dieta bogata w warzywa i strączki służy też bakteriom.',
    ],
    src: 'Sender, Fuchs & Milo, PLoS Biology 2016',
  },
  {
    id: 'm2-przeszczep-serca', cat: 'medycyna', topic: 'Serce od dawcy',
    teaser: 'Pierwszy pacjent z przeszczepionym sercem żył 18 dni. Dziś połowa biorców żyje ponad 12 lat.',
    nums: [],
    body: [
      'Christiaan Barnard przeszczepił serce 53-letniemu Louisowi Washkansky’emu **3 grudnia 1967 r.** w Kapsztadzie. Operacja się udała, ale pacjent zmarł po 18 dniach na zapalenie płuc — leki przeciw odrzuceniu osłabiały odporność.',
      'W Polsce pierwszy udany przeszczep serca przeprowadził zespół **Zbigniewa Religi** w Zabrzu 5 listopada 1985 r. Słynne zdjęcie zmęczonego Religi przy monitorach po 23-godzinnej operacji obiegło świat.',
      'Przełomem była **cyklosporyna** (lata 80.) — lek, który hamuje odrzucanie przeszczepu, nie wyłączając całej odporności.',
      'Dziś mediana przeżycia po przeszczepie serca to **ok. 12 lat**, a wielu pacjentów żyje ponad 20.',
    ],
    src: 'ISHLT Registry; Śląskie Centrum Chorób Serca',
  },

  // ───────── MATERIAŁY ─────────
  {
    id: 'mat2-szklo-nie-plynie', cat: 'materialy', topic: 'Szkło nie płynie',
    teaser: 'Stare szyby nie są grubsze u dołu dlatego, że szkło „spływa”. To mit.',
    nums: [{ v: '~10³² lat', l: 'tyle trwałoby zauważalne „płynięcie” szkła' }, { v: '13,8 mld lat', l: 'wiek wszechświata dla porównania' }],
    body: [
      'Popularna teoria mówi, że szkło to bardzo gęsta ciecz i po stuleciach spływa w dół. Zanotto (American Journal of Physics 1998) policzył lepkość szkła katedralnego w temperaturze pokojowej.',
      'Wyszło, że na widoczne odkształcenie trzeba by czekać ok. 10³² lat — nieporównanie dłużej niż istnieje wszechświat.',
      'Nierówne szyby to efekt dawnej produkcji (szkło wydmuchiwane i rozkręcane w tarczę miało różną grubość). Szklarze często wstawiali je grubszą krawędzią w dół, bo tak było stabilniej — ale zdarzają się też odwrotnie.',
    ],
    src: 'Zanotto, American Journal of Physics 1998',
  },
  {
    id: 'mat2-teflon', cat: 'materialy', topic: 'Teflon z przypadku',
    teaser: 'Teflon odkryto, bo butla z gazem chłodniczym okazała się „pusta”, choć ważyła tyle co pełna.',
    nums: [{ v: '1938', l: 'odkrycie PTFE' }, { v: '~0,05', l: 'współczynnik tarcia — jak lód po lodzie' }],
    body: [
      'Roy Plunkett z DuPonta pracował nad nowymi gazami do lodówek. Pewnego dnia z butli nic nie wyleciało, a jej waga się zgadzała. Po rozcięciu znalazł w środku biały, śliski proszek.',
      'Gaz sam spolimeryzował w politetrafluoroetylen (PTFE). Ma jeden z najniższych współczynników tarcia wśród ciał stałych, nie reaguje z prawie niczym i wytrzymuje ok. 260 °C.',
      'Zanim trafił na patelnie (lata 50.), użyto go w projekcie Manhattan do uszczelek odpornych na żrący sześciofluorek uranu.',
    ],
    src: 'American Chemical Society; Science History Institute',
  },
  {
    id: 'mat2-rzepy', cat: 'materialy', topic: 'Rzepy z łopianu',
    teaser: 'Rzepy na butach wymyślił inżynier, któremu po spacerze z psem trudno było wyczyścić sierść.',
    nums: [{ v: '1941', l: 'spacer w Alpach' }, { v: '1955', l: 'patent' }],
    body: [
      'Szwajcar George de Mestral po spacerze z psem obejrzał pod mikroskopem przyczepione owoce łopianu. Zobaczył setki małych haczyków, które chwytają pętelki w tkaninie i sierści.',
      'Odtworzenie tego w nylonie zajęło mu ok. 10 lat. Patent dostał w 1955 r., a nazwa Velcro powstała z francuskich słów velours (welur) i crochet (haczyk).',
      'To klasyczny przykład biomimetyki — kopiowania rozwiązań z natury. Rzepy trafiły m.in. do skafandrów astronautów programu Apollo.',
    ],
    src: 'Velcro Companies; Smithsonian Magazine',
  },
  {
    id: 'mat2-nierdzewna', cat: 'materialy', topic: 'Samonaprawiająca się stal',
    teaser: 'Stal nierdzewna rdzewieje — tyle że jej rdza tworzy niewidzialną zbroję, która sama się odbudowuje.',
    nums: [{ v: '≥ 10,5%', l: 'chromu w stali nierdzewnej' }, { v: '1–3 nm', l: 'grubość ochronnej warstwy' }, { v: '1913', l: 'Sheffield, Harry Brearley' }],
    body: [
      'Gdy w stali jest co najmniej 10,5% chromu, na powierzchni tworzy się warstewka tlenku chromu grubości kilku nanometrów — niewidoczna i szczelna.',
      'Po zarysowaniu chrom z głębi od razu reaguje z tlenem z powietrza i warstwa odbudowuje się w ciągu chwil. Zwykła rdza żelaza jest za to porowata i odpada płatami, odsłaniając kolejne warstwy.',
      'Harry Brearley w 1913 r. szukał stali na lufy karabinów. Zauważył, że jego próbki z chromem nie rdzewieją w odpadkach laboratorium — pierwszy zastosował je w nożach.',
    ],
    src: 'Outokumpu / British Stainless Steel Association; Royal Society of Chemistry',
  },
  {
    id: 'mat2-perowskity', cat: 'materialy', topic: 'Perowskitowe ogniwa',
    teaser: 'Nowy materiał na panele słoneczne w 15 lat dogonił krzem, nad którym pracowano pół wieku — a ważną rolę grają w nim Polacy.',
    nums: [{ v: '3,8% → 26%', l: 'sprawność ogniwa: 2009 → 2024' }, { v: '~34%', l: 'rekord tandemu perowskit + krzem' }],
    body: [
      'Perowskity to kryształy o konkretnej strukturze, które świetnie pochłaniają światło. Pierwsze ogniwo (Kojima i in., 2009) miało sprawność 3,8%. Dziś laboratoryjne pojedyncze ogniwa przekraczają 26%, a tandemy z krzemem ok. 34%.',
      'Można je drukować z roztworu na cienkiej folii, więc panele mogą być lekkie i elastyczne. Olga Malinkiewicz z polskiej firmy Saule Technologies opracowała metodę ich druku atramentowego.',
      'Największy problem to trwałość — perowskity niszczą się pod wpływem wilgoci i ciepła. Nad tym pracuje dziś większość laboratoriów.',
    ],
    src: 'NREL Best Research-Cell Efficiency Chart; Kojima i in., JACS 2009',
  },
  {
    id: 'mat2-wulkanizacja', cat: 'materialy', topic: 'Guma z pieca',
    teaser: 'Zanim ktoś przypadkiem upuścił kauczuk na gorący piec, gumowe buty topiły się latem i pękały zimą.',
    nums: [{ v: '1839', l: 'odkrycie wulkanizacji' }, { v: '1844', l: 'patent Goodyeara' }],
    body: [
      'Naturalny kauczuk był lepki w upał i kruchy na mrozie. Charles Goodyear latami próbował go „poprawić”, popadając w długi.',
      'W 1839 r. upuścił mieszankę kauczuku z siarką na rozgrzany piec. Zamiast się stopić, zwęgliła się po brzegach i zrobiła sprężysta. Siarka połączyła łańcuchy polimeru mostkami — to wulkanizacja.',
      'Goodyear zmarł w długach i nie ma nic wspólnego z firmą oponiarską — nazwano ją na jego cześć 38 lat po jego śmierci.',
    ],
    src: 'American Chemical Society; Goodyear Tire & Rubber Company history',
  },
  {
    id: 'mat2-najczarniejsze', cat: 'materialy', topic: 'Najczarniejsza czerń',
    teaser: 'Istnieje powłoka tak czarna, że pomalowany nią przedmiot wygląda jak dziura w rzeczywistości.',
    nums: [{ v: '99,965%', l: 'światła pochłania Vantablack' }, { v: '99,995%', l: 'rekord MIT (2019)' }],
    body: [
      'Vantablack (2014) to „las” pionowych nanorurek węglowych. Światło wpada między nie, odbija się wiele razy i zostaje pochłonięte — wraca tylko ok. 0,035%.',
      'Pomalowany przedmiot traci cienie i kształt — wygląda jak płaska, czarna plama. W 2019 r. zespół MIT pokazał materiał pochłaniający ok. 99,995% światła.',
      'Takie powłoki trafiają do teleskopów i kamer, gdzie zbłąkane światło psuje obraz. Prawa do artystycznego użycia Vantablacku wykupił Anish Kapoor, co wywołało głośny spór artystów.',
    ],
    src: 'Surrey NanoSystems; Cui i in., ACS Applied Materials & Interfaces 2019',
  },

  // ───────── KOSMOS ─────────
  {
    id: 'k2-olympus', cat: 'kosmos', topic: 'Góra na Marsie',
    teaser: 'Najwyższa góra Układu Słonecznego jest prawie trzy razy wyższa od Everestu i szeroka jak Polska.',
    nums: [{ v: '~22 km', l: 'wysokość Olympus Mons' }, { v: '~600 km', l: 'średnica podstawy' }, { v: '8,8 km', l: 'Mount Everest' }],
    body: [
      'Olympus Mons to wulkan tarczowy na Marsie. Wznosi się ok. 22 km ponad otaczające równiny, a jego podstawa ma średnicę ok. 600 km.',
      'Mógł urosnąć tak bardzo, bo Mars nie ma przesuwających się płyt tektonicznych — magma przez miliony lat wypływała w tym samym miejscu. Do tego słabsza grawitacja pozwala górom być wyższymi.',
      'Zbocza są tak łagodne (średnio ok. 5°), że stojąc na nim, nie zauważyłbyś, że jesteś na górze — szczyt kryłby się za horyzontem.',
    ],
    src: 'NASA / ESA Mars Express',
  },
  {
    id: 'k2-czarna-dziura', cat: 'kosmos', topic: 'Zdjęcie czarnej dziury',
    teaser: 'Żeby sfotografować czarną dziurę, trzeba było zamienić całą Ziemię w jeden teleskop.',
    nums: [{ v: '2019', l: 'pierwsze zdjęcie (M87*)' }, { v: '6,5 mld', l: 'mas Słońca' }, { v: '55 mln', l: 'lat świetlnych od nas' }],
    body: [
      'Event Horizon Telescope połączył radioteleskopy na kilku kontynentach. Dzięki zsynchronizowaniu ich zegarami atomowymi działały jak jedna antena wielkości Ziemi.',
      'W 2019 r. pokazano „cień” czarnej dziury w galaktyce M87: ma masę ok. 6,5 mld Słońc i leży 55 mln lat świetlnych od nas. Dane były tak duże, że dyski z nimi wożono samolotami — szybciej niż przez internet.',
      'W 2022 r. pokazano Sagittarius A* — czarną dziurę w centrum naszej Galaktyki, o masie ok. 4 mln Słońc.',
    ],
    src: 'Event Horizon Telescope Collaboration, ApJ Letters 2019 i 2022',
  },
  {
    id: 'k2-smieci', cat: 'kosmos', topic: 'Śmieci na orbicie',
    teaser: 'Wokół Ziemi krąży ponad milion kawałków śmieci większych od paznokcia — każdy szybszy od kuli z karabinu.',
    nums: [{ v: '~36 500', l: 'obiektów > 10 cm' }, { v: '~1 mln', l: 'od 1 do 10 cm' }, { v: '~130 mln', l: 'od 1 mm do 1 cm' }],
    body: [
      'Według ESA na orbicie jest ok. 36 500 obiektów większych niż 10 cm (śledzonych radarami), ok. miliona o wielkości 1–10 cm i ok. 130 milionów mniejszych.',
      'Przy prędkościach ok. 7–8 km/s nawet kawałek farby może wybić dziurę w szybie stacji. ISS kilka razy w roku wykonuje manewry unikania.',
      'Donald Kessler w 1978 r. ostrzegł przed reakcją łańcuchową: zderzenia tworzą odłamki, które powodują kolejne zderzenia. Dlatego nowe satelity muszą umieć same zejść z orbity.',
    ],
    src: 'ESA Space Environment Report; Kessler & Cour-Palais, JGR 1978',
  },
  {
    id: 'k2-merkury', cat: 'kosmos', topic: 'Upalno-mroźny Merkury',
    teaser: 'Na Merkurym od wschodu do wschodu Słońca mijają dwa jego lata.',
    nums: [{ v: '176 dni', l: 'od wschodu do wschodu Słońca' }, { v: '88 dni', l: 'rok' }, { v: '430 / −180 °C', l: 'dzień / noc' }],
    body: [
      'Merkury obraca się wokół osi raz na 59 ziemskich dni, a okrąża Słońce w 88 dni. Te dwa ruchy razem sprawiają, że doba słoneczna (od wschodu do wschodu) trwa 176 dni — dokładnie dwa jego lata.',
      'Bez atmosfery, która trzymałaby ciepło, dzień nagrzewa się do ok. 430 °C, a noc schładza do ok. −180 °C.',
      'Mimo to w kraterach przy biegunach, gdzie nigdy nie dociera światło, sonda MESSENGER znalazła lód wodny.',
    ],
    src: 'NASA Mercury Fact Sheet; NASA MESSENGER',
  },
  {
    id: 'k2-lod-ksiezyc', cat: 'kosmos', topic: 'Lód na Księżycu',
    teaser: 'Na Księżycu są miejsca, gdzie Słońce nie zajrzało od miliardów lat — i właśnie tam jest lód.',
    nums: [{ v: '2018', l: 'potwierdzenie lodu wodnego' }, { v: '~−240 °C', l: 'w wiecznie zacienionych kraterach' }],
    body: [
      'Oś Księżyca jest prawie prostopadła do płaszczyzny jego orbity, więc dna niektórych kraterów przy biegunach są wiecznie w cieniu.',
      'Sonda LRO zmierzyła tam ok. −240 °C — jedne z najzimniejszych miejsc w Układzie Słonecznym. W 2018 r. dane z indyjskiej sondy Chandrayaan-1 potwierdziły odsłonięty lód wodny (Li i in., PNAS).',
      'Dlatego program Artemis celuje w biegun południowy: woda to picie, tlen i paliwo rakietowe na miejscu, bez wożenia z Ziemi.',
    ],
    src: 'Li i in., PNAS 2018; NASA LRO Diviner',
  },
  {
    id: 'k2-predkosc', cat: 'kosmos', topic: 'Pędzisz przez kosmos',
    teaser: 'Siedząc w miejscu, lecisz wokół Słońca szybciej niż jakakolwiek rakieta z ludźmi.',
    nums: [{ v: '~30 km/s', l: 'Ziemia wokół Słońca' }, { v: '~230 km/s', l: 'Słońce wokół centrum Galaktyki' }, { v: '~230 mln lat', l: 'jeden „rok galaktyczny”' }],
    body: [
      'Ziemia okrąża Słońce z prędkością ok. 30 km/s, czyli ok. 107 tysięcy km/h. W czasie czytania tego zdania przesunąłeś się o ok. 150 km.',
      'Słońce z całym Układem krąży wokół środka Drogi Mlecznej z prędkością ok. 230 km/s. Jedno okrążenie trwa ok. 230 milionów lat.',
      'Poprzednim razem, gdy byliśmy w tym miejscu Galaktyki, na Ziemi pojawiały się pierwsze dinozaury.',
    ],
    src: 'NASA; Reid i in., Astrophysical Journal 2014',
  },

  // ───────── ŚWIAT WOKÓŁ ─────────
  {
    id: 's2-pletwal', cat: 'swiat', topic: 'Serce płetwala',
    teaser: 'Serce płetwala błękitnego potrafi bić tylko dwa razy na minutę.',
    nums: [{ v: '~2/min', l: 'tętno przy nurkowaniu' }, { v: '~180 kg', l: 'waga serca' }, { v: '~30 m', l: 'długość zwierzęcia' }],
    body: [
      'Goldbogen i in. (PNAS 2019) przyczepili czujnik EKG do płetwala błękitnego. Podczas nurkowania jego serce zwalniało do 2 uderzeń na minutę, a przy wynurzeniu przyspieszało do ok. 37.',
      'Serce płetwala waży ok. 180 kg, a całe zwierzę osiąga ok. 30 m długości i ponad 100 ton. To największe zwierzę, jakie kiedykolwiek żyło — większe od każdego dinozaura.',
      'Badacze sądzą, że płetwale pracują blisko granicy możliwości serca — dlatego większe zwierzę mogłoby już nie dać rady.',
    ],
    src: 'Goldbogen i in., PNAS 2019',
  },
  {
    id: 's2-osmiornica', cat: 'swiat', topic: 'Mózg w ramionach',
    teaser: 'Większość neuronów ośmiornicy siedzi w jej ramionach — każde ramię „myśli” trochę samo.',
    nums: [{ v: '~500 mln', l: 'neuronów ośmiornicy' }, { v: '~2/3', l: 'z nich w ramionach' }],
    body: [
      'Ośmiornica ma ok. 500 milionów neuronów — mniej więcej tyle co pies. Ale ok. dwóch trzecich z nich jest w ośmiu ramionach, a nie w mózgu.',
      'Ramiona same smakują przyssawkami, chwytają i mogą wykonywać ruchy nawet po odcięciu od mózgu. Mózg wydaje ogólne polecenia, szczegóły załatwiają ramiona.',
      'Ośmiornice odkręcają słoiki, uciekają z akwariów i rozpoznają ludzi. Ich ostatni wspólny przodek z nami żył ok. 600 mln lat temu — inteligencja wyewoluowała u nich zupełnie niezależnie.',
    ],
    src: 'Hochner, Current Biology 2012; Godfrey-Smith, „Other Minds” 2016',
  },
  {
    id: 's2-niesporczaki', cat: 'swiat', topic: 'Niezniszczalne niesporczaki',
    teaser: 'Półmilimetrowe zwierzątko przeżyło lot w otwartym kosmosie bez żadnej ochrony.',
    nums: [{ v: '~0,5 mm', l: 'długość niesporczaka' }, { v: '2007', l: 'przeżyły próżnię kosmiczną' }, { v: '~5 000 Gy', l: 'dawka promieniowania, którą znoszą' }],
    body: [
      'Niesporczaki żyją m.in. w mchu na drzewach i murach. Gdy wysychają, zwijają się w „beczułkę”, zatrzymują metabolizm i potrafią tak przetrwać latami.',
      'W 2007 r. w misji FOTON-M3 wystawiono je na próżnię i promieniowanie kosmiczne. Po powrocie część się ożywiła i rozmnożyła (Jönsson i in., Current Biology 2008).',
      'Znoszą promieniowanie ok. 1000 razy silniejsze niż dawka śmiertelna dla człowieka. Pomaga im m.in. białko Dsup, które osłania DNA.',
    ],
    src: 'Jönsson i in., Current Biology 2008; Hashimoto i in., Nature Communications 2016',
  },
  {
    id: 's2-dno-oceanu', cat: 'swiat', topic: 'Nieznane dno',
    teaser: 'Mamy dokładniejsze mapy Marsa niż dna naszych oceanów.',
    nums: [{ v: '~26%', l: 'dna oceanów zmapowane dokładnie' }, { v: '~11 km', l: 'Rów Mariański' }, { v: '2030', l: 'cel projektu Seabed 2030' }],
    body: [
      'Oceany pokrywają ok. 71% Ziemi, ale według projektu Seabed 2030 tylko ok. jednej czwartej ich dna zmapowano w wysokiej rozdzielczości (sonarem ze statku).',
      'Satelity mierzą dno pośrednio, przez wybrzuszenia powierzchni wody — to daje mapę z dokładnością kilku kilometrów. Mars ma mapy z dokładnością do metrów.',
      'Na Księżycu stanęło 12 osób, a na dnie Rowu Mariańskiego (ok. 11 km głębokości) bywa niewiele więcej — każda wyprawa przynosi nowe gatunki.',
    ],
    src: 'Nippon Foundation–GEBCO Seabed 2030',
  },
  {
    id: 's2-bursztyn', cat: 'swiat', topic: 'Bałtyckie złoto',
    teaser: 'Bursztyn z polskiej plaży to żywica drzew, które rosły tu, gdy po Ziemi chodziły jeszcze dziwne pierwsze ssaki.',
    nums: [{ v: '~40 mln lat', l: 'wiek bursztynu bałtyckiego' }, { v: '~90%', l: 'światowych złóż w rejonie Bałtyku' }],
    body: [
      'Bursztyn bałtycki to skamieniała żywica drzew iglastych z lasów, które ok. 40–45 milionów lat temu rosły w północnej Europie. Rzeki i lodowce przeniosły ją w rejon dzisiejszego Bałtyku.',
      'Ok. 90% wydobywalnych złóż bursztynu na świecie jest w rejonie Bałtyku, głównie w obwodzie kaliningradzkim. Po sztormach można go znaleźć na plażach od Helu po Świnoujście.',
      'W bursztynie zachowały się owady, pająki, a nawet pióra — z detalami widocznymi pod mikroskopem. Prawdziwy bursztyn pływa w mocno osolonej wodzie i elektryzuje się po potarciu.',
    ],
    src: 'Muzeum Bursztynu w Gdańsku; Weitschat & Wichard, „Atlas of Plants and Animals in Baltic Amber”',
  },
  {
    id: 's2-platek-sniegu', cat: 'swiat', topic: 'Płatek śniegu',
    teaser: 'Śnieg jest przezroczysty — biały jest tylko dlatego, że rozprasza światło.',
    nums: [{ v: '~10¹⁸', l: 'cząsteczek wody w płatku' }, { v: '1885', l: 'pierwsze zdjęcie płatka' }],
    body: [
      'Wilson Bentley w 1885 r. jako pierwszy sfotografował płatek śniegu przez mikroskop. Do końca życia zrobił ponad 5 000 zdjęć i nie znalazł dwóch identycznych.',
      'Płatek ma ok. 10¹⁸ cząsteczek wody, a każdy spada inną drogą przez różną temperaturę i wilgotność. Kształt ramion zależy od warunków — w ok. −15 °C rosną najpiękniejsze gwiazdki.',
      'Pojedynczy kryształ lodu jest przezroczysty. Śnieg jest biały, bo miliony ścianek kryształów odbijają i rozpraszają wszystkie kolory światła po równo.',
    ],
    src: 'Libbrecht, Caltech, SnowCrystals.com; Jericho Historical Society (W. Bentley)',
  },

  // ───────── LIFEHACKI ─────────
  {
    id: 'l2-jesli-to', cat: 'lifehacki', topic: 'Plan „jeśli–to”',
    teaser: 'Jedno zdanie w formie „jeśli X, to zrobię Y” wyraźnie zwiększa szansę, że naprawdę coś zrobisz.',
    nums: [{ v: '94', l: 'badań w metaanalizie' }, { v: 'd = 0,65', l: 'średni do dużego efekt' }],
    body: [
      'Gollwitzer i Sheeran (2006) zebrali 94 badania z ponad 8 tysiącami uczestników. Porównywali ludzi, którzy tylko mieli cel („będę ćwiczyć”), z tymi, którzy dopisali plan „jeśli–to”.',
      'Przykład: „Jeśli jest poniedziałek po pracy, to od razu idę na siłownię, zanim usiądę”. Taki plan dawał średni do dużego efekt (d = 0,65) na realizację celu.',
      'Działa, bo decyzja zapada wcześniej — sytuacja sama uruchamia działanie, bez potrzeby siły woli. Dobrze łączy się z zadaniami z terminem w appce.',
    ],
    src: 'Gollwitzer & Sheeran, Advances in Experimental Social Psychology 2006',
  },
  {
    id: 'l2-spacer-kreatywnosc', cat: 'lifehacki', topic: 'Spacer na pomysły',
    teaser: 'Nie masz pomysłu? Wyjdź na spacer — w badaniu Stanforda dawało to średnio 60% więcej kreatywnych odpowiedzi.',
    nums: [{ v: '+60%', l: 'kreatywnych pomysłów podczas marszu' }, { v: '4', l: 'eksperymenty' }],
    body: [
      'Oppezzo i Schwartz (2014) prosili ludzi o wymyślanie nietypowych zastosowań zwykłych przedmiotów — na siedząco albo w trakcie chodzenia.',
      'Podczas marszu (nawet na bieżni w pustym pokoju) badani wymyślali średnio ok. 60% więcej kreatywnych pomysłów. Efekt utrzymywał się chwilę po spacerze.',
      'Chodzenie nie pomagało w zadaniach wymagających jednej poprawnej odpowiedzi — działa na burzę mózgów, nie na rachunki.',
    ],
    src: 'Oppezzo & Schwartz, Journal of Experimental Psychology 2014',
  },
  {
    id: 'l2-temperatura-sypialni', cat: 'lifehacki', topic: 'Chłodna sypialnia',
    teaser: 'Najlepiej śpi się w temperaturze, która w dzień wydawałaby się za zimna.',
    nums: [{ v: '~18 °C', l: 'zalecana temperatura sypialni' }, { v: '~1 °C', l: 'spadek temp. ciała przy zasypianiu' }],
    body: [
      'Żeby zasnąć, ciało musi obniżyć temperaturę wewnętrzną o ok. 1 °C. W ciepłym pokoju jest to trudniejsze, sen jest płytszy i częściej się wybudzamy.',
      'Specjaliści od snu zalecają ok. 16–19 °C w sypialni. Pomaga też ciepły prysznic 1–2 godziny przed snem — rozszerza naczynia w dłoniach i stopach, przez które ciało potem szybciej oddaje ciepło.',
      'Haghayegh i in. (2019) w metaanalizie pokazali, że kąpiel w ciepłej wodzie ok. 1–2 h przed snem skracała zasypianie średnio o ok. 10 minut.',
    ],
    src: 'Okamoto-Mizuno & Mizuno, J. Physiological Anthropology 2012; Haghayegh i in., Sleep Medicine Reviews 2019',
  },
  {
    id: 'l2-66-dni', cat: 'lifehacki', topic: 'Nawyk: 66 dni',
    teaser: 'Nawyk nie tworzy się w 21 dni. Średnio trwa to ponad dwa miesiące — i to dobra wiadomość.',
    nums: [{ v: '66 dni', l: 'mediana do automatycznego nawyku' }, { v: '18–254', l: 'dni — rozrzut między ludźmi' }],
    body: [
      'Liczba „21 dni” pochodzi z książki chirurga plastycznego z lat 60., który obserwował przyzwyczajanie się pacjentów do nowego wyglądu — nie z badań nad nawykami.',
      'Lally i in. (2010) przez 12 tygodni śledzili ludzi wprowadzających jedną nową czynność (np. owoc do lunchu, 15 minut biegania). Do „automatu” potrzebowali średnio 66 dni, a rozrzut wynosił od 18 do 254 dni.',
      'Pocieszające: pojedynczy pominięty dzień nie psuł postępu. Ważniejsza jest regularność w tym samym kontekście (ta sama pora, to samo miejsce).',
    ],
    src: 'Lally i in., European Journal of Social Psychology 2010',
  },
  {
    id: 'l2-drzemka-kawowa', cat: 'lifehacki', topic: 'Drzemka kawowa',
    teaser: 'Wypij kawę i od razu się zdrzemnij — obudzisz się czujniejszy niż po samej kawie albo samej drzemce.',
    nums: [{ v: '~20 min', l: 'zanim kofeina zacznie działać' }, { v: '≤ 15 min', l: 'drzemki' }, { v: '150 mg', l: 'kofeiny w badaniu' }],
    body: [
      'Kofeina potrzebuje ok. 20 minut, żeby dotrzeć do mózgu. W tym czasie krótka drzemka usuwa część adenozyny — cząsteczki odpowiadającej za senność. Kofeina trafia więc na „oczyszczone” receptory.',
      'Reyner i Horne (1997) testowali to na senych kierowcach w symulatorze. Kawa (150 mg kofeiny) + drzemka do 15 minut najlepiej zmniejszały liczbę zjechań z pasa — lepiej niż każde z osobna.',
      'Klucz: drzemka krótka (do 15–20 minut), żeby nie wejść w głęboki sen i nie budzić się otępiałym.',
    ],
    src: 'Reyner & Horne, Psychophysiology 1997',
  },
  {
    id: 'l2-lodowka', cat: 'lifehacki', topic: 'Lodówka: 4 stopnie',
    teaser: 'Większość lodówek jest ustawiona za ciepło — a bakterie w „strefie zagrożenia” podwajają się co 20 minut.',
    nums: [{ v: '≤ 4 °C', l: 'lodówka' }, { v: '−18 °C', l: 'zamrażarka' }, { v: '~20 min', l: 'podwojenie bakterii w 4–60 °C' }],
    body: [
      'Agencje bezpieczeństwa żywności zalecają lodówkę na 4 °C lub mniej i zamrażarkę na −18 °C. W zakresie 4–60 °C wiele bakterii podwaja liczbę nawet co ok. 20 minut.',
      'Najzimniej jest zwykle na dolnej półce nad szufladami (tam mięso i ryby), najcieplej na drzwiach — tam tylko napoje i sosy, nie mleko.',
      'Gotowe jedzenie najlepiej schłodzić i schować w ciągu 2 godzin. Tani termometr do lodówki to kilkanaście złotych i często pokazuje, że trzeba przekręcić pokrętło.',
    ],
    src: 'FDA / USDA Food Safety; EFSA',
  },
  {
    id: 'l2-pranie-30', cat: 'lifehacki', topic: 'Pranie w trzydziestce',
    teaser: 'Większość prądu w praniu idzie na grzanie wody — 30 °C zamiast 40 °C to ok. 40% mniej energii.',
    nums: [{ v: '~40%', l: 'mniej energii: 30 °C zamiast 40 °C' }, { v: '~90%', l: 'energii pralki idzie na grzanie wody' }],
    body: [
      'W pralce prawie cała energia (ok. 90%) idzie na podgrzanie wody, a nie na kręcenie bębnem. Obniżenie temperatury z 40 do 30 °C oszczędza ok. 40% prądu na cykl (kampania AISE „I prefer 30°”).',
      'Współczesne proszki i kapsułki zawierają enzymy, które dobrze działają w niskich temperaturach. Ubrania też się mniej niszczą i mniej farbują.',
      'Wyższe temperatury (60 °C) zostaw na ręczniki, pościel i ścierki — tam liczy się higiena. Raz w miesiącu pustą pralkę warto przepłukać w 90 °C, żeby nie śmierdziała.',
    ],
    src: 'AISE (europejskie stowarzyszenie producentów detergentów); Energy Saving Trust',
  },

  // ───────── TECHNOLOGIE ─────────
  {
    id: 't2-pierwsza-strona', cat: 'tech', topic: 'Pierwsza strona WWW',
    teaser: 'Pierwsza strona internetowa wciąż działa i wyjaśnia, czym jest… strona internetowa.',
    nums: [{ v: '1991', l: 'pierwsza strona (info.cern.ch)' }, { v: '30.04.1993', l: 'CERN oddaje WWW za darmo' }],
    body: [
      'Tim Berners-Lee w CERN wymyślił WWW, by fizycy mogli łatwo dzielić się dokumentami. Pierwsza strona ruszyła w sierpniu 1991 r. i opisywała sam projekt — można ją dziś otworzyć pod adresem info.cern.ch.',
      'Jego komputer NeXT służył za pierwszy serwer i miał naklejkę: „Ta maszyna to serwer. NIE WYŁĄCZAĆ!”.',
      '30 kwietnia 1993 r. CERN udostępnił technologię WWW publicznie, bez opłat licencyjnych. Gdyby ją opatentowano, internet mógłby wyglądać zupełnie inaczej.',
    ],
    src: 'CERN, „The birth of the Web”',
  },
  {
    id: 't2-malpa', cat: 'tech', topic: 'Małpa w mailu',
    teaser: 'Znak @ w adresie mailowym wybrano dlatego, że nikt go wtedy nie używał.',
    nums: [{ v: '1971', l: 'pierwszy e-mail w sieci' }, { v: '~350 mld', l: 'e-maili wysyłanych dziennie' }],
    body: [
      'Ray Tomlinson w 1971 r. wysłał pierwszą wiadomość między dwoma komputerami w sieci ARPANET. Potrzebował znaku, który oddzieli nazwę użytkownika od nazwy komputera.',
      'Wybrał @, bo był na klawiaturze, a prawie nikt go nie używał w nazwach — i po angielsku czyta się jako „at” (u, przy). Treści pierwszego maila sam nie pamiętał — „coś w stylu QWERTYUIOP”.',
      'W Polsce mówimy „małpa”, Czesi „zavináč” (śledź w zawijasie), Holendrzy „apenstaartje” (małpi ogonek). Dziś na świecie wysyła się ok. 350 miliardów maili dziennie.',
    ],
    src: 'Smithsonian; Radicati Group, Email Statistics Report 2023',
  },
  {
    id: 't2-pierwszy-dysk', cat: 'tech', topic: 'Dysk ważący tonę',
    teaser: 'Pierwszy dysk twardy ważył około tony i mieścił mniej niż jedno zdjęcie z twojego telefonu.',
    nums: [{ v: '3,75 MB', l: 'pojemność IBM 350 (1956)' }, { v: '~1 t', l: 'waga' }, { v: '1 TB', l: 'zwykła karta microSD dziś' }],
    body: [
      'IBM 350 z 1956 r. miał 50 talerzy o średnicy 61 cm, ważył ok. tony i mieścił 3,75 MB danych. Wypożyczenie kosztowało ok. 3 200 dolarów miesięcznie.',
      'Do samolotu trzeba go było ładować wózkiem widłowym. Jedno zdjęcie z dzisiejszego telefonu (3–5 MB) ledwo by się na nim zmieściło.',
      'Karta microSD wielkości paznokcia mieści dziś 1 TB — ok. 270 tysięcy razy więcej przy milion razy mniejszej masie.',
    ],
    src: 'IBM Archives, IBM 350 Disk Storage Unit',
  },
  {
    id: 't2-apollo-komputer', cat: 'tech', topic: 'Komputer Apollo',
    teaser: 'Komputer, który zawiózł ludzi na Księżyc, miał mniej pamięci niż ładowarka do telefonu.',
    nums: [{ v: '~4 KB', l: 'pamięci RAM' }, { v: '~72 KB', l: 'pamięci stałej (programy)' }, { v: '1969', l: 'lądowanie Apollo 11' }],
    body: [
      'Komputer pokładowy Apollo (AGC) miał 2 048 słów pamięci RAM (ok. 4 KB) i 36 864 słowa pamięci stałej (ok. 72 KB). Programy dosłownie tkano — przewlekając druty przez rdzenie magnetyczne.',
      'Podczas lądowania Apollo 11 komputer zaczął sygnalizować przeciążenie (alarmy 1201 i 1202). Dzięki projektowi zespołu Margaret Hamilton odrzucał mniej ważne zadania i dalej prowadził lądownik.',
      'Dzisiejsze ładowarki USB-C mają mikrokontrolery szybsze od tamtego komputera.',
    ],
    src: 'NASA; MIT Instrumentation Laboratory; Smithsonian National Air and Space Museum',
  },
  {
    id: 't2-enigma', cat: 'tech', topic: 'Polacy i Enigma',
    teaser: 'Szyfr Enigmy złamali najpierw polscy matematycy — siedem lat przed Brytyjczykami.',
    nums: [{ v: '1932', l: 'Rejewski łamie Enigmę' }, { v: 'lipiec 1939', l: 'przekazanie sojusznikom (Pyry)' }],
    body: [
      'Marian Rejewski, Jerzy Różycki i Henryk Zygalski z Biura Szyfrów w grudniu 1932 r. odtworzyli połączenia wewnątrz niemieckiej Enigmy, korzystając z matematyki permutacji — wcześniej szyfry łamali głównie lingwiści.',
      'Zbudowali m.in. „bombę kryptologiczną” i płachty Zygalskiego do szybkiego znajdowania ustawień maszyny.',
      'W lipcu 1939 r. w Pyrach pod Warszawą przekazali Francuzom i Brytyjczykom repliki Enigmy i swoje metody. Na nich oparto prace w Bletchley Park, w tym zespół Alana Turinga.',
    ],
    src: 'Muzeum Historii Polski; Bletchley Park Trust',
  },
  {
    id: 't2-kod-kreskowy', cat: 'tech', topic: 'Pierwszy kod kreskowy',
    teaser: 'Pierwszym zeskanowanym produktem w historii była paczka gumy do żucia — i jest dziś w muzeum.',
    nums: [{ v: '26.06.1974', l: 'pierwsze skanowanie w sklepie' }, { v: '590', l: 'prefiks kodów z Polski' }],
    body: [
      'Kod kreskowy wymyślił Norman Joseph Woodland, rysując w piasku kropki i kreski alfabetu Morse’a i wydłużając je palcami w linie.',
      '26 czerwca 1974 r. w supermarkecie w Troy (Ohio) jako pierwszy zeskanowano paczkę gumy Wrigley’s Juicy Fruit. Paczka jest dziś w Smithsonian.',
      'Pierwsze cyfry kodu EAN to prefiks kraju organizacji, która wydała kod: dla Polski to 590. To nie zawsze kraj produkcji — tylko miejsce rejestracji firmy.',
    ],
    src: 'Smithsonian National Museum of American History; GS1 Polska',
  },
  // ═════════ PACZKA 3 (2026-11-29) ═════════
  // ───────── ZDROWIE ─────────
  {
    id: 'z3-krotkie-zrywy', cat: 'zdrowie', topic: 'Minuta zadyszki',
    teaser: 'Trzy jednominutowe zrywy dziennie — szybkie schody, bieg na autobus — wiązały się z wyraźnie niższym ryzykiem zgonu u ludzi, którzy w ogóle nie ćwiczą.',
    nums: [],
    body: [
      'Zespół Emmanuela Stamatakisa przeanalizował dane z opasek na nadgarstku **25 241 osób** z UK Biobank, które deklarowały, że nie uprawiają żadnego sportu. Obserwacja trwała średnio prawie 7 lat.',
      'Liczyły się krótkie, intensywne fragmenty zwykłego dnia (tzw. VILPA): **szybkie schody**, niesienie zakupów pod górę, podbiegnięcie do autobusu.',
      'Trzy takie zrywy po ok. minucie dziennie wiązały się z ryzykiem zgonu **niższym o 38–40%**, a sercowo-naczyniowego — o 48–49%.',
      'To badanie obserwacyjne, nie dowód przyczyny, ale próg jest zaskakująco niski: nie trzeba siłowni, wystarczy **co jakiś czas się zadyszeć**.',
    ],
    src: 'Stamatakis i in., Nature Medicine (2022)',
  },
  {
    id: 'z3-zimny-prysznic', cat: 'zdrowie', topic: 'Zimna końcówka prysznica',
    teaser: 'Pół minuty zimnej wody na koniec prysznica nie sprawiło, że ludzie rzadziej chorowali — ale rzadziej brali przez to wolne.',
    nums: [],
    body: [
      'W randomizowanym badaniu Buijze i in. **3 018 osób** w Holandii przez 30 dni kończyło ciepły prysznic 30, 60 albo 90 sekundami zimnej wody; grupa kontrolna myła się normalnie.',
      'Liczba dni choroby się nie zmieniła. Spadła za to o **29% liczba dni nieobecności** w pracy — chorujący po zimnych prysznicach częściej czuli się na siłach, by pracować.',
      'Długość zimnej końcówki nie miała znaczenia: **30 sekund działało** tak samo jak 90.',
      'Prawie **dwie trzecie** uczestników zostało przy zimnej końcówce po zakończeniu badania, mimo że opisywali ją jako nieprzyjemną. Osoby z chorobami serca powinny z tym uważać.',
    ],
    src: 'Buijze i in., PLOS ONE (2016)',
  },
  // ───────── MEDYCYNA ─────────
  {
    id: 'm3-pijawki', cat: 'medycyna', topic: 'Pijawki w szpitalu',
    teaser: 'Pijawki nie są reliktem średniowiecza — w USA od 2004 r. są oficjalnie dopuszczonym wyrobem medycznym i ratują przyszyte palce.',
    nums: [],
    body: [
      'Po przyszyciu palca, ucha czy płata skóry tętnice często udaje się zszyć szybciej niż cienkie żyły. Krew dopływa, ale **nie ma którędy odpłynąć** — tkanka sinieje i obumiera.',
      'Pijawka lekarska (Hirudo medicinalis) wypija **5–15 ml krwi** i odciąga zastój. Jej ślina zawiera hirudynę, która hamuje krzepnięcie — rana sączy się jeszcze wiele godzin po odpadnięciu pijawki.',
      'To daje czas, aż żyły same odrosną, zwykle kilka dni. W **2004 r.** amerykańska FDA oficjalnie dopuściła pijawki jako wyrób medyczny.',
      'W tym samym roku FDA dopuściła też **larwy much** do oczyszczania ran przewlekłych: zjadają martwą tkankę, a zdrową zostawiają.',
    ],
    src: 'U.S. FDA (2004); Whitaker i in., British Journal of Oral and Maxillofacial Surgery',
  },
  {
    id: 'm3-defibrylator', cat: 'medycyna', topic: 'AED nie zaszkodzi',
    teaser: 'Defibrylator na ścianie sam ocenia rytm serca i nie wyładuje się, jeśli nie trzeba — każda minuta zwłoki kosztuje za to kilka procent szans.',
    nums: [],
    body: [
      'Przy nagłym zatrzymaniu krążenia serce najczęściej nie stoi, tylko **migocze** (migotanie komór). Wyładowanie ma to chaotyczne drganie przerwać, żeby serce wróciło do własnego rytmu.',
      '„Płaskiej linii” defibrylator nie leczy — i automatyczny AED **sam to rozpozna** i wtedy nie da impulsu. Nie da się nim nikomu zaszkodzić.',
      'Europejska Rada Resuscytacji podaje, że defibrylacja w ciągu 3–5 minut daje przeżycie nawet u **50–70% osób**. Bez pomocy szansa spada o 7–10% z każdą minutą; uciskanie klatki piersiowej spowalnia ten spadek.',
      'AED mówi po polsku, co robić krok po kroku. Wystarczy go włączyć i **przykleić elektrody** tak, jak pokazuje rysunek — urządzenie samo prowadzi dalej.',
    ],
    src: 'European Resuscitation Council Guidelines (2021); American Heart Association',
  },
  // ───────── MATERIAŁY ─────────
  {
    id: 'mat3-szyby-auta', cat: 'materialy', topic: 'Dwa szkła auta',
    teaser: 'Przednia szyba i boczne szyby w aucie to dwa różne materiały — i młotek ratunkowy działa tylko na jeden z nich.',
    nums: [{ v: '4–5×', l: 'mocniejsze jest szkło hartowane od zwykłego' }, { v: '0,76 mm', l: 'typowa folia PVB w szybie przedniej' }],
    body: [
      'Szyby boczne i tylna są zwykle hartowane: szkło nagrzewa się do ok. 620 °C i gwałtownie schładza powietrzem. Powierzchnia zostaje ściśnięta, więc szyba jest kilka razy wytrzymalsza — a gdy pęknie, rozsypuje się w drobne, tępe kostki.',
      'Przednia szyba jest klejona (laminowana): dwie tafle z folią PVB pomiędzy. Po uderzeniu pęka w pajęczynę, ale trzyma się w całości i nie wpuszcza pasażera na zewnątrz. Młotkiem ratunkowym się jej nie wybije.',
      'Coraz więcej aut ma też klejone szyby boczne (cichsze i trudniejsze do włamania). Oznaczenie jest w rogu szyby — warto sprawdzić, którą szybę w razie wypadku wybijać.',
    ],
    src: 'Regulamin EKG ONZ nr 43; Glass Association of North America',
  },
  {
    id: 'mat3-superglue', cat: 'materialy', topic: 'Klej z przypadku',
    teaser: 'Superglue odrzucono jako „za bardzo klejący” — a dziś wersją tego samego związku lekarze zamykają rany zamiast szwów.',
    nums: [{ v: '1942', l: 'pierwsze odkrycie (i odrzucenie)' }, { v: '1998', l: 'FDA dopuszcza klej do skóry' }],
    body: [
      'Harry Coover z Eastman Kodak szukał w 1942 r. przezroczystego tworzywa na celowniki. Cyjanoakrylany przyklejały się do wszystkiego, więc projekt porzucono. W 1951 r., przy pracy nad osłonami kabin samolotów, Coover rozpoznał w tej wadzie zaletę.',
      'Klej twardnieje pod wpływem wilgoci: śladowa woda na powierzchni (także na skórze) uruchamia błyskawiczną polimeryzację. Dlatego tak łatwo skleja palce, a gorzej trzyma na idealnie suchym szkle.',
      'Pochodną o dłuższym łańcuchu (2-oktylocyjanoakrylan) FDA dopuściła w 1998 r. do zamykania ran — jest bardziej elastyczna i mniej drażni tkankę niż wersja z marketu.',
    ],
    src: 'Smithsonian Lemelson Center; U.S. FDA',
  },
  // ───────── KOSMOS ─────────
  {
    id: 'k3-iss-grawitacja', cat: 'kosmos', topic: 'Nieważkość to spadanie',
    teaser: 'Na wysokości stacji kosmicznej grawitacja jest prawie taka jak na Ziemi — astronauci unoszą się, bo cały czas spadają.',
    nums: [{ v: '~89%', l: 'ziemskiej grawitacji na wysokości ISS' }, { v: '~27 600 km/h', l: 'prędkość stacji' }, { v: '~400 km', l: 'wysokość orbity' }],
    body: [
      'Siła ciążenia maleje z kwadratem odległości od środka Ziemi. 400 km to niewiele przy promieniu 6 371 km, więc na ISS działa ok. 89% ziemskiej grawitacji.',
      'Stacja i wszystko w niej spada swobodnie — ale leci tak szybko w bok, że cały czas „chybia” Ziemię. To jest orbita. Skoro ludzie i ściany spadają razem, nic nie przyciska astronauty do podłogi.',
      'Na tej wysokości jest też śladowa atmosfera, która hamuje stację. Dlatego co jakiś czas silniki statków zaopatrzeniowych podnoszą ją z powrotem.',
    ],
    src: 'NASA',
  },
  {
    id: 'k3-mini-ksiezyc', cat: 'kosmos', topic: 'Drugi księżyc',
    teaser: 'Jesienią 2024 r. Ziemia przez prawie dwa miesiące miała drugi, malutki księżyc.',
    nums: [{ v: '57 dni', l: '29.09–25.11.2024 przy Ziemi' }, { v: '~10 m', l: 'średnica planetoidy 2024 PT5' }],
    body: [
      'Planetoidę 2024 PT5 odkrył w sierpniu 2024 r. system ATLAS. Leciała po orbicie bardzo podobnej do ziemskiej i na tyle wolno względem nas, że grawitacja Ziemi chwilowo ją przechwyciła.',
      'Od 29 września do 25 listopada 2024 r. była związana z Ziemią, choć nie zrobiła pełnego okrążenia — potem wróciła na orbitę wokół Słońca. Była za mała i za ciemna, by zobaczyć ją bez dużego teleskopu.',
      'Takie „mini-księżyce” zdarzają się częściej, niż je wykrywamy. Wcześniej potwierdzono m.in. 2006 RH120 i 2020 CD3.',
    ],
    src: 'de la Fuente Marcos i de la Fuente Marcos, Research Notes of the AAS (2024); NASA JPL',
  },
  // ───────── ŚWIAT WOKÓŁ ─────────
  {
    id: 's3-drzewa-chlodza', cat: 'swiat', topic: 'Cień drzewa',
    teaser: 'Chodnik w cieniu drzewa bywa w upał nawet o 20 stopni chłodniejszy niż ten w pełnym słońcu.',
    nums: [{ v: '11–25 °C', l: 'chłodniejsza powierzchnia w cieniu' }, { v: '1–5 °C', l: 'niższa temperatura powietrza dzięki parowaniu' }],
    body: [
      'Asfalt i beton w pełnym słońcu nagrzewają się latem do 50–60 °C i oddają ciepło jeszcze w nocy — to tzw. miejska wyspa ciepła.',
      'Według amerykańskiej agencji EPA powierzchnie zacienione bywają o 11–25 °C chłodniejsze od nasłonecznionych. Drzewa chłodzą też powietrze, odparowując wodę przez liście: szczytowe temperatury w okolicy spadają o 1–5 °C.',
      'Jedno duże drzewo potrafi w upalny dzień odparować kilkaset litrów wody. Dlatego w parku jest wyraźnie chłodniej niż na placu obok, nawet poza samym cieniem.',
    ],
    src: 'U.S. EPA, „Using Trees and Vegetation to Reduce Heat Islands”',
  },
  {
    id: 's3-wegorz', cat: 'swiat', topic: 'Tajemnica węgorza',
    teaser: 'Węgorz z polskiego jeziora płynie na tarło tysiące kilometrów, aż do Morza Sargassowego — a nikt nigdy nie widział, jak to robi.',
    nums: [{ v: '5–7 tys. km', l: 'droga z Europy na tarło' }, { v: '2022', l: 'pierwszy dowód z nadajników' }],
    body: [
      'Węgorz europejski dorasta w rzekach i jeziorach, także w Polsce, przez kilkanaście lat. Potem przestaje jeść, srebrzeje i wyrusza w ocean.',
      'Że tarło odbywa się w Morzu Sargassowym, wiadomo od ok. 100 lat — tylko tam łowi się najmniejsze larwy. Dorosłego węgorza nigdy jednak nie złapano tam przy tarle. Dopiero w 2022 r. nadajniki satelitarne pokazały, że wypuszczone przy Azorach węgorze naprawdę tam docierają.',
      'Gatunek jest krytycznie zagrożony: liczba młodych węgorzy docierających do Europy spadła od lat 80. o ponad 90%.',
    ],
    src: 'Wright i in., Scientific Reports (2022); IUCN Red List',
  },
  // ───────── LIFEHACKI ─────────
  {
    id: 'l3-lista-przed-snem', cat: 'lifehacki', topic: 'Lista przed snem',
    teaser: 'Pięć minut wypisywania zadań na jutro pomogło zasnąć szybciej niż wypisywanie tego, co już zrobione.',
    nums: [{ v: '5 min', l: 'pisania przed zgaszeniem światła' }, { v: '~9 min', l: 'szybsze zasypianie' }],
    body: [
      'W badaniu Scullin i in. 57 osób spało w laboratorium snu z pełnym pomiarem (polisomnografia). Przed snem połowa przez 5 minut pisała listę zadań na najbliższe dni, druga połowa — listę rzeczy już zrobionych.',
      'Grupa z listą „do zrobienia” zasypiała średnio ok. 9 minut szybciej. Im dokładniejsza lista, tym szybciej zasypiali.',
      'Wyjaśnienie: niezamknięte sprawy krążą w głowie. Zapisanie ich daje mózgowi znak, że nie musi ich pilnować do rana.',
    ],
    src: 'Scullin i in., Journal of Experimental Psychology: General (2018)',
  },
  {
    id: 'l3-przelaczanie', cat: 'lifehacki', topic: 'Koszt przełączania',
    teaser: 'Skakanie między zadaniami może zjadać do 40% produktywnego czasu — mimo że wydaje się szybsze.',
    nums: [{ v: 'do 40%', l: 'czasu traconego na przełączanie' }, { v: '~23 min', l: 'powrót do zadania po przerwaniu' }],
    body: [
      'Rubinstein, Meyer i Evans (2001) mierzyli, ile kosztuje przechodzenie między zadaniami. Za każdym razem mózg musi „przeładować” reguły — to krótkie przerwy, ale przy częstym skakaniu sumują się do nawet 40% czasu pracy.',
      'Gloria Mark z Uniwersytetu Kalifornijskiego w Irvine obserwowała pracowników biurowych: po przerwaniu wracali do pierwotnego zadania średnio po ok. 23 minutach, zwykle przez dwie inne sprawy po drodze.',
      'Praktycznie: grupuj podobne rzeczy (maile, telefony) w bloki i wyciszaj powiadomienia na czas jednego zadania.',
    ],
    src: 'Rubinstein, Meyer, Evans, J. Exp. Psychology: Human Perception and Performance (2001); Mark i in., CHI (2008)',
  },
  // ───────── TECHNOLOGIE ─────────
  {
    id: 't3-usb-c-chip', cat: 'tech', topic: 'Chip w kablu',
    teaser: 'Dwa identycznie wyglądające kable USB-C mogą różnić się mocą czterokrotnie — decyduje mały chip ukryty we wtyczce.',
    nums: [{ v: '60 W', l: 'max kabla bez chipu (20 V × 3 A)' }, { v: '240 W', l: 'max kabla z e-markerem (48 V × 5 A)' }],
    body: [
      'Ładowarka i telefon przed podniesieniem mocy „rozmawiają” protokołem USB Power Delivery. Kabel bez chipu jest traktowany jako 3-amperowy, więc przy 20 V daje najwyżej 60 W.',
      'Prąd 5 A wymaga kabla z układem e-marker, który podaje swoje parametry. Od specyfikacji USB PD 3.1 (2021) taki kabel przenosi do 240 W przy 48 V — dość dla dużego laptopa.',
      'Dlatego szybkie ładowanie laptopa czasem „nie działa” z innym kablem. Kabel do przesyłu danych też bywa różny: część tanich USB-C przesyła dane z prędkością USB 2.0.',
    ],
    src: 'USB Implementers Forum, USB Power Delivery 3.1',
  },
  {
    id: 't3-czestotliwosc-sieci', cat: 'tech', topic: 'Zegar w gniazdku',
    teaser: 'W 2018 r. zegary w piekarnikach w całej Europie spóźniły się o kilka minut — przez spór energetyczny Kosowa z Serbią.',
    nums: [{ v: '50 Hz', l: 'częstotliwość sieci w Europie' }, { v: '6 min', l: 'spóźnienie zegarów w 2018 r.' }],
    body: [
      'Wiele zegarów w piekarnikach, mikrofalach i budzikach nie ma własnego kwarcu: liczy okresy napięcia w gniazdku, zakładając, że jest ich dokładnie 50 na sekundę.',
      'Na początku 2018 r. przez spór Kosowa i Serbii w sieci brakowało energii, a średnia częstotliwość lekko spadła. Europejskie stowarzyszenie operatorów ENTSO-E podało, że takie zegary spóźniły się nawet o 6 minut. Potem operatorzy celowo podnieśli częstotliwość, żeby je dogonić.',
      'Wahania częstotliwości są zapisane w szumie nagrań audio i wideo. Kryminalistycy porównują je z archiwum sieci, żeby ustalić, kiedy powstało nagranie (analiza ENF).',
    ],
    src: 'ENTSO-E (marzec 2018); Grigoras, Forensic Science International (2005)',
  },
  // ───────── PACZKA 4 (2026-12-15) ─────────
  // Nowy format (user: „zajawki i kafelków nie czytam — więcej informacji, ważne w kolorze”): `nums` puste,
  // dłuższe wyjaśnienie, najważniejsze w `**…**` (FactSheet wyróżnia kolorem ikony). Te idą w kolejce pierwsze.
  {
    id: 'z4-krotkowzrocznosc', cat: 'zdrowie', topic: 'Oczy potrzebują nieba',
    teaser: 'Krótkowzroczność rośnie lawinowo — i nie przez czytanie, tylko przez brak dziennego światła.',
    nums: [],
    body: [
      'W Chinach, Korei czy na Tajwanie **80–90% maturzystów** jest krótkowzrocznych. Jeszcze w latach 50. było to kilkanaście procent. Geny nie zmieniają się tak szybko — zmienił się sposób spędzania dzieciństwa.',
      'Kluczowe okazało się światło. Na dworze, nawet w pochmurny dzień, jest **kilkadziesiąt razy jaśniej** niż w klasie. Jasne światło pobudza siatkówkę do wydzielania dopaminy, która hamuje nadmierne wydłużanie się gałki ocznej — a to właśnie ono daje krótkowzroczność.',
      'Tajwan wprowadził w szkołach program „Tian-Tian 120”: **2 godziny dziennie na dworze**. Po latach wzrostów odsetek krótkowzrocznych uczniów podstawówek po raz pierwszy zaczął spadać.',
      'Prognoza na 2050 r. to **ok. 5 mld krótkowzrocznych ludzi**, czyli połowa świata. Dla dzieci najprostsza profilaktyka jest darmowa: więcej czasu na zewnątrz, a nie mniej książek.',
    ],
    src: 'Holden i in., Ophthalmology 2016; Wu i in., Ophthalmology 2018 (Tajwan); Morgan i in., Lancet 2012',
  },
  {
    id: 'z4-woda', cat: 'zdrowie', topic: 'Mit ośmiu szklanek',
    teaser: 'Zalecenie „8 szklanek wody dziennie” nie ma żadnego badania za sobą — a pomiary pokazują, że większość z nas potrzebuje mniej.',
    nums: [],
    body: [
      'W 2022 r. zespół z 26 krajów zmierzył u **ponad 5600 osób**, ile wody naprawdę wymienia organizm. Badani pili wodę znakowaną izotopem deuteru, a naukowcy śledzili, jak szybko znika z ciała.',
      'Rozrzut był ogromny: od **ok. 1 do ponad 6 litrów na dobę**. Więcej potrzebują ludzie młodsi, aktywni, mieszkający w gorącym i wilgotnym klimacie oraz wysoko w górach.',
      'Ważne: liczy się **cała woda**, nie tylko ta ze szklanki. Kawa, herbata, zupy, owoce i warzywa dostarczają jej sporo — a sam metabolizm wytwarza ok. 0,3 litra dziennie.',
      'Praktycznie: zdrowa osoba może kierować się **pragnieniem i kolorem moczu** (jasnosłomkowy = w porządku). Wyjątek to upał, wysiłek i starsze osoby, u których pragnienie słabnie.',
    ],
    src: 'Yamada i in., Science 2022; EFSA, Dietary Reference Values for water (2010)',
  },
  {
    id: 'z4-tempo-chodu', cat: 'zdrowie', topic: 'Tempo marszu',
    teaser: 'To, jak szybko chodzisz, przewiduje długość życia lepiej niż wiele badań krwi.',
    nums: [],
    body: [
      'Studenski i współpracownicy połączyli dane z 9 badań obejmujących **ponad 34 tysiące osób po 65. roku życia**. Mierzyli zwykłe, swobodne tempo chodu na krótkim odcinku.',
      'Każde **0,1 m/s szybciej** wiązało się z ok. 12% niższym ryzykiem zgonu w kolejnych latach. Osoby chodzące powyżej 1 m/s żyły wyraźnie dłużej niż przewidywały tabele dla ich wieku i płci.',
      'Chód to „test całego ciała” naraz: serce, płuca, mięśnie, stawy, równowaga i układ nerwowy muszą współpracować. Gdy któryś słabnie, tempo spada — często zanim pojawi się diagnoza.',
      'Dobra wiadomość: tempo da się poprawić. Regularne **szybkie spacery i ćwiczenia nóg** zwiększają je nawet u osób po 80-tce. Lekarze geriatrzy nazywają prędkość chodu „szóstym parametrem życiowym”.',
    ],
    src: 'Studenski i in., JAMA 2011; Fritz & Lusardi, J. Geriatric Physical Therapy 2009',
  },
  {
    id: 'm4-aspiryna', cat: 'medycyna', topic: 'Lek z wierzby',
    teaser: 'Aspirynę stosowano 70 lat, zanim ktokolwiek wiedział, jak działa — a jej korzenie sięgają kory wierzby sprzed tysięcy lat.',
    nums: [],
    body: [
      'Już babilońskie tabliczki i egipski papirus Ebersa (ok. **1550 p.n.e.**) zalecają wywar z kory wierzby na ból i gorączkę. Substancją czynną jest salicyna, z której organizm robi kwas salicylowy.',
      'Czysty kwas salicylowy działał, ale niszczył żołądek. W **1897 r.** chemik Felix Hoffmann z firmy Bayer przyłączył do niego grupę acetylową — powstał kwas acetylosalicylowy, łagodniejszy i równie skuteczny.',
      'Jak działa, wyjaśnił dopiero John Vane w **1971 r.**: aspiryna blokuje enzym COX, który produkuje prostaglandyny — sygnały bólu, gorączki i zapalenia. Dostał za to Nobla w 1982 r.',
      'Ten sam mechanizm sprawia, że aspiryna **zmniejsza krzepliwość krwi** na kilka dni, bo płytki krwi nie umieją odbudować zablokowanego enzymu. Dlatego przed zabiegami lekarze pytają, czy ją bierzesz.',
    ],
    src: 'Jeffreys, „Aspirin: The Remarkable Story of a Wonder Drug” (2004); Vane, Nature New Biology 1971; Nobelprize.org',
  },
  {
    id: 'm4-grupy-krwi', cat: 'medycyna', topic: 'Krew ma termin',
    teaser: 'Oddana krew ma datę ważności — a płytki krwi trzeba zużyć w niecały tydzień.',
    nums: [],
    body: [
      'Przed **1901 r.** transfuzje były loterią: część chorych umierała od razu. Karl Landsteiner zmieszał krew kilku współpracowników i zauważył, że niektóre próbki się zlepiają. Tak odkrył grupy A, B i 0 (AB dołączyła rok później). Nobel w 1930 r.',
      'W Polsce najczęstsze są **A Rh+ (ok. 32%)** i 0 Rh+ (ok. 31%). Grupa 0 Rh−, którą w nagłych wypadkach można przetoczyć każdemu, ma tylko ok. 6% ludzi — i jej zawsze brakuje.',
      'Z jednej donacji robi się kilka składników o różnej trwałości: krwinki czerwone wytrzymują w lodówce **do 42 dni**, osocze zamrożone nawet 3 lata, a płytki krwi — przechowywane w temperaturze pokojowej — tylko 5–7 dni.',
      'Dlatego krwiodawców potrzeba stale, a nie tylko po apelach. Mężczyzna może oddać krew pełną **6 razy w roku**, kobieta 4 razy.',
    ],
    src: 'Nobelprize.org (Landsteiner 1930); Narodowe Centrum Krwi; Rozporządzenie MZ w sprawie leczenia krwią',
  },
  {
    id: 'm4-penicylina-melon', cat: 'medycyna', topic: 'Pleśń z targu',
    teaser: 'Antybiotyk dla całego świata wyrósł z zapleśniałego melona kupionego na targu w Illinois.',
    nums: [],
    body: [
      'Pleśń Fleminga produkowała penicylinę, ale **śladowe ilości**. W 1941 r. na pierwszego leczonego pacjenta zabrakło leku: odzyskiwano go nawet z moczu chorego, a i tak zmarł, gdy zapasy się skończyły.',
      'Amerykański rząd zebrał próbki pleśni z całego świata w laboratorium w **Peorii (Illinois)**. Najlepsza okazała się ta z kantalupy z lokalnego targu — szczep Penicillium chrysogenum dawał ok. 200 razy więcej penicyliny.',
      'Po naświetlaniu promieniami X i selekcji mutantów wydajność wzrosła jeszcze **ok. tysiąc razy**. Dodatek odpadu z produkcji kukurydzy do pożywki zwiększył ją kolejny raz.',
      'Przed lądowaniem w Normandii w **1944 r.** przygotowano ok. 2,3 mln dawek. Niemal cała dzisiejsza penicylina pochodzi od potomków tamtego melona.',
    ],
    src: 'American Chemical Society, National Historic Chemical Landmark „Penicillin” (1999); USDA ARS Peoria',
  },
  {
    id: 'mat4-papier', cat: 'materialy', topic: 'Papier ma limit',
    teaser: 'Papier nie da się przetwarzać w nieskończoność — za każdym razem jego włókna się skracają.',
    nums: [],
    body: [
      'Papier to splątane **włókna celulozy** z drewna. Przy recyklingu rozbija się go w wodzie, a włókna łamią się i skracają. Po 5–7 cyklach są tak krótkie, że nie trzymają się razem i wypadają z sita.',
      'Dlatego do makulatury zawsze dodaje się trochę świeżych włókien, a z najkrótszych robi się już tylko **tekturę jajeczną albo papier toaletowy**, który kończy w kanalizacji.',
      'Mimo to recykling się opłaca: tona papieru z makulatury to mniej więcej **o połowę mniej energii** i dużo mniej wody niż z drewna. W Europie odzyskuje się ok. 70% papieru.',
      'Problemem są paragony z papieru termicznego (zawierają bisfenole) i kubki z warstwą plastiku. Te psują partię makulatury — **paragon do zmieszanych**, nie do niebieskiego pojemnika.',
    ],
    src: 'Confederation of European Paper Industries (CEPI), Key Statistics 2023; EPA, Paper Recycling',
  },
  {
    id: 'mat4-gal', cat: 'materialy', topic: 'Metal z dłoni',
    teaser: 'Gal topnieje w temperaturze dłoni — a jego związek dał nam niebieskie diody i białe światło LED.',
    nums: [],
    body: [
      'Gal topi się w **29,8 °C**. Łyżeczka z galu rozpuszcza się w gorącej herbacie, a kawałek trzymany w dłoni zamienia się w srebrną kroplę. Przy tym wrze dopiero w ok. 2400 °C — jest ciekły w najszerszym zakresie temperatur ze wszystkich metali.',
      'Prawdziwą karierę zrobił w elektronice. **Azotek galu (GaN)** pozwolił w latach 90. zbudować wydajną niebieską diodę. Czerwona i zielona istniały od dawna, ale bez niebieskiej nie dało się zrobić białego światła LED.',
      'Za tę diodę Akasaki, Amano i Nakamura dostali **Nobla z fizyki w 2014 r.** Dziś ten sam materiał siedzi w małych, szybkich ładowarkach GaN, które przy tej samej mocy są o połowę mniejsze od starych.',
      'Gal jest też w każdym **ekranie i lasce na podczerwień** w pilocie (arsenek galu). Prawie cały pochodzi jako produkt uboczny produkcji aluminium, głównie z Chin.',
    ],
    src: 'Nobelprize.org (fizyka 2014); USGS Mineral Commodity Summaries: Gallium (2024)',
  },
  {
    id: 'mat4-cement', cat: 'materialy', topic: 'Dwutlenek w betonie',
    teaser: 'Gdyby produkcja cementu była państwem, byłaby trzecim największym emitentem CO₂ na świecie.',
    nums: [],
    body: [
      'Beton to po wodzie **najczęściej używana substancja na Ziemi**. Rocznie produkuje się ok. 4 mld ton cementu — ponad pół tony na każdego człowieka.',
      'Cement odpowiada za ok. **8% światowych emisji CO₂**. Tylko część to spalanie paliwa: większość uwalnia się z samego wapienia, który w piecu w ok. 1450 °C rozkłada się na wapno i dwutlenek węgla. Tego nie da się „odpalić” zieloną energią.',
      'Dlatego szuka się zamienników: popiołów z elektrowni, żużla z hut i wypalonej gliny, które zastępują część klinkieru. Takie mieszanki potrafią **obniżyć emisje o 30–40%**.',
      'Ciekawostka: beton przez dziesięciolecia **wchłania z powietrza część CO₂** z powrotem (karbonatyzacja). Szacuje się, że odzyskuje w ten sposób ok. jedną piątą tego, co wyemitowano przy produkcji.',
    ],
    src: 'Chatham House, „Making Concrete Change” (2018); IEA Cement Tracking 2023; Xi i in., Nature Geoscience 2016',
  },
  {
    id: 'k4-wenus', cat: 'kosmos', topic: 'Leniwa Wenus',
    teaser: 'Na Wenus doba trwa dłużej niż rok, a Słońce wschodzi na zachodzie.',
    nums: [],
    body: [
      'Wenus obraca się wokół osi **wyjątkowo wolno — raz na 243 dni ziemskie**. A wokół Słońca okrąża w 225 dni. Jeden jej obrót trwa więc dłużej niż cały jej rok.',
      'Do tego kręci się **w przeciwną stronę** niż prawie wszystkie planety. Gdyby dało się stać na jej powierzchni, Słońce wschodziłoby na zachodzie, a od wschodu do wschodu mijałoby ok. 117 dni ziemskich.',
      'Stać się jednak nie da. Gęsta atmosfera z dwutlenku węgla tworzy ekstremalny efekt cieplarniany: na powierzchni jest **ok. 465 °C** — goręcej niż na Merkurym, choć Wenus jest dwa razy dalej od Słońca. Ciśnienie to ok. 92 razy więcej niż na Ziemi, jak kilometr pod wodą.',
      'Najdłużej przetrwał tam radziecki lądownik **Wenera 13: 127 minut** w 1982 r. Zdążył wysłać kolorowe zdjęcia pomarańczowego, skalistego krajobrazu.',
    ],
    src: 'NASA Solar System Exploration: Venus; NSSDC (Venera 13)',
  },
  {
    id: 'k4-ksiezyc-oddala', cat: 'kosmos', topic: 'Księżyc ucieka',
    teaser: 'Księżyc co roku oddala się od nas o tyle, ile rosną twoje paznokcie — wiemy to dzięki lustrom zostawionym przez astronautów.',
    nums: [],
    body: [
      'Astronauci Apollo 11, 14 i 15 zostawili na Księżycu **odbłyśniki laserowe**. Obserwatoria na Ziemi do dziś strzelają w nie laserem i mierzą, ile trwa powrót światła — ok. 2,5 sekundy w obie strony.',
      'Z tych pomiarów wiadomo, że Księżyc oddala się o **ok. 3,8 cm rocznie**. Precyzja sięga milimetrów, mimo że do Księżyca jest średnio 384 400 km, a z każdego impulsu wraca zaledwie kilka fotonów.',
      'Powód to **pływy**. Ziemia obraca się szybciej, niż Księżyc ją okrąża, więc wybrzuszenie oceanów „ciągnie” Księżyc do przodu i wypycha go na wyższą orbitę. W zamian obrót Ziemi zwalnia, a doba wydłuża się o ok. 2 milisekundy na stulecie.',
      'Za kilkaset milionów lat Księżyc będzie za mały na niebie, żeby zasłonić całe Słońce — **całkowite zaćmienia znikną**. Żyjemy w krótkim okresie, gdy oba mają prawie ten sam rozmiar kątowy.',
    ],
    src: 'NASA, Lunar Laser Ranging; Williams & Boggs, Lunar Laser Ranging (2016); Stephenson i in., Proc. Royal Society A 2016',
  },
  {
    id: 'k4-saturn', cat: 'kosmos', topic: 'Pływający Saturn',
    teaser: 'Saturn jest lżejszy od wody — a jego pierścienie, szerokie na setki tysięcy kilometrów, mają grubość budynku.',
    nums: [],
    body: [
      'Średnia gęstość Saturna to **0,69 g/cm³** — mniej niż wody. W teorii, w wystarczająco dużej wannie, planeta by pływała. To jedyna taka planeta Układu Słonecznego: składa się głównie z wodoru i helu.',
      'Główne pierścienie mają szerokość **ok. 280 tys. km**, ale grubość zwykle zaledwie ok. 10 metrów, miejscami do kilometra. Gdyby zmniejszyć je do kartki papieru, byłyby wielokrotnie cieńsze od niej.',
      'Tworzą je kawałki **lodu wodnego** — od ziarenek pyłu po bryły wielkości domu. Sonda Cassini zmierzyła, że są zaskakująco czyste i młode: mogą mieć zaledwie 100–400 mln lat, czyli powstały, gdy na Ziemi żyły już dinozaury… albo ich przodkowie.',
      'I powoli znikają: lód **opada na Saturna jako „deszcz pierścieni”**. Za ok. 300 mln lat mogą zostać z nich resztki.',
    ],
    src: 'NASA Cassini mission; Iess i in., Science 2019; O’Donoghue i in., Icarus 2018',
  },
  {
    id: 's4-banan', cat: 'swiat', topic: 'Promieniujący banan',
    teaser: 'Banan jest lekko radioaktywny — i ty też. W twoim ciele co sekundę rozpadają się tysiące atomów.',
    nums: [],
    body: [
      'Banany mają dużo potasu, a **ok. 0,012% potasu** to radioaktywny izotop potas-40. Zjedzenie banana daje dawkę ok. 0,1 mikrosiwerta — fizycy żartobliwie używają „dawki bananowej” jako jednostki.',
      'Ten sam potas jest w twoich mięśniach. W ciele dorosłego człowieka rozpada się co sekundę ok. **4–5 tysięcy atomów** (potas-40 i węgiel-14). Śpiąc obok drugiej osoby, dostajesz od niej odrobinę promieniowania.',
      'Dla porównania: lot Warszawa–Nowy Jork to ok. **40–50 µSv** (promieniowanie kosmiczne), tomografia klatki piersiowej ok. 7000 µSv, a cała roczna dawka naturalna w Polsce to ok. 2400 µSv — głównie radon z gruntu.',
      'Banany nie kumulują dawki: organizm utrzymuje **stały poziom potasu** i nadmiar wydala. Żeby zrobiło się groźnie, trzeba by zjeść kilka milionów naraz.',
    ],
    src: 'Państwowa Agencja Atomistyki, Raport roczny 2023; Health Physics Society, „Radiation in the body”; UNSCEAR 2008',
  },
  {
    id: 's4-pioruny', cat: 'swiat', topic: 'Pioruny co sekundę',
    teaser: 'Na Ziemi co sekundę błyska kilkadziesiąt razy, a kanał pioruna jest kilka razy gorętszy od powierzchni Słońca.',
    nums: [],
    body: [
      'Satelity NASA policzyły błyski z orbity: na całej planecie jest ich ok. **44 na sekundę**, czyli 1,4 mld rocznie. Najwięcej nad lądem w tropikach — rekordzistą jest jezioro Maracaibo w Wenezueli, gdzie burze zdarzają się prawie co noc.',
      'Kanał wyładowania ma średnicę zaledwie **kilku centymetrów**, ale nagrzewa się do ok. 30 000 °C w ułamek sekundy — pięć razy więcej niż powierzchnia Słońca. Powietrze rozszerza się gwałtownie i to jest grzmot.',
      'Odległość burzy łatwo policzyć: dźwięk przechodzi **ok. 1 km w 3 sekundy**. Licz od błysku do grzmotu i podziel przez trzy. Jeśli wychodzi mniej niż 10 km, jesteś w zasięgu kolejnego uderzenia.',
      'Najbezpieczniej w budynku lub **zamkniętym samochodzie** (metalowa karoseria działa jak klatka Faradaya, nie opony). W Polsce piorun zabija średnio kilka–kilkanaście osób rocznie, najczęściej na otwartym terenie i nad wodą.',
    ],
    src: 'NASA LIS/OTD (Christian i in., J. Geophysical Research 2003); Albrecht i in., BAMS 2016 (Maracaibo); IMGW',
  },
  {
    id: 's4-pszczoly', cat: 'swiat', topic: 'Taniec pszczół',
    teaser: 'Pszczoły wskazują drogę do kwiatów tańcem, w którym kąt to kierunek względem Słońca, a czas trwania to odległość.',
    nums: [],
    body: [
      'Karl von Frisch przez dekady obserwował pszczoły ze szklanymi ulami i odkrył, że zwiadowczynie **„opowiadają”, gdzie jest jedzenie**. Dostał za to Nobla w 1973 r.',
      'Gdy kwiaty są daleko, pszczoła wykonuje **taniec wywijany**: biegnie prosto, machając odwłokiem, i wraca łukiem. Kąt prostego odcinka względem pionu plastra to kierunek lotu względem Słońca. Biegnie prosto w górę? Lecieć prosto na Słońce.',
      '**Czas machania** koduje odległość: mniej więcej sekunda tańca na kilometr lotu (u różnych ras trochę inaczej). Pszczoły uwzględniają nawet ruch Słońca po niebie, jeśli tańczą przez dłuższy czas.',
      'Rodzina zbiera nektar z promienia nawet **kilku kilometrów**. Żeby zrobić kilogram miodu, pszczoły odwiedzają kilka milionów kwiatów.',
    ],
    src: 'von Frisch, „The Dance Language and Orientation of Bees” (1967); Nobelprize.org 1973; Seeley, „Honeybee Democracy” (2010)',
  },
  {
    id: 'l4-sen-glod', cat: 'lifehacki', topic: 'Niewyspany zjada więcej',
    teaser: 'Po krótkiej nocy zjadasz następnego dnia średnio tyle, co dodatkowy obiad z deserem — i nawet tego nie zauważasz.',
    nums: [],
    body: [
      'Metaanaliza badań, w których ludziom celowo skracano sen, pokazała, że następnego dnia zjadali średnio **ok. 385 kcal więcej** — a spalali tyle samo. To jak dodatkowa kanapka z batonem codziennie.',
      'Mechanizm jest hormonalny: po niewyspanej nocy **rośnie grelina** (hormon głodu), a spada leptyna (sytość). Do tego skan mózgu pokazuje mocniejszą reakcję na słodkie i tłuste jedzenie, a słabszą kontrolę kory czołowej.',
      'Najmocniej zmienia się to, **co** jemy: więcej przekąsek wieczorem, więcej tłuszczu, mniej białka. Dlatego dieta przy chronicznym niewyspaniu idzie dużo trudniej niż powinna.',
      'Praktycznie: jeśli się odchudzasz, **sen to część planu**, a nie dodatek. Pół godziny snu więcej może pomóc bardziej niż pół godziny siłowni zamiast snu.',
    ],
    src: 'Al Khatib i in., European Journal of Clinical Nutrition 2017; Greer, Goldstein, Walker, Nature Communications 2013',
  },
  {
    id: 'l4-prysznic', cat: 'lifehacki', topic: 'Ciepło na zaśnięcie',
    teaser: 'Ciepły prysznic na godzinę–dwie przed snem pomaga zasnąć szybciej — bo potem ciało szybciej się wychładza.',
    nums: [],
    body: [
      'Żeby zasnąć, ciało musi **obniżyć temperaturę wewnętrzną** o ok. 1 °C. Robi to, oddając ciepło przez dłonie i stopy — dlatego zimne stopy przeszkadzają w zasypianiu.',
      'Ciepła kąpiel lub prysznic w **40–42,5 °C** rozszerza naczynia w skórze. Po wyjściu ciało oddaje ciepło szybciej niż zwykle i spadek temperatury przychodzi łatwiej.',
      'Przegląd 17 badań pokazał, że kąpiel **1–2 godziny przed snem** skracała zasypianie średnio o ok. 10 minut i poprawiała ocenę jakości snu. Za późno (tuż przed łóżkiem) działa słabiej — ciało nie zdąży się schłodzić.',
      'Ten sam efekt dają **ciepłe skarpetki**: rozszerzają naczynia w stopach. Za to intensywny trening późnym wieczorem podnosi temperaturę na dłużej i może przesunąć sen.',
    ],
    src: 'Haghayegh i in., Sleep Medicine Reviews 2019; Kräuchi i in., Nature 1999',
  },
  {
    id: 'l4-chleb', cat: 'lifehacki', topic: 'Chleb do zamrażarki',
    teaser: 'Lodówka sprawia, że chleb czerstwieje kilka razy szybciej niż na blacie. Zamrażarka zatrzymuje to prawie całkiem.',
    nums: [],
    body: [
      'Czerstwienie to nie wysychanie, tylko **retrogradacja skrobi**: po upieczeniu skrobia jest rozluźniona i miękka, a potem powoli wraca do twardej, krystalicznej formy.',
      'Ten proces przebiega **najszybciej w temperaturze lodówki** (ok. 0–5 °C). W badaniach chleb w lodówce czerstwiał w jeden dzień tak, jak na blacie w kilka dni. Chroni go tylko przed pleśnią.',
      'W **zamrażarce (−18 °C)** woda jest zamrożona, cząsteczki prawie się nie ruszają i czerstwienie praktycznie staje. Najlepiej mrozić świeży, pokrojony chleb — wyjmujesz tyle kromek, ile trzeba.',
      'Czerstwy już chleb da się „cofnąć”: kilka minut w piekarniku w **ok. 180 °C** (albo toster) rozluźnia skrobię z powrotem. Działa, dopóki chleb nie wyschnie całkiem.',
    ],
    src: 'Gray & BeMiller, Comprehensive Reviews in Food Science and Food Safety 2003; Hug-Iten i in., Cereal Chemistry 2003',
  },
  {
    id: 't4-bluetooth', cat: 'tech', topic: 'Król w słuchawkach',
    teaser: 'Bluetooth nosi imię duńskiego króla z X wieku, a logo to jego inicjały zapisane runami.',
    nums: [],
    body: [
      'W 1997 r. Intel, Ericsson i Nokia pracowały nad wspólnym standardem łączności krótkiego zasięgu. Jim Kardach z Intela czytał wtedy powieść o wikingach i zaproponował **roboczą nazwę „Bluetooth”**.',
      'To przydomek **Haralda Sinozębego** — króla, który ok. 970 r. zjednoczył plemiona Danii (i część Norwegii). Pasowało: nowa technologia miała zjednoczyć telefony, komputery i akcesoria różnych firm.',
      'Nazwa miała być tymczasowa, ale docelowe pomysły odpadły przy sprawdzaniu znaków towarowych. Logo to **dwie runy połączone w jedną**: ᚼ (H) i ᛒ (B) — inicjały Haralda.',
      'Pod spodem to radio na **2,4 GHz**, które przeskakuje między 79 kanałami (w nowszym Low Energy: 40) do 1600 razy na sekundę, żeby omijać zakłócenia od Wi-Fi i mikrofalówki.',
    ],
    src: 'Bluetooth SIG, „Origin of the Bluetooth name”; Bluetooth Core Specification',
  },
  {
    id: 't4-bug', cat: 'tech', topic: 'Pierwszy prawdziwy bug',
    teaser: 'W 1947 r. w komputerze Harvardu znaleziono prawdziwego owada — ćma wklejona do dziennika jest dziś w muzeum.',
    nums: [],
    body: [
      '9 września **1947 r.** komputer Harvard Mark II zaczął podawać złe wyniki. Operatorzy otworzyli przekaźnik nr 70 w panelu F i znaleźli w nim ćmę, która zablokowała styki.',
      'Wkleili ją do dziennika pracy z dopiskiem **„First actual case of bug being found”** — pierwszy rzeczywisty przypadek znalezienia buga. Strona z ćmą leży dziś w Smithsonian w Waszyngtonie.',
      'Żart polegał na tym, że słowo „bug” na usterkę było już w użyciu — **Thomas Edison** pisał o „bugach” w swoich wynalazkach w latach 70. XIX wieku. Ćma była po prostu dosłownym przykładem.',
      'Historię spopularyzowała **Grace Hopper**, pionierka programowania z tego zespołu, autorka pierwszego kompilatora. Od niej pochodzi też powiedzenie, że łatwiej prosić o wybaczenie niż o pozwolenie.',
    ],
    src: 'Smithsonian National Museum of American History; Naval History and Heritage Command',
  },
  {
    id: 't4-hasla', cat: 'tech', topic: 'Długość bije znaczki',
    teaser: 'Hasło z czterech losowych słów jest trudniejsze do złamania niż krótkie z cyframi i wykrzyknikiem.',
    nums: [],
    body: [
      'Siłę hasła liczy się liczbą możliwych kombinacji. Każdy znak więcej mnoży je **kilkadziesiąt razy**, a dodanie cyfry czy wykrzyknika do krótkiego hasła — dużo słabiej, bo ludzie wstawiają je przewidywalnie (Duża litera na początku, „1!” na końcu).',
      'Osiem małych liter to ok. **200 mld kombinacji**. Przy wycieku bazy ze słabym zabezpieczeniem karta graficzna sprawdza je w sekundy. Cztery losowe słowa z listy 7776 to ok. 3,6 biliarda możliwości — tysiące razy więcej, a łatwiej zapamiętać.',
      'Amerykański instytut normalizacyjny NIST w zaleceniach (SP 800-63B) mówi wprost: **długość ważniejsza niż złożoność**, serwisy powinny przyjmować hasła do 64 znaków i nie wymuszać okresowej zmiany, jeśli nie ma wycieku.',
      'Najważniejsze i tak jest co innego: **różne hasło do każdego serwisu** (menedżer haseł) i logowanie dwuetapowe. Najsilniejsze hasło nic nie da, jeśli to samo wyciekło z innej strony.',
    ],
    src: 'NIST SP 800-63B (2017, rev. 2024); EFF Diceware; CERT Polska',
  },
];
