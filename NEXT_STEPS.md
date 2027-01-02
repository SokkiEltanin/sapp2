# NEXT_STEPS.md — sapp2

Co dalej / otwarte wątki między sesjami. Jedyne miejsce w repo śledzące to na bieżąco —
aktualizuj po skończeniu/odkryciu czegoś nowego (patrz `CLAUDE.md`).

**2026-12-06:** listy „do sprawdzenia na telefonie” usunięte (user: „to, co zrobiliśmy, sprawdzam na
bieżąco, bez sensu zapisywać — jak coś nie działa, piszę”). Tu tylko prawdziwe zadania, decyzje,
znane ograniczenia i rzeczy do zrobienia przez usera — NIE dopisuj checklist weryfikacji.

## Pod sprzedaż (start 2026-12-11) — kolejność ustalona z userem

**A. Żeby działało u obcej osoby**
- [x] Płatnicy bez sztywnej „Olesi” — osoby z edycją i „wspólnym budżetem”.
- [x] 1. Przykłady w polach (Praca) neutralne; niebieski chip UR/PUR na sztywno → „Wyróżnione tagi” w Ustawieniach.
- [~] 2. Banki — zbieranie niezłapanych (2026-12-13): powiadomienia z kwotą, których parser nie rozpozna, lądują w `bankQueueStore.missed` (max 20, kody BLIK/hasła pomijane, konta/karty maskowane — `utils/bankMissed.ts`); Ustawienia → Finanse → „Niezłapane z banku” → „Wyślij autorowi” (udostępnianie). Z przysłanych tekstów dopisywać wzorce + testy w `__tests__/bankNotificationBanks.test.ts`. Do tego user sam uczy formatu (zaznacza kwotę/sklep → wzór, `utils/bankTemplates.ts`), także z „Źle odczytane? Popraw” w kolejce. Formaty z GitHuba (mBank/Citi/Revolut, 2021) w `__tests__/bankNotificationGithub.test.ts`. Do przetestowania na żywo: Alior (telefon dziewczyny). Banki (2026-12-12): pakiety + parser pod mBank, ING, PKO, Santander, Millennium, Alior, Revolut na TYPOWYCH formatach (`__tests__/bankNotificationBanks.test.ts`). Brakuje prawdziwych treści powiadomień z tych banków — dopisać testy, gdy się pojawią. Natywna lista pakietów = nowy APK.
- [x] 3. Pierwsze uruchomienie (onboarding): imię, moduły, uprawnienia z wyjaśnieniem (`app/onboarding.tsx`). Pracodawca nadal w ekranie Praca.
- [x] 4. Moduły (2026-12-12): Pojazdy, Praca, Zegarek i zdrowie, Czas z telefonem, Humor — Ustawienia → Ekrany i moduły (`store/modulesStore.ts`). Notatki jako moduł — później, jeśli trzeba.
- [x] 5. Ukryte za trybem deweloperskim (7× „Wersja” w Ustawieniach → Aplikacja; także test banku): import ze starej sapp, testy powiadomień, test zegarka, testy w Diagnostyce.
- [x] Zegarek bez sztywnego „Galaxy Watch” (2026-12-12): wybór marki w Połączeniach (`utils/watchBrands.ts`) z instrukcją, którą appkę połączyć z Health Connect. Bateria/kafelki zegarka tylko Wear OS.
- [x] Ustawienia uporządkowane (Ekrany i moduły, Wibracje i bateria, rysik tylko po wykryciu, log tylko w swojej sekcji / pełny w trybie dev).
- [x] 6. Puste stany (2026-12-13): wspólny EmptyState na ekranach (Pojazdy, Praca, Stałe opłaty, Notatki, Historia banku, Transakcje, Sen) + przycisk w pustym wierszu kafli Zadania/Finanse. Wzorzec w ARCHITECTURE „PUSTE STANY”.

**B. Sklep i prawo**
- [ ] 7. Aktualizacje przez Google Play — ODŁOŻONE (2026-12-12): na razie appka dla znajomych, zostaje GitHub (`appUpdate.ts`). Wrócić przy wejściu do sklepu (razem z 8–9).
- [ ] 7a. Repo prywatne + blokada darmowego APK — RAZEM z wejściem do sklepu (decyzja usera 2026-12-15: teraz zostaje
  publiczne, żeby nie komplikować). Dziś `sapp2` jest publiczne: każdy może pobrać APK z Releases i kod. Kroki:
  (1) wydania przenieść poza `sapp2` (Play albo osobne publiczne repo tylko z APK) i przestawić `appUpdate.ts`
  (`RELEASES_API`) — PRZED przełączeniem, inaczej stare APK nie zobaczą aktualizacji; (2) `sapp2` → prywatne;
  limit Actions w prywatnym repo 2000 min/mies., a zużycie ~1 600–2 000 (247 przebiegów w miesiąc do 15.12) →
  Deploy web tylko przy zmianach w webie; (3) wersji z GitHuba odciąć OTA (zostaje na starej); (4) zakup z Play
  (Billing/Integrity) powiązany z kontem Firebase — bez zakupu brak synchronizacji/konta. Znajomi, którzy mają APK,
  mogą je zachować (podziękowanie za testy).
- [~] 8. Uprawnienia (2026-12-13): wycięte 23 typy Health Connect (zostały kroki, sen, tętno spoczynkowe, waga, nawodnienie), `QUERY_ALL_PACKAGES` → `<queries>` launcher/home, zablokowane dokładna lokalizacja, nakładka i pamięć zewnętrzna. Lista z uzasadnieniami: ARCHITECTURE „UPRAWNIENIA ANDROID”. Wymaga nowego APK. Zostaje na sklep: deklaracje w Play Console (nasłuch powiadomień, pełny ekran, dokładne alarmy, statystyki użycia, Health Connect) — Play może nie przepuścić pełnego ekranu/dokładnych alarmów, bo to nie budzik.
- [~] 9. RODO (2026-12-13): eksport = „Kopia do pliku” (JSON, Ustawienia → Dane); usuwanie = Profil i konto → „Usuń konto i dane” (`services/accountDelete.ts`: ponowne logowanie Google → kolekcje users/{uid} → konto Firebase → telefon → restart). Polityka prywatności (2026-12-13): `public/privacy.html` + `public/about.html` na GitHub Pages (https://sokkieltanin.github.io/sapp2/privacy.html, /about.html), link w Ustawieniach → Aplikacja — przy zmianie tego, co appka zbiera/wysyła, ZAKTUALIZUJ ją. Regulamin: `public/terms.html` (link w Ustawieniach → Aplikacja, stopce strony i polityce). Strona główna `about.html` = landing Sapp2 (Inter i zrzuty w `public/site/`; zrzuty z web-podglądu 390×844 @2x z seedem `scripts/screenshots/shots.js` — sen, kroki, auto ze światłami drogowymi — zmniejszone do 585×1266 `.webp`). Weryfikacja Google Search Console: plik `public/googled460fa1612ffa975.html` — nie usuwać. ODŁOŻONE (user 2026-12-14): weryfikacja marki w Google Auth Platform nie przechodzi — Google chce potwierdzonej domeny `sokkieltanin.github.io` (korzeń, nie `/sapp2/`) → user zakłada repo `sokkieltanin.github.io`, my wrzucamy tam plik weryfikacyjny + przekierowanie na /sapp2/about.html; w Elementach marki dopisać link do regulaminu (terms.html). Do tego czasu ekran logowania pokazuje adres projektu zamiast „Sapp2”, a zamiast logo kółko z literą na kolorowym tle (domyślne Google — logo w Elementach marki wymaga tej weryfikacji; logowanie działa). Brak adresu kontaktowego na stronie (odsyła do e-maila pomocy z ekranu zgody Google). Zostaje: regulamin przy wejściu do sklepu; raporty błędów (`errorReports`) nie są kasowane razem z kontem (bez danych osobowych poza uid).
- [x] 10. Logowanie (2026-12-13): jedyna metoda to Google (Firebase), więc resetu hasła nie ma. Wylogowanie zostawia dane w telefonie; gdy zaloguje się INNE konto, `services/dataOwner.ts` czyści pamięć appki przed synchronizacją i restartuje (chmura poprzedniego konta nietknięta). Zostaje: natywne kolejki (powiadomienia banku, widgety) poprzedniej osoby nie są czyszczone — odświeżą się same. Logowanie e-mailem — dopiero, jeśli ktoś bez Google'a.
- [~] 11. Raporty błędów (2026-12-13): wpisy dziennika idą do kolekcji `errorReports` w Firestore (`services/errorReports.ts`; bez danych usera, max 30/dzień z telefonu, powtórki raz), przełącznik w Ustawieniach → Diagnostyka. **Do zrobienia przez usera:** wkleić nowe `firestore.rules` w Firebase Console → Firestore → Rules — bez tego zapis jest odrzucany. Raporty czyta się w Console (kolekcja `errorReports`).

- [x] Logowanie dla wszystkich (2026-12-13): logowanie Google prosi tylko o imię i e-mail; Kalendarz Google to osobna zgoda (onboarding → „Kalendarz Google”, pusty kafel kalendarza na Dashboardzie, Ustawienia → Połączenia). Stare konta zostają połączone. **Do zrobienia przez usera:** Google Cloud → Google Auth Platform → Odbiorcy → „Opublikuj aplikację” (wtedy loguje się każdy); do tego czasu nowe osoby dopisywać jako użytkowników testowych. Podłączenie kalendarza przez kogoś spoza testerów pokaże „niezweryfikowana aplikacja” (Zaawansowane → przejdź), dopóki Google nie zweryfikuje zakresu kalendarza.

**C. Jakość** — następne po punkcie 6 (2026-12-12), z testami.
- [x] 12. Bateria (2026-12-13): po usunięciu chmury z zadania w tle Sapp na Samsungu 23% → 3,9% dziennie (11.12 vs 12.12, ~20 min ekranu) — tło już nie drenuje. Wydajność na słabszych telefonach — sprawdzić przy okazji.
- [~] 13. Rozmiary ekranu (2026-12-13): zrzuty 320×640 / 360×760 / 412×915 / 560 (scripts/screenshots) — niskie ekrany przewijają się zamiast zgniatać kafle (`Screen`, `MIN_SCREEN_H`), poprawione kafle Odliczanie, Saldo, Sen, Ciekawostka, „+” w Finansach w swoim rzędzie, rogi auta w Pojazdach. Zostaje: prawdziwy tablet (web ma limit 560 px) — sprawdzić na urządzeniu/emulatorze.
- [x] 14. Jasny motyw (2026-12-13) — Ustawienia → Ekrany i moduły → Motyw: ciemny / jasny / jak system; zmiana = restart appki. „Jak system” działa dopiero od nowego APK (`userInterfaceStyle: automatic`), do tego czasu zachowuje się jak ciemny. Tekst na odwróconym tle = `C.inv` / `C.invMut` / `colors.text.inverse` (aktywna zakładka, „hot” kafel, ceny, baner aktualizacji). Celowo zostają: kolory notatek/rysunków (własne tło strony), sceny pogody, palety kolorów. Przegląd ekranów (2026-12-14, web): zakładki, Pojazdy, Ustawienia, Pogoda, Stałe opłaty, Wymiany, Notatki, Praca i Tabela wydatków są OK. Poprawione: zielony/czerwony tekst w Tabeli wydatków i przy baterii (ciemniejsze odcienie w jasnym).
- [x] 15. Typy nadwozia (2026-12-12): hatchback, sedan, kombi, liftback, SUV, pickup, van — bryły bez znaczków z modeli Sketchfab (scripts/car-render/README.md), wybór w Pojazdy → Edytuj → Nadwozie; stara Octavia = „Klasyk”. Każde nadwozie ma kolor felg, światła i migacze; wybór na kartach z miniaturą. Jednoślady (2026-12-13): motocykl sportowy i motorower, skuter i hulajnoga, rower (Sketchfab Standard) — lakier wszędzie, felgi: motocykl, hulajnoga, skuter (wycięte strefą, domyślnie grafit); światła: motocykl i hulajnoga. Sedan ma licencję NC — przy sprzedaży podmienić (liftback = Octavia 2024, już OK). SUV (BMW X5) ma niedoskonałe szyby boczne. Ostre klatki spoczynkowe 960×480, światło garażowe, realistyczniejsze lampy i płynny edytor (2026-12-13). Klasyk też w świetle garażowym. Jasny motyw: dzienny render klatki spoczynkowej (studio), migacze z poświatą. Światła „Auto” (2026-12-14, domyślne): w dzień zgaszone, od zachodu do wschodu słońca (z pogody) mijania; awaryjne, gdy termin jest przekroczony (kontrolka „late”), o ile nie wybrano migacza ręcznie. Mijania i drogowe = snop przed autem (drogowe dłuższy + smuga na lampie); Klasyk bez snopa. Rower/hulajnoga/skuter (2026-12-13): widok wg rodzaju — rower bez przebiegu, z łańcuchem i kosztami części; hulajnoga bez tankowania i terminów; podpowiedzi prac bez rozrządu.

**D. Biznes**
- [ ] 16. Konto dewelopera Play: formularz WSTRZYMANY (2026-12-13) — profil płatności zapisany; przed „Utwórz konto i zapłać” (25 USD) przygotować dokument z adresem (nowy dowód bez adresu). Potem test zamknięty 12 osób × 14 dni. Nazwa, ikona, pakiet (`com.sokki.sapp2`), zrzuty i opis do sklepu.
- [ ] 17. Model płatności — DECYZJA (user 2026-12-13): cała appka płatna jednorazowo ~24,99 zł, bez premium/subskrypcji. Przy wejściu do sklepu: konto dewelopera, działalność nierejestrowana / sprawdzić umowę UoP, status handlowca w Play (adres publiczny), zaktualizować regulamin pkt 1 (`public/terms.html`).
- [x] 18. Język angielski: appka, powiadomienia, ciekawostki, widgety (napisy natywne od nowego APK) i zegarek (2026-12-19, nowe wydanie „zegarek” + OTA telefonu wysyłające `lang`).

## Porządki

- [x] `habitsStore` usunięty (2026-12-20) z danymi: `RETIRED_KEYS` w `utils/backupSnapshot.ts` (poza kopią, kasowane przy starcie).

## Zdecydowane, jeszcze niezbudowane
- **Kto płacił za każdy produkt (pomysł, 2026-12-21):** podział paragonu per pozycja między osoby (wspólne zakupy). User: „fajnie by mieć, ale ciężkie i wprowadzi chaos do miejsc, które działają” — na razie NIE. Zwroty zostają informacyjne: wydatek w całości, zwrot = zwykły wpływ (saldo i suma wpływów się zgadzają).

- **Nowy rejestr humoru (2026-12-11): WSTRZYMANE** — user sam rozpisze, jak ma wyglądać, i podeśle; do tego czasu nic nie zmieniać.

- **Praca (2026-12-07):** stawka/pensja liczą się wyłącznie z wpływów rozpoznanych jako wypłata (szablon, prefiks, tag).
  Stara praca bez szablonu/prefiksu pokaże „brak stawki” — trzeba dodać szablon w Edytuj. Martwe pola
  (`rateOverride`, `salaryOverride`, `confirmedMonths`, kontrakt) można kiedyś wyczyścić migracją.


- **Domyślna ręka: prawa**, z możliwością przełączenia na lewą w ustawieniach
  (wtedy belka pewnie lustrzanie do lewej krawędzi — do dopracowania przy budowie).
  Navbar sam (prawa belka + Ustawienia w lewym dolnym rogu) już zbudowany, patrz niżej.
- ~~Zadania — klawiatura przy "+"~~ — ZROBIONE 2026-11-11, patrz sekcja
  "Szlif formularzy + Zadania" na końcu pliku.

## NIEAKTUALNE: pomysł redesignu Pupila (roślinka zamiast bossów) — zakładka USUNIĘTA

Ten pomysł (2026-10-26, poniżej w oryginalnej treści dla historii) stał się moot
2026-11-01: user, przy Fazie 3.1 redesignu rdzenia UI, zdecydował "usuwamy pupila
zupełnie go nie będzie zakładka odpada" — `app/(tabs)/pupil.tsx` i cały navbar-wpis
usunięte z repo (patrz ARCHITECTURE.md §PUPIL, NEXT_STEPS.md "Redesign rdzenia UI").
Mechanika "roślinka" nigdy nie wyszła poza etap pomysłu, nic do migracji.

<details><summary>Oryginalna treść (2026-10-26), tylko dla historii</summary>

User: obecny Pupil (walki z bossami, mapa kampanii) jest "za bardzo grą, za mało
odzwierciedla rzeczywistość tego co robię" — raczej do wywalenia. Zakładka zostaje,
ale inna mechanika: start od ziarenka/sadzonki; podlewanie wodą i nawożenie —
surowce zdobywane z questów/zadań/ćwiczeń/picia wody (z realnej aktywności w apce,
nie z abstrakcyjnego "many/staminy"); dorosła roślinka → "ogródek", hodowanie
kolejnej; unikalne nasionka za streaki/coiny; rezygnacja z bossów/mapy
kampanii/walk (zostają tylko jako historia/inspiracja w `sapp`). Tryb focus:
aktywne pomodoro do zadania → roślinka rośnie szybciej.

</details>

## Referencje designu

- User-owy telefon: **1440×3088 px** (Samsung Ultra-klasa, ~9:19.3). Punkt odniesienia
  przy tłumaczeniu stylu/wymiarów z jego opisów/screenów — liczby podawane przez usera
  traktować jako proporcję względem tej szerokości (1440), nie dosłowny px w kodzie RN
  (który liczy się w dp).

## Do zrobienia / sprawdzenia

- **Plan od 2027-01-01 (zatwierdzony kierunek):** ceny produktów (jest), „ile mogę wydać do wypłaty” (jest), urlop w Pracy (jest),
  gwarancje i zwroty (jest), prąd rok do roku (jest), „rok temu” w Daily (jest), stacja i rabat przy tankowaniu (jest, tylko własne ceny). Ceny wspólne dla użytkowników: dopiero za zgodą usera i przy większej liczbie osób. Mapa Google odpada (regulamin zabrania zapisywać nazwy i adresy), ewentualnie OpenStreetMap. Później: skan kodu
  kreskowego z Open Food Facts do wag (wymaga aparatu i nowego APK).
- **2027-01-02 — motywy cute:** królik, kotek i chmurka w Ustawieniach → Wygląd i język → Motyw, każdy jasny i ciemny („Wariant motywu”). Pomysł na później: zwierzak mruga albo zasypia wieczorem.
- **2027-01-02 — nowy APK:** uprawnienie USE_EXACT_ALARM (przypomnienia co do minuty bez klikania zgody). Aktualizacje trafiają tylko do APK od tej wersji.
- **2027-01-02 — motywy i start (pomysły usera):** Galaktyka jest, czarno-biała ze szklanymi kafelkami (Ustawienia → Wygląd i język → Motyw). Czeka na decyzję: animacje startu do wyboru, inne motywy.
- **2027-01-02 — animacje startu do wyboru:** Ustawienia → Wygląd i język → Animacja startu: z motywem (domyślnie), pasy, gwiazdy, lot, piksele, bez; stuknięcie pokazuje podgląd.
- **2027-01-02 — test na emulatorze (`.github/workflows/emulator.yml`):** 20 ekranów i 4500 losowych stuknięć bez awarii. Poprawione: ucięte
  końcówki tekstu (ekran czekał za krótko na czcionki). Płatność z banku przy zamkniętej appce i cofanie z notatek działają. Galaktyka wygląda jak w podglądzie. Zmiana wielkości czcionki przy otwartej
  appce działa. Poprawione też: Płatności z banku przy otwartej klawiaturze (`TextInput.State` w `src/i18n/rn.tsx`) i przypomnienia, które
  po starcie nie planowały się wcale (kilka pytań o zgodę naraz, `services/notifPermission.ts`). Potwierdzone w teście
  po poprawce: przypomnienie przy zabitej appce, „Zrobione” z paska i trzy motywy cute. Wynik testu jest w raporcie (przebieg zawsze zielony, bez maili).
- **2027-01-02 — przegląd całości (7 obszarów), zostało:** wpis usunięty bez zasięgu wygrywa z późniejszą poprawką na drugim urządzeniu;
  znak pracy będący początkiem drugiego („LIDL” i „LIDL2”) łapie też jej zmiany;
  szkic tankowania i opłaty znika po wejściu w powiadomienie; budżet, zegarek, wymiany i stan appki wycisza tylko Android
  (Ustawienia → Powiadomienia → Wycisz wybrane). Poprawki zmian w Pracy są pod id wydarzenia, po podziale serii Google mogą przepaść.
- **2027-01-02 — opłaty rok do roku:** wykres w Stałych opłatach (ikona u góry i „Rok do roku” w edycji opłaty) i w Daily → Miesiąc.
  Płatność liczy się w miesiącu, w którym wyszły pieniądze, więc rachunek zapłacony 31. zamiast 2. przeskakuje na sąsiedni słupek.
- **2027-01-01 — audyt po czarnym ekranie w Produktach:** przyczyną była data zakupu z banku (ma godzinę). Test sprawdza teraz każdą
  funkcję liczącą z wydatków na datach z godziną i na dziwnych wpisach; poprawione „Invalid Date” w Jedzenie → rodzaj. Błąd psuje
  najwyżej jeden ekran albo okno (ARCHITECTURE, „Awaria nie zamyka appki”). Ścieżka natywna (wyjątek poza rysowaniem na
  telefonie) sprawdzona tylko w kodzie i teście, nie na urządzeniu.
- **2027-01-01 — gwarancje i zwroty:** trzecia zakładka w Produktach i „+ gwarancja” w edycji wydatku. Zdjęcie paragonu zostaje w
  telefonie, po zmianie telefonu trzeba je przenieść samemu. Aparat i galeria nie były sprawdzone na prawdziwym telefonie.
- **2027-01-01 — czarny ekran w Produktach:** wydatek z banku ma w `date` też godzinę („2027-01-01T06:37:30”). Data z wydatku zawsze przez
  `.slice(0, 10)`, zanim dokleimy „T12:00:00”; dane testowe też powinny mieć takie daty.
- **2027-01-01 — urlop w Pracy:** „[UABC]” albo „[ABC] urlop” w kalendarzu, płatny/bezpłatny i limit dni w ustawieniach pracy. Urlop
  bezpłatny na etacie nie zmniejsza prognozy pensji.
- **2027-01-01 — do wypłaty:** kafel salda pokazuje, ile dziennie można wydać; każda pozycja ma przełącznik i zmienną kwotę. Codzienne
  jedzenie nie jest odejmowane samo (to z tej kwoty się kupuje), można je dopisać jako własną pozycję.
- **2027-01-01 — ceny produktów za 100 g:** `utils/productPrices.ts`, zakładka „ceny” w Produktach. Biedronka, Kaufland i Żabka drukują
  wagę w większości nazw, Lidl rzadko, więc jego produkty trzeba uzupełnić ręcznie (raz na produkt).
- **2027-01-01 — angielskie powiadomienia i widżety:** `__tests__/i18nNotifs.test.ts` sprawdza treści prawdziwych powiadomień; „coś wymaga uwagi”
  miało polską treść, opłaty „za 3 days”. Nazwy i opisy widżetów na liście telefonu po angielsku (`plugins/widgetStrings.js`, wymaga nowego APK).
- **2027-01-01 — angielski, jasny motyw, telefon 320 px:** przeklikane wszystkie ekrany. Licznik obok daty schodzi do nowego wiersza, gdy
  brak miejsca; „Dodaj” przy wykrytych opłatach to sama ikona; nowy pojazd ma nazwę w języku appki.
- **2027-01-01 — synchronizacja: test dwóch urządzeń.** `__tests__/syncTwoDevices.test.ts` udaje telefon i komputer z losowymi zmianami,
  przerwami w zasięgu, zamykaniem appki i cofaniem usunięć (więcej zestawów: `SYNC_SEEDS=1,2,3`). Znalazł i naprawione: poprawka bez zasięgu
  przywracała wpis usunięty potem na drugim urządzeniu; zmiana zrobiona tuż przed zamknięciem appki przegrywała w całości z inną zmianą
  tego samego wydatku; przy domyślnych ustawieniach na obu urządzeniach pierwsze wyłączenie modułu (albo inne ustawienie) było
  odkręcane przez drugie; powrót do domyślnych bez zasięgu (`emptyIsChoice`) był cofany po starcie; poprawka zrobiona w 0,3 s od
  przyjścia wydatku kasowała cudzą zmianę (`remember`); szybkie schowanie i otwarcie appki czeka na trwający zapis (`settled`). `sumsAgree` pilnuje, że te same wydatki dają tę samą sumę w Finansach, budżetach, kartach, tabeli i roku.

- **2027-01-01 — noc z audytami (PL i EN).** Kolekcja: przełącznik Karty/Rekordy wchodził pod kartę roku (na telefonie
  wysokość liczyła się jako 0) — `Segmented` bez `flex: 1`. Angielski: robot przeszedł wszystkie ekrany dwa poziomy w głąb, a nowy
  test `i18nCoverage` sprawdza każdy polski napis z kodu (też błędy, puste stany i etykiety czytnika). Uzupełnione m.in.
  objawy w Ciele, błędy kopii i Kalendarza Google, „{n} dni z bólem”, powtarzanie w środy/soboty/niedziele.
  Wąski telefon 320 px i jasny motyw: czytelne miesiące zimowe w Miesiąc → Prąd, pełne nazwy w Ustawieniach, skala „Jak się czuje ciało?”.
  Odmiana: „32 lata”, „1 wydatek”, „tankowano wczoraj”. Losowe klikanie (ok. 4500 akcji, dziwne wpisy, puste konto) bez awarii.
  Testy przechodzą z zegarem ustawionym na 29 lutego, sylwestra 23:58 i obie zmiany czasu.

- **2027-01-01 — nowy telefon (zrobione, test na udawanej chmurze `__tests__/newPhone.test.ts`, nie na prawdziwych dwóch telefonach).**
  - Po zalogowaniu przewodnik (`app/onboarding.tsx`) sam znajduje kopię z poprzedniego telefonu i proponuje „Przywróć”. Z kopii wraca tylko
    to, czego nie niesie synchronizacja (`cloudBackup.restoreToNewPhone`), więc rzeczy usunięte po zrobieniu kopii nie wracają.
  - Klucze tego konkretnego telefonu (`DEVICE_KEYS`: numery kalendarzy, zgoda na Google, dzienniki) nie są przywracane żadną drogą.
  - Automatyczna kopia czeka na koniec przewodnika, żeby pusty telefon nie wyparł starej kopii.

- **2026-12-31 — audyty: brak internetu, strefy czasowe, 5 lat danych (zrobione, sprawdzone w wersji web, nie na telefonie).**
  - Pierwsze wczytanie: zmiana store'a przed końcem odczytu z dysku zapisywała pusty stan (kalendarz na ekranie Zadania). `safeStorage`
    wstrzymuje taki zapis; nieudany odczyt zamyka klucz do restartu.
  - Komputer: wartości ponad 60 tys. znaków idą do IndexedDB (`services/webBigStore.ts`), bo localStorage ma ~5 MB na wszystko.
  - Każde zapytanie do sieci idzie przez `utils/netFetch.ts` (limit czasu); goły `fetch` blokuje test.
  - Zmiana strefy czasowej planuje przypomnienia od nowa (`services/dueReminders.ts`).
  - Pomiar na 11 tys. wydatków, 4 tys. zadań i 5 tys. wydarzeń: start bez zmian, najwolniejsze Pojazdy i Praca ok. 1 s przy CPU ×2.
- **Notatki: jedna zamiast trzech rodzajów 31.12 — ZROBIONE** (OTA): tekst, listy i rysunek w jednej notatce, tryb na dole (niebieski / zielony / biały);
  lista staje pod wierszem z kursorem, może ich być kilka; rysunek zjeżdża razem z treścią; lista notatek jako karty w dwóch kolumnach. Stare notatki otwierają się bez zmian.
- **Appka dla innych osób, cz. 1 31.12 — ZROBIONE** (OTA): kafle bez danych chowają się same (auto, odliczanie, wzorce, czas z telefonem, Sen, Kroki, Miesiąc, Wydatki);
  osobne przełączniki Ciała, Ciekawostek i Wzorców; kolejność i ukrywanie rzędów także w Daily i Finansach (Ustawienia → Ekrany i moduły → Układ ekranów).
  „Jak się spało?” z powiadomienia otwiera formularz ze snem (otwierało Ciało, które o sen nie pyta).
- **Pięć nowych audytów 31.12 — ZROBIONE** (OTA): (1) dojścia z powiadomień, skrótów i szukania; (2) uszkodzone wpisy: brak daty, kwoty, tagów itd. nie blokuje już appki,
  pole dostaje bezpieczną wartość przy wczytaniu i z chmury (`utils/repairEntries.ts`); (3) wyłączone moduły; (4) każdy przełącznik w Ustawieniach ma działanie;
  (5) polityka prywatności: dopisane samopoczucie i ból, paragony, zegarek, kalendarze telefonu i podgląd na komputerze, Expo.
- **Pierwszy dzień nowej osoby 31.12 — ZROBIONE** (OTA): praca na etacie ma pole „Ile dostajesz na rękę” (`Employer.startSalary`), liczone tylko do pierwszej prawdziwej wypłaty;
  bez żadnej wypłaty appka nie pokazuje „spóźnionej”; świeże auto na Starcie ma jedną podpowiedź zamiast czterech kresek.
- **Podatek, ZUS i brutto/netto — NIE robić** (decyzje usera 7.12 i 31.12): zarobek idzie z prawdziwych wypłat albo ze stawki na rękę. Nieużywany `payCalc.ts` usunięty.
- **Konto Google zostaje wymagane** (decyzja usera 31.12: bez niego nie ma zapisu i synchronizacji) — nie robić trybu bez konta.
- **Audyt synchronizacji 31.12 — ZROBIONE** (OTA): zmiany z dwóch urządzeń w tym samym aucie, pracy, opłacie i zadaniu łączą się pole po polu; zmiana z ostatnich 300 ms nie ginie;
  usunięta waga i osoba nie wracają; usuwanie konta blokuje synchronizację; komputer przed przywróceniem pobiera kopię obecnych danych.
  Także wydatek zmieniony na dwóch urządzeniach łączy się pole po polu, a wpis usunięty tuż przed ubiciem appki nie wraca. To samo POLE zmienione tu i tam: wygrywa nowsza edycja.
- **Audyt wyglądu 31.12 — ZROBIONE** (OTA): rano formularz humoru zaczyna od snu i da się zapisać sam sen; „Twój rok” bez danych się nie otwiera, a z samym humorem działa;
  Przewodnik nie odhacza niewpisanego salda (`getBalanceOffset` = null); „Wzorce” na Starcie zaczynają od wyniku; „Grudzień … zł” w Pojazdach pokazuje wydatki od razu;
  kwoty w nagłówku Transakcji nigdy się nie ucinają; drobne napisy po angielsku.
- **Audyt agentów 31.12 (paragony, bank, przypomnienia, opłaty, auto, praca, szukanie, szybkość) — ZROBIONE** (OTA; filtr banków spoza listy w Kotlinie wymaga nowego APK):
  rabat na cały paragon i „PODSUMA”, obca waluta, gotówka z kartą sklepu, podobne nazwy produktów osobno; prośby i reklamy banków to nie wydatki;
  nieodhaczone powtarzalne zadanie przypomina dalej; opłata zaległa nie przeskakuje, dzień 29–31; LPG + benzyna razem; historia sprzedanego auta;
  historia zadań i pamiętnik po kawałku. Reguły Firestore wgrane i sprawdzone. Testy: `audit4Rest.test.ts`, `audit4Money.test.ts`.
- **Lista Transakcje: płynny nagłówek dnia — ZROBIONE** (2026-12-31, OTA, nagranie usera): data znikała na telefonie (`flex: 1` + `flexBasis: 'auto'` = szerokość 0),
  pasek jest niski i jednowierszowy, jedzie natywnie z listą (`TxList` w `TransactionsModal.tsx`, wiersze o znanej wysokości).
- **Audyt pieniędzy 31.12 — ZROBIONE** (OTA): sumy zgodne na wszystkich ekranach; poprawione kategorie po pozycji za 0 zł, „rok temu” i średnie po starcie appki
  w środku miesiąca, koszt kilometra i zakup auta w „Twoim roku”, procent w trwającym miesiącu, wydatki pod Saldem.
- **Próba przełomu roku (1 i 5 stycznia 2027) — ZROBIONE** (2026-12-31, OTA): „Miesiąc · 1” zamiast „1–1”, kwoty prądu bez uciętych cyfr, brak zielonego −100%
  przy stałych przed terminem, wykres Finansów pokazuje „% średniej w tym miesiącu”, kafel i arkusz prądu liczą zimę z tych samych 24 miesięcy.
- **„Twój rok”: animacje, kolory, poprawione liczby — ZROBIONE** (2026-12-31, OTA): opis w ARCHITECTURE przy „Twój rok”. Oglądane w wersji webowej
  w obu językach i motywach.
- **Kafel Humor bez kulek — ZROBIONE** (2026-12-31, OTA): zapis snu i humoru tylko z formularza, ostatnie 7 dni jako słupki.
- **Tankowanie: pytanie „do pełna czy dolewka?” przy nierealnym wyniku — ZROBIONE** (2026-12-31, OTA): `fillDoubt` + `FuelSheet`, też przy poprawianiu
  starego wpisu z osi czasu. Oglądane w wersji webowej w obu językach i motywach.
- **Auto: prognoza na rok i spalanie bez tankowań nie do pełna — ZROBIONE** (2026-12-30, OTA): ARCHITECTURE „PROGNOZA AUTA”. Oglądane w wersji webowej
  w obu językach i motywach. OC i przegląd wejdą do prognozy dopiero z kwotą.
- **Ciekawostki o zdrowiu sprawdzone w źródłach — ZROBIONE** (2026-12-30, OTA): poprawione: ruch a depresja (Cochrane 2026), tempo chodu, krwotok z nosa
  (15 minut), antybiotyki „tak, jak zapisał lekarz”, muchomor, wykres śmierci łóżeczkowej (39 w 2015 r.).
- **Pojazdy: czytelniejszy układ — ZROBIONE** (2026-12-29, OTA): ARCHITECTURE „POJAZDY [PE]”. Bez zabierania funkcji.
- **Formularz wydatku: czytelniejszy układ — ZROBIONE** (2026-12-29, OTA): ARCHITECTURE „Układ (2026-12-29, uproszczenie)”. Sprawdzone w wersji webowej
  (360 i 320 px); przycisk „Zdjęcie” widać tylko na telefonie.
- **500 ciekawostek — ZROBIONE** (OTA): paczki 9–18 (razem 500), dwie nowe dziedziny „Przypadki medyczne” i „Łatwo przeoczyć”, 28 nowych motywów pixel-art; 13 starych powtórek usuniętych i podmienionych, test pilnuje dubli; w „Twój rok” buźka neutralna (40–60% dobrych dni) i smutna.
- **Kafel trwającego wydarzenia: jaśniejsza kreska na starcie ramki — ZROBIONE** (2026-12-31, OTA): linia zawsze startuje w lewym górnym rogu; własna ścieżka, bo Android zaczynał `Rect` od lewego dołu.
- **Kolejne 28 ciekawostek (razem 216) + nowa buźka w „Twój rok” — ZROBIONE** (2026-12-30, OTA): PL i EN, każda z wykresem i ikoną (14 nowych motywów), obejrzane w obu językach i motywach na komputerze; ikonki pixel-art rysowane jedną ścieżką na kolor, więc bez poziomych kresek.
- **„Twój rok”: pixel-art na stronach + sprawdzony w obu językach i motywach — ZROBIONE** (2026-12-30, OTA): ikony wspólne z ciekawostkami (`artByKey`,
  kategoria → `spendArtKey` w `utils/factArt.ts`), strona wyższa niż ekran zmniejsza się w całości, długie nazwy w kilku wierszach, liczby po angielsku.
- **28 nowych ciekawostek (razem 188) + audyt po angielsku i w jasnym motywie — ZROBIONE** (2026-12-30, OTA): nowe ciekawostki idą pierwsze, każda ma
  wykres, ikonę i wersję angielską. Etykiety czytnika ekranu tłumaczone kawałkami (`trPieces`), jasny motyw: ciemniejsze ikonki ciekawostek (`lightPal`),
  czytelny tekst na kolorze kategorii, czerwone dni świąt.
- **Audyt uciętych napisów — ZROBIONE** (2026-12-30, OTA): wszystkie ekrany i każdy przycisk, w normalnej i większej czcionce. Poprawione: wiersz produktu w paragonie,
  suma w Transakcjach, skala samopoczucia, terminy jednośladów, nazwy wykrytych opłat, kafel auta na Starcie. Przy okazji usunięty martwy kod (importy, style, zmienne).
- **Nowe zadanie: krótsze terminy — ZROBIONE** (2026-12-30, OTA): „Brak” i ikona kalendarza, wszystkie terminy w jednym rzędzie.
- **Auto: spalanie w miesiącach i czyste „Skąd te liczby” — ZROBIONE** (2026-12-30, OTA): ogólne, 3 miesiące i bieżący miesiąc, słupki do 6 miesięcy,
  opis liczby dopiero po stuknięciu. Spalanie na trasach: z lokalizacji się nie da (brak danych o paliwie), dokładnie wychodzi z tankowania do pełna
  przed trasą i po niej. Oznaczeń „trasa / miasto” nie robimy (user: zbędna komplikacja).
- **Praca: wyróżniona karta główna — ZROBIONE** (2026-12-30, OTA): wypłata i godziny u góry, stawka, rok i ostatnia wypłata w karcie niżej.
- **Finanse: małe przyciski znów same ikony — ZROBIONE** (2026-12-30, OTA): Produkty, Pojazdy, Wymiany i Budżety (podpisy ucinały ikony).
- **Notatki jednym stuknięciem — ZROBIONE** (2026-12-29, OTA): w kaflu Daily małe kółko z ikoną notatki obok przełącznika, w otwartej notatce ikona listy obok strzałki wstecz (zamiast pozycji pod trzema kropkami). Bez przypiętej notatki kafel otwiera listę, nie nową pustą. Teksty pinezki mówią „w Daily”.
- **Paragon ze stacji Circle K — ZROBIONE** (2026-12-29, OTA): „26,71 litry * 6,75 zł”, opust z nazwą i numer pompy; prawdziwe zdjęcie zgadza się co do grosza na komputerze, litry idą do tankowania. „miles 95” to też paliwo.
- **Pozostałe ekrany: czytelniejszy układ — seria skończona** (2026-12-29): tabela wydatków (start na bieżącym miesiącu, średnia pod nazwą, pełne kwoty, „Zwiń” wszystko), logowanie, pierwszy start, import z sapp, testy powiadomień i zdrowia. W tekstach „Start” zamiast „Dashboard”. Nic nie ubyło. Nie sprawdzone na telefonie; krok zgód w pierwszym starcie i logowanie oglądane tylko w podglądzie.
- **Start i szukanie: czytelniejszy układ** (2026-12-29): Szukaj znajduje też ekrany i czynności („budżet” → limit wydatków), po 4 wyniki z grupy, pasek z grupami, kafle „Przejdź do”. Start: pełniejsze tytuły w Najbliższych, „do pt.” zamiast plakietki TERMIN. Okna: wzorce, baterie, telefon, pogoda, odliczanie bez uciętych napisów. Nic nie ubyło. Nie sprawdzone na telefonie.
- **Finanse i Daily: czytelniejszy układ okien — ZROBIONE** (2026-12-29, OTA): ARCHITECTURE „FINANSE I DAILY — UKŁAD OKIEN”. Kafle bez zmian układu.
- **Zadania i kalendarz: czytelniejszy układ — ZROBIONE** (2026-12-29, OTA): lista w grupach po terminie, krótszy formularz z „Więcej”,
  przyciski w stopkach okna dnia i wydarzenia.
- **Bank i Notatki: czytelniejszy układ — ZROBIONE** (2026-12-29, OTA): krótsza karta płatności, Historia dniami, dodawanie notatek i szablonów na dole,
  podpowiedzi na obu ekranach.
- **Stałe opłaty i Ustawienia: czytelniejszy układ — ZROBIONE** (2026-12-29, OTA): opłaty w grupach „Do zapłaty / Opłacone / Później”, okna
  Ustawień w podpisanych grupach. Kolejność wierszy w „Wygląd i język”: najpierw motyw i język.
- **Praca i Wymiany: czytelniejszy układ — ZROBIONE** (2026-12-29, OTA): grafik na rok w przód pod „Pokaż więcej miesięcy”, podpisane przyciski
  w Wymianach, podpowiedzi na ekranach także w Pracy, Wymianach i Pojazdach (Przewodnik → „Pokaż mi ekran”). W wersji webowej grafik kończy się po
  180 dniach (`GCAL_MIRROR_DAYS_FORWARD`).
- **Papierowe paragony: Kaufland, Biedronka, Sinsay — ZROBIONE** (2026-12-29, OTA): po jednym prawdziwym zdjęciu z każdego sklepu, pozycje = suma co do
  grosza. Czytane na komputerze tym samym modelem co w telefonie. Słabe zdjęcie Kauflandu (506 px szerokości) myli pojedyncze litery w nazwach, kwot nie.
- **Przewodnik dla nowych osób — ZROBIONE** (2026-12-29, OTA): podpowiedzi na czterech ekranach, ekran „Przewodnik”, podpisy pod ikonami. ARCHITECTURE
  „PRZEWODNIK”. Sprawdzone w wersji webowej (360 i 320 px, oba motywy); na telefonie nie. Podstrony (Praca, Pojazdy, Wymiany) podpowiedzi nie mają.
- **Dzwoneczek: ostatnie 24 godziny — ZROBIONE** (2026-12-29, OTA): ARCHITECTURE „DZWONECZEK”. Cofanie po przeładowaniu sprawdzone w wersji webowej; wpisy
  z powiadomień przy zamkniętej appce tylko w testach, na telefonie nie. Płatności z banku mają własny wiersz ze stanem na żywo; pojawiają się przy otwarciu appki (tak działa odbiór z banku).
- **„Dom” rozbity** (2026-12-29, OTA): doszły „Remont i narzędzia” i „Ogród i rośliny”. Stare wydatki zostały w „Dom”.
- **Kategorie rzeczy innych niż jedzenie z paragonu — ZROBIONE** (2026-12-29, OTA): dotyczy nowych paragonów, stare bez zmian. Na telefonie nie sprawdzone.
- **Paragony z małych sklepów, BP i HalfPrice — ZROBIONE** (2026-12-29, OTA): pięć prawdziwych papierowych paragonów zgadza się co do grosza (na komputerze,
  na telefonie nie sprawdzone); litry z BP trafiają do tankowania. Brakuje papierowych z Biedronki i Kauflandu.
- **Próba przełomu roku i wypłata przed czasem — ZROBIONE** (2026-12-29, OTA): ARCHITECTURE „PRZEŁOM ROKU”. Sprawdzone w wersji webowej z zegarem na 31.12, 1.01, 2.01 i przez północ; powiadomienia na telefonie nie.
- **Paragony: próbowanie układów i „Popraw linie” — ZROBIONE** (2026-12-29, OTA): 11 z 12 prawdziwych paragonów wychodzi co do grosza nawet bez
  nazwy sklepu (było 9). Dwunasty: zdjęcie, na którym dwóch linii nie widać. Na telefonie nie sprawdzone.
- **E-paragon w PDF — ZROBIONE** (2026-12-29, nowy APK): „Udostępnij → sapp2” z podglądu PDF albo „Zdjęcie → E-paragon PDF”. Długi paragon Biedronki
  (3 strony, 42 pozycje) zgadza się co do grosza na komputerze; na telefonie jeszcze nie. Długi paragon na kilku zrzutach dalej trzeba dodać jako PDF.
- **Kaufland, kupon na cały paragon — ZROBIONE** (2026-12-29, OTA): rozłożony po pozycjach bez „*”. Papierowy Kaufland nadal niesprawdzony na prawdziwym zdjęciu.
- **E-paragon Żabki — ZROBIONE** (2026-12-29): PDF albo zrzut ekranu (sklep, data, rabaty, kaucja).
- **Widgety i zegarek po wylogowaniu, ikony appek na komputerze — ZROBIONE** (2026-12-28, nowy APK telefonu i zegarka): ARCHITECTURE „CISZA PO WYLOGOWANIU”, „IKONY APPEK NA KOMPUTERZE”. Na telefonie i zegarku nieoglądane.
- **Tankowanie z paragonu, cisza po wylogowaniu, „To i następne” w Google — ZROBIONE** (2026-12-28): ARCHITECTURE pod tymi nazwami. Zapis serii w Google nie sprawdzony na telefonie (testy na udawanym Google).
- **Paragon ze zdjęcia — ZBUDOWANE** (2026-12-28, nowy APK): ARCHITECTURE „PARAGON ZE ZDJĘCIA”. Mierzone na komputerze tym samym kodem; na telefonie sprawdzony pierwszy paragon (Lidl, 15 produktów, wszystkie kwoty dobre); „Udostępnij”, czas i pamięć niesprawdzone. 5 prawdziwych zdjęć usera (3× stacja, Action, sklep rowerowy z dwoma wydrukami; poza repo): 5/5 suma, data, pozycje, też po obróceniu o 90/180/270°. Sztuczne: zwykłe 27/27 zdjęć i 162/162 pozycji (parser poprawiany na tych samych zdjęciach), długie 20–60 pozycji 219/220, bardzo złe 0/12, ale żadne nie przeszło jako pewne. Lidl z kasy (2 zdjęcia tego samego paragonu, 15 produktów z opustami i kaucją): oba w całości, też obrócone i pomniejszone. Literówki w nazwach poprawia słownik i Twoje wcześniejsze zakupy. Nadal potrzeba prawdziwych: Biedronka (układ wydruku z kasy odtworzony z pamięci), Kaufland.
- **Powtórzenia w kalendarzu, „co wtorek” z tytułu, cała seria Google — ZROBIONE** (2026-12-28): ARCHITECTURE „KWOTY I POWTARZANIE” i „Formularz wydarzenia”. Zapis serii w Google nie sprawdzony na telefonie. Zostawione: przesuwanie dnia całej serii.
- **Stare zadanie po aktualizacji i drobiazgi kalendarza — ZROBIONE** (2026-12-28): ARCHITECTURE „STARY START APPKI”. Okno odtworzone przez Androida: `plugins/withFreshIntent.js` (nowy APK). Odrzucone zaproszenie z drugiego kalendarza Google w telefonie dalej widać (expo-calendar nie podaje odpowiedzi).
- **Auto: wymiana licznika i sprzedaż — ZROBIONE** (2026-12-28): ARCHITECTURE „WYMIANA LICZNIKA I SPRZEDAŻ”. Zostawione: poprawić i usunąć da się tylko ostatnią wymianę; kwoty ze sprzedaży nie ma gdzie wpisać (przychód dodaje się zwyczajnie w Finansach).
- **Kwota ze schowka nad klawiaturą — ZROBIONE** (2026-12-27): ARCHITECTURE „Schowek nad klawiaturą”. Na telefonie jeszcze nie oglądane; Android może raz na skopiowany tekst pokazać dymek, że appka czyta schowek.
- **Kwoty w Finansach i zadania powtarzalne — ZROBIONE** (2026-12-27): ARCHITECTURE „KWOTY I POWTARZANIE”. Zostawione: pełna kwota z banku rusza saldo tylko dla wydatków dodanych od 28.12.2026 (starsze saldo user wyrównał już sam).
- **Alternatywa bez zdjęć:** appka Biedronki oddaje e-paragon jako plik JSON z danymi z kasy (trzeba włączyć w ich appce; nie wszystkie sklepy i kasy), więc „Udostępnij → Sapp” obyłoby się bez czytania zdjęcia. Prawdziwego pliku jeszcze nie widziałem. Lidl: jak dziś, tekst z Lidl Plus.
- **Drobiazgi — ZROBIONE** (2026-12-27): ekran alarmu „Wycisz” + klawisze głośności wyciszają (APK), kosz przy wpisie humoru z „Cofnij”, jedna stopka formularzy „Anuluj” + „Zapisz” (`design/FormFooter.tsx`).
- **Pieniądze: bankomat, „Własny”, opłaty razem — ZROBIONE** (2026-12-27): wypłata z bankomatu nie jest wydatkiem (wyłącznik w Finansach), „Własny” wybiera się na karcie płatności, kilka opłat z tej samej pory = jedno powiadomienie z sumą (wyłącznik „Opłaty razem”). Wpłata gotówki we wpłatomacie dalej jest przychodem, „Własny” stuka się ręcznie.

- **Kolekcja: album miesięcy i karta miesiąca (2026-12-27)** — zbudowane według obrazka zatwierdzonego przez usera (ARCHITECTURE
  „KOLEKCJA”). Bez sprawdzenia na telefonie: „Udostępnij” (obrazek z SVG przez systemowe okno).

**Do decyzji usera po nocnym audycie (2026-12-27)**
- Historia gita w publicznym repo zawiera stare przykłady z nazwiskiem nadawcy przelewu — przepisać historię czy zostawić.
- Wzorce: zostawiony próg „do 10% przypadkowych”. Ostrzejszy (5%) pokaże mniej fałszywych, ale i mniej prawdziwych.
- Wyłączony bank: natywny nasłuch i tak trzyma lokalnie ostatnie 50 płatności, żeby pokazać je po włączeniu. Kasować?
- Komputer: kółko myszy nad poziomą listą najpierw przewija ją w bok; okna bez „X” (działa Esc i klik obok); brak
  podświetlenia pod myszą; szerokość notatki ok. 120 znaków w wierszu.

- Trzecia tura audytu (2026-12-27): powiadomienia, zegarek i widgety, bank i paragony, regresje, formularze — poprawione (ARCHITECTURE „TRZECIA TURA AUDYTU”).
  Zostawione: „zł” bez groszy z powiadomienia („Płatność 200 zł”) trafia tylko na „Niezłapane”; „ŻABKA 1 120,00 PLN” (numer sklepu
  przed kwotą) czyta się jako 1120 zł; odhaczenia z zegarka zrobione bez zasięgu nie są sortowane po czasie; rzadki długi odcinek kroków
  przykrywa gęsty z tej samej appki; telefon 320 px: przebieg w serwisie ucięty, stykające się duże kwoty w tabeli.
  Czwarta tura (ta sama noc): trzech agentów sprawdziło same nocne zmiany, błędy poprawione. Zostawione: 320 px „+1” w kalendarzu miesiąca
  i długi tag przy odliczaniu; zadanie nazwane samym „[TAG]” ma na Dashboardzie tylko plakietkę; komputer: w Serwisie z kursorem
  w nazwie pierwsze kliknięcie w tło nic nie robi.
  Nic z tych tur nie było sprawdzone na telefonie ani zegarku.

- Znane i zostawione po drugiej turze (2026-12-27): element ukryty, bo starsza appka go nie znała, nie pojawi się sam po
  aktualizacji (dopiero po następnej zmianie); drzemka przypomnienia w nocy zmiany czasu.
  Telefon i komputer zaktualizować razem: stara wersja nadal wysyła bez sprawdzania chmury.

- Symulacje UX (2026-12-26, wersja webowa 360×740, przykładowe dane): wydatek 3 stuknięcia + kwota, zakupy ze sklepem 4, zadanie na jutro 4, odhaczenie 2, tankowanie z banku 3 + cyfry, wyszukanie wydatku 1 + słowo. 5500 wydatków: ekrany otwierają się tak samo szybko, start +0,3 s. Poprawione przy okazji: kwota zmiany nad „PLN”, ucięte długie saldo (`FitText` mierzy ułamki pikseli), nagłówek „Samopoczucie” 8 px. Zrobione po symulacji (2026-12-27): siatka nastroju na górze formularza, zadanie bez kosza w wierszu (przytrzymaj albo szczegóły), najmniejszy tekst 11 zamiast 10, podpisy kafli 12.

- „Twój rok” (2026-12-26): pełnoekranowe podsumowanie, od 20.12 w Daily → Miesiąc → karty → „Obejrzyj”, samo otworzy się 31.12 (ARCHITECTURE „TWÓJ ROK”).
- Samopoczucie (2026-12-26, OTA): spokojna strona humoru, mapa ciała z okresu i nowa oś, szukanie po ciele i humorze — zrobione (ARCHITECTURE „SAMOPOCZUCIE: MAPA, OŚ, STRONA HUMORU, SZUKANIE”). Prognoza wydatków do wypłaty odrzucona przez usera (każdy miesiąc inny).

- Bateria (2026-12-26): animacje stają pod otwartym oknem i po 30 s bez dotyku, noc bez pracy w tle, rzadsze budzenie zegarka i widgetu pogody (ARCHITECTURE „BATERIA: ANIMACJE, NOC, ZEGAREK, WIDGET”). Zegarek i widget dopiero z nowym APK. Po kilku dniach porównać zużycie w Ustawieniach Samsunga i w „Praca w tle (bateria)”.

- Przegląd wyglądu i UX (2026-12-26, OTA): wszystkie oczywiste błędy z 5 obszarów poprawione (ARCHITECTURE „PRZEGLĄD WYGLĄDU I UX”). Cztery zmiany wyglądu wybrane przez usera zrobione: Zadanie/Wydarzenie w „+” i przesuwanie tygodni, „automat za N zatwierdzeń”, ostatnia wypłata na karcie Pracy, skala pisma + wspólny nagłówek. Drobne: pływająca kwota po zatwierdzeniu płatności chwilę nachodzi na „PLN” na kaflu Saldo.

- Przegląd całej appki (2026-12-26): wszystko z listy poprawione (ARCHITECTURE „PRZEGLĄD CAŁEJ APPKI”). Tylko na telefonie, po nowym APK: kalendarze z telefonu (pierwszy raz mają zgodę — Android zapyta o odczyt i zapis, appka nie zapisuje), alarm zadania na odblokowanym telefonie, dwa alarmy pod rząd, odhaczenie z zegarka poza zasięgiem (nowa wersja też na zegarku).

- „+” w Finansach otwierał ostatnią transakcję (zgłoszenie z telefonu 2026-12-25): w wersji webowej nie do odtworzenia. Zabezpieczone: lista nie wystaje pod stopkę, szkło w przycisku nie łapie dotyku, szkic wydatku nie wczytuje się sam. Jeśli wróci — sprawdzić tytuł okna („Edytuj” = dotyk trafił w wiersz, „Nowy” = szkic).

- Łączone powiadomienie wieczorne (2026-12-25, humor + zadanie, przełącznik w Ustawienia → Powiadomienia): na telefonie niesprawdzone. Gdy humor wpisano z zegarka przy zamkniętej appce, połączone powiadomienie znika razem z zadaniem.
- Klawiatura do liczb „z telefonu” (2026-12-25, Ustawienia → Wygląd): działa tylko na telefonie, więc niesprawdzona. Sprawdzić: kasowanie, przecinek, przejście kwota → sklep → kwota, tankowanie „Dalej”.

- Klawiatura w arkuszu (2026-12-25: tankowanie, licznik, waga, saldo, kwota wydatku, stałe opłaty, budżety, prace przy aucie, olej, OC, przegląd, części, ustawienia pracy): na telefonie niesprawdzone. Na systemowej zostały, bo są między polami tekstowymi: pozycje paragonu.

- Ustawienia → Powiadomienia → „Sen rano” (2026-12-24, domyślnie wyłączone): pytanie z przyciskami Słabo/OK/Dobrze; na telefonie niesprawdzone.

- Wzorce: brzuch i zęby (2026-12-23) pokażą się po min. 5 dniach z bólem i 14 dniach danych. Jedzenie = zakupy z paragonów, nie to, co zjedzone. Ewentualnie dalej: miednica / ból miesiączkowy osobno (tylko za zgodą), kofeina i alkohol (brak takich kategorii jedzenia).

- Praca: wypłata za bieżący miesiąc (stuknij wypłatę → „za grudzień”, cała praca albo jedna). Potrącenia z wypłaty (LuxMed) liczą się za miesiąc wypłaty, więc po przełączeniu przeskakują o miesiąc — sprawdzić na telefonie, czy to oczekiwane.

- Ludzik: na telefonie sprawdzić pamięć i płynność obrotu (2 pliki × ~21 MB po zdekodowaniu na widok).


- **Narządy w widoku tułowia** (2026-12-21): przełącznik Skóra/Narządy, 16 narządów BodyParts3D dopasowanych do MakeHuman. Mięśnie dorobione jako trzecia warstwa (29 grup malowanych na skórze, rodzaj „zakwasy”). Dalej ewentualnie: macica/jajniki dla kobiety (BP3D ich nie ma), mięśnie z prawdziwego modelu zamiast mapy na skórze, warstwy też w widoku ręki/nogi.

- **Ból zapisuje się też przy zamknięciu** (2026-12-21, user: „jak zaznaczam, to czasami się nie zapisuje”): w chmurze nie było w ogóle kolekcji `sync_pains` — bóle nigdy nie trafiły do store'u, bo „Dodaj ból” bywał pod stopką, a zamknięcie gubiło zgłoszenie. Teraz `close()` w `PainSheet` zapisuje rozpoczęte zgłoszenie (stopka: „Zapisz ból i zamknij”). Sync na komputer działa przez istniejący `listBinding` `sync_pains`.

**2026-12-21 — Auto: ostrzejsze klatki obrotu.** OTA (~+6 MB obrazków). Arkusze obrotu 720×360 (było 480×240), układ 4×6. Do sprawdzenia na telefonie płynność obracania i pamięć (warstwa ~25 MB w pamięci zamiast ~11 MB); gdyby Xiaomi przycinał albo zrywał obrazy — zejść do 600×300.

**2026-12-21 — Ból: suwak z buźką, własne rodzaje.** OTA. Siła bólu = suwak (przeciągnij/stuknij) z buźką i kolorem zielony→czerwony; „Jaki to ból” = poziomy pasek, „+ własny” dodaje, krzyżyk usuwa (z „Cofnij”). Własne rodzaje synchronizują się między urządzeniami.

**2026-12-21 — Ciało: model MakeHuman; zamykanie arkuszy.** OTA (obrazki + JS). Ludzik = MakeHuman (CC0, bez podpisu): realne ciało kobiety/mężczyzny bez brodawek i z gładkim kroczem; ręce, nogi i dłonie widać z każdej strony (tułów ich nie zasłania). Arkusze zjeżdżają w dół całe zamiast znikać po 80 px. Auto w jasnym motywie: przy obracaniu ten sam dzienny render co w spoczynku (wcześniej nocny garaż → ciemniejszy); arkusz obrotu nadal ma połowę rozdzielczości HERO, więc w ruchu jest odrobinę mniej ostry. Znane: dłoń wisi bokiem (1. klatka od grzbietu), w widoku ręki/nogi z drugiej strony widać przycięte kawałki tułowia (przyciemnione).

**2026-12-21 — Ciało: ludzik 3D; sen w Samopoczuciu.** OTA (nowe obrazki + JS). Rząd w Daily: Kroki | Samopoczucie (sen rano, humor od 12:00) | Ciało. Ciało: ludzik 3D (obrót palcem), stuknięcie → głębiej (głowa → usta → zęby, ręka → dłoń → palec), „Wstecz” i gest cofania, potem rodzaj, siła, od kiedy. Przy następnym wpisie pyta „Nadal boli?” — zamknięcie bez potwierdzenia = przeszło. Głowa = prawdziwy skan (męska twarz, łysa — także dla kobiet; brak darmowego kobiecego skanu w tej jakości), strefy anatomiczne + policzki i broda. Znane ograniczenia: ręce/nogi/dłonie z manekina (manekin różni się tylko tułowiem, `body-m`/`torso-m`); dłoń obraca się wokół pionu, nie wokół własnej osi. Lepszy model (np. z rysami twarzy) = podmiana w `scripts/body-render` + `node sheet.js` (README). Lokalizacja do Wzorców nadal odłożona (user nie odpowiedział).

**2026-12-21 — Wzorce z większej liczby danych.** OTA. Doszły: jakość snu, samopoczucie i ból (z kafla Samopoczucie), telefon po 22:00, społeczności, wideo, gry, komunikatory, dni wypłaty i weekendy; nowy filtr „Samopoczucie”. Część wzorców wychodzi bez humoru. Pierwsze wzorce z samopoczucia — po ok. 2–3 tygodniach wpisów. Lokalizacji („gdzie używam telefonu”) nie ma — do decyzji, czy zbierać (uprawnienie, nowy APK).

**2026-12-21 — Samopoczucie i bóle.** OTA. W Daily rząd Kroki | Samopoczucie | Humor. Rano kafel pyta „Jak się spało?” (kropka = zapis, potem formularz), humor dopiero od 12:00. Formularz: sen, samopoczucie, ludzik (płeć z profilu, przód/tył) → obszar → część albo cały obszar → strona → rodzaj → siła; trwające bóle co dzień pytają „Nadal boli?”; objawy, notatka. Historia z przycisku na kafelku. Zegarek bez danych o baterii jest ukryty (kafel i okno Baterie). Jeszcze nie ma: poranne przypomnienie o samopoczuciu, szukanie w notatkach samopoczucia.

**2026-12-21 — Bateria bez zegarka (Xiaomi).** OTA. Telefon zapisuje poziom także przy odświeżaniu w tle; ładowanie, którego nie widać w odczytach, appka wykrywa po skoku poziomu („Ostatnio ładowany: ok. …”); zużycie %/h liczy się tylko z ciągłych odcinków; wykres ma przerwy tam, gdzie nie było odczytów. Na Xiaomi odczyty w tle zależą od Autostartu i „Bez ograniczeń” w oszczędzaniu baterii. Bateria zegarka idzie tylko z Wear OS z zainstalowaną appką Sapp na zegarku.

**2026-12-20 — Zwroty tylko informacyjnie.** OTA. Podpięty zwrot („+ zwrot” / „+ za wydatek”) nie zmienia już żadnej sumy: wydatek liczy się w całości (Stałe, kategorie, budżety, trend, pojazdy), a przelew zwrotu jest zwykłym wpływem. Na liście zostaje podpis „zwrot za X” / „zwrot 40 zł”.

**2026-12-20 — Części do auta z paragonu.** OTA. Pozycja z kategorią „Części i motoryzacja” liczy się do głównego auta swoją kwotą (Amazon 92,81 zł z pokrowcem 25,99 zł → auto +25,99 zł), cały wydatek w tej kategorii — w całości. Widać w Pojazdach (miesiąc, rok, koszt/km, lista „Wydatki pojazdu”: „25,99 zł z 92,81 zł”), na kafelku auta i w podsumowaniu roku. Odepnij od auta = przestaje się liczyć.

**2026-12-20 — Auto: ten sam lakier w obrocie i w spoczynku.** OTA. W jasnym motywie obracane auto (render nocny) ma teraz ten sam kolor co stojące (render dzienny) — wcześniej było wyraźnie ciemniejsze i szare. Po puszczeniu palca auto po ok. 1 s samo wraca do widoku startowego, czyli ostrej klatki (obrót z natury jest w połowie rozdzielczości).

**2026-12-20 — Auta w jasnym motywie.** OTA. Ciemne lakiery jaśniejsze (granat/grafit nie są już plamą), lżejsze cieniowanie przy obracaniu i w spoczynku; cień pod liftbackiem i SUV-em nie urywa się prostą linią; bez żółtej mgły ze snopu świateł uciętej krawędzią karty (snop tylko w ciemnym motywie, lampy dalej świecą). Ciemny motyw bez zmian.

**2026-12-20 — Bank: złapane formaty i zgoda.** Ustawienia → Finanse → „Wzory powiadomień” (dawniej „Niezłapane i nauka formatu”): każdy format, który appka złapała, zapisuje się z przykładem i odczytem (kwota, sklep, ile razy) — stuknięcie pokazuje, co jest kwotą, a co sklepem, i pozwala poprawić (zapis = własny wzór). To OTA. Nowy APK: appka sama sprawdza „Dostęp do powiadomień” — gdy go brak, w Finansach jest wiersz „Bank nic nie łapie” z przejściem do ustawień systemu, a w Ustawieniach „BRAK” zamiast ogólnego opisu. Przy każdym wejściu appka prosi system o ponowne podpięcie nasłuchu (MIUI go ubija).

**2026-12-20 — Monety w Saldzie na mniejszych telefonach.** OTA. Piksel monety to teraz cała liczba pikseli ekranu (wcześniej na Xiaomi rzędy miały nierówną grubość, brzegi były rozmyte), stosiki stoją obok siebie z przerwą zamiast zlewać się w jeden klocek, a na wąskim kaflu robią się mniejsze, żeby nie wejść na „−wydatki”.

**2026-12-20 — Kalendarz „Rodzina” i wibracje na Xiaomi.** OTA. Kalendarze z telefonu zaznaczają się same (wszystkie poza świętami i urodzinami) przy następnej synchronizacji — zmiany z kalendarza „Rodzina” w Google trafiają do appki i Pracy bez przenoszenia do „Mój kalendarz”. Ustawienia → Kalendarz → Kalendarze z telefonu: przy każdym liczba wydarzeń (±2 mies.) i „ukryty w telefonie”. Na telefonach innych niż Samsung wibracje to zwykłe, mocne brzęczenie (siła z Ustawień → Wibracje).

**2026-12-20 — Szukaj → Ustawienia.** OTA. Lupa: pod wynikami „Szukaj „bank” w Ustawieniach” — otwiera Ustawienia z tą frazą (wcześniej „bank”, „kopia”, „powiadomienia” dawały „Nic nie znaleziono”). „Wstecz” wraca do wyników szukania. Lupa szuka też w kalendarzu (własne, Google, kalendarze telefonu): najbliższe pierwsze, stuknięcie = ten dzień w Zadaniach.

**2026-12-20 — Pusty miesiąc w Finansach.** OTA. Bez wydatków pasek „Wydatki” jest pustym torem (wcześniej dwie kreski), a „+0,00 / −0,00” pod saldem szare zamiast zielono-czerwonych. Daily → Miesiąc: przy 0,00 bez historii „—” zamiast mylącego „nowe”.

**2026-12-20 — Klawiatura od razu (część 2).** OTA. Nowe wydarzenie (tytuł), Szukaj zadań, pogoda bez miasta („Stuknij i wpisz miasto”), nowa dobra rzecz dnia, nowy / zmiana nazwy katalogu notatek — kursor od razu w polu (wcześniej goły `autoFocus`, który na Androidzie w arkuszu nie otwierał klawiatury).

**2026-12-20 — Praca: prefiks podpowiedziany z kalendarza.** OTA. Przyczyna u dziewczyny: zmiany „BISTRO 12:00-17:00 5H 31 ZŁ/H” były w kalendarzu appki, ale prefiks pracy ich nie łapał, a „Licz jako pracę” było schowane w miesiącu, którego nie dało się otworzyć (bez złapanych zmian wiersz był nieaktywny, a listopad bez zmian nie trafiał do porównania). Teraz: gdy praca w trybie kalendarza nic nie łapie (−120…+60 dni), na karcie podpowiedź „„BISTRO” — N wydarzeń z godzinami… To zmiany?” → „Licz jako pracę” ustawia prefiks (z „Cofnij”, × = nie pokazuj więcej); w Edytuj chipy „+ BISTRO (N×)”; miesiąc z samymi „innymi” wydarzeniami da się otworzyć. Brak stawki, a w tytułach zmian jest „31 ZŁ/H” → „Ustaw 34,00 zł/h” (stała stawka, z „Cofnij”). Kafelek roku: „wypłacone” zamiast mylącego „zarobione”. Prefiks łapie też tytuły ze spacją / niewidocznym znakiem na początku (Google ich nie przycina). Jeśli u niej dalej nic: zrzut ekranu Praca + Edytuj.

**2026-12-20 — Zadania: termin z tytułu.** OTA. „Kupić mleko jutro 18:00” → zadanie „Kupić mleko” na jutro 18:00 (podpowiedź pod tytułem, × = zostaw bez terminu). Rozumie: dziś, jutro, pojutrze, za tydzień, w piątek, 24.12, 18:00 / o 18.

**2026-12-20 — Przewodnik: prawdziwe „✓”.** OTA. Przy pierwszym uruchomieniu „✓” przy powiadomieniach / dokładnych przypomnieniach pojawia się tylko, gdy zgoda naprawdę jest (wcześniej też po odmowie). Bank i czas z telefonu bez zmian — sprawdzenie zgody wymagałoby nowego APK (pomysł na później).

**2026-12-20 — Zatwierdź wszystkie.** OTA. Ustawienia → Finanse → Płatności do zatwierdzenia (albo „jeszcze N” na Finansach): przycisk na dole zatwierdza wszystkie bez uwag naraz, z „Cofnij”. Kwoty tam po polsku (12,50 zamiast 12.50), też w edycji wydatku i salda.

**2026-12-20 — Zablokowana zgoda.** OTA. Kalendarze z telefonu i powiadomienia: gdy system już nie pyta o zgodę (odmowa wcześniej), przycisk otwiera ustawienia appki zamiast nic nie robić; po powrocie lista kalendarzy sama się odświeża.

**2026-12-20 — Logowanie bez straszenia.** OTA. Anulowanie wyboru konta nie pokazuje już „Błąd logowania: Google nie zwrócił idToken”; brak sieci / zła wersja appki / brak Usług Google Play mają zrozumiały komunikat. Kafelek „brak · Kalendarz” na Dashboardzie → „nic w planie”.

**2026-12-20 — Nowy wydatek od razu z klawiaturą.** OTA. „+” → pisz nazwę, „Dalej” → kwota → Zapisz. Edycja bez klawiatury. Tak samo „Dodaj pojazd” / „Dodaj pracodawcę”: od razu pisz nazwę (domyślna znika).

**2026-12-20 — Audyt UX: Cofnij.** OTA. „Cofnij” widać też nad otwartym arkuszem (wcześniej chowało się pod nim). Z „Cofnij”: odrzucenie płatności z banku (× obok ✓), usunięcie pracy, wzory i lista niezłapanych.

**2026-12-20 — Ciekawostki paczka 6.** OTA. +14 (razem 160) z wykresami i od razu po angielsku (`i18n/en/facts/p7.ts`); test pilnuje EN dla każdej.

**2026-12-20 — Opis i zwrot pod wydatek.** OTA. Każdy wpis: pigułka „+ opis”. Przychód (np. od Olesi za zakupy):
„+ za wydatek” → wybierz zakupy — przychód przestaje być przychodem, zakupy liczą się netto. Z wydatku: „+ zwrot”.
Pomysł na później: przy przychodzie z banku od osoby z listy podpowiedzieć „za wydatek?”.

**2026-12-19 — Praca: stała stawka.** OTA. Edytuj → „2 · Godziny i stawka” → Z wypłat (jak dotąd) albo Stała zł/h (wpisana).

**2026-12-19 — Kalendarze z telefonu.** Nowy APK. Ustawienia → Kalendarz → „Kalendarze z telefonu” → zgoda → zaznacz kalendarz (np. Xiaomi). Wydarzenia tylko do odczytu, liczą się w Pracy.

**2026-12-19 — Praca: zmiany, które nie pasują.** OTA. Praca → stuknij miesiąc → „Inne wydarzenia z godzinami” → „Licz jako pracę”. Pusta lista = zmian nie ma w kalendarzu, który appka czyta.

**2026-12-17 — Widgety po angielsku + jedno wydanie „Zegarek”.** Teksty widgetów z appki: OTA; napisy natywne: nowy APK. Zegarek: zawsze ten sam link `releases/download/zegarek/sapp2-wear.apk` (MAINTENANCE §8).

**2026-12-17 — Praca: co łapie z kalendarza.** OTA. Kolejne miesiące → stuknij miesiąc → lista zmian; stuknięcie zmiany = nie licz / ±½ h / jak w kalendarzu. Liczy się wszędzie (stawka, wypłaty, zegarek).

**2026-12-17 — Praca: zmiana na żywo.** OTA. W trakcie zmiany z kalendarza pod paskiem godzin zielona linia „trwa zmiana · 3 h 12 min z 8 h · +X zł · do 14:30”, odświeżana co 30 s (`workMonthProgress().live`).

**2026-12-16 — Wersja angielska.** OTA. Ustawienia → Ekrany i moduły → Język (Polski / English / jak system) albo przycisk na ekranie logowania. Przetłumaczone ekrany i powiadomienia.
Tłumaczenie przy wyświetlaniu (ARCHITECTURE „Wersja angielska”); słownik uzupełniany ekran po ekranie —
stan: `node scripts/i18n/extract.js`. Ciekawostki (146) i wykresy też po angielsku. Widgety i zegarek — później osobno (2026-12-17 / 2026-12-19).

**2026-12-16 — Raporty od wszystkich.** OTA + nowe reguły Firestore (wkleić `firestore.rules` w Console) + dokument
`admins/{Twoje UID}` (instrukcja i UID w samej appce: tryb dev → Diagnostyka → Raporty od wszystkich). Potem
„Kopiuj dla Claude” → wkleić w czat → poprawki najczęstszych błędów.

**2026-12-16 — Ustawienia → Synchronizacja.** OTA. Osobna sekcja: stan, ile zmian czeka (i z czego), kiedy ostatnio
wysłano/odebrano, „Synchronizuj teraz”. Wiersz synchronizacji wyjęty z sekcji Dane.

**2026-12-15 — Synchronizacja telefon → web.** OTA. Odhaczenia/zmiany zrobione tuż przed schowaniem appki nie
docierały na web: sieć Firestore gasła razem z wypchnięciem, zapis czekał do ponownego otwarcia. Teraz `pauseCloudSync`
czeka na zatwierdzenie (max 8 s), zmiany w pierwszych 2,5 s po starcie idą przez `pushPendingNow`, edytor karoserii
zapisuje szkic przy schowaniu. Na stronie Sapp2 nowe zrzuty Finansów i Zadań (stare miały pusty „+”).

**2026-12-15 — Przegląd UI ekran po ekranie** (13 ekranów, ciemny i jasny). OTA. Poprawione: szklany „+” bez ikony
na webie (warstwa absolute nad ikoną), nagłówek Tabeli wydatków w jednej linii (okres pod nim), nagłówek Ustawień
jak na innych ekranach (17, primary). Reszta spójna; puste „duchy” w listach zostają (celowe, `FitList`).

**2026-12-15 — Ciekawostki: wszystkie przepisane + wykresy.** OTA. 146 ciekawostek w nowym formacie (paczka 5: +14), każda z wykresem
(słupki, kratka 10×10, oś czasu) w kolorze ikony (`utils/factViz.ts`). Kolejne paczki pisać od razu z wykresem.

**2026-11-29 — Auto 3D na Dashboardzie, notatka na kaflu Ciekawostki, widget pogody z odczuwalną.** NOWE APK
(widget); reszta działa też z OTA.
- [ ] NA PÓŹNIEJ (user 2026-11-29, gdy appka będzie do sprzedaży): więcej modeli aut do wyboru (każdy model = 3 arkusze
  z `scripts/car-render/`, wybór modelu przy pojeździe). Auto w karcie głównej Pojazdów + Terminy już są (niżej);
  zostało: oś czasu tankowań i serwisów zamiast list.
- [x] (user 2026-12-11: wpisane) Pojazdy → Terminy (2026-11-29): wpisać prawdziwe daty przeglądu (z dowodu), OC (od–do) i ostatniej wymiany oleju
  (przebieg). Sprawdzić na telefonie: przypomnienia OC/przeglądu 14 i 2 dni przed o godzinie z Ustawień, stuknięcie
  otwiera Pojazdy; na Dashboardzie pod nazwą auta „OC za N dni”, gdy ≤30 dni.
- [x] `__tests__/cloudBackup.test.ts` — mock `react-native` + test dostosowany do 2 wersji kopii (meta + meta_prev).
- [x] (user 2026-12-11: wpisane) Pojazdy → Edytuj → „Moje od”: ustawić prawdziwą datę zakupu i przebieg przy zakupie.

**2026-11-27 — Deszcz w scenie pogody zależny od realnego natężenia** (OTA). `utils/weather.ts` `precipIntensity`
(mm/h z bieżącej i prognozy na tę godzinę, skala log) → `WeatherScene intensity`: liczba kropli 5–26, długość smugi,
tempo, bliższe/dalsze krople, rozpryski od ~1 mm/h. Kafel Dashboardu i karta „teraz” w oknie pogody.

**2026-11-25 — Pusty, szary kafel Humor po dodaniu humoru** (zgłoszenie z telefonu, w przeglądarce się nie powtarza).
Poprawki (OTA): wpisy humoru porządkowane przy każdym zapisie, wczytaniu i syncu (`utils/moodClean.ts`: brak
energii = 3, tekst → liczba, wpis bez nastroju odpada), kafel liczy tylko poprawne wpisy, szybka kropka zapisuje
chwilę po puszczeniu palca.

**2026-11-25 — Nazwa z powrotem: Sapp** (ARCHITECTURE „NAZWA”). NOWE APK (nazwa pod ikoną).

**2026-11-25 — Godzina przy Dziś/Jutro/Za tydzień + alarm zadania, spokojniejsze Ciekawostki.** OTA (natywny ekran
alarmu jest już w APK #360).
- [x] Dwa alarmy pod rząd (2026-12-15): opis ma listę wszystkich alarmów z porami, AlarmActivity bierze ten, którego
  pora właśnie minęła. Działa od nowego APK (stare czyta pola główne = najbliższy alarm, jak wcześniej).

**2026-11-23 — Mniej kolorów + animowana pogoda** (ARCHITECTURE „MNIEJ KOLORÓW + SCENA POGODY”). OTA.
- [ ] USER: zachować u siebie kopię klucza podpisywania APK (sekret GitHub KEYSTORE_BASE64 + hasło
  ANDROID_KEYSTORE_PASSWORD) — sekretu nie da się odczytać z GitHuba, a bez klucza aktualizacja = odinstalowanie appki.

**2026-11-23 — Formularz wydatku uporządkowany + wzorce dni pracy** (ARCHITECTURE „FORMULARZ WYDATKU: PIGUŁKI…”,
„WZORCE: ROZBICIE DNI PRACY”). OTA.
- [x] ODRZUCONE przez usera 2026-12-11 (też: limit Słodycze, „te same dni / cały miesiąc”): prognoza końca miesiąca w Finansach, podsumowanie tygodnia, ten sam styl
  w Zdrowiu/Pojazdach/Subskrypcjach, Ustawienia z grupami i szukaniem, bateria per appka (szacunek, APK).

**2026-11-22 — Wydatek: wklejka paragonu sama się rozpoznaje i zwija; bez pływającego przycisku; data z banku
czytelna.** OTA. (Uporządkowanie formularza — zrobione 2026-11-23, wyżej.)

**2026-11-22 — Pogoda 2.0** (ARCHITECTURE „Pogoda 2.0”). OTA. User szuka przykładów do inspiracji — po nich
kolejna runda (np. kafel pogody na Dashboardzie w tym samym stylu).

**2026-11-22 — Czas z telefonem: naprawa „17 h 19 min” + czytelniejszy panel** (ARCHITECTURE „CZAS Z TELEFONEM”).
Liczenie = nowe APK (moduł v2), panel i popup kategorii = OTA.

**2026-11-22 — Notatki: kolor i wzór strony + ołówek i zakreślacz** (ARCHITECTURE „Strona notatki”, „Narzędzia”). OTA.
- [ ] Do decyzji: widget notatki na pulpicie w kolorze strony (wymaga APK — plugin `withNoteWidget.js`).

**2026-11-22 — Odświeżanie w tle, zegarek w kartach, wzorce na Dashboardzie** (nowe APK + Wear). Do sprawdzenia:

**2026-11-22 — Wzorce zachowań + rozrywka w telefonie** (ARCHITECTURE „WZORCE ZACHOWAŃ”). Odblokowania na godzinę
wymagają nowego APK (moduł UsageStats `uh`), reszta OTA.
- [ ] Oznaczyć źle złapane appki (Czas z telefonem → stuknij appkę).
- [x] Podejrzane „zwykle do tej pory” — przyczyna: sesja bez początku liczona od północy (17 h w środę) + nakładanie
  okien; naprawione w module v2 (patrz wyżej).

**2026-11-22 — Bateria i czas z telefonem na komputerze: scalanie zamiast zastępowania** (ARCHITECTURE „DANE Z
TELEFONU NA KOMPUTERZE”). Historia baterii 30 dni (było 4), komputer pokazuje ostatni odczyt z godziną. Tylko JS.

**2026-11-22 — Zadania: bez „Ukończ zadanie” w szczegółach, edycja kroków, ładniejsze kafle** (user: przycisk
mylił się z „Zapisz” i kończył zadanie). Szczegóły: główny przycisk „Gotowe” = zamknij (zapis i tak od razu); całe
zadanie kończy się tylko kółkiem na liście. Kroki: stuknięcie w treść = edycja + strzałki wyżej/niżej (StepsEditor,
też w formularzu nowego zadania). Kafel na liście: kolor tagu jako sierp po łuku lewego rogu (karta przesunięta
o 4 px nad kolorem), postęp kroków = pierścień wokół kółka zamiast paska na dole. Tylko JS (OTA).

**2026-11-22 — Jedna dobra rzecz z dnia** (ZBUDOWANE; ARCHITECTURE „JEDNA DOBRA RZECZ Z DNIA”): kafel w Daily (wpis,
seria, wieczorem podświetlony, w gorszy dzień „Pamiętasz?” ze starą dobrą rzeczą), pole w zapisie humoru, wpis
w pamiętniku, karta i zależność w statystykach humoru, wyszukiwarka, sync i kopia. Tylko JS (OTA).

**2026-11-21 — Zegarek: licznik zarobków, humor palcem, tętno** (ARCHITECTURE „ZEGAREK: PRACA, HUMOR, TĘTNO”).
Wymaga nowego APK telefonu (odbiór `/sapp2/mood/`) i nowego `sapp2-wear-N.apk` (ADB).
- [x] Tętno — USUNIĘTE z zegarka (user, 2026-11-22).
- [x] Humor z zegarka kasuje przypomnienie 21:00 (naprawione 2026-11-22, notifeeBackground + praca w tle).

**2026-11-18 — Reguła „zawsze przelew własny”** (`CategoryRule.kind 'own'`, `ruleOwnFor`): w oknie przelewu
własnego chip „Zawsze przelew własny dla „trade republic””, też w Ustawieniach → Reguły. Działa dla wydatków i
wpływów (bank, ręcznie), oznacza od razu dotychczasowe; ręcznie ustawiony kubeł wygrywa.

**2026-11-18 — Zachęta do humoru**: kafel Daily bez dzisiejszego wpisu = „Jak minął dzień?” + 5 kolorów
(stuknięcie = wpis, energia średnia, `services/moodReminders.ts` addQuickMood), seria dni (`utils/moodReminder.ts`
moodStreak), wieczorem (≥18) kafel podświetlony. Przypomnienie (domyślnie 21:00, Ustawienia → Powiadomienia):
7 dni do przodu, tylko dni bez wpisu, przyciski Słabo/OK/Dobrze zapisują w tle (notifeeBackground), stuknięcie →
Daily z otwartym wpisem. `store/moodReminderStore.ts` (lokalnie), hooks/useMoodReminderSync.ts w _layout.

**2026-11-18 — Rodzaj jedzenia całego wydatku** (`Expense.foodSubcat`, nowa podkategoria „Fast food i na
mieście”): w edycji, gdy wydatek liczy się jako Jedzenie i nie ma pozycji paragonu, zamiast kategorii
Zmiennych jest „Rodzaj jedzenia” (Auto = podpowiedź z nazwy, `guessMealSubcat`). `foodSplitOf`/
`foodByCategory`: reszta jedzenia → foodSubcat albo podpowiedź z nazwy (też stare wydatki) albo „inne”.
Rename/usuwanie kategorii jedzenia obejmuje pole (categoryRegistry).

**2026-11-18 — Godzina jako kółka** (`components/design/WheelColumn.tsx`, PickerHost): godziny 00–23 i minuty
00–59, zapętlone, przyciąganie, ząbek wibracji (`haptic.tick`), stuknięcie w pozycję. Dotyczy wszystkich
pickerów godziny (Zadania, wydarzenia). Łańcuch data → godzina bez zmian.

**2026-11-18 — Natywny ekran alarmu (wymaga APK)**: user: „przy zgaszonym ekranie wybudza, ale nie ma
alertu, ekran blokady się podświetla i gaśnie; brak dźwięku”. Przyczyna: pełny ekran otwierał MainActivity,
a „nad blokadą” włączał JS — za późno. Teraz `AlarmActivity` (withFullScreenAlert.js, bez RN):
showWhenLocked/turnScreenOn w manifeście (TYLKO ta Activity), dźwięk MediaPlayer USAGE_ALARM, wibracja z
atrybutami alarmu, „Wyłącz” / „Otwórz appkę” (prosi o odblokowanie), bezpiecznik 2 min. Dane:
`LockScreen.setAlarmPayload` (SharedPreferences) przed zaplanowaniem. Kanały testów v2 bez dźwięku.

**2026-11-18 — S-Pen i widget rysunku (wymaga APK)**:
- `plugins/withStylus.js`: MainActivity.dispatchTouchEvent → StylusState (BUTTON_STYLUS_PRIMARY), StylusModule.isButtonDown()
  (sync). DrawingCanvas: trzymany przycisk = gumka na kreskę (Ustawienia → Notatki i S-Pen).
- Palec przewija, rysik rysuje: `store/penStore.ts` (`fingerScroll`, aktywne dopiero po wykryciu rysika — `stylusSeen`
  z pointerType gestu). Pan `manualActivation` + `mgr.fail()` dla palca; app/note.tsx: GH ScrollView + „strona niżej”.
- Widget notatki: kadr rysunku wg rozmiaru widgetu (getAppWidgetOptions, onAppWidgetOptionsChanged) — za niski
  widget = górna część rysunku na pełną szerokość.
- Przewijanie w trybie rysunku (poprawka 2026-11-18, „tylko kropki”): natywny scroll wyłączony, gest płótna
  sam przewija stronę (scrollTo) — dwa palce zawsze, jeden palec gdy rysuje tylko S-Pen. Kreska startuje od razu.

**2026-11-18 — Zakładka humoru** (`components/mood/MoodStatsSheet.tsx`, `utils/moodStats.ts`): średnia 30 dni,
wykres 30 dni, rok w pikselach, dni tygodnia, „Co wpływa na humor” (sen/kroki/wydatki/słodycze/weekend), tagi.
Tagi w edycji wydatku: wybrane nad podpowiedziami z odstępem.
Rekordy (CollectionSheet): kafelki w dwóch grupach (Ty / Pieniądze); stuknięcie = szczegóły (kiedy, skąd, powiązane
transakcje → edycja AddExpenseModal), ręczny wpis z poziomu szczegółów. `Rec.ids/detail` w utils/records.ts.
Wydatkowe rekordy i „najdroższe” w kartach miesięcy liczone BEZ stałych opłat.

**2026-11-18 — OTA nie docierało (naprawione w CI)**: APK #278 ma w środku runtime `cac0c1a6…` (gradle liczy
fingerprint po prebuildzie), a joby decide/OTA publikowały pod `3e8af9de…` → telefon: „aktualna”. Teraz:
build APK przypina `runtimeVersion` = FP z decide; OTA publikuje pod runtime z `.github/ota-runtime-map`
(stare APK) albo FP. Ustawienia → Aplikacja → „Paczka JS” pokazuje runtime APK.
- [ ] Gdy user zainstaluje #285: wiersz #278 w `.github/ota-runtime-map` jest już martwy (FP się zmienił) — można usunąć.
  UWAGA: dopóki telefon ma #278, NIE dostaje OTA po 22fd5d6 (runtime cac0c1a6 ≠ 5670c3ec).

**2026-11-17 — Widget notatki pokazuje rysunek** (wymaga APK): `utils/widgetNote.ts` `buildNoteWidgetDrawing`
(kreski przycięte do treści, max 6000 punktów, kolory → format Androida) → `plugins/withNoteWidget.js`
maluje bitmapę do `note_drawing` (pióro = wygładzona ścieżka, pędzel = odcinki z grubością z nacisku).

**2026-11-17 — Profil + nowe zakładki Ustawień**: `store/profileStore.ts` (`profile-v1`, sync w docu
`prefs.profile`, w kopii), `utils/profile.ts` (wiek, następne urodziny, BMI), `components/profile/ProfileSheet.tsx`.
Ustawienia: „Profil i konto” · „Powiadomienia” (progi + testy) · „Wygląd i działanie” · „Aplikacja”
(aktualizacja, wersja, paczka JS, PWA) · zaawansowane „Diagnostyka” (dziennik błędów, commit, testy).
Urodziny ≤14 dni → wpis w „Najbliższych eventach”; BMI/wiek w panelu wagi.

**2026-11-17 — Bateria (panel), Praca na web, scroll na web**:
- Bateria: natywny BatteryLog (withWearSync.js: `battery_log_phone.json` / `battery_log_watch.json`,
  ~4 dni), temperatura z zegarka; `components/battery/BatterySheet.tsx` (tap w kafel). Historia
  na komputer przez doc `devices`. Wykresy zapełnią się po kilku godzinach działania nowego APK.
- Praca na web: gcalMirror dokłada starsze zmiany pracy (doc `gcal`), stawka jak na telefonie.
- Web scroll: AppBottomSheet (scrollable=false) `webShrink`; `services/webWheel.ts` — kółko →
  poziomo dla pasków przewijanych tylko w poziomie.

**2026-11-17 — Testy powiadomień od zera** (`app/notify-test.tsx`, `services/notifyTests.ts`; Ustawienia →
Alerty → „Testy powiadomień”): 5 testów w kolorach, JEDNO powiadomienie na test (stare wysyłały też
„natychmiastowe” → podwójne odpalanie). Natywnie (`withFullScreenAlert.js`): `wakeScreen` (wake lock
ACQUIRE_CAUSES_WAKEUP, uprawnienie WAKE_LOCK), `canUseFullScreenIntent` / ustawienia FSI (Android 14+).
Kafel baterii: same ikony, czerwień < 25%.

**2026-11-17 — Transakcje pogrupowane** (`utils/txGroup.ts`): Dni/Tygodnie/Miesiące/Lata, nagłówek z sumą
(bez przelewów własnych, przyklejony), wiersz: nazwa wyróżniona, kategorie pozycji paragonu albo
opis/kategoria/#tagi, godzina; pasek koloru kubła. Ciekawostki: usunięte 22 najbardziej znane (97 zostało).
- [x] Pierwszy push z EXPO_TOKEN — CI idzie ścieżką OTA (2026-11-18, po naprawie runtime).

**2026-11-17 — Ciekawostki paczka 2**: +49 (razem 119, ok. 4 mies. przy 1/dzień). Kolejna paczka
przed wyczerpaniem — nowe id z sufiksem paczki (`x3-…`).

**2026-11-17 — Kolekcja (karty miesięcy + rekordy), zegar Dashboardu, Praca na web**:
- [ ] Rekordy kroków/snu rosną od dziś (dziennik startuje z 30 dni Health Connect) — starsze wpisać ręcznie.

**2026-11-17 — Pojazdy: stuknięcie płatności** → `components/vehicles/VehicleExpenseSheet.tsx`:
edycja (AddExpenseModal w vehicles.tsx), „Nie do <auto>”, „To było na…” (kategoria Zmiennych +
odpięcie), inny pojazd; wszystko z Cofnij.

**2026-11-16 — Średnia w Tabeli z zerami + kalendarz zakresu w Transakcjach**:
- Średnia w `utils/expenseTable.ts` = pełne miesiące od pierwszego z danymi, RAZEM z zerami
  (zapasy kupione w przód). Filtr dat: `components/design/RangeCalendar.tsx` + `utils/dateRange.ts`
  (1. stuknięcie = dzień, 2. = zakres; filtruje od razu) zamiast wpisywania DD.MM.RRRR.

**2026-11-16 — Przelew własny + Prąd/Internet z tagów**:
- [ ] Stare przelewy własne z importu sapp NIE mają flagi (kategoria nie została zachowana) —
  user oznacza ręcznie (edycja → „Własny”). Jeśli rachunek z importu ma `fvOverride`
  'variable', zostaje w Zmiennych (zmienić w „Rozlicz jako”).

**2026-11-16 — Ciekawostki 2.0** (70 faktów, 10 na dziedzinę ≈ 2,5 mies. przy 1/dzień):
- [ ] Dopisać kolejną paczkę faktów przed wyczerpaniem (nowe id; dziedziny, które user lubi najbardziej). Ostatnia: paczka 6 (2026-12-20), razem 160; następna = id z sufiksem `7` (`z7-…`), z wykresem i EN w `p8.ts`.

**2026-11-16 — zegarek: zadania z krokami + kalendarz, bez wydatków; historia/kosz zadań**:

**2026-11-16 — Tabela wydatków (Sheets) + FitText na komputerze**:

**2026-11-16 — nowe logo (białe #D6D6D6, SVG)**: `assets/logo.svg` → ikona, adaptive, splash,
PWA, ekran ładowania/logowania (`src/ui/Logo.tsx`), ikona zegarka (vector). Ikona i splash
wchodzą tylko z nowym APK (CLAUDE.md zasada 2); launcher może trzymać starą w cache.

**2026-11-16 — bateria Galaxy Watch** (nowy APK + nowa appka na zegarek z wear.yml):
- [x] Komputer: bateria telefonu i zegarka przez chmurę (doc `devices`) — 3 paski.

**2026-11-16 — kopia robocza zadania**: zamknięcie formularza bez „Dodaj” nie gubi treści.
- [x] Ten sam wzorzec dla wydatku i wydarzenia (2026-12-15): `store/formDraftStore.ts` (klucze 'expense'/'event'), tylko NOWE (nie edycja, nie wklejony paragon), baner „Przywrócono szkic · Wyczyść”.

**2026-11-16 — notatki: B/I/U wyłącza się ponownym kliknięciem; płynny rozmiar 10–48 px**
(miejsce edycji z różnicy tekstów, nie z kursora — Android wysyła zaznaczenie przed tekstem).

**2026-11-16 — Daily: Miesiąc do dziś** (vs te same dni 3 poprz. mies., prąd sezonowo):

**2026-11-16 — kamienie milowe zadań + motywacja** (lista, szczegóły, widget, Daily,
Dashboard, szukanie, zegarek):

**2026-11-16 — zadania jako kafelki**: pasek i pigułki tagów w kolorze z kalendarza
(`utils/taskTags.ts`: [PUR] w kalendarzu niebieskie → tag PUR niebieski), termin z ikoną.

**2026-11-15 — kreator kolorów ze spektrum** (notatki → kolor → Kreator):

**2026-11-15 — własny picker daty/godziny** (zamiast szarego systemowego, user: „takie
elementy surowe miałeś zrobić”): zadania, wydatek, wymiany, wydarzenia, tankowanie, płatności.

**2026-11-15 — notatka: klawiatura zasłaniała pasek** (edge-to-edge, okno się nie
kurczy) → padding = wysokość klawiatury (`useKeyboardHeight`) w app/note.tsx.
- [x] Pozostałe pełne ekrany z polami (2026-12-15): `hooks/useKeyboardScroll.ts` w bank-review, import-sapp, onboarding.
  Reszta pól siedzi w sheetach (AppBottomSheet sam odsuwa się od klawiatury) albo na górze ekranu (wyszukiwarki).

**2026-11-15 — Dashboard: klikalne kafle + mocniejsze wibracje:**

**2026-11-15 — budżety na podkategorie jedzenia** (słodycze, przekąski, napoje…):
- [x] ODRZUCONE 2026-12-11: Finanse → Budżet → Nowy budżet → sekcja „Jedzenie”: dodać limit na Słodycze,
  sprawdzić kwotę wydaną vs Wydatki → Jedzenie → Słodycze (mają być równe).

**2026-11-15 — sen bez faz:** źródło nocy z fazami (zegarek) wygrywa teraz z dłuższą
sesją bez faz (np. tryb snu telefonu), o ile ma ≥ 60 % jej długości (`pickSleepSource`).

**2026-11-14 — do sprawdzenia na telefonie / do zrobienia przez usera:**
- [x] Sekret `EXPO_TOKEN` dodany (2026-11-17); OTA działa od APK #285 (przypięty runtime).
- Dalej z planu: reguły kategoryzacji użytkownika → status zdrowia appki → ustawienia
  zaawansowane (progi) → układ Dashboardu → widget notatki → poprawki z testów.

- **[sprawdź na telefonie, 2026-11-13] Wydajność**: wejście w Finanse bez
  przycinki (sheety montują się dopiero przy otwarciu, ukryte zakładki zamrożone).
  Jeśli nadal laguje — zgłoś który ekran/akcja, zmierzę konkretnie.
- **[sprawdź] Pogoda/sen w kafelkach**: legendy (deszcz % / chmury %, pasek 7 dni),
  "Radar opadów" otwiera RainViewer w przeglądarce.
- **[sprawdź] Synchronizacja telefon ↔ komputer (2026-11-13)**: wydatki, stałe
  opłaty, wymiany, pojazdy, praca, saldo, sen/kroki (podgląd na komputerze).
  Pierwsze uruchomienie nowej wersji na telefonie wysyła wszystko (przy tysiącach
  wydatków chwilę potrwa), potem tylko zmiany. Wymaga reguł Firestore
  `users/{uid}/{document=**}` (już ustawione dla zadań) i GitHub Pages dla komputera.
- **Zegarek (Wear OS)** — decyzja usera: tylko proste rzeczy, których zegarek nie
  ma sam (ostatnie wydatki, zadania na dziś, ewentualnie humor); sen ma natywnie.
  ZBUDOWANE 2026-11-14 (`wear/`, Releases "Wear #N"). [sprawdź na Galaxy Watch]:
  instalacja (MAINTENANCE §8), czy dane przychodzą po otwarciu Sapp2 na telefonie
  (telefon musi mieć APK ≥ #217 z withWearSync), odhaczenie zadania na zegarku →
  odhaczone po otwarciu appki na telefonie, kafelek (przytrzymaj tarczę → Kafelki →
  Sapp2), po północy "—" / "brak danych z dziś" zamiast wczorajszej kwoty.
- **[sprawdź] Cofanie po wejściu z widgetu** (pogoda, zadania, notatka): bez szarego
  ekranu, strzałka wraca na Dashboard gdy nie ma historii (`services/nav.ts goBack`).
- **[sprawdź] Wymiany** (Finanse → Wymiany): dodaj filtr/końcówki z szablonu,
  ✓ = wymienione dziś, przypomnienie o 9:00. Paragon z „Dafi”/„Oral-B” itp. →
  karta „wymienione?”. Sync między urządzeniami — jest (`sync_replacements`).
  Przycisk „Wymienione” w powiadomieniu (2026-11-14) — [sprawdź]: otwiera appkę na
  Wymianach, zaznacza dziś, pasek „Cofnij”.
- **[sprawdź] Przypomnienia o zadaniach (2026-11-14)**: zadanie z „Dokładny termin” +
  godzina → powiadomienie o tej godzinie; „Zrobione” odhacza (pasek „Cofnij”), stuknięcie
  otwiera zadanie. Tylko zadania z godziną (same daty — bez powiadomień). „Za godzinę”
  — powiadomienie znika i wraca za 60 min, appka się nie otwiera (też gdy zamknięta).
- **[sprawdź] Widget "Pogoda"**: dodaj z listy widgetów (przytrzymaj pulpit →
  Widgety → sapp2 → Pogoda). Otwórz raz Dashboard, żeby dostał lokalizację;
  potem ma się sam odświeżać co ~30 min (godzina w prawym górnym rogu widgetu).
  Do decyzji: widget snu (user: "może i do snu też").
- **GitHub Pages — WŁĄCZONE 2026-11-14**, strona https://sokkieltanin.github.io/sapp2/
  działa. Logowanie na komputerze rzucało `auth/argument-error` (popup bez
  `browserPopupRedirectResolver` przy `initializeAuth`) — naprawione w googleAuth.ts.
  [sprawdź] logowanie + dane z telefonu po synchronizacji; domena w Firebase
  Authorized domains już dodana przez usera. Reguły Firestore opublikowane i
  sprawdzone z zewnątrz (PERMISSION_DENIED na zapis/odczyt/zapytanie).
- **[sprawdź] Pojazdy → Wydatki pojazdu (2026-11-15)**: lista tego, co liczy się do
  kosztów (powód: podpięte ręcznie / tag / paliwo automatycznie), ✕ = odepnij (z
  „Cofnij”), „Podepnij płatność” = dowolny wydatek z 120 dni (`Expense.vehicleId` /
  `vehicleOff`, utils/vehicleMatch.ts).
- **[sprawdź] Notatki: tekst + rysunek (2026-11-15)**: w notatce na dole „Tekst |
  Rysunek” — rysowanie po tekście S-Penem, kreski przewijają się z tekstem; „+” przy
  kolorach → Moja paleta (też w kolorze tekstu). Ikona notesu w nagłówku = lista notatek.
  Do sprawdzenia na telefonie: długi tekst + rysunek (przewijanie), klawiatura w trybie Tekst.
  Linia „widoczne na Dashboardzie” (oko obok Tekst/Rysunek) — pojawia się po pierwszym
  wejściu na Dashboard z przypiętą notatką (kafel musi się zmierzyć).
- **[sprawdź] Komputer — kolumny (2026-11-14)**: szerokie okno = Dashboard / Finanse /
  Zadania / Daily obok siebie, pasek po lewej (Ustawienia, zakładki, Notatki, Szukaj).
  Ustawienia/Notatki/Szukaj itd. = panel z prawej (klik obok zamyka), skróty
  klawiszowe (przycisk „Skróty” na dole paska; W = wydatek, Z = zadanie), okienka
  jako dialog na środku, Ustawienia → Ogólne → „Zainstaluj na komputerze”.
- **Kalendarz Google na komputerze (2026-11-14)**: telefon wysyła okno −45..+180 dni
  (`utils/gcalMirror.ts`, dokument `sync_docs/gcal`), komputer tylko czyta.
  [sprawdź] po nowej wersji na telefonie: otwórz appkę na telefonie (pobierze
  kalendarz), potem odśwież stronę. Edycja wydarzeń Google z komputera — nie działa
  (brak tokenu), tylko podgląd.
- **[sprawdź] Formularz wydarzenia (2026-11-15)**: Zadania → dzień → stuknij wydarzenie
  (edycja) albo „Dodaj wydarzenie”; Dashboard → Najbliższe eventy → wydarzenie. Zapis w
  Kalendarzu Google (tytuł, cały dzień, początek/koniec z systemowych okienek, wiele dni,
  kolor, opis, usuwanie). Sprawdzić na telefonie, czy zmiana widać też w Google Calendar.

- **Daily (2026-11-13)**: sen (hipnogram z Health Connect `stages` — sprawdzić na
  zegarku, czy etapy przychodzą), kroki + BodySheet (waga ręczna), humor z
  kropkami tygodnia. Wolne miejsce w kaflu snu / propozycje dla Daily czekają na
  decyzję usera.
- **Do sprawdzenia na urządzeniu (2026-11-13)**: pogoda na Dashboardzie (prośba
  o lokalizację przy pierwszym wejściu; po odmowie — wpisanie miasta w szczegółach),
  widget Zadania (dodaj z listy widgetów appki: odhaczanie kółkiem bez otwierania,
  tap otwiera Zadania), Daily: trening tapem (tydzień/miesiąc/seria).
- **[sprawdź] Budżety (2026-11-13, ZROBIONE)**: Finanse → kafel "Budżet" → limit na
  jedzenie/zmienne/kategorię; ostrzeżenie przy 80% i 100% (powiadomienie raz w
  miesiącu na próg). Do decyzji: budżet tygodniowy, przenoszenie niewydanej kwoty.
- **Dashboard** — user planuje usunąć Finanse z Dashboardu (są w zakładce) i coś
  zmienić w kalendarzu; jeszcze nie wie na co — czekać na decyzję.
- **Audyt zasady 10 (CLAUDE.md: "ekran = dane, nie konfiguracja")** — ZROBIONE
  (2026-11-12/13): Pojazdy, Praca, Stałe opłaty, Płatności z banku, Daily, Wymiany,
  Budżety, Historia banku (karta szablonów 1 linia), Ustawienia (lista sekcji —
  OK), Zadania (puste wiersze = wzorzec FitList z designu, zostaje). Zostaje
  decyzja usera: kafel ciekawostki na Dashboardzie (zamienić na coś z danymi?).
- **Nieużywane podsystemy — ROZSTRZYGNIĘTE 2026-11-14**: pamięć wag PODPIĘTA
  (statystyki ilości w Produktach, patrz ARCHITECTURE "Ilości produktów"); własne
  imię w przelewach USUNIĘTE (user: "jak robię sam odznaczę, stworzę szablon").
  Werdykty linii paragonu (`lineVerdict`) USUNIĘTE 2026-11-14 (user: nieznany
  paragon szybciej wpisać ręcznie; znane sklepy mają własne parsery —
  receiptParser.ts: Kaufland, Biedronka, Lidl, ogólny).
- **Poprawione 2026-11-13**: Dashboard "Najbliższe eventy" — termin zadania bez
  godziny był liczony od północy (dzisiejszy znikał, reszta "śr. 00:00").
- **Do sprawdzenia na urządzeniu (2026-11-12)**: paragon z Lidla dodany po
  złapanym powiadomieniu → ma się wpiąć w istniejącą płatność (1 wpis, pozycje
  z paragonu). Odwrotnie: paragon najpierw → w Płatnościach z banku zielony
  "Już jest w wydatkach… Połącz".
- **Do sprawdzenia na urządzeniu (2026-11-11)**: kafel Praca w Finansach —
  "≈X zł / wypłata za <miesiąc>" + pasek "X / Y h" + zł/h w nagłówku. Czy
  wybór miesiąca wypłaty pasuje do realnego (wypłata za poprzedni miesiąc
  pokazywana dopóki nie wpłynie przychód z prefiksem). Stałe opłaty → sekcja
  "Wykryte z historii" (Internet z P4) z Dodaj/odrzuć.
- **Pogoda** — czeka na decyzję usera (GPS vs miasto ręcznie; który kafel
  Dashboardu zastąpić — propozycja: ciekawostka). Nie budować przed odpowiedzią.

- Realny branding (ikona/splash) — obecne `assets/icon.png`, `splash.png`,
  `adaptive-icon.png` to tymczasowy placeholder (ciemne tło + "S2"), wygenerowany
  tylko żeby build przeszedł. Podmienić jak user pokaże/zrobi docelową grafikę.
- Android OAuth + Firestore: sprawdzić czy user utworzył bazę Firestore w konsoli
  Firebase (`Create database`, projekt `sapp2-a2354`) — bez tego test Firestore
  nie przejdzie niezależnie od fixu transportu w kodzie.
- **Lista zadań w `ZADANIA`** — logika sekcji ponownie z `sapp` (TERAZ / bezterminowe /
  terminowe, zadanie #42), **UI/UX zupełnie nowy** (user potwierdził 2026-10-26: "zrobimy
  podobnie ale UIUX będzie zupełnie inny" — to samo dotyczy Finansów). Zewnętrzna
  referencja: TickTick łączy pasek kalendarza u góry z listą zadań pod spodem dokładnie
  w stylu który user opisał (tydzień zwinięty → miesiąc po kliknięciu).
- **Widget na pulpicie Androida dla Zadań** (user, 2026-10-26) — `sapp` już to ma,
  wzorzec do powtórzenia 1:1 (nie szukać nowej biblioteki), patrz `ARCHITECTURE.md`
  sekcja ZADANIA po pełny opis mechanizmu (`plugins/withTasksWidget.js`, natywny
  Kotlin, bez zewnętrznego pakietu).

## Kolizja lewy dolny róg (Ustawienia / satelickie Finanse / "dodaj")

Trzy rzeczy chcą tego samego miejsca: globalne Ustawienia (już tam, zbudowane), dostęp
do satelickich ekranów Finansów (Pojazdy/Produkty/Subskrypcje), i teraz też nowy,
ujednolicony "dodaj" dla Finansów (parser paragonu + ręczny "custom paragon" + przychód
— patrz `ARCHITECTURE.md` sekcja FINANSE po pełny opis problemu z `sapp`, który to
wymusił). User (2026-10-26) sam zauważył kolizję i poprosił o propozycję.

**Rekomendacja:** rozdzielić po częstości/zasięgu, nie upychać wszystkiego w jeden róg:
- **Ustawienia** zostają w lewym dolnym rogu navbara — rzadkie, globalne, już zbudowane.
- **"Dodaj" w Finansach** → **floating action button**, nie kolejna ikona w rogu. To
  jedna z najczęstszych akcji w całej appce (user: paragon z Lidl+ w sekundę), zasługuje
  na własne, stałe miejsce w zasięgu kciuka (np. pływający przycisk tuż nad/obok
  klastra 5 zakładek), kontekstowy per-ekran (na Finansach = dodaj wydatek/paragon/
  przychód, na Zadaniach później może = dodaj zadanie) — wzorzec znany z Gmaila/Todoist.
- **Satelickie ekrany Finansów** (Pojazdy/Produkty/Subskrypcje) — rzadkie, nie
  potrzebują własnego miejsca w navbarze wcale; naturalnie mieszczą się jako mały rząd
  ikon/chipów WEWNĄTRZ samego ekranu Finanse, nie jako osobny przycisk globalny.

**ROZWIĄZANE (2026-10-31)** — ten dokładny wzorzec (pływający FAB, prawy dolny róg
nad navbarem) już zbudowany i działa w Zadaniach (`app/(tabs)/tasks.tsx`,
`+ Nowe zadanie`/X toggle). Finanse dostaną ten sam wzorzec przy budowie Fazy 2 —
patrz `ARCHITECTURE.md` §FINANSE "Kolejność budowy", punkt 4. Satelickie ekrany
(Produkty — teraz w zakresie, Pojazdy — wciąż odłożone) jak opisano wyżej.

## Pozostałe ogólne decyzje

- **Powiadomienia full-screen** — pierwszy test dodany (2026-10-27): `expo-notifications`
  zainstalowany, przycisk "Test alertu (max priorytet)" w Ustawieniach
  (`app/settings.tsx`) wysyła natychmiastowe powiadomienie przez kanał o
  `AndroidImportance.MAX` + dźwięk + wibracja + `bypassDnd` + widoczność na ekranie
  blokady. **To SUFIT tego co daje goły `expo-notifications`, NIE prawdziwy
  full-screen-intent** (appka wymuszająca pełny ekran jak budzik — do tego nadal
  potrzeba `notifee` albo natywnego kodu). User ma ocenić ten test na urządzeniu i
  zdecydować czy to wystarczy, czy inwestujemy w cięższą zależność.
- **Wibracje — ZDECYDOWANE (2026-10-26):** jeden globalny przełącznik w Ustawieniach,
  tak jak w `sapp`, NIE per-ekran. Jeśli jakiś ekran okaże się zbyt "wibrujący",
  wyciszamy to punktowo w kodzie tego ekranu zamiast dodawać kolejny przełącznik.

## Dashboard — pierwsze 4 rzędy zbudowane (2026-10-26), otwarte przybliżenia

Zbudowane wg mockupów usera: `src/components/dashboard/` (StatTile, PatternTileBackground,
FactTile, SleepTile, TaskListTile, LevelTile, FoodBarsTile) + `tilePosition.ts` (wspólna
reguła zaokrąglania skrajnych krawędzi rzędu + stała wysokość `TILE_ROW_HEIGHT`
wszystkich rzędów). Paleta: `theme/colors.ts` → `colors.stat.*` (kolor kategorii = tekst
+ gradient tła), `colors.chart.*` (stany nieaktywne w wykresach). Font: Inter przez
`@expo-google-fonts/inter` (ExtraLight/Regular/Medium/Bold/Black), załadowany
nieblokująco w `app/_layout.tsx`.

**Dokładnie z mockupów:** wszystkie kolory kategorii (woda/słodycze/event/pogoda/sen/
finanse), wszystkie rozmiary i wagi fontów podane wprost, reguła zaokrąglania 50px
tylko na skrajnych krawędziach rzędu, wymiary 649×460 (2×308+33) dla kafli "pattern".

**Przybliżone, do weryfikacji na urządzeniu:**
- Wzór koncentrycznych pierścieni w tle Ciekawostki/Snu — dokładne parametry (liczba,
  odstępy) nie były podane, tylko "Concentric pattern 20%" w Figmie.
- Kolory tagów "..." (grey) i dzwonka (amber) w Zadaniach — podany wprost był tylko
  niebieski `#1B36AF` dla tagu UR, reszta to przybliżenie z istniejącej palety.
- Kafelek Pupil/LVL (prawy w rzędzie Zadań) — zupełnie nieustalony, czysty placeholder
  tekstowy "LVL 27" bez ilustracji (powiązane z pomysłem rośliny wyżej).
- Wysokości słupków w kaflu Finanse — zrobione proporcjonalnie do wartości (sensowny
  domyślny wybór), nie 1:1 skopiowane z mockupu (tam wyglądały na orientacyjne/ręczne).
- **Kafelek pogody wywalony (2026-10-26)** — zastąpiony streakiem ĆWICZENIA (ten sam
  wzorzec co WODA/SŁODYCZE). Kolor `colors.stat.cwiczenia` (`#5BC24F`, zielony) wybrany
  przeze mnie, nienazwany w mockupie — do ew. korekty. `StatTile`'owy wariant `weather`
  zostaje w komponencie (nieużywany teraz, ale gotowy gdyby pogoda wróciła gdzie indziej
  — np. `DAILY` w `ARCHITECTURE.md`).

## Navbar + Ustawienia — zbudowane (2026-10-26)

`TabBar.tsx` przebudowany: klaster 5 zakładek ściśnięty do prawej krawędzi (nie pełna
szerokość), kolejność `Dashboard → Daily → Finanse → Zadania → Pupil` (Pupil skrajnie
prawy = najczęstszy = najbliżej kciuka). "Notatki" z wcześniejszej notatki zastąpione
realnie istniejącym "Zadania" — **potwierdzone przez usera (2026-10-26), zostaje tak**.
Ikona Ustawień przeniesiona z pływającego przycisku na Dashboardzie (nachodził na
kafelek pogody) na stałe miejsce w lewym dolnym rogu paska, osobno od klastra 5
zakładek — patrz wyżej (satelickie ekrany Finansów) o kolizji tego miejsca z nowym
pomysłem na kontekstowy przycisk per-ekran.

## Fix: tekst ucinany w kaflach Dashboardu (2026-10-26)

Przyczyna: kontener treści kafla miał `alignItems: 'center'`, więc Text dostawał tylko
tyle miejsca ile sam chciał (shrink-to-content), a nie realną szerokość kafla —
`adjustsFontSizeToFit` nie miało więc względem czego się kurczyć i długi tekst po prostu
wystawał poza `overflow: hidden` ("DNI"→"DN", "SŁODYCZE"→"ŁODYCZI", "22,4"→"22,").
Fix: `alignItems: 'stretch'` (domyślne) + `textAlign: 'center'` na tekście, żeby była
realna szerokość do skurczenia + `adjustsFontSizeToFit`/`minimumFontScale` jako siatka
bezpieczeństwa na przyszłość, gdy wartości będą pochodzić z prawdziwych danych (różne
długości liczb/etykiet). Poprawione: StatTile, FoodBarsTile, TaskListTile.
Dodatkowo: wiersze w Zadaniach miały cienkie linie-dzielniki zamiast osobnych
segmentów z odstępem jak w mockupie — poprawione na realne odstępy (`marginBottom`)
między zaokrąglonymi wierszami.

## Runda poprawek 2 (2026-10-26, po pierwszym teście na urządzeniu)

- **Padding w kaflu Zadań** — brak paddingu powodował, że pierwszy wiersz siedział tak
  blisko dużego zaokrąglenia zewnętrznego rogu, że róg "odgryzał" kawałek chipa taga
  ("UR"→"U"). Dodany `padding: 6` na zewnętrznym `tile` naprawia oba zgłoszenia
  (brakujący odstęp od krawędzi + ucięty tekst chipa) jednym fixem.
- **Fonty w StatTile powiększone** — value 30→34, unit 13→15, label 14→16, detail
  11→13. Poprzednia runda zmniejszyła je żeby naprawić clipping, ale clipping
  naprawiał w rzeczywistości fix `alignItems: 'stretch'`, nie mniejszy rozmiar — więc
  bezpiecznie wracamy w górę, `adjustsFontSizeToFit` i tak jest siatką bezpieczeństwa.
- **FactTile (Ciekawostka)** — usunięta kropka karuzeli (była zapowiedzią przyszłego
  swipe'a między wieloma ciekawostkami — jeśli karuzela wróci, potrzebny będzie inny
  wskaźnik stron). Tekst wycentrowany w całym kaflu (pion + poziom), ikona globu
  przypięta osobno w rogu (`position: absolute`), nie bierze już udziału w centrowaniu.
- **SleepTile (Sen)** — czas snu ("7h 50m") przeniesiony z wizualnego środka kafla na
  górę, zgrupowany z ikoną księżyca i etykietą "SNU" w jedno dziecko, żeby
  `justifyContent: 'space-between'` z `PatternTileBackground` rozciągał tylko DWIE
  rzeczy (górną grupę i zakres godzin na dole), nie trzy.

## Runda poprawek 3 (2026-10-27)

- **StatTile label** — wymusza 1 linię (nie 2) dla zwykłych jednowyrazowych nazw
  kategorii, żeby `adjustsFontSizeToFit` zmniejszał czcionkę zamiast zawijać do
  brzydkiej sieroty ("ĆWICZENIA" → "ĆWICZENI"/"A"). Wykrywane po obecności `\n` w
  stringu (jest `\n` → 2 linie, np. "DZIENNIE\n#JEDZENIE" w Finansach; nie ma → 1).
- **System tagów w Zadaniach przebudowany** (`TaskListTile.tsx`) — 4 stany zamiast 3:
  `empty` (brak taga, kropeczki), `label` (dowolny skrót, np. UR, PW — tekst z danych,
  nie z kodu, więc nowe skróty nie wymagają zmian), `urgent` (czerwony, wykrzyknik,
  niezależny od tego czy zadanie ma nazwany tag), `bell` (przypomnienie). Realna
  przyczyna "UR"→"U": `minWidth: 26` na chipie po odjęciu paddingu zostawiało ~12px na
  tekst — za mało dla Inter Black. Usunięty `minWidth`, dodany `flexShrink: 0`, chip
  rośnie wyłącznie z treści + padding (pill dla tekstu, stałe kółko dla ikon).
- **FoodBarsTile — kreska średniej** pozycjonowana na wysokości % wartości względem
  max (jak słupek), nie przyklejona do dołu — user: "miała pokazywać tę średnią
  wysokością względem innych kafelków". Zachowanie/interakcja — osobno, później.

## Runda poprawek 4 (2026-10-27)

- **Fix realnej przyczyny "nic się nie dzieje" w teście alertu**: brakowało
  `Notifications.setNotificationHandler(...)`. Bez tego Expo (od kilku SDK) domyślnie
  NIE pokazuje powiadomienia gdy appka jest na pierwszym planie — `scheduleNotificationAsync`
  mógł się udać (stąd ewentualne ✅ w logu), ale system nie wiedział że ma cokolwiek
  wyświetlić. Dodany handler (`shouldShowBanner/shouldShowList/shouldPlaySound: true`).
  User ma spróbować ponownie.
- **Ustawienia (`app/settings.tsx`) restylowane** pod nasz system: Inter zamiast
  domyślnego fontu, przyciski jako karty z kolorową ikoną w odznace (kolor per
  funkcja z `colors.stat`/`colors.accent`), nie gołe linie tekstu.
- **TabBar: Ustawienia wizualnie oddzielone od klastra 5 zakładek** (user: "żeby było
  że to przycisk nie część navbaru, ale nadal to navbar") — tło+obramowanie jak karta
  (zamiast gołej ikony bez tła) + pionowa kreska-separator między nimi a klastrem.

## Runda poprawek 5 (2026-10-27)

- **SleepTile** — delikatny polish (wartość 22→25, ciaśniejszy odstęp do "SNU") —
  struktura top-left (ikona góra-prawo, wartość+SNU góra-lewo, godziny dół) była już
  poprawna z poprzedniej rundy, user podesłał dokładny mockup z Figmy do porównania.
- **TaskListTile — realny kontrast chipów naprawiony**: WSZYSTKIE chipy miały twardo
  zakodowany prawie-czarny tekst/ikonę (`#0B0E14`), co na ciemnoniebieskim (`label`)
  i szarym (`empty`) tle było praktycznie nieczytelne — user mockup pokazuje wyraźny
  BIAŁY tekst/ikonę na tych tłach. Dodana `chipContentColor(tag)`: biały domyślnie,
  czarny tylko dla `bell` (złote tło) i `urgent` (czerwone, świadomie "znak
  ostrzegawczy" czarny-na-czerwonym/żółtym — ten jeden był już OK, nie dotykany).
  Chipy też powiększone (wysokość 20→26, pill padding 8→12, kółko 24→26,
  `chipLabel` 10→11.5) i tytuł zadania 13→13.5 — bliżej proporcji z mockupu.
- **TaskListTile — kontener bez własnego tła** (`c.bg.card` → `transparent`) + większy
  odstęp między wierszami (3→6px) — user mockup: wiersze "pływają" luzem na czarnym
  tle ekranu jako osobne, w pełni zaokrąglone pigułki, nie siedzą na wspólnej
  jaśniejszej karcie z wąskimi szczelinami. Każdy wiersz ma już własny
  `borderRadius: 10` na wszystkich rogach (to się nie zmieniło) — zmieniło się tylko
  to co widać W TLE między nimi.
- **FoodBarsTile (#JedzeniePerMiesiąc) — brakujący gradient dodany**: jedyny kafelek bez
  warstwy gradientu czarny→akcent na 20% opacity (user to zauważył porównując z resztą
  dashboardu) — teraz ten sam wzorzec co StatTile/PatternTileBackground/TaskListTile
  (`colors.stat.finanse`, pionowy, pod contentem).
- Niezweryfikowane na urządzeniu — czeka na build i test usera.

## Runda poprawek 6 (2026-10-27)

- **Ustawienia przebudowane na nasz system wizualny + wyszukiwarka** (user: "zrob nam
  lepiej zakładkę ustawienia, tam zeby bylo z wyszukiwarka i tam będą te testy itp
  tylko w tym stylu ci mamy" — stylu wypracowanego na kafelkach Dashboardu). Nowa
  struktura `app/settings.tsx`:
  - `SECTIONS: SettingsSection[]` — sekcje z tytułem + listą itemów (`label`,
    `description` do wyszukiwarki, `icon`, `accent`). Na razie jedna sekcja
    "DIAGNOSTYKA (TEST)" z dawnymi 4 testami (Google/Firestore/Kalendarz/Alert) —
    kiedy zaczniemy robić prawdziwe Ustawienia, dojdzie kolejny obiekt do tablicy,
    zero zmian w layoucie/filtrze.
  - Pasek wyszukiwania (karta jak wszędzie: `c.bg.card` + `border.default` +
    `radius.lg`) filtrujący sekcje/itemy po `label`/`description` (lowercase
    `includes`), z przyciskiem X do czyszczenia i komunikatem "Brak wyników" gdy
    pusto.
  - Itemy pogrupowane w jedną kartę na sekcję z cienkimi dzielnikami
    (`border.subtle`) między wierszami zamiast osobnych kart każdy — bardziej
    "ustawieniowy" look niż poprzednia wersja (każdy przycisk osobną kartą).
  - Cała logika testów (Google/Firestore/Kalendarz/full-screen alert, dynamiczne
    importy natywnych modułów) bez zmian — WCIĄŻ tylko infrastruktura testowa, nie
    prawdziwe Ustawienia z ARCHITECTURE.md.
- Niezweryfikowane na urządzeniu — czeka na build i test usera.

## Runda poprawek 7 (2026-10-27)

User podesłał zrzuty bezpośrednio z Figmy (nie tylko exportowany mockup) — bezpośrednie
porównanie wykryło 2 realne rozjazdy:

- **Kafelek EVENT (27 MINUT) — `detail` tekst był źle złamany i źle wyrównany**: w
  Figmie `[JD] 15:00 -21:00 (6h)` to WYŚRODKOWANY tekst na 2 liniach
  (`[JD] 15:00` / `-21:00 (6h)`); u nas był wyrównany DO LEWEJ na 3 liniach
  (`[JD]` / `15:00-21:00` / `(6h)`) — stąd mniejszy odstęp od "MINUT" niż w oryginale
  (więcej tekstu = mniej miejsca na `justifyContent:'space-between'` do rozepchnięcia).
  Fix: `StatTile.tsx` detail `textAlign: 'left'` → `'center'`, `numberOfLines` 3→2;
  mock data w `index.tsx` `'[JD]\n15:00-21:00\n(6h)'` → `'[JD] 15:00\n-21:00 (6h)'`.
- **TaskListTile — wiersze dalej za ciemne nawet po poprzedniej rundzie**: realny root
  cause doprecyzowany po bezpośrednim porównaniu z Figmą — kolor taga (np. `#1B36AF`,
  CELOWO ciemny granat pod czytelny biały tekst chipa) przy tych samych 20% opacity co
  reszta dashboardu (gdzie akcenty są jasne, np. WODA `#5AAFFA`) wychodzi praktycznie
  niewidoczny nad czarnym tłem. Podbite `gradient.opacity` w `TaskListTile.tsx`:
  0.2 → 0.4 (WYŻSZE niż gdzie indziej na dashboardzie — celowo, bo baza koloru jest
  ciemniejsza).
- Niezweryfikowane na urządzeniu — czeka na build i test usera.

## Runda poprawek 8 (2026-10-27)

User podesłał dokładny inspektor Figmy (wymiary, typografia, fill) dla kafelka
Zadania — ujawnił 2 realne rozjazdy w kształcie/proporcjach chipa:

- **Chip taga — JEDEN stały kształt dla wszystkich 4 stanów, nie dwa różne**: Figma
  pokazuje `label`/`empty`/`bell`/`urgent` jako IDENTYCZNY zaokrąglony prostokąt
  (89×50, corner radius 20 — proporcja ~1.78:1, promień ~40% wysokości, NIE pełna
  "pigułka"/okrąg). U nas były DWA różne kształty: rosnąca z treścią pigułka
  (`chipPill`, `borderRadius:999`) dla `label`, stały okrąg (`chipRound`,
  `borderRadius:999`) dla reszty. `TaskListTile.tsx`: usunięty podział na
  `chipPill`/`chipRound`, jeden `chip` ze stałym `width:46, height:26, borderRadius:10`
  (zachowuje proporcję z Figmy) dla wszystkich kindów. Tekst "UR" dostał
  `adjustsFontSizeToFit` jako zabezpieczenie na przyszłość (dowolny string z danych,
  stały box może być za wąski dla dłuższych skrótów niż 2 znaki).
- **Tytuł zadania za mały względem chipa**: Figma — tytuł Inter Bold 40 vs tekst
  chipa Inter Black 32 (różnica ×1.25); u nas 13.5 vs 11.5 (×1.17, za mała różnica).
  `title.fontSize` 13.5 → 14.5.
- Kolor tytułu (`#D6D6D6`) już się zgadzał z `c.text.primary` — bez zmian.
- Niezweryfikowane na urządzeniu — czeka na build i test usera.

## Infra fix (2026-10-27) — `versionCode` zawsze 1

User po build #24 zgłosił że screen wygląda identycznie jak sprzed kilku buildów
("chyba nic nie zmieniłeś") — sam podejrzewał że potrzebuje pełnego reinstalu
zamiast "update". Sprawdziłem `.github/workflows/build.yml`: `app.json` nigdy nie
ustawia `android.versionCode`, więc `expo prebuild` generuje `versionCode 1` w
KAŻDYM buildzie (zweryfikowane lokalnie: `npx expo prebuild` → `android/app/build.gradle`
ma `versionCode 1`, zawsze). Android przy instalce "z pliku APK" (nie `adb install -r`)
na niektórych ROM-ach/wersjach potrafi po cichu NIE podmienić kodu gdy nowy plik ma
identyczny `versionCode` co zainstalowana wersja — install "się udaje" bez błędu, ale
kod zostaje stary. To realnie mogło być źródłem powtarzających się "starych" zrzutów.

**Fix**: nowy krok w workflow zaraz po `expo prebuild`, PRZED resztą (sign/build) —
`sed -i "s/versionCode [0-9]\+/versionCode ${{ github.run_number }}/" android/app/build.gradle`
— każdy build dostaje unikalny, ROSNĄCY `versionCode` (numer runu, ten sam używany już
w nazwie pliku/release). Zweryfikowane lokalnie: uruchomiony `npx expo prebuild`,
potwierdzony dokładny format linii (`versionCode 1`), przetestowany sam `sed` na
żywym pliku — podmienia poprawnie. `android/` jest gitignored (`/android` w
`.gitignore`), prebuild-generowany na świeżo w CI za każdym razem — ten lokalny test
nie zostawił nic do commitowania poza samym workflow.

**sapp (dojrzały reference-app) ma DOKŁADNIE TEN SAM gap** (sprawdzone,
`versionCode`/`autoIncrement` też nigdzie nie ustawiane) — ale CLAUDE.md zakazuje
ruszania sapp, więc zostawione bez zmian tam; to jest coś do przekazania userowi jeśli
kiedyś napotka tam podobny objaw.

**User**: spróbuj mimo wszystko PEŁNEGO odinstalowania obecnej wersji i instalacji
build #24/#25 na czysto — to obejście tego konkretnego problemu niezależnie od fixu
(fix w workflow zapobiega PRZYSZŁYM przypadkom, nie naprawia już zainstalowanej
starej kopii).

**Update**: user zrobił pełny odinstaluj+zainstaluj i DALEJ to samo ("to samo xdd") —
poprosił o sekcję w Ustawieniach pokazującą numer builda/datę, żeby móc jednym
spojrzeniem w appce (nie w GitHubie) zweryfikować czy zainstalowany APK to faktycznie
najnowszy build. Dodane:
- `.github/workflows/build.yml`: nowy krok "Compute build metadata" na samym początku
  (`git rev-parse --short HEAD` → `SHORT_SHA`, `date -u` → `BUILD_DATE`, oba do
  `$GITHUB_ENV` — dostępne we wszystkich kolejnych krokach). Krok "Build release APK"
  dostaje teraz `EXPO_PUBLIC_BUILD_DATE`/`EXPO_PUBLIC_BUILD_COMMIT` obok już istniejącego
  `EXPO_PUBLIC_BUILD_NUMBER` — Expo inline'uje `EXPO_PUBLIC_*` w bundlu JS na etapie
  budowania. Krok "Rename APK" uproszczony żeby użyć tego samego `$SHORT_SHA` zamiast
  liczyć go drugi raz.
- `app/settings.tsx`: `BUILD_INFO` (wersja z `expo-constants`, reszta z
  `process.env.EXPO_PUBLIC_*`, fallback `'dev'` gdy puste — czyli w Expo Go/dev, bo
  tam nikt tych zmiennych nie ustawia) + statyczny blok "O APLIKACJI" na dole ekranu
  (POZA systemem sekcji/wyszukiwarki — nic tu nie jest klikalne): Wersja / Build #N /
  Zbudowano <data UTC> / Commit <short sha>.
- To NIE zastępuje fixu `versionCode` wyżej — to DIAGNOSTYKA, żeby user mógł sam
  potwierdzić (albo wykluczyć) czy wciąż widzi stary build, zamiast zgadywać ze
  zrzutów ekranu. Jeśli po tym buildzie ekran "O APLIKACJI" pokaże właściwy
  numer/datę, a layout dalej wygląda staro — to już NIE jest problem instalacji/cache,
  tylko coś innego do zdiagnozowania od nowa.
- Niezweryfikowane na urządzeniu — czeka na build i test usera.

**Rozwiązane**: po instrukcji ręcznego sprawdzenia nazwy pobranego pliku + "O
aplikacji" user potwierdził build #26 faktycznie zainstalowany (problem był po jego
stronie — stary/zcache'owany download, nie infrastruktura). Dzięki temu dopiero teraz
dostaliśmy PRAWDZIWY feedback wizualny na aktualny kod (patrz Runda poprawek 9 niżej).

## Runda poprawek 9 (2026-10-28) — pierwszy prawdziwy feedback na build #26

- **TaskListTile — chip REALNIE wystawał poza wiersz** (user: "kolorowe kwadraty...
  za duże per kafelek... nachodzą na granice"). Policzone dokładnie: dostępna
  wysokość JEDNEGO wiersza = `(TILE_ROW_HEIGHT=120 − padding kafla×2=8 − 3 odstępy
  międzywierszowe×6=18) / 4 wiersze ≈ 23.5px`. Chip miał `height: 26` — WIĘKSZY niż
  wiersz, w którym żyje! Wcześniej (odstęp 3px zamiast 6px z rundy 7) różnica była
  pod-pikselowa/niezauważalna; podbicie odstępu do 6px (żeby wiersze "pływały" jak w
  mockupie) dopiero wtedy przelało to w realny, widoczny overflow — klasyczny
  przypadek dwóch osobno-poprawnych zmian psujących się nawzajem. Fix:
  `chip` 46×26 radius 10 → **32×18 radius 7** (ta sama proporcja z Figmy ~1.78:1 /
  promień ~40% wysokości, przeskalowana żeby faktycznie mieścić się w 23.5px), ikony
  wewnątrz 15/14 → 11/10, `chipLabel` fontSize 11.5 → 10.
- **FoodBarsTile — zły kierunek gradientu**: user "był lekki od prawego dolnego rogu
  do lewego górnego" (skos), u nas był pionowy góra→dół (z poprzedniej rundy, zgadywany
  bez referencji bo user wtedy powiedział "ogarniesz już po stylu"). Fix:
  `start:{1,1}→end:{0,0}` (czarny prawy-dół, akcent lewy-góra), reszta (kolor, 20%
  opacity) bez zmian.
- Niezweryfikowane na urządzeniu — czeka na build i test usera.

## Runda poprawek 10 (2026-10-28) — Ustawienia na kategorie + navbar w naszym stylu

User: "navbar dopasowany stylem pod taki jaki mamy, tak samo ustawienia i zakładki
(ustawienia jak w sap musimy podzielić żeby mieć INFO, DIAGNOSTYKĘ, FINANSE itp)".

- **`app/settings.tsx` przebudowany na dwupoziomową strukturę kategorii** — ten sam
  wzorzec co sapp (`SettingsSectionDef`/`SettingsCategoryRow`/`activeSectionId` jako
  stan lokalny, nie osobna trasa routera): główny ekran pokazuje KARTY kategorii
  (odznaka ikony + tytuł + liczba pozycji + strzałka), kliknięcie wchodzi w pełną
  listę tej kategorii. 3 sekcje na start:
  - **Info** — dawny statyczny blok "O aplikacji" (wersja/build/data/commit)
    przeniesiony TUTAJ jako 4 itemy typu `value` (nieklikalne, tylko wyświetlają),
    zamiast osobnego bloku zawsze widocznego na dole ekranu.
  - **Diagnostyka** — dawne 4 testy (Google/Firestore/Kalendarz/alert), logika bez
    zmian, tylko przeniesione pod tę kategorię.
  - **Finanse** — jeden statyczny item "Wkrótce" (parser paragonów/budżety/limity) —
    appka nie ma jeszcze ŻADNEJ funkcji finansowej, więc sekcja jest pusta-poza-stub,
    NIE udajemy gotowej funkcji. Struktura gotowa pod realne itemy gdy Finanse
    zaczną powstawać.
  - Wyszukiwarka jest GLOBALNA (przeszukuje wszystkie sekcje naraz, płaska lista
    wyników — wzorzec `filterSections` z sapp), nie tylko aktywną kategorię.
  - Log testów Diagnostyki widoczny TYLKO w tej sekcji (nie zaśmieca innych widoków).
- **`TabBar.tsx` — aktywna zakładka dostaje kolorową odznakę w tle** (`${accent}1F`
  nad `item`), ten sam język co ikony w kółkach na Dashboardzie/w Ustawieniach —
  wcześniej aktywność sygnalizował WYŁĄCZNIE kolor ikony/tekstu, bez żadnego tła,
  co odstawało od reszty systemu wizualnego.
- Niezweryfikowane na urządzeniu — czeka na build i test usera.

## Sandbox pełnoekranowych alertów (2026-10-28)

User: "potraktujmy sapp2 jako pole do manewrów, zrób ustawienia tych alertów, możesz
nawet kilka opcji osobno testować, ja powiem która działa/czy coś działa". Nowa sekcja
**Alerty** w Ustawieniach z DWOMA niezależnymi testami do bezpośredniego porównania:

- **Expo (MAX priorytet)** — bez zmian logiki (dawny `testFullScreenAlert`,
  przeniesiony z Diagnostyki), punkt odniesienia. Już wcześniej potwierdzone przez
  usera że NIE przebija blokady ekranu — to tylko heads-up, sufit gołego
  `expo-notifications`.
- **Notifee (full-screen)** — NOWA opcja, `@notifee/react-native` (`npx expo install`,
  wylądował na `^9.1.8`). Prawdziwy natywny `fullScreenAction: { launchActivity:
  'default' }` w `displayNotification`, kanał `AndroidImportance.HIGH` +
  `AndroidCategory.CALL` (ten sam mechanizm co budzik/połączenie przychodzące).
  - **`plugins/withFullScreenAlert.js`** (nowy, wzorzec identyczny do
    `withTasksWidget.js` w sapp — `withAndroidManifest` + `getMainActivityOrThrow`):
    dopisuje `android:showWhenLocked="true"` + `android:turnScreenOn="true"` na
    MainActivity. BEZ TEGO notifee wystawia `fullScreenIntent` natywnie, ale Android
    i tak pokaże to jako zwykłe heads-up — te dwie flagi na DOCELOWEJ Activity są
    tym co faktycznie pozwala wyjść NAD blokadę ekranu. Zweryfikowane lokalnie:
    `npx expo prebuild` → `AndroidManifest.xml` ma obie flagi na `.MainActivity`.
  - **`app.json`**: dodane `android.permission.USE_FULL_SCREEN_INTENT` (wymagane od
    któregoś Androida żeby full-screen-intent w ogóle się odpalił) + plugin do tablicy
    `plugins`.
  - **UWAGA do oceny razem z userem**: `showWhenLocked` na MainActivity jest GLOBALNE
    dla tej Activity, nie tylko w momencie alertu — jeśli user zdecyduje że to
    zostaje na stałe, docelowo lepiej przenieść te flagi na DEDYKOWANĄ, osobną
    natywną Activity tylko dla alertów (nie całą główną appkę), żeby zwykłe otwarcie
    appki z zablokowanego telefonu nie omijało blokady ekranu poza kontekstem
    prawdziwego alertu. Zostawione tak na razie bo to SANDBOX/test, nie decyzja
    produkcyjna.
  - **Android 14+**: `USE_FULL_SCREEN_INTENT` może wymagać RĘCZNEGO włączenia przez
    usera w ustawieniach systemowych appki ("Pełnoekranowe powiadomienia") — jeśli
    test "nic nie robi" mimo ✅ w logu, to pierwsze miejsce do sprawdzenia, nie bug.
- Niezweryfikowane na urządzeniu — czeka na build i test usera. User ma ocenić która
  opcja (jeśli którakolwiek) faktycznie wybudza telefon nad blokadą ekranu.

**Fix po pierwszym teście na urządzeniu**: notifee rzucał błąd przy `createChannel`:
`'channel.vibrationPattern' expected an array containing an even number of positive
values` — w przeciwieństwie do `expo-notifications` (gdzie wiodące `0` = "opóźnienie
startu" jest dozwolone), notifee wymaga WYŁĄCZNIE dodatnich wartości. `[0, 500, 250,
500]` → `[300, 500, 300, 500]`. Nie zdążyło dojść do faktycznego testu full-screen —
to blokowało `createChannel` zanim `displayNotification` się w ogóle odpaliło.

## Navbar — restyl pod Figma-reference (2026-10-28)

User podesłał paczkę exportów z Figmy (`PORJEKT_SAPP.zip`, głównie bulk-dump ikon
całego projektu, nie tylko navbaru) + zrzut samego paska: gear osobno po lewej +
grupa 4 ikon w ciemnej pigułce, aktywna z jasną zaokrągloną odznaką w tle i ciemną
ikoną w środku, reszta bez tła. User wprost: "to tylko wizualizacja nie sugeruj się
ilością [4 vs nasze 5 zakładek] tylko styl i kolory" — więc struktura (5 zakładek,
te same ikony co mieliśmy) zostaje, zmienia się WYŁĄCZNIE traktowanie wizualne:

- **`TabBar.tsx`**: usunięty system kolorowania per-sekcja (`accent` na każdej
  zakładce, `${accent}1F` tło + `accent` kolor ikony/tekstu gdy aktywna) — zastąpiony
  JEDNYM, monochromatycznym traktowaniem: aktywna ikona dostaje jasną, lekko
  zaokrągloną (nie pigułkę/okrąg — `borderRadius:13` na `38×38`, dokładnie proporcja
  z `Group 273.svg` w paczce, `rx` ≈ 33% szerokości) odznakę w tle (`c.text.primary`)
  + ciemną ikonę (`c.bg.primary`) w środku; nieaktywne — goła ikona `c.text.secondary`
  na przezroczystym tle, bez żadnej odznaki. Spójne z wcześniejszym "pójdziemy we
  wszystko jednolite" (user, kilka wiadomości wyżej) — jeden system zamiast 5 kolorów.
- **Etykiety tekstowe pod ikonami USUNIĘTE** (reference nie ma żadnych) — `label` w
  danych `TABS` zostaje, ale tylko jako `accessibilityLabel`, nie renderowany tekst.
- Ikony per-zakładka (Dashboard/Daily/Finanse/Zadania/Pupil) BEZ ZMIAN — reference
  pokazywał inne glify (grid/pencil/calendar/menu) tylko jako PRZYKŁAD stylu
  (osobny, mniejszy mockup z 4 slotami), nie prescrypcję które ikony mają być u nas.
- Niezweryfikowane na urządzeniu — czeka na build i test usera.

## Notifee full-screen — pierwszy prawdziwy test na urządzeniu (2026-10-28)

User odpalił "Notifee (full-screen)" — dotarło do `displayNotification` (fix
`vibrationPattern` zadziałał), ale: (1) pokazał się zwykły, długi popup heads-up, NIE
full-screen nad blokadą, (2) BEZ dźwięku i wibracji mimo poprawnej konfiguracji kanału
w kodzie. Dwie osobne, zdiagnozowane przyczyny:

- **Cisza**: kanały powiadomień na Androidzie są NIEMUTOWALNE po pierwszym utworzeniu.
  Build #29 (przed fixem `vibrationPattern`) rzucał błąd walidacji W TRAKCIE
  `createChannel` — mógł zdążyć zarejestrować kanał `alerts-fullscreen` z domyślnymi
  (cichymi) ustawieniami, zanim dotarł do walidacji wzorca wibracji. Każdy kolejny,
  poprawny `createChannel` pod tym samym `id` jest przez system IGNOROWANY — trzyma
  się pierwszej rejestracji. Fix: nowy `id` kanału (`alerts-fullscreen-v2`), świeża
  rejestracja. Jeśli to się powtórzy po kolejnej zmianie configu kanału — podbić `id`
  znowu, nie da się "nadpisać" istniejącego kanału z poziomu appki (tylko user ręcznie
  przez ustawienia systemowe albo pełny reinstall appki).
- **Brak full-screen**: user klikał przycisk i PATRZYŁ na telefon — appka była więc
  cały czas widoczna na pierwszym planie. Android pokazuje `fullScreenAction` WYŁĄCZNIE
  gdy target-Activity NIE jest już widoczna (zablokowany ekran / inna appka na
  wierzchu) — skoro appka była widoczna, system uznał że nie ma po co jej "wybudzać"
  i pokazał zwykły heads-up. Fix: `testNotifeeFullScreen` ma teraz 5-sekundowe
  opóźnienie (`setTimeout`) PRZED `displayNotification`, z komunikatem w logu "Za 5s
  (zablokuj ekran TERAZ)" — user ma czas kliknąć przycisk i zablokować telefon zanim
  powiadomienie faktycznie wystrzeli.
- Niezweryfikowane na urządzeniu — czeka na build i KOLEJNY test (tym razem z
  faktycznie zablokowanym ekranem w momencie wystrzału).

**Dodatkowy wariant** (2026-10-28, user: "spróbuj dodać tak i nie [i] bez przycisku"):
trzeci test w sekcji Alerty — "Notifee (Tak/Nie)" obok dotychczasowego, przemianowanego
na "Notifee (bez przycisku)". Wspólna logika wydzielona do `sendNotifeeAlert(withActions)`
— `withActions: true` dokleja `android.actions: [{title:'Nie',...}, {title:'Tak',...}]`
(jak odbierz/odrzuć w połączeniu przychodzącym). Oba warianty mają to samo 5s
opóźnienie + świeży kanał `alerts-fullscreen-v2`. User ma ocenić czy przyciski w ogóle
się pokazują na pełnoekranowym alercie i czy da się nimi coś wywołać (na razie bez
podpiętej logiki co się dzieje po "Tak"/"Nie" — czysto wizualny test UI, logika
dopiero gdy user potwierdzi że full-screen jako takie działa).

## Polish: animacja navbaru + zero emotek (2026-10-28)

User: "navbar nie animowes jak klikam... mam wrażenie że robisz na odwal" + "zasada
zero emotek, tylko jeżeli chodzi o wpisywanie humoru xd".

- **`TabBar.tsx` — odznaka aktywnej zakładki teraz animowana** (`TabIcon`, nowy
  subkomponent): skala 0.75→1 + opacity 0→1 na `Animated.Value` per-ikona,
  `useNativeDriver: true`, 180ms. To NIE jest złamanie wcześniejszej zasady "zero
  animacji przejścia między zakładkami" (ta dotyczy przełączania EKRANÓW — pozostaje
  tap-only bez animacji z udokumentowanego powodu bugów w sapp) — to osobna, tania
  mikroanimacja na jednym małym elemencie UI, nie na całym ekranie.
- **Wszystkie emotki usunięte z appki** (`app/settings.tsx` — log statusów testów:
  `⏳/✅/❌/⚠️`, tytuły powiadomień: `🔴`) — zastąpione plain textem. Zasada
  dopisana do `CLAUDE.md` (#9) jako standing rule na przyszłość: zero emotek w UI/
  logach/tytułach, wyjątek tylko dla treści jawnie humorystycznej.
- Niezweryfikowane na urządzeniu — czeka na build i test usera.

## Realny bug + floating navbar (2026-10-28) — "jak klikam to nic się nie dzieje"

User mocno sfrustrowany ("mam wrażenie że się cofamy", "umiesz kodować?"). Dokładny
przegląd kodu znalazł PRAWDZIWY bug, nie tylko kosmetykę:

- **`app/(tabs)/_layout.tsx` — `activeKey()` ZAWSZE zwracał `'index'`**:
  `ROUTES['index'] = '/'`, czyli prefiks KAŻDEJ ścieżki. `TABS.find(...)` sprawdzał
  `'index'` jako PIERWSZY wpis, a `pathname.startsWith('/')` wychodzi `true` dla
  dosłownie każdego pathname — więc funkcja nigdy nie dochodziła do sprawdzenia
  pozostałych 4 zakładek. Ekran REALNIE się zmieniał (`router.navigate` działał
  poprawnie przez cały czas), ale podświetlenie w navbarze nigdy nie ruszało się z
  Dashboardu — stąd "klikam i nic się nie dzieje" (user patrzył na navbar, nie na
  treść ekranu). Fix: `'index'` wyłączone z pętli prefiksowej (ma już wczesny
  `return` dla `pathname === '/'`), reszta sprawdzana normalnie.
- **Navbar przebudowany na PRAWDZIWIE pływający układ** (user: "to był floating
  navbar... ikona ustawień była osobno" — poprzednia wersja miała Ustawienia i
  klaster w jednym wspólnym tle/pasku rozdzielonym kreską, nie dwa w pełni osobne
  elementy). `TabBar.tsx`: usunięty wspólny `wrap` z tłem/obramowaniem/kreską —
  teraz `settingsBtn` (okrągły przycisk) i `cluster` (zaokrąglona karta-pigułka z
  ikonami) to DWA niezależne, pływające elementy z własnym cieniem
  (`shadowColor`/`elevation`), bez wspólnego tła łączącego je, leżące bezpośrednio
  na czarnym tle ekranu.
- **Aktywna odznaka — prawdziwie biała** (`#FFFFFF` dosłownie zamiast
  `c.text.primary` #D6D6D6) — user: "miało być białe tło a nie ma".
- Niezweryfikowane na urządzeniu — czeka na build i test usera. To NAJWAŻNIEJSZY
  build do zweryfikowania w tej sesji — fix prawdziwego buga nawigacji.

## Alert notifee — fix mechanizmu opóźnienia (2026-10-28)

User: "żaden alert nie wybudza ekranu... nie ma dźwięku ani wibracji". Zdiagnozowany
realny root cause: poprzednia wersja używała `setTimeout` W JS do 5s opóźnienia przed
`displayNotification`. Gdy user blokuje ekran (appka idzie w tło), Android może
zawiesić wykonywanie JS ZANIM timer zdąży odpalić — powiadomienie wtedy NIGDY się nie
wysyła. "Cisza" nie była więc kwestią configu dźwięku/wibracji (ten był poprawny) —
notyfikacja po prostu nigdy nie dotarła do systemu. Fix: `notifee.createTriggerNotification`
z `TriggerType.TIMESTAMP` + `alarmManager.allowWhileIdle: true` — planowanie PO
STRONIE SYSTEMU (Android AlarmManager), przeżywa zawieszenie JS/tło/nawet zabicie
appki, odpala się nawet w trybie Doze. To dotyczy OBU wariantów notifee (z przyciskami
i bez) — wspólna funkcja `sendNotifeeAlert`.
- Niezweryfikowane na urządzeniu — czeka na build i test usera.

## Następna wielka faza: port kalendarza/finansów/parserów z sapp (2026-10-28)

User: "ogarnij super bazę, poprzenoś nasze parsery... z głową, nie burdel pod
przyszłość żeby nie lagowało". Ustalona KOLEJNOŚĆ faz (nie zaczynać kolejnej przed
ukończeniem poprzedniej):

1. **Kalendarz** (z sapp) — obustronnie edytowalny, ma być BAZĄ pod plan/pracę itp.
   Pierwsza faza — zaczynamy od tego.
2. **Finanse + parsery** — parser paragonów (share-intent, Select All → Share, BEZ
   OCR — zasada #5 w CLAUDE.md) z sapp był "zajebisty" w rozpoznawaniu sklepu,
   przenosimy tę logikę. ALE obsługa produktów ma działać INACZEJ niż w sapp:
   - Łapanie produktów + wrzucanie do kategorii — jak było.
   - Kategorie — zostają z sapp (ta sama taksonomia).
   - NOWE: porządny edytor produktów — gdy parser złapie np. "KETCH. DAWTONA 400g",
     ma rozpoznać to jako wariant istniejącego produktu "Ketchup Dawtona" (fuzzy
     matching po słowach) i POKAZAĆ WARIANTY zamiast tworzyć nowy wpis za każdym
     razem gdy nazwa z paragonu różni się (user: "ket.dawt.", "ketchup daw. 400g",
     "ketchup 400g" nie mogą tworzyć 10 osobnych produktów). Musi być gdzieś
     dostępne RĘCZNE łączenie duplikatów + poprawianie nazw (user explicitly chce
     móc to zrobić samemu, nie tylko automat).
   - **Dopisane**: lepsze rozpoznawanie czy produkt JEST czy NIE JEST jedzeniem
     (user: "lepiej rozwiązać produkty które są i nie są jedzeniem, może
     rozpoznawanie jakieś?"). Najprostszy sensowny kierunek do rozważenia przy
     projektowaniu: status "to jedzenie" wynika z PRZYPISANEJ KATEGORII (jeśli
     kategorie z sapp już grupują się np. Jedzenie/Słodycze/Napoje vs
     Chemia/Kosmetyki/Elektronika), nie osobny klasyfikator po nazwie — prościej,
     spójne z "kategorie zostają z sapp" wyżej. Dashboard sapp2 ma już kafelek
     "DZIENNIE #JEDZENIE" / "#JedzeniePerMiesiąc" który będzie to konsumował.
3. **Praca, Daily itp.** — dopiero po kalendarzu i finansach.
- **Nie zaczęte** — to jest zakres na WIELE kolejnych sesji, nie jeden build. Przed
  pisaniem kodu trzeba przejrzeć implementację kalendarza w sapp (store, ekrany,
  Google Calendar sync) i rozpisać plan portu/adaptacji do sapp2, zaktualizować

## Fundament logowania Google — PRZED portem kalendarza (2026-10-28)

Port kalendarza wymaga danych per-user w Firestore (`users/{uid}/...`, dokładnie jak w
sapp) — a sapp2 nie miało WCALE Firebase Auth (test "Zaloguj przez Google" w
Diagnostyce wołał tylko `GoogleSignin.signIn()`, bez żadnego linkowania do Firebase).
User wybrał (zapytany wprost): **"Wymagaj logowania Google od razu"** — bez
anonimowej sesji jak w sapp (tam Google Sign-in w Diagnostyce i tak nigdy nie dotykał
`auth.currentUser` — sapp cały czas działa na anonimowym userze, Google Sign-in tam
służy TYLKO do Google Calendar API, nie do Firebase Auth).

Zbudowane:
- `src/firebase.ts` — `auth` export (`initializeAuth` + `getReactNativePersistence`
  dynamicznie, `indexedDBLocalPersistence` jako fallback — identyczny gotcha/fix co w
  sapp `src/services/firebase.ts`).
- `src/hooks/useAuthUser.ts` — `onAuthStateChanged` wrapper, `initializing` startuje
  jako `true` ZAWSZE (nawet dla sesji z persystencji `auth.currentUser` nie jest
  ustawiony synchronicznie — Firebase i tak woła listener asynchronicznie
  przynajmniej raz).
- `src/services/googleAuth.ts` — `signInWithGoogle()`/`signOutGoogle()`. JEDYNE
  miejsce gdzie Google Sign-in realnie robi `signInWithCredential` do Firebase —
  test Diagnostyki w Ustawieniach zostaje bez zmian logiki (sam sprawdza config
  Google Cloud/Firebase Console, teraz tylko czyta `GOOGLE_WEB_CLIENT_ID` z tego
  serwisu zamiast duplikować string).
- `src/utils/userData.ts` — `userCol`/`userDoc`/`requireUid()`. Bez anonimowego
  fallbacku jak w sapp — `requireUid()` rzuca jeśli nie ma usera, bo bramka poniżej
  nie powinna nigdy dopuścić do wywołania tego bez zalogowanego usera (błąd
  programisty, nie przypadek do cichej obsługi).
- `app/login.tsx` — nowy ekran, jedyna droga do appki dla niezalogowanego usera.
  Przycisk "Zaloguj przez Google" woła `signInWithGoogle()`; po sukcesie NIE robi
  ręcznego `router.replace` — bramka w `_layout.tsx` sama przekieruje po zmianie
  stanu auth.
- `app/_layout.tsx` — `useAuthGate()`: `useSegments()[0] === 'login'` + jeden efekt
  przekierowujący w obie strony (niezalogowany gdzieś poza `/login` → `/login`;
  zalogowany wciąż na `/login` → `/`). Krótki spinner na czas `initializing`
  (pierwszy `onAuthStateChanged`, zwykle < 1 klatka) — bez tego byłby błysk złego
  ekranu na starcie appki.
- `app/settings.tsx` — nowa sekcja "Konto" (e-mail zalogowanego usera + "Wyloguj")
  tak żeby logowanie nie było dead-endem bez możliwości wylogowania (zasada #7).
  `SECTIONS` zmienione ze statycznej stałej na `buildSections(email)` wołane przez
  `useMemo` w komponencie, bo e-mail jest dynamiczny (wcześniej cała lista sekcji
  była całkowicie statyczna).
- Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
  bundluje się bez błędów (3252 modułów).
- **Niezweryfikowane na urządzeniu** — czeka na build i realny test logowania/
  wylogowania usera (dev-client wymagany, `@react-native-google-signin` nie działa
  w Expo Go — identycznie jak istniejący test Diagnostyki).
- **Dalej**: Faza 1a kalendarza (port warstwy danych) — patrz sekcja niżej, zaczęta
  RÓWNOLEGLE z czekaniem na weryfikację logowania na urządzeniu (user: "już teraz
  zacznij przygotowywać kod Fazy 1a" — bezpieczne, bo to nowe izolowane pliki, nic
  nie dotykają istniejących ekranów).

## Faza 1a kalendarza — port warstwy danych (2026-10-28)

Port z sapp, logika 1:1 gdzie się da, bez UI (to Faza 1b, dopiero po tej i po
Finansach — patrz "Następna wielka faza" wyżej). Zbudowane:

- `src/types/calendar.ts` — `CalendarEvent`/`eventCoversDay`/`isMultiDay` bez zmian.
  `Task` TRIMMED — usunięte `counterId` (Licznik, nie istnieje w sapp2),
  `classEventId`/`classEventLabel`/`classReminderMinutesBefore` (Plan zajęć,
  sapp-only), `postCompletionMood` (tracker nastroju, nie portowany), oraz
  `kind`/`waitingFor`/`wakeAt` (model quick/deep/waiting — ARCHITECTURE.md mówi
  wprost "UI/UX zupełnie nowy" dla Zadań, więc ciągnięcie starego modelu
  klasyfikacji do warstwy danych PRZED zaprojektowaniem nowego UX byłoby
  zgadywaniem, nie portem).
- `src/utils/date.ts` — tylko `ymd`/`todayISO` (jedyne dwie funkcje z sapp'owego
  `date.ts`, których ten port faktycznie potrzebuje — reszta jak/kiedy coś z niej
  zacznie korzystać, nie z wyprzedzeniem).
- `src/services/calendarService.ts` — Firestore CRUD (events + tasks), 1:1 logika.
  Różnica: `userCol`/`userDoc` (sapp2) są SYNCHRONICZNE (bez `await` przed nimi) —
  sapp2 nie ma anonimowego auto-logowania do wyczekania jak sapp.
- `src/utils/googleCalendarMap.ts` — `mapEvent` (GCal event → `CalendarEvent`),
  czysta funkcja, bez zmian.
- `src/services/googleCalendarService.ts` — REST wrapper na Google Calendar API,
  1:1 logika. Różnica: `GoogleSignin` importowany DYNAMICZNIE w `refreshToken()`
  (jedyne miejsce gdzie jest potrzebny) — sapp go importuje statycznie na górze
  pliku, co u nas jest zabronione (natywny moduł, zero w Expo Go — statyczny import
  wywaliłby appkę, jeśli cokolwiek co importuje ten serwis zdąży się zamontować w
  Expo Go).
- `src/store/calendarStore.ts` — Zustand + `persist`, 1:1 logika/shape. Różnica:
  zwykły `createJSONStorage(() => AsyncStorage)` zamiast sapp'owego
  `throttledPersistStorage()` — ten throttling tam istnieje bo profiling na
  REALNYCH, dużych danych (wydatki) złapał konkretny zmierzony koszt; dodawanie go
  tu teraz, zanim istnieje jakikolwiek dowód tego samego problemu, byłoby "burdel
  pod przyszłość" (CLAUDE.md) — dodamy jeśli/kiedy profiling na sapp2 to pokaże.
- Ustawienia → Diagnostyka → nowy test **"Sync kalendarza (dane)"** —
  weryfikuje warstwę danych PRZED jakimkolwiek UI (jak poprosił user): round-trip
  dodaj→odczytaj→zmień→usuń, osobno dla Firestore (`calendarService`) i dla
  PRAWDZIWEGO Google Calendar (`googleCalendarService` — tworzy, modyfikuje, czyta
  przez `fetchEvents`, usuwa; kończy się usunięciem, więc nie zaśmieca realnego
  kalendarza usera).
- Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
  bundluje się bez błędów.
- **Niezweryfikowane na urządzeniu** — nowy test "Sync kalendarza (dane)" wymaga
  dev-client buildu (jak każdy test z `@react-native-google-signin`) ORAZ
  wcześniejszego zalogowania (żeby `googleCalendarService` miał token).
- **Dalej, dopiero po Finansach/parserach (kolejność faz niezmienna)**: Faza 1b —
  nowy UI Zadania/Kalendarz (NIE kopiowany z ~4400 linii ekranów sapp), reużywający
  tylko logikę sekcji TERAZ/bezterminowe/terminowe. Widget na pulpicie Androida —
  osobna, odłożona sesja (native/config-plugin heavy), nie wrzucać do UI Zadań.

## Test na urządzeniu build #39 — wyniki i poprawki (2026-10-28)

User przetestował build #39 (logowanie + Faza 1a). Wyniki:
1. **Logowanie działa** ✅ (po włączeniu Firebase Authentication w konsoli, patrz
   INFRA.md).
2. **BUG: back w Ustawieniach wychodził od razu do Dashboardu** zamiast cofać do
   listy kategorii, gdy user był w rozwiniętej sekcji. Root cause: sprzętowy/gestowy
   przycisk "wstecz" na Androidzie POMIJA customowy `handleBack` (ten łapie tylko tap
   w `ChevronLeft`) — expo-router po prostu zdejmuje `/settings` ze stosu. Dokładnie
   ten sam bug co kiedyś w sapp. **Fix**: `BackHandler.addEventListener` w
   `app/settings.tsx`, przechwytuje sprzętowe wstecz gdy `activeSectionId`/`query` są
   ustawione (ten sam wzorzec co sapp).
3. **Sync kalendarza (dane)** ✅ — Firestore i Google Calendar round-trip oba OK
   (screenshot od usera: "Google ok — dodano/zmieniono(true)/fetchEvents znalazł
   3/usunięto(true)", "Firestore ok — dodano/odczytano(1)/zmieniono/usunięto"). Faza
   1a warstwy danych ZWERYFIKOWANA na realnym urządzeniu.
4. **Navbar — zmiana stylu**: user po zobaczeniu na żywo chce KÓŁKO zamiast
   zaokrąglonego kwadratu na aktywnej odznace (`iconBadge`/`iconBadgeActive` w
   `TabBar.tsx`, `borderRadius: 13` → `radius.full`).
5. **Wylogowanie + ponowne logowanie** ✅ działa.
6. **BUG: alerty notifee kompletnie ciche** (ani dźwięk, ani popup, ani wybudzenie,
   ani fullscreen) — REGRESJA względem poprzedniej rundy, gdzie wariant Tak/Nie
   przynajmniej dawał heads-up z przyciskami (nie full-screen, ale coś). Jedyny
   zadziałał test "Expo (MAX priorytet)", i to tylko jako zwykłe basic powiadomienie.
   Root cause (najbardziej prawdopodobny): poprzedni fix (`createTriggerNotification`
   z `alarmManager.allowWhileIdle`) ustawia DOKŁADNY alarm
   (`setExactAndAllowWhileIdle` pod spodem) — od Androida 12 to wymaga
   `SCHEDULE_EXACT_ALARM` w manifeście (NIE było dodane), a od Androida 13+ user może
   dodatkowo musieć ręcznie włączyć to w Ustawienia -> Aplikacje -> Sapp2 -> Alarmy i
   przypomnienia. Bez tego alarm NIE rzuca błędem (log pokazuje "Zaplanowano"), tylko
   cicho degraduje się do niedokładnego/odłożonego — efektywnie nigdy nie odpala się
   w czasie testu. **Fix**: dodane `android.permission.SCHEDULE_EXACT_ALARM` do
   `app.json` (zweryfikowane lokalnie przez `expo prebuild` że ląduje w
   AndroidManifest.xml), plus dopisany hint w logu testu o sprawdzeniu systemowego
   przełącznika jeśli nadal cicho.
   - **Niezweryfikowane na urządzeniu** — czeka na nowy build + test. Jeśli nadal
     cicho mimo permission w manifeście, user będzie musiał ręcznie włączyć "Alarmy i
     przypomnienia" w systemowych ustawieniach appki (Android 13+ to user-grantable,
     nie auto-grant).
   - **Prawdziwy full-screen-over-lockscreen wciąż NIE zweryfikowany** nawet przed tą
     regresją (user: "szkoda tylko jeszcze bym dodał te full screen") — do zbadania w
     kolejnej rundzie PO potwierdzeniu że alert w ogóle znów coś robi: może wymagać
     ręcznego włączenia "Pełnoekranowe powiadomienia" (Android 14+, już
     udokumentowane wyżej) niezależnie od exact-alarm fixa.

Zweryfikowane lokalnie: `npx tsc --noEmit` czysto, `npx expo prebuild` (manifest ma
`SCHEDULE_EXACT_ALARM`), `npx expo export --platform android` bez błędów.

## Alert notifee — DALEJ kompletnie cicho po SCHEDULE_EXACT_ALARM (2026-10-28)

User zbudował #41, dał pełne zgody ręcznie w systemowych ustawieniach — alert dalej
nic nie robi (ani dźwięk, ani popup, ani wybudzenie, ani fullscreen): "Powiadomienia
nadal nie działają mimo zgody pełnej w ustawieniach". To już DRUGI fix z rzędu który
nie pomógł — zamiast zgadywać trzeci na ślepo, `sendNotifeeAlert` w
`app/settings.tsx` przebudowany na DIAGNOSTYCZNY: zamiast jednego opóźnionego
triggera, robi teraz DWIE niezależne rzeczy i loguje każdy krok:
1. `notifee.displayNotification(...)` NATYCHMIAST (zero AlarmManager/exact-alarm) —
   izoluje czy problem jest w zgodzie/kanale/samym notifee, czy konkretnie w
   opóźnionym planowaniu. Jeśli TEGO user nie zobaczy/usłyszy od razu (appka wciąż
   otwarta na ekranie), wina leży wcześniej w łańcuchu, nie w triggerze.
2. `createTriggerNotification` jak dotąd (za 5s) + zaraz po `getTriggerNotificationIds()`
   zalogowane do UI — pokaże wprost czy system W OGÓLE przyjął ten trigger (pusta
   lista = cicho odrzucony mimo że `await` nie rzucił błędem).
3. Dodatkowo zalogowany `settings.authorizationStatus`, `channelId`, oraz `e?.code`
   przy błędzie (notifee errors często niosą kod) — więcej sygnału niż poprzednio.
- **Cel**: następny build ma OD RAZU powiedzieć gdzie dokładnie się psuje, zamiast
  kolejnej rundy "zgadnij-zbuduj-czekaj-zgadnij". Po teście usera: jeśli (1) też
  cicho → problem w zgodzie/kanale/OEM (np. agresywne oszczędzanie baterii blokujące
  powiadomienia, częste na niektórych markach telefonów) niezależnie od
  AlarmManager. Jeśli (1) działa ale (2) nie (lub `getTriggerNotificationIds()`
  zwraca pustą listę) → problem konkretnie w exact-alarm/AlarmManager mimo
  manifestowego permission.
- Zweryfikowane lokalnie: `npx tsc --noEmit` czysto, `npx expo export --platform
  android` bez błędów. **Niezweryfikowane na urządzeniu.**

## Kopiowanie logu w Ustawieniach (2026-10-29)

User: "dodaj tam kopiowanie logów, będzie szybciej" (zamiast screenshota przy każdej
rundzie diagnostyki). Dodane `expo-clipboard` (`Clipboard.setStringAsync`) +
przycisk "Kopiuj log" nad listą logów w Konto/Diagnostyka/Alerty — kopiuje dokładnie
to co widać na ekranie (ten sam porządek co `log`, najnowsze na górze). Zweryfikowane:
`npx tsc --noEmit` czysto, `npx expo export --platform android` bez błędów.

## Navbar — kolor tła dopasowany do kafelków (2026-10-29)

User: "ogarnij żeby ten navbar był w szarym tym co mamy inne kafelki" — `TabBar.tsx`
(`settingsBtn`/`cluster`) używał `c.bg.elevated` (#14171F, lekko niebieskawy), a
wszystkie kafelki Dashboardu (StatTile, FoodBarsTile, LevelTile,
PatternTileBackground) konsekwentnie używają `c.bg.card` (#141414, neutralny szary).
Zmienione na `c.bg.card` dla spójności. Zweryfikowane: `npx tsc --noEmit` czysto,
`npx expo export --platform android` bez błędów.

## Szkielety ekranów: Daily/Zadania/Finanse (2026-10-29)

User: "zacznij budować szkielet tak jak opisywałem pod finanse, kalendarz, zadania,
itp". Zapytany wprost o zakres — potwierdzone: **lekka struktura nawigacyjna wg
ARCHITECTURE.md**, bez głębokiej logiki (parser paragonów, edytor produktów,
prawdziwe dane kalendarza w UI) — to wciąż wchodzi w ustalonej, niezmiennej
kolejności faz: Kalendarz/Zadania UI (Faza 1b) → Finanse+parsery (Faza 2) →
Praca/Daily (Faza 3). Trzy zakładki zamienione z gołego `PlaceholderScreen` na
poukładaną strukturę:

- **`app/(tabs)/daily.tsx`** — sekcje Zdrowie(woda)/Ćwiczenia/Kroki/Waga/Humor, 1:1
  z ARCHITECTURE.md §DAILY. JEDZENIE świadomie pominięte (user w sapp: "nie
  sprawdzała się", ARCHITECTURE.md: "zostawiamy potencjał/miejsce, NIE dodajemy jej
  teraz") — zero karty, nie tylko wyłączona.
- **`app/(tabs)/tasks.tsx`** — statyczny pasek BIEŻĄCEGO tygodnia (Pon-Nd, dziś
  podświetlone, ŻADNYCH prawdziwych wydarzeń — to wymaga podpięcia
  `calendarStore`, które czeka na Fazę 1b) + trzy sekcje TERAZ/Bezterminowe/
  Terminowe (logika z sapp #42, UI/UX od zera — tu na razie tylko nagłówki +
  empty state).
- **`app/(tabs)/finances.tsx`** — karta salda (placeholder "0,00 zł"), "Ostatnie
  transakcje" (empty state, docelowo max 3-4 pozycje, nie cała lista — §FINANSE),
  Praca/Subskrypcje jako wiersze. POJAZDY/PRODUKTY świadomie pominięte (§FINANSE:
  "odłożone na koniec"). Zunifikowany FAB "dodaj" też pominięty — czeka na
  rozstrzygnięcie "Kolizja lewy dolny róg" (patrz niżej w tym pliku) żeby nie
  dublować miejsca z Ustawieniami.
- **`src/components/ui/ComingSoonRow.tsx`** — nowy, współdzielony wiersz "ikona +
  etykieta + odznaka Wkrótce" (Daily sekcje, Finanse Praca/Subskrypcje — ten sam
  kształt w obu miejscach, stąd jeden komponent zamiast kopiowania). Celowo `View`
  nie `TouchableOpacity` — nic tu jeszcze nigdzie nie prowadzi.
- **Pupil NIE dotknięty** — zostaje `PlaceholderScreen`, bo jego mechanika
  ("roślinka zamiast bossów") to dopiero pomysł do zaprojektowania od zera, nie ma
  jeszcze struktury (sekcji/podekranów) żeby ją zeszkieletować bez zgadywania.
- Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
  bez błędów. Czysto wizualne — brak logiki do testowania na urządzeniu poza "czy
  się nie wywraca i wygląda spójnie z resztą appki".
- **Dalej**: Faza 1a (warstwa danych kalendarza) jest już zweryfikowana na
  urządzeniu (test "Sync kalendarza (dane)", build #39) — następny krok to Faza 1b,
  pełna logika Kalendarza/Zadań (podpięcie `calendarStore`/`calendarService`/
  `googleCalendarService` pod te ekrany, prawdziwe dane zamiast empty-state), PRZED
  Finansami, zgodnie z ustaloną kolejnością.

## Alert notifee — fullscreen DZIAŁA, dedykowany ekran + wibracja (2026-10-29)

Pierwsza na urządzeniu potwierdzona kamień milowy: user po buildzie z
SCHEDULE_EXACT_ALARM + diagnostycznym teście — "chyba full screen alert działa...
jak wyjdę z apki to pokazuje zablokowany ekran [i launchuje appkę nad nim]". Czyli
natywny `fullScreenAction` (plugin `withFullScreenAlert.js` + `USE_FULL_SCREEN_INTENT`
+ `SCHEDULE_EXACT_ALARM`) faktycznie działa, gdy appka jest w tle — pierwsze
potwierdzone działanie tego mechanizmu w całej sadze. Dwa pozostałe problemy:
1. Brak dźwięku/wibracji nadal.
2. Launch ląduje w ostatnio otwartym ekranie appki (np. Ustawienia), nie w
   dedykowanym "ekranie alarmu" — user: "trzeba dostosować okno alertu osobne...
   żeby nie cała apka była tylko alarm screen testowy z wibracjami lub dźwiękiem".

Zbudowane w odpowiedzi:
- **`app/alert-test.tsx`** — nowy, dedykowany pełnoekranowy ekran alarmu (duża
  ikona, tytuł, przycisk "Wyłącz"). Wibracja przez WBUDOWANE RN `Vibration.vibrate`
  (pętla, zero nowej zależności/assetu) — odpala się przy montowaniu, zatrzymuje na
  dismiss/unmount. To bezpośrednio rozwiązuje połowę problemu #1 (wibracja).
- **`src/hooks/useNotifeeAlertLaunch.ts`** — deep-link z powiadomienia na ten
  ekran: `getInitialNotification()` (cold start) + `onForegroundEvent` (wznowienie
  z tła) + `onBackgroundEvent` (appka w tle, nie zabita — dokładnie scenariusz
  który user przetestował), wszystko za dynamicznym importem notifee (zasada appki
  — zero statycznych importów natywnych modułów poza handlerami). Rozwiązuje #2.
- **`app/_layout.tsx`** — wywołuje `useNotifeeAlertLaunch()`.
- **`app/settings.tsx`** — oba powiadomienia (natychmiastowe + trigger) dostały
  `data: { route: 'alert-test' }`, żeby hook wyżej wiedział że TO konkretnie ten
  alert, nie jakiekolwiek inne powiadomienie appki w przyszłości.
- **DŹWIĘK ŚWIADOMIE POMINIĘTY na razie** — wymaga pliku audio do zbundlowania w
  `assets/`, którego appka jeszcze nie ma. User: "dostosowywanie później w
  ustawieniach czy coś" — zaakceptowane jako kolejny, osobny krok (potrzebny plik
  dźwiękowy od usera albo wybór jednego do dodania), nie blokuje tej rundy.
- Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
  bez błędów. **Niezweryfikowane na urządzeniu** — czeka na build i realny test:
  czy launch teraz faktycznie ląduje na `/alert-test` (nie w Ustawieniach), czy
  wibracja się odpala.

## Domyślny dźwięk (loopSound) + test wybudzenia OLED (2026-10-29)

User: "dodaj na razie domyślny [dźwięk], żeby potem customowy cały ekran" + "musimy
sprawdzić czy np po 5 min ekran się wybudzi sam z ekranem alarmu, czy będzie ciemny
i będzie grał, bo to OLED screen".

- **`loopSound: true`** dodane do wspólnego `android` configu w `sendNotifeeAlert`
  (`app/settings.tsx`) — zero nowego pliku audio: ustawia natywny
  `FLAG_INSISTENT`, więc DOMYŚLNY systemowy dźwięk kanału (`sound: 'default'`)
  powtarza się w pętli aż notyfikacja zostanie otwarta/anulowana, zamiast zagrać
  raz i ucichnąć. Prawdopodobne wyjaśnienie dlaczego wcześniej "nie było dźwięku"
  — pojedynczy krótki systemowy "ding" łatwo przegapić w trakcie przejścia na
  pełny ekran.
  - **Zapisane pod przyszłą customizację** (user: "żeby potem customowy cały
    ekran") — warstwa notyfikacji (ten plik, systemowy dźwięk+loopSound) i warstwa
    ekranu alarmu (`app/alert-test.tsx`, wibracja) są już naturalnie rozdzielone.
    Gdy user poda/wybierze własny plik audio: dodać go do `assets/`, zastąpić
    `sound: 'default'`/`loopSound` odtwarzaniem pętli tego pliku przez `expo-av`
    BEZPOŚREDNIO w `alert-test.tsx` (tak jak już robi to `Vibration.vibrate`
    tam) — izolowana zmiana, nie przepisywanie całości.
- **Nowy test "Notifee za 5 min (test OLED)"** w Ustawienia -> Alerty —
  `sendNotifeeAlert` sparametryzowane przez `delayMs` (domyślnie 5000, tu
  `5*60*1000`). Cel: krótki 5s test nie sprawdza czy ekran FIZYCZNIE wybudza się
  z głębokiego uśpienia/OLED całkowicie czarnego ekranu, tylko czy mechanizm w
  ogóle działa zanim telefon zdąży zejść w głębszy stan oszczędzania energii —
  user ma zamknąć appkę, zablokować ekran, odłożyć telefon na 5 min i sprawdzić
  czy ekran sam się włączy z ekranem alarmu (dobry znak) czy zostanie czarny i
  tylko zagra dźwięk/zawibruje w tle (zły znak — oznaczałby że `turnScreenOn`
  działa tylko w krótkim oknie, nie po głębszym uśpieniu).
- Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
  bez błędów. **Niezweryfikowane na urządzeniu.**

## Build #47 test — postęp + prawdziwy bug "5 min" (2026-10-29)

User przetestował build #47: wibracja działa, deep-link na ekran "Alarm testowy"
działa dla wszystkich wariantów notifee (bez przycisku/Tak-Nie/5min — user: "nie
widzę różnicy XD", oczekiwane, bo pełnoekranowy launch pomija banner z
przyciskami). Dźwięk DALEJ cichy mimo `loopSound`. I **realny bug**: kliknięcie
"za 5 min" odpalało się OD RAZU, nie po 5 minutach.

Root cause bugu "5 min": `sendNotifeeAlert` zawsze najpierw wołało
`notifee.displayNotification(...)` (część "NATYCHMIAST" z rundy diagnostycznej),
NIEZALEŻNIE od `delayMs` — to ONO przekierowywało na `/alert-test` natychmiast,
maskując fakt że właściwy, opóźniony trigger w ogóle nie został sprawdzony. Test
OLED (cel: sprawdzić czy ekran się budzi po realnym, dłuższym uśpieniu) nigdy się
nie wykonał.

Fix:
- `sendNotifeeAlert` dostało trzeci parametr `includeInstant` (domyślnie `true`,
  zachowuje istniejące zachowanie 5s-testów) — `displayNotification` teraz
  warunkowe.
- Handler `alert-notifee-5min` woła `sendNotifeeAlert(false, 5*60*1000, false)` —
  TYLKO trigger, bez instant-części. Teraz kliknięcie tego przycisku faktycznie
  nic nie pokazuje od razu (poprawne!) i dopiero po 5 min powinien odpalić się
  prawdziwy alarm.
- Kanał zbumpowany `-v2` → `-v3` — drugi strzał w ciszę dźwięku tym samym fixem
  co poprzednio zadziałał (niemutowalny kanał, możliwa stała zła rejestracja).
- Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
  bez błędów. **Niezweryfikowane na urządzeniu** — czeka na realny test 5-min
  (teraz faktycznie testujący to co ma) + sprawdzenie czy `-v3` pomogło dźwiękowi.
- **Jeśli `-v3` NIE pomoże dźwiękowi**: kolejna hipoteza do zbadania — fullscreen-
  intent launch może z natury tłumić dźwięk kanału na niektórych
  urządzeniach/wersjach Androida (aplikacja budzika "zjada" powiadomienie
  natychmiast otwierając Activity, zanim user usłyszy cokolwiek) — wtedy jedyne
  rozwiązanie to własne odtwarzanie dźwięku z `app/alert-test.tsx` (jak wibracja),
  co wymaga pliku audio od usera (patrz sekcja "Domyślny dźwięk" wyżej — user
  jeszcze nie podał/wybrał pliku).

## KRYTYCZNE: dziura bezpieczeństwa — cała appka omijała blokadę ekranu (2026-10-30)

User złapał na urządzeniu: "ta aplikacja cała się buguje bo działa na OFFSCREENIE
CAŁA — a miał być tylko ALARM na OFFSCREENIE... nie chcę żeby ktoś na
zablokowanym telefonie mógł [finanse] przeglądać". Root cause: `plugins/
withFullScreenAlert.js` (wersja 1) ustawiało `android:showWhenLocked`/
`android:turnScreenOn` na STAŁE w manifeście na `MainActivity` — a że CAŁA appka
(expo-router) żyje w JEDNEJ Activity, to oznaczało że przy KAŻDYM wznowieniu
appki na zablokowanym telefonie (nie tylko przez alert), cała appka (łącznie z
przyszłymi Finansami) pokazywała się nad blokadą BEZ odblokowania. To było
dokładnie to ryzyko opisane już w komentarzu wersji 1 ("do oceny po teście, nie
ukrywać") — potwierdziło się.

**Fix (priorytetowy, wypchnięty przed dalszą pracą nad Kalendarzem/Zadaniami):**
- `plugins/withFullScreenAlert.js` v2 — ZERO statycznych flag w manifeście.
  Zamiast tego natywny moduł `LockScreenModule` (Kotlin, wstrzyknięty przez
  `withDangerousMod` + zarejestrowany przez `withMainApplication`/
  `mergeContents` — DOKŁADNIE ten sam wzorzec co `withTasksWidget.js` w sapp)
  przełącza `Activity.setShowWhenLocked()`/`setTurnScreenOn()` **W LOCIE** (API
  27+, Android dodał te metody właśnie po to — pokazywanie KONKRETNEGO ekranu
  nad blokadą, nie całej appki).
- `src/services/lockScreen.ts` — JS most (`NativeModules.LockScreen`), jedyne
  dozwolone miejsce wołania.
- `app/alert-test.tsx` — JEDYNE miejsce w appce gdzie to się włącza: `true` na
  mount, `false` na unmount/dismiss. Żaden inny ekran (Dashboard, Ustawienia,
  przyszłe Finanse) nigdy tego nie woła, więc nigdy nie omija blokady.
- Zweryfikowane lokalnie: `npx expo prebuild` → `android:showWhenLocked`/
  `turnScreenOn` NIE WYSTĘPUJĄ już nigdzie w wygenerowanym
  `AndroidManifest.xml` (grep pusty, potwierdzone), `LockScreenModule.kt`/
  `LockScreenPackage.kt` wygenerowane poprawnie, rejestracja w
  `MainApplication.kt` poprawna. `npx tsc --noEmit` czysto, `npx expo export`
  bez błędów.
- **Niezweryfikowane na urządzeniu**: (a) czy Kotlin się kompiluje w CI (lokalnie
  nie da się bez pełnego Android toolchaina — to sprawdzi dopiero build), (b)
  czy alarm dalej poprawnie pokazuje się nad blokadą z tym nowym, dynamicznym
  mechanizmem (powinien, ale wymaga realnego testu identycznego jak poprzednio
  — zablokuj ekran, poczekaj na trigger), (c) że ZWYKŁE używanie appki (Dashboard
  itp.) na zablokowanym telefonie TERAZ wymaga normalnego odblokowania (to jest
  POPRAWNE, oczekiwane zachowanie, nie regresja).

## Dashboard — redesign na monochromatyczny (2026-10-30)

User: "zmieniłem trochę styl nasz na bardziej prostszy... wywaliłem gradienty i
poprawiłem monochromatyczność... TAKI STYL PRZYJMUJEMY DLA CAŁEJ APLIKACJI OD
TERAZ" + podesłał dokładny SVG-referencję (eksport Figmy) + screenshot.
Wyciągnięte z SVG wszystkie użyte kolory (grep `fill="#..."`): okazało się że to
PRAWIE WYŁĄCZNIE skala szarości — `#141414` (= nasz `bg.card`, już pasował),
`#D6D6D6` (= nasz `text.primary`, już pasował), `#ECECEC` (jaśniejszy biały,
NOWY — dodany jako `text.bright`), `#6A6A6A`/`#0A0A0A` (= nasze
`chart.muted`/`chart.barBg`, już pasowały). JEDYNY nie-neutralny kolor w całym
SVG to niebieski `#1B36AF` — dokładnie kolor chipa taga "UR" w TaskListTile,
czyli funkcjonalne akcenty (tagi) ZOSTAJĄ kolorowe, tła/liczby kafli — NIE.

Usunięte ze WSZYSTKICH kafli Dashboardu:
- Gradienty tła (pionowe w StatTile, po skosie w PatternTileBackground/
  FoodBarsTile, fade-w-prawo per-tag w TaskListTile) — teraz płaskie `c.bg.card`.
- Kolorowanie dużych liczb/etykiet/ikon `accent`-em per-kategoria (`colors.stat.*`)
  — `accent` prop CAŁKOWICIE USUNIĘTY z API StatTile/FactTile/SleepTile/
  PatternTileBackground (nic go już nie używało po usunięciu gradientu).
- FoodBarsTile: kolumna "average" (~ŚR) przestała być specjalnie kolorowana —
  w referencji tylko OSTATNIA (bieżący miesiąc) kolumna jest jaśniejsza, reszta
  (w tym average) jednolicie szara.
- LevelTile: etykieta "LVL" z `accent.red` na neutralny `text.secondary`.
- ConcentricPattern (FactTile/SleepTile tło): pierścienie z accent-koloru na
  neutralny `chart.muted`, nie usunięte całkiem (user mówił o gradientach, nie o
  samym wzorze).
- `app/(tabs)/finances.tsx` — wartość salda z `colors.stat.finanse` na
  `colors.text.bright`, spójnie z resztą (ComingSoonRow accenty/dziś-podświetlenie
  w Zadaniach ŚWIADOMIE zostawione kolorowe — to small functional accenty jak
  tagi, inny przypadek niż duże liczby/gradienty kafli, których dotyczyła
  referencja).
- `src/theme/colors.ts`: dodany `text.bright: '#ECECEC'`.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
bez błędów. **Niezweryfikowane na urządzeniu** — czeka na build i porównanie z
referencyjnym screenshotem.

## Build #51 feedback — dokończenie monochromatyczności + realne Zadania/Kalendarz (2026-10-30)

User odpowiedział na build #51 screenshotem z adnotacjami (zaznaczone na turkusowo)
+ tekstem: "wywal te ikonkę przy ciekawostkach", "w wydatkach jedzenia brakuje tam
prostokąt przy średniej", "zakładki inne nie machają stylu... ustawienia tez...
ogarnij to teraz", "Kalendarza tez nie ogarnąłeś... w zakladce nie widac niczego
ani zadan ani kalendarza podpiętego". Trzy osobne rzeczy:

**1. Dwie konkretne poprawki Dashboardu:**
- `FactTile.tsx` — ikona `Globe` USUNIĘTA CAŁKOWICIE (nie zastąpiona niczym), user
  zaznaczył ją bezpośrednio na screenshocie. Kafel to teraz czysty wycentrowany tekst.
- `FoodBarsTile.tsx` — kolumna "average" (~ŚR) dostała z powrotem PROSTOKĄT (wcześniejszy
  redesign zostawił tylko cienką kreskę `avgLine`, user: "brakuje tam prostokąt") —
  teraz słupek tej samej wysokości co inne (proporcjonalnej do wartości), ale z
  przerywaną ramką zamiast wypełnienia (`avgBar`, `borderStyle: 'dashed'`) — odróżnia
  wartość odniesienia od realnych miesięcy, bez całkowitego zanikania.

**2. Monochromatyczny audyt ROZSZERZONY na całą appkę — poprzednia nota (wyżej,
sekcja "Dashboard — redesign") że "ComingSoonRow accenty/dziś-podświetlenie w
Zadaniach ŚWIADOMIE zostawione kolorowe" była BŁĘDNA — user explicite: "zakładki
inne nie machają stylu miałeś wszystko robic w tym stylu, ustawienia tez".
Usunięte kolorowanie per-kategoria z:**
- `ComingSoonRow.tsx` — `accent` prop CAŁKOWICIE USUNIĘTY z API (odznaka ikony
  teraz neutralna `c.bg.elevated` + `colors.text.secondary`, tak jak odznaki w
  Ustawieniach).
- `app/(tabs)/daily.tsx` — `accent` per-sekcja (woda/ćwiczenia/kroki/waga/humor)
  usunięty z danych `SECTIONS`.
- `app/(tabs)/finances.tsx` — `accent` usunięty z obu wywołań `ComingSoonRow`
  (Praca/Subskrypcje).
- `app/settings.tsx` — NAJWIĘKSZA zmiana: `color`/`accent` usunięte z typów
  `SettingsSection`/`SettingsItem` i z `buildSections()` (każda kategoria/pozycja
  miała swój kolor: niebieski Konto, żółty Info, czerwony Diagnostyka/Alerty per-item
  różne kolory, zielony Finanse) — wszystkie odznaki ikon (`categoryIcon`/`itemIcon`)
  teraz jednolicie neutralne (`c.bg.elevated` + `colors.text.secondary`).
- Dzień "dziś" na pasku tygodnia w Zadaniach przy okazji przebudowy (patrz pkt 3
  niżej) też przestał być `colors.accent.blue` — teraz `c.text.bright` (biały),
  spójnie z aktywną zakładką w TabBar (białe kółko, nie kolor).
- **TabBar.tsx NIE dotknięty** — już wcześniej monochromatyczny (żadnego `accent`
  per-zakładka, potwierdzone przy poprzednim audycie).
- Jedyne kolory które ZOSTAJĄ w całej appce: chip taga w TaskListTile/TaskRow
  (funkcjonalny akcent na poziomie POJEDYNCZEGO zadania, nie kategorii ekranu —
  dokładnie ten jeden wyjątek z referencyjnego SVG).

**3. Realne Kalendarz + Zadania (Faza 1b) — wcześniej odłożone przez przerwanie
(dziura bezpieczeństwa), teraz zbudowane:**
- `src/components/tasks/WeekMonthCalendar.tsx` (nowy) — tydzień (domyślny, zawsze
  bieżący Pon-Nd) ↔ miesiąc (pełna siatka, nawigacja strzałkami + skrót "Dziś"),
  przełącznik = cały nagłówek karty. Kropka pod dniem = ma wydarzenie
  (`eventCoversDay` z `types/calendar.ts`, obsługuje wielodniowe). Podpięty pod
  `useCalendarStore` (`events` + `gcalEvents` razem, `selectedDate`/`setSelectedDate`
  już istniejące w store z Fazy 1a).
- `src/components/tasks/TaskRow.tsx` (nowy) — checkbox (tap = `status: 'done'`,
  znika z listy), tytuł, tagi (neutralne szare chipy — `Task.tags` nie ma pola
  koloru, w przeciwieństwie do mock-danych Dashboardu), kosz (tap = usuń od razu,
  bez potwierdzenia, świadomie proste).
- `src/components/tasks/AddTaskCard.tsx` (nowy) — przycisk "+ Nowe zadanie" →
  rozwija formularz: tytuł, tag (jedno pole tekstowe, nie lista), termin przez
  SZYBKIE WYBORY (Dziś/Jutro/Za tydzień/Bez terminu — brak zainstalowanej
  biblioteki date-pickera, te 4 opcje pokrywają realny use-case bez nowej
  zależności).
- `app/(tabs)/tasks.tsx` PRZEBUDOWANY (nie szkielet) — realne CRUD przez
  `useCalendarStore` (`addTask`/`updateTask`/`deleteTask`), kategoryzacja
  TERAZ/TERMINOWE/BEZTERMINOWE napędzana jednym polem `deadline`
  (`<= dziś` → Teraz, w przyszłości → Terminowe, brak → Bezterminowe).

**ŚWIADOME ograniczenia zakresu (udokumentowane, nie przeoczone):**
- **Offline-first, BEZ auto-sync do Firestore/Google Calendar** — CRUD z tego
  ekranu leci tylko przez `useCalendarStore` (AsyncStorage, persystuje między
  uruchomieniami appki). Pełny dwukierunkowy sync przy KAŻDEJ akcji to osobny
  kawałek pracy (konflikty, kolejka offline, itp.) — już istnieje osobny, ręczny
  test w Ustawieniach → Diagnostyka → "Sync kalendarza" (round-trip Firestore +
  Google Calendar), ale to NIE jest spięte z normalnym UI. Jeśli user chce żeby
  zadania/eventy z tego ekranu realnie szły do chmury — to następny, świadomy krok,
  nie coś co po cichu brakuje.
- **Widget na ekran główny Androida — NIE zrobiony w tej rundzie.** User prosił o
  niego wcześniej w tej samej wiadomości co kalendarz/zadania ("działające zadania
  może od razu z widgetem ogarnijmy"), ale to osobna, ciężka robota natywna
  (config-plugin + Kotlin RemoticeViews/AppWidgetProvider, podobny ciężar do
  `LockScreenModule`) — rozmyślnie odłożone, żeby nie wrzucać tego w ten sam, już
  spory commit. Zrobię jak user potwierdzi że reszta (styl + kalendarz + zadania)
  działa dobrze na urządzeniu.
- Brak pełnego date-pickera (tylko 4 szybkie opcje terminu) i braku edycji
  istniejącego zadania (tylko dodaj/ukończ/usuń) — jeśli user będzie chciał więcej
  (zmiana terminu/tagu po fakcie, wiele tagów na zadanie) to kolejna, świadoma runda.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
bez błędów. **Niezweryfikowane na urządzeniu.**

## Dashboard — szkielet "Jedzenie: rozkład wydatków" (2026-10-30)

User podesłał screenshot analogicznego widoku z `sapp` (karta "JEDZENIE ·
PAŹDZIERNIK" — suma + porównanie do zeszłego miesiąca, przełącznik
Tygodnie/Dni/Miesiące, wykres tygodniowy, lista kategorii z paskami proporcji) i
poprosił: "musimy na dashbordzie w naszym stylu dodać takie coś (tylko teraz
pewnie szkielet tego żeby nie zapomnieć pasujący ile tam miejsca tyle weźmie ten
widget) a później zapiszmy żeby wrócić jak zrobimy parser paragonów".

Dodane:
- `src/components/dashboard/FoodBreakdownCard.tsx` (nowy) — pełnowymiarowa karta
  (nie kafel w siatce `getTilePosition`, osobny pełnoszerokościowy element):
  nagłówek (ikona + "JEDZENIE · MIESIĄC" + suma), linia porównania do zeszłego
  miesiąca, przełącznik okresu (3 zakładki, TYLKO "Tygodnie" wizualnie aktywne),
  wykres słupkowy tygodni, lista kategorii (kropka koloru + pasek proporcji +
  kwota + strzałka).
- `app/(tabs)/index.tsx` — nowy wiersz pod istniejącym rzędem Finanse/wykres
  jedzenia, mock dane 1:1 z tego co user pokazał (823 zł, -38%, T1-T5, 12
  kategorii Pieczywo→Ryż i kasze).
- Dashboard dostał PIERWSZY RAZ `ScrollView` (wcześniej czysty `View` bez
  przewijania — 4 stałe rzędy zawsze mieściły się na ekranie; ta karta już nie
  mieści się, więc cały ekran musiał dostać scroll).

ŚWIADOMIE nieinteraktywne/na mocku, nie prawdziwa funkcja:
- Przełącznik Tygodnie/Dni/Miesiące — tylko wizualny stan, tap nic nie robi
  (nie ma alternatywnych danych do pokazania).
- Wiersze kategorii ("stuknij by sprawdzić produkty" w oryginale) — strzałka
  widoczna, ale BEZ `onPress`, nie ma jeszcze ekranu docelowego.
- Kolory kropek/pasków per-kategoria ZOSTAJĄ kolorowe (funkcjonalny
  legend-akcent, ta sama zasada co tagi zadań/kolory eventów Google — nie
  "kolor kategorii ekranu", więc nie łamie monochromatycznego audytu).

**DO ZROBIENIA PÓŹNIEJ (user: "zapiszmy żeby wrócić")**: podpiąć realne dane,
gdy powstanie parser paragonów + kategoryzacja wydatków (Faza 2, Finanse) —
wtedy ten kafel przestaje być mockiem, dostaje prawdziwy `total`/`weeks`/
`categories` z nowego store'a, przełącznik okresu i wiersze kategorii stają się
klikalne (nawigacja do listy produktów per kategoria, jak w `sapp`).

Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
bez błędów. **Niezweryfikowane na urządzeniu.**

## Build #58 feedback — Dashboard wraca do nieprzewijalnego, popup "#wydatki" zamiast (2026-10-31)

User ostro odrzucił poprzednią rundę: "No i huj, mieliśmy robić nie scrollowalny
ekran żeby nie było chaosu... ten widget jedzenia miałeś zrobić podobny w naszym
stylu ale nie identyczny bo on się nie mieści i dodałeś scroll ekranu... nie
chciałem tak, lepiej mniej informacji ale popup po kliknięciu na zakładkę #wydatki,
w której będzie scroll już jakby bo to popup będzie ze wszystkim co związane z
wydatkami i wtedy tam przeniesie gdzie jest kategoria jedzenie". Czyli: Dashboard ma
ZOSTAĆ nieprzewijalny (ustalenie sprzed tej sesji, które złamałem dodając
`FoodBreakdownCard` na stałe jako piąty rząd) — pełna treść ma żyć w POPUPIE z
własnym scrollem, otwieranym z kompaktowego elementu na Dashboardzie, nie jako
kolejny rząd na głównym ekranie.

Naprawione:
- `app/(tabs)/index.tsx` — ScrollView USUNIĘTY, Dashboard wrócił do czystego `View`
  z dokładnie 4 stałymi rzędami (jak przed poprzednią rundą). `FoodBreakdownCard`
  usunięty STĄD jako bezpośredni element.
- `StatTile.tsx` — dostał opcjonalny prop `onPress` (gdy obecny, kafel staje się
  `TouchableOpacity`; gdy brak — zero zmiany zachowania, zwykły `View` jak zawsze).
  Zero nowego elementu wizualnego na Dashboardzie — ISTNIEJĄCY kafel "22,4 PLN
  DZIENNIE #JEDZENIE" (rząd 4) dostał `onPress`, nic więcej się nie zmieniło.
- `WydatkiModal.tsx` (nowy) — pełnoekranowy popup (ten sam wzorzec co sapp's
  `MonthModal`: `presentationStyle="fullScreen"`, `statusBarTranslucent`), nagłówek
  "Wydatki" + X, scrollowalne ciało zawierające `FoodBreakdownCard` (bez zmian
  wewnątrz samego komponentu — tylko przeniesiony z Dashboardu do popupu).
- Otwierany tapem w kafel "22,4 PLN DZIENNIE #JEDZENIE", zamykany X albo
  sprzętowym/gestowym "wstecz" (`onRequestClose`).

Na razie w popupie jest TYLKO kategoria Jedzenie (jedyna z realną, choć mock,
treścią) — kolejne kategorie wydatków (gdy Faza 2/parser paragonów powstaną)
dojdą jako kolejne sekcje POD spodem w TYM SAMYM scrollu popupu, nie jako osobne
ekrany z własną nawigacją — user: "tam przeniesie gdzie jest kategoria jedzenie"
czytane jako "przewiń/pokaż w tym samym popupie", nie "przejdź do innego ekranu".

**Zasada na przyszłość (zapisana też w ARCHITECTURE.md §DASHBOARD)**: Dashboard
NIGDY nie dostaje scrolla. Każda treść, która nie mieści się w 4 stałych rzędach,
idzie do osobnego popupu/modala otwieranego z istniejącego lub bardzo kompaktowego
elementu — nie wydłuża głównego ekranu.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
bez błędów. **Niezweryfikowane na urządzeniu.**

## Dashboard — LVL/Pupil zastąpiony kafelkiem "najbliższy termin zadania" (2026-10-30)

User: "tam gdzie lvl27 kafelek przy zadaniach robimy tak jak na górze mamy z tym 27
min do, tylko na zadania, np 2 dni, do końca, i nazwa zadania". Placeholder
`LevelTile` (LVL + liczba, nieustalona koncepcja Pupila) obok kafla Zadań na
Dashboardzie zastąpiony tym samym wzorcem co kafel "INCOMING EVENT" w rzędzie 1
(`StatTile variant="event"`) — zero nowego komponentu, te same propsy
(`value`/`unit`/`detail`), tylko mock dane liczą czas do najbliższego terminu
zadania zamiast do eventu: `value="2" unit="DNI" detail="Projekt\nMarchewka"`
(ten sam tytuł co pilne zadanie "Projekt Marchewka" w `MOCK_TASKS` obok — spójna
narracja dwóch mock-kafli). `LevelTile.tsx` USUNIĘTY (nic go już nie używało) —
koncept Pupil/poziom wraca jako osobna decyzja później, nie jako martwy plik.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
bez błędów. **Niezweryfikowane na urządzeniu.**

## Drobna poprawka — kolejność ikon w wierszu zadania (2026-10-30)

User: "I w zadaniach na odwrót, odznaczenie po prawej a usuń po lewej" — `TaskRow.tsx`
miał checkbox (odznaczenie) z lewej, kosz z prawej; odwrócone na: kosz z lewej,
checkbox z prawej. Tylko kolejność elementów w wierszu, bez zmian logiki/zachowania.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
bez błędów. **Niezweryfikowane na urządzeniu.**

## Build #54 feedback — tygodniowy widok jak Samsung Calendar + modal zamiast stałej listy (2026-10-30)

User podesłał 2 screenshoty Samsung Calendar + feedback na build #54: "Nie o to mi
chodziło... jak w samsung calendar taki tygodniowy bo teraz za dużo miejsca jak kilka
eventów będzie zajmować dopiero po kliknięciu w dzień niech się otwiera jak tam a tak
to zadania pod spodem tylko bo one są ważne". Czyli poprzednia runda (build #54,
kafelki eventów NA STAŁE pod kalendarzem) trafiła w zły format — user chciał:
(1) widok tygodnia pokazujący WSZYSTKIE dni z ich eventami NARAZ (siatka kolumn, nie
pasek numerów), (2) szczegóły dnia TYLKO po tapnięciu (popup/modal, nie stała sekcja),
(3) Zadania bezpośrednio pod kalendarzem jako priorytet, nie odepchnięte przez listę
eventów.

Zmiany:
- `WeekMonthCalendar.tsx` — widok TYGODNIA przebudowany z "numer dnia + 1 kropka"
  na prawdziwą siatkę kolumn (jak Samsung): każda kolumna dnia renderuje WŁASNE
  wydarzenia jako małe kolorowe chipy (tytuł, do 3 na dzień, reszta jako "+N"),
  pogrupowane jednym przebiegiem (`weekEventsByDay`, `useMemo`). Cała kolumna
  (TouchableOpacity) = tap otwiera szczegóły dnia (nowy prop `onOpenDay`). Widok
  miesiąca ZOSTAJE kompaktowy (kropka — za mało miejsca w komórce na chipy), ale
  też teraz woła `onOpenDay` przy tapie, dla spójności.
- `DayDetailModal.tsx` (nowy) — modal (tło + karta wyśrodkowana, tap w tło zamyka)
  pokazujący te same `EventCard` co poprzednio, ale TYLKO gdy user tapnie dzień —
  nagłówek z pełną nazwą dnia, scrollowalna lista, pusty stan "Brak wydarzeń tego
  dnia.".
- `tasks.tsx` — USUNIĘTA stała sekcja "Dzisiaj"/lista eventów pod kalendarzem (to
  co dodałem w poprzedniej rundzie, odrzucone przez usera) — zastąpiona stanem
  `detailDate` + `DayDetailModal`. Teraz zaraz pod kalendarzem jest kompozytor
  dodawania zadania + sekcje Teraz/Terminowe/Bezterminowe, bez niczego pomiędzy —
  dokładnie układ "zadania pod spodem tylko" o który prosił user.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
bez błędów. **Niezweryfikowane na urządzeniu.**

## Build #53 feedback — kafelki eventów jak w sap (2026-10-30)

User: "pamiętasz jak był zrobiony kalendarz w sap... jak wyglądały kafelki eventów?
To tak chce tutaj tylko z domyślnie 7 dniowym widokiem". Poszedłem do `/home/user/sapp`
(oryginalny projekt, lokalnie sklonowany — osobne repo, `SokkiEltanin/sapp`) i
przeczytałem `app/(tabs)/calendar.tsx`/`src/components/calendar/TaskItem.tsx` żeby
zobaczyć DOKŁADNY layout, nie zgadywać z pamięci.

Co tam jest: pod kalendarzem (week/month) sekcja "DayDetail" pokazująca kafelki dla
ZAZNACZONEGO dnia — `eventRow`: kolorowy pasek z lewej (`event.color`, per-event z
Google Calendar) + kolumna z godziną (start/end albo "cały dzień") + tytuł/opis.
sapp2 miało tylko kropki na kalendarzu, zaznaczenie dnia nic nie pokazywało —
brakującego ogniwa.

Dodane:
- `src/components/tasks/EventCard.tsx` (nowy) — port layoutu `eventRow` 1:1 (pasek
  koloru/kolumna czasu/tytuł+opis), na tokenach kolorów sapp2. Kolor paska zostaje
  per-event kolorowy (funkcjonalny akcent jak tag zadania, nie kategoria ekranu —
  ta sama zasada co przy monochromatycznym audycie).
- `app/(tabs)/tasks.tsx` — nowa sekcja zaraz pod `WeekMonthCalendar`: nagłówek
  "Dzisiaj"/pełna nazwa dnia (`fmtDay`, port z sapp) + lista `EventCard` dla
  `selectedDate` (filtr `eventCoversDay`, sort po `startTime`, puste-najpierw).
  Pusty stan: "Brak wydarzeń tego dnia."
- Domyślny widok 7-dniowy (tydzień) — już tak było (`WeekMonthCalendar` startuje
  `expanded=false`), user to potwierdził jako chciane, nic nie trzeba było zmieniać.
- ŚWIADOMIE nieportowane z sapp: `DayTimeline` (oś czasu z slotami godzinowymi dla
  dni z eventami czasowymi), pełnoekranowy `MonthModal` z osobną listą "eventy w tym
  miesiącu", przycisk odświeżania w nagłówku, tryb "monthExpanded" (pull-to-expand).
  Kafelki (to o co user pytał) są — reszta to już inny poziom rozbudowy UI, nie
  proszony teraz.
- Kafelki NIE są klikalne (brak `onPress`) — sapp2 nie ma jeszcze ekranu
  szczegółów eventu (`/calendar/[id]`), nie zmyślam nawigacji donikąd.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
bez błędów. **Niezweryfikowane na urządzeniu.**

## Build #52 feedback — FAB zamiast pełnego wiersza + realne eventy z Google (2026-10-30)

User przetestował build #52 (screenshot Zadań) i napisał: "zależy nam na przestrzeni
bo zbijamy sporo zakładek a dodatkowo patrzymy na dostępność... chcę mieć zamiast
tam przycisk w prawym nad navbarem" + "nie widzę żadnych eventów w kalendarzu
zaciągniętych z googla jak wcześniej w sapp".

**1. "+ Nowe zadanie" z pełnoszerokościowego wiersza na pływający FAB:**
- `AddTaskCard.tsx` — PRZEBUDOWANY z własnego stanu `open`/przycisku-wyzwalacza na
  komponent KONTROLOWANY (`visible`/`onClose` z rodzica) — renderuje WYŁĄCZNIE
  formularz, `null` gdy `!visible`. Usunięty import `Plus`/stare style
  `openBtn`/`openBtnLabel`.
- `app/(tabs)/tasks.tsx` — nowy `composerOpen` (useState) + `TouchableOpacity`
  `s.fab`: okrągły przycisk 52×52, `position: 'absolute'`, `right/bottom:
  spacing[4]`, tło `c.text.bright` (jasne, jak inne akcje "aktywne" w appce), ikona
  Plus/X (toggle — X gdy formularz otwarty, też zamyka). WAŻNE: `bottom` liczony
  względem SafeAreaView TEGO ekranu, nie całego okna — TabBar
  (`app/(tabs)/_layout.tsx`) jest osobnym, sąsiednim elementem flex POD `<Tabs>`,
  nie overlay/position:absolute, więc "dół ekranu" w tasks.tsx już kończy się tuż
  NAD navbarem — nie trzeba doliczać wysokości navbara/insets.bottom ręcznie.
- Zwolnione miejsce w scrollu (był to stały wiersz nad sekcjami) — teraz kalendarz
  i sekcje zaczynają się bezpośrednio pod sobą, mniej przewijania.

**2. Realne wydarzenia z Google Calendar — brakujący auto-fetch, teraz dodany:**
- Root cause: `calendarStore.gcalEvents` nigdy nie było wypełniane poza ręcznym
  testem w Ustawieniach → Diagnostyka → "Sync kalendarza" (który od razu kasuje
  swój testowy event) — `WeekMonthCalendar` poprawnie CZYTAŁ `gcalEvents`, ale
  nikt tam nic nie WPISYWAŁ.
- Fix: `app/(tabs)/tasks.tsx` dostał `useEffect` na mount, woła
  `googleCalendarService.fetchEvents()` (już istniejący serwis z Fazy 1a, REST do
  Google Calendar z paginacją, ~2 lata wstecz + rok w przód) i wypełnia
  `setGcalEvents(...)`. Login appki (`src/services/googleAuth.ts`) już prosi o
  scope `calendar.events` przy logowaniu, więc token powinien być dostępny bez
  dodatkowego ręcznego kroku w Diagnostyce — `fetchEvents` i tak cicho zwraca
  pustą listę gdy brak tokenu (istniejące zachowanie serwisu, nic dodatkowego nie
  trzeba było dopisywać).
- `gcalEvents` CELOWO nie jest trwałe w AsyncStorage (zgodnie z
  `calendarStore.partialize`) — świeże przy każdym wejściu na ekran Zadania, nie
  cache'owane między sesjami.
- **Niezweryfikowane na urządzeniu**: czy po buildzie realnie pokazują się kropki
  wydarzeń na kalendarzu — zależy czy natywna sesja GoogleSignin (ustawiona przy
  logowaniu) faktycznie trzyma ważny/odświeżalny token na tym etapie appki.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx expo export --platform android`
bez błędów. **Niezweryfikowane na urządzeniu.**

## Finanse — Faza 2, plan pełny (2026-10-31)

User: "przejrzyj sobie całego SAPa... zaprojektuj to wszystko... napisz jak masz
zamiar to zrobić, będziemy po kolei to robić, żeby niczego nie zjebać, żeby zostawić
zajebistą optymalizację". Pełny plan (struktura ekranu, parser paragonów, fuzzy-match
produktów, powiadomienia z banku + szablony, edycja produktów, kolejność budowy) jest
rozpisany w `ARCHITECTURE.md` §FINANSE "Faza 2 — plan pełny" — to TAM jest
źródło prawdy (mapa gdzie co żyje), tutaj tylko status + pytania otwarte.

**Status: PLAN, zero kodu jeszcze.** Czeka na odpowiedź usera na pytanie #4 (poniżej)
+ potwierdzenie propozycji kategorii zanim zacznę Fazę 2.1 (fundament danych).

**Odpowiedzi usera (2026-10-31):**
1. **Bank: Pekao, aplikacja PeoPay** (user: "mam bank PKO, ten w sensie POPay" —
   literówka/pomyłka głosowa, "IKO nie mam" potwierdza że to NIE PKO BP/IKO tylko
   Pekao/PeoPay, już pokryte przez istniejący wpis `BANK_PACKAGES` w sapp). **Plus
   Google Wallet** — user czasem dostaje to samo powiadomienie tą drogą (ta sama
   transakcja, inny kanał) — dodać jako DRUGIE źródło obok PeoPay, deduplikacja już
   istnieje w `commitBankTx()` (po kwocie+dniu+sklepie), więc podwójne powiadomienie
   o tej samej płatności nie powinno zdublować wpisu. Przy implementacji: skopiować
   DOKŁADNĄ nazwę pakietu Pekao z istniejącego, działającego wpisu w sapp (nie
   zgadywać z pamięci), do tego dojść nazwę pakietu Google Wallet.
2. **Firestore — TAK, ten sam wzorzec co Kalendarz.** User: "to i tak będzie tylko
   dla mnie... nikt więcej nie będzie miał dostępu" — brak dodatkowych wymagań
   prywatności ponad to co już jest (jeden user, jego własne Firestore).
3. **Portować testy sapp'a — TAK** (user: "posortować testy", potwierdzenie).

**Pytanie #4 wciąż otwarte — user nie zrozumiał, prosi o ponowne, prostsze
zadanie (do zrobienia na czacie, nie tutaj):** "ewentualnie dodać" przy ręcznym
wpisywaniu paragonu — chodziło o: czy oprócz wpisywania pozycja-po-pozycji i wklejania
tekstu user chce też (w jakiejkolwiek przyszłej fazie) robienie zdjęcia paragonu i
automatyczne odczytanie go (OCR), czy wystarczy sam tekst (wpisany/wklejony)?

**NOWE z tej rundy — dwa realne problemy z sapp, do uwzględnienia w projekcie:**

- **A. Płaskie kategorie sapp'a (`groceries/transport/entertainment/health/
  clothing/housing/subscriptions/other`) były niejednoznaczne w praktyce** — user
  używał realnie tylko kilku (jedzenie, mieszkanie, chyba zdrowie), reszta ("inne")
  była śmietnikiem, a przypadki mieszane (wyjazd: paliwo = transport, bilety na
  koncert = rozrywka, ale to "jeden wyjazd") nie dawały się sensownie zaszufladkować
  w JEDNĄ kategorię. **Moja propozycja (do potwierdzenia przez usera, zanim zacznę
  kod)**: zamiast sztywnej, pojedynczej kategorii per wydatek — mały, jednoznaczny
  zestaw kategorii PIERWOTNYCH (na tyle ile realnie napędza Stałe/Zmienne/Jedzenie +
  ikonę/kolor, patrz `fixedVariable.ts`), PLUS dowolne, wielokrotne TAGI (jak już
  działający system tagów `Task.tags` w Zadaniach — wolny tekst, bez limitu) do
  swobodnego, krzyżowego grupowania (np. "Wakacje" na zarówno paliwie jak i bilecie
  na koncert, bez zmuszania do wyboru jednej kategorii). Pozwala filtrować/sumować
  "ile wydałem na wakacje" NIEZALEŻNIE od podziału Stałe/Zmienne/Jedzenie.
- **B. UX edytora paragonów/transakcji w sapp był nieczytelny** (user, dosłownie:
  "200 mini tekstów pod spodem", "w 15 miejscach rozjebane", chce "high-end app",
  "żebym intuicyjnie wiedział co klikać"). To PODNOSI poprzeczkę ponad to co już
  było zapisane ("UI napisać od zera, ładniej") — dotyczy NIE TYLKO ekranu edycji
  produktów, ale całego flow przeglądu/edycji sparsowanego paragonu i transakcji.
  **Nowy wymóg**: dedykowany ekran w Ustawieniach do zarządzania szablonami
  rozpoznawania banku (`bankRulesStore`) — przeglądanie/dodawanie/edycja z jednego,
  czytelnego miejsca, nie tylko ad-hoc przy przeglądzie kolejki powiadomień.


## Finanse — Faza 2.1 UKOŃCZONA: fundament danych (2026-10-31)

Pierwszy krok z "Kolejności budowy" w ARCHITECTURE.md §FINANSE — czysta logika, ZERO
UI jeszcze (nic nowego nie widać w appce). Port z sapp, adaptowany pod model bez
sztywnej kategorii (user: "ciężko mi było dostosować którąś kategorię" → mały zestaw
strukturalnych sygnałów + dowolne, wielokrotne tagi zamiast tego).

Dodane:
- `src/types/finances.ts` — `Expense`/`ReceiptItem` (bez `category`, z `tags: string[]`
  wielokrotnymi, `subscriptionId`, `fvOverride`, `ReceiptItem.foodSubcat`).
- `src/utils/recurringBills.ts` — słownik rachunków (`BILL_TYPES`) + dopasowanie
  tekstu, port 1:1. Pominięte: cała maszyneria Subskrypcji
  (`detectRecurringBills`/`advanceNextBillingDate`/...) — czeka na ekran
  Subskrypcje.
- `src/utils/fixedVariable.ts` — podział Stałe/Zmienne/Jedzenie, port 1:1 logiki
  (`isFixedExpense` zaadaptowane: `subscriptionId` zamiast `category==='subscriptions'`).
- `src/utils/food.ts` — 19-tagowa taksonomia jedzenia (`FOOD_SUBCATS`) 1:1, te same
  kolory co już czekały w mocku `FoodBreakdownCard`. `isFoodItem`/`foodAmountOf`
  uproszczone — źródłem prawdy jest WYŁĄCZNIE `ReceiptItem.foodSubcat`, bez sapp's
  globalnego mechanizmu "to nie jedzenie" (wiązał się z sapp's "Co zjadłem", którego
  sapp2 nie ma).
- `src/utils/productMemory.ts` — fuzzy-matching (trigram), grupowanie, aliasy, pamięć
  wagi/ceny/werdyktów linii — w większości 1:1 (kategorio-niezależne). "Pamięć
  kategorii" przemianowana na "pamięć podkategorii jedzenia". Pominięte: pamięć
  tagów/kcal (sapp-specific, nieaktualne w nowym modelu).
- `src/utils/merchantMemory.ts` — zaufanie/auto-akceptacja sprzedawców, port 1:1,
  `category`→`tags`, `guessCategory`→`guessTags`.
- `src/store/expensesStore.ts` + `expensesService.ts` (usunięty 2026-12-30) — ten sam wzorzec
  co `calendarStore`/`calendarService` (offline-first AsyncStorage + osobna ręczna
  warstwa Firestore).
- **Testy** (user potwierdził: "posortować testy" = portować) — `jest`/`@types/jest`/
  `jest-expo` dodane jako devDependencies (sapp2 nie miało tego wcześniej, mimo że
  `"test": "jest"` już było w `package.json`), `jest.config.js`/`jest.setup.js`/
  `__mocks__/fileMock.js` port 1:1 z sapp. 4 pliki testów (`fixedVariable`/
  `recurringBills`/`merchantMemory`/`productMemory`), przepisane pod nowy model —
  **68 testów, wszystkie zielone** (`npx jest`).

Następny krok: Faza 2.2 (parser paragonów + ręczne dodawanie, port
`receiptParser.ts` + wspólny ekran edycji listy pozycji).

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 68/68 zielone,
`npx expo export --platform android` bez błędów. Czysto logika — nic nowego nie
widać jeszcze w appce (brak UI), nie ma czego testować na urządzeniu w tej rundzie.

## Finanse — Faza 2.2 UKOŃCZONA: parser paragonów + pierwszy ekran "dodaj" (2026-10-31)

Drugi krok z "Kolejności budowy" — **pierwszy prawdziwy, klikalny ekran** Finansów w
sapp2 (user: "dawaj dalej" po Fazie 2.1, która była czystą logiką bez UI).

Dodane:
- `src/utils/receiptParser.ts` — port `receiptParser.ts` z sapp (1319 linii), logika
  struktury paragonu 1:1: detekcja sklepu (`STORE_BRANDS`, ~45 marek), daty, metody
  płatności, router Kaufland (app "Receipt copy" + drukowany + OCR zdjęcie)/Biedronka/
  generic fallback, rabaty/promocje/kaucje (zwrot i opłata)/VAT/waga/skróty nazw
  (`ABBR_MAP`). **Jedyna realna zmiana**: `CATEGORY_KEYWORDS`/`categorize()` (sapp's
  nie-jedzeniowy słownik transport/rozrywka/zdrowie/odzież/mieszkanie/subskrypcje) —
  **usunięte całkowicie**, zero odpowiednika w nowym modelu bez `ExpenseCategory`.
  Zamiast tego pozycja dostaje `foodSubcat` tylko gdy rozpozna się jako jedzenie
  (`categorizeFoodSubcat()` = port `FOOD_TAG_MAP`/`getFoodTags` z sapp + rozstrzyganie
  priorytetu przez `FOOD_SUBCATS` z `food.ts`, dokładnie jak sapp's `foodSubcat()`
  robiło to dla `item.tags`).
- `__tests__/receiptParser.test.ts` — port testów z sapp (paragony Lidl/Kaufland
  realne, ze zwrotem/opłatą kaucji, multi-buy rabaty, 8 kategorii spiżarniowych +
  "sosy"), pominięte testy `categorize()` (funkcja nieportowana). **105/105 testów
  zielonych** (37 nowych + 68 z Fazy 2.1).
- `src/components/finances/ReceiptItemRow.tsx` (nowy) — wiersz pozycji: checkbox
  włącz/wyklucz z sumy (domyślnie odznaczony dla `suspect` — linii które parser
  podejrzewa że to nagłówek/suma, nie produkt), edytowalne pole nazwy, qty×cena
  jednostkowa=cena finalna (edycja qty/ceny jedn. przelicza cenę; edycja ceny
  finalnej jest niezależna — "chyba że się cena zmieni"), `+ zniżka` (doliczana do
  `discount`, odjęta od ceny), picker `foodSubcat` (chipy z kolorami z `food.ts`).
- `src/components/finances/AddExpenseModal.tsx` (nowy) — pełnoekranowy modal
  (ten sam wzorzec co `WydatkiModal`), realizuje "jeden ujednolicony dodaj":
  - Segment Wydatek/Przychód.
  - Pole paste "Wklej tekst paragonu" + "Rozpoznaj paragon" → `parseReceiptText`,
    wypełnia TĘ SAMĄ listę pozycji co "+ Dodaj pozycję" (ręczne, od zera) — jeden
    wspólny stan, nie dwa osobne ekrany jak w sapp (`scan.tsx`/`manual.tsx`).
  - Lista pozycji puste → pole "Kwota" odkrywa się jako zwykły szybki wydatek
    (czynsz, paliwo) bez rozbijania na produkty.
  - Suma pozycji licząca się na żywo + ostrzeżenie gdy nie zgadza się z kwotą
    wykrytą na paragonie (odpowiedź na "muszę mieć możliwość podglądu ile już w
    sumach wychodzi produktów").
  - Data (Dziś/Wczoraj, nadpisywana datą z paragonu jeśli wykryta), sklep, notatka,
    "Rozlicz jako" (Auto/Stałe/Zmienne/Jedzenie = `fvOverride`), metoda płatności,
    tagi (wielokrotne, dodawaj/usuwaj chipami — jak `Task.tags`, nie jak
    `AddTaskCard`'s jedno pole).
  - Zapisuje przez `useExpensesStore().addExpense()`.
- `app/(tabs)/finances.tsx` — FAB (ten sam wzorzec co Zadania) otwiera
  `AddExpenseModal`; "Ostatnie transakcje" czyta TERAZ realnie z `expensesStore`
  (max 4, najnowsze pierwsze) — **tymczasowo**, tylko żeby zapis miał widzialny
  efekt do testowania; pełny redesign (saldo/popup Stałe-Zmienne-Jedzenie) to
  Faza 2.4.

**Świadomie NIE w tej rundzie** (śledzone gapy, nie dead-endy):
- `productMemory.ts` (fuzzy-sugestie nazwy, pamięć wagi/ceny/anomalii) — portowany w
  Fazie 2.1, ale jeszcze NIE podpięty do `ReceiptItemRow`/`AddExpenseModal`. Wpisanie
  nazwy produktu dziś nie podpowiada nic. Do zrobienia razem z Fazą 2.3 (edycja
  produktów), bo obie dzielą tę samą warstwę pamięci.
- Data — tylko Dziś/Wczoraj + auto-detekcja z paragonu, brak pełnego date-pickera
  (ten sam kompromis co `AddTaskCard`, brak biblioteki do tego w projekcie).
- Haptyka ("zrób te wibracje") — czeka na Fazę 2.6 (port `utils/haptics.ts`, nie
  istnieje jeszcze w sapp2).
- Szablony sklepów/produktów z autouzupełnianiem przy wpisywaniu nazwy sklepu —
  `merchantMemory.ts` portowany logicznie, ale `storeName` w `AddExpenseModal` to
  dziś goły `TextInput`, bez podpięcia `guessTags`/trust-auto-accept. Patrz wyżej.

**DO PRZETESTOWANIA NA URZĄDZENIU** (pierwszy raz w Fazie 2 jest coś klikalne):
- FAB na zakładce Finanse → otwiera modal, da się przełączyć Wydatek/Przychód.
- Wklejenie prawdziwego paragonu (Lidl/Biedronka/Kaufland z telefonu) → "Rozpoznaj
  paragon" → sprawdzić czy pozycje/ceny/sklep/data wyglądają sensownie.
- Szybki wydatek bez pozycji (np. "Paliwo", kwota ręcznie) → zapisuje się i pojawia
  w "Ostatnie transakcje".
- Edycja pozycji: zmiana qty/ceny, `+ zniżka`, picker kategorii jedzenia, checkbox
  wyklucz z sumy — czy przelicza się na żywo poprawnie.
- Przychód — prostszy formularz, zapisuje się z `+` na liście transakcji.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 105/105 zielone,
`npx expo export --platform android` bez błędów (bundle buduje się, nowe ekrany
wchodzą do bundla). Następny krok: Faza 2.3 (edycja produktów — nowy ekran +
podpięcie `productMemory`) ALBO dociągnięcie gapów z tej rundy, do ustalenia z
userem po teście na urządzeniu.

## Daily — HUMOR zbudowany (2026-10-31)

User po teście Finansów (odpowiedź na pytanie o doprecyzowanie): "humor" = nastrój
(nie żarty) — chciał dodatkowej rundy obok Finansów: "dodawanie humoru (jeden raz
potem drugi raz dziennie z taką siatką jak w sapp i opcjonalnym tekstem, zapisywanym
tym razem w formie pamiętnika DZIEŃ DATA (można dopisać opisać dzień za dodatkowe
punkty dla roślinki później)". Zbadane 1:1 w sapp (research-fork): kompletny,
battle-tested system `MoodEntry`/siatka/tagi — portowany prawie bez zmian (pure logika/
UI, kategorio-niezależne, zero redesignu danych potrzebne).

Zrobione — patrz ARCHITECTURE.md §DAILY "Humor / Nastrój" po pełny opis:
- `types/mood.ts`, `store/moodStore.ts`, `utils/moodTags.ts` (+ `__tests__/
  moodTags.test.ts`, 19 testów portowanych 1:1) — czysta logika.
- `components/mood/MoodEnergyGrid.tsx` — siatka 5×5 nastrój×energia, port 1:1
  (gestykulacja/matematyka), bez `haptic`/`useColors` (nie istnieją jeszcze w sapp2 w
  tej formie).
- `components/mood/MoodModal.tsx` — NOWY, jeden pełnoekranowy modal z przełącznikiem
  "Dodaj"/"Pamiętnik" (dzień-po-dniu, nagłówek "DZIEŃ · {data}"), zamiast sapp's
  osobnego bottom-sheet check-inu + całego ekranu `app/(tabs)/mood.tsx` ze
  statystykami/wykresami (ŚWIADOMIE nieportowane w tej rundzie — user prosił o samo
  dodawanie+pamiętnik, nie dashboard).
- `components/ui/LiveSectionRow.tsx` (NOWY) — klikalny wariant `ComingSoonRow`, Daily's
  "Humor" nim zamieniony (status "{emoji} zapisane" / "Zapisz →").

**Świadomie NIE w tej rundzie** (spisane też w ARCHITECTURE.md):
- Przypomnienia rano/wieczorem (sapp ma dwa niezależne harmonogramy notyfikacji) —
  sapp2 nie ma jeszcze prostej, lokalnej warstwy notyfikacji (tylko notifee full-screen
  alert dla Zadań, inny mechanizm/zastosowanie) — osobne zadanie.
- Haptyka — czeka na `utils/haptics.ts` (Finanse Faza 2.6, wspólne dla całej appki).
- Punkty/currency dla roślinki za opis dnia — **roślinka jeszcze nie istnieje**
  (§PUPIL/ROŚLINKA wciąż "pomysł do rozważenia"). Hak udokumentowany w ARCHITECTURE.md
  (wzorzec do portowania gdy roślinka powstanie: sapp's `utils/quests.ts`'s
  `d_mood`/`w_mood`/`mo_mood` + `petStore`'s `claimDaily/claimWeekly/claimMonthly`).
- Statystyki/wykresy/achievementy nastroju (sapp's `app/(tabs)/mood.tsx`) — osobna,
  większa decyzja, nie poproszona w tej rundzie.

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Zakładka Daily → "Humor" wiersz → otwiera modal, siatka 5×5 REALNIE się przeciąga/
  tapnie (to jest TEN element który w sapp dwa razy łapał buga z gestami wewnątrz
  Modala — priorytet #1 do sprawdzenia).
- Zapisanie check-inu (wymaga wybrania nastroju+energii) → zamyka modal, "Humor" na
  Daily pokazuje emoji.
- Zrobienie DRUGIEGO check-inu tego samego dnia → tytuł "Humor 2. raz dziś".
- Przełącznik "Pamiętnik" w headerze → widać dzisiejsze wpisy pod "DZIEŃ · {data}",
  notatka (jeśli wpisana) wyświetla się jako tekst. Tap na wpis → wraca do edycji.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 124/124 zielone (19 nowych),
`npx expo export --platform android` bez błędów.

## Runda poprawek (2026-11-01) — kalendarz miesiąc, Finanse, Dashboard realne zadania

User po testach Finansów/Daily, trzy niezależne poprawki do już zbudowanych rzeczy:

**1. Kalendarz, widok miesiąca → pełnoekranowy popup z chipami**
"Kalendarz w trybie rozłożonym niech też ma takie kafelki jak tygodniowy widok, może
być nawet na cały ekran". Dawny inline widok miesiąca (ciasna siatka 6×7, sama
kropka) zastąpiony `MonthViewModal.tsx` (nowy, pełnoekranowy, wzorzec
WydatkiModal/AddExpenseModal) — te same kolorowe chipy wydarzeń co widok tygodnia
(max 2/komórkę + "+N"), nawigacja miesiącami, tap dnia zamyka popup i otwiera
`DayDetailModal` jak dotąd. `WeekMonthCalendar.tsx` zostaje WYŁĄCZNIE widokiem
tygodnia (inline) + przyciskiem otwierającym ten popup — `expanded`/inline-miesiąc
USUNIĘTE, nie dwa tryby w jednym komponencie.

**2. Finanse (AddExpenseModal) — trzy poprawki naraz**
- **Klawiatura nie zasłania pola** (user: "ogólnie w całej apce uważaj na to") —
  `useKeyboardHeight.ts` (port z sapp, hook mierzący realną wysokość klawiatury)
  zamiast `KeyboardAvoidingView`, który jest niewiarygodny wewnątrz RN's `Modal` na
  Androidzie (osobna natywna hierarchia). Podpięte też w `MoodModal.tsx` (ten sam
  problem, ten sam fix) — **ale NIE jeszcze w `AddTaskCard`/innych miejscach z
  inputami** — to inline karty, nie `Modal`, więc prawdopodobnie nie mają tego
  problemu, ale nie przetestowane bezpośrednio; zgłosić jeśli też zasłania.
- **Parser bliżej prawego kciuka** — nowy pływający przycisk (ClipboardPaste, taki
  sam wzorzec jak FAB) w prawym dolnym rogu modala: jedno tapnięcie czyta schowek i
  od razu parsuje, bez przewijania do pola na górze. Pole paste zostaje jako ścieżka
  zapasowa (tekst wpisany/zdyktowany).
- **Kto płacił + saldo odzwierciedlające konto bankowe** — NOWE pole
  `Expense.payer?: 'me' | 'partner'` (domyślnie "ja" = Olesia nigdy nie jest
  domyślna). Sekcja "Zapłacono: Ja · Karta" w modalu ZWINIĘTA domyślnie (user: "żeby
  to miejsca nie zajmowało, ale żeby dało się zmienić"), tap rozwija wybór
  Ja/Olesia + metody płatności razem. `utils/balance.ts` (nowy): `affectsBalance(e)`
  = `(payer??'me')==='me' && paymentMethod!=='cash'` — gotówka i płatności Olesi
  NIGDY nie ruszają salda (user: "chcę saldo żeby odzwierciedlało ile mam na koncie
  w banku"). `app/(tabs)/finances.tsx`'s kafel Saldo PODPIĘTY realnie
  (`accountBalance(expenses, offset)`), tap na kafel → mały popup "Ustaw aktualne
  saldo" do kalibracji (offset w AsyncStorage, `getBalanceOffset`/`setBalanceOffset`,
  port uproszczony z sapp's `accountBalance.ts` — BEZ osobnego pulu gotówki, user go
  nie prosił, gotówka jest po prostu wyłączona z sumy).

**3. Dashboard — kafel Zadań i "najbliższy termin" podpięte do realnych danych**
User: "zadania które dodaję żeby pokazywały się już realnie na dashboardzie żebym
zobaczył czy działa wszystko". Oba kafle w `app/(tabs)/index.tsx` czytały na sztywno
`MOCK_TASKS`/"2 DNI Projekt Marchewka" — ZASTĄPIONE `useCalendarStore`'owymi
zadaniami: kafel Zadań = do 4 pozycji (z terminem rosnąco, potem bez terminu
najnowsze pierwsze), tag per zadanie (pilne=termin dziś/po terminie, nazwany
skrót=pierwszy tag, dzwonek=ma termin w przyszłości, puste=żadne z tych); kafel
"najbliższy termin" = dni do najbliższego terminu + tytuł tego zadania, "Brak
terminów" gdy żadne zadanie go nie ma.

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Zadania → strzałka/header kalendarza → pełnoekranowy miesiąc z chipami, nawigacja,
  tap dnia otwiera szczegóły.
- Finanse → dodaj wydatek → klawiatura NIE zasłania pola notatki/kwoty przy pisaniu.
- Finanse → pływający przycisk schowka → skopiuj tekst paragonu PRZED otwarciem
  modala, tapnij przycisk, powinno sparsować bez dotykania pola tekstowego.
- Finanse → zwiń/rozwiń "Zapłacono", zmień na Olesia/gotówka, zapisz → saldo na
  ekranie Finanse NIE powinno się zmienić dla tego wydatku (sprawdzić przed/po).
- Finanse → tap na kafel Saldo → wpisać realny stan konta → saldo się kalibruje.
- Dashboard → dodaj zadanie z terminem w Zadaniach → wróć na Dashboard → widoczne w
  kaflu Zadań i/lub jako "najbliższy termin".

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 129/129 zielone (5 nowych —
`balance.test.ts`), `npx expo export --platform android` bez błędów.

## Finanse — Faza 2.3 UKOŃCZONA: edycja produktów + pamięć podpięta (2026-11-01)

User: "dawaj dalej" po rundzie poprawek. Trzeci krok z "Kolejności budowy" —
jednocześnie zamyka śledzony gap z Fazy 2.2 ("Podpowiadanie produktu po nazwie...
PORTOWANE, ale NIE podpięte").

Dodane:
- `src/utils/productCatalog.ts` (nowy) — `buildProductCatalog(expenses, aliases)`
  agreguje katalog produktów Z HISTORII (sapp2 nie ma osobnego store'u "Produkty"),
  grupowanie `productGroupKey`/`productGroupLabel` (1:1 sapp), aliasy zastosowane
  PRZED grupowaniem. `findDuplicateCandidates()` — pary wpisów w paśmie
  `0.45–0.60` (literówka/OCR-szum w PIERWSZYM tokenie → inny `groupKey`, nie
  grupuje się samo). `__tests__/productCatalog.test.ts` — 6 testów (w tym jeden
  wymagający realnych par tekstowych znalezionych empirycznie, żeby faktycznie
  wpadały w pasmo niepewności, nie tylko w teorii).
- `src/components/finances/ProductsModal.tsx` (nowy) — pełnoekranowy katalog,
  karty-wiersze (jak `TaskRow`, nie ciasny centered-modal sapp's
  `app/products.tsx`), szukajka, baner "Możliwe duplikaty (N)" z Połącz/To różne,
  tap na kartę → edycja inline (nazwa → `saveNameAliases`, kategoria jedzenia →
  chipy z `food.ts` → `saveFoodSubcatMemory` dla całej scalonej grupy). Wejście:
  `app/(tabs)/finances.tsx` → "Obszary" → nowy klikalny wiersz "Produkty"
  (`LiveSectionRow`, status = liczba wpisów).
- **`AddExpenseModal.tsx`/`ReceiptItemRow.tsx` — pamięć produktowa PODPIĘTA**
  (dotąd portowana logika, ale nic jej nie wołało):
  - `runParse()`: `canonicalProductName()` naprawia nazwę przez aliasy/marki OD
    RAZU (twarda reguła, nie pytanie), `applyFoodSubcatMemory()` jako fallback
    TYLKO dla pozycji których `receiptParser.ts`'s słownik słów-kluczowych nie
    złapał wcale.
  - `ReceiptItemRow`: na BLUR pola nazwy → `suggestSimilarName()` (pasmo
    niepewności) → "Czy to: {nazwa}?" tap-to-accept, auto-uzupełnia też
    `unitPrice` z `priceFor()` gdy pole było puste (user: "wpisuję nazwę...
    sugeruje... klikam, cena się uzupełnia" — DOSŁOWNIE ten mechanizm).
    `priceAnomaly()` → "Zwykle ~X zł" ostrzeżenie przy rażąco wysokiej cenie.
  - **`handleSave()` teraz REALNIE uczy pamięć** (`saveFoodSubcatMemory`/
    `savePriceMemory` dla finalnych pozycji) — to był kluczowy brakujący krok:
    pamięć była portowana i czytana, ale NIC jej nigdy nie zapisywało, więc
    nigdy by się nic nie nauczyła, niezależnie od tego jak dobre było UI.

**Świadomie NIE w tej rundzie**: `weightFor`/`parseWeightFromName` (pamięć
wagi) — `ReceiptItemRow` nie ma wcale pola na `weightKg` w UI, mniejszy priorytet,
nie było w bezpośredniej prośbie usera. Odrzucone duplikaty w `ProductsModal` NIE
są trwale pamiętane (tylko na czas sesji) — drobna niedoróbka, do rozważenia jeśli
user zgłosi że te same pary wracają zbyt często.

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Finanse → Obszary → "Produkty" → lista się wypełnia po zapisaniu wydatków z
  pozycjami, tap na kartę → zmiana nazwy/kategorii zapisuje się i widać od razu.
- Wklej ten sam paragon (albo bardzo podobny) dwa razy → druga pozycja z tą samą
  nazwą produktu — wpisanie nazwy ręcznie (pozycja dodana przyciskiem "Dodaj
  pozycję") powinno po `onBlur` zaproponować "Czy to: {znana nazwa}?".
  Zaakceptowanie powinno uzupełnić cenę, jeśli pole było puste.
  - Wpisanie bardzo wysokiej ceny dla znanego produktu (np. 10× typowej) →
    ostrzeżenie "Zwykle ~X zł".
- Scalenie dwóch podobnych produktów w "Produkty" (przez baner duplikatów albo
  ręczną zmianę nazwy) → sprawdzić że następny paragon z tym produktem respektuje
  nową, scaloną nazwę.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 135/135 zielone (6 nowych —
`productCatalog.test.ts`), `npx expo export --platform android` bez błędów.

## Runda poprawek 2 (2026-11-01) — 6 zgłoszeń po teście na urządzeniu

1. **Finanse → edycja transakcji** — "Ostatnie transakcje" były statycznym
   `View`em, tap nie robił nic. `AddExpenseModal` dostał nowy opcjonalny prop
   `editingExpense?: Expense | null`: gdy ustawiony, formularz wypełnia się z
   istniejącego wydatku, nagłówek "Edytuj wydatek/przychód" + kosz (usuwa przez
   `deleteExpense`), "Zapisz" → "Zaktualizuj" (woła `updateExpense` zamiast
   `addExpense`). `app/(tabs)/finances.tsx`: wiersz transakcji teraz
   `TouchableOpacity`, tap ustawia `editingExpense` i otwiera TEN SAM modal co
   FAB — zero duplikacji formularza.
2. **Dashboard, kafel Zadań — wiersze się rozciągały** — `TaskListTile`'s
   wiersze miały `flex: 1`, więc z REALNYMI danymi (często <4 zadania, nie
   zawsze równo 4 jak w starym mocku) rozciągały się żeby wypełnić cały kafel —
   2 zadania wyglądały ~2× grubsze niż powinny. Zmienione na STAŁĄ wysokość
   (23.5 — przeliczone 1:1 z komentarza który już był w kodzie przy chipie
   taga, TILE_ROW_HEIGHT=120 minus paddingi/odstępy /4) — teraz zawsze ten sam
   rozmiar wiersza, reszta kafla pod nimi po prostu pusta gdy <4 zadania.
   Usunięty też `adjustsFontSizeToFit` z tytułu zadania (user: "zawsze stały
   tekst, który ewentualnie znika") — tytuł ma teraz STAŁY rozmiar czcionki,
   za długi obcina się wielokropkiem (`numberOfLines={1}`), nie kurczy się.
3. **StatTile — niekonsekwentne rozmiary etykiet w streaku** — `label` miał
   `adjustsFontSizeToFit`, więc KAŻDY kafel skalował czcionkę niezależnie
   względem WŁASNEJ treści — krótkie "WODA" renderowało się wyraźnie większe
   niż długie "ĆWICZENIA" w tym samym rzędzie. Usunięty auto-shrink, fontSize
   zmniejszony na stały `11` (dociągnięty tak żeby "ĆWICZENIA" mieściło się
   bez kurczenia) — teraz wszystkie etykiety tego samego typu renderują się w
   JEDNYM, stałym rozmiarze.
4. **Kalendarz, widok miesiąca — tap dnia wywalał z powrotem do tygodnia** —
   `MonthViewModal`'s `selectDay` zamykał SAM SIEBIE przy wyborze dnia, więc po
   zamknięciu `DayDetailModal` user widział pod spodem WIDOK TYGODNIA (jedyny
   zamontowany). Fix: `MonthViewModal` NIE zamyka się już przy wyborze dnia —
   oba modale (ten + `DayDetailModal`) to niezależne `Modal`-e, mogą być
   widoczne naraz jeden na drugim, więc po zamknięciu szczegółów dnia user
   wraca do MIESIĄCA, tak jak już działało dla tygodnia. Kolory lekko
   poprawione (user: "zbyt szarawiaste") — domyślny kolor chipa wydarzenia bez
   przypisanego koloru zmieniony z płaskiego szarego na `accent.blue`,
   obwódka na komórce "dziś", jaśniejsze etykiety dni tygodnia.
5. **ReceiptItemRow — pole nazwy nie wyglądało jak edytowalne** — BYŁO już
   edytowalnym `TextInput`em, ale bez tła/obwódki wyglądało jak zwykły,
   statyczny tekst (w odróżnieniu od pól liczbowych niżej, które MIAŁY tło) —
   user: "nie mogę edytować... jak kliknę chcę mieć edycję". Dodane to samo
   tło/obwódka co pola liczbowe, teraz wizualnie oczywiste że to pole do
   kliknięcia.
6. **Zaokrąglanie liczb pozycji paragonu** — wagowe produkty (owoce/warzywa)
   czasem dawały długie, zaszumione floaty po przeliczeniu. Dodana funkcja
   `round(n, dp)` w `ReceiptItemRow.tsx`: `quantity` zaokrąglane do 3 miejsc
   (waga w kg), `unitPrice`/`price` do 2 (złotówki) — i przy EDYCJI (w `setNum`)
   i przy WYŚWIETLANIU (defensywnie, na wszelki wypadek gdyby coś długiego
   przeszło inną ścieżką).

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Finanse → tap na transakcję z listy → otwiera się wypełniony formularz,
  zmiana czegokolwiek + "Zaktualizuj" → zmiana widoczna na liście. Kosz w
  nagłówku → usuwa i wraca.
- Dashboard → kafel Zadań z 1-3 realnymi zadaniami → wiersze powinny być
  SMUKŁE (nie grube), reszta kafla pusta/czarna pod nimi.
- Streak (rząd 1 Dashboardu) → WODA/SŁODYCZE/ĆWICZENIA powinny mieć teksty
  tej samej wielkości.
- Zadania → otwórz miesiąc → kliknij dzień → zamknij szczegóły dnia →
  powinieneś wrócić do WIDOKU MIESIĄCA, nie tygodnia.
- Paragon z owocami/warzywami na wagę → cena/ilość powinny mieć max 2-3 miejsca
  po przecinku, nie długi ciąg cyfr.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 135/135 zielone,
`npx expo export --platform android` bez błędów.

## Alerty (test OLED/dźwięk) + Humor (ergonomia kciuka) — 2026-11-01

Po teście na urządzeniu (4 screenshoty) user: Expo MAX i oba warianty notifee
(bez przycisku / Tak-Nie) działają — pełny ekran pokazuje się poprawnie. ALE:
1. "Notifee za 5 min (test OLED)" **nie zadziałał w ogóle** mimo że identyczny
   mechanizm za 5s działa.
2. **Brak dźwięku we WSZYSTKICH wariantach**.
3. Pytanie: appka nie pytała o zgodę na powiadomienia — czy to normalne? TAK,
   `app.json` ma `POST_NOTIFICATIONS` poprawnie zadeklarowane, zgoda była już
   przyznana w którejś z wcześniejszych rund testowych na tym urządzeniu — brak
   ponownego promptu jest oczekiwany, nie błąd.

Dla (1): dodane dwa przyciski diagnostyczne w Ustawienia → Alerty:
"Optymalizacja baterii" i "Dokładne alarmy" (oba przez wbudowane API notifee,
zero nowej zależności) — otwierają systemowe ekrany zgody, które TYLKO user może
zaakceptować (appka nie może tego włączyć sama). Dodatkowo `sendNotifeeAlert`
dla opóźnień ≥60s teraz LOGUJE ostrzeżenie jeśli optymalizacja baterii jest
włączona, zamiast cicho "udawać sukces". To najbardziej prawdopodobna przyczyna:
na Androidzie 12+ dokładny alarm (`allowWhileIdle`) bez wykluczenia z
optymalizacji baterii może zostać cicho zdegradowany/opóźniony przez system,
mimo że `createTriggerNotification` nie rzuca błędem.

Dla (2): kanał `expo-notifications` ('alerts-max' → `alerts-max-v2`) nigdy
wcześniej nie był wersjonowany mimo że kanały są niemutowalne po utworzeniu —
możliwe że stary, sprzed-konfiguracji-dźwięku kanał siedział cicho na
urządzeniu. Kanał notifee (`alerts-fullscreen-v3`) już był bumpowany DWA razy
wcześniej po tym samym objawie i nadal cicho — **to NIE jest naprawione**,
najbardziej prawdopodobna przyczyna to coś po stronie urządzenia (głośność
powiadomień/dzwonka wyciszona w systemie, albo "Dostęp Nie przeszkadzać" nie
przyznany appce ręcznie — `bypassDnd` w kodzie samo tego nie załatwia).

**DO SPRAWDZENIA NA URZĄDZENIU** (zanim kolejna próba w kodzie — już dwa razy
zgadywaliśmy "kanał" bez skutku):
- Głośność POWIADOMIEŃ (nie multimediów) w systemowych ustawieniach dźwięku —
  czy jest > 0.
- Ustawienia → Aplikacje → Sapp2 → Powiadomienia → kanał "Alerty pełnoekranowe
  (test) v3" → czy DŹWIĘK jest tam ręcznie ustawiony na "Brak".
- Ustawienia → Aplikacje → Specjalny dostęp → Nie przeszkadzać → czy Sapp2 ma
  tam zgodę.
- Po "Optymalizacja baterii"/"Dokładne alarmy" z Ustawień → powtórz test OLED
  za 5 min, zablokuj ekran, poczekaj pełne 5 min.

## Humor — siatka nastroju/energii przesunięta niżej (2026-11-01)

User (ironicznie, nawiązując do wcześniejszej prośby "bliżej kciuka" przy
paragonach): *"ja mam być wygodnie wpisywać i ogarniać jak to jest na górze
ekranu wszystko"* — siatka 5×5 (jedyny element wymagający przeciągania kciukiem)
siedziała najwyżej w scrollu "Dodaj", najdalej od naturalnej pozycji kcioba przy
trzymaniu telefonu jedną ręką. Kolejność w `MoodModal.tsx` odwrócona: tagi →
notatka → siatka, siatka teraz tuż nad przyciskiem "Zapisz" (najbliżej kciuka,
ten sam priorytet co FAB wklejania paragonu w Finansach). `MoodEnergyGrid.tsx`
bez zmian, tylko kolejność renderu w rodzicu.

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Humor → "Dodaj" → siatka powinna być NA DOLE (tuż nad "Zapisz"), tagi i
  notatka wyżej — sprawdź czy wygodniej się tym posługiwać jedną ręką.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 135/135 zielone,
`npx expo export --platform android` bez błędów.

## Finanse — Faza 2.4 "Przebudowa ekranu" UKOŃCZONA (2026-11-01)

User: "dawaj" na zaproponowany plan Fazy 2.4. Zrobione:

1. **Ekran Finanse przestał się scrollować** — zgodnie z ustaloną zasadą
   "Dashboard (i teraz Finanse) nigdy nie dostają scrolla" (była to świadomie
   odłożona różnica od tymczasowego szkieletu z Fazy 2.2).
2. **`TransactionsModal.tsx` (nowy)** — pełnoekranowy popup z wyszukiwarką
   (sklep/notatka/tag), pełna lista WSZYSTKICH transakcji. Otwiera się tapem na
   nagłówek "Ostatnie transakcje" (sekcja na ekranie dalej pokazuje tylko 4).
   Tap na wiersz w popupie → edycja (ten sam `AddExpenseModal`), lista pod spodem
   NIE zamyka się (poprawiony wcześniej wzorzec z `MonthViewModal`).
3. **`WydatkiModal.tsx` dostał 3-way segmented tab Stałe/Zmienne/Jedzenie** —
   wcześniej pokazywał TYLKO Jedzenie. Nowe karty `FixedBreakdownCard.tsx`
   (rachunki stałe + odznaka odchylenia gdy nietypowy skok vs. własna historia) i
   `VariableBreakdownCard.tsx` (top 5 zmiennych wydatków miesiąca). Ten sam modal
   otwiera się TERAZ z dwóch miejsc: Dashboard (kafel "#JEDZENIE",
   `initialTab="food"`) i nowy wiersz "Stałe / Zmienne / Jedzenie" w Finansach
   → "Obszary" (`initialTab="fixed"`).
4. **`utils/wydatkiData.ts`/`hooks/useWydatkiData.ts` (nowe)** — jedno miejsce
   liczące dane dla WSZYSTKICH trzech kubłów dla obu ekranów, żeby Dashboard i
   Finanse nie rozjeżdżały się w definicji "ten miesiąc"/"zmiana %". Logika
   bucketowania (`fixedBreakdown`/`fixedDeviations`/`topVariableContributors`)
   istniała w `fixedVariable.ts` od Fazy 2.1 z testami — to pierwsze realne
   podpięcie pod UI.

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Finanse → ekran nie powinien się scrollować (balans + 4 ostatnie transakcje +
  Obszary mieszczą się na ekranie).
- "Ostatnie transakcje" → tap na nagłówek sekcji (nie na wiersz) → pełna lista z
  wyszukiwarką. Tap na wiersz tam → edycja, po zamknięciu wracasz do listy.
- "Obszary" → "Stałe / Zmienne / Jedzenie" → popup z 3 zakładkami, zawartość
  zgadza się z realnie dodanymi wydatkami (rachunki w Stałe, resztę w Zmienne,
  jedzenie w Jedzenie — tak jak w AddExpenseModal przy dodawaniu).
- Dashboard → kafel "#JEDZENIE" → ten sam popup, ale otwiera się na zakładce
  Jedzenie, z resztą dwóch zakładek też dostępnych przez tapnięcie.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 137/137 zielone (2 nowe testy
`wydatkiData.test.ts`), `npx expo export --platform android` bez błędów.

## Finanse — Faza 2.5 "Powiadomienia z banku" UKOŃCZONA (2026-11-01)

User: "dawaj dalej" po Fazie 2.4 → kolejny, ostatni nieruszony krok z planu Finansów
(ARCHITECTURE.md §FINANSE "Kolejność budowy"), świadomie opisany jako "najbardziej
ryzykowny, natywny kawałek, celowo na końcu". Port z sapp (ten sam user, te same
banki: Pekao PeoPay/Pekao24 + PKO BP IKO), ADAPTOWANY do sapp2's modelu bez
kategorii i offline-first zapisu — pełne szczegóły adaptacji w
ARCHITECTURE.md § "Powiadomienia z banku (Faza 2.5)".

Skrót co powstało: natywny `NotificationListenerService`
(`plugins/withBankNotificationListener.js`) → `bankNotificationDrain.ts` (czyta przy
każdym foreground) → `bankIngest.ts`/`utils/bankNotification.ts` (parsuje, dopasowuje
pamięć sprzedawcy) → `bankQueueStore.ts` (kolejka) → `bankAutoProcess.ts`
(auto-zatwierdza zaufanych) → `bankCommit.ts` (zapisuje `Expense`, dedup, uczy
`merchantMemory`). Ręczny przegląd: nowy route `app/bank-review.tsx`. Ustawienia →
Finanse: włącznik, link do "Dostęp do powiadomień" (systemowy ekran), "Dodawaj
automatycznie", "Sprawdź teraz (diagnostyka)", link do przeglądu z licznikiem
oczekujących. Świadomie ODŁOŻONE: integracja z Subskrypcjami/Pracą/wypłatą (te ekrany
jeszcze nie istnieją w sapp2). Historia/cofnięcie/szablony → patrz Faza 2.7 niżej.

**TO JEDYNA funkcja w tej rundzie sesji, której CI/`tsc`/`jest`/`expo export` NIE
mogą realnie zweryfikować** — sprawdzają tylko że kod się kompiluje i że
config-plugin generuje poprawny natywny Kotlin/manifest (zweryfikowane lokalnie przez
`npx expo prebuild` — plik `Sapp2NotificationListener.kt` i wpis `<service>` w
AndroidManifest.xml wygenerowane poprawnie). Czy nasłuch FAKTYCZNIE łapie
powiadomienia na tym konkretnym telefonie/OEM da się sprawdzić tylko na urządzeniu.

**DO PRZETESTOWANIA NA URZĄDZENIU** (w tej kolejności):
1. Ustawienia → Finanse → "Powiadomienia z banku" → włącz.
2. "Dostęp do powiadomień" → otwiera systemowy ekran → znajdź Sapp2 → włącz
   (jednorazowo, bez tego nasłuch nic nie dostanie).
3. Jeśli telefon ma agresywny battery-saver (Samsung/Xiaomi itp.) — to ten sam
   problem co w Alertach (patrz runda "Alerty: diagnostyka baterii/alarmów" wyżej):
   użyj "Optymalizacja baterii" w Alertach, żeby appka nie usypiała nasłuchu.
4. Zapłać czymkolwiek kartą/BLIK-iem (albo poczekaj na przelew) → powinno przyjść
   powiadomienie z Pekao/PKO.
5. "Sprawdź teraz (diagnostyka)" w Ustawieniach → powinno pokazać "Przechwycono N
   powiadomień" + czy coś trafiło do kolejki. Jeśli "nasłuch NIC nie odbiera" —
   krok 2 nie zadziałał albo OEM usypia usługę (krok 3).
6. "Płatności do zatwierdzenia" → karta z kwotą/sklepem/tagami → edytuj tagi →
   Zatwierdź → sprawdź że wydatek pojawił się w "Ostatnie transakcje" na Finanse.
7. Zapłać w TYM SAMYM sklepie jeszcze 4 razy (albo edytuj pamięć ręcznie) — po 5
   czystych akceptacjach sprzedawca powinien przejść na automat (patrz "Zaufanie
   N/5" na karcie, potem "Sklep na automacie" przy kolejnej płatności).
8. Jeśli bank przyśle przelew przychodzący (nie kartowy) — sprawdź że trafia jako
   przychód, nie wydatek, z opcją "To wypłata z pracy".

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 164/164 zielone (27 nowych
testów: `bankNotification`/`bankAmountMatch`/`bankNotificationDedup`/`bankCommit`),
`npx expo export --platform android` bez błędów, `npx expo prebuild --platform
android` generuje poprawny natywny serwis + wpis w manifeście.

**CI zielone (run #71)** — natywny `Sapp2NotificationListener.kt` wygenerowany przez
plugin skompilował się poprawnie w Gradle, APK gotowy.

## Finanse — Faza 2.6 "Wibracje" UKOŃCZONA (2026-11-01)

User: "dawaj dalej" po Fazie 2.5 → ostatni krok z planu Finansów. `utils/haptics.ts`
(port z sapp, uproszczony pod lokalny AsyncStorage-flag zamiast sapp's
`appSettings.ts`) + JEDEN globalny przełącznik w Ustawieniach → Ogólne (nowa sekcja).
Wpięte w Finanse: toggle taga (AddExpenseModal, ReceiptItemRow — checkbox i chipy
`foodSubcat`, bank-review.tsx), zatwierdź (AddExpenseModal zapis, bank-review
akceptacja, kalibracja salda), połącz duplikat (ProductsModal).

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Ustawienia → Ogólne → "Wibracje" → powinno buczeć przy tapie (i WŁ, i WYŁ pokazują
  ten sam ostatni "potwierdzający" bzyk zanim się przełączy).
- Z wibracjami włączonymi: w Finansach — zaznacz/odznacz checkbox pozycji paragonu,
  dodaj/usuń tag, zapisz wydatek, zatwierdź płatność z banku, połącz duplikat w
  Produktach — każde powinno dać krótki, wyczuwalny bzyk.
- Wyłącz wibracje w Ustawieniach → te same akcje powinny być całkowicie ciche.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 164/164 zielone,
`npx expo export --platform android` bez błędów.

## Poprawki po teście na urządzeniu (2026-11-01, runda 3)

User po kolejnym teście: "1. Nie dodałeś kalendarza jak klikam w transakcjach, 2. W
alarmach jest problem że otwiera się czasami ekran 2 razy, i nadal nie ma dźwięku
zaraz przetestuję jeszcze na oled".

1. **Kalendarz w edycji transakcji** — `AddExpenseModal.tsx`'s pole "Data" miało
   tylko "Dziś"/"Wczoraj" + statyczną odznakę, bez sposobu wybrania dowolnego dnia.
   Dodany `@react-native-community/datetimepicker` (nowa natywna zależność),
   odznaka daty jest teraz tappable i otwiera systemowy picker Androida.
2. **Alarm otwierał się czasem dwa razy** — `useNotifeeAlertLaunch.ts` używał
   `router.push` zamiast `router.replace`. `sendNotifeeAlert`'s test z
   `includeInstant=true` wysyła DWA powiadomienia na jeden tap (natychmiastowe +
   opóźnione), każde z tym samym `data.route` — oba osobno potrafiły odpalić
   nawigację i nałożyć się na stosie. `replace` naprawia to (szczyt stosu się
   podmienia, nie dubluje).
3. **Dźwięk w alertach — wciąż bez zmian w kodzie** (user sam to zaznaczył, idzie
   testować OLED dalej) — jak opisane w poprzedniej rundzie, to prawdopodobnie coś
   po stronie urządzenia (głośność powiadomień/dostęp "Nie przeszkadzać"), nie
   kolejny blind-guess w kodzie dopóki nie ma nowego sygnału z urządzenia.

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Finanse → tap na transakcję → pole "Data" → tap na odznakę z datą → powinien
  otworzyć się systemowy kalendarz, wybór dowolnego dnia działa.
- Alerty → uruchom dowolny test notifee → alarm powinien otworzyć się RAZ, nie
  dwa razy nałożone na siebie.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 164/164 zielone,
`npx expo export --platform android` bez błędów, `npx expo prebuild --platform
android` generuje poprawny projekt z nowym datetimepicker-pluginem.

## Ustawienia — stopniowany układ + toggle/odznaka zgody (2026-11-01)

User zrzutem ekranu sekcji Finanse: "nie rozróżniam nazwy kategorii od
podkategorii, oraz jak coś jest pozwoleniem żeby miało symbol albo było jakoś
oznaczone że to zgoda albo miało toggle jak w ustawieniach telefonów".

Przeprojektowany `app/settings.tsx` (pełne szczegóły w ARCHITECTURE.md §Ogólne
"Ustawienia — przeprojektowany wygląd wierszy"):
- Prawdziwe przełączniki (`Switch` z react-native, wygląd 1:1 jak w systemowych
  Ustawieniach) dla: Wibracje, Powiadomienia z banku, Dodawaj automatycznie.
- Odznaka "Zgoda" + ikona tarczy przy wierszach prowadzących do ekranu
  systemowego (Dostęp do powiadomień, Optymalizacja baterii, Dokładne alarmy) —
  appka nie potrafi sprawdzić prawdziwego stanu tych uprawnień bez nowego
  natywnego modułu, więc to oznaczenie, nie udawany toggle.
- Wiersze zależne od innego ustawienia (4 pozycje pod "Powiadomienia z banku")
  są teraz wcięte i mniejsze — widać że są "pod" rodzicem, nie na tym samym
  poziomie.
- Podtytuły (`description`) WRESZCIE są widoczne pod każdą etykietą — wcześniej
  istniały tylko do wyszukiwania, nigdy się nie renderowały, co był większy
  powód "nie widzę różnicy między wierszami" niż sam brak wcięcia.

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Ustawienia → Finanse → "Powiadomienia z banku" powinno wyglądać jak
  prawdziwy przełącznik (suwak), nie przycisk. Po włączeniu pod spodem
  pojawiają się 4 mniejsze, wcięte wiersze.
- "Dostęp do powiadomień" / Alerty → "Optymalizacja baterii"/"Dokładne alarmy"
  powinny mieć małą niebieską odznakę "Zgoda" przy nazwie.
- Pod każdą nazwą ustawienia powinien być widoczny krótki opis/stan (np.
  "łap płatności kartą/przelewy z Pekao i PKO automatycznie").

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 164/164 zielone,
`npx expo export --platform android` bez błędów.

## Dashboard — widget #JEDZENIE podpięty do realnych danych (2026-11-01)

User: *"czemu na dashboardzie nie ma widgetu ostatniego tego na dole z wydatkami
jedzenie (tylko miał być bez scrolla - czyli skrócona jego wersja jakby - pełna po
kliknięciu)"* — kafle (StatTile "DZIENNIE #JEDZENIE" + `FoodBarsTile` +
`WydatkiModal`) były fizycznie na ekranie dokładnie w tym bez-scrolla/popup-po-
kliknięciu wzorcu, jakiego user pyta — ale renderowały `MOCK_FOOD_*` z 2026-10-30,
więc nigdy nie zmieniały się mimo realnie dodawanych paragonów. To czytało się jako
"nie ma go".

Nowy `src/utils/foodStats.ts` (`foodByMonth`, `foodDailyAverageThisMonth`,
`foodByWeekOfMonth`, `foodByCategory`) — wszystko na `fvSplitOf` z
`fixedVariable.ts`, patrz ARCHITECTURE.md §DASHBOARD. `app/(tabs)/index.tsx` rząd 4
teraz czyta `useExpensesStore` zamiast stałych `MOCK_FOOD_COLUMNS`/
`MOCK_FOOD_WEEKS`/`MOCK_FOOD_CATEGORIES` (usunięte całkiem).

Przy tej samej okazji drobny fix bezpieczeństwa w `FoodBarsTile.tsx`/
`FoodBreakdownCard.tsx`: `Math.max(1, ...)` floor na dzielnikach wysokości/
szerokości słupków — z mockiem (zawsze >0) nigdy się to nie ujawniało, ale realne
dane (nowy user/miesiąc bez paragonów = same zera) dawały `NaN%` na wysokości
słupka bez tego floora.

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Dashboard, rząd 4 → "DZIENNIE #JEDZENIE" powinno pokazywać realną dzienną
  średnią (0,0 jeśli brak paragonów tego miesiąca, nie crashować).
- `FoodBarsTile` ("#JedzeniePerMiesiąc") → 5 kolumn: "~ŚR" (średnia) + 4 ostatnie
  miesiące, ostatni (bieżący) jaśniejszy (`kind:'highlight'`).
- Tap na kafel → `WydatkiModal` → tytuł miesiąca/suma/% zmiany vs poprzedni
  miesiąc, 5 słupków T1-T5, lista kategorii (`foodSubcat`) z kwotami — wszystko
  realne, zgodne z faktycznie dodanymi paragonami.
- Dodaj nowy wydatek z jedzeniem → wartości na Dashboardzie/w popupie powinny się
  zmienić po zapisaniu (bez potrzeby przeładowania appki — `useExpensesStore` jest
  reaktywny).

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 135/135 zielone,
`npx expo export --platform android` bez błędów.

## Finanse — Faza 2.7 "Historia, cofnięcie, szablony" UKOŃCZONA (2026-11-01)

User po Fazie 2.5/2.6, dwuczęściowe zgłoszenie: *"1. Okej ale mam nadzieję ze
zrobiles w zatwierdzeniu historie żebym mógł cofnąć albo stworzyć szablon z
wylapanych nie? 2. Jak kilkam w jedzenie nie mam tam robite na taki na popupie jak
w sap na dahsbordzie"*. Pełne szczegóły w ARCHITECTURE.md §FINANSE "Historia,
cofnięcie, szablony (Faza 2.7)" i §DASHBOARD "Drill-down kategorii jedzenia".

**Część 1 — historia/cofnij/szablon** (bank-review.tsx, nowy `app/bank-history.tsx`):
- `bankQueueStore.ts`'s `history` istniał od Fazy 2.5, ale nigdy nie był wyświetlany
  i nie niósł `expenseId`/`matched` — teraz dopisywane PO commicie, napędzają "Cofnij".
- "Cofnij" (`bankCommit.ts`'s `undoBankHistoryEntry`) — nowy wydatek → usuwa go
  całkiem; scalony z istniejącym → tylko odpina `bankMatched`, nie usuwa.
- "Stwórz szablon z tego" — NIE drugi mechanizm dopasowywania (sapp's
  `bankRulesStore` zostaje nieportowany) — fast-track `merchantMemory`
  (`saveMerchant`+`setMerchantAuto` od razu, pomija `AUTO_THRESHOLD`). Przycisk w
  `bank-review.tsx` (karta, gdy sprzedawca jeszcze nie `auto`) i w nowym
  `app/bank-history.tsx` (per wpis, też na już-zaksięgowanych — czyli dokładnie
  "z wyłapanych").
- Wejście: Ustawienia → Finanse → "Historia i szablony" (`tier:'sub'`), + ikona w
  nagłówku `bank-review.tsx`.

**Część 2 — drill-down #JEDZENIE** (`FoodBreakdownCard.tsx`, nowy
`FoodCategoryItemsModal.tsx`): wiersze kategorii w popupie "Wydatki" → zakładka
Jedzenie miały strzałkę ">" od szkieletu (2026-10-30), ale były dekoracją, bo dane
wtedy były mockiem. Teraz realne (Faza 2.4), więc stuknięcie w kategorię (np.
"Pieczywo") otwiera popup z konkretnymi pozycjami paragonów złożonymi na nią w
danym miesiącu — drugi modal STACKUJĄCY SIĘ na `WydatkiModal`, nie zamykający go.

**DO PRZETESTOWANIA NA URZĄDZENIU**:
1. Zaakceptuj płatność z banku w "Płatności do zatwierdzenia" → otwórz "Historia i
   szablony" (Ustawienia → Finanse, albo ikona w nagłówku przeglądu) → wpis powinien
   się tam pojawić z tagami jakie faktycznie ustawiłeś (nie podpowiedzią).
2. "Cofnij" na tym wpisie → wydatek powinien zniknąć z Finansów/"Ostatnie
   transakcje", wpis w historii zostaje (wyszarzony, "cofnięte"), bez "Cofnij" drugi
   raz.
3. "Cofnij" na wpisie który był SCALONY z już istniejącym wydatkiem (dodanym
   ręcznie wcześniej, ta sama kwota/dzień/sklep) → ten wydatek powinien ZOSTAĆ (nie
   zniknąć), tylko traci oznaczenie "złapane z banku".
4. "Stwórz szablon z tego" (w przeglądzie LUB w historii) → sprzedawca powinien od
   razu pokazać "Sklep na automacie" przy następnej płatności, bez czekania na 5
   akceptacji.
5. Dashboard (albo Finanse) → kafelek #JEDZENIE → popup "Wydatki" → zakładka
   Jedzenie → stuknij w kategorię z pozycjami (np. "Pieczywo") → powinna otworzyć
   się lista konkretnych produktów/kwot/dat złożonych na tę kategorię w tym miesiącu,
   suma na górze zgodna z kwotą na liście kategorii pod spodem.
6. "Wyczyść" w nagłówku Historii → czyści log (bez dialogu potwierdzenia, appka tego
   nigdzie nie robi) — nie dotyka już zaksięgowanych wydatków, tylko log.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 170/170 zielone (6 nowych
testów: `expenseId`/`undoBankHistoryEntry` w `bankCommit.test.ts`, `items` w
`wydatkiData.test.ts`), `npx expo export --platform android` bez błędów (w tym
nowy route `app/bank-history.tsx`).

## Redesign rdzenia UI — Faza 3.1 "Fundament" UKOŃCZONA (2026-11-01)

User podesłał pełny spec HTML (`design/app-design.html`, skopiowany do repo z
uploadu) i napisał: *"UZNAJ TEN DESIGN JAKO ABSOLUTNY CORE NASZEJ APK SAPP2 zacznij
przebudowe"*. Pełny opis zakresu/decyzji w ARCHITECTURE.md §"REDESIGN RDZENIA UI
(Faza 3)" — tu tylko skrót + checklist.

**Zakres tej rundy = fundament, NIE ekrany.** Żaden ekran się jeszcze wizualnie nie
zmienił — to nowe, nieużywane jeszcze tokeny/fonty/komponenty/bottom-sheet, gotowe
pod kolejne fazy (3.2 Dashboard, potem Nav/Daily/Finanse/Zadania/Ustawienia).

Co powstało: `@gorhom/bottom-sheet`+`expo-blur` (nowe zależności, zero nowych
wpisów w `app.json` plugins), `GestureHandlerRootView`+`BottomSheetModalProvider`
w `app/_layout.tsx`, tokeny wyrównane do spec w `colors.ts`/`theme/index.ts`, fonty
600/800 dodane, 9 nowych komponentów w `src/components/design/` (Tile/StatTile/Row/
Tag/PricePill/Segmented/ChipRow/StackBar/Bars) + `AppBottomSheet` (ten sam kontrakt
`visible`/`onClose`/`children` co istniejące modale — migracja = zamiana wrappera).

**Dwie decyzje od usera, OD RAZU po Fazie 3.1** (patrz ARCHITECTURE.md):
1. Zakładka **Pupil** → "usuwamy pupila zupełnie go nie będzie zakładka odpada" —
   USUNIĘTA tego samego dnia (`app/(tabs)/pupil.tsx` + `PlaceholderScreen.tsx`
   skasowane, `TabBar.tsx`/`_layout.tsx` zejście na 4 korzenie). Patrz niżej.
2. Metryki zdrowia — "odłóż na osobną fazę (polecam)", potwierdzone. Kafle
   dostaną `ComingSoonRow`-placeholder przy Fazie 3.2, nie fałszywe dane.

## Pupil usunięty całkowicie (2026-11-01)

Natychmiastowa realizacja decyzji #1 wyżej. Usunięte: `app/(tabs)/pupil.tsx` (route),
`src/components/ui/PlaceholderScreen.tsx` (jedyny konsument, teraz osierocony).
Zmienione: `TabBar.tsx`'s `TABS` (4 wpisy, bez `pupil`/`PawPrint`), `app/(tabs)/
_layout.tsx`'s `ROUTES` (bez wpisu `pupil`), drobne odświeżenie nieaktualnych
komentarzy wzmiankujących Pupila w `daily.tsx`/`colors.ts`/ARCHITECTURE.md.
NIE dotknięte (świadomie, osobna decyzja na przyszłość jeśli w ogóle potrzebna):
hooki na "przyszłą roślinkę/Pupila" głębiej w ekranie Ćwiczeń (punkty za
ukończone treningi — nieużywana, ale niezepsuta infrastruktura, patrz
ARCHITECTURE.md §ĆWICZENIA).

**DO PRZETESTOWANIA NA URZĄDZENIU**: navbar ma teraz 4 ikony (Dashboard/Daily/
Finanse/Zadania) + Ustawienia osobno, bez Pupila — sprawdź że nic nie próbuje
nawigować na `/pupil` (powinno dawać 404 expo-router, nie crash) i że pasek wygląda
OK z czterema ikonami (mogą się trochę poszerzyć/wycentrować inaczej niż z pięcioma).

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 170/170 zielone, `npx expo
export --platform android` bez błędów.

**DO PRZETESTOWANIA NA URZĄDZENIU**: nic wizualnie widocznego jeszcze (fundament
bez ekranów) — ale warto zweryfikować, że appka w ogóle startuje i działa normalnie
po dodaniu `GestureHandlerRootView`/`BottomSheetModalProvider` (nawigacja między
zakładkami, otwieranie istniejących modali/alertów typu `alert-test`) — te dwa
providery owijają CAŁĄ appkę, więc regresja tutaj uderzyłaby wszędzie, nie w jeden
ekran.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 170/170 zielone (bez zmian —
nowa warstwa to czyste UI-komponenty, nic do testu jednostkowego na tym etapie),
`npx expo export --platform android` bez błędów, `npx expo prebuild --platform
android` generuje poprawny natywny projekt z nowymi zależnościami.

## Redesign rdzenia UI — Faza 3.2 "Dashboard" UKOŃCZONA (2026-11-01)

User: "dawaj" po Fazie 3.1 (fundament) + decyzjach o Pupilu/Health Connect.
Dashboard przebudowany na nowy system komponentów (`Tile`/`StatTile`/`Row`/
`PricePill`/`Bars`/`FitList`), układ 1:1 z `design/app-design.html`'s `#dash`.
Pełny opis co realne/co stub w ARCHITECTURE.md §DASHBOARD — skrót: Woda/Słodycze/
Trening/Sen = stub "Wkrótce" (brak store'a nawyków/Health Connect, uczciwie
nieinteraktywne); hot-event-tile/Ciekawostka/Jedzenie/#JedzeniePerMiesiąc/Ostatnie
transakcje/Bezpieczne wydatki (uproszczone, bez rachunków cyklicznych)/Najbliższe
48h = REALNE dane z istniejących store'ów (kalendarz, wydatki, saldo).

Stare komponenty Dashboardu USUNIĘTE (po przełączeniu nic ich już nie
importowało): `src/components/dashboard/{StatTile,FactTile,SleepTile,
TaskListTile,FoodBarsTile,PatternTileBackground,tilePosition}.*`. Nowy
`src/components/design/FitList.tsx` — generyczny "lista pokazuje tyle ile się
zmieści" (`onLayout`→`Math.floor`→`slice`, CLAUDE.md regl #1), użyty w "Ostatnie
transakcje"/"Najbliższe 48h" zamiast sztywnego "pierwsze 4".

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Dashboard musi się WCIĄŻ NIE scrollować, na różnych wysokościach ekranu/z
  włączonymi dużymi czcionkami systemowymi (to jest pierwszy prawdziwy test
  `FitList` na prawdziwym urządzeniu — w symulacji/eksporcie liczy się tylko że
  się kompiluje, nie że dociąga poprawną liczbę wierszy).
- "Ostatnie transakcje"/"Najbliższe 48h" — powinny pokazać TYLE wierszy ile się
  zmieści w danym rzędzie, bez ucinania w połowie wiersza i bez nadmiarowego
  odstępu pod listą.
- Hot-event-tile — jeśli masz dziś/wkrótce wydarzenie w kalendarzu (lokalnym lub
  Google), powinno się pojawić z odwróconymi kolorami + pulsującą kropką gdy
  zaczyna się w ciągu 90 min, inaczej neutralny kafel z godziną startu. Brak
  wydarzeń → "BRAK WYDARZENIA", nie crash.
- Ciekawostka — tap cyklicznie zmienia tekst (4 fakty w kółko), ta sama
  ciekawostka przy ponownym wejściu na Dashboard tego samego dnia.
- Bezpieczne wydatki — liczba powinna być saldo/dni-do-końca-miesiąca (bez
  rachunków, bo ich jeszcze nie ma), pasek czerwony gdy dzisiejsze wydatki
  przekroczą ten limit.
- Jedzenie PLN/dzień, #JedzeniePerMiesiąc, tap→`WydatkiModal` — bez zmian
  funkcjonalnych względem wcześniejszych rund, tylko nowy wygląd.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 170/170 zielone, `npx expo
export --platform android` bez błędów.

## Redesign rdzenia UI — Faza 3.3 "Daily" UKOŃCZONA (2026-11-01)

User: "dawaj skończ wszystko" po Fazie 3.2. Daily przebudowany na nowy grid
(był jedynym `ScrollView`-owym głównym ekranem w appce — teraz nieprzewijalny jak
reszta). Sen/Kroki/Tętno/Waga/Woda/Ćwiczenia = uczciwy stub "Wkrótce"
(nieinteraktywne, Health Connect i store treningów nie istnieją). Nastrój =
jedyna realna sekcja.

**`MoodEnergyGrid.tsx` → `src/components/design/MoodPad.tsx`** — ta sama,
battle-tested na urządzeniu mechanika `Gesture.Pan()`, nowy wygląd (zero emoji —
reguła #5 ze spec, zero widocznych linii siatki, `mini`/`big` warianty). Użyty w
`MoodModal.tsx` (kontener wciąż `Modal`, nie bottom-sheet — to osobna faza) i w
Daily's kaflu "Nastrój" (`mini`, czysto wizualny podgląd ostatniego wpisu).
Emoji usunięte też z widoku "Pamiętnik" w `MoodModal.tsx` (kolorowa kropka +
tekst zamiast `MOOD_EMOJIS`/`ENERGY_EMOJIS`).

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Daily nie powinien się scrollować, 6 kafli (Sen/Kroki/Tętno/Waga/Woda/
  Ćwiczenia) jako uczciwe "Wkrótce", nieinteraktywne.
- Kafel "Nastrój" → mini-pad pokazuje ostatni dzisiejszy wpis (albo pustą kropkę
  gdy brak), tap na CAŁY kafel otwiera check-in.
- W check-inie: przeciąganie/tapanie w nowym `MoodPad` (`big`) powinno działać
  TAK SAMO jak stara siatka na urządzeniu (sama mechanika, tylko bez linii/emoji)
  — to jedyny realny test tego czy `Gesture.Pan()` przeniesiony bez regresji.
  Zapisz check-in → sprawdź że ląduje poprawnie w "Pamiętniku" (bez emoji, z
  kolorową kropką).

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 170/170 zielone, `npx expo
export --platform android` bez błędów.

## Redesign rdzenia UI — Faza 3.4 "Finanse" UKOŃCZONA (2026-11-01)

User: "dawaj skończ wszystko". Główny ekran Finansów (NIE popupy, patrz niżej)
na nowym gridzie: Saldo (+realne miesięczne wpływy/wydatki) → Podział (`StackBar`
Stałe/Jedzenie/Zmienne) → Jedzenie · kategorie (`StackBar`, link "Produkty" w
nagłówku) → Praca+Najbliższa opłata (stub, store "bills" nie istnieje) → Ostatnie
transakcje (flex, `FitList`, 2-liniowe wiersze). Dane bez zmian, czysto wizualny
przebudowanie.

**Popupy ŚWIADOMIE bez zmian** (AddExpenseModal/ProductsModal/TransactionsModal/
WydatkiModal/balance-edit) — wciąż `Modal`, nie `AppBottomSheet`. To osobna,
jeszcze nieumówiona faza (5 różnych, złożonych modali, zbyt duże ryzyko robić w
tej samej rundzie).

`ComingSoonRow`/`LiveSectionRow` USUNIĘTE z repo (po przebudowie Finansów nic ich
już nie importowało — Daily zrzucił je w Fazie 3.3, Finanse były ostatnim
konsumentem).

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Saldo — tap wciąż otwiera kalibrację (bez zmian funkcjonalnych), liczba +
  miesięczne wpływy/wydatki pod nią powinny być realne.
- Podział/Jedzenie-kategorie — tap na pasek otwiera `WydatkiModal` (bez zmian),
  pasek proporcji powinien wizualnie odpowiadać liczbom w legendzie.
- "Produkty" — mały link w nagłówku kafla Jedzenie-kategorie, powinien wciąż
  otwierać `ProductsModal`.
- Ostatnie transakcje — `FitList` dociąga tyle wierszy ile się zmieści (ten sam
  test jak w Fazie 3.2 na Dashboardzie), tap na wiersz wciąż otwiera edycję.
- FAB "+" i kalibracja salda (inline modal) — bez zmian, powinny działać jak
  wcześniej.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 170/170 zielone, `npx expo
export --platform android` bez błędów.

## Redesign rdzenia UI — Faza 3.5 "Zadania" UKOŃCZONA (2026-11-01)

User: "dawaj skończ wszystko". Zadania przebudowane na nowy grid (był kolejnym,
po Daily, głównym ekranem ze scrollem — teraz nieprzewijalny). WeekStrip →
agenda wybranego dnia (glance max 3, tap→pełny popup) → lista zadań (JEDEN
segment naraz, `Segmented` Teraz/Terminowe/Bez terminu + przycisk "+" inline
przy segmencie, zamiast floating FAB).

`WeekMonthCalendar.tsx`/`TaskRow.tsx`/`DayDetailModal.tsx` bez zmian (już
matchowały spec). `AddTaskCard.tsx` teraz w `Modal` (wzorzec balance-edit z
Finansów) zamiast inline w scrollu.

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- Zadania nie powinny się scrollować.
- Tap na dzień w WeekStrip → zmienia agendę (rząd 2) ORAZ otwiera pełny popup
  dnia (bez zmian funkcjonalnych).
- Segmented (Teraz/Terminowe/Bez terminu) → przełącza listę w rzędzie 3,
  liczniki przy etykietach powinny być realne.
- "+" przy segmencie → otwiera formularz dodawania w modalu (wcześniej:
  inline w scrollu) — dodanie zadania powinno działać identycznie jak
  wcześniej, tylko w innym kontenerze.
- `FitList` na liście zadań — dociąga tyle wierszy ile się zmieści (ten sam
  test jak Dashboard/Finanse).

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 170/170 zielone, `npx expo
export --platform android` bez błędów.

## Redesign rdzenia UI — Faza 3.6 "Fix kafli + pierwszy bottom-sheet" UKOŃCZONA (2026-11-02)

User, po zrzucie ekranu Daily: "wgle sie nie postarałeś miałeś zrobic 1 do 1
jak tam, ze animacje jak blur wylatuje, wyglądało 1do1 jak tam i wgle" — dwie
różne rzeczy, obie zaadresowane:

**1. Realny bug kafli, nie tylko estetyka.** Kafel "Nastrój" na Daily renderował
się jako wąski, wyśrodkowany pasek, nie pełna szerokość rzędu, jak na zrzucie.
Przyczyna w `Tile.tsx` (dwa nałożone błędy, szczegóły w komentarzu w pliku):
`style` z `flex`/`width` trafiał tylko na wewnętrzny `Animated.View`, nigdy na
`Pressable` (faktyczne dziecko rzędu) — a naiwna pierwsza poprawka dokładała
tam CAŁE `style`, co przez `alignItems:'center'` (myślane do ułożenia treści
WEWNĄTRZ kafla) wyłączało domyślne rozciąganie. Złapane dopiero zmierzonym
`getBoundingClientRect()` w izolowanym `react-native-web` renderze — sam
screenshot wyglądał identycznie dla zepsutej i naprawionej wersji i za
pierwszym podejściem zmylił. Fix w jednym miejscu (`Tile.tsx`) naprawia KAŻDY
interaktywny kafel na wszystkich 4 przebudowanych ekranach (Dashboard/Daily/
Finanse/Zadania) naraz.

**2. Brakująca fidelity bottom-sheet/blur.** `AppBottomSheet.tsx` istniał od
Fazy 3.1, ale żaden popup go jeszcze nie używał — stąd brak "animacji jak blur
wylatuje" z mockupu. `MoodModal.tsx` (jedyny popup na Daily, dokładnie to co
user miał na ekranie) jako pierwszy realny migrant z pełnoekranowego `Modal`.
Przy okazji `AppBottomSheet` dostał `header`/`footer`/`scrollable` propsy
(potrzebne, bo MoodModal ma stały nagłówek z przełącznikiem widoku "Dodaj"/
"Pamiętnik" + przypięty przycisk "Zapisz", nie goły blob treści) —
`header` renderuje się NAD scrollem, `footer` przez gorhom's `BottomSheetFooter`
(zawsze przypięty do dołu, odpychany przez klawiaturę). `TextInput`y w
MoodModalu zamienione na `BottomSheetTextInput`. Stary `GestureHandlerRootView`
+RNGH-`ScrollView` rytuał w MoodModalu ODPADŁ — potrzebny był TYLKO bo `Modal`
portuje się poza jedyny root w `app/_layout.tsx`; `AppBottomSheet` renderuje się
WEWNĄTRZ tego roota.

Pozostałe popupy (AddExpenseModal/ProductsModal/TransactionsModal/WydatkiModal,
balance-edit, DayDetailModal, AddTaskCard-composer) ŚWIADOMIE wciąż `Modal` —
ten jeden ekran był najbardziej bezpośrednio wskazany przez usera (to literalnie
to, na co patrzył na zrzucie), reszta to dalszy ciąg tej samej, osobnej fazy.

**DO PRZETESTOWANIA NA URZĄDZENIU — to jest najważniejsze do zweryfikowania
po tej rundzie:**
- Kafel "Nastrój" na Daily powinien wypełniać CAŁĄ szerokość rzędu, nie być
  wąskim wyśrodkowanym paskiem — to jest DOKŁADNIE bug ze zrzutu ekranu usera.
- Wszystkie inne kafle z `onPress` (Dashboard/Finanse/Zadania) też powinny
  wypełniać swoją kolumnę/rząd poprawnie — jeśli gdzieś jeszcze widać wąski/
  wyśrodkowany kafel, to NOWY, nie ten sam bug (ten jest naprawiony w jednym
  miejscu dla wszystkich).
- Tap na kafel "Nastrój" → powinien wysunąć się bottom sheet OD DOŁU (nie
  pełnoekranowy slide), z rozmytym (blur) tłem za nim — to jest DOKŁADNIE
  "animacja jak blur wylatuje" z prośby usera.
- W sheecie: nagłówek (tytuł + ikony przełącznika/zamknięcia) powinien zostać
  NIEruchomy u góry, treść (tagi/notatka/siatka nastroju ALBO pamiętnik) się
  przewija, przycisk "Zapisz" zostaje przypięty u dołu.
- Otwarcie klawiatury (pole "+ własny" tag / notatka) NIE powinno zasłaniać
  pola — sheet powinien się odpowiednio podnieść/dociskać.
- Zamknięcie: tap w tło (blur) ALBO X ALBO zapisanie — sheet powinien się
  schować z powrotem W DÓŁ z blurem zanikającym, nie "mignąć" czy zutnąć się.
- Przeciąganie siatki nastroju (`MoodPad big`) w środku sheeta — gest NIE
  powinien przypadkowo przeciągać/zamykać całego sheeta (to był realny bug na
  urządzeniu w sapp przy złej konfiguracji gestów, stąd świadomy test).

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 170/170 zielone, `npx expo
export --platform android` bez błędów. Rzeczywisty render na urządzeniu/
emulatorze (gesty przeciągania w sheecie, keyboard-avoidance) NIE był możliwy
w tym środowisku (brak Androida) — lista wyżej to co user powinien sprawdzić
jako pierwsze.

## Redesign rdzenia UI — Faza 3.7 "Ustawienia — styl 1:1" UKOŃCZONA (2026-11-02)

User: "miało być 1do1 wiec wsl dalej edycje zeby wszystko miało ten sam styl
nawet ustawienia". Przy tej okazji ponowna, dokładniejsza lektura `design/
app-design.html`'s `#set` pokazała, że wcześniejszy opis w ARCHITECTURE.md
("5 kafli-kategorii, tap wchodzi w pełną listę") był NIEŚCISŁY — spec wcale
nie ma drugiego poziomu, sekcje (`.tile.static`) mają wiersze `.set` wprost w
środku, zawsze widoczne. Naprawione w `app/settings.tsx`:

1. **Drill-down USUNIĘTY.** `activeSectionId`, cały "kategoria-kafel → tap →
   osobny widok" stan/branch/style (`categoryRow`/`categoryIcon`/
   `categoryTitle`/`categorySubtitle`) zniknęły. Sekcje renderują się teraz
   WSZYSTKIE naraz, stacked, każda jako podpis `.cap` (ten sam styl co podpisy
   kafli Daily/Zadania) + karta z wierszami wprost pod spodem.
2. **Nowy `Toggle`** (`src/components/design/Toggle.tsx`) — zastąpił natywny
   `Switch`, który kolorował stan "włączone" ZIELENIĄ (`colors.accent.green`),
   co łamało własną, wcześniej ustaloną zasadę appki "kolor TYLKO jako
   funkcjonalny akcent, nie semantyka stanu". `Toggle` matchuje spec's `.tog`
   1:1 — monochromatyczny, jasny tor + czarna kropka (włączone), ciemny tor +
   wygaszona kropka (wyłączone), animowane przesunięcie.
3. **Tokeny**: `radius.lg`(16)→`radius.tile`(18) na kartach sekcji i polu
   szukania — dokładny token z resztą przebudowanego systemu, nie "podobny".
4. **Nagłówek**: rozmiar/waga/kolor wyrównane do `.h1` ze spec (20px/
   Inter_900Black/`text.bright`), jak inne ekrany — wyśrodkowanie + strzałka
   wstecz ZOSTAJĄ (to pushowany ekran, nie tab, nawigacja ≠ styl).

**Co ZOSTAŁO bez zmian, świadomie** (patrz pełne uzasadnienie w
ARCHITECTURE.md §"REDESIGN RDZENIA UI" → "Ustawienia"): scroll + pole
szukania (realna treść jest wiele razy większa niż spec's 12-wierszowe demo,
nieprzewijalny `overflow:hidden` by ją OBCIĄŁ, nie pomieścił), odznaki
ikon/"Zgoda"/opisy-podtytuły pod etykietami (realna, celowo dodana wcześniej
w tej sesji wartość, nie niedopasowanie stylu).

**DO PRZETESTOWANIA NA URZĄDZENIU**:
- (NIEAKTUALNE od 2026-11-11 — Ustawienia są znów zwiniętymi kategoriami,
  patrz "Ustawienia: zwinięte kategorie" na końcu pliku.) Ustawienia po otwarciu powinny pokazywać WSZYSTKIE sekcje naraz (Konto/
  Ogólne/Info/Diagnostyka/Alerty/Finanse), bez tapowania w kafel-kategorię —
  jeśli widać listę "kategorii ze strzałką", to regresja.
- Przełączniki (Wibracje w Ogólne, Powiadomienia z banku + Dodawaj
  automatycznie w Finanse) — nowy `Toggle` powinien wizualnie ślizgać się
  (nie migać) i wyglądać jak jasny/ciemny monochromatyczny suwak, NIE zielony
  natywny switch.
- Szukanie wciąż powinno działać (wpisanie tekstu → płaska lista trafień ze
  WSZYSTKICH sekcji, nie tylko jednej).
- Przycisk "wstecz" (strzałka w headerze ORAZ sprzętowy/gestowy na Androidzie)
  — w trakcie szukania czyści pole, poza szukaniem wraca do Dashboardu (bez
  zmian funkcjonalnych, uproszczona tylko wewnętrzna logika).
- Log testów (Konto/Diagnostyka/Alerty) powinien się pojawiać na dole PO
  pierwszym odpaleniu jakiegoś testu, nie na stałe jako pusty placeholder.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 170/170 zielone, `npx expo
export --platform android` bez błędów. Rzeczywisty render/dotyk na urządzeniu
NIE był możliwy w tym środowisku (brak Androida).

## Redesign rdzenia UI — Faza 3.8 "Wszystkie pozostałe popupy → bottom-sheet" UKOŃCZONA (2026-11-02)

User, po pytaniu czy appka jest teraz "1do1" z mockupem: "miało byc 1do1 wiec wsl
dalej edycje". Faza 3.6 zrobiła TYLKO Humor/MoodModal (jedyny popup na Daily) —
ta faza dociąga WSZYSTKIE pozostałe popupy w appce na `AppBottomSheet`. Zero
plain `Modal` nigdzie w repo po tej rundzie (zweryfikowane grepem `<Modal` po
całym `app/`+`src/`).

Migrowane (wszystkie: `tsc`/`jest` po każdym pliku, nie batch na końcu):
- **Zadania**: `DayDetailModal.tsx` (prosty — header=dzień+X, scrollowalna lista
  `EventCard`), `MonthViewModal.tsx` (header=tytuł+nawigacja+etykiety dni
  tygodnia, scrollowalna siatka 6×7 tygodni), `AddTaskCard.tsx`-kompozytor
  (usunięty martwy `visible`-prop/early-return, własny "card" chrome zdjęty —
  sheet już to daje, dodany tytuł "Nowe zadanie" na górze jak w spec's
  `taskAdd`).
- **Finanse/Dashboard**: `WydatkiModal.tsx`+`FoodCategoryItemsModal.tsx`
  (drill-down — DWA niezależne sheety naraz, gorhom's `BottomSheetModal-
  Provider` wspiera to bez specjalnej obsługi), `ProductsModal.tsx`
  (header=tytuł+szukajka), `TransactionsModal.tsx` (jak wyżej, ale lista przez
  `BottomSheetFlatList` nie generyczny scroll `AppBottomSheet`), `AddExpense-
  Modal.tsx` (NAJWIĘKSZY, 637 linii — header=tytuł+usuń/zamknij, footer=kwota+
  Zapisz PRZYPIĘTE jak w MoodModalu, pływający FAB "wklej ze schowka" jako
  sibling footera z `bottom:'100%'`, `useKeyboardHeight` USUNIĘTY — gorhom's
  `keyboardBehavior` to teraz robi), balance-edit w `finances.tsx` (prosty,
  `scrollable=false`).

Wszystkie `TextInput`y w migrowanych plikach → gorhom's `BottomSheetTextInput`
(zwykły `TextInput` gubi fokus/zaznaczenie przy przewijaniu sheeta — ten sam
powód co w MoodModalu, Faza 3.6).

**DO PRZETESTOWANIA NA URZĄDZENIU — to jest teraz NAJWIĘKSZA, najbardziej
rozległa zmiana interakcji w całej appce, warta dokładnego sprawdzenia:**
- KAŻDY popup w appce (dodawanie/edycja wydatku, produkty, transakcje, Wydatki
  z zakładkami Stałe/Zmienne/Jedzenie, drill-down kategorii jedzenia, edycja
  salda, szczegóły dnia w Zadaniach, widok miesiąca, dodawanie zadania) powinien
  wysuwać się od dołu z blurem, nie pełnoekranowym slide'm.
- `AddExpenseModal` — najbardziej złożony test: otwórz z FAB-a w Finansach,
  sprawdź że pole "Wklej tekst paragonu"/"Sklep"/"Kwota"/"Notatka"/"Tagi" NIE są
  zasłonięte klawiaturą; pływający przycisk wklejania ze schowka powinien być
  widoczny NAD stopką z kwotą+"Zapisz", nie pod nią, nie zasłonięty.
- `WydatkiModal` → tap w kategorię jedzenia → `FoodCategoryItemsModal` powinien
  wysunąć się NA WIERCHU pierwszego sheeta (dwa naraz, jeden nad drugim), a
  zamknięcie drugiego powinno wrócić do pierwszego, nie zamykać obu.
- `TransactionsModal`/`ProductsModal` — szukajka w nagłówku powinna zostać
  nieruchoma, lista się przewija pod nią.
- Edycja nazwy produktu w `ProductsModal` (rozwinięcie karty) — pole tekstowe
  powinno normalnie przyjmować fokus/edycję mimo że jest w środku przewijanej
  listy w sheecie.
- Zadania: "+" przy segmencie → formularz nowego zadania w sheecie, zapis
  powinien działać identycznie jak wcześniej.

Zweryfikowane: `npx tsc --noEmit` czysto, `npx jest` 170/170 zielone, `npx expo
export --platform android` bez błędów. Rzeczywisty render/dotyk na urządzeniu
(gesty w sheetach, stackowanie dwóch sheetów naraz, klawiatura) NIE był możliwy
w tym środowisku (brak Androida) — to jest teraz PRIORYTET #1 do sprawdzenia na
telefonie, bo dotyka każdego ekranu appki naraz.

## Faza 3.9 — real-device bugi + pętla wizualna `expo web` UKOŃCZONA (2026-11-02)

User przesłał zrzuty ekranu z telefonu: kafel "Nastrój" na Daily skurczony do
prawie zerowej wysokości, kafel "Jedzenie PLN/dzień" na Dashboardzie całkiem
pusty, "Bezpieczne wydatki" pokazywało "-2" (ujemną liczbę). Potem przesłał
`DESIGN.md` (zapisany teraz jako `design/DESIGN.md`) + `PROMPT_CLAUDE_CODE.md`
z precyzyjnymi "twardymi zasadami" przeniesienia na RN i wymogiem obowiązkowej
pętli wizualnej.

**Najważniejsza zmiana tej rundy: PIERWSZA działająca metoda weryfikacji, która
renderuje PRAWDZIWY kod appki.** Wcześniejsze "rygorystyczne testy" w tej sesji
(`react-native-web` w scratchpadzie) kopiowały strukturę RĘCZNIE — wygodne, ale
nie złapały tego konkretnego buga wcale przy drugiej próbie (sam Yoga na
Androidzie zachowuje się inaczej niż silnik CSS przeglądarki dla tego
konkretnego, zagnieżdżonego przypadku flex). `npx expo start --web` + Playwright
na `http://localhost:8081` to PRAWDZIWY bundle tej samej appki — i TA metoda
faktycznie potwierdziła oba bugi (kafel pusty/skurczony) ORAZ potwierdziła że
fix działa (zrzuty w scratchpadzie tej sesji, nie w repo).

**Co naprawione:**
1. `Tile.tsx` — DRUGA runda tego samego bugu klasy "kafel z `onPress` renderuje
   się źle". Dwuwidokowa struktura `Pressable`+`Animated.View` (Faza 3.6 fix)
   USUNIĘTA CAŁKOWICIE na rzecz JEDNEGO elementu
   (`Animated.createAnimatedComponent(Pressable)`) — strukturalnie identycznego
   ze statycznym kaflem, który NIGDY nie miał tego bugu. Szczegóły uzasadnienia
   w komentarzu w pliku i ARCHITECTURE.md.
2. `Bars.tsx` — `minHeight: 2` → `3` (DESIGN.md: "słupki z zerem → słupek 3 px").
3. Dashboard "Bezpieczne wydatki" — ujemna liczba ("-2") zastąpiona czerwonym
   "0" + "brak X zł" (DESIGN.md: "bezpieczne wydatki < 0 → czerwone 0 + brak X
   zł, nigdy liczba ujemna").

**Nowa, trwała infrastruktura — pętla wizualna (DESIGN.md §9):**
- `npx expo install react-dom react-native-web @expo/metro-runtime` (zainstalowane).
- `babel-strip-import-meta.js` (nowy plik) + warunek na `platform==='web'` w
  `babel.config.js` — naprawia twardy SyntaxError przy bundlowaniu na web (martwa
  gałąź `import.meta` wewnątrz zustand's `devtools`, bundlowana mimo że appka
  używa tylko `persist`). Dotyczy WYŁĄCZNIE web, zero wpływu na native/Hermes.
- `useAuthUser.ts`'s `Platform.OS==='web'` → fake zalogowany user zamiast
  prawdziwego Firebase logowania (niemożliwe do zautomatyzowania w headless
  Playwright). Bezpieczne na stałe — `Platform.OS==='web'` nigdy nie zachodzi w
  prawdziwym (Android-owym) buildzie.
- Użycie na przyszłość: `npx expo start --web --port 8081` (w tle, `run_in_
  background`) → `curl`/Playwright `page.goto('http://localhost:8081/<trasa>')`
  viewport 390×844 → screenshot → porównaj z `design/app-design.html`'s `.phone`
  elementu w TYM SAMYM viewporcie (plik `design/app-design.html` otwarty jako
  `file://...`).

**DO PRZETESTOWANIA NA URZĄDZENIU:**
- Kafel "Nastrój" na Daily — pełna szerokość, pełna wysokość (MoodPad + tekst
  widoczne), NIE skurczony pasek.
- Kafel "Jedzenie PLN/dzień" na Dashboardzie — liczba widoczna, NIE pusty.
- Wszystkie kafle z `onPress` na WSZYSTKICH 4 ekranach (ten fix jest w
  WSPÓLNYM `Tile.tsx`, dotyczy każdego) — poprawny rozmiar/wyrównanie.
- Scale-on-press animacja (kafel lekko się kurczy przy dotknięciu) — wciąż
  działa po refaktorze na `AnimatedPressable`.
- Jeśli saldo jest ujemne na tyle że "bezpieczne wydatki" wypadają < 0 — powinno
  pokazać czerwone "0" + "brak X zł", nie ujemną liczbę.

Zweryfikowane TYM RAZEM realnym `expo start --web`-em (nie ręczną aproksymacją):
`tsc`/`jest` 170/170/`expo export --platform android` czyste, zrzuty Dashboardu i
Daily po fixie pokazują poprawny layout (kafel "Jedzenie" z liczbą, kafel
"Nastrój" pełnowymiarowy). Dalej BEZ fizycznego Androida — gesty/dotyk/klawiatura
nieweryfikowalne tutaj.

## Faza 3.10 — Dashboard na kit `design/rn/` UKOŃCZONA (2026-11-02)

User przesłał kit (`theme.ts`/`layout.tsx`/`NavBar.tsx`/`DashboardScreen.tsx`,
czego brakowało pod koniec Fazy 3.9). Skopiowany 1:1 do `src/ui/`, jedyne zmiany:
`NavBar`'s `ICONS` (`finance`→`finances`) i `onSettingsPress` prop zamiast
nawigacji w obrębie Tabs navigatora (Ustawienia to stack-route poza grupą
`(tabs)`). Szczegóły w ARCHITECTURE.md §"Faza 3.10".

**Potwierdzony realny root-cause "kolumny się rozjeżdżają między rzędami"** (nie
sama kosmetyka, user miał rację że coś było fundamentalnie nie tak): stary
`Tile.tsx` miał `flex: 1` domyślnie, każdy wołający nadpisywał wagą (`flex: 3`
dla szerszych kafli) — suma wag różni się między rzędami (np. rząd "4×1" vs rząd
"1+3"), więc flexbox z `gap` liczy RÓŻNE szerokości kolumny w różnych rzędach.
Kit liczy szerokość kolumny JAWNIE z jednego wspólnego kontekstu
(`ColCtx`/`col = (W − 2·S.x − 3·S.gap) / 4`), więc każdy rząd ma identyczną
siatkę niezależnie od tego jakie `span`-y są obok. Zweryfikowane pętlą wizualną
(`expo start --web` + Playwright, 390×844) — zrzuty wysłane userowi, krawędzie
kolumn teraz dokładnie wyrównane między wszystkimi rzędami, 1:1 z
`design/app-design.html`.

Poprawiony przy okazji (złapane w tej samej pętli wizualnej, nie wspomniane w
PROMPT_CLAUDE_CODE.md): kolejność zakładek w navbarze — bez jawnego
`<Tabs.Screen>` w `app/(tabs)/_layout.tsx`, expo-router rejestrował trasy w
kolejności z dysku, co zamieniało miejscami ikony "Finanse"/"Zadania" względem
zamierzonej kolejności Dashboard→Daily→Finanse→Zadania.

`src/components/ui/TabBar.tsx` USUNIĘTY (zastąpiony `src/ui/NavBar.tsx`, jedyny
użytkownik).

## Faza 3.10 c.d. — Daily/Finanse/Zadania na kicie, stary system USUNIĘTY (2026-11-02)

Dokończone tą samą metodą (kit nie ma `DailyScreen`/`FinanceScreen`/
`TasksScreen` — przebudowa poszła wprost z `design/DESIGN.md`'s "twardych
zasad" + `src/ui/layout.tsx`'s prymitywów, zawsze z pętlą wizualną, zrzuty
pokazane userowi po każdym ekranie):

- **Daily**: Sen/Kroki/Tętno/Waga/Woda → `StatTile value={null}` (wbudowany
  zaprojektowany stan pusty), Sen dostał "0h 00m" + "Połącz zegarek" jak
  Dashboard. Nastrój bez zmian logiki.
- **Finanse**: przy okazji naprawiony drobny bug — "Podział" pokazywał
  "0,003 PLN" zamiast "0 PLN" (floor `Math.max(x,0.001)` dla proporcji słupka
  mylnie wchodził też do sumy tekstu). Praca/Najbliższa opłata →
  `StatTile value={null}`, zastępuje stare "wkrótce — kalendarz/rachunki".
- **Zadania**: nagłówek dostał brakujący zakres tygodnia ("2 – 8 LIS").
- **Ustawienia**: ŚWIADOMIE bez zmian (wcześniejsza decyzja — lista, nie grid,
  patrz ARCHITECTURE.md).
- **Sprzątanie**: stary `src/components/design/{Tile,StatTile,Row,PricePill,
  Bars,StackBar,FitList}.tsx` USUNIĘTY (zero pozostałych importów,
  zweryfikowane grepem) — wszystkie 4 główne ekrany są teraz na `src/ui/
  layout.tsx`, PROMPT_CLAUDE_CODE.md's plan (kroki 1-6) jest kompletny.

tsc/jest 170/170 + `expo export --platform android` czyste po każdym kroku.

**DO PRZETESTOWANIA NA URZĄDZENIU (dochodzi do listy z Fazy 3.9):**
- Dashboard/Daily/Finanse/Zadania — siatka 4-kolumnowa wyrównana między
  WSZYSTKIMI rzędami na KAŻDYM z 4 ekranów (to był główny realny bug tej
  rundy, web-test go potwierdza ale nie zastępuje prawdziwego Androida).
- Dolny pasek nawigacji — kolejność ikon Dashboard/Daily/Finanse/Zadania,
  podświetlenie aktywnej zakładki, kwadrat Ustawień osobno po lewej.
- Scroll — żaden rząd żadnego z 4 ekranów nie powinien się scrollować (poza
  `FitList`-ami wewnątrz kafli, które same nie scrollują, tylko dopasowują
  liczbę wierszy i ghost-wiersze).
- Finanse: FAB "+" wciąż poprawnie pozycjonowany (prawy-dolny róg) nad
  nowym `Screen`-em kitu, nie zasłonięty przez ostatni rząd.
- Zadania: `WeekMonthCalendar` wewnątrz nowego `Tile` (padding 6 override)
  wciąż w pełni klikalna/czytelna, nie ściśnięta.

## Faza 3.11 — real-device feedback + nawyki (Woda/Słodycze/Trening) realne (2026-11-02)

User przesłał 2 zrzuty z telefonu (build sprzed Fazy 3.10's Daily/Finanse/
Zadania — "Z ZEGARKA"/"WKRÓTCE" to stary, już usunięty stub, nie bieżący bug)
+ 3 osobne, konkretne prośby w trakcie tej samej rundy. Zrobione:

1. **Dashboard renderował się pod paskiem statusu Androida** (realny bug,
   potwierdzony zrzutem — ikonki/zegarek/bateria na kaflach). `src/ui/
   layout.tsx`'s `Screen` dostał `useSafeAreaInsets().top` zamiast sztywnego
   `paddingTop:2` (mockup ma WŁASNY symulowany pasek statusu, appka nie miała
   nic). Jeden fix, wszystkie 4 ekrany. NIEWERYFIKOWALNE w web-pętli
   (`insets.top` = 0 w przeglądarce) — priorytet #1 na telefonie.
2. **Kafel "najbliższe wydarzenie" bez tapu/popupu** — jedyny pusty case w
   starym `onOpen` który MIAŁ realne dane (prawdziwe wydarzenie z kalendarza).
   Dostał `AppBottomSheet` z tytułem (przez `splitTag`)/datą-godziną/przyciskiem
   "Otwórz w Zadaniach".
3. **Kafel "agenda wybranego dnia" na Zadaniach USUNIĘTY** (user: "wywal",
   dublował `DayDetailModal`).
4. **Kropki historii na `MoodPad`** — mechanizm już ISTNIAŁ w kodzie
   (`history` prop, `.slice(0,-1)` celowo wyklucza "żywy" ostatni element),
   po prostu nikt go nie podawał z `MoodModal.tsx`. Teraz: do 7 ostatnich dni
   z wpisem (jeden punkt/dzień, ostatni check-in tego dnia), przygaszone,
   żywa wartość jako jasna animowana kropka.
5. **Nawyki (Woda/Słodycze/Trening) — pierwszy REALNY store z dwóch dużych
   stubów.** Nowe: `types/habits.ts`, `store/habitsStore.ts` (zustand+persist,
   wzorzec `moodStore.ts`), `utils/habitStreak.ts` (6 testów), `HabitsModal.tsx`
   (jeden popup na wszystkie 3 naraz, tap=toggle dzisiejszego stanu). Dashboard
   kafle pokazują teraz realne "0 dni"/"N dni", nie "brak" (0 jest prawdziwą
   wartością, nie pustym stanem). Health Connect (drugi duży stub — Sen/Kroki/
   Tętno/Waga/Woda) ŚWIADOMIE odłożony — wymaga natywnej integracji z
   urządzeniem, niemożliwej do zbudowania/zweryfikowania bez fizycznego
   Androida.

**WAŻNE znalezisko — pętla wizualna NIE testuje popupów.** Próba
zweryfikowania `HabitsModal`-a interaktywnie w `expo start --web`+Playwright
(klik kafla → sprawdzenie czy sheet się otworzył) wykazała, że
`@gorhom/bottom-sheet`'s `BottomSheetModal.present()` W OGÓLE się nie
prezentuje pod `react-native-web` w tym środowisku — potwierdzone kontrolnie
na dużo starszym `WydatkiModal`-u (ten sam, zerowy wynik). Dotychczasowa
pętla wizualna (Fazy 3.9-3.10) łapała WYŁĄCZNIE układ bazowego ekranu, nigdy
zawartość popupów — to było zawsze poza jej zasięgiem, ale warto to mieć
jawnie zapisane, żeby nie zakładać inaczej. Treść KAŻDEGO popupu w appce
(Wydatki/Humor/Nawyki/balance-edit/Transakcje/Produkty/itd.) jest
weryfikowalna WYŁĄCZNIE na prawdziwym urządzeniu.

tsc/jest 176/176 (dochodzi 6 nowych testów `habitStreak`) + `expo export
--platform android` czyste.

**DO PRZETESTOWANIA NA URZĄDZENIU (dochodzi do list z Faz 3.9-3.10):**
- Dashboard — treść NIE zaczyna się pod ikonkami statusu/zegarkiem/baterią.
- Kafel "najbliższe wydarzenie" — tap otwiera popup z blurem, przycisk
  "Otwórz w Zadaniach" realnie przełącza zakładkę i zaznacza dzień.
- Zadania — kafla "agenda" pod kalendarzem już nie ma, lista zadań zaczyna
  się od razu pod WeekStrip.
- Humor — kropki historii widoczne na `MoodPad` (`big`, w `MoodModal`),
  przygaszone vs żywa animowana kropka wyraźnie się różnią.
- Nawyki — tap na kafel Woda/Słodycze/Trening otwiera popup z 3 przełącznikami
  (PIERWSZY RAZ niezweryfikowany nawet w web-pętli, patrz znalezisko wyżej),
  toggle realnie zapisuje się i streak na Dashboardzie aktualizuje się po
  zamknięciu popupu, przeżywa restart appki (AsyncStorage).

## Faza 3.12 — Health Connect (Sen/Kroki/Tętno/Waga/Woda) realne (2026-11-02)

User: "masz w sapp jak były połączenia z health czemu nie możesz tego zrobić
na podstawie jak tam" — słuszna poprawka. Health Connect NIE jest "niemożliwy
bez fizycznego Androida", tylko niemożliwy do ZWERYFIKOWANIA bez niego — kod da
się napisać i zbudować tak samo jak każdy inny realny fragment appki. Port z
`/home/user/sapp` (`react-native-health-connect` + custom config-plugin), drugi
z dwóch dużych stubów z Fazy 3.2/3.10 — zrobiony.

**Co nowe:**
- `react-native-health-connect@^4.1.3` (sapp miał v3, zweryfikowane że API
  funkcji nie zmieniło się między wersjami — `getSdkStatus`/`initialize`/
  `requestPermission`/`getGrantedPermissions`/`readRecords` identyczne; TYLKO
  kształt surowych rekordów się różnił — v4 trzyma `Mass`/`Volume` jako
  `{value,unit}`, NIE `{inKilograms}`/`{inMilliliters}` jak sapp's starszy kod
  zakładał — `healthConnectService.ts` konwertuje jednostki sam, nie kopiuje
  sapp's kodu 1:1 tam gdzie się nie zgadzało z zainstalowaną wersją).
- `plugins/withHealthConnectQueries.js` — PRZYCIĘTY port sapp's wersji.
  Biblioteki własny bundlowany plugin (`node_modules/react-native-health-
  connect/app.plugin.js`, w v4) już dodaje rationale intent-filter +
  `ViewPermissionUsageActivity` — sapp's wersja (dla v3) to dublowała.
  Zostaje TYLKO to czego oficjalny plugin nadal nie robi: `<queries>`
  widoczność pakietu Health Connect + wstrzyknięcie `HealthConnectPermission
  Delegate.setPermissionDelegate(this)` do `MainActivity.onCreate`
  (biblioteka ma `lateinit var requestPermission`, nic jej NIE inicjalizuje
  samo — potwierdzone bezpośrednio w kodzie Kotlin zainstalowanej wersji).
- `app.json` — 5 uprawnień (`READ_STEPS`/`READ_SLEEP`/`READ_WEIGHT`/
  `READ_RESTING_HEART_RATE`/`READ_HYDRATION`) dopisane do istniejącej listy
  (NIE zastąpione — CLAUDE.md regł #2), oba pluginy zarejestrowane.
- `src/services/healthConnectService.ts` — dynamiczny `import()` (ten sam
  wzorzec co `@react-native-google-signin`/`@notifee` gdzie indziej w appce —
  moduł niedostępny w Expo Go, nie może być importem statycznym). `ensureHealth
  Connect()` sprawdza SDK/inicjalizuje/prosi o zgodę TYLKO jeśli brakuje
  (`getGrantedPermissions()` sprawdzone najpierw — kolejne wywołania z Daily/
  Dashboard NIE pokazują dialogu, tylko potwierdzają że zgoda wciąż ważna).
  `readHealthDay(date)` czyta 5 metryk, każda w OSOBNYM `try/catch` (brak
  jednej nie blokuje reszty). Kroki/sen: WIELU pisarzy (zegarek+telefon) —
  grupowanie po źródle (`metadata.dataOrigin`), bierze NAJLEPSZE źródło (max
  kroków / najdłuższa sesja snu), nie sumę (podwójne liczenie).
- `src/store/healthStore.ts` + `src/hooks/useHealthSync.ts` — ten sam wzorzec
  cache+persist co `habitsStore.ts`. `useHealthSync()` (wołany z Dashboard+
  Daily) odświeża w tle, CICHO (bez promptu — tylko gdy `connected===true` z
  wcześniejszego "Połącz"), throttled 5 min.
- Ustawienia: nowa sekcja "Połączenia" (jeden wiersz "Galaxy Watch / Health
  Connect", `permission:true` jak `bank-notif-access`) — "Połącz" woła
  `ensureHealthConnect()` + od razu pierwszy sync, z czytelnymi komunikatami
  błędu per przyczyna (brak modułu/niedostępny/wymaga aktualizacji/odmowa).
- Dashboard's `sleep` i Daily's Sen/Kroki/Tętno/Waga/Woda — realne, gdy
  `healthStore.today` ma dane; BEZ zmian wizualnych dla usera bez zegarka
  (dokładnie ten sam pusty stan co wcześniej).

**Zweryfikowane INACZEJ niż zwykle** — config-plugin NIE wykonuje się przy
`expo export` (tylko bundluje JS), więc tym razem `npx expo prebuild --platform
android --no-install` (wygenerowane `android/`, potem USUNIĘTE — CNG, nie
commitujemy natywnego projektu) żeby potwierdzić naprawdę, nie tylko "nie
rzuciło wyjątku": `AndroidManifest.xml` ma `<queries><package android:name=
"com.google.android.apps.healthdata"/></queries>`, wszystkie 5 uprawnień
`health.*`, `ViewPermissionUsageActivity`-alias; `MainActivity.kt` ma zarówno
import jak i wywołanie `HealthConnectPermissionDelegate.setPermissionDelegate
(this)` wstrzyknięte zaraz po `super.onCreate(...)`. `expo start --web` dalej
się bundluje czysto (3425 modułów, zero błędów konsoli) — natywny moduł się
"cicho nie ładuje" na web (dynamiczny import w `mod()` łapie błąd), appka
renderuje dokładnie ten sam pusty stan co bez tej rundy.

**DO PRZETESTOWANIA NA URZĄDZENIU (priorytet — to NAJMNIEJ zweryfikowana
funkcja w appce, prawdziwy pierwszy test dopiero na telefonie):**
- Ustawienia → Połączenia → "Galaxy Watch / Health Connect" → pokazuje się
  prawdziwy systemowy dialog zgody Health Connect (nie crashuje z
  `UninitializedPropertyAccessException` — to dokładnie bug który
  `withHealthConnectQueries.js` ma naprawiać).
- Po zgodzie: Dashboard's Sen i Daily's Sen/Kroki/Tętno/Waga/Woda pokazują
  prawdziwe dane z zegarka/telefonu (jeśli jakieś są w Health Connect).
- Zamknięcie appki i ponowne otwarcie — `connected` i `today` przeżywają
  restart (AsyncStorage), dane odświeżają się w tle bez ponownego promptu.
- Jeśli NIE MA zegarka/danych w Health Connect w ogóle — appka dalej pokazuje
  uczciwy pusty stan ("0h 00m" + "Połącz zegarek", "0"+"brak" na StatTile'ach),
  nie crashuje i nie pokazuje fałszywych zer jako realnych danych.

## Faza 3.13 — Runda poprawek po 8-punktowym feedbacku z urządzenia (2026-11-02)

User po teście builda z Fazy 3.12 przysłał 8 punktów naraz. Status każdego:

**1. Kafelek "najbliższy event" (prawy górny obok Treningu) — ZROBIONE.**
Przebudowany w `src/ui/DashboardScreen.tsx`: zawsze-gorący (`hot`) biały kafel
z czarną `PulseDot` (nowy komponent w `src/ui/layout.tsx` — pierścień
rozchodzący się w pętli + stała kropka, `Animated.loop`), `relTime()` (nowy
helper) nad tytułem eventu (`splitTag`) — "za 8h"/"za 45 min"/"jutro 14:00"
zamiast starej dużej liczby godzin + jednostki.

**2. "Najbliższe 48h" → "Najbliższe eventy", bez limitu — ZROBIONE.**
`app/(tabs)/index.tsx`: `timeline48h`→`upcomingTimeline`, usunięty górny
odcinek czasu (`start > limit`/`at > limit`), zostaje tylko dolny (`< now`).
Pusta lista = pusty stan ("Nic zaplanowanego"), zgodnie z "jak nic nie będzie
to będzie pusto".

**3. Wibracje nie działają — ZROBIONE (prawdziwa przyczyna: NIE były
podpięte).** Audyt (`grep haptic`) pokazał że `haptic.tap/success/warn` z
`src/utils/haptics.ts` były wołane tylko w 7 plikach związanych z Finansami —
cała reszta appki (każdy `Tile`/`Item` z kitu, `Toggle`, `ChipRow`,
`Segmented`, wszystkie popupy) nie buczała NIGDY, nie tylko przy Humorze. Fix
NIE punktowy — haptic dodany CENTRALNIE w współdzielonych komponentach
(`Tile`/`Item` w `src/ui/layout.tsx`, `Toggle.tsx`, `ChipRow.tsx`), więc
pokrywa WSZYSTKIE ekrany na raz, plus ręcznie domknięte pojedyncze przyciski
(X/zamknij, strzałki miesiąca, wiersze list) w ~15 plikach, które nie idą
przez te współdzielone komponenty. `toggleHaptics` w `settings.tsx` miał
własne jawne `haptic.tap()` sprzed tej rundy — USUNIĘTE (dublowało się z
nowym centralnym w `Toggle`).

**4. Ustawienia posegregowane — ZROBIONE.** Nowa kolejność sekcji w
`buildSections()` (`app/settings.tsx`): Konto → Połączenia → Finanse → Alerty
→ Ogólne → Diagnostyka(+Info złączone). Rzeczy używane codziennie (konto,
zegarek, bank) na górze; testy/diagnostyka/build-info (rzadko potrzebne) na
dole, nie na pierwszym ekranie.

**5. Alerty podzielone na 4 kategorie — ZROBIONE.** `sendNotifeeAlert`
dostał parametr `quiet` (osobny, NIEMUTOWALNY kanał Androida
`alerts-fullscreen-quiet-v1` — bez `sound`/`vibration`, bo kanał nadpisuje
per-notification ustawienia). Finalne 4 pozycje w sekcji "Alerty": Podstawowy
(zwykłe powiadomienie, `alert-expo`) / Pełny ekran + Tak/Nie (`withActions:
true, quiet:false`) / Pełny ekran cichy (`quiet:true`) / Pełny ekran + budzik
(dźwięk+wibracje w pętli, `quiet:false`). Standalone "test OLED za 5 min"
USUNIĘTY jako osobny wiersz UI (funkcja/parametry w kodzie zostają, po prostu
nie zaśmieca już listy czwartym niemal identycznym przyciskiem).

**6. "Daj humor"/żaden popup w appce nie otwierał się w ogóle — ROZWIĄZANE
(2026-11-04, Faza 3.15, trzecia i ostateczna runda).** Pełna historia
dochodzenia (zostawiona, bo trasa diagnozy jest tu bardziej pouczająca niż
sam fix):

1. Dwie rundy statycznej analizy kodu (Faza 3.13) nic nie znalazły.
2. Dopytanie usera wprost (`AskUserQuestion`): "czuję wibrację przy
   tapnięciu" (JS działa) + "inne popupy też nie działają" — wykluczyło
   "to bug tylko w Humorze", wskazało na WSPÓLNY `AppBottomSheet`.
3. Fix #1: `overrideReduceMotion={ReduceMotion.Never}` (biblioteka
   `@gorhom/bottom-sheet` sama dokumentuje że "Zmniejsz ruch" w systemie
   może zablokować animację prezentacji) — user potwierdził "nadal nie
   działa" na najnowszym buildzie. Teoria prawdopodobnie prawdziwa dla
   INNYCH przypadków tego buga, ale nie była (jedyną) przyczyną tutaj.
4. Fix #2 (diagnostyka, nie naprawa): `Alert.alert()` tuż przed
   `.present()` — POTWIERDZONE zrzutami ekranu że alert się pokazuje.
   Czyli: JS działa, dotyk działa, natywne nakładki działają OGÓLNIE na
   tym telefonie — problem w 100% izolowany do samej biblioteki
   `@gorhom/bottom-sheet` (jej reanimated/worklet-driven mechanizmu
   pozycjonowania), nie do appki czy do systemu szerzej.
5. Fix #3 (ostateczny): zamiast dalej zgadywać wewnątrz cudzej biblioteki,
   `AppBottomSheet.tsx` PRZEBUDOWANY OD ZERA na goły, wbudowany RN `Modal`
   (`animationType="slide"`) — natywna animacja okna systemu, ZERO
   zależności od reanimated/worklets/gorhom. Backdrop własny (blur+
   przyciemnienie+tap-zamknij), "dynamiczny" rozmiar przez zwykły
   `maxHeight`+`flexShrink:1` (bez biblioteki pomiarowej). Zewnętrzny
   kontrakt (`visible`/`onClose`/`header`/`footer`/`scrollable`/
   `children`) bez zmian — 10 konsumentów działa bez modyfikacji logiki;
   jedyna zmiana to `BottomSheetTextInput`/`BottomSheetFlatList` z powrotem
   na zwykłe `TextInput`/`FlatList` (6 plików), bo nie ma już z czym
   konkurować o fokus skoro sheet nie ma własnego gestu przeciągania.
   `BottomSheetModalProvider` usunięty z `app/_layout.tsx` (martwy).

**Pierwsze w tej sesji rzeczywiste potwierdzenie wizualne** — `expo web`+
Playwright nigdy wcześniej nie pokazywał ŻADNEJ treści bottom-sheeta (znany
ślepy punkt tej metody weryfikacji od Fazy 3.9, bo gorhom's portal nie
renderuje się pod `react-native-web`). Z nowym `Modal`-em: Humor i "Nowe
zadanie" oba renderują się w pełni (nagłówek, pola, przyciski, MoodPad z
osiami) — pierwszy dowód że mechanizm otwierania faktycznie działa, nie
tylko "nie rzuca błędem".

**DO POTWIERDZENIA NA URZĄDZENIU (ostatni krok):** czy Humor/Zadania "+"/
Finanse "+"/wszystkie popupy TERAZ się otwierają na realnym telefonie
usera. Jeśli jeszcze nie — to już nie problem samego `@gorhom/bottom-sheet`
(ten jest całkowicie wyeliminowany z appki), tylko czegoś bardziej
fundamentalnego w RN `Modal`u na tym urządzeniu, co byłoby zaskakujące
(jeden z najstarszych, najbardziej przetestowanych prymitywów frameworka).

**7. Zadania: WSZYSTKIE/TERAZ/BEZTERMINOWE — ZROBIONE.** `buckets` w
`app/(tabs)/tasks.tsx` przeliczone na 3 kategorie (było Teraz/Terminowe/Bez
terminu, "Terminowe" odpadło — "Wszystkie" już to pokazuje, posortowane
najbliższy termin pierwszy). Segmented default zmieniony z `'teraz'` na
`'wszystkie'`.

**8. Nawyki (Woda/Słodycze/Trening) do przemyślenia — ŚWIADOMIE NIE
RUSZONE.** User explicite: "na razie tego nie rób na potem zapisz żebym
przemyślał co z tym" — nie wiadomo jeszcze czy appka ma w ogóle śledzić te 3
nawyki. Zero zmian w `habitsStore.ts`/`HabitsModal.tsx`/Dashboard do czasu aż
user zdecyduje; ten zapis to WYŁĄCZNIE przypomnienie dla kolejnej sesji.

## Dodatkowe poprawki tej rundy (2026-11-04)

- **Split-screen/multi-window layout rozjechany na Samsungu — POTWIERDZONE
  NAPRAWIONE** przez usera ("okno się naprawiło") po
  `useRemountOnDimensionChange` w `app/_layout.tsx` (nasłuch `Dimensions`
  'change', pełny remount `<Stack>` gdy wymiary faktycznie się zmienią —
  patrz komentarz w pliku po pełne wyjaśnienie dlaczego to był prawdopodobnie
  bug Androida/Samsunga, nie appki, i czemu ten fix mimo to pomógł).
- **Daily: nagłówek "ŚRODA, 4 LISTOPADA" zawijał się dziwnie — ZROBIONE.**
  `numberOfLines={1}` na `right` Text w Daily/Finanse/Zadania (prewencyjnie
  wszędzie, nie tylko Daily — ten sam potencjalny problem czai się wszędzie
  gdzie długość tekstu zależy od bieżącej daty).
- **Finanse: angielska nazwa miesiąca obok polskiej — ZROBIONE.** User:
  "zawsze mam z nimi problem" — nagłówek "LISTOPAD 2026" → "LISTOPAD ·
  NOVEMBER 2026".
- **CI build pierdolił — ZROBIONE.** `expo-build-properties`'s
  `android.compileSdkVersion`/`targetSdkVersion` 35→36 w `app.json`
  (`react-native-health-connect@4.1.3`'s `androidx.health.connect:
  connect-client:1.1.0` wymaga compileSdk 36+, `minSdkVersion` zostaje 26).
- **Paragon Biedronka ze zdjęcia Samsunga — parser łapał tylko 1 pozycję
  zamiast 6 — ZROBIONE.** User wkleił realny tekst "skopiowany ze screena z
  odczytywania Samsunga" — poszarpany OCR, nazwy i ceny NIE na jednej linii
  (stary `BIE_ITEM_RE` wymagał wszystkiego w jednym wierszu, nigdy nie
  trafiał). Nowa `parseBiedronkaScrambledOcr()` w `receiptParser.ts` łapie
  się niezawodnych strukturalnych markerów zamiast układu linii: nazwy
  ZAWSZE kończą się słowem "Discount", a pary `ilość+literaVAT -rabat`
  pojawiają się dokładnie raz na pozycję, PO KOLEI — więc regex dopasowuje
  tylko OGON linii (`BIE_OCR_NAME_RE`/`BIE_OCR_UNIT_DISCOUNT_RE`), odporne na
  śmieci OCR-a na początku linii. `parseBiedronka()` próbuje tej ścieżki
  NAJPIERW, stary jednoliniowy regex zostaje jako fallback. Przy okazji fix
  realnego buga: stara ścieżka NIGDY nie odejmowała rabatu od ceny
  (`price = qty*unit`) — nowa liczy `price = unit - discount` poprawnie.
  Test w `__tests__/receiptParser.test.ts` z DOKŁADNYM stringiem usera (6
  pozycji, rabatowane ceny `[4.99,4.99,5,5,7.99,7.99]`, suma `35.96`).

## Runda poprawek 11 (2026-11-04, Faza 3.16) — regresje po przebudowie na `Modal` + MoodPad continuous

Po potwierdzeniu że popupy TERAZ się otwierają ("Nice dziala" — patrz punkt 6
wyżej), trzy kolejne rundy realnego testu na urządzeniu ujawniły regresje z
samej przebudowy na `Modal` + dwie dalsze prośby. Wszystko w `AppBottomSheet.tsx`
chyba że zaznaczono inaczej — patrz ARCHITECTURE.md §Komponenty "AppBottomSheet"
po pełny, aktualny opis mechanizmu.

**1. Humor: "nie mogę kliknąć tam" (przyciski/MoodPad martwe wewnątrz sheeta)
— ZROBIONE.** `Modal` renderuje swoją treść w OSOBNYM natywnym oknie
(Android `ReactModalHostView`), poza hierarchią jedynego `GestureHandlerRootView`
w `app/_layout.tsx` — gesty `react-native-gesture-handler` (MoodPad's
`Gesture.Pan()`, `Toggle`/`Segmented`) bez WŁASNEGO roota w tym oknie po
prostu się nie rejestrują. Fix: DRUGI `GestureHandlerRootView` wewnątrz
`Modal`-a, opakowujący całą treść sheeta. (User explicite złapał że to
powtórka problemu, który `MoodModal.tsx`'s stary komentarz już raz opisywał
jako "rozwiązany" pod gorhom — dobra uwaga, ten komentarz powinien był być
sygnałem ZANIM user to zgłosił, nie po.)
**2. "Nie dziala scroll" w Humorze — ZROBIONE (częściowo, patrz punkt 5
niżej po PRAWDZIWĄ przyczynę w dłuższych listach).** Konflikt zagnieżdżonych
`ScrollView`ów (poziomy scroll tagów WEWNĄTRZ pionowego scrolla sheeta) —
fix: `nestedScrollEnabled` na poziomych `ScrollView`ach w `ChipRow.tsx` i
`ReceiptItemRow.tsx`.
**3. "Nie ma blur z tyłu" — ZROBIONE.** `expo-blur`'s domyślny tryb na
Androidzie to `'none'` (ciche spadnięcie do zwykłego przyciemnienia bez
realnego rozmycia — to był stan OD ZAWSZE, nawet pod gorhom, po prostu
niewidoczne dotąd bo żaden sheet się nie otwierał). Fix:
`experimentalBlurMethod="dimezisBlurView"` na Androidzie.
**4. Wizualny polish Humoru jak w prezencie — ZROBIONE.** User: "napisy
bokiem tak śmiesznie i gradient i widoczne wcześniejsze oznaczenia jako takie
mniej widoczne kropki". Pionowe etykiety osi lewej/prawej przez
wyśrodkowany (flex) wrapper + `transform:[{rotate:'-90deg'/'90deg'}]`
(rotacja w RN jest PRZY MALOWANIU, nie zmienia layoutu — wrapper musi
wyśrodkować tekst PRZED obrotem, inaczej pivot ucieka). "Glow" pod kropką
przez `react-native-svg`'s `RadialGradient`/`Circle`/`Defs`/`Stop` (appka już
miała tę zależność). Przygaszone kropki historii — `MoodPad` już to UMIAŁ
renderować (`history` prop), tylko nikt nie podawał w `MoodModal.tsx` —
podpięte (7 dni, edytowany wpis wykluczony, żywa wartość jako ostatni
element bo `MoodPad` i tak go wyklucza z przygaszonych).
**5. Klawiatura CAŁKOWICIE zasłaniała sheet (np. "Nowe zadanie") — ZROBIONE.**
`Modal` jako własne natywne okno (Android `Dialog`) NIE dziedziczy
`android:windowSoftInputMode="adjustResize"` z manifestu `MainActivity` (to
ustawienie dotyczy samej Activity, nie dowolnego Dialogu nad nią). Fix:
`KeyboardAvoidingView behavior="height"` na Androidzie (było `undefined`) —
przez `sheetOuter`'s `justifyContent:'flex-end'` wypycha sheet w górę
dokładnie o wysokość klawiatury.
**6. Dashboard: tap w konkretny wydatek nie otwierał TEGO wydatku — ZROBIONE.**
`onOpen('tx', id)` w `app/(tabs)/index.tsx` ignorował `id` całkowicie. Fix:
`expenses.find((e) => e.id === id)` → `editingExpense` state →
`AddExpenseModal` w trybie edycji (ten sam wzorzec co już działał w
`finances.tsx`).
**7. "Nadal nie działa scroll" w długim paragonie (15 pozycji) — DRUGI,
INNY bug niż punkt 2 — ZROBIONE.** `ScrollView` treści sheeta dostawał
TYLKO `contentContainerStyle` (padding), NIGDY `style` — a to WŁAŚNIE
`style` ogranicza wysokość samego komponentu `ScrollView` (nie jego
wewnętrznej treści). Bez tego `ScrollView` rósł do pełnej wysokości treści
zamiast przycinać się do `sheet`'s `maxHeight` i scrollować. Fix: nowy
`scroll: { flexShrink: 1 }` styl na samym `ScrollView` (`contentContainerStyle`
zostaje osobno, tylko do paddingu).
**8. Blur "wysuwał się od dołu" zamiast być natychmiastowy/smooth — ZROBIONE.**
`Modal`'s wbudowane `animationType="slide"` animowało CAŁĄ zawartość modala
(backdrop+sheet) jako JEDNĄ bryłę, więc blur jechał w górę razem z sheetem.
Fix: `animationType="none"` + DWA niezależne `Animated.Value`y własnoręcznie
animowane (`backdropOpacity` fade, `sheetY` translateY) przez `Animated.parallel`,
różne czasy trwania (backdrop szybszy, 200/160ms niż sheet 240/200ms) dla
naturalniejszego odczucia. `modalVisible` (stan lokalny) trzyma `Modal`
zamontowany przez czas animacji zamykania.
**9. Humor "musi być smooth a nie punktowy... liczy się w procentach... 0,0
na środku i droga to promień w każdym kierunku" — ZROBIONE.** `MoodPad`'s
`Gesture.Pan()` kwantyzował przeciąganie do siatki 5×5 (`Math.floor(evt.x/cell)`)
— user chciał kropkę śledzącą palec w 100% ciągłych współrzędnych, nie
skacząca komórka-po-komórce. Fix: `onUpdate` liczy teraz `mood`/`energy`
jako ciągły ułamek pozycji (`1 + (evt.x/size)*4`, zasięg 1..5 BEZ ZMIAN —
stare całkowitoliczbowe wpisy są po prostu szczególnym przypadkiem, zero
migracji danych), throttlowany do kroku 0,02 (nie co klatkę gestu, żeby nie
zalewać `runOnJS`-a). `MoodEntry.mood`/`energy` (`types/mood.ts`) to teraz
`number`, nie `MoodLevel` — `MoodLevel` żyje dalej TYLKO jako klucz do
`MOOD_COLORS`/`MOOD_LABELS` itp. (5 kluczy, całkowite), nowa funkcja
`roundLevel()` zaokrągla continuous wartość do najbliższego klucza w KAŻDYM
miejscu które pokazuje kolor/etykietę (`MoodPad`'s odczyt, `MoodModal`'s
chip/wpisy pamiętnika).

**Zweryfikowane:** `tsc --noEmit` czysty, 180/180 testów jest (logika
`sortMoodTags`/`moodTags.test.ts` nietknięta — już przyjmowała `number`, nie
`MoodLevel`, więc zero zmian tam). Wizualnie przez `expo web`+Playwright:
Humor otwiera się, scrolluje, tło fejduje bez wysuwania się, obrócone
etykiety osi + glow renderują się, kropka ląduje w pozycji NIE wyrównanej do
siatki 5×5 (potwierdza że przeciąganie faktycznie jest ciągłe, nie tylko że
kod się kompiluje). **DO POTWIERDZENIA NA URZĄDZENIU:** scroll długiego
paragonu, smooth fade blura, smooth drag Humoru — `react-native-web`+
Playwright nie jest tym samym silnikiem dotyku/gestów co realny Android, więc
to nadal nie jest ostatecznym dowodem na telefonie usera.

## Runda poprawek 12 (2026-11-08) — 9 zgłoszeń + follow-up lagu Humoru

User przetestował rundę 11 na urządzeniu i zgłosił 9 nowych rzeczy naraz, plus
jeden follow-up po mojej odpowiedzi. Każda w osobnym commicie (patrz git log),
tu tylko skrót.

**1. Humor laguje przy przeciąganiu (follow-up: "laguje tylko wtedy gdy
przesuwam palec, jak klikam w miejscu pojedyńczym skacze płynnie") —
ZROBIONE.** Dwie osobne przyczyny: `Animated.spring` w `MoodPad.tsx` odpalany
na KAŻDYM throttlowanym commicie podczas drag (kolejna sprężyna przerywała
poprzednią w locie — "walczące" animacje); fix: podczas aktywnego gestu kropka
skacze natychmiast (`setValue`, zero animacji), sprężyna tylko dla zmian
programowych. Drugie: `MoodModal.tsx`'s `sortMoodTags` (56 tagów × historia)
przeliczał się przy KAŻDEJ mikro-zmianie continuous mood/energy zamiast tylko
przy zmianie "kubełka" (-1/0/1) — `levelSignal` wyeksportowany z `moodTags.ts`,
`useMemo` zależny od niego zamiast od surowej wartości.

**2. Humor: sheet nie wysuwał się wystarczająco wysoko ("nie widac całej
siatki") — ZROBIONE.** `AppBottomSheet` dostał opcjonalny `maxHeightRatio`
(domyślnie 0.78 jak dotąd), `MoodModal` prosi o 0.92 (więcej treści nad
siatką niż inne popupy).

**3-5. Dashboard: tag na kafelku "next" + ikony zadania/event + sync
kalendarza — ZROBIONE.** Biały kafelek "najbliższe wydarzenie" wyciągał tag
przez `splitTag()` ale go odrzucał (renderował tylko `.title`) — teraz
pokazuje `Tag` nad tytułem. "Najbliższe eventy": nowa stała ikonka per `kind`
(`ListTodo` czerwony dla zadań, `CalendarClock` szary dla eventów) — wcześniej
różniły się tylko kolorem paska/boldem przy pilnych, za subtelne. Kalendarz
Google synchronizował się TYLKO w Zadaniach (`useEffect` w `tasks.tsx`) —
wydzielony `useGoogleCalendarSync` (wzorzec `useHealthSync`: dedup+throttle
5 min) wołany teraz z OBU ekranów.

**6. Zadania: edycja + potwierdzenie usunięcia — ZROBIONE.** `AddTaskCard`
dostał `editingTask` prop (ten sam wzorzec co `AddExpenseModal`'s
`editingExpense`) — tap na treść wiersza (`TaskRow`) otwiera edycję zamiast
nic nie robić. Tap na kosz już NIE usuwa od razu — mały potwierdzający
`AppBottomSheet` (Anuluj/czerwony Usuń) pokazuje tytuł zadania przed
faktycznym `deleteTask`.

**7. Zadania: dokładny termin "w stylu Samsunga" — ZROBIONE.** Piąty chip
"Dokładny termin" otwiera natywny `DateTimePickerAndroid` (data → godzina,
połączone) — DOKŁADNIE ten sam, już sprawdzony wzorzec co
`AddExpenseModal`'s `openDatePicker`. Na Samsungu z One UI to WŁAŚNIE jest
"styl Samsunga" (systemowy dialog), zero własnego UI kalendarza/scrolla do
budowania.

**8. Finanse: przelew własny — ZROBIONE.** Nowy `fvOverride: 'transfer'`
(typ `FvOverride = FvBucket | 'transfer'`, osobny od `FvBucket` — `fvSplitOf`
traktuje go jako "zero wkładu do wszystkich trzech kubłów", nie czwarty
kubeł). Piąty chip w AddExpenseModal's już istniejącym rzędzie "Rozlicz
jako". Transakcja dalej istnieje (widoczna w transakcjach, dalej rusza
saldo) — tylko nie liczy się w Stałe/Zmienne/Jedzenie.

**9. Nowe logo — ZROBIONE.** User nadpisał icon/adaptive-icon/splash
bezpośrednio przez upload na GitHubie (poza tą sesją) + dodał 3 warianty
`Logo_Sapp2_*.png`. Dwa miejsca w SAMYM kodzie appki (nie konfiguracji Expo)
nadal pokazywały placeholder/goły spinner: `login.tsx`'s `logoWrap` (była
generyczna ikona `LogIn` z lucide) i `_layout.tsx`'s ekran ładowania (goły
`ActivityIndicator`) — oba dostały `Logo_Sapp2_OrangeTranspare.png`
(sprawdzona prawdziwa alpha-transparencja przez `identify`).

**Zweryfikowane:** tsc czysty, jest 181/181 (nowy test dla
`fvOverride:'transfer'`). Wizualnie przez `expo web`+Playwright z
localStorage zasianym przykładowymi danymi (bo świeża sesja web ma puste
store'y) — potwierdzone: tag na kafelku "next", ikony zadanie/event w
"Najbliższe eventy", edycja zadania wypełnia formularz poprawnie (w tym
aktywny chip dokładnego terminu z podaną datą/godziną), potwierdzenie
usunięcia pokazuje tytuł zadania. **NIE dało się zweryfikować wizualnie:**
`/login` (auth gate przekierowuje zalogowanego/zmockowanego usera z powrotem
na Dashboard w tym środowisku) i sam natywny `DateTimePickerAndroid` (moduł
natywny, nie działa pod `react-native-web`) — oba wymagają testu na
realnym urządzeniu.

## Runda poprawek 13 (2026-11-08/09) — ikona, klawiatura, kalendarz, paragon, waluta obca, etykiety Humoru

**1. Ikona appki dalej szara, nie pomarańczowa marka — ZROBIONE.** User:
"Ale ikona aplikacji nadal stara.. zmieniłeś wszystko?" — `icon.png`/
`adaptive-icon.png`/`splash.png` (te na które wskazuje `app.json`) zostały
wcześniej nadpisane przez usera, ale okazało się że to był szary/blady
szkic znaku "S", NIE jeden z 3 właściwych pomarańczowych wariantów
(`Logo_Sapp2_*.png`) które user TEŻ dodał do repo — poprzednia runda
założyła że te pliki są już "zrobione" po samej historii commitów, nie
zajrzała w ich faktyczną treść. Fix: `icon.png` ← `Logo_Sapp2_BlackOrange.png`,
`adaptive-icon.png`/`splash.png` ← `Logo_Sapp2_OrangeTranspare.png`.
Zweryfikowane przez `expo prebuild` + konwersję wygenerowanego
`ic_launcher.webp` do PNG i obejrzenie — faktycznie pomarańczowy.

**2. Sheet po zamknięciu klawiatury zostawał w złej pozycji — ZROBIONE.**
User: "jak dodaje Płatność, to... gdy wyłączam klawiaturę to zostaje w złej
pozycji jakby kafelek". `KeyboardAvoidingView` (`behavior="height"` na
Androidzie) zastąpiony jawnym śledzeniem `Keyboard.addListener`
(`keyboardDidShow`/`Hide`) + `Animated.Value` jako dodatkowy `paddingBottom`
na `AppBottomSheet`'s `sheetOuter` — RN-owe `behavior="height"` czasem nie
przelicza się z powrotem poprawnie na Androidzie przy dynamicznie
zmieniającej się wysokości dziecka (nasz `sheet`'s `maxHeight`). Jawny
listener zawsze animuje do 0 na `keyboardDidHide`.

**3. Pole wklejania paragonu za duże — ZROBIONE.** Zwinięte domyślnie (ten
sam wzorzec co "Zapłacono"), `minHeight` też zmniejszony (90→64) gdy
rozwinięte.

**4. Widok miesiąca skacze wysokością między miesiącami — ZROBIONE.**
`getMonthGrid()` (MonthViewModal.tsx) dopełniała siatkę tylko do
najbliższej wielokrotności 7 (4-6 wierszy zależnie od miesiąca) — teraz
ZAWSZE 42 komórki (6 tygodni, maksimum jakiego jakikolwiek miesiąc może
potrzebować), więc wysokość jest stała niezależnie od miesiąca.

**5. Auto-wykrywanie paragonu w schowku + skondensowane "Rozlicz jako" —
ZROBIONE.** Przy każdym świeżym otwarciu "Nowy wydatek" appka sama sprawdza
schowek (heurystyka: długość + wzorzec kwoty), pokazuje baner "Wykryto
możliwy paragon" z Rozpoznaj/X. "Rozlicz jako" (Auto/Stałe/Zmienne/
Jedzenie/Przelew własny) zwinięte za podsumowującym rzędem, ten sam wzorzec
co "Zapłacono" — user: "większość funkcji... rzadko klikam a zajmują sporo
miejsca i chaosu".

**6. Płatności w obcej walucie — ZROBIONE.** User: "jak jest płatność w
obcej walucie niech też od razu dodaje automatycznie... jak obca waluta
niech się nie liczy bezpośrednio tylko po kliknięciu trzeba wprowadzić ile
to w PLN żeby zapisać i wtedy się liczy". `bankIngest.ts`: waluta obca już
NIE wymusza ręcznego przeglądu (tylko nietypowo wysoka kwota dalej to robi,
niezależnie od waluty). `bankCommit.ts`: każdy committowany wydatek/przychód
w obcej walucie dostaje `amount: 0` + `originalAmount`/`originalCurrency`
(pole `originalAmount` już istniało w `MatchExpense`/`amountMatches` jako
hak na dedup, po prostu nigdy nie było zapisywane na `Expense` — teraz
redostarczone powiadomienie o TEJ SAMEJ obcej płatności dalej trafia w
dedup). `AddExpenseModal.tsx`: edycja takiego wydatku pokazuje baner z
oryginałem i wymaga wpisania PLN w polu Kwota żeby zapisać (naturalnie
wymuszone przez `canSave = amount > 0`).

**7. Pionowe etykiety osi Humoru ("Nieprzyjemnie"/"Przyjemnie") renderowały
się połamane — ZROBIONE.** User zrzutem: porozrzucane, nachodzące na siebie
fragmenty zamiast jednego słowa bokiem. Przyczyna: wąski (22px) wrapper +
Text bez własnych wymiarów → Yoga mierzy tekst WEWNĄTRZ tego ograniczenia
nawet przy `alignItems:'center'` (nie tylko `'stretch'`), więc zawijał się
PRZED obrotem. `numberOfLines={1}` samo nie wystarczyło (zweryfikowane —
nadal obcinało z "…"). Fix: jawne `width:110, height:14` na samym Tekście
(Exactly tryb na obu osiach, zero pomiaru).

**Zweryfikowane:** tsc czysty, jest 185/185 (nowe testy dla waluty obcej w
bankCommit.test.ts). Wizualnie przez `expo web`+Playwright (w tym
`navigator.clipboard` z prawdziwymi permissions dla punktu 5, konwersja
wygenerowanych `.webp` ikon dla punktu 1, inspekcja computed style dla
punktu 7). **DO POTWIERDZENIA NA URZĄDZENIU:** smooth powrót sheeta po
klawiaturze (punkt 2), sam `DateTimePickerAndroid`/auth-gate'owane `/login`
(niezweryfikowalne pod `react-native-web`, jak już wcześniej).

## Udostępnianie paragonu przez Android Share Sheet (2026-11-09)

User: "a zrobisz jak w sapp udostępnianie paragonu po share?" — CLAUDE.md's
zasada #5 ("Brak OCR paragonów. Tylko parser tekstu (share-intent z Lidl+:
Select All → Share)") była założona od początku projektu, ale nigdy nie
zbudowana — tylko ręczne wklejanie (FAB/pole w `AddExpenseModal`) istniało
dotąd. Port z `sapp` (`plugins/withReceiptShareIntent.js` +
`shareTextDrain.ts`), dostosowany do architektury sapp2 (osobny ekran
`scan.tsx` w sapp vs. `AddExpenseModal` żyjący lokalnie w
`(tabs)/finances.tsx` w sapp2):

- `plugins/withReceiptShareIntent.js` — nowa natywna `ShareReceiverActivity`
  (`android.intent.action.SEND`, `text/plain`, `Theme.NoDisplay`), zapisuje
  udostępniony tekst do `shared_receipt_text.json` w `filesDir` i
  przekierowuje przez `sapp2://finances` (zamiast sapp's `sapp://expenses/scan`
  — nie ma tu dedykowanego ekranu).
- `src/services/shareTextDrain.ts` — port 1:1, czyta+usuwa ten plik.
- `src/hooks/useShareReceiptLaunch.ts` (NOWY, nie ma odpowiednika w sapp) —
  drenuje na: mount (cold start, timeout 1500ms, ten sam wzorzec co
  `drainBankNotifications`), `AppState` 'active' (powrót z tła), ORAZ
  `Linking`'s 'url' event — ten trzeci trigger jest potrzebny bo w sapp2
  `finances.tsx` MOŻE już być zamontowany (user na innej zakładce) gdy
  przychodzi share, więc sam `AppState` nie wystarcza (appka zostaje
  'active' przez cały czas, Android dostarcza to jako nowy Intent do
  istniejącego taska). Zamontowany raz w `app/_layout.tsx`.
- `src/store/shareReceiptStore.ts` (NOWY) — mały efemeryczny mostek
  (`pendingText`) między drenażem w layout-cie i `(tabs)/finances.tsx`,
  który faktycznie otwiera `AddExpenseModal` i czyści store po skonsumowaniu.
- `AddExpenseModal.tsx` — nowy opcjonalny prop `initialPasteText` +
  `onInitialPasteTextConsumed`: parsuje OD RAZU (bez banera jak
  `clipboardSuggestion` — "Udostępnij" to już wyraźna, celowa akcja usera).

**Zweryfikowane:** tsc czysty, jest 185/185 (bez zmian w testach — czysty
file-IO serwis jak `bankNotificationDrain.ts`, bez dedykowanego testu, ta
sama konwencja). **DO POTWIERDZENIA NA URZĄDZENIU (nie da się tutaj):** cały
przepływ Android Share Sheet → appka (wymaga realnego "Udostępnij" z innej
appki na telefonie) — w szczególności trzeci trigger (`Linking` 'url' przy
appce już aktywnej na innej zakładce), który nie ma odpowiednika do
przetestowania pod `react-native-web`/Playwright.

## Przycisk "+" Tagów nachodził na FAB wklejania (2026-11-09)

User zrzutem z `AddExpenseModal`: czarny "+" Tagów (ostatnia sekcja body) i
biały pływający `pasteFab` (zakotwiczony `bottom:'100%'` nad stopką,
niezależnie od scrolla body) wizualnie się nakładały — body miało za mało
zarezerwowanego miejsca pod ostatnią sekcją. Fix: `lastSectionClearsFab:
{ marginBottom: 72 }` na sekcji Tagów (48 wysokość FAB-a + 12 jego
marginBottom + zapas). Zweryfikowane zrzutem z `expo web`+Playwright — czysty
odstęp między przyciskami.

## Dashboard: usunięte streaki + "Jedzenie PLN/dzień" (2026-11-09)

User: "wywalimy streaki zastąpimy je tak że kafelek NOW... będzie x2 szerszy
a na drugiej połowie damy coś innego" → odpowiedział "zostaw pusty kafelek"
(lewa połowa Rzędu 1 pusta, prawa = poszerzony kafelek "Teraz"/hot event,
`span={2}` zamiast `span={1}`). "Jedzenie PLN/dzień" w Rzędzie 3 → "Usunąć
całkiem" (user wybrał wprost) — `#JedzeniePerMiesiąc` dostał cały rząd
(`span={4}`), `onOpen('foodMonth')` już otwierał ten sam `WydatkiModal`, więc
nic się nie traci.

**Ważne, żeby nie zostawić dead-endu**: kafle Woda/Słodycze/Trening były
JEDYNYM wejściem do `HabitsModal` (odhaczanie nawyków, `habitsStore.ts`) —
usunięcie ich z Dashboardu bez przeniesienia gdzie indziej zablokowałoby całą
funkcję. Przeniesione do `app/(tabs)/daily.tsx`, nowy rząd "Nawyki" w dole
już istniejącego, luźnego `flex:1` "Ćwiczenia" (osobny `TouchableOpacity`, nie
`Tile`'s własny `onPress` — tap na "Ćwiczenia" wyżej nie powinien otwierać
modala o nawykach).

**Zweryfikowane:** tsc czysty, jest 185/185. Wizualnie `expo web`+Playwright
(z tymczasowym `.env` z format-poprawnym, ale FAŁSZYWYM kluczem Firebase —
inaczej appka cała pada na `auth/invalid-api-key` zanim cokolwiek się
wyrenderuje; `.env` gitignored, nie trafia do repo, klucz nieużywalny do
niczego poza ominięciem tego jednego crasha przy lokalnym podglądzie).
Dashboard: lewa połowa Rzędu 1 realnie pusta (czarne tło, bez karty),
poszerzony kafelek "Teraz" po prawej; #JedzeniePerMiesiąc zajmuje cały Rząd
3. Daily: nowy rząd "Nawyki" pod "Ćwiczenia" renderuje się poprawnie, choć
zostaje sporo pustej przestrzeni między nimi w tym luźnym `flex:1` rzędzie —
kosmetyczne, nie błąd. **DO POTWIERDZENIA NA URZĄDZENIU:** realny wygląd na
prawdziwym telefonie (ten sam ciągły gap sapp2-owej weryfikacji web-only).

## Zakładka "Praca" — port z sapp (2026-11-09)

User: "potem lecimy z zakładką Praca", potem dopytany o zakres (prosty start vs
pełny port) wybrał **"Pełny port z sapp od razu"**. Nowy satelicki ekran
`app/work.tsx` (wejście: kafelek "Praca" w Finanse, teraz REALNY zamiast
`StatTile value={null}`).

**Co jest 1:1 z sapp** (pełna funkcjonalność, nowe UI pod sapp2's styl):
- Wielu pracodawców (`Employer[]`), każdy z własnym trybem (kalendarz:
  prefiks tytułu/kolor eventu, albo ręczny: pensja÷godziny wprost), własnymi
  nadpisaniami (stała stawka / nadpisanie godzin / nadpisanie kwoty wypłaty),
  potwierdzonymi miesiącami, listą wykluczonych ze średniej.
- Dopasowywanie realnych wypłat z `expensesStore` do docelowego miesiąca
  (`paycheckTargetMonth` — "WYPŁATA ZA <miesiąc>" w tytule, albo zaliczka
  wsteczna gdy brak nazwy miesiąca), godziny z kalendarza przez
  prefiks/kolor (`isWorkEvent`, parsowanie zakresu godzin Z TYTUŁU eventu,
  np. "[JD] 10:00-21:00 (11h)", nie tylko z czasów samego eventu).
  Ukrywanie starych pracodawców (dane zostają, łączne statystyki je pomijają).
- Historia wypłat per pracodawca z akcjami "Potwierdź" (miesiąc wchodzi do
  `confirmedMonths`, średnia zaczyna liczyć się z potwierdzonych zamiast
  zgadywać) i "Wyklucz ze średniej" (`Toggle`, per miesiąc).

**Świadomie NIE portowane** (udokumentowane w `src/types/work.ts`, nie
przeoczenie): `WorkShift` (ręczne zmiany/"clock in-out" bez kalendarza) i
sapp's żywy, sekundowy licznik zarobków (`useWorkEarnings.ts`'s `setInterval`
1Hz + aktywna zmiana TERAZ + powiadomienia początek/koniec zmiany) — osobna,
znacznie większa funkcja (sapp's własna historia: ten licznik kiedyś SAM
powodował realny lag przez wymuszone re-rendery co sekundę). Zamiast tego
`utils/workRate.ts`'s `computeWorkRate()` — statyczna funkcja z TĄ SAMĄ
kolejnością pierwszeństwa stawek (nadpisanie → średnia z wypłat → potwierdzone
miesiące → fallback godzin/poprzedni miesiąc → tryb ręczny), bez tickera.
Też pominięte: `monthRateOverride` (nadpisanie "tylko na ten miesiąc" — rzadki
edge case), `fixedVariable.ts`'s `workFixedProgress` (pasek "zarobki pokrywają
stałe wydatki" na dashboardzie, zależny od żywych zarobków).

Architektura **celowo prostsza niż sapp**: `Employer[]` + `activeEmployerId`
to JEDYNE źródło prawdy (`store/workStore.ts`) — sapp ma `Employer` jako
warstwę NAD osobnym, mirrorowanym `WorkSettings` (bo ~17 miejsc w sapp czyta
`workSettings.workPrefix` bezpośrednio, bez pojęcia o liście pracodawców).
sapp2 nie ma ŻADNEGO takiego dotychczasowego konsumenta (Praca nie istniała
w sapp2 przed tą rundą), więc cała mirrorująca otoczka (`setActiveEmployer`/
`syncActiveEmployerFromSettings`/migracja z legacy) jest zbędna — pełny opis
w `src/types/work.ts`.

**Zweryfikowane:** tsc czysty, jest 229/229 (44 nowe testy: `workEvents.ts`/
`paycheck.ts`/`workSummary.ts` porty 1:1 sapp's testów + nowy `workRate.test.ts`
dla `computeWorkRate`'s kolejności pierwszeństwa, wszystkie 8 gałęzi
sprawdzone). Wizualnie `expo web`+Playwright (tymczasowy fikcyjny klucz
Firebase, patrz commit wyżej) — ekran pusty/z pracodawcą/z rozwiniętymi
nadpisaniami, kafelek "Praca" w Finanse pokazuje realną stawkę.
**DO POTWIERDZENIA NA URZĄDZENIU:** cały przepływ z prawdziwym kalendarzem +
prawdziwymi wypłatami z banku (parser tytułów zmian/dopasowanie miesięcy nie
miał tu żadnych realnych danych do przetestowania, tylko fixture'y w testach).

## Zakładka "Pojazdy" — port z sapp, ULEPSZONY (2026-11-09)

User: "musimy zrobić zakładkę pojazdy i produkty, zależy mi na monitoringu jak w
sapp tylko lepszym... aktualny przebieg, cena i ilość litrów czy LPG czy benzyna
czy co tam [to będzie w kreatorze pojazdu co pije]... rower... jakie części
zmieniałem... żeby można było podpiąć np. że to paliwo i domyślnie pod pojazd X,
tak samo pod rower że kupuję coś i ma tag rower". ("Produkty" już istniało —
`ProductsModal`/pamięć cen od Fazy 2.1 — link do niego teraz obok nowego linku
"Pojazdy" w Finanse's "Jedzenie · kategorie" tile.) Nowy satelicki ekran
`app/vehicles.tsx`.

**Port z sapp** (`src/utils/vehicleMatch.ts`): `expenseMatchesVehicle`
(dopasowanie wydatku do pojazdu przez tag / prefiks `#tag`/`[T]` w notatce /
dla WYZNACZONEGO głównego samochodu — generyczne "wygląda jak paliwo"),
`mainCarId`, `summarizeVehicle`, `vehicleYearSummary` (12 mies. vs poprzednie
12 mies.), `maintenanceDueMonths`/`maintenanceDueLabel`/`maintenancePresets`
(kind-aware: rower dostaje "Smarowanie łańcucha", auto "Klocki hamulcowe"),
`costPerKm`.

**ULEPSZENIE względem sapp (nie tylko port)**: sapp trzyma `OdometerReading`
({date,km}) ZUPEŁNIE osobno od wydatków na paliwo — nie wie ile litrów wlano
przy którym przebiegu, więc nie da się policzyć realnego zużycia. Nowy
`FuelLog` (`src/types/vehicles.ts`) zapisuje przebieg+typ paliwa+litry+kwotę
RAZEM, jednym "Zatankuj" w ekranie — i tworzy prawdziwy, otagowany `Expense`
(`src/services/vehicleFuelLog.ts`), więc wpada w ISTNIEJĄCE agregaty Finansów
za darmo. To odblokowuje NOWĄ funkcję niemożliwą w sapp: `avgFuelConsumption`
(L/100km między kolejnymi tankowaniami TEGO SAMEGO typu paliwa — ważne dla
pojazdów dwupaliwowych jak LPG+benzyna) i `currentOdometer` (max km ze
WSZYSTKICH odczytów, łączonych z `fuelLog`+samodzielnym `odometerLog`).

**"Kreator pojazdu"** = progresywne ujawnianie pól w JEDNYM formularzu wg
wybranego rodzaju (ten sam wzorzec co `AddExpenseModal`), nie osobny
wielostronicowy wizard: sekcja "Co pije" (Benzyna/Diesel/LPG/Elektryczny,
wielokrotny wybór — dwupaliwowe auto) i "Główny samochód" znikają całkiem dla
roweru/innego. Tag auto-sugerowany ze slugified nazwy, edytowalny — to ten
sam tag co user wpisuje w polu Tagi w `AddExpenseModal`, zero nowego UI tam
potrzebne (sapp2 NIE dotyka `Expense.vehicleId` jak sapp, dopasowanie
wyłącznie przez tag).

**Zweryfikowane:** tsc czysty, jest 266/266 (37 nowych testów `vehicleMatch.
test.ts` — porty 1:1 sapp's testów + nowe dla `currentOdometer`/
`avgFuelConsumption`). Wizualnie `expo web`+Playwright, w tym pełny przepływ
"Zatankuj" (wypełniony formularz → zapisane tankowanie → przebieg/zł-ten-
miesiąc na Statystykach faktycznie się zaktualizowały, wpis widoczny w
historii z przyciskiem usuń). **DO POTWIERDZENIA NA URZĄDZENIU:** realny
wygląd/dotyk na telefonie (ten sam ciągły gap web-only weryfikacji).

## Finanse: "Najbliższa opłata" → "Odliczanie"; Praca form uproszczony (2026-11-09)

User zrzutem z Finansów: "zamiast tego kafelka po prawej zróbmy odliczanie i
tam będzie pokazywać ile dni do eventu, że wybieram event kalendarza i
pokazuje dni ile potem godzin a potem minut" — martwy `StatTile value={null}`
("Najbliższa opłata", appka nie ma store'a "bills") zamieniony na realną
funkcję: user RĘCZNIE wybiera JEDEN event z kalendarza (nowy picker w
`AppBottomSheet`, `src/store/countdownStore.ts` pamięta wybór), kafel liczy
do niego w dół, coraz drobniejsza jednostka w miarę zbliżania się ("3 dni 3h"
→ "3h 30m" → "20 min", `src/utils/countdown.ts`). Tick co 60s (NIE co
sekundę — appka świadomie unika żywych tickerów po historii lagu w sapp).

**"Dodawanie pracodawców chujowe, wszystko ma być automatycznie jak w sapp...
godziny z kalendarza, wypłata z finansów musi być po [prefiksie]"** —
`app/work.tsx`'s "Tryb liczenia" kard WCZEŚNIEJ pokazywał WSZYSTKIE pola
naraz (prefiks+kolor+pensja+godziny) jak gdyby wszystkie trzeba było ręcznie
wypełnić, mimo że `computeWorkRate` i tak liczy wszystko samo z samego
prefiksu. Uproszczone: tryb Kalendarz pokazuje TYLKO prefiks + jawny opis
("appka sama policzy godziny z kalendarza i dopasuje wypłaty z Finansów po
tym prefiksie") — pensja/godziny/kolor przeniesione do zwiniętych
"Nadpisania" jako jawnie opisane wartości ZAPASOWE (liczą się tylko dopóki
nie ma jeszcze realnej wypłaty/zmiany do policzenia). Tryb Ręczny bez zmian
(tam pensja/godziny SĄ jedynym wejściem, zostają widoczne od razu).

**Zweryfikowane:** tsc czysty, jest 272/272 (6 nowych testów
`countdown.test.ts`). Wizualnie `expo web`+Playwright — kafelek "Odliczanie"
renderuje się, picker otwiera się z poprawnym stanem pustym, uproszczony
formularz Pracy renderuje się (Nadpisania zwinięte, opis automatyzacji
widoczny). **DO POTWIERDZENIA NA URZĄDZENIU:** picker z realnymi
wydarzeniami kalendarza (pusty kalendarz tutaj, nic do wybrania), tick co
60s na żywym urządzeniu.

## Import danych z sapp (finanse/paragony + humor) (2026-11-09)

User: "musimy dodac zeby eksport zrobic z sapp danych do sapp2 - głównie
zależy mi na finansach i paragonach wstecz oraz humor". sapp i sapp2 to
OSOBNE projekty Firebase (różne `projectId`), więc appka nie może po prostu
sama sięgnąć po dane sapp — ale sapp JUŻ ma gotowy eksport (Ustawienia →
Dane → "Kopia zapasowa" → `backupService.ts`'s `exportSnapshotToFile()`,
Share Sheet → plik JSON), zero zmian w sapp było potrzebne. Zbudowana tylko
POŁÓWKA importu w sapp2:

- Nowy ekran `app/import-sapp.tsx` (Ustawienia → Finanse → "Importuj dane z
  sapp") — textarea do wklejenia treści wyeksportowanego pliku (user otwiera
  go gdziekolwiek wylądował — mail/Drive/Pliki — zaznacza całość, kopiuje;
  ten sam paste-w-textarea wzorzec co parser paragonów). Pierwotnie świadomie
  bez `expo-document-picker` — **okazało się za wąskie, DOŁĄCZONE niżej**
  ("Import z sapp — wybór pliku JSON bezpośrednio").
- `src/services/dataImportFromSapp.ts` — parsuje `cloud.expenses`/
  `cloud.mood` z eksportu (JEDYNE dwa bloki, reszta — kalendarz/zadania/
  subskrypcje/praca/pojazdy — ŚWIADOMIE pomijana, sapp2 ma te podsystemy
  własne, mieszanie starych danych byłoby zgadywaniem), mapuje na sapp2's
  nieco inny schemat Expense/MoodEntry (sapp's `category` enum → dodatkowy
  tag, np. `groceries`→`spożywcze`, `salary`→`wypłata` — ta sama etykieta co
  bank-ingest już używa; `payer` wolny tekst → `'me'`/`'partner'` przez
  heurystykę "ja" vs cokolwiek innego; waluta obca nieprzeliczona →
  `amount:0` + `originalAmount`/`originalCurrency`, ta sama konwencja co
  Runda 13's bank-commit), wstawia offline-first przez istniejące store'y.
  DEDUP po id (prefiks `sapp_` + oryginalny id sapp) — bezpieczne odpalić
  import tego samego pliku wielokrotnie, nic się nie zdubluje.

**Zweryfikowane:** tsc czysty, jest 283/283 (11 nowych testów
`dataImportFromSapp.test.ts` — mapowanie pól, dedup, waluta obca, payer,
pozycje paragonu, pusty/niepoprawny JSON). Wizualnie `expo web`+Playwright —
pełny przepływ end-to-end z przykładowym payloadem: wklej→Importuj→"2
nowych/1 nowych"→Finanse's Saldo i Ostatnie transakcje faktycznie
odzwierciedlają zaimportowane dane. **DO POTWIERDZENIA NA URZĄDZENIU:**
realny eksport z prawdziwego sapp (tu tylko ręcznie sklecony przykładowy
payload — prawdziwy plik może mieć pola/kształty nieprzewidziane w testach).

## Poprawka: "Odliczanie" miało zastąpić DASHBOARD, nie Finanse (2026-11-09)

User: "niee Najbliższa opłata zostaje, mówiłem o tym kafelku po prawej
finansów ostatnich na dashboardzie xdd o tym pln per dzień czy coś" —
pierwotna prośba (punkt wyżej, "Finanse: 'Najbliższa opłata' →
'Odliczanie'") źle zrozumiana: user miał na myśli Dashboard's Rząd 4,
prawy kafel "Bezpieczne wydatki" (unit "pln / dzień", obok "Ostatnie
transakcje"), NIE Finanse's "Najbliższa opłata". Naprawione:

- `app/(tabs)/finances.tsx` — CAŁKOWICIE cofnięte do stanu sprzed poprzedniej
  rundy (`git diff 89f1b2a~1 89f1b2a -- app/\(tabs\)/finances.tsx | git
  apply -R`, czysty odwrót bez ręcznego grzebania) — "Najbliższa opłata"
  wraca jako `StatTile value={null}` stub, zero śladu kafelka odliczania.
- `app/(tabs)/index.tsx`/`src/ui/DashboardScreen.tsx` — "Bezpieczne wydatki"
  (balance/dni-do-końca-miesiąca/dzisiejsze-wydatki, `DashData.safe`)
  USUNIĘTE CAŁKOWICIE razem z martwym kodem który je liczył (nigdzie indziej
  się nie pokazywało) — w jego miejscu DOKŁADNIE ten sam mechanizm
  odliczania co wcześniej błędnie trafił do Finansów (`countdownStore.ts`/
  `utils/countdown.ts` bez zmian, tylko przeniesiony konsument).

**Zweryfikowane:** tsc czysty, jest 283/283 (bez zmian w testach — czysty
przenosiny UI, logika odliczania już przetestowana w `countdown.test.ts`).
Wizualnie `expo web`+Playwright — Finanse pokazuje z powrotem "Najbliższa
opłata", Dashboard's Rząd 4 prawy kafel to teraz "Odliczanie" dokładnie w
miejscu gdzie była "Bezpieczne wydatki", picker otwiera się poprawnie.

## Zakładka "Stałe opłaty" / Subskrypcje — port z sapp (2026-11-09)

User: "czy w sapp mozemy eksportować szablony te do łapania powiadomien i
stałych? Zeby przeniesc je do sapp2? I wtedy w kafelku tam w stałych opłatach
zaznaczyć kiedy co musimy opłacić itp?" Pełny opis portu/ulepszeń/świadomych
cięć w `ARCHITECTURE.md` §"SUBSKRYPCJE / 'Stałe opłaty' [PE]" — tu tylko
skrót:

- Nowy satelicki ekran `app/subscriptions.tsx` (ten sam wzorzec co
  `work.tsx`/`vehicles.tsx`) — dodawanie/edycja/usuwanie, auto-roll zaległych
  płatności i auto-wyłączanie subskrypcji z wygasłym czasem trwania przy
  wejściu na ekran (cicho, bez pytania — port sapp's decyzji).
- `src/types/subscriptions.ts`/`src/store/subscriptionsStore.ts` — port
  sapp's `Subscription`, UPROSZCZONY (bez `category`/`currency`, patrz plik).
- `src/utils/recurringBills.ts` rozszerzony o `advanceNextBillingDate`/
  `rollOverdueSubscription`/`isDurationExpired` (porty 1:1 sapp, day-overflow-
  safe) + nowe `upcomingSubscriptions`/`nextDueSubscription`.
- `src/utils/dateMath.ts` (NOWY) — `addMonthsClipped`/`addYearsClipped`
  wydzielone z `vehicleMatch.ts` (potrzebne drugi raz), ten plik teraz
  importuje stamtąd zamiast mieć własną kopię.
- Finanse's "Najbliższa opłata" `StatTile` — REALNA (dni do najbliższej
  aktywnej subskrypcji, tap → `/subscriptions`), wcześniej na stałe
  `value={null}`.
- Dashboard's "Najbliższe eventy" — nowe `kind:'bill'` wpisy (typ już
  istniał w `DashData.upcoming`/`DashboardScreen.tsx`, nic go dotąd nie
  zasilało) dla subskrypcji płatnych w ciągu 14 dni, z kwotą (`Price`), tap →
  `/subscriptions`.
- **Świadomie NIE portowane** (pełne uzasadnienie w `src/types/
  subscriptions.ts`): cała bank-auto-matching inteligencja sapp's
  `subscriptionAuto.ts` (dopasowanie powiadomień, martwa-sub detekcja,
  zmiana ceny), `detectRecurringBills` (auto-sugestia z historii wydatków),
  realne lokalne powiadomienia-przypomnienia (`reminderDaysBefore` zapisane,
  nic go jeszcze nie planuje jako push).
- **Eksport szablonów z sapp** — sapp's `backupService.ts` JUŻ eksportuje
  `cloud.subscriptions` w pełnym snapshocie (nic do zmiany po stronie sapp).
  Rozszerzenie `dataImportFromSapp.ts` o `cloud.subscriptions` ŚWIADOMIE
  odłożone na kolejną rundę (nie było w pierwotnym ASKu o import "głównie
  finanse/paragony/humor", a sapp's `nextBillingDate` z przeszłości
  wymagałaby przemyślenia auto-rollu przy imporcie).

**Zweryfikowane:** tsc czysty, jest 298/298 (15 nowych testów w
`recurringBills.test.ts` — porty 1:1 sapp's testów dla
`advanceNextBillingDate`/`isDurationExpired`/`rollOverdueSubscription` +
nowe dla `upcomingSubscriptions`/`nextDueSubscription`). Wizualnie `expo
web`+Playwright, pełny przepływ end-to-end: pusty stan → wypełniony
formularz → dodana subskrypcja z poprawnym kolorem pilności ("za 5 dni",
pomarańczowy) → Finanse's kafelek pokazuje realne "5 dni" → Dashboard's
"Najbliższe eventy" pokazuje "Netflix" z kwotą "−55,00" w dniu "sob.".
**DO POTWIERDZENIA NA URZĄDZENIU:** realny dodaj/edytuj/usuń na telefonie,
auto-roll po realnym upływie czasu (symulowane tylko przez testy jednostkowe
z fake timerami, nie na żywej instalacji).

## Bug: "Wypłata z pracy" w przeglądzie banku nie łapała się do stawki (2026-11-09)

User (ze zrzutem ekranu Pracy, stawka 0.00 zł/h mimo "Aktywny pracodawca" i
80h w kalendarzu): "Tam problem zaznaczyłem w potwierdzeniach ze to wypłata
ale nie mialem jak prefiksu itp ze to JD i mi nie lapie".

**Przyczyna**: przełącznik "Wypłata z pracy" w `app/bank-review.tsx` istniał
od ZANIM Praca w ogóle miała zakładkę — dawał tylko generyczny tag
`'wypłata'` (`src/services/bankCommit.ts`). `utils/paycheck.ts`'s
`isPaycheck()` (którą czyta `computeWorkRate` do liczenia stawki) wymaga
TAGA PASUJĄCEGO DO PREFIKSU KONKRETNEGO PRACODAWCY (`Employer.workPrefix`,
np. "[JD]") — appka nigdzie nie dawała gdzie ten prefiks wpisać przy
zatwierdzaniu przelewu, więc generyczne "wypłata" nigdy nie trafiało.

**Naprawione**:
- `PendingBankTx`/`BankIngestHistoryEntry` (`bankQueueStore.ts`) — nowe pole
  `paycheckEmployerId`.
- `app/bank-review.tsx` — włączenie przełącznika wiąże wypłatę z aktywnym
  pracodawcą (albo jedynym, gdy jest tylko jeden); przy >1 pracodawcy chipy
  do wyboru którego; hint gdy user jeszcze nie ma żadnego pracodawcy w
  Pracy.
- `src/services/bankCommit.ts` — tag `workPrefix` dopasowanego pracodawcy
  dołącza się OBOK generycznego `'wypłata'` (ten zostaje, używany też przez
  `dataImportFromSapp.ts`).
- `src/utils/paycheckSenders.ts` — DOŁĄCZONA pamięć nadawca→pracodawca
  (`rememberPaycheckSenderEmployer`/`knownPaycheckSenderEmployer`), żeby
  kolejny przelew od tego samego nadawcy (ręczny przegląd ALBO autopilot,
  `bankIngest.ts`) od razu podpowiedział właściwego pracodawcę, nie tylko
  "to jest wypłata".

**Dla usera**: ten konkretny, JUŻ zaksięgowany przelew (z zanim poprawka
weszła) trzeba poprawić ręcznie — otworzyć go w Finansach i dopisać tag
"[JD]" (dokładnie jak w polu "Prefiks" w Pracy, wielkość liter nie ma
znaczenia) do istniejących tagów. Każdy KOLEJNY przelew oznaczony jako
wypłata w przeglądzie banku złapie się automatycznie.

**Zweryfikowane:** tsc czysty, jest 302/302 (4 nowe testy w
`bankCommit.test.ts` — tag prefiksu dołącza się/nie dołącza gdy brak
pracodawcy lub prefiksu, pamięć nadawca→pracodawca). Wizualnie `expo
web`+Playwright, pełny przepływ end-to-end: dodanie pracodawcy "Jdsport" z
prefiksem "[JD]" (rate 0.00, "Historia wypłat" pusta) → w Płatnościach z
banku zaznaczenie przychodu 3000 zł jako "Wypłata z pracy" → Zatwierdź →
Praca pokazuje "Historia wypłat" z wpisem 2026-10/3000.00 zł i realną
stawkę 17.86 zł/h zamiast 0.00.

## Dashboard: #JedzeniePerMiesiąc — kształt słupków + więcej miesięcy (2026-11-09)

Dwie drobne poprawki do tej samej kafli, oba z zrzutów ekranu usera:

- **"ten kafelek lepiej biały ogarnąć bo dziwnie wygląda da się lepiej?"** —
  gdy bieżący miesiąc jest zarazem maksimum (częsty przypadek), `Bars`
  (`src/ui/layout.tsx`) skalował go do RÓWNO 100% wysokości, zaokrąglone na
  wszystkich rogach — wyglądał jak płaski biały placeholder, nie słupek
  wykresu. Naprawione: 13% headroom w skali (najwyższy słupek już nie
  dotyka sufitu kafla) + zaokrąglenie TYLKO górnych rogów (słupek "wyrasta"
  z dołu jak w klasycznym bar-chart).
- **"jak jest średnia jedzenia z innych miesięcy to możesz tam zrobic zeby
  bylo ich trochę więcej bo wydluzylismy kafelek a tyle zostało samo
  miesięcy"** — kafel dostał pełną szerokość (span 4) przy wcześniejszym
  usunięciu "Jedzenie PLN/dzień" (patrz wyżej), ale liczba słupków (4)
  została ta sama co przy wąskim kaflu (span 3), zostawiając pustą
  przestrzeń. `foodByMonth(expenses, 6, now)` w `app/(tabs)/index.tsx`
  (było 4) — 6 bezpiecznie mieści się w `MONTH_SHORT`'s 12 unikalnych
  etykietach bez kolizji roku.

**Zweryfikowane:** tsc czysty, jest 302/302 (obie poprawki czysto
wizualne/parametr liczbowy, bez zmian w logice danych). Wizualnie `expo
web`+Playwright — odwzorowane dane usera (0/0/63/169) i dodatkowo 6
miesięcy z 4-cyfrową kwotą (sprawdzenie że nic nie nachodzi na węższym
ekranie).

## Import z sapp — wybór pliku JSON bezpośrednio (2026-11-09)

User: "daj w imporcie danych możliwość przesłania pliku json bo na tamtym
koncie wkleić a ja mam to jako plik" — poprzednia wersja (wyżej, "Import
danych z sapp") miała WYŁĄCZNIE wklejanie treści ręcznie, świadomie bez
`expo-document-picker` jako "zero nowej zależności". Ta decyzja okazała się
za wąska — user ma plik, nie zawsze wygodnie/możliwie skopiować całą jego
treść (np. na innym koncie/urządzeniu). Dodane:

- `expo-document-picker` (NOWA zależność natywna, `npx expo install`) —
  **wymaga nowego buildu APK**, nie zadziała samą OTA/JS-bundle aktualizacją
  (ten sam reżim co każdy nowy natywny moduł, CLAUDE.md §2 dotyczy
  permisji, ale konsekwencja "trzeba przebudować" jest analogiczna).
  Storage Access Framework na Androidzie — ŻADNE nowe uprawnienie w
  `app.json` nie jest potrzebne (user wybiera plik w systemowym UI, appka
  dostaje tylko TEN jeden URI).
- `app/import-sapp.tsx` — nowy przycisk "Wybierz plik" obok "Wklej ze
  schowka", wypełnia TĘ SAMĄ textarea (user dalej widzi/może poprawić treść
  przed "Importuj" — zero nowej ścieżki importu, tylko drugi sposób
  wypełnienia pola). Odczyt: `FileSystem.readAsStringAsync` (native) albo
  `asset.file.text()` (web — `expo-document-picker`'s web-only `File`,
  `readAsStringAsync` nie ogarnia tam `blob:` URI).

**Zweryfikowane:** tsc czysty, jest 302/302 (bez nowych testów — czysto UI/
I-O, `importSappPayload` sama logika niezmieniona, już pokryta). Wizualnie
`expo web`+Playwright: wybór przykładowego pliku JSON przez systemowy file
chooser → textarea wypełniona → Importuj → "2 nowych/1 nowych", identycznie
jak przy wklejaniu. **DO POTWIERDZENIA NA URZĄDZENIU:** nowy build APK
(dependency natywna), realny plik wybrany z Plików/Drive na Androidzie
(tu tylko web codepath zweryfikowany realnie — natywny `FileSystem.
readAsStringAsync(uri)` to już istniejący, sprawdzony wzorzec z
`shareTextDrain.ts`, ale nie z TĄ konkretną kombinacją URI z document-
pickera).

## Bug: import z sapp "złapał całą apkę", + redesign kafla "Teraz" (2026-11-09)

User: "Dane sie nie zaczynały złapało cała apke i tyle xd. Nawet nie pokazuje
wczytywanie danych itp." — realny (duży) eksport z sapp zawieszał appkę przy
imporcie, bez żadnego spinnera. DWIE osobne przyczyny, obie naprawione:

1. **`addExpense`/`addEntry` wołane W PĘTLI, po jednym wpisie** (`dataImportFromSapp.ts`) —
   każde wywołanie kopiowało CAŁĄ rosnącą tablicę store'a (`[...state.expenses, e]`)
   I wyzwalało OSOBNY `persist` zapis do AsyncStorage (pełna serializacja JSON
   za każdym razem). Dla eksportu liczącego setki/tysiące wpisów to O(n) pełnych
   zapisów na dysk w jednej synchronicznej pętli, bez oddania sterowania JS
   threadowi — appka wygląda jak zawieszona, bo dosłownie jest. Naprawione:
   `expensesStore.ts`/`moodStore.ts` dostały `addExpenses`/`addEntries`
   (wsadowe, JEDEN `set()` dla N elementów), `dataImportFromSapp.ts` mapuje
   wszystko do tablic najpierw, wywołuje batch RAZ na końcu. Regression-guard
   testy w `dataImportFromSapp.test.ts` pilnują, żeby import nie wrócił do
   pętli pojedynczych wywołań (manualny monkeypatch zamiast `jest.spyOn` — ten
   drugi "wycieka" między testami przez to jak zustand's `set()` kopiuje
   zaszpiegowane funkcje do nowych obiektów stanu, patrz komentarz w teście).
2. **Duży plik trafiał wprost do kontrolowanej `TextInput`** (`app/import-sapp.tsx`)
   — RN-owy multiline `TextInput` z megabajtami tekstu sam w sobie potrafi
   zawiesić UI thread (miara/layout tekstu przy każdym renderze). Plik
   wybrany przyciskiem trzyma się teraz w osobnym stanie `filePayload` (poza
   drzewem renderowanego tekstu) — ekran pokazuje kompaktową kartę "nazwa +
   rozmiar" zamiast całej treści. Wklejanie (mniejsze, user widzi co wkleja)
   zostaje w `TextInput` bez zmian.
   Dodatkowo: przycisk "Importuj" dostał stan `importing` (disabled + spinner
   + "Importuję…"), a sama ciężka praca jest odroczona o jedną klatkę
   (`setTimeout(…, 30)`), żeby React zdążył namalować spinner PRZED
   synchronicznym parsowaniem — poprzednio `setImporting(true)` i ciężka praca
   leciały w tej samej klatce, spinner nigdy by się nie zdążył pokazać.

**Zweryfikowane:** tsc czysty, jest 305/305 (3 nowe regression-guard testy).
Wizualnie `expo web`+Playwright: wybór pliku pokazuje kompaktową kartę (nie
textarea), import kończy się poprawnie ("2 nowych/1 nowych"). **DO
POTWIERDZENIA NA URZĄDZENIU:** realny, DUŻY eksport z prawdziwego sapp (tu
tylko mały przykładowy plik — prawdziwy test wymaga faktycznie dużego pliku,
którego nie da się łatwo zasymulować w tym środowisku).

---

User (ten sam zrzut ekranu co dashboard-bar, drugi punkt): "ten kafelek w
prawym górnym bialy edytoj tak ze zamiast tej kropki czarnej jest ten badge
po proefiksie jakby a po lewej w lewym górnym jest godzina i czas ogólnie a
po środku wiecej tekstu sie niech zmieści." Dashboard's "Teraz" kafel
(`DashboardScreen.tsx`, Rząd 1) przeprojektowany:

- `PulseDot` (pulsująca kropka, prawy górny róg) USUNIĘTA — jej miejsce
  przejmuje tag prefiksu eventu (np. "PUR"/"JD"), ten sam róg
  (`nextTagCorner`).
- Godzina ("za 2h"/"jutro 08:00"...) przeniesiona z wyśrodkowanego stosu do
  LEWEGO górnego rogu (`nextWhenCorner`).
- Oba teraz `position: absolute` — nie zajmują miejsca w przepływie, więc
  tytuł (jedyne dziecko "w przepływie") dostaje całą wysokość kafla dla
  siebie: `numberOfLines` 1→2 (było ograniczone do 1 linii gdy był tag).
  `paddingTop: 30` (było 14) + `minHeight: 96` — rezerwuje miejsce na róg z
  godziną/tagiem, żeby wyśrodkowany tytuł nigdy na nie nie nachodził
  niezależnie od długości tekstu/wysokości kafla (pierwsza wersja BEZ tego
  paddingu miała realne nachodzenie tytułu na badge, złapane dopiero na
  screenshocie).

**Zweryfikowane:** tsc czysty, jest 305/305 (czysto wizualna zmiana, bez
zmian w logice danych). Wizualnie `expo web`+Playwright — odwzorowany
dokładny tytuł/tag z zrzutu usera (3-liniowy, "PUR") BEZ nachodzenia, oraz
osobno krótki tytuł bez tagu ("Siłownia").

## Popup Wydatki: nawigacja miesiącami + klikalne transakcje (Zmienne/Stałe/Jedzenie) (2026-11-09)

User: "W wydatki zmienne i jedzenie nie moge edytowac tam i klikać co jest
zmienna a co nie oraz nie moge sprawdzać innych miesiecy i przełączać widoku
per dzień miesiąc tydzien". Doprecyzowanie (AskUserQuestion): Dzień/Tydzień
ŚWIADOMIE odłożone — "Tylko miesiąc nawigowalny (strzałki wstecz/w przód),
bez dzień/tydzień na razie", żeby nie zgadywać dokładnej semantyki.

- **Nawigacja miesiącami** — `WydatkiModal.tsx` przebudowany: zamiast
  dostawać gotowe `food`/`fixed`/`variable`/`month` z ekranu-wołającego,
  dostaje `expenses`+`today` i SAM liczy `computeWydatkiData` dla
  wewnętrznego `monthOffset` (strzałki ‹ ›, resetowane do 0 przy każdym
  otwarciu). Dashboard/Finanse pod spodem ZAWSZE dalej liczą bieżący
  miesiąc — nawigacja w popupie nic tam nie zmienia. `>` zablokowane przy
  `monthOffset >= 0` (appka nie ma danych z przyszłości).
- **Klikalne transakcje w Stałe/Zmienne** — `bucketTransactions`
  (`utils/fixedVariable.ts`) ISTNIAŁA od dawna, w pełni przetestowana,
  nigdy nie podpięta do żadnego ekranu ("backend gotowy, UI zapomniane").
  `FixedBreakdownCard`/`VariableBreakdownCard` dostały nową sekcję
  "Wszystkie transakcje · stuknij, żeby przeklasyfikować" — każda
  transakcja osobno, stuknięcie otwiera `AddExpenseModal` z jej "Rozlicz
  jako" (Stałe/Zmienne/Jedzenie/Transfer — JUŻ istniejący mechanizm, nie
  nowy). Ręcznie przeklasyfikowane (`fvOverride`) dostają małą ikonkę
  ołówka.
- **Klikalne pozycje w Jedzenie** — `FoodCategoryItemsModal`'s wiersze
  (dotąd tylko do wglądu) też tappable — otwierają RODZICA (cały paragon),
  ten sam mechanizm.
- Wszystkie trzy bubblują przez nowy `onEditExpense` prop WydatkiModal'a do
  ekranu-wołającego (Dashboard/Finanse) — oba już miały
  `editingExpense`/`AddExpenseModal` dla "Ostatnie transakcje", to TEN SAM
  mechanizm, nie drugi. AddExpenseModal STACKUJE się na wierzchu (ten sam,
  już istniejący, zweryfikowany wzorzec co TransactionsModal→edycja —
  sprawdzone zrzutem, że wygląd "nowy sheet blurowany w tle, poprzedni
  dalej ostry na pierwszym planie" jest identyczny jak w istniejącym,
  niemodyfikowanym kodzie, nie regresja).

**Zweryfikowane:** tsc czysty, jest 321/321. Wizualnie `expo web`+Playwright:
nawigacja miesiącem (strzałki, prawa zablokowana na bieżącym), zakładka
Zmienne z listą transakcji + stuknięcie otwiera edycję, zakładka Jedzenie z
klikalną pozycją paragonu.

## "Najbliższa opłata"/"Stałe opłaty": teraz też PRZEWIDUJE rachunki stałe, nie tylko Subskrypcje (2026-11-09)

User: "A nie jest git w finansach ta ostatnia platnosc najbliższą ma być
automatyczna po stałych i subskrypcjach łapać czy cos ma przewidywać stale
kiedy sa". Poprzednia wersja "Najbliższa opłata" (Finanse) i "Stałe opłaty"
(Dashboard's "Najbliższe eventy") czytały WYŁĄCZNIE ręcznie dodane
Subskrypcje (`app/subscriptions.tsx`) — rachunek logowany jako zwykły
wydatek (czynsz, prąd, internet...) bez założenia mu osobnej Subskrypcji w
ogóle się nie liczył.

- `detectRecurringBills`/`nextBillingDate` DOŁĄCZONE do `recurringBills.ts`
  — port sapp's funkcji, wcześniej ŚWIADOMIE pominięty przy pierwszej
  wersji Subskrypcji ("sapp2 w v1 dostaje tylko RĘCZNE dodawanie"). Rachunek
  rozpoznany (`billTagFor`) w ≥2 odrębnych miesiącach dostaje PRZEWIDYWANY
  termin (dzień miesiąca z ostatniego wystąpienia). Pomija typ już pokryty
  przez aktywną Subskrypcję (bez podwójnego liczenia).
- Nowe `upcomingPayments`/`nextUpcomingPayment` łączą realne Subskrypcje +
  przewidywane rachunki w JEDNĄ, posortowaną listę.
- Finanse's "Najbliższa opłata" i Dashboard's bill-wpisy w "Najbliższych
  eventach" czytają teraz `upcomingPayments`/`nextUpcomingPayment` zamiast
  samych `upcomingSubscriptions`/`nextDueSubscription` (te zostają,
  używane WEWNĄTRZ nowych funkcji).

**Zweryfikowane:** tsc czysty, jest 321/321 (11 nowych testów
`recurringBills.test.ts`). Wizualnie `expo web`+Playwright: PGE logowane
jako zwykły wydatek (bez Subskrypcji) 3 miesiące z rzędu → Finanse's
"Najbliższa opłata" pokazuje realne dni, Dashboard's "Najbliższe eventy"
pokazuje "Prąd" z przewidywaną kwotą.

## Dashboard: zawijanie tekstu w "Odliczaniu" + "Najbliższa wymiana" zamiast pustego kafla (2026-11-09)

User (zrzut z dwoma zaznaczeniami): "ten w czerwonym kółku kafelek popraw
wizualnie on jest wysoki wiec pozwol tekst zawijać zeby bylo wiadomo do
jakiego eventu itp, Tam gdzie zielony musimy cozls zrobic i moze zrobmy
bedzie najbliższą wymiana (oleju, filtra dafi itp z zapisanych)".

- **"Odliczanie"** (czerwone kółko) — `eventTitle` miał `numberOfLines={1}`
  mimo że ten kafel (Row flex:1, sporo wysokości) ma miejsce na więcej →
  `numberOfLines={3}` + `textAlign:'center'`.
- **Lewa połowa Rzędu 1** (zielone kółko) — wcześniej (tego samego dnia,
  inna prośba) świadomie pusty `Tile` ("zostaw pusty kafelek") — user
  zmienił zdanie na tym zrzucie. Nowy `nextMaintenanceDue` (`utils/
  vehicleMatch.ts`) — najbliższy termin serwisu ze WSZYSTKICH pojazdów
  naraz (per pojazd+etykieta liczy się TYLKO najnowszy wpis, kolejna
  "Wymiana oleju" zastępuje poprzednią). Kafel CELOWO bez `onPress` —
  user wcześniej ustalił, że to miejsce musi zostać czysto informacyjne
  (za wysoko na ekranie na wygodne dotknięcie kciukiem), ta zasada
  zostaje nienaruszona mimo że treść się zmieniła.

**Zweryfikowane:** tsc czysty, jest 321/321 (5 nowych testów
`nextMaintenanceDue` w `vehicleMatch.test.ts`). Wizualnie `expo
web`+Playwright: pojazd z wpisem serwisowym sprzed 25 dni + interwał 1
mies. → kafel pokazuje "za 5 dni / CIVIC / WYMIANA OLEJU".

## "Najbliższa opłata" pokazuje CO to + pamięć sprzedawcy uczy się też przy edycji (2026-11-09)

Dwa pytania usera w jednej wiadomości:

1. **"żeby tam najbliższą opłata pokazywała co to i wgle"** — kafelek
   Finansów pokazywał tylko liczbę dni, bez nazwy płatności. `StatTile`'s
   `label` (dotąd stały napis "Najbliższa opłata") jest teraz DYNAMICZNY —
   pokazuje nazwę najbliższej płatności (np. "Prąd"/"Netflix"), fallback na
   generyczny podpis tylko w pustym stanie (brak żadnej nadchodzącej
   płatności).

2. **"Paragony jak zmieniam uczą się? Jakby później żeby jak lapie to
   dobrze juz jak poprawilem wczesiej?"** — TAK, częściowo już działało
   (pamięć produktów — `foodSubcat`/cena jednostkowa, `productMemory.ts` —
   uczy się przy KAŻDYM zapisie w `AddExpenseModal`), ale pamięć
   SPRZEDAWCY (`merchantMemory.ts`, decyduje jakie tagi appka podpowiada
   przy kolejnym złapaniu tego samego sklepu z banku) uczyła się
   WYŁĄCZNIE z akceptacji w "Płatnościach z banku" (`bankCommit.ts`'s
   `recordMerchantAccept`) — ręczna korekta tagów PÓŹNIEJ, przy edycji już
   zapisanego wydatku (np. z "Ostatnich transakcji" albo nowej listy w
   popupie Wydatki), NIGDY do niej nie docierała. Poprawka: `AddExpense-
   Modal.tsx`'s zapis teraz ZAWSZE (dodanie i edycja) woła `saveMerchant`
   (tylko odświeża tagi, NIE dotyka licznika zaufania/autopilota —
   `storeKey` liczony tą samą derywacją co `bankNotification.ts`
   ("pierwsze słowo, małe litery"), żeby trafić w ten sam klucz pamięci co
   przyszłe powiadomienia z banku od tego sprzedawcy.

**Zweryfikowane:** tsc czysty, jest 321/321 (bez nowych testów — brak
istniejącej konwencji testowania komponentów RN w tym repo, zweryfikowane
zamiast tego `expo web`+Playwright: edycja wydatku "PGE Polska" + dodanie
tagu "prąd" + zapis → `merchant_memory_v1` w localStorage realnie
zawiera `{"pge":{"tags":["prąd"],"name":"PGE Polska"}}`; kafelek "Najbliższa
opłata" pokazuje "PRĄD" zamiast generycznego podpisu).

## Kategoria "Herbaty i napary" + równoległy system kategorii NIE-jedzeniowych (Higiena/Chemia) (2026-11-10)

User (transkrypcja głosowa, samo-korygująca się): "dodaj kategorię herbaty i
napary... a tutaj w sumie herbata jest niezmienna, no to po prostu dodaj
ten, zostaw tak, zostaw pojedyncze tagi, ale daj możliwość dodania właśnie
tych herbat i naparów i może higiena, bo chemia to chyba bardziej taka,
wiesz, kapsułki i tak dalej". Dopytane przez `AskUserQuestion` czy "Higiena"
ma być podkategorią Jedzenia — user: "Nie, Higiena to NIE jedzenie —
chciałem osobny system kategorii dla pozycji NIE-jedzeniowych (zostają w
Zmiennych, ale z własną etykietą/rozbiciem jak Jedzenie ma)".

- **"Herbaty i napary"** — nowy wpis w `FOOD_SUBCATS` (`utils/food.ts`), po
  "Napoje".
- **Nowy równoległy system `utils/nonFood.ts`** — `NON_FOOD_SUBCATS`
  (Higiena, Chemia), `nonFoodByCategory(expenses, monthKey?)` licząca po
  nowym polu `ReceiptItem.nonFoodCategory` — 1:1 ten sam kształt/wzorzec co
  `foodStats.ts`'s `foodByCategory`/`FoodCategoryBar` (strukturalnie
  kompatybilny typ), więc **reużyty bez zmian** istniejący
  `FoodCategoryItemsModal` (drill-down po kategorii) — ZERO nowego stanu/
  drugiego modala w `WydatkiModal.tsx`. Świadomie NIE wskrzesza starego,
  usuniętego w sapp2 systemu `ExpenseCategory` (ARCHITECTURE.md §4 —
  "sapp2 deliberately removed sapp's non-food dictionary") — osobne,
  jaśniej nazwane pole.
- `nonFoodCategory` jest **wzajemnie wykluczające się** z `foodSubcat` na
  poziomie pozycji paragonu (ustawienie jednego czyści drugie) — pozycja
  ma jedno albo drugie, nigdy oba; NIE wpływa na `isFoodItem`/
  `fvSplitOf` — pozycje nie-jedzeniowe nadal liczą się w 100% do Zmiennych
  (user: "zostają w Zmiennych").
- `ReceiptItemRow.tsx`'s tag picker (horizontal ScrollView) rozszerzony:
  po 20 chipach jedzeniowych pionowy separator (`pickerDivider`), potem
  chipy Higiena/Chemia.
- `VariableBreakdownCard.tsx` (zakładka Zmienne w popupie Wydatki) — nowa
  sekcja "Higiena i chemia" (kolorowe paski, tap → drill-down), między
  "Co najbardziej przeważyło" a "Wszystkie transakcje".

**Zweryfikowane:** tsc czysty, jest 327/327 (6 nowych testów
`nonFood.test.ts`). Wizualnie `expo web`+Playwright: sekcja "Higiena i
chemia" renderuje się poprawnie w zakładce Zmienne (Chemia 15 zł, Higiena
12 zł, oba klikalne paski), stuknięcie otwiera reużyty
`FoodCategoryItemsModal` z poprawnymi pozycjami. Picker w
`ReceiptItemRow.tsx` (edycja wydatku z pozycjami paragonu) sprawdzony
strukturalnie po DOM — kolejność chipów: "Brak" → 20× jedzeniowe (z nową
"Herbaty i napary" na właściwym miejscu po "Napoje") → "Higiena" →
"Chemia", zgodnie z kodem. (Zrzut ekranu tego konkretnego widoku wychodzi
rozmazany w Playwright, bo to STACKOWANY sheet nad "Transakcje" —
potwierdzony wcześniej, pre-existing wzorzec AppBottomSheet, nie bug —
stąd weryfikacja tekstu DOM zamiast pikseli.)

## Kategorie CAŁEGO wydatku (Rozrywka/Transport/Zdrowie/Ubrania/Dom) (2026-11-10)

User, zaraz po poprzedniej rundzie (Higiena/Chemia): "zróbmy tak, że te
kategorie jedzenie to jest jedno... i zróbmy to drugie, właśnie to nie
jedzenie, i tam też zróbmy podział na kategorie... żeby były na przykład
rozrywka i tak dalej". Dopytane przez `AskUserQuestion`, bo "Rozrywka" nie
pasuje jako pozycja paragonu (bilet do kina, Uber, fryzjer — nic do
rozbicia na produkty) — user potwierdził: kategoria ma opisywać CAŁY
wydatek, nie pozycję; kategorie na start: Rozrywka, Transport, Zdrowie,
Ubrania, Dom.

- **Nowe pole `Expense.expenseCategory?: string`** (`types/finances.ts`) —
  RÓWNOLEGŁE do `ReceiptItem.foodSubcat`/`nonFoodCategory` (te żyją na
  pozycji), ale na poziomie CAŁEGO wydatku. Nie wpływa na `fvSplitOf` —
  czysta etykieta do rozbicia w zakładce Zmienne.
- **Nowy `utils/expenseCategory.ts`** — `EXPENSE_CATEGORIES` (5 kategorii,
  kolory) + `expenseCategoryByCategory(expenses, monthKey?)`, znowu
  DOKŁADNIE kształt `FoodCategoryBar` — **trzeci** reużytkownik
  `FoodCategoryItemsModal`/`selectedCategory` w `WydatkiModal.tsx` (po
  Jedzeniu i Higienie/Chemii), zero nowego modala. Suma = WKŁAD do
  Zmiennych (`fvSplitOf(e).variable`), nie goła `e.amount` — wydatek
  oznaczony jako Stałe/Przelew własny z ustawioną kategorią NIE nabrzmia
  sumy (przetestowane: `fvOverride:'fixed'`/`'transfer'` → 0 wkładu).
  `labelFor` (dotąd prywatna w `fixedVariable.ts`) wyeksportowana do
  reużycia, zamiast duplikować.
- **`AddExpenseModal.tsx`** — nowa zwinięta-domyślnie sekcja "Kategoria"
  (ten sam wzorzec co "Rozlicz jako"/"Zapłacono" — rzadko zmieniane pole
  nie zasługuje na stałe miejsce), chipy "Brak" + 5 kategorii. NIEZALEŻNA
  od "Rozlicz jako" (ten decyduje kubeł Stałe/Zmienne/Jedzenie/Przelew,
  to pole tylko etykietuje W RAMACH Zmiennych).
- **`VariableBreakdownCard.tsx`** — nowa sekcja "Inne kategorie", pod
  "Higiena i chemia", nad "Wszystkie transakcje".

**Zweryfikowane:** tsc czysty, jest 334/334 (7 nowych testów
`expenseCategory.test.ts`). Wizualnie `expo web`+Playwright: 3 wydatki
(Kino/Netflix → Rozrywka 70 zł, Uber → Transport 25 zł) renderują się
poprawnie w sekcji "Inne kategorie" (kolorowe paski, różowy/niebieski),
stuknięcie w "Rozrywka" otwiera drill-down z "Netflix 30 zł"/"Kino 40 zł".
Edycja wydatku "Kino" pokazuje "Kategoria: Rozrywka" w podsumowaniu,
rozwinięty picker pokazuje "Brak, Rozrywka, Transport, Zdrowie, Ubrania,
Dom" w tej kolejności.

## Fix: "Najbliższe eventy" pokazywał ŚREDNIĄ kwotę rachunku, nie realną (2026-11-11)

User, patrząc na Dashboard's "Najbliższe eventy" (wiersz "Czynsz /
mieszkanie" z kwotą): "czemu mi na dole pokazuje czynsz mieszkanie, i tam
zła Kwota? Przecież w kalendarzu nie mam kwoty, czasami tylko sobie
zapisuje jak mam przelać mniej, a tak to widac ile place z historii
finansow". Ten wiersz to NIE wydarzenie z kalendarza (te nigdy nie
dostają `amount`, patrz `app/(tabs)/index.tsx`'s `upcomingTimeline`) —
to PRZEWIDYWANY rachunek stały (`kind:'bill'`, `detectRecurringBills`),
więc kwota faktycznie powinna pochodzić z historii finansów, zgodnie z
oczekiwaniem usera — ale `detectRecurringBills` liczyła ŚREDNIĄ ze
WSZYSTKICH historycznych kwot tego typu (`avgAmount`), nie realną,
ostatnio zapłaconą kwotę — przy normalnej zmienności (podwyżka,
jednorazowa korekta) średnia nie odpowiadała żadnej prawdziwej płatności.

- `BillCandidate.avgAmount` → `lastAmount` (`utils/recurringBills.ts`) —
  kwota z OSTATNIEGO wystąpienia danego typu rachunku, ta sama logika co
  `dayOfMonth` już miał. `upcomingPayments` czyta teraz `b.lastAmount`.

**Zweryfikowane:** tsc czysty, jest 334/334 (test
`detectRecurringBills` zaktualizowany: 180 zł + 200 zł → `lastAmount: 200`,
nie `avgAmount: 190`).

## Pojazdy: ukryty km/zł-na-km stat dla roweru/"inny" (2026-11-11)

User: "rower nie ma przebiegu xd" — kafel Statystyki w `app/vehicles.tsx`
pokazywał "—" dla km i zł/km dla roweru (nikt nie wpisuje odczytu licznika
dla zwykłego roweru bez licznika), co wyglądało na błąd. Dopytane przez
`AskUserQuestion` — user wybrał "ukryj km/zł-na-km dla roweru
(rekomendowane)".

- `showMileageStats = kind !== 'bike' && kind !== 'other'` — dla tych
  dwóch rodzajów kafel Statystyki pokazuje TYLKO "zł ten miesiąc"
  (wyśrodkowane, `statsRow`'s `space-around` samo się o to troszczy).
  "Odczyt licznika" NIŻEJ zostaje dostępny bez zmian — kto faktycznie
  śledzi km roweru, dalej może, po prostu nie jest to już wymuszony,
  zawsze pusty stat u góry.

**Zweryfikowane:** tsc czysty, jest 334/334 (bez nowych testów — czysto
UI). Wizualnie `expo web`+Playwright: rower → kafel Statystyki pokazuje
TYLKO "0 zł ten miesiąc" wyśrodkowane; samochód (Octavia, z wpisem
tankowania) → nadal wszystkie 3 staty ("50 000 km" / "— zł/km" / "0 zł
ten miesiąc").

## ~~OTWARTE~~ ZROBIONE: przyciski "Produkty"/"Pojazdy" w kafelku Jedzenie w Finansach (2026-11-11)

User: "w finanse są te takie w JEDZENIE KATEGORIE w kafelku i tam są
randomowo PRODUKTY I POJAZDY bez sensu... niewygodne i bez sensu
umiejscowione, już wolę gdzieś po prawej skrócić kafelek SUMY KONTA i po
prawej zrobić dwa przyciski". Czeka na zapowiedziany zrzut ekranu zanim
to ruszę — NIE zgadywać układu bez zobaczenia dokładnie o co chodzi.

## Ostrzeżenie o duplikacie przy ręcznym dodaniu wydatku (2026-11-11)

User, ze zrzutem listy Transakcji pokazującym dwa wiersze "Lidl −48.84 zł"
tego samego dnia: "tutaj jak dodałem z opóźnieniem paragon to mi nie
złapało że to ta sama suma pieniążków i dzień i przez to mi się
zdublowało". Jeden wpis był już w historii (np. złapany powiadomieniem z
banku, `bankMatched:true`, pełna data z czasem), drugi powstał gdy user
ręcznie wkleił ten sam paragon PÓŹNIEJ (data bez czasu) — zero sprawdzenia
przy zapisie nowego wydatku.

- **Nowy `utils/duplicateExpense.ts`'s `findPossibleDuplicate`** — inny
  kierunek niż istniejące `findMatchingExpense` (bankNotification.ts, która
  dopasowuje PRZYCHODZĄCE powiadomienie do wydatku i świadomie POMIJA
  `bankMatched`, bo szuka czegoś do podpięcia). Tu user ręcznie zapisuje
  NOWY wydatek, więc sprawdzamy WSZYSTKIE istniejące (`bankMatched` czy
  nie) z tą samą kwotą (`amountMatches`, uwzględnia też `originalAmount`)
  tego samego dnia (`sameLocalDay`) — oba helpery reużyte z
  `bankNotification.ts`, zero duplikacji logiki dopasowania.
- **`AddExpenseModal.tsx`** — pierwszy tap "Zapisz" na NOWYM wydatku (nie
  edycji — edytowany wydatek nie jest swoim własnym duplikatem) tylko
  WYKRYWA i blokuje zapis, pokazując baner (ten sam wizualny wzorzec co
  ProductsModal.tsx's "Możliwe duplikaty"): "Podobna transakcja już
  istnieje: {nazwa} · {kwota} zł · {data}. Zapisać mimo to?" z przyciskami
  "Popraw" (czyści ostrzeżenie, user poprawia pola) / "Zapisz mimo to"
  (drugi tap tej samej `handleSave` — `dup.id === duplicateOf?.id` już
  potwierdzony, przechodzi do realnego zapisu).

**Zweryfikowane:** tsc czysty, jest 340/340 (6 nowych testów
`duplicateExpense.test.ts`). Wizualnie `expo web`+Playwright: istniejący
"Lidl 48.84 zł, 2026-11-10T06:23:00, bankMatched" + nowy ręczny wydatek
"Lidl, 48.84 zł, Wczoraj (2026-11-10)" → pierwszy tap "Zapisz" NIE zapisuje
(liczba wydatków zostaje 1), pokazuje baner z dokładną treścią; tap
"Zapisz mimo to" → realnie zapisuje (liczba wydatków → 2).

## Szlif formularzy + Zadania (2026-11-11)

User: "doszlifuj apkę w wielu miejscach, mamy tak że da się te formularze
zrobić lepiej, popatrz po kolei i też ogarnij dobrze ZADANIA tak jak uważasz".

**Wspólne (dotyczy wielu formularzy):**
- **Klawiatura nie otwierała się sama w popupach** — goły `autoFocus` w RN
  `Modal`u (na którym stoi `AppBottomSheet`) na Androidzie odpala się zanim
  okno `Dialog`u dostanie fokus → klawiatura cicho się nie pokazuje. Nowy prop
  `AppBottomSheet`'s `initialFocusRef` — fokus z `Modal`'s `onShow` (+ ręcznie
  przy ponownym otwarciu w trakcie animacji zamykania). Podpięte: "+" w
  Zadaniach, "Ustaw aktualne saldo" w Finansach. Stałe opłaty mają formularz
  inline na ekranie (nie w popupie) — tam `autoFocus` działa, bez zmian.
- **Pola liczbowe gubiły to co user pisał** — wzorzec `value={String(liczba)}` +
  parsowanie co znak: "12," → "12" (nie dało się wpisać przecinka, np. wagi
  "0,5 kg" w pozycji paragonu), wyczyszczone pole wskakiwało na "0" którego nie
  dało się skasować. Nowy `components/design/NumberInput.tsx` (surowy tekst
  lokalnie, wyżej tylko liczba; logika w `utils/numberInput.ts` + testy).
  Podpięte: pozycje paragonu (ilość/cena jedn./cena), Praca (pensja, godziny,
  wszystkie nadpisania).
- **Stałe opłaty — data ręcznie "DD.MM.RRRR"** zamieniona na natywny kalendarz
  (ten sam picker co w wydatkach/zadaniach). "Dodaj" wyszarzone dopóki
  formularz niepoprawny (wcześniej po prostu cicho nic nie robił).

**Zadania:**
- **Termin widoczny na liście** — lista "Wszystkie" była sortowana po
  terminie, ale sam termin nigdzie się nie pokazywał. Teraz "Dziś" / "Jutro" /
  "sob. · 18:30" / "25 lis", zaległe na czerwono ("Zaległe · 9 lis").
  `utils/taskDeadline.ts` + testy.
- **"Cofnij" po ukończeniu** — stuknięcie w kółko chowało zadanie bez drogi
  powrotu (ukończone nigdzie nie są pokazywane). Pasek "Ukończono: X · Cofnij"
  na 5 s.
- **Enter zapisuje** (tytuł i tag), **szybki wybór tagów** już użytych w innych
  zadaniach (posortowane po częstości), etykieta "Termin" nad chipami.
- **Edycja zadania z terminem bez godziny** pokazywała i zapisywała sztuczne
  "00:00" — teraz dziś/jutro wraca na swój chip, inne daty bez godziny.

**Zweryfikowane:** tsc czysty, jest 356/356 (16 nowych testów). `expo
web`+Playwright: terminy na liście (zaległe czerwone), "Cofnij" przywraca
zadanie do `pending`, po "+" pole tytułu ma fokus, Enter dodaje zadanie,
"0,5" × "12,40" = 6,2 w pozycji paragonu (wcześniej niemożliwe).

**DO POTWIERDZENIA NA URZĄDZENIU:** czy klawiatura faktycznie wyskakuje sama po
"+" w Zadaniach i przy edycji salda — na webie fokus działa, ale sam bug był
specyficzny dla Androida, więc to trzeba sprawdzić na telefonie. (`onShow` +
`focus()` to standardowy fix na ten problem w RN, ale nie da się go tu
przetestować bez urządzenia.)

**Runda 2 tego samego dnia** (user: "ogarniasz dalej?"):
- **Pojazdy → Zatankuj**: wybór daty (Dziś/Wczoraj/kalendarz — wcześniej
  ZAWSZE dziś, tankowania wpisanego dzień później nie dało się zapisać
  poprawnie; data idzie też do powiązanego wydatku w Finansach), domyślny typ
  paliwa widocznie zaznaczony, "Zapisz tankowanie" wyszarzone dopóki czegoś
  brakuje (wcześniej cicho nic), ostrzeżenie gdy przebieg mniejszy niż
  ostatni odczyt (literówka 5000 zamiast 50000 psuje zł/km i spalanie).
- **Pojazdy → Odczyt licznika**: placeholder z ostatnim przebiegiem, Enter
  zapisuje, "+" wyszarzony bez wartości, to samo ostrzeżenie.
- **Wydatek → Tagi**: podpowiedzi najczęściej używanych tagów, filtrowane
  wpisywanym tekstem — tagi napędzają dopasowanie do pojazdu/rachunku/pracy,
  literówka po cichu to psuła.
- **Auto-zerkanie w schowek** przy otwieraniu wydatku: brak `.catch` → przy
  odmowie dostępu nieobsłużony błąd. Teraz cicho brak podpowiedzi.
- Przejrzane bez potrzeby zmian: Humor (Enter dodaje własny tag, notatka
  multiline OK), bank-review (pola tekstowe OK), Ustawienia (tylko szukajka).

Zweryfikowane (runda 2): tsc czysty, jest 356/356, `expo web`+Playwright —
ostrzeżenie przy 5000 < 50 000 km, tankowanie zapisane z datą wczorajszą i
domyślnym paliwem, "oct" podpowiada "octavia".

**Dalej w kolejce:** przyciski Produkty/Pojazdy w Finansach (czeka na zrzut od
usera).

## Dashboard: kafel "najbliższy event" w układzie kafla snu (2026-11-11)

User (zrzut z białym kaflem i kaflem snu): "zróbmy go w taki sposób, jak jest
sen zrobiony, że na górze będzie ilość godzin, dni, w jakim czasie się
pojawia ten event i pod nim będzie właśnie ten napis jutro 07... tam gdzie
jest pasek we śnie, damy ten event. A tag będzie nadal po prawej, tam gdzie
jest ikonka księżyca".

- `src/ui/DashboardScreen.tsx`: duże odliczanie (`utils/countdown.ts`'s
  `formatCountdown` — ten sam co kafel "Odliczanie": "45 min" / "16h 11m" /
  "2 dni 3h", "teraz" gdy już trwa), pod nim KONKRETNA pora (`whenAt`:
  "dziś 18:00" / "jutro 07:00" / "śr. 08:00" / "25 lis 08:00" — zastąpiło
  `relTime`'s "za 3h", które dublowałoby liczbę wyżej), tytuł na dole
  (`space-between`, jak pasek faz snu), tag w prawym górnym rogu.

**Zweryfikowane:** tsc czysty, jest 356/356, `expo web`+Playwright: event
"[JD] 07:00 - 15:00 (8h)" jutro → "16h 11m" / "JUTRO 07:00" / tytuł / "JD"
w rogu.

## Realne przypomnienia o Stałych opłatach (2026-11-11)

User: "dawaj dalej rozwijaj apkę". `reminderDaysBefore` ("Przypomnienie: 3 dni
przed" w formularzu Stałych opłat) było od początku ZAPISYWANE, ale nic go nie
planowało — martwy przełącznik (CLAUDE.md #7), wcześniej świadomie odłożony.

- `utils/billReminders.ts`'s `planBillReminders` (czysta funkcja + 6 testów) —
  dla każdej aktywnej subskrypcji z przypomnieniem: termin N dni przed, o
  9:00. Zaległa data (ekran jeszcze jej nie przesunął) → liczy od realnego
  następnego terminu. Okno już minęło (np. ustawione dzień przed płatnością
  wieczorem) → od razu NASTĘPNY cykl, zamiast spóźnionego powiadomienia przy
  każdym starcie appki. Wygasłe (`durationMonths`) pomijane.
- `services/billReminders.ts`'s `syncBillReminders` — ten sam, sprawdzony na
  urządzeniu mechanizm co test alertu w Ustawieniach (notifee
  `TriggerType.TIMESTAMP` + `alarmManager.allowWhileIdle`), ale zwykłe
  powiadomienie, nie pełnoekranowe; kanał `bill-reminders-v1`. Id `bill_<subId>`
  — ponowne zaplanowanie ZASTĘPUJE, a przypomnienia usuniętych/wyłączonych
  subskrypcji są kasowane. Szeregowo (kilka zmian store'u pod rząd się nie
  przeplata). O zgodę pyta TYLKO gdy jest co zaplanować.
- `hooks/useBillReminderSync.ts` (w `app/_layout.tsx`) — po hydracji store'u
  (przed nią lista jest pusta → skasowałby wszystko) i przy każdej zmianie
  subskrypcji. Każdy start appki dokłada przypomnienie na kolejny cykl.
- `useNotifeeAlertLaunch.ts`: stuknięcie w przypomnienie → `/subscriptions`.
  Pełnoekranowy alarm dalej przejmuje ekran też na samo DELIVERED;
  przypomnienie TYLKO po stuknięciu (nie wyrywa usera z appki w momencie
  doręczenia).
- Formularz: "Dzień przed" zamiast "1 dni przed", podpowiedź "Powiadomienie o
  9:00 rano. Jeśli nie przychodzi, wyłącz optymalizację baterii".

Zero nowych uprawnień (POST_NOTIFICATIONS/SCHEDULE_EXACT_ALARM już są w
`app.json`), notifee już w buildzie. (KOREKTA 2026-11-11: sapp2 NIE MA OTA —
brak `expo-updates`; każdy push na `main` buduje nowy APK w GitHub Actions,
user instaluje go z Releases. Wcześniejsze "wystarczy OTA" było błędne.)

**Zweryfikowane:** tsc czysty, jest 362/362. `expo web`+Playwright: start
appki bez błędów (serwis na webie nic nie robi), podpowiedź w formularzu.

**DO POTWIERDZENIA NA URZĄDZENIU:** ustaw subskrypcję z płatnością za 2 dni i
przypomnieniem "Dzień przed" → jutro o 9:00 powinno przyjść powiadomienie,
stuknięcie otwiera Stałe opłaty. Szybszy test: termin jutro + "Dzień przed"
planuje się od razu na NASTĘPNY cykl (okno minęło) — to zamierzone.

**Świadomie NIE w tej rundzie:** przypomnienia dla PRZEWIDYWANYCH rachunków z
historii (czynsz/prąd z `detectRecurringBills`) — nie mają ustawienia
"przypomnienie", trzeba by najpierw zdecydować gdzie user je włącza.

## Import Stałych opłat (subskrypcji) z sapp (2026-11-11)

Wcześniej świadomie odłożone (zaległe `nextBillingDate` z pliku eksportu
wymagały przemyślenia). User od początku pytał "czy w sapp możemy eksportować...
stałych... żeby przenieść je do sapp2".

- `services/dataImportFromSapp.ts` czyta teraz też `cloud.subscriptions`
  (sapp's `backupService.ts` już je eksportuje — zero zmian po stronie sapp).
  `mapSubscription`: id `sapp_<id>`, kategoria → tag (ten sam słownik co
  wydatki), daty ISO → ms, **zaległa data → od razu najbliższy przyszły
  termin** (`rollOverdueSubscription`) bez doliczania `missedCycles` (przerwa
  wynika z przenosin, nie z niezapłaconych cykli), wygasły czas trwania →
  `active:false`, obca waluta → dopisek "kwota w EUR" w notatce (sapp2 liczy
  wszystko w PLN). Niekompletny wpis pomijany zamiast wywalać import.
- Dedup: po id (ponowny import) ORAZ nazwa+kwota (user mógł już ręcznie
  założyć tę samą subskrypcję w sapp2).
- `subscriptionsStore.addSubscriptions` (batch, jeden zapis — ten sam wzorzec
  co `addExpenses`). Ekran importu: wiersz "Stałe opłaty: N nowych" + opis.
- Zaimportowane przypomnienia (`reminderDaysBefore`) od razu planują realne
  powiadomienia (poprzednia runda) — `useBillReminderSync` łapie zmianę store'u.

**Zweryfikowane:** tsc czysty, jest 367/367 (5 nowych testów).
`expo web`+Playwright: wklejony eksport → "Stałe opłaty: 2 nowych", Netflix
20.09 → 20.11, tag "rozrywka", iCloud z dopiskiem EUR.

~~Znane: subskrypcja w EUR wyglądała jak "0.99 zł"~~ — rozwiązane, patrz
"Obca waluta: wszędzie formularz kwoty w PLN" niżej.

## Obca waluta: wszędzie formularz kwoty w PLN (2026-11-11)

User: "Wszystko co w OBCEJ WALUCIE musi mieć formularz do wypełnienia ile to
jest w PLN (ale często jednorazowo bo rynek jest płynny i to nie stałe, ale
mało płacę w obcej walucie więc chill)". Kurs NIE jest liczony automatycznie
— user wpisuje realną kwotę PLN z wyciągu.

- **Wspólna konwencja `utils/fx.ts`** (`pendingFxOf`/`formatFx`) — obecność
  `originalCurrency` = czeka na PLN, `amount` 0 (nic nie wnosi do sum),
  `originalAmount` = kwota w walucie. Wydatki już tak działały (bank-ingest,
  import), teraz też **Stałe opłaty** (nowe pola na `Subscription`).
- **Wydatki** — formularz był (baner w `AddExpenseModal`), ale na listach taki
  wydatek wyglądał jak zwykłe "−0,00", nic nie mówiło że trzeba go uzupełnić.
  Teraz: `Price` (src/ui/layout.tsx) z `fx` → "22,14 EUR" w czerwonej obwódce
  (Finanse/Ostatnie transakcje, Dashboard), `TransactionsModal` → "22,14 EUR ·
  wpisz PLN". Finanse: plakietka w nagłówku Ostatnich transakcji ("22,14 EUR →
  wpisz PLN" / "N w obcej walucie → wpisz PLN"), stuknięcie otwiera najstarszą
  do uzupełnienia.
- **Stałe opłaty** — import z sapp: obca waluta → czeka na PLN (wcześniej
  dopisek w notatce i "0.99 zł" w sumie). Wiersz: czerwona ramka + "0,99
  EUR/mies. · wpisz PLN", stuknięcie w wiersz otwiera edycję (wcześniej tylko
  ikona ołówka). Formularz: baner z oryginałem, puste pole kwoty z fokusem,
  zapis czyści oczekiwanie. Suma miesięczna: "+ N w obcej walucie".
- Poza ekranem: "Najbliższe eventy" (Dashboard) i treść przypomnienia pokazują
  "0,99 EUR" zamiast "0,00 zł" (`UpcomingPayment.fx`).

**Zweryfikowane:** tsc czysty, jest 372/372 (5 nowych testów). `expo
web`+Playwright: plakietka → formularz z banerem → wpisane 95,40 → wydatek
95.4 PLN, waluta wyczyszczona, plakietka znika; iCloud 0,99 EUR → stuknięcie
w wiersz → baner → 4,29 → zapisane, oczekiwanie wyczyszczone.

## Finanse: Produkty/Pojazdy jako dwa przyciski obok Salda (2026-11-11)

Zamyka "OTWARTE: przyciski Produkty/Pojazdy" wyżej — zrzut nie był potrzebny,
układ widać było na zrzutach z weryfikacji. User: "już wolę gdzieś po prawej
skrócić kafelek SUMY KONTA i po prawej zrobić dwa przyciski". Saldo `span 3`
(liczba z `adjustsFontSizeToFit`, żeby duże saldo się mieściło), po prawej
kolumna z dwoma `Tile span={1}`: Produkty (ikona + liczba produktów) i Pojazdy.
Malutkie linki spod nagłówka "Jedzenie · kategorie" usunięte.

**Zweryfikowane:** tsc czysty, jest 372/372, `expo web`+Playwright — układ
jak na zrzucie, "Pojazdy" otwiera `/vehicles`.

## Kopia zapasowa w chmurze (2026-11-11)

User: "ok dawaj dalej". Znalezione przy przeglądzie: **WSZYSTKIE dane sapp2
żyły wyłącznie w AsyncStorage telefonu** — finanse (z całą zaimportowaną
historią z sapp), humor, zadania, pojazdy, Stałe opłaty, Praca, pamięć
produktów/sprzedawców. Firestore był podpięty tylko do ręcznych testów w
Diagnostyce. Zgubiony telefon / reinstalacja / "wyczyść dane" = utrata
wszystkiego. Pełny dwukierunkowy sync był świadomie odłożony (konflikty,
kolejka offline) — to NIE jest ten sync, tylko jednokierunkowe zdjęcie.

- `utils/backupSnapshot.ts` (czyste + testy): które klucze AsyncStorage wchodzą
  (wszystkie poza sesją `firebase:…` i własnymi `cloud_backup_…`), kawałki po
  300k znaków (Firestore: max 1 MiB/dokument, historia paragonów może być
  większa), podsumowanie kopii (ile wydatków/humoru/zadań/stałych/pojazdów),
  próg "pora na kopię".
- `services/cloudBackup.ts`: `users/{uid}/backup/meta` + `backup/<id>_<i>`
  (ta sama ścieżka per-user co `calendarService`). Nowe kawałki pod NOWYM id →
  przełączenie meta → kasowanie starych (przerwany upload nie psuje
  poprzedniej kopii). Jedna kopia naraz (ręczna + automat się nie dublują).
  Przywrócenie: najpierw zapis BIEŻĄCYCH danych do pliku
  `sapp2-przed-przywroceniem.json` (documentDirectory), potem `multiSet`,
  potem `persist.rehydrate()` wszystkich 10 store'ów — bez restartu appki.
  Klucze, których nie ma w kopii, zostają nietknięte; sesja logowania nigdy
  nie nadpisywana.
- `hooks/useAutoBackup.ts` (w `app/_layout.tsx`): automat przy starcie (po
  20 s) i przy zejściu appki w tło, jeśli ≥6h od ostatniej kopii. Cichy — brak
  sieci = spróbuje następnym razem.
- Ustawienia → nowa sekcja **Dane**: "Kopia w chmurze" (włącznik automatu,
  domyślnie WŁĄCZONY, opis z datą ostatniej kopii), "Zrób kopię teraz" (stan/
  błąd widoczny w wierszu), "Przywróć z kopii" (okno z datą i zawartością
  kopii przed nadpisaniem).

**Zweryfikowane:** tsc czysty, jest 381/381 (9 nowych testów, w tym pełna
podróż kopia → zmiana → przywrócenie na udawanym Firestore: kawałkowanie
700k znaków, sprzątanie starych kawałków, sesja Firebase nietknięta, plik
"przed przywróceniem", przeładowany store). `expo web`: sekcja Dane renderuje
się, błąd zapisu (web nie ma logowania Firebase) czytelnie w wierszu.

**DO POTWIERDZENIA NA URZĄDZENIU:** Ustawienia → Dane → "Zrób kopię teraz" →
opis powinien zmienić się na "ostatnia: <dziś, godzina>". Jeśli pokaże "brak
uprawnień do zapisu w Firestore" — reguły bazy w konsoli Firebase nie
pozwalają pisać do `users/{uid}/backup` (wtedy trzeba dodać regułę: zalogowany
user może czytać/pisać `users/{jego uid}/**`).

## Ustawienia: zwinięte kategorie + panele od dołu (2026-11-11)

User: "ustawienia ogarnij lepiej żeby były posegregowane i domyślnie zwinięte
albo odpalały karty nowe albo jak inne od dołu wysuwane, bo teraz rozwija lista
długa". Zastępuje "wszystkie sekcje naraz" z 2026-11-02 (wtedy dopasowanie do
makiety, ale lista urosła do ~30 wierszy z Bankiem/Danymi/Alertami).

- Główny ekran: tylko kategorie — Konto, Połączenia, Finanse, Dane, Ogólne, a
  pod "ZAAWANSOWANE" rzadko używane Alerty i Diagnostyka. Każda z jedną
  linijką STANU (np. "kopia w chmurze: dziś 14:32", "3 płatności z banku do
  zatwierdzenia", "zegarek niepołączony") — widać czy coś wymaga uwagi bez
  wchodzenia. `SettingsSection` dostał `icon`/`summary`/`group`.
- Stuknięcie → `AppBottomSheet` z wierszami kategorii (ten sam `renderItem`,
  przełączniki/akcje bez zmian). Log testów renderuje się W panelu, pod
  przyciskami (wcześniej na samym dole długiej listy).
- Akcje przechodzące na inny ekran (Import z sapp, Płatności do zatwierdzenia,
  Historia, Wyloguj) najpierw zamykają panel (`leave()`) — panel to osobne okno
  `Modal`, zostałby na wierzchu nowego ekranu.
- Szukajka bez zmian: płaska lista trafień ze wszystkich kategorii.

**Zweryfikowane:** tsc czysty, jest 381/381. `expo web`+Playwright: główny
ekran z kategoriami i stanami, panel Finanse, szukanie "kopia" znajduje
pozycję z Danych, "Importuj dane z sapp" przenosi na /import-sapp bez panelu
na wierzchu, log testu Firestore widoczny w panelu Diagnostyki.

## Fix: pusty ciemny ekran po przejściu z panelu (2026-11-11)

User (zrzut całkiem ciemnego ekranu): "jak klikam ustawienia > płatności do
zatwierdzenia to wywala taki screen, a jak cofam to przez chwilkę widać ekran i
znika od razu na ustawienia... sprawdź czy nie występuje nigdzie indziej".

Przyczyna (moja, z poprzedniej rundy): `leave()` w Ustawieniach zamykał panel
kategorii i NATYCHMIAST przechodził na nowy ekran. `AppBottomSheet` to osobne
okno `Modal` z ~0,2 s animacją zamykania — nowy ekran wjeżdżał w trakcie, ekran
Ustawień przestawał być aktywny, animacja się nie domykała, puste okno
`Modal`a zostawało na wierzchu. Po "wstecz" Ustawienia wracały, okno znikało.

- `AppBottomSheet`: nowy `onClosed` — wołany PO animacji zamykania, gdy okno
  już zniknęło. **Zasada: przejście na inny ekran z otwartego sheeta → przez
  `onClosed`, nigdy razem z `onClose`.**
- Siatka bezpieczeństwa w `AppBottomSheet`: ekran z otwartym sheetem traci
  aktywność (`blur` nawigacji, np. stuknięcie w przypomnienie o Stałej opłacie
  przy otwartym panelu) → okno znika od razu + `onClose` do rodzica.
- Przy okazji: przerwane zamykanie (szybkie zamknij→otwórz) już nie chowa
  świeżo otwartego sheeta (callback animacji sprawdza `finished`).
- Znalezione i poprawione drugie miejsce z tym samym wzorcem: Dashboard →
  panel najbliższego eventu → "Otwórz w Zadaniach". Pozostałe nawigacje w
  appce (`router.push` w finances/index/bank-review/tabs) nie idą z otwartego
  sheeta — sprawdzone grepem.

**Zweryfikowane:** tsc czysty, jest 381/381. `expo web`+Playwright: Ustawienia
→ Finanse → "Płatności do zatwierdzenia" → najpierw zamyka panel, potem
`/bank-review`, 0 otwartych okien; wstecz → Ustawienia. Dashboard →
"Otwórz w Zadaniach" → `/tasks`, 0 okien. (Sam stan "puste okno na
wierzchu" był specyficzny dla Androida — na telefonie do potwierdzenia.)

## Wydatki: klikalne paski Stałych + działający przełącznik w Jedzeniu (2026-11-11)

User (dwa zrzuty popupu Wydatki): "te z paskami zrób klikalne i odnoszące do
płatności, bo teraz się powiela... wywalamy listę z dołu" + "na jedzeniu nie
działa per dzień i per miesiąc".

- **Stałe** (`FixedBreakdownCard.tsx`): pasek rachunku klikalny — jedna płatność
  → otwiera jej edycję; kilka (np. dwa przelewy PGE) → pasek się rozwija i
  pokazuje je pod sobą. Pod nazwą data albo "N płatności", ołówek gdy któraś
  ręcznie przeklasyfikowana. Lista "Wszystkie transakcje" USUNIĘTA (ten sam
  zbiór transakcji co paski — `labelFor` wspólne). Zmienne zostają z listą — tam
  "Co najbardziej przeważyło" to tylko top 5, nie pełny zbiór.
- **Jedzenie** (`FoodBreakdownCard.tsx`): Tygodnie/Dni/Miesiące realnie
  przełączają widok (wcześniej atrapa). Dni = słupek na każdy dzień oglądanego
  miesiąca (`foodByDayOfMonth`), oś 1/połowa/ostatni + "średnio X zł/dzień ·
  najwięcej Y zł (D. dzień)". Miesiące = 6 ostatnich kończąc na oglądanym
  (`foodByMonth`), bieżący jaśniejszy.
- **Bug przy okazji**: słupki tygodni w Jedzeniu pokazywały POPRZEDNI miesiąc —
  `foodByWeekOfMonth`/`foodDailyAverageThisMonth` liczyły miesiąc z
  `toISOString()` (UTC), a popup przekazuje "1. dzień miesiąca 00:00" lokalnie,
  co w UTC to jeszcze poprzedni miesiąc. Teraz lokalny klucz (na zrzucie usera:
  słupki ~850 zł przy Jedzeniu ~260 zł = październik).

**Zweryfikowane:** tsc czysty, jest 384/384 (3 nowe testy, w TZ Europe/Warsaw
też). `expo web`+Playwright: brak dolnej listy, PGE "2 płatności" rozwija się,
Dni/Miesiące renderują poprawne słupki.

## Odliczanie po końcu wydarzenia (2026-11-29)

User: odliczanie do „[JD] OSTATNIE TCHNIENIE” (sob 10–21) po końcu dalej pokazywało „teraz”. Teraz kafel
ma 3 fazy (ARCHITECTURE, „Kafel Odliczanie”): przed = jak było, w trakcie = „teraz · jeszcze X”, po
końcu = „N dni temu” (szary) + „Stuknij, by zmienić”, aż user wybierze nowe albo wyłączy (pusty kafel).
Testy w `countdown.test.ts` (koniec, zmiana przez północ, całodniowe, wielodniowe, „ile temu”).
Web+Playwright: po końcu „1 dzień temu”, stuknięcie → picker → nowe wydarzenie liczy w dół.

## Pojazdy: koszt 100 km bez absurdów (2026-12-03)

User: "na 100 km wychodzi mi 23 koła". Przyczyna: `costPerKm` brał okno 31 km
(odczyt 27.11 → tankowanie 02.12) i dzielił przez nie WSZYSTKIE wydatki auta z tych dni
(w tym duży jednorazowy). Teraz: róg auta = paliwo na 100 km (spalanie × cena litra,
"—" do 2. tankowania z przebiegiem); "wszystkie koszty / 100 km" (kafelek + "Skąd te
liczby") liczone na odcinku ≥ 1000 km od pierwszego zapisanego wydatku auta, z odczytami
z wpisów serwisu.

## Pojazdy: spalanie od pełnego do pełnego, dolewki (2026-12-03)

User: "skąd aplikacja wie, ile mam w baku — miałem pół baku i dolałem 17,1 l?". Appka stanu
baku nie zna i nie zgaduje. Formularz tankowania: "Do pełna" (domyślnie) / "Dolewka". Dolewki
doliczane do najbliższego pełnego; pierwsze pełne = punkt startu. Na liście tankowań pill
"pełny"/"dolewka" — stuknięcie przełącza (np. dla starych wpisów). Stan baku w % świadomie
NIE zrobiony (zgadywanie, wymagałby ciągłego wpisywania licznika). User: oznaczyć 17,1 l z 02.12
jako dolewkę.

## Paragony: poprawki produktów się uczą (2026-12-03)

User: "czasami jak poprawiam paragony, to później i tak nie łapie tego, jak poprawiłem z
produktów". Trzy przyczyny, naprawione: (1) zmiana nazwy pozycji w paragonie nie zapisywała
aliasu (uczył tylko ekran Produkty); (2) poprawiona kategoria była tylko fallbackiem — parser
wygrywał; niejedzeniowe nie były pamiętane wcale; (3) paragon z Share Sheet parsował się, zanim
pamięć się wczytała. Od 2026-12-06 pamięć produktów synchronizuje się też telefon↔komputer
(store/productMemoryStore.ts + doc `productMemory`).

## Podsumowanie roku + waga suwakiem (2026-12-06)

Karta roku w Kolekcji (od 31.12, sama wyskakuje 31.12 albo przy pierwszym wejściu w styczniu) i wpis
wagi przez ScrubNumber — zbudowane, patrz ARCHITECTURE §KOLEKCJA. Ograniczenia: km auta tylko gdy są
odczyty licznika/tankowania w roku; kroki/sen tylko z dni, które trafiły do dziennika kolekcji (od
2026-11-17 + 30 dni wstecz z Health Connect). Pomysł na potem: udostępnianie karty roku jako obrazka.

## Kolory zadań (2026-12-06)

Kolor tekstu i krawędzi kafelka (+ gradient) — zbudowane, patrz ARCHITECTURE §Zadania. Nie przeniesione na
widget i zegarek (tam kolor = pilność terminu) — do decyzji, czy własny kolor ma tam wygrywać.

## Filtry zadań zamiast zakładek (2026-12-06)

Zbudowane (ARCHITECTURE §Lista zadań). Otwarte: czy filtr ma się pamiętać po wyjściu z ekranu (teraz
resetuje się przy restarcie appki); TaskSearchSheet i TaskFilterSheet mają podobne chipy — kandydat do
połączenia w jedno okno, jeśli user uzna lupę za zbędną.

## Praca: etat i wykrywanie wypłat (2026-12-06)

Zbudowane (ARCHITECTURE §PRACA „Etat…”). User do zrobienia: w Pracy przypisać wykrytych nadawców do aktualnej i byłej
pracy, byłej ustawić „do” (koniec). Ograniczenia: urlop/L4 nie są odejmowane (wymiar = dni robocze); start dnia 8:00
na sztywno; nadawca rozpoznawany po nazwie z powiadomienia banku — inna pisownia = dopisz drugiego nadawcę.

## Potrącenia z wypłaty (2026-12-07)

Zbudowane (ARCHITECTURE §PRACA „Potrącenia…”). Tylko dla pracy na etat. Wpisy z potrąceń są generowane — ręczna
zmiana kwoty takiego wpisu wraca do ustawionej przy pracy (zmieniaj w Praca → Edytuj); usunięcie wpisu też wróci.

## Wypłaty tylko z szablonu / prefiksu / tagu (2026-12-07)

Zbudowane (ARCHITECTURE §PRACA „Wypłata = szablon…”). User do zrobienia: w każdej pracy ustawić szablon wypłaty
(nadawca przelewu) — Praca → ołówek → „Szablon wypłaty”.
