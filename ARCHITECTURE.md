# ARCHITECTURE.md — sapp2

Mapa ekranów i połączeń między nimi. Rozpisana przez usera (2026-10-26), zapisana tu
żeby się nie zgubiła między sesjami. Aktualizuj przy każdej decyzji o nowym
ekranie/połączeniu (patrz `CLAUDE.md`).

**Stan budowy** (2026-10-30): Dashboard w pełni zbudowany (monochromatyczny redesign,
patrz NEXT_STEPS.md). **Zadania ma teraz realne UI** (kalendarz tydzień↔miesiąc +
CRUD listy, offline-first przez `calendarStore`, patrz sekcja ZADANIA niżej) —
widget na pulpit JESZCZE NIE zrobiony. Daily/Finanse wciąż mają **lekki szkielet
struktury** (layout, sekcje, nagłówki — bez głębokiej logiki) — kolejność faz:
Zadania UI (zrobione) → widget → Finanse+parsery → Praca/Daily. *(Ten akapit jest z
2026-10-30, mocno nieaktualny co do Daily/Finanse — patrz NEXT_STEPS.md dla
faktycznego stanu. Pupil USUNIĘTY całkowicie, Faza 3.1 — patrz §PUPIL niżej.)*

Oznaczenia głębokości nawigacji:
- **GE** — Główny Ekran (jeden z 5 w navbarze)
- **PE** — Pod Ekran (`>`, jeden poziom głębiej)
- **PPE** — Pod Pod Ekran (`>>`, dwa poziomy głębiej)

## REDESIGN RDZENIA UI — "Sokki App Design" (Faza 3, 2026-11-01)

User: *"UZNAJ TEN DESIGN JAKO ABSOLUTNY CORE NASZEJ APK SAPP2 zacznij przebudowe"* —
pełny spec HTML (tokeny/zasady/komponenty/ekrany/logika) zapisany w repo jako
**`design/app-design.html`** (dokładnie ten plik, otwórz w przeglądarce — każdy ekran
klikalny, to ŹRÓDŁO PRAWDY dla kolejnych faz, nie ten opis). To w dużej mierze
FORMALIZUJE kierunek, w który appka już szła (monochromatyczny audyt Dashboardu
2026-10-30, "#D6D6D6 to domyślny biały", "tło = perfect BLACK" — user używał już
tych sformułowań wcześniej) — nie przypadkowy zwrot o 180°.

**Zakres tej rundy = FUNDAMENT (tokeny + fonty + biblioteka komponentów bazowych +
infrastruktura bottom-sheet), NIE przebudowa samych ekranów.** Ekrany
(Dashboard/Daily/Finanse/Zadania/Ustawienia) idą jako kolejne, osobne fazy
(3.2, 3.3, …), ten sam rytm co Finanse (2.1→2.7) — zbyt duży, nietestowalny skok
żeby robić to w jednej rundzie bez weryfikacji między krokami.

**Trzy decyzje zakresu podjęte SAMODZIELNIE (do korekty na życzenie)**:
1. **Spec = warstwa WIZUALNA/interakcji, NIE mandat na model danych.** Mockup ma
   przykładowe dane ze sztywną `category` per transakcja (`c:'Rozrywka'`) i parser
   bankowy po słowie-kluczowym z wyciągu — to jest DEMO-treść do zrobienia mockupu
   konkretnym, nie żądanie przywrócenia sztywnych kategorii (user sam je odrzucił,
   patrz redesign modelu niżej w §FINANSE) ani zastąpienia już działającego,
   przetestowanego nasłuchu powiadomień bankowych (Faza 2.5) parserem wyciągu.
   Realne dane/logika (tagi, nasłuch banku, receiptItems) ZOSTAJĄ — nowe komponenty
   renderują je, nie zastępują.
2. **Metryki zdrowia (Sen/Kroki/Tętno/Waga/Woda, Galaxy Watch/Health Connect) —
   ŚWIADOMIE ODŁOŻONE jako osobna, duża faza.** Appka NIE MA jeszcze żadnej
   integracji Health Connect — to byłby nowy natywny moduł/uprawnienia/sync, nie
   "tylko UI". Dopóki nie zbudowane: te kafle renderują się jako `ComingSoonRow`-owy
   placeholder (ten sam wzorzec co Subskrypcje/Praca/Pojazdy), NIE fałszywe dane.
3. **Bottom-sheet zastępuje `Modal`/dedykowane route PO EKRANIE, nie wszystkie
   naraz.** `AppBottomSheet` (patrz niżej) ma TEN SAM zewnętrzny kontrakt
   (`visible`/`onClose`/`children`) co `WydatkiModal`/`TransactionsModal`/
   `FoodCategoryItemsModal`/`AddExpenseModal` — migracja każdego popupu to zamiana
   JEDNEGO wrappera, nie przepisanie logiki. Dashboard jako pierwszy (najbardziej
   szczegółowo opisany w spec), reszta w kolejności faz.

**Decyzje usera (od razu po Fazie 3.1)**: zakładka **Pupil** USUNIĘTA CAŁKOWICIE
("usuwamy pupila zupełnie go nie będzie zakładka odpada" — patrz §PUPIL). Metryki
zdrowia POTWIERDZONE jako osobna, odłożona faza (opcja 1 z dwóch zaproponowanych) —
`ComingSoonRow` dla nich w Fazie 3.2, nie fałszywe dane.

### Fundament — ZROBIONE (Faza 3.1, 2026-11-01)

- **Nowe zależności**: `@gorhom/bottom-sheet` (^5.2.14), `expo-blur` (~15.0.8) —
  `react-native-reanimated`/`react-native-gesture-handler` appka już miała (zero
  nowego ryzyka tam). `app/_layout.tsx` owinięte w `GestureHandlerRootView` +
  `BottomSheetModalProvider` (wymóg biblioteki, montowane RAZ na szczycie drzewa,
  obejmuje też ekran spinnera logowania).
- **Tokeny** (`src/theme/colors.ts`) — WYRÓWNANE do dokładnych hexów ze spec gdzie
  się różniły (`text.bright`→`#F2F2F2`, `text.muted`→`#6E6E6E`, `accent.green`→
  `#22C55E`; `bg.primary`/`bg.card`/`text.primary` już były identyczne). Nowe grupy:
  `colors.ui` (`in`/`in2`/`line`/`dim`/`ur`/`urTxt` — tła wierszy/chipów, obrysy,
  JEDYNY realnie kolorowy akcent w systemie), `colors.sleep` (fazy snu, gotowe na
  Health Connect później). `colors.accent`/`colors.stat` ZOSTAJĄ na razie (~14 miejsc
  użycia) — wymierają screen-po-screenie przy migracji, nie wyrywane teraz.
- **Promienie** (`src/theme/index.ts`) — `radius.tile/inner/sheet/btn/chip` (18/10/
  28/16/12) dodane obok istniejących `sm/md/lg/xl/full`. `spacing` (indeksowany,
  `spacing[2]=8`/`spacing[3]=12`) już pokrywał `S{screenX,gap,tilePad}` ze spec 1:1 —
  zero nowych tokenów odstępu potrzebnych.
- **Fonty** — dodane `Inter_600SemiBold`/`Inter_800ExtraBold` (miała
  200/400/500/700/900) w `app/_layout.tsx`'s `useFonts`.
- **Biblioteka komponentów** (`src/components/design/`, NOWY folder — sibling
  `dashboard/finances/mood/tasks/ui`): `Tile` (kontener kafla, scale-on-press przez
  `Pressable` z `react-native-gesture-handler` — NIE zwykły RN `Pressable`, żeby
  współpracował z gesture-context otwartego sheeta; warianty `default/hot/static`,
  pulsująca kropka na `hot` odtworzona jako rozchodzący się pierścień, nie CSS
  box-shadow),
  `Row` (dawne "Item" ze spec — wiersz listy, opcjonalny `sublabel` dla 2-liniowych
  transakcji w Finanse), `Tag` (warianty `default/ur/fr/jd/alarm` — dzwonek z
  lucide), `PricePill` (wydatek=wypełniony, przychód=obrys zielony), `Segmented`
  (zakładki Teraz/Terminowe/Bez terminu z licznikiem), `MoreToggle` (2026-12-14: „Więcej opcji”
  w formularzach — rzadkie pola zwinięte; Stałe opłaty: czas trwania/tagi/notatka, Wymiany: słowa z
  paragonu, Praca: okres + potrącenia; rozwinięte same, gdy coś w nich jest), `ChipRow` (wariant zawijający
  i poziomo-scrollowalny z fade — `expo-linear-gradient`, appka już go miała,
  odtwarza CSS `mask-image` którego RN nie ma), `StackBar` (proporcjonalny pasek +
  legenda), `Bars` (słupkowy wykres kolumnowy, `Math.max(1,...)` na mianowniku to
  obowiązek wołającego, jak już w `foodStats.ts`).
- **Termin z tytułu zadania (2026-12-20)** — `utils/taskWhen.ts` `parseTaskWhen` (tylko koniec tytułu; „18.12” bez „o” = data; kwota „3.50” bez dnia ≠ godzina), w `AddTaskCard` tylko nowe zadanie z „Bez terminu”: podpowiedź pod tytułem, przy zapisie tytuł bez frazy + termin; × = ignoruj. Test `__tests__/taskWhen.test.ts`.
- **Fokus/klawiatura w popupie (2026-11-11)** — NIE używaj gołego `autoFocus` na
  `TextInput` w środku `AppBottomSheet` (na Androidzie klawiatura się nie
  pokazuje — `Modal` jeszcze nie ma fokusu). Zamiast tego `ref` na polu +
  `<AppBottomSheet initialFocusRef={ref}>` (fokus z `Modal`'s `onShow`). Wzorzec:
  `app/(tabs)/tasks.tsx` → `AddTaskCard`'s `titleRef`.
  Nowy wydatek (2026-12-20): `AddExpenseModal` `nameRef` (tylko nowy wpis, nie edycja/udostępniony paragon),
  „Dalej” na klawiaturze → `amountRef` (`submitBehavior="submit"`, klawiatura nie mruga).
  Nowy pojazd / nowa praca: fokus na nazwie, domyślna („Nowy pojazd”, „Pracodawca N”) zaznaczona `selectTextOnFocus`.
  Też (2026-12-20): `EventEditSheet` (tylko nowe), `TaskSearchSheet`, `WeatherSheet` (bez miasta; „zmień” w otwartym arkuszu = `autoFocus`, bo pole montuje się po `onShow`), `GoodThingSheet` (tylko nowy wpis dnia), `FolderSheet` (nowy/edycja). Goły `autoFocus` OK tylko dla pola, które pojawia się w JUŻ otwartym arkuszu.
- **Kopia zapasowa (2026-11-11)** — `services/cloudBackup.ts` zrzuca CAŁY
  AsyncStorage (poza `firebase:…`/`cloud_backup_…`) do `users/{uid}/backup`
  w Firestore, automat co ≥6h (`hooks/useAutoBackup.ts`). **Nowy store z
  `persist` = dopisz go do `store/allStores.ts` (przeładowanie po przywróceniu)
  i do `utils/backupSnapshot.ts` (`BACKUP_PARTS` z licznikiem albo
  `BACKUP_SETTINGS_KEYS`)** — pilnuje `__tests__/backupCoverage.test.ts`. Dane
  same w sobie trafiają do kopii automatycznie (generyczne `getAllKeys`).
  Audyt 2026-11-29 (user: „czy wszystko się zapisuje w kopii”): wszystkie 38
  store'ów + pamięć produktów/sprzedawców/wypłat są w kopii; po przywróceniu
  przeładowywało się tylko 22 (reszta, np. dobre rzeczy z dnia i osoby, mogła
  nadpisać przywrócone dane starym stanem) — teraz wszystkie + reset cache
  `paycheckSenders`. Poza kopią: sesja Firebase, `gcal_access_token`, `sync-*`,
  `cache-*`. Ustawienia → Kopia zapasowa → „Co jest w kopii” (`components/settings/
  BackupContentsSheet.tsx`): każda część — ile teraz, ile w ostatniej kopii
  (`BackupSummary.parts`, liczone przy wysyłce).
- **Nawigacja z otwartego sheeta (2026-11-11)** — przejście na inny ekran z
  wnętrza `AppBottomSheet` ZAWSZE przez jego `onClosed` (po animacji
  zamykania), nigdy w tym samym handlerze co zamknięcie — inaczej puste okno
  `Modal`a zostaje na wierzchu nowego ekranu (Android). Wzorce:
  `app/settings.tsx`'s `leave()`/`runPendingNav`, Dashboard's
  `goToTasksAfterClose`.
- **Klawiatura w arkuszu (2026-12-25)** — `components/design/NumPad.tsx` + `utils/padEntry.ts` (testy): do formularzy
  z kilkoma dokładnymi liczbami. W `footer` arkusza (stoi w miejscu, treść się przewija), jest od razu, jeden przycisk
  pod nią prowadzi „Dalej: litry” → „Dalej: kwota” → „Zapisz”. Pole wybrane ponownie jest zaznaczone: cyfra = od nowa,
  ⌫ = popraw końcówkę, przytrzymanie ⌫ = wyczyść; na webie działa prawdziwa klawiatura. Użycie: FuelSheet.
  Przebieg: `resolveOdometer` — wystarczą ostatnie cyfry (587 → 278 587, skok do 2000 km), `odometerProblem` nie
  puszcza mniejszego niż odczyt z wcześniejszego dnia ani większego niż późniejszy (wpis wsteczny).
  Klocki: `PadField.tsx` (jedno pole: nazwa + dopisek, duża liczba, przygaszony początek dopisany przez appkę) i
  `NumPadSheet.tsx` (gotowy arkusz „wpisz jedną liczbę”). Używają: FuelSheet, licznik (`app/vehicles.tsx`), saldo
  (Finanse), waga (stopka WeightSheet), kwota w nowym wydatku i stałej opłacie (hook
  `useSheetPad`: wejście w pole tekstowe chowa klawiaturę arkusza), limity (BudgetSheet, stopka). 
  **Stopka formularza** = `design/FormFooter.tsx` („Anuluj” + „Zapisz”; `miss` = czego brakuje, `left` = kosz przy edycji,
  `above` = klawiatura). Każdy nowy formularz jej używa; własny przycisk obok tylko `CancelButton` (FuelSheet, AddExpenseModal).
  **Kilka liczb między polami tekstowymi** = `usePadForm.tsx` (`usePadForm(visible, pola)` + `PadFooter`): stuknięta
  `PadPill` otwiera klawiaturę w stopce, nad klawiszami widać nazwę, liczbę i podpowiedzi (10/15/20 tys.). Używają:
  WorkSheet, DeadlineSheet, PartSheet, ustawienia pracy (`app/work.tsx`). Przebieg: `odoField` + `OdoPill` z `Pills.tsx`.
  **Zwykła klawiatura telefonu** (Ustawienia → Wygląd → „Klawiatura do liczb”, `store/numPadStore.ts`): `NumPad` rysuje
  wtedy niewidoczne pole i oddaje te same klawisze (`components/design/systemPad.ts`), więc formularze nic o tym nie
  wiedzą. Przejście z tekstu na liczbę zawsze przez `leaveText()`, nie `Keyboard.dismiss()`. Web: zawsze nasza.
  Panel klawiatury jest jaśniejszy (`c.ui.in2`, klawisze `c.ui.key`), a ⌄ w lewym dolnym rogu ją chowa: każdy `NumPad`
  dostaje `onHide`, stuknięcie pola otwiera ponownie. Okno z klawiaturą ma `maxHeightRatio` ≥ 0.92, żeby nie ucinała pól.
  **Schowek nad klawiaturą (2026-12-27)**: `NumPad` ma wymagane `paste` (`{decimals, maxInt, set}`) i pokazuje skopiowaną liczbę
  (`usePadClip.ts`, parser `clipNumber` w `padEntry.ts`: cały tekst musi być liczbą, inaczej nic). Czyta przy otwarciu klawiatury i po
  powrocie do appki, niczego nie zapisuje. Przełącznik: Wygląd i język → „Kwota ze schowka”. Web: tylko z wydaną zgodą, poza tym Ctrl+V.
  Kwoty z tekstu parsuj przez `parseNumberInput` („1 234,50”, „1.234,50”), nigdy gołym `parseFloat`.
- **Kwota po lewej (2026-12-25)** — `components/finances/AmountCol.tsx` w KAŻDEJ liście transakcji: kwota na grubo w
  stałej kolumnie, potem tytuł i mniejszy podpis. `TxAmount` = wydatek czerwony, przychód zielony (`txFlow`), BEZ „+” i „−” (kolor już to mówi); listy z
  samymi wydatkami (auto, stałe opłaty, podział kategorii) bez koloru. Sumy grup, dni i kategorii zostają po prawej.
- **Czerwony oszczędnie (2026-12-25)** — najwyżej jeden czerwony element na kartę (Budżety: tylko „… ponad limit”); resztę
  pokazuj jasnością szarego. User: „nie podkreśla, tylko wprowadza chaos”.
- **Pola liczbowe (2026-11-11)** — `components/design/NumberInput.tsx`
  (`value: number | undefined`, `onChangeValue`), NIGDY `value={String(liczba)}`
  z parsowaniem co znak (gubi przecinek, nie da się skasować "0"). Nie dodawaj
  `selectTextOnFocus` na tych polach — na webie zjadał pierwszy wpisany znak.
- **`AppBottomSheet`** (`src/components/design/AppBottomSheet.tsx`) — `visible`/
  `onClose`/`children` + opcjonalne `header`/`footer`/`scrollable`/
  `initialFocusRef`. Kontrakt bez
  zmian od Fazy 3.1, ale WEWNĘTRZNA implementacja PRZEBUDOWANA OD ZERA w Fazie
  3.15 (2026-11-04, KRYTYCZNE — patrz NEXT_STEPS.md punkt 6 po pełną historię
  dochodzenia). **Już NIE `@gorhom/bottom-sheet`** (biblioteka CAŁKOWICIE
  usunięta z appki po tym jak user na realnym Samsungu zgłosił, powtarzalnie,
  że ŻADEN popup w ogóle się nie otwierał — dwa targetowane fixy w gorhom
  samym, włącznie z `overrideReduceMotion`, nie pomogły; diagnostyka
  `Alert.alert()` potwierdziła że JS/dotyk/natywne nakładki działają OGÓLNIE
  na urządzeniu, problem był w 100% izolowany do samej biblioteki).
  Teraz: goły, wbudowany RN `Modal` (`transparent`, `statusBarTranslucent`,
  `animationType="none"` — WŁASNA animacja zamiast wbudowanej, patrz niżej),
  ZERO zależności od reanimated/worklets/gorhom w samym mechanizmie
  prezentacji. Backdrop własny: `TouchableWithoutFeedback` (tap=zamknij) +
  `BlurView` (`expo-blur`, `experimentalBlurMethod="dimezisBlurView"` na
  Androidzie — domyślny tryb tam to `'none'`, czyli CICHE spadnięcie do
  samego przyciemnienia bez realnego rozmycia) + `rgba(0,0,0,.6)`.
  Backdrop (opacity) i sheet (translateY) animowane NIEZALEŻNIE przez
  OSOBNE JS-driven `Animated.Value`y z 'react-native' (ŚWIADOMIE nie
  reanimated — cel przebudowy był wyeliminować tę warstwę jako podejrzaną)
  — konieczne bo `Modal`'s wbudowane `animationType="slide"` animowało
  CAŁĄ zawartość (backdrop+sheet) jako jedną bryłę, więc blur wjeżdżał od
  dołu razem z sheetem zamiast po prostu płynnie się pojawić w miejscu
  (2026-11-04, user: "ten blur powinien być natychmiastowy smooth a on się
  wysuwa od dołu"); `modalVisible` (stan lokalny, osobny od propa
  `visible`) trzyma `Modal` zamontowany przez czas trwania animacji
  zamykania. "Dynamiczny" rozmiar (rośnie do treści, max 78% ekranu, od
  tego momentu scrolluje) osiągnięty BEZ żadnej biblioteki pomiarowej —
  `sheet` ma `maxHeight`, `header`/`footer` są zwykłymi (nie-flex) dziećmi,
  środkowy `ScrollView` dostaje WŁASNY `style` (NIE tylko
  `contentContainerStyle`!) z `flexShrink:1` — bez tego `style` na samym
  komponencie `ScrollView` nie ma ograniczonej wysokości i rośnie do pełnej
  treści zamiast przycinać się i scrollować (2026-11-04, user: długi
  paragon w Finansach — "nadal nie działa scroll... nie da się
  scrollować" — DRUGI, inny bug niż wcześniejszy konflikt zagnieżdżonych
  scrolli, patrz `nestedScrollEnabled` w ChipRow/ReceiptItemRow). `TextInput`y
  WEWNĄTRZ sheeta to zwykły `TextInput` z 'react-native' (NIE gorhom's
  `BottomSheetTextInput` — ten sheet nie ma już własnego gestu
  przeciągania, więc nie ma z czym konkurować o fokus; 6 konsumentów z
  `BottomSheetTextInput`/`BottomSheetFlatList` przełączonych z powrotem na
  zwykłe `TextInput`/`FlatList`). `BottomSheetModalProvider` USUNIĘTY z
  `app/_layout.tsx` (nic go już nie potrzebuje) — `GestureHandlerRootView`
  w `app/_layout.tsx` ZOSTAJE, ale `AppBottomSheet` ma TERAZ WŁASNY, DRUGI
  `GestureHandlerRootView` WEWNĄTRZ `Modal`-a — `Modal` renderuje swoją
  treść w OSOBNYM natywnym oknie (Android `ReactModalHostView`), poza
  hierarchią głównego roota, więc gesty `react-native-gesture-handler`
  (MoodPad's `Gesture.Pan()`, `Toggle`/`Segmented`) bez własnego roota W TYM
  oknie po prostu się nie rejestrują (2026-11-04, user: w Humorze "nie mogę
  kliknąć" — regresja z przejścia na `Modal`, dokładnie ten mechanizm który
  `MoodModal.tsx`'s stary komentarz już raz opisywał jako "rozwiązany"
  pod gorhom). Klawiatura: `KeyboardAvoidingView behavior="height"` na
  Androidzie (nie `undefined`) — `Modal` jako własne natywne okno NIE
  dziedziczy `android:windowSoftInputMode="adjustResize"` z manifestu
  Activity, więc bez tego klawiatura całkowicie zasłaniała sheet zamiast
  go przesunąć (2026-11-04, user: zrzut z zasłoniętym "Nowe zadanie").
- **AddExpenseModal przy zamykaniu** trzyma ostatni `editingExpense` (ref) i resetuje formularz dopiero w `onClosed` — inaczej podczas animacji zjazdu (gest wstecz) mrugał pusty "Nowy wydatek" (2026-12-09).
- **Wszystkie popupy w appce** używają `AppBottomSheet` (MoodModal/
  AddExpenseModal/ProductsModal/TransactionsModal/WydatkiModal/HabitsModal/
  FoodCategoryItemsModal/DayDetailModal/MonthViewModal/AddTaskCard-composer/
  balance-edit) — zero plain `Modal` nigdzie w repo (Faza 3.8 dokończyła
  migrację; Faza 3.15 wymieniła implementację pod spodem, bez dotykania
  żadnego z tych konsumentów poza usunięciem gorhom-specific TextInput/
  FlatList wariantów).

Zweryfikowane: `npx tsc --noEmit`/`npx jest` 180/180 czysto, `npx expo prebuild
--platform android` generuje poprawny natywny projekt (Faza 3.15 to czysto JS
fix, zero zmian natywnych). **Pierwsza w całej tej serii sesji rzeczywista
weryfikacja WIZUALNA treści popupu** — `expo web`+Playwright nigdy wcześniej
nie renderował ŻADNEJ zawartości bottom-sheeta pod `react-native-web` (znany
ślepy punkt od Fazy 3.9, bo gorhom's portal tam nie działał); z nowym
`Modal`-em Humor i "Nowe zadanie" oba renderują się w pełni.

**Faza 3.2 (Dashboard) — ZROBIONA (2026-11-01, "dawaj")**, patrz §DASHBOARD wyżej
po pełny opis co realne/co stub.

**Faza 3.3 (Daily) — ZROBIONA (2026-11-01, "dawaj skończ wszystko")**, patrz
§DAILY wyżej.

**Faza 3.4 (Finanse, główny ekran) — ZROBIONA (2026-11-01, "dawaj skończ
wszystko")**, patrz §FINANSE niżej. Popupy świadomie bez zmian (ciąg dalej).

**Faza 3.5 (Zadania) — ZROBIONA (2026-11-01, "dawaj skończ wszystko")**, patrz
§ZADANIA niżej.

**Faza 3.6 (bottom-sheet: pierwszy popup, `MoodModal`/Daily) — ZROBIONA
(2026-11-02)**, user po zrzucie ekranu Daily: "wgle sie nie postarałeś... ze
animacje jak blur wylatuje, wyglądało 1do1 jak tam". Dwie rzeczy naraz:
1. **Realny bug, nie estetyka** — kafel "Nastrój" renderował się jako wąski,
   wyśrodkowany pasek, nie pełna szerokość rzędu. Naprawione w `Tile.tsx` (patrz
   komentarz tam), zweryfikowane zmierzonym `getBoundingClientRect()` w izolowanym
   `react-native-web` renderze (nie samym screenem — pierwsze podejście screenem
   wygłądało identycznie dla buggy/fixed wersji i zmyliło). Dotyczy KAŻDEGO
   interaktywnego kafla na wszystkich 4 przebudowanych ekranach, jeden fix w
   jednym miejscu.
2. **Brakująca fidelity bottom-sheet/blur** — `AppBottomSheet.tsx` istniał od
   Fazy 3.1, ale ŻADEN popup go nie używał. `MoodModal.tsx` (jedyny popup na
   Daily, dokładnie to co user miał na ekranie) jako pierwszy realny migrant —
   `header`/`footer` propsy dodane do `AppBottomSheet` przy tej okazji (potrzebne
   bo MoodModal ma stały nagłówek z przełącznikiem widoku + przypięty przycisk
   "Zapisz", nie goły blob treści). Szczegóły: §DAILY "Humor / Nastrój" wyżej,
   AppBottomSheet opis wyżej.

**Ustawienia — styl 1:1 z Fazy 3.1, struktura NIE identyczna co spec
(uzasadnione, patrz niżej).** Poprawka (2026-11-02, user: "miało być 1do1...
żeby wszystko miało ten sam styl nawet ustawienia") do wcześniejszej wersji
tego akapitu, która błędnie opisywała `design/app-design.html`'s `#set` jako
"5 kafli-kategorii, tap wchodzi w pełną listę" — PO ponownym przeczytaniu
mockupu, `#set` wcale nie ma drugiego poziomu: to 5 `.tile.static` kart
(Profil/Połączenia/Finanse/Cele/Aplikacja) z wierszami `.set` WPROST w środku,
ZAWSZE widocznymi, bez tapu. `app/settings.tsx` miał inaczej: kafel-kategoria →
tap → osobny widok pełnej listy (port wzorca z sapp). Naprawione:
- **Drill-down USUNIĘTY** — `activeSectionId` i cały "kategoria → pełna lista"
  stan/branch zniknęły. Sekcje renderują się TERAZ wszystkie naraz, jedna pod
  drugą, każda jako podpis `.cap` (ten sam co podpisy kafli na Daily/Zadaniach)
  + karta z wierszami wprost pod nim — dokładnie mechanika spec.
- **`radius.lg`(16) → `radius.tile`(18)** na kartach sekcji/polu szukania —
  dokładny token, nie "podobny".
- **`Toggle`** (`src/components/design/Toggle.tsx`, nowy) zamiast natywnego
  `Switch` z `trackColor.true: colors.accent.green` — natywny Switch kolorował
  stan "włączone" ZIELENIĄ, co łamało własną zasadę appki "kolor TYLKO jako
  funkcjonalny akcent" (patrz colors.ts) i nie miało odpowiednika w spec.
  `Toggle` matchuje `.tog` 1:1 (monochromatyczny: jasny tor + czarna kropka
  gdy włączone, ciemny tor + wygaszona kropka gdy wyłączone).
- Nagłówek: `fontSize`/`fontFamily`/`color` wyrównane do `.h1` (22→20/
  Inter_900Black/`text.bright`), ten sam co inne ekrany. Wyśrodkowanie +
  `ChevronLeft` ZOSTAJE (Ustawienia to pushowany ekran z realnym "wstecz" w
  `app/settings.tsx`, nie tab — to nawigacja, nie styl, spec jej nie definiuje).

**Co NIE zmienione, świadomie** — `app/settings.tsx` to WCIĄŻ przeszukiwalna,
scrollowalna lista dziesiątek realnych ustawień (bank-nasłuch, diagnostyka,
alerty, haptyka, konto Google…), nie nieprzewijalny czteropolowy grid jak
pozostałe 4 ekrany. Spec's `#set` jest `overflow:hidden`/nieprzewijalny jak
wszystkie inne screeny, ale to DZIAŁA tam tylko bo to uproszczone demo (5 kart
× 2-4 wiersze = ~12 wierszy total, mieści się). Realna treść Ustawień jest
WIELE RAZY większa (dziesiątki pozycji w 6 sekcjach) — upakowanie w
nieprzewijalny ekran by je OBCIĘŁO (spec's `overflow:hidden`, nie scroll), nie
pomieściło. Pole szukania (nie istnieje w spec — tam niepotrzebne przy 12
wierszach total) ZOSTAJE z tego samego powodu realnej skali. Odznaki ikon/
"Zgoda"/opisy-podtytuły pod etykietami też ZOSTAJĄ — to realna, celowo
dodana wcześniej w tej sesji wartość (user explicite prosił o te konkretne
rzeczy 2026-11-01, "nie rozróżniam nazwy kategorii od podkategorii... jak coś
jest pozwoleniem żeby miało symbol"), nie niedopasowanie stylu do usunięcia —
demo mockupu nie ma ich TYLKO bo demo nie ma nic do opisywania/oznaczania.

**Faza 3.8 (bottom-sheet: WSZYSTKIE pozostałe popupy) — ZROBIONA (2026-11-02,
user: "dawaj")** — kontynuacja Fazy 3.6. KAŻDY popup w appce (Dashboard/Daily/
Finanse/Zadania) jest teraz `AppBottomSheet`, zero plain `Modal` nigdzie w repo
(zweryfikowane grepem `<Modal` po całym `app/`+`src/`). Migrowane: `WydatkiModal`+
`FoodCategoryItemsModal` (Dashboard/Finanse), `AddExpenseModal`/`ProductsModal`/
`TransactionsModal`/balance-edit (Finanse), `DayDetailModal`/`MonthViewModal`/
`AddTaskCard`-kompozytor (Zadania). Szczegóły per-popup w §DASHBOARD/§FINANSE/
§ZADANIA niżej i w NEXT_STEPS.md "Faza 3.8".

**Faza 3.9 (real-device bugi + pętla wizualna `expo web`) — ZROBIONA (2026-11-02,
user zrzutami z telefonu: kafel "Nastrój" skurczony do ~0 wysokości, kafel
"Jedzenie PLN/dzień" pusty, kolumny rzędów nierówne; potem DESIGN.md + `design/rn/`
referencja).**

1. **`Tile.tsx` — DRUGA runda tego samego bugu, inny fix.** Faza 3.6/3.7's
   dwuwidokowa struktura (`Pressable` owijający `Animated.View`, każdy ze swoim
   `style`) WYGLĄDAŁA naprawiona w zweryfikowanym `react-native-web` teście, ale
   na prawdziwym Androidzie dalej kolapsowała. Powtórzony test (dokładna kopia
   realnej struktury obu ekranów) TYM RAZEM NIE odtworzył błędu wcale —
   rozbieżność między silnikiem CSS przeglądarki a prawdziwym Yoga, której nie
   dało się dalej zdiagnozować bez urządzenia. Zamiast kolejnej łatki: dwuwidokowa
   struktura USUNIĘTA CAŁKOWICIE. Interaktywny kafel to teraz JEDEN element
   (`Animated.createAnimatedComponent(Pressable)`), strukturalnie identyczny ze
   statycznym kaflem (który nigdy nie miał tego bugu — najmocniejszy dostępny
   dowód że podwójny widok, nie flex sam w sobie, był źródłem problemu). `s.fill`/
   `s.stretch` (martwe po refaktorze) USUNIĘTE.
2. **Pętla wizualna `expo start --web` + Playwright — NOWA, trwała infrastruktura**
   (DESIGN.md §9: "Weryfikacja wizualna jest obowiązkowa... Ekran jest skończony
   dopiero, gdy wyglądają tak samo [jak `app-design.html`]"). Zainstalowane:
   `react-dom`/`react-native-web`/`@expo/metro-runtime`. Dwie przeszkody
   naprawione PERMANENTNIE (nie obejściami jednorazowymi):
   - `babel-strip-import-meta.js` + warunek `platform==='web'` w `babel.config.js`
     — Metro-na-webie parsuje `import.meta` (martwa gałąź wewnątrz zustand's
     `devtools` middleware, bundlowana mimo że appka używa TYLKO `persist`, bo
     Metro nie tree-shake'uje nieużywanych eksportów) jako twardy SyntaxError w
     zwykłym `<script>`. Dotyczy WYŁĄCZNIE web-buildu, native/Hermes buduje się
     bez tego od zawsze.
   - `useAuthUser.ts`'s `Platform.OS==='web'` → fake zalogowany user, pomija
     prawdziwe Firebase `onAuthStateChanged`. Prawdziwe logowanie Google w
     headless Playwright nie jest wykonalne; appka i tak jest WYŁĄCZNIE na
     Androida (CLAUDE.md), `Platform.OS==='web'` NIGDY nie zachodzi w prawdziwym
     buildzie — bezpieczne na stałe w repo, nie "do usunięcia przed commitem".
   - Użycie: `npx expo start --web --port 8081` (w tle) + Playwright
     `page.goto('http://localhost:8081/<trasa>')`, viewport 390×844, screenshot
     obok `page.goto('file://.../design/app-design.html')`'s `.phone` elementu
     (ten sam viewport) — PIERWSZA metoda weryfikacji tej sesji, która renderuje
     PRAWDZIWY kod appki (nie ręcznie kopiowaną aproksymację jak poprzednie
     `react-native-web`-testy w scratchpadzie) i faktycznie złapała/potwierdziła
     powyższe bugi.
3. **Konkretne, zweryfikowane TĄ pętlą naprawy:**
   - `Bars.tsx`'s `minHeight: 2` → `3` (DESIGN.md §"Stany puste": "słupki z zerem
     → słupek 3 px", dokładna wartość ze spec).
   - Dashboard's "Bezpieczne wydatki" — `safePerDay < 0` pokazywało surową ujemną
     liczbę ("-2 PLN/DZIEŃ", ze zrzutu usera) zamiast DESIGN.md's "bezpieczne
     wydatki < 0 → czerwone 0 + „brak X zł", nigdy liczba ujemna". Naprawione w
     `app/(tabs)/index.tsx`.
   - `app/(tabs)/daily.tsx`'s `moodRow: {minHeight: 100}` zostaje jako dodatkowa
     siatka bezpieczeństwa (nieszkodliwa, test nie pokazał że była konieczna PO
     fixie Tile.tsx, ale tani koszt).

**`design/DESIGN.md`** (NOWY, 2026-11-02, przysłany przez usera jako zaktualizowany,
precyzyjniejszy spec — zastępuje nieformalne odwołania do `app-design.html` jako
JEDYNEGO źródła). Zawiera m.in. "twarde zasady" przeniesienia na RN: jawne
szerokości siatki zamiast `flex` w rzędzie z `gap` (`col = (W−24−3·8)/4`),
zaprojektowane stany puste per typ danych, `FitList` z ghost-wierszami. Referuje
`design/rn/` jako "gotowy, sprawdzony kit" (theme.ts/layout.tsx/NavBar.tsx/
DashboardScreen.tsx) — przesłany przez usera tego samego dnia, patrz Faza 3.10.

**Faza 3.10 (Dashboard na kit `design/rn/`) — ZROBIONA (2026-11-02, user przesłał
kit).** Kit skopiowany 1:1 do `src/ui/` (`theme.ts`/`layout.tsx`/`DashboardScreen.tsx`/
`NavBar.tsx`) — jedyne zmiany względem przesłanych plików: `NavBar`'s `ICONS`
(`finance`→`finances`, dopasowanie do nazw plików w `app/(tabs)/`) i nowy wymagany
prop `onSettingsPress` zamiast `navigation.navigate('settings')` (Ustawienia to
stack-route POZA grupą `(tabs)` w tej appce — `app/settings.tsx` — nie piąta
zakładka wewnątrz tego Tabs navigatora, więc nawigacja w obrębie navigatora nie
miałaby dokąd trafić). Reszta kitu (grid, style, komponenty) BEZ ZMIAN — zero
własnych wartości koloru/rozmiaru/odstępu poza `theme.ts` z kitu, per
PROMPT_CLAUDE_CODE.md.

`app/(tabs)/index.tsx` przebudowany na cienki adapter: zbiera prawdziwe dane
(te same store'y/hooki co stary Dashboard z Fazy 3.2 — `calendarStore`/
`expensesStore`/`foodStats`/`useWydatkiData`/`utils/balance.ts`), mapuje je na
kitu's `DashData` i renderuje `<DashboardScreen {...data} />` + `WydatkiModal`
obok (ten sam popup co wcześniej, otwierany przez `onOpen('foodDay'|'foodMonth'|
'tx'|'safe')`). `streaks`/`sleep` nadal `null` (appka nie ma store'a nawyków ani
Health Connect) — kit renderuje `null` jako zaprojektowany stan pusty z DESIGN.md
("0" przygaszone + "brak"), nie fałszywy mock.

`app/(tabs)/_layout.tsx`: stary `TabBar.tsx` (ręczne liczenie aktywnej trasy z
`usePathname()`) USUNIĘTY, zastąpiony kitu's `NavBar` jako `tabBar` prop `<Tabs>`
— `active`/podświetlenie teraz z `BottomTabBarProps`'s `state`, nie ręcznie. Kolejność
zakładek jawna przez `<Tabs.Screen name=.../>` (`index`→`daily`→`finances`→`tasks`)
— BEZ TEGO expo-router rejestruje trasy w kolejności wczytywania plików z dysku
(alfabetycznie-podobnej, ale nie identycznej z zamierzoną kolejnością Dashboard→
Daily→Finanse→Zadania) — złapane dopiero w zrzucie z pętli wizualnej (ikonka
"Finanse" i "Zadania" były zamienione miejscami).

Zweryfikowane pętlą z Fazy 3.9 (`expo start --web` + Playwright, 390×844, obok
`design/app-design.html`) — siatka kolumn teraz wyrównana MIĘDZY rzędami (był to
realny powód "kolumny się rozjeżdżają", nie kosmetyka: stary `Tile.tsx` miał
`flex:1` domyślnie + `style` nadpisujący wagami (`flex:3` itp.) per wołający —
dokładnie ten anti-pattern, przed którym ostrzega komentarz w kitu's `layout.tsx`,
różne sumy wag w różnych rzędach dają różne szerokości kolumn. Kit liczy szerokość
JAWNIE z kontekstu (`col = (W − 2·S.x − 3·S.gap) / 4`, `tile(span) = span·col +
(span−1)·gap`), więc kolumna w każdym rzędzie ma identyczną szerokość niezależnie
od tego ile kafli/jakiego `span` jest w rzędzie obok. Fonty/zaokrąglenia/odstępy
zgodne, zero błędów w konsoli przeglądarki.

**Faza 3.10 dokończona (2026-11-02) — wszystkie 4 główne ekrany na kicie.** Po
Dashboardzie (wyżej) ten sam traktament dostały, screen po screenie, zawsze z
pętlą wizualną `expo start --web` + Playwright 390×844 obok `design/app-design.html`,
zrzuty pokazane userowi po każdym:
- **Daily** — kit nie ma `DailyScreen`, więc przebudowa poszła wprost z
  `design/DESIGN.md`'s "twardych zasad" + `src/ui/layout.tsx`'s prymitywów
  (`Screen`/`Row`/`Tile`/`StatTile`/`Cap`). Sen/Kroki/Tętno/Waga/Woda — `StatTile
  value={null}` (wbudowany zaprojektowany stan pusty), Sen dostał dedykowany
  "0h 00m" + "Połącz zegarek" 1:1 z kitu's Dashboard sleep-tile. Nastrój bez zmian
  logiki (`useMoodStore`/`MoodModal`).
- **Finanse** — też bez odpowiednika w kicie, ta sama metoda. Przy okazji
  złapany i naprawiony drobny, sprzed-tej-rundy bug: "Podział" pokazywał
  "0,003 PLN" (suma `Math.max(x,0.001)` floorów używanych tylko do proporcji
  słupka, nie prawdziwa suma) — rozdzielone na osobne wartości dla słupka i dla
  wyświetlanego tekstu. Praca/Najbliższa opłata (brak store'a `bills`) →
  `StatTile value={null}`, zastępuje stare ręczne "wkrótce — kalendarz/rachunki"
  (łamało regułę "nigdy wkrótce" sformalizowaną w DESIGN.md już PO napisaniu
  tamtego kodu). FAB "+"/wszystkie popupy bez zmian (realne funkcje, poza
  zakresem kitu).
- **Zadania** — też bez odpowiednika w kicie. Nowość: nagłówek dostał zakres
  tygodnia ("2 – 8 LIS", lokalny `weekRangeLabel`) — brakowało go względem
  mockupu. `WeekMonthCalendar.tsx`/`TaskRow.tsx` bez zmian logiki (realny
  kalendarz/store zadań), Segmented+"+" inline (nie floating FAB, zgodnie ze
  spec) bez zmian.
- **Ustawienia** — ŚWIADOMIE bez zmian w tej rundzie. Wcześniejsza decyzja
  (2026-11-02, przed Fazą 3.9) już ustaliła, że to przeszukiwalna, sekcjonowana
  lista dziesiątek realnych ustawień, nie grid 4-kolumnowy jak spec's `#set`
  (5 prostych demo-kafli) — kolory już wyrównane do `theme.ts` globalnie, zero
  dodatkowej pracy potrzebne. Kit nie ma tu zastosowania (nie jest listą
  ustawień, tylko siatką kafli).

**Stary `src/components/design/{Tile,StatTile,Row,PricePill,Bars,StackBar,
FitList}.tsx` USUNIĘTE** (2026-11-02, po potwierdzeniu grepem zera pozostałych
importów) — wszystkie 4 ekrany są teraz na `src/ui/layout.tsx`. `Segmented.tsx`/
`Tag.tsx`/`ChipRow.tsx`/`AppBottomSheet.tsx`/`MoodPad.tsx`/`Toggle.tsx` ZOSTAJĄ,
wciąż żywe, poza zakresem tej migracji.

**Faza 3.11 (nawyki: Woda/Słodycze/Trening) — HISTORIA: kafle usunięte 2026-11-09, store, typy i dane
usunięte 2026-12-20 (opis poniżej nieaktualny, zostaje jako zapis decyzji).** (2026-11-02, user: "zrób
tę apkę w pełni funkcjonalną, trzymaj się zasad które mamy"). Pierwszy z
dwóch dużych stubów z Fazy 3.2/3.10 dostał realny store — DRUGI (Health
Connect) zostaje świadomie odłożony, bo wymaga natywnej integracji z
urządzeniem niemożliwej do zbudowania/zweryfikowania bez fizycznego Androida,
w przeciwieństwie do nawyków (czysty software, tap-to-toggle, jak Nastrój).

- **Model** (`src/types/habits.ts`): jeden `HabitDay` na dzień, 3 booleany
  (`water`/`sweets`/`training`), `true` = "udało się" symetrycznie dla
  wszystkich trzech (woda: wypiłem dość, słodycze: obyło się bez nich, trening:
  potrenowałem) — jeden kształt danych, jedna funkcja streaka dla wszystkich.
- **Store** (`src/store/habitsStore.ts`) — ten sam wzorzec co `moodStore.ts`
  (zustand+persist+AsyncStorage, offline-first, zero Firestore w akcjach).
- **`utils/habitStreak.ts`** — passa = kolejne dni wstecz z `true`, przerywana
  pierwszym `false`/brakiem. Dziś bez rekordu (user jeszcze nie zaznaczył) NIE
  zeruje wczorajszej passy — liczenie zaczyna się wtedy od wczoraj (grace
  period przez cały dzień), dziś jawne `false` PRZERYWA (0). 6 testów
  (`__tests__/habitStreak.test.ts`), w tym rozróżnienie kluczy (jeden nawyk
  nie wpływa na streak drugiego tego samego dnia).
- **`HabitsModal.tsx`** (`src/components/dashboard/`) — jeden popup na
  wszystkie 3 nawyki naraz (tematycznie powiązane, nie ma sensu osobny sheet
  na jeden toggle), otwierany z Dashboardu przez `onOpen('streak', key)` (kit's
  `DashboardScreen` już to wołał — `key` tylko ustawia kolejność w popupie,
  nie zawęża widoku). Tap na wiersz = toggle dzisiejszego stanu, żywy streak
  przelicza się natychmiast. Styl 1:1 z kitu (`C`/`T`/`R`/`S`/`F` z
  `src/ui/theme`), "ON" = odwrócone kolory jak `StatTile`'s `hot` wariant.
- **`app/(tabs)/index.tsx`** — `streaks: {water,sweets,training}` liczone z
  `habitStreak` zamiast `null,null,null`. Realne `0` (user jeszcze nic nie
  zaznaczył) renderuje się jako zwykłe, niemdlone "0 dni" — NIE jako
  zaprojektowany pusty stan ("brak") — bo źródło danych już istnieje, `0` jest
  prawdziwą wartością, nie brakiem danych. Potwierdzone zrzutem: kafle
  pokazują teraz "0 DNI WODA" zamiast starego "0 BRAK WODA".

**Znalezisko tej rundy — pętla wizualna (`expo web`+Playwright) NIE łapie
bottom-sheetów.** Próba interaktywnego kliknięcia kafla→otwarcia
`HabitsModal`-a w web-podglądzie pokazała, że `@gorhom/bottom-sheet`'s
`BottomSheetModal.present()` w ogóle nie prezentuje się pod `react-native-web`
w tym środowisku (reanimated worklet/gesture-handler zależności, które web
prawdopodobnie inaczej inicjalizuje) — zweryfikowane KONTROLNIE na dużo
starszym, wcześniej "zweryfikowanym" `WydatkiModal`-u (ten sam wynik: zero
reakcji po kliknięciu). Pętla wizualna z Fazy 3.9/3.10 łapała WYŁĄCZNIE
układ/siatkę BAZOWEGO ekranu (co było jej jedynym zadeklarowanym celem w
PROMPT_CLAUDE_CODE.md) — nigdy nie testowała zawartości popupów, mimo że
wcześniejsze opisy ("Zweryfikowane expo start --web...") mogły to sugerować
czytelnikowi. Treść POPUPÓW (Humor/Wydatki/nowy Nawyki/balance-edit/itd.)
pozostaje możliwa do zweryfikowania WYŁĄCZNIE na prawdziwym urządzeniu —
dopisane jawnie do listy "DO PRZETESTOWANIA" w NEXT_STEPS.md, żeby nie
zakładać inaczej w kolejnych fazach.

**Faza 3.12 (Health Connect: Sen/Kroki/Tętno/Waga/Woda) — ZROBIONA (2026-11-02,
user: "masz w sapp jak były połączenia z health czemu nie możesz tego zrobić na
podstawie jak tam").** Poprawka na moje wcześniejsze założenie — "niemożliwe do
zweryfikowania bez telefonu" ≠ "niemożliwe do napisania". Port z `/home/user/
sapp`'s działającej integracji (`react-native-health-connect` — sapp miał v3,
tu zainstalowane ^4.1.3, API funkcji identyczne, TYLKO kształt surowych
rekordów `Mass`/`Volume` się różni, `healthConnectService.ts` konwertuje sam).
`plugins/withHealthConnectQueries.js` — PRZYCIĘTY port (biblioteki własny
bundlowany plugin w v4 już dodaje rationale/`ViewPermissionUsageActivity`,
sapp's v3-era wersja to dublowała; zostaje TYLKO `<queries>` + wstrzyknięcie
`HealthConnectPermissionDelegate.setPermissionDelegate(this)` do
`MainActivity.onCreate` — biblioteka ma to pole `lateinit`, nic go samo nie
inicjalizuje). `healthStore.ts`/`useHealthSync.ts` — ten sam cache+persist+
throttled-cichy-sync wzorzec co nawyki. Ustawienia dostały sekcję
"Połączenia". Dashboard's `sleep` i Daily's 4 StatTile'e czytają prawdziwe
dane, z zerową zmianą wizualną dla usera bez zegarka (ten sam pusty stan).
Zweryfikowane `npx expo prebuild --platform android --no-install` (config-
plugin NIE wykonuje się przy `expo export`, tylko bundluje JS) — potwierdzone
bezpośrednio w wygenerowanym `AndroidManifest.xml`/`MainActivity.kt`, potem
USUNIĘTE (CNG, nie commitujemy natywnego projektu). Szczegóły i pełna lista
"DO PRZETESTOWANIA" w NEXT_STEPS.md "Faza 3.12" — to NAJMNIEJ zweryfikowana
funkcja w appce, prawdziwy pierwszy test dopiero na telefonie.

**Następne fazy** — "Płatności cykliczne" (store `bills`, odblokuje pełne
"Bezpieczne wydatki"/"Najbliższe 48h"/Finanse's Praca+Najbliższa opłata) —
jedyny duży stub, który zostaje. Rzeczywisty render/dotyk na urządzeniu
(scroll vs no-scroll, gesty, FitList ghost-wiersze, kolejność navbaru, TREŚĆ
KAŻDEGO POPUPU, i teraz Health Connect) nadal NIE był możliwy do
zweryfikowania w tym środowisku — PRIORYTET na następny test na telefonie,
lista w NEXT_STEPS.md "Faza 3.12".

## LOGOWANIE GOOGLE A KALENDARZ (2026-12-13)
- `signInWithGoogle` (services/googleAuth.ts) — bez zakresów wrażliwych (opublikowana appka bez weryfikacji Google).
  Anulowanie wyboru konta (google-signin v16 zwraca `type: 'cancelled'`, nie rzuca) → `Error('cancelled')`; tekst błędu
  dla człowieka: `utils/loginError.ts` `loginErrorText` (anulowanie = cisza, sieć, DEVELOPER_ERROR, brak Usług Google Play, okienko na webie).
- Kalendarz: `connectGoogleCalendar` (`addScopes` calendar.events, fallback `signIn` z zakresem) → `gcal-connected`='1'.
  `calendarConnected()` (stary token `gcal_access_token` = połączony), `configureGoogle()` dodaje zakres tylko połączonym;
  `googleCalendarService.refreshToken` bez połączenia zwraca null (sync = no-op).
- UI/stan: `hooks/useCalendarLink.ts` (`linkGoogleCalendar`, `unlinkGoogleCalendar`, `useCalendarNeedsLink`) —
  onboarding (krok uprawnień), Dashboard (`calLink` → `onOpen('calLink')`), Ustawienia → Połączenia (`gcal-link`).

## UPRAWNIENIA ANDROID (2026-12-13)
`app.json android.permissions` (zastępuje domyślne Expo) + `blockedPermissions` + pluginy. Każde ma uzasadnienie:
- `INTERNET` — chmura, pogoda, aktualizacje. `VIBRATE` — haptyka. `WAKE_LOCK` — zadania w tle / powiadomienia.
- `POST_NOTIFICATIONS` — przypomnienia (zadania, humor, rachunki, budżet).
- `USE_FULL_SCREEN_INTENT` + `SCHEDULE_EXACT_ALARM` — przypomnienia zadań o dokładnej godzinie, alert na pełny ekran
  (`lockScreen.ts`, `taskReminders.ts`, plugin withFullScreenAlert).
- `ACCESS_COARSE_LOCATION` — pogoda (miasto). Dokładna (`FINE`) zablokowana — pogodzie wystarczy przybliżona.
- `health.READ_STEPS/SLEEP/RESTING_HEART_RATE/WEIGHT/HYDRATION` — dokładnie `READ_PERMS` z `healthConnectService.ts`.
  Nowy typ = dopisz w obu miejscach (+ `DIAG_RECORD_TYPES`), nowy APK.
- `PACKAGE_USAGE_STATS` (plugin withUsageStats) — czas z telefonem; nazwy appek przez `<queries>` MAIN+LAUNCHER/HOME
  zamiast `QUERY_ALL_PACKAGES`.
- `BIND_NOTIFICATION_LISTENER_SERVICE` (plugin withBankNotificationListener) — powiadomienia banku.
- Zablokowane: `ACCESS_FINE_LOCATION`, `SYSTEM_ALERT_WINDOW`, `READ/WRITE_EXTERNAL_STORAGE` (kopia do pliku idzie przez SAF).
- Sprawdzenie wyniku bez builda: `npx expo config --type introspect --json` → `_internal.modResults.android.manifest`.

## USUWANIE KONTA (2026-12-13)
- `services/accountDelete.ts` `deleteAccount(onStep)`: `signInWithGoogle` (świeże logowanie, ten sam uid) → `stopCloudSync`
  → batch-delete każdej kolekcji z `accountCollections()` (= `syncCollectionNames()` z cloudSync + LEGACY events/tasks/
  expenses/backup) → `deleteUser` → `signOutGoogle` → `AsyncStorage.clear` → `restartApp`.
- **Nowa kolekcja pod `users/{uid}` poza bindings cloudSync → dopisz do `LEGACY`**, inaczej zostanie po usunięciu konta.
- UI: `components/settings/DeleteAccountSheet.tsx` (dwa stuknięcia, przycisk „Najpierw zapisz kopię do pliku”).

## RAPORTY BŁĘDÓW DO CHMURY (2026-12-13)
- `services/errorReports.ts` subskrybuje `useErrorLog` (dziennik z `services/errorLog.ts`) i po 8 s wysyła nowe wpisy
  `addDoc(errorReports)`: uid, platforma, wersja/build/commit, where, msg, stack ≤2000, n. Wybór w `utils/errorReports.ts`
  (`pickReports`: nowsze niż `sentT`, bez powtórek, limit 30/dzień). Stan `error-report-state`, wyłącznik `error-report-off`.
- Reguły: `firestore.rules` — każdy tylko `create` własnego raportu; `read` ma konto z dokumentem `admins/{uid}` (zakładany ręcznie w Console). Nie w `__DEV__`.
- Podgląd (2026-12-16): tryb dev → Diagnostyka → „Raporty od wszystkich” (`components/settings/RemoteReportsSheet.tsx`): ostatnie 500, grupowanie `utils/reportGroups.ts` (liczby/ID w treści → `#`), sort: najwięcej osób → najwięcej razy; „Kopiuj dla Claude”. Bez uprawnień pokazuje UID i instrukcję.

## WŁAŚCICIEL DANYCH W TELEFONIE (2026-12-13)
- `src/services/dataOwner.ts` — `ensureDataOwner(uid)`: klucz `data-owner-uid` w AsyncStorage. Brak → zapis
  (obecne dane = zalogowanego); ten sam → nic; inny → `multiRemove` wszystkich kluczy (poza motywem) + `restartApp()`.
- Wołane w `hooks/useCloudSync.ts` zanim ruszy `startCloudSync` — inaczej dane poprzedniego konta poszłyby do
  chmury nowego. Nowy klucz, który ma przetrwać zmianę konta (ustawienie urządzenia), dopisz do `KEEP`.

## MOTYW CIEMNY / JASNY (2026-12-13)
- `src/theme/mode.ts` — wybór czytany SYNCHRONICZNIE przy starcie (web: localStorage `theme-pref`, native:
- **Motywy dodatkowe (2027-01-02, „Galaktyka”)**: `SKINS` w `theme/mode.ts`, odcienie w `theme/skins.ts`, nałożone na ciemny motyw przez `tinted` (`theme/colors.ts`, `ui/theme.ts`). Tło = obrazek z `scripts/space/space.py` rysowany przez `SkinBackdrop` (`screenLayout` stosu w `app/_layout.tsx`). Motyw jest czarno-biały, a karty (`bg.card`, `C.tile`, `ui.in`, `ui.in2`) są półprzezroczyste, więc to, co leży NA treści albo coś zasłania, bierze kolory pełne: okno `bg.sheet`, dymek `bg.pop`, wiersz `bg.elevated`, plakietka `C.solid`. Biały „hot” kafel i aktywna zakładka biorą tło `C.hot`, napisy `C.hotTxt`/`C.hotMut` i `<Gloss radius>` jako pierwsze dziecko (szkło, poza motywem nic nie rysuje); trwający event i zmiana = `C.live`/`accent.live` (zielony, w Galaktyce biały). **Motywy cute** `candy` (królik), `kitty` (kotek), `clouds` (chmurka): dwa pierwsze na bazie jasnego (`LIGHT_SKINS` w `mode.ts`, `isLight` = true), tła z `scripts/cute/cute.py`, zwierzak w `Pet.tsx`, paski podziału z `ramp`, napisy znaczące z `ink`, czcionka Nunito (OFL, `assets/fonts`) ładowana pod nazwami Inter, więc style się nie zmieniają. Nowy ekran: korzeń i dolny pasek mają `bg.screen` (w motywie z obrazkiem przezroczyste), nie `bg.primary` (pilnuje `themeSkins.test.ts`). Nowy motyw: wpis w `SKINS`, `SKIN_TONES`, `ART` i opcja w Ustawieniach.
- **Warianty motywów cute (2027-01-02)**: zapis to motyw albo `motyw-wariant` (`kitty-dark`, `candy-system`), czyste funkcje w `theme/pref.ts` (`cleanPref`, `splitPref`, `withTheme`); stary zapis bez wariantu znaczy to, co przedtem. Galaktyka jest tylko ciemna. Odcienie i tło wybiera `SKIN_KEY` / `TONES` z `theme/skins.ts`, `SKIN` mówi już tylko, jaki to zwierzak. Nowy wariant = wpis w `SKIN_TONES`, obrazek w `SkinBackdrop` i kolor tła w `SKIES` testu kontrastu. Zwierzak na kafelku eventu ma miejsce obok tytułu: `utils/petRoom.ts` liczy, czy się mieści (3 px, 2 px albo bez niego).
  plik `theme-pref.txt` przez `expo-file-system` `File.textSync`) → `THEME_PREF`, `MODE`, `isLight`.
- Palety: `colors.ts` (`DARK` / `LIGHT`, eksport `colors`) i `ui/theme.ts` (`C_DARK` / `C_LIGHT`, eksport `C`).
  Wszystkie style (`themedStyles`, `StyleSheet` z `C`) liczą się raz, więc zmiana = `writeThemePref` + restart
  (`Updates.reloadAsync` / `location.reload`) — handler `theme` w `app/settings.tsx`.
- Nowy kolor w komponencie: bierz z `colors`/`C`, nie hardkoduj `#000`/`rgba(255,255,255,…)`; jeśli efekt
  musi się różnić (np. szkło `GlassAddButton`), rozgałęź po `isLight`. Tekst/ikona na tle `C.txt`/`C.hi` (odwrócone)
  = `C.inv` (`colors.text.inverse`), nigdy `#000` — w jasnym motywie to tło jest ciemne. StatusBar w `_layout` też po `isLight`.
- Zrzuty jasnego motywu: `THEME=light node scripts/screenshots/shots.js`.

## DASHBOARD [GE]

**FitList `scroll` (2026-11-23, user: „jak więcej zadań — strzałki, strony albo scroll kafelka”)**: `src/ui/layout.tsx`
FitList z `scroll` — gdy elementów jest więcej niż się mieści, lista przewija się w kaflu (te same wysokości
wierszy) + linijka „przewiń · jeszcze N” / „koniec listy”. Włączone: lista Zadań (`app/(tabs)/tasks.tsx`) i
„Najbliższe eventy” na Dashboardzie. Finanse — bez (tam „wszystkie ›”).

**Kafel Odliczanie (2026-11-22, user: „wysoki, nie wykorzystujemy tego, wszystko zbite na środku”)**:
`CountdownBody` w `ui/DashboardScreen.tsx` — pionowo: ogromna liczba (dni → godz. → min), jednostka + reszta
(„dni 12 h”), dzień i godzina eventu w 2 linijkach, na dole tag z „[JD] …” jako pigułka w kolorze eventu +
tytuł (tyle linijek, ile się zmieści). Dane: `countdown` w `app/(tabs)/index.tsx` (parts, when, tag, color).
**Po starcie i po końcu (2026-11-29, user: „skończyło się w sobotę, a dalej pokazuje »teraz«”)**: fazy z
`countdownPhase(start, eventEnd(ev, start))` (`utils/countdown.ts`). `eventEnd` = ostatni dzień (`endDate`
albo `date`) + `endTime`; bez godziny końca → północ po ostatnim dniu; `endTime` ≤ start → następny dzień.
`before` = do startu; `during` = „teraz · jeszcze X”; `after` = „N dni temu” liczone w dniach kalendarzowych
(`agoParts`), w dniu końca godz./min, przyszarzone + „Stuknij, by zmienić”. Wybór zostaje, aż user wybierze
nowe albo „Wyłącz odliczanie” w pickerze (pusty kafel). Dane: `countdown.phase` + `countdown.ago`.

**Przebudowany na nowy system komponentów (Faza 3.2, 2026-11-01), POTEM na kit
`design/rn/` (Faza 3.10) — ten akapit i poniższe listy komponentów (`StatTile`/
`FitList`/`Row`/`PricePill` z `src/components/design/`) są HISTORIĄ, te pliki
USUNIĘTE w Fazie 3.10 (zastąpione `src/ui/layout.tsx`'s odpowiednikami, patrz
§"Faza 3.10" wyżej). Układ rzędów/kolejność kafelków NIE zmieniła się, tylko
implementacja pod spodem. Streak-stub opis niżej też jest historią — Woda/
Słodycze/Trening są REALNE od Fazy 3.11, patrz tam.

**NIEprzewijalny, celowo** (bez zmian od 2026-10-31) — 5 rzędów o układzie
DOKŁADNIE jak w `design/app-design.html`'s `#dash` (4 kolumny, `grid-template-rows:
auto 96px auto 1fr 1.3fr`, w RN: `View flexDirection:'column'`, rzędy 1-3 content-
sized, rzędy 4-5 `flex:1`/`flex:1.3`). Listy w rzędach 4-5 używają `FitList`
(`src/components/design/FitList.tsx`) — mierzą realną dostępną wysokość przez
`onLayout` i docinają dane do tego co się zmieści, zero sztywnego "pierwsze 4"
(CLAUDE.md regl #1, dosłowny przepis `onLayout→Math.floor(h/rowH)→slice`).

**Rząd 1 (2026-11-09, user: "wywalimy streaki")** — 3× `StatTile` streak
(Woda/Słodycze/Trening) USUNIĘTE; lewa połowa świadomie pusty `Tile`
(`backgroundColor:'transparent'`, user wybrał "zostaw pusty kafelek" zamiast
czegoś nowego), hot event tile poszerzony na `span={2}` (prawa połowa).
Odhaczanie nawyków przeniesione do `app/(tabs)/daily.tsx`'s rząd "Nawyki" —
patrz NEXT_STEPS.md "Dashboard: usunięte streaki..." po pełny opis (żeby nie
zostawić dead-endu, ten sam `HabitsModal`/`habitsStore` co wcześniej).
**Rząd 2 (96px)** — Ciekawostka + Sen.
**Rząd 3 (2026-11-09)** — Jedzenie PLN/dzień USUNIĘTE całkiem (user wybrał
wprost); #JedzeniePerMiesiąc (`Bars`, tap→`WydatkiModal`) dostał cały rząd
(`span={4}`).
**Rząd 4 (flex:1)** — Ostatnie transakcje (`FitList`+`Row`+`PricePill`) + Bezpieczne
wydatki.
**Rząd 5 (flex:1.3, najwyższy)** — Najbliższe 48h (`FitList`+`Row`).

**Co jest realne, co stub — ŻADEN kafel nie udaje danych których appka nie zbiera**
(decyzje #1/#2 z Fazy 3.1, zastosowane konkretnie tutaj):
- **Woda/Słodycze/Trening (streaki) — STUB, naprawiony pre-existing problem.**
  Stary Dashboard renderował tu SZTYWNE liczby ("74"/"4"/"12") jak gdyby realne —
  appka nie ma i nigdy nie miała store'a nawyków/odhaczania dni. Teraz: `StatTile`
  bez `onPress` (nieinteraktywna), `value="—"`, `unit="WKRÓTCE"`. Realny licznik to
  osobna, świadoma faza (potrzebuje: co liczy się jako "dzień czysty", UI
  odznaczania, nowy store) — nie zgadywana teraz.
- **Sen — STUB** (Health Connect nieistniejący, decyzja #2 z Fazy 3.1).
- **Hot event tile — REALNE.** Najbliższe nadchodzące wydarzenie z
  `calendarStore`'s `events`+`gcalEvents` (scalone, oba już realne od Fazy 1
  kalendarza) z godziną startu; `variant="hot"` (odwrócone kolory + pulsująca
  kropka) gdy start ≤90 min od teraz, licznik minut ("TERAZ" gdy już trwa). Brak
  nadchodzących wydarzeń → neutralny kafel "BRAK WYDARZENIA", nie fałszywy mock.
- **Ciekawostka — REALNE.** Statyczna lista 4 faktów (z mockupu), wybór
  deterministyczny po dniu roku (`dayOfYear(now) % FACTS.length` — ta sama
  ciekawostka cały dzień, nie losowa przy każdym wejściu), tap = następna (lokalny
  stan, bez popupu — nie ma tu nic do rozwinięcia w sheet, sama ciekawostka już
  jest całą treścią kafla).
- **Jedzenie PLN/dzień, #JedzeniePerMiesiąc, Ostatnie transakcje — REALNE, bez
  zmian w danych** (`utils/foodStats.ts`/`useExpensesStore`, od wcześniejszych
  rund), tylko nowy wygląd (`StatTile`/`Bars`/`Row`+`PricePill`).
- **Bezpieczne wydatki — REALNE, ale UPROSZCZONE.** `utils/balance.ts`'s
  `accountBalance()` (realne saldo) / dni do końca miesiąca — BEZ odjęcia
  nieopłaconych płatności cyklicznych, bo appka nie ma jeszcze store'a "bills"
  (patrz Finanse §Kolejność budowy — Subskrypcje/Praca wciąż `ComingSoonRow`).
  Pasek pod liczbą porównuje DZISIEJSZE realne wydatki (`affectsBalance`-
  filtrowane) do tego limitu, czerwony gdy przekroczony. Gdy store rachunków
  powstanie, odjęcie wraca — to jawne uproszczenie, nie fałszywe dane.
- **Najbliższe 48h — REALNE.** Merge `calendarStore`'s wydarzeń (start w oknie
  teraz→+48h) i zadań z terminem w tym oknie (`status:'pending'`), sortowane po
  czasie. Płatności cykliczne NIE wchodzą do merge'a (jak wyżej, store nie
  istnieje) — gdy powstanie, dołącza się jako trzeci typ wpisu.

Kliknięcie w kafelek z danymi finansowymi otwiera `WydatkiModal.tsx` (Faza 3.8,
2026-11-02: `AppBottomSheet`, patrz §FINANSE niżej). Streaki/Sen są
NIEINTERAKTYWNE (brak `onPress` → `Tile` renderuje się jako plain `View`, nie
`Pressable` — zero udawanej klikalności).

## DAILY [GE]

**Miesiąc do dziś (2026-11-16)** — kafel pod planem dnia (plan dostał mniej miejsca):
Wydatki / Jedzenie / Słodycze w dniach 1–N bieżącego miesiąca vs średnia z TYCH SAMYCH
dni 3 poprzednich miesięcy (tylko miesiące z jakimikolwiek danymi), pasek + kreska
średniej + % (więcej = pomarańczowy, mniej = zielony, ±5% = „jak zwykle”); Prąd = 12
słupków + „zima ±X%”. Tap → `MonthPaceSheet` (Miesiąc: 6 mies. w tym samym oknie dla
wszystkich metryk z danymi; Rok: rok do dziś vs ten sam okres rok temu; Prąd 12 mies.,
zima lis–lut vs lato maj–sie, ten miesiąc rok temu). Logika `utils/monthPace.ts`
(`monthPace`, `windowSum`, `yearPace`, `monthlySeries`, `seasonCompare`, klucze jak
budżety + `fixed:<tag>`), UI `components/daily/MonthPace.tsx`.
Wiersz „Wydatki” = klucz `'spend'` (jedzenie + zmienne, BEZ stałych — 2026-12-09: stałe mają osobny wiersz).

**Przebudowany na nowy system komponentów (Faza 3.3, 2026-11-01)** — układ 1:1 z
`design/app-design.html`'s `#daily` (4 kolumny, `grid-template-rows: auto auto
auto 1fr auto`), NIEprzewijalny (był jedynym `ScrollView`-owym głównym ekranem w
appce — teraz zgodny z resztą). Rzędy: **Sen** (s4, stub) → **Kroki**+**Tętno**
(s2+s2, stub) → **Waga**+**Woda** (s2+s2, stub) → **Ćwiczenia** (s4, flex, stub) →
**Nastrój** (s4, REALNE — jedyna niestubowa sekcja). Wszystkie stuby = `Tile` bez
`onPress` (nieinteraktywne, `value="—"`/`unit="WKRÓTCE"`) — Health Connect
nieistniejący (Faza 3, decyzja #2) i brak store'a treningów, ten sam powód i ten
sam wzorzec co Dashboardu stuby (§DASHBOARD). `ComingSoonRow`/`LiveSectionRow`
(stary wzorzec listy wierszy) USUNIĘTE Z TEGO EKRANU — zostają w Finansach, gdzie
wciąż są używane (Subskrypcje/Praca w "Obszary").

### Humor / Nastrój (user, 2026-10-31: "dodawanie humoru... taka siatka jak w sapp i
opcjonalnym tekstem, zapisywanym w formie pamiętnika DZIEŃ DATA")
- Port z sapp 1:1, kategorio-niezależne, już dobrze zaprojektowane: `types/mood.ts`
  (`MoodEntry`: `mood`+`energy` 1-5, `note?`, `tags: string[]`), `utils/moodTags.ts`
  (56 presetów, sortowanie po trafności nastrój/energia + pora dnia + recency).
  `store/moodStore.ts` — wzorzec `calendarStore` (AsyncStorage, bez auto-Firestore
  jak sapp miało wbudowane — ta granica żyje gdzie indziej w sapp2, patrz Finanse).
- **`MoodEnergyGrid.tsx` → `src/components/design/MoodPad.tsx` (Faza 3.3)** —
  `Gesture.Pan()`/`GestureDetector`/`runOnJS` PRZENIESIONE bez zmian (już
  battle-tested na urządzeniu, port sapp), ale **od Fazy 3.16 (2026-11-04)
  JUŻ NIE kwantyzuje do siatki 5×5** (user: "humor musi być smooth a nie
  punktowy... liczy się w procentach... 0,0 na środku i droga to promień w
  każdym kierunku jakby smooth") — `onUpdate` liczy teraz `mood`/`energy`
  jako CIĄGŁĄ ułamkową pozycję palca na padzie (`1 + frakcjaX*4`, zasięg
  1..5 bez zmian, więc stare całkowitoliczbowe wpisy są dalej poprawne —
  zero migracji danych), throttlowaną do kroku 0,02 żeby nie zalewać
  mostka JS `runOnJS`-em co klatkę gestu. `MoodEntry.mood`/`energy` (patrz
  `types/mood.ts`) to teraz `number`, NIE `MoodLevel` — `MoodLevel` (unia
  `1|2|3|4|5`) żyje dalej TYLKO jako klucz do `MOOD_COLORS`/`MOOD_LABELS`
  itp., każde miejsce pokazujące kolor/etykietę z continuous wartości
  przechodzi przez `roundLevel()`. Zero emoji w kropce/odczycie (reguła #5
  ze spec, "Zero emoji"), zero widocznych linii siatki (subtelny krzyż przez
  środek zamiast), nowy `mini` wariant (podgląd w Daily, czysto wizualny,
  bez `GestureDetector`) i `big` wariant (etykiety narożników, w
  `MoodModal`). "Glow" pod kropką (`react-native-svg`'s `RadialGradient`) i
  PIONOWE (obrócone `transform:rotate`) etykiety osi lewej/prawej DOSTAŁY
  realną implementację w Fazie 3.16 (2026-11-04, user po zrzucie: "napisy
  bokiem... i gradient"). Tekstura tła z powtarzających się kropek nadal
  ŚWIADOMIE pominięta (wymagałaby SVG-wzoru/obrazka, zbyt kosmetyczny
  niuans).
- **Brak limitu wpisów/dzień** (jak w sapp) — UI liczy "ile już dziś" i tytułuje kolejne
  check-iny "Humor 2. raz dziś" itd. — to NATURALNIE realizuje "raz, potem drugi raz
  dziennie" z prośby usera, bez sztywnej reguły w danych.
- **`MoodModal.tsx`** — PIERWSZY popup przeniesiony na `AppBottomSheet` (2026-11-02,
  user: "animacje jak blur wylatuje... 1do1 jak tam" — mockup chce bottom-sheeta z
  blurem dla KAŻDEJ interakcji, nie pełnoekranowego `Modal`). `header`/`footer` jako
  nowe propsy `AppBottomSheet` (patrz tam) — nagłówek z przełącznikiem widoku: "Dodaj"
  (siatka+tagi+notatka) / "Pamiętnik" (wpisy grupowane po dniu, nagłówek "DZIEŃ ·
  {data po polsku}", notatki z check-inów renderowane jak akapity dziennika) stały NAD
  scrollem, przycisk "Zapisz" przypięty PRZEZ `BottomSheetFooter` (tylko w widoku
  "Dodaj"). **Brak NOWEGO pola na "dziennik dnia"** — notatka żyje na `MoodEntry.note`
  jak w sapp, "dopisać więcej o dniu" = kolejny check-in tego dnia z własną notatką.
  Tap na wpis w Pamiętniku → edycja.
  `TextInput`y to zwykły `TextInput` z 'react-native' (nie gorhom's
  `BottomSheetTextInput`, usunięty razem z gorhom w Fazie 3.15 — patrz
  `AppBottomSheet` opis wyżej); `MoodPad`'owy `Gesture.Pan()` routuje się
  poprawnie dzięki DRUGIEMU `GestureHandlerRootView` WEWNĄTRZ
  `AppBottomSheet`'s `Modal` (też Faza 3.15, patrz tam — `Modal` renderuje
  się w osobnym natywnym oknie, poza hierarchią jedynego roota w
  `app/_layout.tsx`).
- **Wejście**: `app/(tabs)/daily.tsx`'s "Nastrój" kafel (rząd 5, Faza 3.3) — `Tile`
  z `MoodPad mini` + ostatni dzisiejszy wpis, tap na CAŁY kafel otwiera `MoodModal`
  (wcześniej: "Humor" wiersz, `LiveSectionRow` — ZASTĄPIONE przy przebudowie grida).
- **Kolejność sekcji "Dodaj" ODWRÓCONA (2026-11-01)**, user: "mam być wygodnie
  wpisywać... jak to jest na górze ekranu wszystko" — siatka (jedyny element
  wymagający przeciągania kciukiem) siedziała NAJWYŻEJ w scrollu, najdalej od
  naturalnej pozycji kciuka przy trzymaniu telefonu jedną ręką. Teraz: tagi →
  notatka → siatka, siatka na SAMYM DOLE tuż nad przyciskiem "Zapisz" — ten sam
  "bliżej kciuka" priorytet co (dawny, usunięty 2026-11-22) FAB wklejania paragonu w
  `AddExpenseModal`. **Wklejanie paragonu (2026-11-22)**: wklejka do pola (≥ 30 znaków naraz
  i nowa linia) od razu rozpoznaje paragon i zwija pole do linijki „Paragon rozpoznany · N poz.
  · wklej inny”; ręcznie wpisany tekst — przycisk „Rozpoznaj paragon” (też zwija).
  **Data** = pigułka z kalendarzem po prawej od „Sklep / firma” (`fmtDatePill`: Dziś / Wczoraj /
  20.11 + godzina z banku); przychód/własny — sam wiersz „Data” z pigułką. Bez chipów Dziś/Wczoraj. `MoodEnergyGrid.tsx` sam w sobie bez zmian, przeniesiony
  tylko w kolejności renderu w `MoodModal.tsx`.
- **Świadomie NIE w tej rundzie**: przypomnienia rano/wieczorem (sapp ma
  `scheduleDailyMoodReminder`/`scheduleMorningMoodReminder` — port wymaga najpierw
  prostej (nie full-screen-alert) warstwy lokalnych notyfikacji, której sapp2 jeszcze
  nie ma w tej formie), haptyka (czeka na `utils/haptics.ts`, Finanse Faza 2.6),
  integracja z pet/quest/coins (sapp ma to end-to-end dla swojego zwierzaka — analog
  dla przyszłej roślinki Pupila, patrz notatka niżej), sortowanie/eksport CSV,
  wykresy/statystyki/achievementy nastroju (sapp's `app/(tabs)/mood.tsx` ma tego sporo —
  dashboard-owa część, osobna decyzja czy/kiedy wchodzi do sapp2).
- **Hak na przyszłość (roślinka/Pupil)**: user explicite poprosił o "dodatkowe punkty
  dla roślinki" za opisanie dnia — roślinka jeszcze NIE istnieje (patrz §PUPIL/
  ROŚLINKA), więc żadnych punktów/currency nie dodano teraz. Gdy roślinka powstanie,
  najbliższy wzorzec do portowania to sapp's `utils/quests.ts`'s `d_mood`/`w_mood`/
  `mo_mood` (coins+XP za check-in dziennie/tygodniowo/miesięcznie, anti-double-claim
  przez `dayClaims` keyowane `${questId}:${date}`) + `petStore.claimDaily/claimWeekly/
  claimMonthly` — NIE zaczynać od zera.

## ZADANIA [GE]

**Historia zadań i kosz (2026-11-16)** — usuwanie = `status: 'deleted'` + `deletedAt`
(calendarStore.updateTask), NIE usunięcie z listy; `purgeDeleted()` (30 dni) przy wejściu
do Zadań. `TaskHistorySheet` (ikona zegara w nagłówku Zadań): Zrobione / Kosz, Przywróć
(status 'pending', kroki zostają), w koszu „usuń na zawsze”. Kosz wykluczony z: szukania
(taskFilter, globalSearch), przypomnień (taskReminders), tagów, widgetu/zegarka (pending).
Nowe miejsce czytające `tasks` → pomiń `status === 'deleted'`.

**Kamienie milowe i motywacja (2026-11-16)** — `Task.subtasks` = kroki do celu,
`Task.completedAt` (ustawia `calendarStore.updateTask` przy status→done, czyści przy
→pending). Logika `utils/taskProgress.ts` (testy): `taskProgress` (x/y, następny
krok), `progressLine`, `doneStats` (dziś / tydzień / seria dni), `cheer`.
- Kafelek (`TaskRow`): kolor tagu (`utils/taskTags.ts`, z kalendarza), „x/y” +
  „› następny krok”, pasek postępu na dole. Tap → `TaskDetailSheet` (postęp
  segmentami, oś kroków `StepsEditor`, Edytuj / Usuń / Ukończ — edycja i usuwanie
  otwierają się po zamknięciu szczegółów, `onClosed`).
- **Własne kolory zadania (2026-12-06)** — `Task.textColor` (kolor tytułu: TaskRow + TaskDetailSheet),
  `Task.edgeColor` (krawędź kafelka, wygrywa z kolorem tagu; też akcent w szczegółach), `Task.edgeGlow` (lekki
  `LinearGradient` od krawędzi w prawo, ten sam kolor). Wybór w AddTaskCard (sekcja „Kolor”: Tekst / Krawędź /
  Gradient) przez `components/notes/ColorPicker` (TASK_COLORS + Moja paleta + kreator); zapisywane też w szkicu.
- Edycja treści kroku zapisuje się w trakcie pisania (debounce 300 ms) i przy odmontowaniu, „Gotowe” chowa klawiaturę (2026-12-08) —
  nie trzeba Enter/blur.
- `StepsEditor` też w `AddTaskCard` (kroki przy tworzeniu/edycji). Długi krok zawija się w całości (2026-12-07), kółko/× przy pierwszej
  linijce, kreska osi rozciąga się do następnego kółka (`line` top 33 / bottom −9). Układ wiersza (2026-11-22): × i edycja
  (✓ ↑ ↓ + pole) po LEWEJ, kółko „zrobione” z osią kroków po PRAWEJ (pod kciukiem).
- **Kopia robocza wydatku i wydarzenia** (2026-12-15) `store/formDraftStore.ts` (`form-draft-v1`, klucze 'expense'/'event'): tylko nowe, zapis przy zmianie, kasuje zapis i „Wyczyść”/„Usuń” (AddExpenseModal, EventEditSheet). Wydatek (2026-12-25): formularz otwiera się pusty, szkic czeka w pasku „Niezapisany: … · Wczytaj · Usuń”.
- **Kopia robocza** (2026-11-16) `store/taskDraftStore.ts` (`task-draft-v1`, tylko to
  urządzenie): AddTaskCard zapisuje każdą zmianę pod kluczem 'new' / id zadania;
  zamknięcie okna jej nie kasuje (pasek „Przywrócono szkic · Wyczyść”), kasuje zapis
  i Anuluj. Kropka na „+” w Zadaniach = czeka szkic.
- Nagłówek Zadań: „N dziś” + seria; pasek Cofnij pokazuje `cheer`.
- Widget (`utils/widgetTasks.ts` → `next`, `sub` z „x/y”; plugin: druga linia
  `widget_next{i}`, tap w wiersz → `sapp2://tasks?task=ID` → szczegóły). Zegarek
  dostaje „x/y” w `sub` (wearSnapshot korzysta z tych samych wierszy).
- Wszędzie indziej: Daily plan dnia (`PlanItem.steps`), Dashboard „Najbliższe
  eventy” (`steps` + tap → szczegóły), globalne szukanie (po krokach, „kroki x/y”).

**Przebudowany na nowy system komponentów (Faza 3.5, 2026-11-01)** — układ z
`design/app-design.html`'s `#tasks` (4 kolumny, `grid-template-rows: auto auto
1fr`): WeekStrip → agenda wybranego dnia (glance, max 3) → lista zadań (JEDEN
aktywny `Segmented` segment naraz, + przycisk "+" INLINE przy segmencie — nie
floating FAB jak wcześniej, spec pokazuje przycisk w tej samej karcie co lista).
Ekran PRZESTAŁ być `ScrollView`-owy (był kolejnym, po Daily, głównym ekranem ze
scrollem).

**`WeekMonthCalendar.tsx`/`TaskRow.tsx`/`DayDetailModal.tsx` BEZ ZMIAN** — już
matchowały spec koncepcyjnie (7-kolumnowy tydzień z chipami wydarzeń per dzień =
dokładnie `WeekStrip`). Widok miesiąca (popup) to realna, poza-spec funkcja
zachowana — ten sam traktowanie co "Produkty" w Finansach. `AddTaskCard.tsx` —
kontrakt bez zmian, ale teraz OPAKOWANY w `Modal` (wzorzec balance-edit z
finances.tsx) zamiast inline-renderować się w scrollu, który już nie istnieje —
otwiera go teraz przycisk "+" przy `Segmented`, nie floating FAB.

**UI zbudowane (2026-10-30, Faza 1b)** — `app/(tabs)/tasks.tsx` + 3 komponenty w
`src/components/tasks/`:
- `WeekMonthCalendar.tsx` — kalendarz domyślnie **tygodniowy** (zawsze bieżący
  Pon-Nd, inline w karcie, chipy wydarzeń per dzień) → tap na nagłówek karty otwiera
  **`MonthViewModal.tsx`** (NOWY, 2026-11-01, user: "kalendarz w trybie rozłożonym
  niech też ma takie kafelki jak tygodniowy widok, może być nawet na cały ekran";
  2026-11-02, Faza 3.8: przebudowany z pełnoekranowego `Modal` na `AppBottomSheet`)
  — duży popup (sheet do 78% wysokości ekranu, scroll wewnątrz gdy trzeba) z siatką
  6×7, TYCH SAMYCH kolorowych chipów co tydzień (max 2/komórkę + "+N"), nawigacja
  miesiącami + "Dziś".
  Dawny inline widok miesiąca (ciasna siatka, sama kropka) USUNIĘTY — miesiąc nigdy
  nie renderuje się ściśnięty, zawsze w popupie z miejscem na treść. Kropka pod dniem
  w widoku tygodnia zastąpiona chipami (`eventCoversDay`, obsługuje wielodniowe).
  Czyta `events`+`gcalEvents` z `calendarStore`. Zaznaczenie dnia (`selectedDate`)
  jest na razie czysto wizualne/nawigacyjne, NIE filtruje listy zadań niżej (dwa
  osobne widoki tego samego ekranu, nie master-detail).
- `TaskRow.tsx` — checkbox (ukończ, znika z listy), tytuł (2026-11-08: TAP
  otwiera edycję — `onEdit`), tagi (neutralne szare chipy), kosz (2026-11-08:
  JUŻ NIE usuwa od razu — `onRequestDelete`, `tasks.tsx` pokazuje mały
  potwierdzający `AppBottomSheet` zanim faktycznie wywoła `deleteTask`, user:
  "potwierdzenie usunięcia taskow").
- `AddTaskCard.tsx` — formularz dodawania ORAZ edycji (2026-11-08, `editingTask`
  prop, ten sam wzorzec co `AddExpenseModal`'s `editingExpense`): tytuł, jeden
  tag (tekst), termin przez 4 szybkie wybory (Dziś/Jutro/Za tydzień/Bez
  terminu) + piąty "Dokładny termin" (2026-11-08, user: "termin dokładny w
  stylu samsunga scroll plus klikalny kalendarz") — otwiera natywny
  `DateTimePickerAndroid` (data → godzina, połączone w jeden ISO-literal
  string `YYYY-MM-DDTHH:MM:00`, lokalny czas bez strefy jak `eventStart()` w
  dashboardzie) — DOKŁADNIE ten sam wzorzec co `AddExpenseModal`'s
  `openDatePicker`, zero własnego UI kalendarza/scrolla (na Samsungu z One UI
  to WŁAŚNIE jest "styl Samsunga" — systemowy dialog).
- **Lista zadań** (od 2026-12-06 bez zakładek Wszystkie/Teraz/Bez terminu) — jedna lista do zrobienia
  przez `utils/taskFilter.ts` `filterTasks` (najbliższy termin pierwszy, potem bez terminu). Na dole przycisk
  „Filtry” (liczba aktywnych + × czyści) → `components/tasks/TaskFilterSheet.tsx`: termin (Każdy / Teraz =
  zaległe+dziś / Zaległe / Dziś / 7 dni / Bez terminu), tag, kolor (użyte `edgeColor`/`textColor`), zakres dat
  terminu (`RangeCalendar`, jak w Transakcjach). Filtr żyje w stanie ekranu (nie zapisuje się). Szukanie z
  ukończonymi dalej w `TaskSearchSheet` — od 2026-12-11 otwierane polem „Szukaj zadań” na górze okna Filtrów (`onSearch`); dół Zadań = minimalistyczne „Filtry” po lewej + szklany `ui/GlassAddButton` po prawej (ten sam co w Finansach).
- **Offline-first, ŚWIADOMIE bez auto-sync do Firestore** przy CRUD z tego
  ekranu — leci tylko przez `useCalendarStore` (AsyncStorage). Pełny
  dwukierunkowy Firestore sync to osobny krok (patrz NEXT_STEPS.md), już
  istnieje jako ręczny test w Ustawieniach → Diagnostyka → "Sync kalendarza",
  ale nie spięty z normalnym UI. Google Calendar `gcalEvents` TO już auto-
  synchronizowane — `useGoogleCalendarSync` (`src/hooks/`, wzorzec 1:1 z
  `useHealthSync`: dedup `inFlight` + throttle 5 min) wołany z Dashboardu I
  Zadań (2026-11-08, user: "jak wchodzę do apki to kalendarz sie nie ładuje
  na dashbordzie" — wcześniej TYLKO ten ekran odświeżał `gcalEvents`).
  2026-12-08 ("nie aktualizuje się na bieżąco"): sync był tylko przy montażu — teraz też przy wejściu na
  zakładkę (`useFocusEffect`), powrocie z tła (AppState) i co 2 min na wierzchu; throttle 5 → 2 min.
- Zewnętrzna referencja zachowania kalendarza: TickTick (pasek kalendarza u góry +
  lista pod spodem) — zachowana.

**Widget na pulpicie Androida — ZROBIONY 2026-11-13**: `plugins/withTasksWidget.js`
(natywny AppWidgetProvider+RemoteViews, 6 slotów, tło w kolorze kafli, kółko =
odhacz bez otwierania appki, tap = `sapp2://tasks`), `utils/widgetTasks.ts`
(`buildWidgetSnapshot`, test), `services/widgetSync.ts` (snapshot do filesDir +
`TasksWidget.requestUpdate`), `services/widgetToggleDrain.ts` (kolejka odhaczeń →
`updateTask(status:'done')`), podpięte w `app/_layout.tsx` (subskrypcja na
`calendarStore.tasks` + drenaż przy starcie/powrocie). Historia decyzji niżej:

**(archiwalne) Widget na pulpicie Androida — JESZCZE NIE ZROBIONY** (user, 2026-10-26: "jak
będziemy robić zadania to musimy zrobić to tak jak tam [w `sapp`]"; ponowiona
prośba 2026-10-30 przy okazji feedbacku o kalendarzu — świadomie odłożone w tej
rundzie, osobny ciężki kawałek natywnej roboty). `sapp` ma to zrobione jako
**własny, natywny Kotlin wpięty przez config-plugin** (`plugins/
withTasksWidget.js`) — ŚWIADOMIE bez zewnętrznej biblioteki (np.
`react-native-android-widget`), bo `sapp` już raz złapał build-breaking problem z
zależnością zewnętrznego pakietu widgetów (namespace/AGP8 na SDK 54). Mechanizm:
`AppWidgetProvider` + `RemoteViews`, JS (`widgetSync.ts`) pisze JSON snapshot do
`filesDir`, natywny most (`TasksWidgetModule.requestUpdate()`) odświeża widget, 6
stałych slotów (RemoteViews nie wspiera scrolla bez `RemoteViewsService`), tap →
deep link schematem appki. Ten sam wzorzec do powtórzenia w `sapp2`, nie szukać
biblioteki od zera.

**Warstwa danych** (2026-10-28, Faza 1a): `src/types/calendar.ts`,
`src/services/calendarService.ts` (Firestore), `src/services/
googleCalendarService.ts` + `src/utils/googleCalendarMap.ts` (Google Calendar REST),
`src/store/calendarStore.ts` (Zustand, AsyncStorage-persisted) — to na niej stoi UI
wyżej.

**Okno ciekawostki (2026-12-15):** bez zajawki i kafelków liczb — temat + akapity; `utils/factText.ts` `factRuns` (`**…**` w treści = wyróżnienie Inter_900Black; stare bez znaczników → liczby z jednostką) + `accentOf` (kolor z palety ikony, jasność wg motywu). Nowe ciekawostki pisz z `nums: []` i `**…**`; `FACT_ORDER` daje je przed starymi.
Od 2026-12-15 WSZYSTKIE (146 z paczką 5) są w nowym formacie (4 akapity, jedno `**…**` na akapit, wyróżnienie Inter_700Bold, stonowany akcent) Paczka 6 (2026-12-20): +14, razem 160; paczka 7 (2026-12-30): +28, razem 188; paczka 8 (2026-12-30, EN w `p9.ts`): +28, razem 216; paczki 9–18 (od 2026-12-31): razem 500, dziedziny `przypadki` i `wazne`; paczki od 8 idą jako pierwsze (`isNewest` w `utils/facts.ts`); tłumaczenia EN w `src/i18n/en/facts/pN.ts` (po id) — `__tests__/facts.test.ts` pilnuje, żeby każda miała EN z tą samą liczbą akapitów i wyróżnień.
**Wykresy w ciekawostkach (2026-12-15):** `utils/factViz.ts` `VIZ_BY_FACT` (id → jeden wykres: `bars` porównanie / `log` dla rzędów wielkości, `waffle` kratka 10×10 = procent, `line` oś czasu 2–4 punkty), rysuje `components/daily/FactViz.tsx` po akapicie `at` (domyślnie drugim) w kolorze akcentu ikony. Liczby wykresu muszą wynikać z treści. Nowa ciekawostka = dopisz też wykres; `__tests__/factViz.test.ts` pilnuje id, zakresów i długości słów na osi czasu.

**Jasny motyw (2026-12-30):** ikony przechodzą przez `lightPal` (`utils/factText.ts`), bo białe piksele znikały; liczby na wykresach po angielsku dostają kropkę w `FactViz.tsx`.
**Ikony ciekawostek (2026-11-25):** `scripts/gen-fact-art.py` (kształty + automatyczne cieniowanie, 16×16) →
`src/data/factArt.json`; `src/utils/factArt.ts` = ciekawostka → motyw (po id, potem słowa kluczowe, potem dziedzina);
`components/daily/FactIcon.tsx` (animowana, okno + kafel Daily), na liście przeczytanych nieruchomy `Pix`.
Nowa ciekawostka: dopisz id → motyw w `ART_BY_FACT` (test `__tests__/factArt.test.ts` pilnuje), nowy motyw = funkcja
`@motif` w generatorze + `python3 scripts/gen-fact-art.py`. Test „żadne dwie nie opowiadają o tym samym” (`__tests__/facts.test.ts`, podobieństwo słów > 0,3) odrzuca powtórkę tematu.

**Auto na Dashboardzie + notatka na kaflu Ciekawostki (2026-11-29):** rząd Dashboardu `note` (id bez zmian,
zapisane układy) = kafel auta + odliczanie. Auto: `components/vehicles/CarSpin.tsx` pokazuje 24 widoki z
3 warstwy z `assets/car/` (reszta auta + maska lakieru barwiona `tintColor` na `Vehicle.paint` + matowe cieniowanie; `scripts/car-render/`), lakier wybierany w Pojazdy → Edytuj z podglądem, przeciągnięcie = obrót,
stuknięcie = Pojazdy, jeden obrót na start sesji; od 2026-12-08 też felgi (`Vehicle.rims` kołpak/alu × `rimColor`) i światła (`lights` wył./postojowe/mijania/drogowe = opacity warstw, `blinker` lewy/prawy/awaryjne = miganie co 400 ms tylko przy aktywnym kaflu) — osobne arkusze `octavia-wheel-*` / `octavia-light-*`, wybór w Pojazdy → Edytuj (`OptionChips`); liczby z `vehicleStats` (przebieg, `consumption`,
`consumptionThisMonth`, `kmThisMonth`) dla głównego auta, w czterech rogach kafla. Przypięta notatka jest teraz w Daily na kaflu
Ciekawostki: przełącznik ciekawostka/notatka; „Przeczytane” w FactSheet → `store/factTileStore.ts` `readId` →
kafel domyślnie pokazuje notatkę, aż przyjdzie nowa ciekawostka. Widget pogody: duża = odczuwalna (`feels`).

## FINANSE [GE]

**Pliki formularza wydatku (podział 2026-11-25, bez zmian działania):** `AddExpenseModal.tsx`
= cały stan i zapis (paste, pozycje, duplikaty, reguły, paliwo); `ExpenseDetails.tsx` = rząd
pigułek szczegółów + jeden otwarty panel (dostaje stan i settery w propsach, sam nic nie trzyma);
`addExpenseParts.tsx` = `Pill`, `Panel`, `FV_/PAYMENT_/PAYER_CHOICES`, `fmtDatePill/Badge`,
`genId`, `round2`, `looksLikeReceiptText`; `addExpenseStyles.ts` = wspólne `makeS` (themedStyles).
**Układ (2026-12-29, uproszczenie):** kwota na górze, sklep i data, trzy równe przyciski paragonu, kategoria we własnym wierszu
(`utils/categorySuggest.ts`: najpierw ten sklep, potem nawyki z 180 dni, potem lista; „Wszystkie” = pełny panel), pod nią kto/czym i „Więcej”
(grupa, zwrot, opis, tag; wypełnione stoją na wierzchu). Pozycje ma tylko wydatek (`rows` → `items`), suma w stopce tylko przy pozycjach.
Nowy szczegół wydatku: stan w modalu → prop w `ExpenseDetailsProps` → pigułka + panel w `ExpenseDetails`.
Analogicznie Ustawienia: `app/settings.tsx` = ekran, sheety i handlery; lista sekcji/wierszy
(`buildSections`), `BUILD_INFO` i opisy w `src/components/settings/settingsSections.tsx`. Wiersz = `components/settings/SettingsRow.tsx`
(od 2026-12-06): `action` / `value` / `switch` (opcjonalne `time` = pigułka z godziną → handler `${key}-time`,
zamiast osobnego wiersza "Godzina…") / `choice` (pigułki opcji, handler `choices[key](opt)` w app/settings.tsx —
NIE dodawaj już wierszy "stuknij, żeby zmienić" przeskakujących po wartościach).

**Przebudowany na nowy system komponentów (Faza 3.4, 2026-11-01)** — główny ekran
(nie popupy, patrz niżej) na układzie z `design/app-design.html`'s `#fin` (4
kolumny, `grid-template-rows: auto auto auto auto 1fr`): Saldo (+realne miesięczne
wpływy/wydatki pod liczbą) → Podział (`StackBar`, Stałe/Jedzenie/Zmienne) →
Jedzenie · kategorie (`StackBar`, top 3 + "+N" w legendzie, link do "Produkty" w
nagłówku — ta realna funkcja nie jest w spec, dostała mały link żeby nie zginąć)
→ Praca + Najbliższa opłata (stub `Tile`, s2+s2 — store'a "bills"/godzin z
kalendarza wciąż nie ma) → Ostatnie transakcje (flex, `FitList`+`Row`+`PricePill`,
2-liniowe wiersze jak w spec). Dane BEZ ZMIAN (ten sam `useWydatkiData`/
`accountBalance`/`useExpensesStore` co wcześniej) — czysto wizualny przebudowanie
głównego ekranu.

**POPUPY (AddExpenseModal/ProductsModal/TransactionsModal/WydatkiModal,
balance-edit) — PRZEBUDOWANE na `AppBottomSheet` (Faza 3.8, 2026-11-02, user:
"dawaj" po "miało być 1do1").** W Fazie 3.4 (ten akapit niżej, historia) zostały
świadomie bez zmian — zbyt duże ryzyko robić migrację 5 różnych, złożonych modali w
tej samej rundzie co przebudowa głównego ekranu. Teraz zrobione: `AddExpenseModal`
(największy, header=tytuł+usuń/zamknij, footer=kwota+Zapisz PRZYPIĘTE, pływający
FAB "wklej ze schowka" jako sibling footera z `bottom:'100%'`, patrz komentarz w
pliku), `ProductsModal`/`TransactionsModal` (header=tytuł+szukajka, nieruchome),
`WydatkiModal`+`FoodCategoryItemsModal` (drill-down, STACKUJĄ się jako dwa
niezależne sheety naraz — gorhom's `BottomSheetModalProvider` to wspiera bez
specjalnej obsługi z naszej strony), balance-edit (`scrollable=false`, krótka
statyczna treść). Wszystkie `TextInput`y → gorhom's `BottomSheetTextInput`,
listy (`TransactionsModal`) → `BottomSheetFlatList`. `ComingSoonRow`/
`LiveSectionRow` (stary wzorzec listy "Obszary") USUNIĘTE Z REPO CAŁKOWICIE — po
przebudowie Finansów nic ich już nie importowało (Daily zrzucił je w Fazie 3.3).

**Faza 2 — plan pełny (2026-10-31)**, rozpisany po tym jak user poprosił: "przejrzyj
sobie całego SAPa... zaprojektuj to wszystko... napisz jak masz zamiar to zrobić".
Źródło: dokładny przegląd `/home/user/sapp`'s `src/utils/{fixedVariable,food,
receiptParser,productMemory,merchantMemory,recurringBills,bankNotification}.ts`,
`src/store/{bankQueueStore,bankRulesStore,expensesStore}.ts`, `src/services/
{bankIngest,bankCommit,bankAutoProcess}.ts`, `plugins/withBankNotificationListener.js`,
`app/expenses/{scan,manual}.tsx`, `app/products.tsx`, `app/(tabs)/finances.tsx`. Pełne
ustalenia z 2026-10-26 (poniżej) WCIĄŻ obowiązują — ten plan je rozwija, nie zastępuje.

### Struktura ekranu (user, 2026-10-31)
- **Kafel salda** (góra) — duża liczba, tyle ile na koncie. Logika 1:1 z sapp's
  `accountBalance.ts`: `balanceOffset + wpływy_całość − wydatki_całość` (karta, NIE
  gotówka — sapp świadomie ignoruje cash, user tam dbał tylko o saldo karty).
- **Kafel "Ostatnie transakcje"** — **TYLKO 4 pozycje**, tap → pełny, przeszukiwalny/
  filtrowalny spis w PEŁNOEKRANOWYM POPUPIE. **UWAGA**: sapp NIE MA tego dokładnie —
  tam lista rozwija się W MIEJSCU (przycisk "Pokaż starsze", 31-dniowe okno), nie
  osobny ekran. To nowy wzorzec dla sapp2 — ale mamy już gotowy, sprawdzony kawałek:
  dokładnie ten sam `WydatkiModal`-owy wzorzec (ówczesny pełnoekranowy `Modal`,
  `presentationStyle="fullScreen"` — Faza 3.8, 2026-11-02: `AppBottomSheet`, patrz
  wyżej) co dla kafla Jedzenie (patrz niżej) — **Dashboard
  (i teraz Finanse) NIGDY nie dostają scrolla, nadmiarowa treść zawsze idzie do
  popupu z WŁASNYM scrollem** (ta sama zasada co w §DASHBOARD).
- **Stałe / Zmienne / Jedzenie — podział na 3** (user, 2026-10-31). **Nie trzeba
  projektować tej taksonomii od zera — sapp JĄ JUŻ MA**, jako wyliczaną (nie
  przechowywaną) wartość: `src/utils/fixedVariable.ts` (`isFixedExpense`,
  `fvSplitOf`, `fixedVariableMonths`, `fixedBreakdown`, `bucketTransactions`) —
  dzieli KAŻDY wydatek (nawet pojedynczy paragon z mieszanymi produktami) na wkład do
  Stałe/Zmienne/Jedzenie, z ręcznym nadpisaniem (`fvOverride`) które zawsze wygrywa.
  Stałe = kategoria `housing`/`subscriptions` LUB dopasowanie do słownika
  rachunków (`recurringBills.ts`'s `BILL_TYPES`: czynsz/prąd/internet/gaz/woda/
  ogrzewanie/ubezpieczenie/telefon). Jedzenie = suma produktów oznaczonych jako
  jedzeniowe (`food.ts`). Zmienne = cała reszta. **PORTOWAĆ 1:1**, logika
  przetestowana (`__tests__/fixedVariable.test.ts` w sapp). Te 3 zakładki w sapp2 =
  3-way segmented tab w popupie "Wydatki" (`WydatkiModal`), z Jedzenie jako PIERWSZY
  realny konsument kafla `FoodBreakdownCard` zbudowanego w poprzedniej rundzie (jego
  mock dane tam czekały dokładnie na to).

### Parser paragonów (user, 2026-10-31: "jak w notatkach dodać plusik parser")
- Wejście: **FAB** (ten sam wzorzec co Zadania — pływający okrągły przycisk nad
  navbarem), rozwiązuje stare "Kolizja lewy dolny róg" z `NEXT_STEPS.md` dokładnie
  jak tam rekomendowano. **Jeden ujednolicony "dodaj"** (ustalenie z 2026-10-26, patrz
  niżej) — jeden FAB, tap pokazuje wybór trybu: Wklej paragon / Dodaj ręcznie / Dodaj
  przychód.
- **Parser tekstu** (`receiptParser.ts`, 1319 linii w sapp) — **PORTOWANE (2026-10-31)**,
  battle-tested na prawdziwych polskich paragonach (Biedronka/Lidl/Kaufland + generic
  fallback), obsługuje rabaty/kaucje/VAT/wagę/skróty nazw, 1:1 logika struktury
  paragonu. JEDNA realna zmiana vs sapp: `CATEGORY_KEYWORDS`/`categorize()` (sapp's
  non-food słownik transport/rozrywka/zdrowie/odzież/mieszkanie/subskrypcje) **USUNIĘTE
  CAŁKOWICIE** — sapp2 nie ma `ExpenseCategory` (patrz redesign kategorii niżej), więc
  pozycja dostaje `foodSubcat` TYLKO gdy rozpozna się jako jedzenie
  (`categorizeFoodSubcat()`, port `FOOD_TAG_MAP`+`getFoodTags` 1:1), inaczej zostaje
  bez kategorii — user ewentualnie doda tag na poziomie całego wydatku. UI do
  wklejania — nowe (`AddExpenseModal.tsx`), w stylu sapp2 (nie kopiujemy `scan.tsx`).
- **Dodawanie ręczne, pozycja po pozycji — ZROBIONE jako JEDEN wspólny ekran**
  (`AddExpenseModal.tsx` + `ReceiptItemRow.tsx`), zgodnie z ustaleniem "jeden
  ujednolicony dodaj": pole paste + "+ Dodaj pozycję" operują na TEJ SAMEJ liście
  stanu, różni się tylko punkt startowy. Brak pozycji wcale → pole "Kwota" odkrywa
  się jako szybki wydatek bez rozbijania na produkty (czynsz, paliwo).
- **Podpowiadanie produktu po nazwie — PODPIĘTE (2026-11-01)** (user: "wpisuję
  nazwę... sugeruje... klikam, cena się uzupełnia"). W `AddExpenseModal.tsx`
  (`runParse`): `canonicalProductName()` (aliasy + marki, np. "jezykicherry" →
  "Jeżyki") naprawia nazwę OD RAZU, bez pytania — to twarde reguły, nie niepewne
  sugestie; `applyFoodSubcatMemory()` jako FALLBACK dla pozycji, których słownik
  słów-kluczowych (`receiptParser.ts`) nie rozpoznał wcale (nigdy nie nadpisuje
  trafienia parsera). W `ReceiptItemRow.tsx`: `suggestSimilarName()` (pasmo
  `0.45–0.60`) sprawdzane na BLUR pola nazwy. **Od 2026-12-03** (user: "jak poprawiam
  paragony, później i tak nie łapie"): `runParse` czyta pamięć ŚWIEŻO z dysku (paragon z Share
  Sheet parsował się, zanim pamięć się wczytała); DOKŁADNE trafienie w pamięć kategorii
  (`recallItemCategory`, nazwa po aliasie albo surowa) WYGRYWA z parserem, fuzzy dalej fallback;
  niejedzeniowe kategorie też pamiętane (`product_nonfood_memory`, wzajemnie wykluczające się z
  jedzeniowymi — `saveItemCategoryMemory`); `ReceiptItem.parsedName` = nazwa przy wejściu, przy
  zapisie zmiana nazwy uczy alias surowa → poprawiona (`saveNameAliases`, z przepięciem łańcucha
  aliasów); w zapisanej pozycji `parsedName` zostaje tylko gdy różny od `name` → "Czy to: {nazwa}?" tap-to-accept
  (auto-uzupełnia też `unitPrice` z `priceFor()` gdy pole było puste), `priceAnomaly()`
  → ostrzeżenie "Zwykle ~X zł" przy rażąco wysokiej cenie jednostkowej. **Zapis
  (`handleSave`) teraz REALNIE uczy pamięć** (`saveFoodSubcatMemory`/
  `savePriceMemory`) — to był brakujący krok w Fazie 2.2: pamięć istniała, ale nic
  jej nigdy nie zasilało, więc nigdy nic by się nie nauczyła. **Nadal NIE
  podpięte**: `weightFor`/`parseWeightFromName` → auto-uzupełnienie `weightKg` (brak
  pola wagi w `ReceiptItemRow`'s UI wcale — mniejszy priorytet, nie było w
  bezpośredniej prośbie usera).
- **Kalendarz przy edycji daty — DODANE (2026-11-01, user: "nie dodałeś kalendarza
  jak klikam w transakcjach")**. Pole "Data" w `AddExpenseModal.tsx` miało TYLKO
  chipy "Dziś"/"Wczoraj" + statyczną odznakę z wartością — żadnego sposobu wybrania
  DOWOLNEGO dnia, realny problem przy edycji starszej/zaimportowanej transakcji.
  **2026-11-15: systemowy picker ZASTĄPIONY własnym** — `openPicker()` z
  `src/services/picker.ts` (te same opcje co `DateTimePickerAndroid.open`), UI
  `components/design/PickerHost.tsx` (kalendarz miesiąca / siatka godzin, po polsku,
  działa też na komputerze), zamontowany raz w app/_layout.tsx. Nowe pola daty/godziny
  → zawsze `openPicker`, nigdy systemowy dialog. Historycznie:
  `@react-native-community/datetimepicker` (nowa zależność, natywny Androidowy
  picker przez imperatywne `DateTimePickerAndroid.open()` — tak działa ten pakiet na
  Androidzie, inaczej niż inline-komponent na iOS) — zero własnego kalendarza do
  budowania/utrzymywania. Odznaka daty jest teraz tappable (ikona + wartość),
  otwiera systemowy picker.
- **Nadpisanie ceny/ilości/rabatu** (user: "kupiłem taniej... dodaj zniżkę, dodaj
  ilość") — pola już są w `ReceiptItem` (portowany typ): `price`/`quantity`/
  `unitPrice`/`discount`. UI: edytowalne inline na liście review, nie osobny ekran.
- **Podgląd sumy w trakcie** (user: "ile już w sumach wychodzi") — trywialne, liczone
  na żywo z aktualnej listy pozycji w review-screenie, zero logiki do portowania.
- **Kategorie jedzeniowe z sapp** (user: "z SAFa wyciągnąć kategorie... żeby
  przypisywało artykuły") = `food.ts`'s `FOOD_SUBCATS` — 19-tagowa taksonomia
  (mięso/nabiał/pieczywo/warzywa/owoce/słodycze/napoje/mrożonki/itd., każdy z
  kolorem) + `getFoodTags()`/`isFoodItem()`/`foodSubcat()`. **PORTOWAĆ 1:1** — to
  DOKŁADNIE te same kolory/kategorie co już czekają w `MOCK_FOOD_CATEGORIES`
  (`app/(tabs)/index.tsx` → `WydatkiModal`), więc po porcie ten kafel przechodzi z
  mocka na realne dane bez zmiany struktury.

### Edycja produktów — ZROBIONE (2026-11-01) (user: "jak złapie źle... wejść w
produkty i edytować, ale dużo ładniej zrobione niż w SAPie")
- **Brak osobnego store'u "Produkty"** — sapp2 nie przechowuje listy produktów,
  katalog jest WIDOKIEM agregowanym z historii `Expense.receiptItems`
  (`src/utils/productCatalog.ts`'s `buildProductCatalog(expenses, aliases)`):
  grupowanie przez `productGroupKey`/`productGroupLabel` (1:1 z sapp — "Serek
  wiejski lekki"/"Serek wiejski Pilos" → "Serek"), aliasy zastosowane PRZED
  grupowaniem (`canonicalProductName`) żeby scalenie duplikatu odbiło się na
  widoku NATYCHMIAST, bez przepisywania historycznych wydatków. Per wpis: ile razy
  kupione, ostatnia/suma cen, dominująca `foodSubcat`.
- **`ProductsModal.tsx`** (nowy, pełnoekranowy, wzorzec WydatkiModal) — karty-wiersze
  (jak `TaskRow`), NIE ciasny centered-modal sapp's `app/products.tsx`. Szukajka,
  tap na kartę rozwija edycję inline (nazwa → zapisuje alias przez
  `saveNameAliases`, kategoria jedzenia → chipy z `food.ts`, zapisuje przez
  `saveFoodSubcatMemory` dla WSZYSTKICH scalonych nazw grupy naraz).
- **Wykrywanie duplikatów** — `findDuplicateCandidates()` (pasmo `0.45–0.60`,
  `productNameSimilarity` między ETYKIETAMI już-pogrupowanych wpisów — łapie
  literówkę/OCR-szum w PIERWSZYM tokenie, który inaczej dałby różny `groupKey` i
  nigdy by się same nie zgrupowały). Baner "Możliwe duplikaty (N)" nad listą,
  "Połącz" (zapisuje alias, scala przy następnym przeliczeniu katalogu) / "To
  różne" (odrzuca na tę sesję, bez trwałego zapamiętywania odrzutu — lista i tak
  skraca się realnymi scaleniami).
- Wejście: `app/(tabs)/finances.tsx`'s "Obszary" → nowy, klikalny wiersz "Produkty"
  (`LiveSectionRow`, status = liczba wpisów katalogu).
- To PRZESĄDZA starą notatkę "POJAZDY / PRODUKTY — odłożone na koniec" — PRODUKTY
  weszły (explicit ask usera), POJAZDY zostają odłożone (nieporuszone w tej
  prośbie).

### Powiadomienia z banku + szablony (user: "w SAP mamy wyłapywanie powiadomień z
banku... plus szablony wyłapywań")
- **Natywna warstwa** — ten sam, sprawdzony wzorzec co `withTasksWidget.js`/
  `withFullScreenAlert.js`: `plugins/withBankNotificationListener.js` (w sapp)
  wstrzykuje przez `withDangerousMod` minimalny Kotlin
  `NotificationListenerService` + rejestruje `<service>` z
  `BIND_NOTIFICATION_LISTENER_SERVICE` przez `withAndroidManifest`. Łapie
  `onNotificationPosted` + `onNotificationRemoved` (dla powiadomień skasowanych
  zanim serwis się obudził) + `onListenerConnected` (re-skan całej tacki po
  zabiciu przez oszczędzanie baterii OEM). **PORTOWAĆ wzorzec 1:1**, to już
  TRZECI natywny moduł tego typu w tym projekcie (po LockScreenModule i
  — docelowo — TasksWidgetModule), sprawdzony, bez ryzyka niespodzianek.
  **PAKIETY BANKOWE DO POTWIERDZENIA Z USEREM** — sapp miał zaszyte na sztywno
  Pekao PeoPay/Pekao24 + PKO IKO, sapp2 potrzebuje realnych nazw pakietów banku(ów)
  usera (pytanie niżej).
- **Parser treści powiadomienia** (`bankNotification.ts`) — regex na
  kwotę/walutę/kierunek/datę/nadawcę/metodę płatności, wykrywanie przelewu do
  siebie i wypłaty. **PORTOWAĆ 1:1**, dostrojony pod format Pekao — może wymagać
  korekty pod inny bank.
- **Szablony** (user: "łapię to, to np. opłata za mieszkanie... automatycznie") =
  `bankRulesStore.ts` — user z góry deklaruje `{wzorzec, nazwa, rodzaj, kategoria,
  tagi}` (np. "czynsz.pl"→Stałe/Mieszkanie), dopasowywane substring-iem do
  nazwy/treści powiadomienia. **PORTOWAĆ 1:1** — to dokładnie "szablony wyłapywań"
  z prośby usera.
- **Kolejka + zatwierdzanie** — `bankQueueStore.ts` (oczekujące) +
  `bankCommit.ts` (jeden punkt zapisu: deduplikacja po kwocie+dniu+sklepie, blokada
  współbieżności, dopasowanie do już zeskanowanego paragonu zamiast duplikatu,
  auto-przesuwanie terminu subskrypcji przy trafieniu). Ekran przeglądu — nowy UI
  (styl sapp2), logika `commitBankTx()` **PORTOWANA 1:1**.
- **Zaufanie/auto-akceptacja** (`merchantMemory.ts`) — licznik czystych akceptacji
  per-sprzedawca, próg `5` włącza auto-zatwierdzanie (reset przy korekcie), kwoty
  `>1500 zł` zawsze wymuszają ręczny przegląd. **PORTOWAĆ 1:1** — to dokładnie
  mechanizm który sprawia że po kilku powtórzeniach appka "się uczy" i przestaje
  pytać o te same rachunki, idealnie pasuje do opisu usera.

### Runda poprawek (2026-11-01) — kto płacił, saldo konta, ergonomia
- **`payer?: 'me' | 'partner'`** na `Expense` (domyślnie "ja") — NOWE, nie istniało w
  sapp. `src/utils/balance.ts`'s `affectsBalance(e)` = `(payer??'me')==='me' &&
  paymentMethod!=='cash'` — saldo ma odzwierciedlać WYŁĄCZNIE stan konta bankowego
  usera (user: "chcę saldo żeby odzwierciedlało ile mam na koncie w banku"), więc
  gotówka i płatności partnerki (Olesia) nigdy go nie ruszają, niezależnie od drugiej
  zmiennej. `accountBalance(expenses, offset)` = offset + Σ(wpływy−wydatki gdzie
  `affectsBalance`). Offset w AsyncStorage (`getBalanceOffset`/`setBalanceOffset`) —
  uproszczony port sapp's `accountBalance.ts` (sapp śledzi KARTĘ i GOTÓWKĘ jako dwa
  osobne pule z osobnymi offsetami; sapp2 świadomie NIE portuje pulu gotówki, user nie
  prosił o jej podgląd, tylko o wyłączenie z salda).
- `app/(tabs)/finances.tsx`'s kafel Saldo czyta `accountBalance` na żywo, tap otwiera
  mały popup kalibracji ("Ustaw aktualne saldo" → przelicza offset od wpisanej,
  realnej kwoty).
- `AddExpenseModal.tsx`'s "Płatność" zastąpione zwiniętą domyślnie sekcją
  "Zapłacono: Ja · Karta" (user: "ta opcja mniej widoczna po rozwinięciu... żeby to
  miejsca nie zajmowało") — tap rozwija wybór Ja/Olesia + metoda płatności razem.
- **Klawiatura nie zasłania pola** (user, ogólna uwaga na całą appkę) —
  `src/hooks/useKeyboardHeight.ts` (port z sapp), użyty zamiast `KeyboardAvoiding-
  View` (niewiarygodnego wewnątrz RN's `Modal` na Androidzie), dotąd ISTNIAŁ w
  `AddExpenseModal.tsx`. Faza 3.8 (2026-11-02) przeniosła `AddExpenseModal` (jak i
  `MoodModal` w Fazie 3.6) na `AppBottomSheet` — hook USUNIĘTY z obu, `keyboard-
  Behavior="interactive"` gorhom's `BottomSheetModal` rozwiązuje to teraz dla
  KAŻDEGO popupu z inputami, jedną regułą w jednym miejscu (`AppBottomSheet.tsx`),
  nie per-ekranowym hookiem. `useKeyboardHeight.ts` zostaje w repo — nieużywany
  teraz (zero popupów-`Modal` z inputami już w ogóle nie ma), ale generyczny,
  gotowy gdyby jakikolwiek PRAWDZIWY `Modal` (nie-sheet) z polem tekstowym kiedyś
  wrócił.
  2026-12-15: pełne ekrany (nie sheety) z polem w ScrollView używają `hooks/useKeyboardScroll.ts`
  (miejsce = wysokość klawiatury pod treścią + przewinięcie aktywnego pola nad klawiaturę; matematyka w
  `utils/keyboardOverlap.ts`): `bank-review`, `import-sapp`, `onboarding`. Notatka ma własny padding.
  Nowy pełny ekran z polem nisko → ten hook.
- **Parser bliżej prawego kciuka** (user) — pływający przycisk (`ClipboardPaste`,
  wzorzec FAB) w prawym dolnym rogu `AddExpenseModal`, czyta schowek i parsuje jednym
  tapnięciem, bez przewijania do pola tekstowego na górze.

### Model danych
- `src/types/finances.ts` (nowy) — port `Expense`/`ReceiptItem` z sapp
  (`src/types/index.ts`), BEZ pól które sapp2 jeszcze nie potrzebuje
  (`vehicleId`/`reimbursedAmount`/`reimbursedFromId` — Pojazdy i zwroty wciąż poza
  zakresem, dodamy pola gdy/jeśli te funkcje realnie powstaną, nie wcześniej).
- `src/store/expensesStore.ts` (nowy, Zustand) — ten sam wzorzec co
  `calendarStore.ts`: offline-first AsyncStorage, Firestore sync jako osobna,
  ręczna warstwa (serwis), NIE auto-sync przy każdym CRUD (ta sama, już ustalona
  zasada co w Zadaniach — patrz §ZADANIA).

### Kolejność budowy
1. **Fundament danych — ZROBIONE (2026-10-31)**. `src/types/finances.ts` +
   `fixedVariable.ts`/`food.ts`/`recurringBills.ts`/`productMemory.ts`/
   `merchantMemory.ts` portowane jako czysta logika (zero UI), `expensesStore.ts` +
   `expensesService.ts` (usunięty 2026-12-30: nieużywany, chmurą zajmuje się `cloudSync`). Jest
   skonfigurowany, 68 portowanych testów zielonych. Szczegóły: NEXT_STEPS.md "Faza
   2.1 UKOŃCZONA".
2. **Parser + ręczne dodawanie — ZROBIONE (2026-10-31)**. `receiptParser.ts`
   portowany (adaptacja: `foodSubcat` zamiast `categorize()`/`ExpenseCategory`, patrz
   wyżej), `__tests__/receiptParser.test.ts` portowane i zielone (105/105 testów w
   repo). `AddExpenseModal.tsx` (pełnoekranowy modal, Wydatek/Przychód, paste+ręczne
   na WSPÓLNEJ liście pozycji, kwota-bez-pozycji dla szybkich wydatków, daty/tagi/
   metoda płatności/`fvOverride` chipy, ostrzeżenie przy niezgodności sumy pozycji z
   kwotą z paragonu) + `ReceiptItemRow.tsx` (checkbox włącz/wyklucz, edytowalne
   qty×cena=suma, `+ zniżka`, picker `foodSubcat`). FAB na `app/(tabs)/finances.tsx`
   (ten sam wzorzec co Zadania), "Ostatnie transakcje" czyta TERAZ z `expensesStore`
   (tymczasowo, do Fazy 4). **Celowo NIE w tej rundzie**: podpięcie `productMemory`
   (fuzzy-sugestie/pamięć wagi-ceny — patrz gap wyżej), saldo/popup Stałe-Zmienne-
   Jedzenie (Faza 4), haptyka (Faza 6).
3. **Edycja produktów — ZROBIONE (2026-11-01)**. `ProductsModal.tsx` (katalog
   agregowany z historii, karty-wiersze, edycja nazwy/kategorii, wykrywanie
   duplikatów) + `productMemory` PODPIĘTE do `AddExpenseModal`/`ReceiptItemRow`
   (gap z kroku 2 zamknięty: aliasy/marki auto-apply, fuzzy-sugestia nazwy na blur,
   ostrzeżenie o anomalii ceny, zapis UCZY pamięć przy każdym "Zapisz"). Szczegóły:
   NEXT_STEPS.md "Faza 2.3 UKOŃCZONA". Nadal nie podpięte: pamięć wagi (brak pola
   wagi w UI wcale).
4. **Przebudowa ekranu Finanse — ZROBIONE (2026-11-01)**. Ekran PRZESTAŁ być
   `ScrollView`-owym szkieletem — teraz, jak Dashboard, NIGDY się nie scrolluje.
   "Ostatnie transakcje" dalej TYLKO 4 pozycje, tap na nagłówek sekcji →
   `TransactionsModal.tsx` (nowy, pełnoekranowy popup, przeszukiwalna pełna lista,
   tap na wiersz → edycja przez ISTNIEJĄCY `AddExpenseModal`, bez zamykania listy
   pod spodem — ten sam wzorzec co `MonthViewModal`+`DayDetailModal`). Nowy wiersz
   "Stałe / Zmienne / Jedzenie" w "Obszary" otwiera `WydatkiModal.tsx`, który dostał
   3-way segmented tab (Stałe/Zmienne/Jedzenie) ZAMIAST pokazywania tylko Jedzenia —
   WSPÓLNY punkt wejścia z Dashboardu (kafel "DZIENNIE #JEDZENIE",
   `initialTab="food"`) i Finansów (`initialTab="fixed"`), dane dla wszystkich
   trzech kubłów liczy jedno miejsce: `utils/wydatkiData.ts`/`hooks/
   useWydatkiData.ts` (`fixedBreakdown`/`fixedDeviations`/`topVariableContributors`
   z `fixedVariable.ts`, już przetestowane od Fazy 2.1 — tylko teraz pierwszy raz
   realnie podpięte pod UI). Nowe karty `FixedBreakdownCard.tsx`/
   `VariableBreakdownCard.tsx` — bliźniaki `FoodBreakdownCard.tsx`, bez wykresu
   tygodniowego (rachunki/zmienne nie mają sensownego podziału na tygodnie jak
   jedzenie). Kafel salda już realny od rundy poprawek 2026-11-01.
5. **Powiadomienia z banku — ZROBIONE (2026-11-01, user: "dawaj dalej")**, PODSTAWOWA
   pętla (nasłuch → parser → kolejka → przegląd → zaksięgowanie), bez szablonów —
   patrz `### Powiadomienia z banku (Faza 2.5)` niżej po szczegóły i co świadomie
   odłożone.
6. **Wibracje — ZROBIONE (2026-11-01, "dawaj dalej"), ROZSZERZONE NA CAŁĄ APKĘ
   (Faza 3.13, 2026-11-02, user: "wibracje nie działają" — audyt pokazał że
   były wpięte TYLKO w 7 plikach Finansów, nigdzie indziej).** `utils/haptics.ts`
   (port z sapp, uproszczony: zamiast sapp's dużego `appSettings.ts` — lokalny,
   AsyncStorage-cache'owany flag jak `ownName.ts`), JEDEN globalny przełącznik w
   Ustawieniach → Ogólne (zgodnie z zasadą niżej w §Ogólne). Od Fazy 3.13 wpięte
   CENTRALNIE we współdzielone komponenty, nie per-ekran — `Tile`/`Item`
   (`src/ui/layout.tsx`, czyli KAŻDY tap na Dashboard/Daily/Finanse/Zadania),
   `Toggle.tsx` (każdy switch w Ustawieniach), `ChipRow.tsx` (każdy filtr-chip)
   — plus ręcznie domknięte pojedyncze X/zamknij/strzałki w popupach, które nie
   idą przez te komponenty (`MonthViewModal`, `DayDetailModal`, `MoodModal`,
   `WydatkiModal`, `TransactionsModal`, `FoodCategoryItemsModal`, `HabitsModal`,
   `AddTaskCard`, `WeekMonthCalendar`, `NavBar`, `Segmented`). Nowy komponent
   dodający Pressable/TouchableOpacity powinien iść PRZEZ `Tile`/`Item`/`Toggle`/
   `ChipRow` gdy pasuje, zamiast dopisywać własny `haptic.tap()` ręcznie — to
   jedyny sposób żeby to się nie rozjechało znowu.
   **Audyt 2026-11-29** (user: „kafel tankowania — żebym czuł, że się kliknął”): ok. 100 przycisków bez wibracji
   (przycisk paliwa na kaflu auta, „wstecz” — teraz w `services/nav.ts goBack`, `Pill` w formularzu wydatku, `Cap`
   z linkiem po prawej, strzałki i dni w kalendarzu `PickerHost`, chipy, zapisz/anuluj w arkuszach). `haptics.ts`
   pomija drugi `tap` w ciągu 90 ms (przycisk + funkcja, którą woła, nie dają dubla), więc `haptic.tap()` dopisuj
   śmiało. Sprawdzenie: skrypt szukający `onPress=` bez `haptic` w handlerze (lub w funkcji o tej nazwie w pliku).
   **Słownik wzorców (2026-12-06, user: "Samsung ma wiele paternów, szkoda ich nie wykorzystać")** — dobieraj
   wibrację do ZNACZENIA, nie tylko `tap`: `select()` wybór jednej z opcji (chip, segment, zakładka — Segment_Tick),
   `toggle(on)` przełącznik/checkbox/zaznacz pozycję (Toggle_On/Off), `tick()` ząbek kółka/wykresu/stepper
   (Clock_Tick), `fineTick()` gęste ząbki, `key()` dodanie pozycji/tagu/kroku, zatwierdzenie pola (Keyboard_Tap),
   `longPress()` przytrzymanie, `dragStart()`/`gestureEnd()`, `success()` zapis (Confirm), `error()` (Reject),
   `warn()`, `medium()` usuwanie. Wzorce systemowe idą przez `performAndroidHapticsAsync` (One UI gra własne
   dopracowane efekty, działa z OTA) i podlegają systemowemu "Wibracje przy dotyku"; `tap` zostaje na Vibratorze
   z siłą z Ustawień. Wspólne komponenty (`Toggle`, `Segmented`, `ChipRow`, `RangeCalendar`) już to robią.
   **Telefony inne niż Samsung (2026-12-20):** user: „u dziewczyny wibracje nie działają”. Xiaomi/MIUI wycisza
   wzorce systemowe (wyłączone „Wibracje przy dotyku”), a `impactAsync` gra amplitudą 30–70/255 → nic nie czuć.
   `plainVibration` (Android, producent ≠ samsung) przełącza `haptic` na obiekt `plain`: zwykłe `Vibration.vibrate`
   pełną siłą, długość z Ustawień (`MS` lekka/średnia/mocna), wzorce dla success/error/warn, `fineTick` milczy.
7. **Historia, cofnięcie, szablony — ZROBIONE (2026-11-01, user: "mam nadzieję że
   zrobiłeś w zatwierdzeniu historię żebym mógł cofnąć albo stworzyć szablon z
   wyłapanych")** — zamyka ostatni gap z Fazy 2.5. Patrz
   `### Historia, cofnięcie, szablony (Faza 2.7)` niżej.

### Powiadomienia z banku (Faza 2.5, 2026-11-01)

Port z sapp (`bankNotification.ts`/`bankQueueStore.ts`/`bankIngest.ts`/
`bankCommit.ts`/`bankAutoProcess.ts`/`bankNotificationDrain.ts`/
`withBankNotificationListener.js`), ADAPTOWANY (nie 1:1 — sapp2 brakuje kilku
podsystemów które sapp's `bankCommit.ts` zakładał, patrz niżej). Dostrojony pod Bank
Pekao S.A. (PeoPay/Pekao24) + PKO BP (IKO) — te same banki co w sapp, ten sam user.

**Mechanizm** (identyczny jak sapp): natywny `NotificationListenerService`
(`Sapp2NotificationListener.kt`, wstrzyknięty przez
`plugins/withBankNotificationListener.js` — ten sam wzorzec config-pluginu co
`withFullScreenAlert.js`) filtruje powiadomienia apek bankowych i dopisuje
`{title,text,pkg,time}` do pliku JSON w `filesDir` (= expo-file-system's
`documentDirectory`). `services/bankNotificationDrain.ts` czyta/czyści ten plik przy
każdym wejściu appki na pierwszy plan (`app/_layout.tsx`), przepuszcza przez
`bankIngest.ts` (parsuje przez `utils/bankNotification.ts`, dopasowuje pamięć
sprzedawcy) → `store/bankQueueStore.ts` (kolejka do przeglądu) →
`services/bankAutoProcess.ts` (auto-zatwierdza zaufanych sprzedawców) →
`services/bankCommit.ts` (zamienia w prawdziwy `Expense`, dedup, uczy
`merchantMemory`). Przegląd ręczny: `app/bank-review.tsx` (nowy route, nie modal —
jak `settings.tsx`), wejście z Ustawień → Finanse → "Płatności do zatwierdzenia".
Finanse, rząd Praca + opłata (2026-12-25): Praca 2,5 kolumny z danymi w rogach (wypłata, stawka, godziny, pasek), opłata
1,5 kolumny (za ile dni, data, „~” = przewidywana z historii, nazwa, kwota). Stałe opłaty: stuknięcie wiersza = edycja, tam też
Wstrzymaj i Usuń.

Od 2026-12-08 kolejka też na Finansach: kafel „Ostatnie transakcje” pokazuje na górze do 3 płatności
„do zatwierdzenia” (przerywana ramka, ✗ = odrzuć, ✓ = `acceptPendingBankTx` w `bankCommit.ts`, wspólne z
przeglądem), stuknięcie / „jeszcze N” → `bank-review`.
Od 2026-12-27: „Własny” na karcie (`fvOverride: 'transfer'` w `PendingBankTx`, też dla wpływów) = zmienia saldo, nie sumy;
wypłata z bankomatu (`isAtmWithdrawal`, `storeKey` 'bankomat') wchodzi tak domyślnie (wyłącznik `bank-atm-own` →
`bankQueueStore.atmOwn`), nie uczy pamięci sprzedawców i nie łączy się z zakupem za tę samą kwotę.
Przypomnienia o opłatach z tej samej pory łączy `mergeBillReminders` (`billReminderStore.together`, wyłącznik „Opłaty razem”).
Od 2026-12-20: ✗ = `rejectPendingBankTx` (z „Cofnij”); w `bank-review` pasek na dole „Zatwierdź wszystkie (N)”
(`acceptAllPendingBankTx` — tylko bez `flagReason`, po kolei jak pojedyncze; „Cofnij” cofa wydatki jak historia i wraca
paczkę do kolejki). Kwoty w przeglądzie i historii po polsku (`money`).
Szablony płatności (2026-12-08): Ustawienia → Finanse → „Szablony płatności” = `app/bank-templates.tsx` — lista
szablonów (merchantMemory `auto`) + „Nowy szablon”: sklep ze złapanych powiadomień (historia banku, wydatki, bez
już-szablonów, z licznikiem) albo wpisany ręcznie (klucz = pierwsze słowo) → `MerchantTemplateSheet`.
Przelewy przychodzące też (klucz `in:<senderKey>`) → `components/work/PayEmployerSheet` („z której pracy?” / „zwykły
przychód”) → `services/paySender.ts` `assignPaySender` (paySenders + `templateTagPatches`, działa wstecz na już
zaksięgowanych); karta „Wypłaty (przelewy od)” listuje `Employer.paySenders`. Kafel „do zatwierdzenia” w Finansach:
przy przychodzie chip „wypłata?” → ten sam sheet, ustawia `isPaycheck`/`paycheckEmployerId` w kolejce (✓ uczy nadawcę).
User musi RAZ ręcznie przyznać "Dostęp do powiadomień" (przycisk w Ustawieniach
otwiera systemowy ekran, `Linking.sendIntent`) — appka nie może tego zrobić sama.

**Adaptacje vs sapp** (żadna NIE jest przeoczeniem, wszystkie świadome):
- **Kategoria → tagi**: sapp pamiętał `category: ExpenseCategory` per sprzedawca/
  transakcję — sapp2 nie ma `ExpenseCategory` w ogóle (patrz redesign kategorii na
  początku tego pliku), więc wszędzie `tags: string[]`. Ten sam wzorzec już
  zastosowany w `merchantMemory.ts` (portowane w Fazie 2.1, czekało dokładnie na tę
  rundę).
- **Offline-first, zapis SYNCHRONICZNY**: sapp's `bankCommit.ts` pisał do Firestore
  NAJPIERW (`await expensesService.add()`), dopiero potem lokalnie — sapp2 jest
  celowo offline-first (ta sama zasada co `AddExpenseModal.tsx`), więc
  `useExpensesStore.getState().addExpense()` bezpośrednio, zero awaited network w
  krytycznej ścieżce. To też usunęło całą klasę UX-complexity z sapp's
  `bank-review.tsx` (multi-tap guard + spinner na 10s Firestore timeout) — commit
  jest praktycznie natychmiastowy.
- **Szablony powiadomień (`bankRulesStore`/osobny mechanizm dopasowywania) —
  ŚWIADOMIE NIE PORTOWANE, ale "szablon" jako FUNKCJA jest zrobiony inaczej, patrz
  `### Historia, cofnięcie, szablony (Faza 2.7)` niżej**. Nierozpoznany sprzedawca
  dostaje puste `tags: []`, user otaguje raz ręcznie w przeglądzie, od tego momentu
  `merchantMemory` się uczy — kompletna, nie-dziurawa pętla nawet bez tego kroku.
- **Subskrypcje / Praca / przypomnienie o wypłacie — POMINIĘTE CAŁKOWICIE**. sapp's
  `bankCommit.ts` auto-opłacał subskrypcje (`subscriptionsStore`/`subscriptionAuto`),
  oznaczał "payday handled" i dopisywał prefiks z pracy (`workStore`) — żaden z tych
  trzech podsystemów nie istnieje w sapp2 (wciąż `ComingSoonRow` w Finanse →
  Obszary). Gdy/jeśli powstaną, ich bank-integracja wraca jako osobna, świadoma
  runda — nie teraz.
- **Waluta obca — ZAWSZE do ręcznego przeglądu**. sapp miał `plnOverride`/
  `originalAmount`/`originalCurrency` na `Expense` (user ręcznie wpisywał przeliczoną
  kwotę PLN w `bank-review.tsx`) — sapp2's `Expense` nie ma tych pól. Płatność w
  obcej walucie dostaje `flagReason`, nigdy nie auto-księguje się; po zatwierdzeniu
  kwota wchodzi TAK JAK PODANA (bez przeliczenia) — user widzi walutę w karcie
  przeglądu i może ręcznie poprawić kwotę przed zatwierdzeniem.
- **Przelew własny (Revolut/inne konto) — ZAWSZE do ręcznego przeglądu**.
  `bankIngest.ts`'s `tx.selfTransfer` oznacza kolejkową pozycję tagiem
  `'przelew własny'` + `flagReason` sugerującym "rozważ ręczne wyłączenie z
  sum" — DOTĄD był to dead-end (sugestia bez sposobu jej zrealizować,
  `fixedVariable.ts`'s `FvBucket` miał tylko `fixed`/`variable`/`food`).
  ZAMKNIĘTE 2026-11-08 (user: "opcje przelewu własnego ktory nie wlicza się
  do liczenia stałych zmiennych i jedzenia") — `FvOverride = FvBucket |
  'transfer'` (OSOBNY typ od `FvBucket`, nie czwarty liczbowy kubeł —
  `fvSplitOf` traktuje `'transfer'` jako zero wkładu do wszystkich trzech),
  piąty chip "Przelew własny" w `AddExpenseModal`'s "Rozlicz jako". `bank-
  review.tsx` ŚWIADOMIE bez własnej kopii tego chipa (fv-klasyfikacja żyje
  WYŁĄCZNIE w `AddExpenseModal`, ten sam podział odpowiedzialności co reszta
  appki) — user realizuje sugestię z `flagReason` PO zaakceptowaniu, edytując
  wydatek normalnie.
- **Toasty — brak** (sapp2 nie ma jeszcze systemu toastów, żaden inny ekran go nie
  używa) — znikająca kolejka + log diagnostyczny w Ustawieniach (reużyty istniejący
  `append()`) to dotychczasowy sposób dawania feedbacku w tej appce.

**NEXT_STEPS.md** ma pełną listę "do przetestowania na urządzeniu" — to JEDYNA
funkcja w tej rundzie sesji wymagająca prawdziwego urządzenia + prawdziwego
powiadomienia z banku do realnej weryfikacji (CI/`tsc`/`jest`/`expo export` sprawdzają
tylko że kod się kompiluje i plugin generuje poprawny natywny kod — nie że nasłuch
faktycznie łapie powiadomienia na danym telefonie/OEM).

### Udostępnianie paragonu przez Android Share Sheet (2026-11-09)

CLAUDE.md's zasada #5 ("Brak OCR paragonów. Tylko parser tekstu (share-intent z
Lidl+: Select All → Share)") była założona od początku projektu, ale nigdy nie
zbudowana — tylko ręczne wklejanie (FAB "wklej ze schowka"/pole w
`AddExpenseModal`) istniało dotąd. Port z sapp (`plugins/withReceiptShareIntent.js`/
`services/shareTextDrain.ts`), ten sam plik-jako-most wzorzec co powiadomienia z
banku wyżej, ADAPTOWANY bo sapp2 nie ma osobnego ekranu `scan.tsx` — `AddExpenseModal`
żyje lokalnie w `(tabs)/finances.tsx`.

**Mechanizm**: natywna `ShareReceiverActivity` (`android.intent.action.SEND`,
`text/plain`, `Theme.NoDisplay` — nigdy nie renderuje nic) łapie Android Share Sheet,
zapisuje tekst do `shared_receipt_text.json` w `filesDir` i przekierowuje przez
`sapp2://finances` (deep link, `Intent.FLAG_ACTIVITY_NEW_TASK`). JS strona:
`services/shareTextDrain.ts` czyta/czyści ten plik, wołane przez NOWY
`hooks/useShareReceiptLaunch.ts` (zamontowany raz w `app/_layout.tsx`) na TRZECH
triggerach — mount (cold start, timeout 1500ms, ten sam wzorzec co
`drainBankNotifications`), `AppState` 'active' (powrót z tła), i dodatkowo `Linking`'s
'url' event. Ten trzeci trigger nie ma odpowiednika w bank-notification drenażu i jest
tu potrzebny: `finances.tsx` MOŻE już być zamontowany (user na innej zakładce) gdy
przychodzi share, więc appka zostaje 'active' przez cały czas (Android dostarcza nowy
Intent do już istniejącego taska) — sam `AppState` by to przegapił.

Drenaż ląduje w nowym, efemerycznym `store/shareReceiptStore.ts` (`pendingText`, bez
`persist`) — mostek między `app/_layout.tsx` (gdzie żyje drenaż) i `(tabs)/finances.tsx`
(gdzie żyje `AddExpenseModal`/`setAddOpen`, layout nie ma do nich dostępu).
`finances.tsx` subskrybuje, otwiera modal automatycznie i przekazuje tekst jako nowy
`AddExpenseModal`'s prop `initialPasteText` (+ `onInitialPasteTextConsumed`, czyści
store po skonsumowaniu — inaczej ten sam tekst sparsowałby się znowu przy następnym
otwarciu modala). W modalu parsuje się OD RAZU, bez banera do potwierdzenia jak
`clipboardSuggestion` (auto-wykrywanie schowka, Faza 2.2/Runda 13) — "Udostępnij" to
już wyraźna, celowa akcja usera, nie zgadywanie.

**DO POTWIERDZENIA NA URZĄDZENIU** (jedyny sposób, `react-native-web`/Playwright nie
ma Android Share Sheet): cały przepływ "Udostępnij" z innej appki (np. zaznaczony
tekst SMS-a z banku, albo "Select All → Share" z appki Lidl Plus) → sapp2 otwiera
Finanse z wypełnionym/sparsowanym formularzem — w szczególności trzeci trigger
(`Linking` 'url' przy appce już aktywnej na innej zakładce).

### Historia, cofnięcie, szablony (Faza 2.7, 2026-11-01)

User po teście Fazy 2.5: *"mam nadzieję że zrobiłeś w zatwierdzeniu historię żebym
mógł cofnąć albo stworzyć szablon z wyłapanych"* — `bankQueueStore.history` już
istniał (log do wglądu od samego początku Fazy 2.5), ale NIGDZIE nie był
wyświetlany i nie niósł wystarczająco danych żeby cofnąć zatwierdzenie. Ten krok
zamyka obie dziury bez dodawania drugiego, równoległego mechanizmu dopasowywania.

- **`BankIngestHistoryEntry` rozszerzony**: `storeKey` (do "Stwórz szablon"/dopasowania
  z poziomu historii), `expenseId`/`matched` (dopisywane PO commicie w
  `bank-review.tsx`'s `accept`/`bankAutoProcess.ts`, NIE przy `enqueue` — w tym
  momencie wydatek jeszcze nie istnieje), `undone` (ustawiane przez `undoBankHistoryEntry`).
  Nowa akcja store'a: `updateHistoryEntry(id, patch)`.
- **"Cofnij"** — `services/bankCommit.ts`'s `undoBankHistoryEntry(entry)`, para do
  `commitBankTx`. `matched:false` (commit DODAŁ nowy wydatek) → usuwa go całkiem
  (`deleteExpense`). `matched:true` (commit tylko SCALIŁ z już istniejącym wydatkiem)
  → NIE usuwa tego wydatku (mógł być dodany ręcznie, niezależnie od banku) — tylko
  odpina `bankMatched`. Nie "oducza" `merchantMemory` (osobny, nieproszony problem:
  wymagałoby wiedzieć czy user zaakceptował inne płatności tego sprzedawcy w
  międzyczasie). Ekran: `app/bank-history.tsx`, przycisk "Cofnij" per wpis (tylko gdy
  `expenseId` ustawione i jeszcze nie `undone`).
- **"Stwórz szablon z tego"** — ŚWIADOMIE NIE jest drugim, równoległym mechanizmem
  dopasowywania (sapp's `bankRulesStore` zostaje nieportowany). To jednorazowy
  fast-track ISTNIEJĄCEGO `merchantMemory`: `saveMerchant(storeKey, {tags, name})` +
  `setMerchantAuto(storeKey, true)` od razu, zamiast czekać na `AUTO_THRESHOLD`
  czystych akceptacji. Przycisk w `bank-review.tsx` (na karcie, widoczny gdy sprzedawca
  jeszcze nie jest `auto`) ORAZ w `app/bank-history.tsx` (per wpis, działa też na
  pozycjach już zaksięgowanych wcześniej — "z wyłapanych"). Następna płatność z tego
  samego `storeKey` już łapie się w `bankIngest.ts`'s istniejącej ścieżce
  `matchedSource:'learned'`, zero nowego kodu dopasowywania.
- **`app/bank-history.tsx`** (nowy route) — lista `bankQueueStore.history` (najnowsze
  pierwsze), per wpis: sklep/kwota/data/tagi/flagi, "Cofnij" + "Stwórz szablon",
  "Wyczyść" w nagłówku (`clearHistory()`, bez dialogu potwierdzenia — appka
  konsekwentnie nie ma żadnych `Alert.alert`-confirmów, usuwanie jest zawsze
  bezpośrednie, patrz `AddExpenseModal`'s delete). Wejście: Ustawienia → Finanse →
  "Historia i szablony" (`tier:'sub'`, obok "Płatności do zatwierdzenia"), też
  ikona-link w nagłówku `bank-review.tsx`.
- **Drill-down w `FoodBreakdownCard`** (DASHBOARD/Wydatki popup, nie bank) — osobna,
  niezależna poprawka w tej samej rundzie (user: "jak klikam w jedzenie nie mam tam
  zrobione na popupie jak w sap na dashboardzie"), patrz §DASHBOARD.

### Kategoria "Herbaty i napary" + równoległy system kategorii NIE-jedzeniowych (2026-11-10)

User: "daj możliwość dodania właśnie tych herbat i naparów i może higiena,
bo chemia to chyba bardziej taka... kapsułki i tak dalej", doprecyzowane
przez `AskUserQuestion`: "Higiena to NIE jedzenie — chciałem osobny system
kategorii dla pozycji NIE-jedzeniowych (zostają w Zmiennych, ale z własną
etykietą/rozbiciem jak Jedzenie ma)".

- **"Herbaty i napary"** — zwykły nowy wpis w `food.ts`'s `FOOD_SUBCATS`
  (po "Napoje"), zero nowej architektury.
- **`utils/nonFood.ts`** (nowy plik) — `NON_FOOD_SUBCATS` (Higiena, Chemia)
  + `nonFoodByCategory(expenses, monthKey?)`, oparte o nowe pole
  `ReceiptItem.nonFoodCategory?: string` (`types/finances.ts`). Świadomie
  OSOBNY plik/pole, nie wskrzeszenie starego, usuniętego w sapp2 systemu
  `ExpenseCategory` (patrz wyżej w tym pliku, §Parser paragonów — sapp2
  celowo porzucił sapp's słownikowy system nie-jedzeniowych kategorii na
  poziomie pozycji paragonu). `nonFoodByCategory` zwraca DOKŁADNIE ten sam
  kształt co `foodStats.ts`'s `foodByCategory` (`FoodCategoryBar`/
  `FoodCategoryItem`) — strukturalna kompatybilność pozwoliła **reużyć bez
  zmian** `FoodCategoryItemsModal` (drill-down) i `selectedCategory`'s stan
  w `WydatkiModal.tsx`, zamiast budować drugi, równoległy modal.
- **Wzajemne wykluczanie na poziomie pozycji**: `foodSubcat` i
  `nonFoodCategory` nigdy nie współistnieją na jednej `ReceiptItem` —
  `ReceiptItemRow.tsx`'s picker czyści jedno przy wyborze drugiego. Pozycje
  nie-jedzeniowe NADAL liczą się w 100% do Zmiennych (`fvSplitOf`/
  `isFoodItem` nieświadome `nonFoodCategory` w ogóle — user: "zostają w
  Zmiennych").
- **UI**: `ReceiptItemRow.tsx`'s tag picker (ScrollView poziomy) — po 20
  chipach jedzeniowych pionowy separator, potem Higiena/Chemia.
  `VariableBreakdownCard.tsx` (zakładka Zmienne, popup Wydatki) — nowa
  sekcja "Higiena i chemia" (kolorowe paski, tap → drill-down), między "Co
  najbardziej przeważyło" a "Wszystkie transakcje".

### Kategorie CAŁEGO wydatku — Rozrywka/Transport/Zdrowie/Ubrania/Dom (2026-11-10)

User, zaraz po powyższej rundzie: "zróbmy tak, że te kategorie jedzenie to
jest jedno... i zróbmy to drugie, właśnie to nie jedzenie, i tam też
zróbmy podział na kategorie... żeby były na przykład rozrywka i tak
dalej". `AskUserQuestion` ustaliło: w przeciwieństwie do Higieny/Chemii
(pozycja paragonu), Rozrywka/Transport/itp. nie mają co rozbijać na
produkty (bilet do kina, Uber, fryzjer) — kategoria żyje więc na poziomie
CAŁEGO wydatku.

- **`Expense.expenseCategory?: string`** (`types/finances.ts`) —
  RÓWNOLEGŁE do `ReceiptItem.foodSubcat`/`nonFoodCategory`, ale na innym
  poziomie (cały wydatek, nie pozycja). Nie wpływa na `fvSplitOf` — czysta
  etykieta.
- **`utils/expenseCategory.ts`** — `EXPENSE_CATEGORIES` (Rozrywka,
  Transport, Zdrowie, Ubrania, Dom) + `expenseCategoryByCategory`, TRZECI
  (po Jedzeniu, Higienie/Chemii) konsument kształtu `FoodCategoryBar` →
  reużywa ten sam `FoodCategoryItemsModal`/`selectedCategory` w
  `WydatkiModal.tsx`. Liczy WKŁAD do Zmiennych (`fvSplitOf(e).variable`),
  nie goła `e.amount` — wydatek oznaczony jako Stałe/Przelew z ustawioną
  kategorią nie nabrzmia sumy. `fixedVariable.ts`'s `labelFor`
  wyeksportowana (była prywatna) do reużycia zamiast duplikacji.
- **`AddExpenseModal.tsx`** — nowa zwinięta-domyślnie sekcja "Kategoria"
  (wzorzec identyczny jak "Rozlicz jako"/"Zapłacono"), NIEZALEŻNA od
  "Rozlicz jako" (ten decyduje kubeł Stałe/Zmienne/Jedzenie/Przelew, to
  pole tylko etykietuje W RAMACH Zmiennych).
- **`VariableBreakdownCard.tsx`** — sekcja "Inne kategorie", pod "Higiena
  i chemia".

### Ostrzeżenie o duplikacie przy ręcznym dodaniu wydatku (2026-11-11)

User, ze zrzutem Transakcji z dwoma wierszami "Lidl −48.84 zł" tego samego
dnia: "jak dodałem z opóźnieniem paragon to mi nie złapało że to ta sama
suma pieniążków i dzień, i przez to mi się zdublowało". Jeden wpis już był
w historii (np. złapany powiadomieniem z banku), drugi powstał gdy user
ręcznie wkleił ten sam paragon PÓŹNIEJ — zero sprawdzenia przy zapisie.

- **`utils/duplicateExpense.ts`'s `findPossibleDuplicate`** — ODWROTNY
  kierunek niż `bankNotification.ts`'s `findMatchingExpense` (ta dopasowuje
  PRZYCHODZĄCE powiadomienie do wydatku i świadomie POMIJA `bankMatched`,
  bo szuka czegoś do podpięcia). Tu user ręcznie zapisuje NOWY wydatek,
  więc sprawdzamy WSZYSTKIE istniejące (`bankMatched` czy nie) z tą samą
  kwotą/dniem — reużywa `amountMatches`/`sameLocalDay` z
  `bankNotification.ts`, zero duplikacji logiki dopasowania.
- **`AddExpenseModal.tsx`** — pierwszy tap "Zapisz" na NOWYM wydatku (nie
  edycji) tylko WYKRYWA i blokuje zapis, pokazując baner (ten sam wzorzec
  co ProductsModal.tsx's "Możliwe duplikaty"): "Popraw" / "Zapisz mimo to"
  (drugi tap tej samej `handleSave`, `dup.id === duplicateOf?.id` już
  potwierdzony → realny zapis).

**PRACA** [PE] — ZBUDOWANA (2026-11-09), patrz `## PRACA [PE]` niżej, po pełny
## PROGNOZA AUTA (2026-12-30)
User: „grudzień × 12 to za mała próbka, oleje i filtry raz do roku, więcej liczyć paliwo, z poprawką na zimę”. Wszystko w `utils/vehicleMatch.ts`:
- `oddSegments` / `trustedSegments`: odcinki poza 2–30 l/100 albo (od 3) 1,8× inne niż typowy nie wchodzą do spalania; para „niezaznaczona dolewka
  + pełne” zostaje, bo razem jest prawdziwa. Auto na dwa paliwa: odpada tylko wynik ponad 30.
  Na osi czasu „poza średnią”, powód w „Jak to liczę”. `consumptionWhy` liczy ze wszystkich.
- Pytanie w formularzu (2026-12-31): `fillDoubt` mówi, które tankowanie nie było do pełna: za dużo na 100 km = POPRZEDNIE, za mało = to.
  `FuelSheet` pyta przed zapisem, „Nie, dolewka” oznacza właściwy wpis. Pojemności baku nie zbieramy: nie mówi, ile było w środku.
- `vehicleYearForecast`: km z licznika w skali roku (od `FORECAST_MIN_DAYS` = 28 dni) × spalanie / `seasonFactor` (`FUEL_SEASON`) × cena litra, plus prace
  z interwałem tyle razy, ile wypada w roku. Bez interwału (akumulator, zakup auta) = nie liczę; bez kwoty = wypisane jako pominięte.
- Kafel miesiąca: „rok ok. X zł” (do 10 zł, `roughYear`); suma ostatnich 12 miesięcy jest w „Skąd te liczby”. Kafel „Cena litra” = ostatnie
  tankowanie, średnia z 3 dalej liczy koszt 100 km.

opis. **POJAZDY** [PE] — ZBUDOWANA (2026-11-09), patrz `## POJAZDY [PE]`

**Układ ekranu (2026-12-13, szkic usera):** chipy pojazdów → karta główna (auto: spalanie + paliwo na 100 km, licznik
w kratkach `OdoDigits` → okno licznika, kontrolki terminów `LampIcon` przy aucie → `DeadlineSheet`, ten miesiąc,
cena litra) → do uzupełnienia → oś czasu → części → wydatki pojazdu → tankowania. Zatankuj / Licznik / Serwis przypięte
w `footer` na dole. Edycja pojazdu w nagłówku (ołówek). Karta „Terminy” tylko dla pojazdów bez widoku auta.
**Kontrolki przy aucie** (`utils/vehicleDeadlines.ts` `vehicleLamps`, UI `components/vehicles/LampSheets.tsx`): świeci, co
wymaga uwagi — termin (przegląd/OC/olej; brak wpisu = szara), praca z interwałem (najnowszy wpis per nazwa: rozrząd,
klocki, płyny…) i część z `partIntervals`; tylko `soon`/`late`. Stuknięcie: termin → `DeadlineSheet`, część → `PartSheet`,
praca → `WorkDueSheet` („Zrobione dziś” = `renewMaintenance` + `logMaintenance`). >4 → „+N” → `LampListSheet`.
Ikona z nazwy (`LampGlyph`: rozrząd = zębatka, filtr, klocki…).
niżej. **SUBSKRYPCJE / "Stałe opłaty"** [PE] — ZBUDOWANA (2026-11-09), patrz
`## SUBSKRYPCJE / "Stałe opłaty" [PE]` niżej.

- **UI/UX kompletnie inny niż w `sapp`** (user, 2026-10-26, ta sama zasada co w Zadaniach)
  — dotyczy WYGLĄDU, nie logiki danych (ta jest portowana 1:1 jak opisano wyżej).
- **Jeden ujednolicony "dodaj"** (user, 2026-10-26) zamiast rozdzielonych w `sapp`
  ścieżek "dodaj wydatek zwykły" / "dodaj przez paragon" — user: w `sapp` denerwowało
  go że zwykły (ręczny) wydatek nie dawał pola "sklep" (to było tylko przy paragonie),
  i że nazwę złapaną z powiadomienia banku (np. "Zapłacono blikiem dla X firmy") nie
  dało się ręcznie przeredagować na coś schludniejszego. Nowy model: JEDNO miejsce,
  które obsługuje: (a) parser tekstu z paragonu (share-intent), (b) ręczne tworzenie
  "custom paragonu" z tymi samymi polami co parsowany (w tym sklep), (c) dodawanie
  przychodu — i wszędzie pełna edytowalność wyświetlanej nazwy, także tej złapanej
  automatycznie z powiadomienia. **Rozwiązane (2026-10-31): FAB**, dokładnie jak
  rekomendowano w "Kolizja lewy dolny róg" (`NEXT_STEPS.md`) — ten sam wzorzec już
  sprawdzony w Zadaniach.

## PRACA [PE]

**Poprawki zmian (2026-12-17):** `Employer.shiftEdits` (id eventu → `{ off }` / `{ hours }`). Jedno źródło: `editedShiftHours` (utils/workEvents.ts) i `shiftsForEmployerInMonth` (pomija `off`, `withOff` dla listy). Używane w stawce (`computeWorkRate`), wypłatach (`computePayMonths`), postępie miesiąca, kolejnych miesiącach, zegarku i Wzorcach. UI: ekran Praca → Kolejne miesiące → stuknij miesiąc → lista zmian → stuknij zmianę (−½ h / +½ h / Nie licz / Jak w kalendarzu). Trwająca zmiana: `workMonthProgress().live` + zielona linia odświeżana co 30 s.
**Dołączanie zmian (2026-12-19, user: „z listopada nie łapie, złapało 5 godzin”):** pod listą miesiąca „Inne wydarzenia z godzinami” (`otherTimedEventsInMonth`, utils/workSummary.ts — wydarzenia z czasem albo zakresem w tytule, które nie pasują do koloru/prefiksu, bez świąt i dubli) z przyciskiem „Licz jako pracę” → `shiftEdits[id] = { on: true }`. `isWorkEvent(ev, { …, shiftEdits })` traktuje `on` jak dopasowanie — WSZYSCY wołający przekazują `shiftEdits` (stawka, wypłaty, historia, lista miesiąca, zegarek, Wzorce, kopia kalendarza na komputer). Pusta lista miesiąca = tych zmian nie ma w kalendarzach, które appka czyta (komunikat mówi które).

**Prefiks z kalendarza (2026-12-20, user: zmiany „BISTRO 12:00-17:00 5H 31 ZŁ/H” u dziewczyny widać w kalendarzu, a Praca nic nie łapie ani nie proponuje):** `utils/workPrefixGuess.ts` — `titleLead(title)` (pierwsze słowo: „BISTRO”, „[JD]”, bez godzin/liczb), `guessWorkPrefixes(events, employers)` (wydarzenia z godzinami w oknie −120…+60 dni, 1–16 h, ≥3×, nie liczone już jako praca żadnego pracodawcy w trybie kalendarza, bez zajętych prefiksów; wyżej te z godzinami w tytule), `caughtShiftsNear`, `workPrefixHint(events, emp, employers)` (tylko tryb kalendarza, nie etat/ukryta/zakończona, w oknie 0 złapanych, bez `Employer.prefixGuessOff`). Ekran Pracy: podpowiedź na karcie głównej → „Licz jako pracę” = `workPrefix` (offerUndo), × = `prefixGuessOff` (offerUndo); Edytuj → krok 2: chipy `+ PREFIKS (N×)`, gdy prefiks nic nie łapie. „Kolejne miesiące”: miesiąc bez złapanych zmian, ale z innymi wydarzeniami z godzinami (`otherTimedEventsInMonth`) jest klikalny („nic nie pasuje · inne z godzinami: N”) — wcześniej wiersz był nieaktywny i „Licz jako pracę” nieosiągalne. Chipy w kartach kroków arkusza = `c.ui.in2` (`chipSheet` = `c.ui.in` na tle arkusza). Stawka z tytułów: `titleRate` („31 ZŁ/H”, „34,50zl/h”, „28 PLN/godz.”, 10–500) i `rateFromShiftTitles(events, emp)` (najczęstsza wśród złapanych zmian w oknie, min. 2×) → przy braku stawki karta proponuje „Ustaw N zł/h” = `rateMode: 'fixed'` + `hourlyRate` (offerUndo).

Port z sapp (2026-11-09, user: "lecimy z zakładką Praca" → "Pełny port z sapp od
razu"). Satelicki ekran `app/work.tsx`, wejście z Finanse's kafelka "Praca"
(`StatTile`, teraz REALNY — stawka zł/h aktywnego pracodawcy, tap→`/work`).

**Pliki**: `src/types/work.ts` (`Employer`/`ConfirmedMonth`), `src/store/
workStore.ts` (`employers[]`+`activeEmployerId`, AsyncStorage-persist),
`src/utils/workEvents.ts` (parsowanie godzin zmiany z tytułu eventu kalendarza,
`isWorkEvent` kolor-LUB-prefiks), `src/utils/paycheck.ts` (`paycheckTargetMonth`
— kolejność: ręczny `Expense.payMonth` → "WYPŁATA ZA <miesiąc>" w notatce →
`Employer.payTiming: 'same'` (wypłata pod koniec miesiąca, za który się pracuje) →
fallback: wypłata z dołu = miesiąc przed datą; przełączane z Praca → stuknij
wypłatę → `components/work/PayMonthSheet.tsx` (cała praca albo tylko ta jedna,
z Cofnij; przy 'same' `etatMonth`/`workMonthProgress` przewidują wypłatę za bieżący miesiąc); `rateMode: 'salary'` (Stała pensja, umowa o pracę z godzinami
z kalendarza) — `workMonth.ts fixedSalary` = mediana ≤3 ostatnich wypłat jako przewidywana
wypłata (też `workMonthsAhead`), niezależnie od godzin; potrącenia: × dwa stuknięcia = usuń (z Cofnij); `isPaycheck` — przychód z tagiem/notatką pasującą do prefiksu), `src/
utils/workSummary.ts` (`computePayMonths`/`payMonthsSummary`/
`computePayMonthsForEmployers`/`shiftsForEmployerInMonth`), `src/utils/
workRate.ts` (`computeWorkRate` — statyczna stawka zł/h, kolejność pierwszeństwa
niżej).

**Architektura celowo PROSTSZA niż sapp**: `Employer[]` + `activeEmployerId` to
JEDYNE źródło prawdy. sapp ma `Employer` jako warstwę NAD osobnym, mirrorowanym
`WorkSettings` — tam ~17 miejsc (dashboard/bank/osiągnięcia) czyta
`workSettings.workPrefix` BEZPOŚREDNIO, bez pojęcia o liście pracodawców, więc
`workService.setActiveEmployer()` musi zwierciadlić pola aktywnego pracodawcy do
tego osobnego store'a. sapp2 nie ma ŻADNEGO takiego dotychczasowego konsumenta
(Praca nie istniała tu wcześniej) — zero potrzeby na mirrorującą otoczkę,
migrację z legacy, czy `syncActiveEmployerFromSettings`.

**Kolejność pierwszeństwa stawki** (`computeWorkRate`, identyczna jak sapp's
`useWorkEarnings.ts`'s `perSecond`, ale zł/h nie zł/s): 1) `rateOverride` (stałe
nadpisanie) → 2) średnia napędzana realnymi wypłatami (Σwypłata ÷ Σgodziny
kalendarza miesiąca za który jest, po jednej na docelowy miesiąc, pomijając
`excludedPayMonths`) → 3) `confirmedMonths` (Σpensja/Σgodziny po
potwierdzonych, nie-wykluczonych) → 4) `hoursOverride` lub godziny poprzedniego
miesiąca z kalendarza → 5) tryb ręczny: `monthlySalary ÷ hoursPerMonth` wprost.

**Świadomie NIE portowane** (nie przeoczenie, pełne uzasadnienie w
`src/types/work.ts`): `WorkShift` (ręczne zmiany/"clock in-out" bez
kalendarza) i sapp's żywy, sekundowy licznik zarobków (`setInterval` 1Hz,
aktywna zmiana TERAZ, powiadomienia początek/koniec zmiany — sapp's własna
historia: ten licznik kiedyś SAM powodował realny lag przez wymuszone
re-rendery co sekundę). `monthRateOverride` (nadpisanie tylko-na-ten-miesiąc,
rzadki edge case) i `fixedVariable.ts`'s `workFixedProgress` (pasek "zarobki
pokrywają stałe wydatki" na dashboardzie, zależny od żywych zarobków) też
pominięte. Dobudowanie jako osobna, świadoma runda, jeśli faktycznie potrzebne.

**UI**: jeden scroll (nie 2 osobne ekrany jak sapp's Ustawienia→Praca +
work/add.tsx + work/history.tsx — ten sam "jeden ujednolicony" wzorzec co
`AddExpenseModal` scaliło sapp's scan.tsx+manual.tsx) — chipy pracodawców (gdy
>1), nazwa+aktywny/ukryty, tryb (`Segmented` Kalendarz/Ręczny)+prefiks/kolor/
pensja/godziny, zwinięte "Nadpisania", statystyki (stawka/godziny tego
miesiąca/suma), historia wypłat z "Potwierdź"/"Wyklucz ze średniej" (`Toggle`)
per miesiąc.

**Zweryfikowane**: tsc czysty, jest 229/229 (44 nowe testy — `workEvents`/
`paycheck`/`workSummary` porty 1:1 sapp's testów, nowy `workRate.test.ts` dla
wszystkich 8 gałęzi kolejności pierwszeństwa). Wizualnie `expo web`+Playwright.
**DO POTWIERDZENIA NA URZĄDZENIU**: cały przepływ z prawdziwym kalendarzem i
prawdziwymi wypłatami z banku — testy mają tylko fixture'y, zero realnych
danych do zweryfikowania parsera tytułów zmian tutaj.

**Etat zamiast stawki godzinowej (2026-12-06)** — user: „formularz chaos, liczy źle; wykrywanie wypłaty, od pierwszej
liczy; nie na godzinę, pełny etat; ile godzin w miesiącu, ile przepracowanych, ile zarobiłem; która wypłata z byłej, a
która z aktualnej pracy”. `Employer.payKind: 'etat'` (nowy pracodawca domyślnie), `paySenders` (nadawcy przelewów =
`senderKey(note/storeName)`), `startDate`/`endDate` (była praca), `etatFraction`. Logika `utils/etat.ts` (testy
`__tests__/etat.test.ts`): `plHolidays` (stałe + Pon. Wielkanocny + Boże Ciało, Wigilia od 2025), `workingDays`,
`normHours`; `isEmployerPaycheck` (nadawca albo stary prefiks, w okresie: od miesiąca startu do końca + 45 dni);
`etatSalary` (nadpisanie `salaryOverride` → mediana ≤3 ostatnich wypłat → umowa); `etatMonth` (wymiar, dni/godziny
do teraz — dziś liczone od 8:00, zarobione = pensja × przepracowane/wymiar, następna wypłata z typowego dnia, `late`);
`detectPaySources` (≥2 miesiące podobnych ±35% wpływów ≥800 zł albo tag 'wypłata', bez przypisanych);
`startFromFirstPay`. Podpięte: `computeWorkRate`/`workMonthProgress` (`earned`, `nextPay.date`) → kafel Finansów i
zegarek; `computePayMonths` (godziny = wymiar). Bank: `bankIngest` — nadawca z `paySenders` = wypłata tej pracy;
`bankCommit` — ręcznie oznaczona wypłata dopisuje nadawcę do pracodawcy. UI `app/work.tsx`: karta „Wykryte wypłaty”
(→ istniejąca praca / + nowa praca od miesiąca pierwszej wypłaty), widok etatu (zarobione w miesiącu, h X/Y + dni
robocze, następna wypłata, rok), lista wypłat „za miesiąc · wpłynęło · nadawca”; edycja etatu: Nazwa, Rodzaj, nadawcy,
pensja netto (puste = z wypłat), wymiar, okres od/do, „Pokazuj w Finansach”. Tryb godzinowy = stary formularz bez zmian.

**Wypłata = szablon, prefiks albo tag (2026-12-07)** — user: „mama mi przelewała, to nie wypłata — wykrywanie po
szablonie, prefiksie lub tagu (tag sam się dodaje po szablonie)”. Zgadywanie po kwotach USUNIĘTE (karta „Wykryte
wypłaty” z ekranu Praca zniknęła). Szablon wypłaty = `Employer.paySenders` (sekcja „Szablon wypłaty · przelew od” w
edycji, oba tryby): propozycje `detectPaySources` tylko z przelewów już oznaczonych (`wypłata` / `incomeCategory:
'pensja'`), albo nazwa wpisana ręcznie. `templateTagPatches` — dodanie szablonu dopisuje `payTagsOf(emp)` (`wypłata` +
prefiks) do wcześniejszych przelewów od nadawcy, usunięcie zdejmuje; nowe z banku dostają tagi w `bankCommit`.

**Potrącenia z wypłaty (2026-12-07)** — user: „LuxMed odejmą od wypłaty, nie będzie osobnej transakcji — żeby się
liczyło”. `Employer.deductions: PayDeduction[]` (`name`, `amount`/mies., `since`/`until` = miesiąc, ZA który wypłata).
`utils/payroll.ts`: `payrollPlan` — przy każdej wypłacie pracy (`employerPaychecks`, jedna na miesiąc) para wpisów z
datą wypłaty: wydatek „X (z wypłaty)” (`fvOverride: 'fixed'`, tag `potrącenie`) + przychód „Wypłata — potrącone na X”
(`incomeCategory: 'pensja'`), oba z `Expense.payroll` → pomijane w `accountBalance` (saldo = konto), w wypłatach i
wykrywaniu (`etat.ts`), w dopasowaniu banku (`bankNotification` findMatchingIncome/Expense). Id deterministyczne
`pd_<prac>_<potr>_<mies>_x|w`; `payrollDiff` (add/update/remove tylko wpisów `payroll`) stosuje
`hooks/usePayrollDeductions.ts` (w `_layout`, subskrypcja expenses+work, idempotentne). UI Praca → Edytuj (etat):
„Potrącenia z wypłaty” (lista, × = koniec: z historią `until`, bez — usuwa; dodawanie od bieżącego miesiąca); karta
etatu: „+ potrącane z pensji … · razem”, wiersze wypłat: „potrącone: …”. `etatMonth.deducted`. Testy
`__tests__/payroll.test.ts`.

**Formularz pracy + stawka tylko z wpływów (2026-12-07)** — user: „formularz okropny, nie wiem co i jak; wypłata z wpływu
z Finansów, godziny z kalendarza albo ręcznie; brutto/netto wywalamy”. Edytuj = 4 kroki z jedną linijką wyjaśnienia:
1 Wypłata (szablony nadawców + Prefiks/tag, status „znalezione N · ostatnia X”), 2 Godziny (Etat / Z kalendarza /
Ręcznie → `payKind`/`workMode`; etat: wymiar, ręcznie: `hoursPerMonth`), 3 Okres od/do, 4 Potrącenia; dalej
„Pokazuj w Finansach”, Usuń tylko bez wypłat. Usunięte z UI: umowa/brutto (`ContractCard`), nadpisania, kolor,
pensja ręczna, ptaszek potwierdzania miesiąca (zostaje oko = wyklucz miesiąc). Logika: wypłata = zawsze
`isEmployerPaycheck` (oba tryby); `computeWorkRate` = Σwypłat ÷ Σgodzin miesięcy, za które były (bez `excludedPayMonths`),
inaczej null; `etatSalary` = mediana ≤3 ostatnich wypłat albo 0. Pola `rateOverride`/`salaryOverride`/`hoursOverride`/
`confirmedMonths`/`monthlySalary`/kontrakt zostają w typach (stare dane), ale nic ich nie czyta.
**Stała stawka (2026-12-19, user: „żeby mógł wpisać stawkę na godzinę albo liczona automatycznie z wypłat”):**
`Employer.rateMode` (`'pay'` domyślnie / `'fixed'`) + `hourlyRate`. `fixedHourlyRate(emp)` (utils/workRate.ts; null dla etatu,
trybu 'pay' i pustej/zerowej stawki) wygrywa w `computeWorkRate` → kafel Finansów, ekran Praca (zarobek na żywo,
przewidywana wypłata, kolejne miesiące), zegarek. Godziny i wypłaty liczone jak zawsze — historia i średnia z wypłat
(„Z wypłat wychodzi X zł/h”) dalej widoczne. UI: Edytuj → „2 · Godziny i stawka” → Z wypłat / Stała zł/h (tylko bez etatu).
Test: `__tests__/fixedRate.test.ts`. Martwe `rateOverride` NIE wraca do życia (stare wartości z sapp). Bank (`bankIngest`) też bez
zgadywania: przychód = wypłata tylko z szablonu nadawcy (`paySenders`) albo prefiksu pracy w treści powiadomienia;
`tx.isSalary` („wynagrodzenie”) i globalna lista `paycheckSenders` już nie oznaczają wypłaty (ręczny przełącznik
w przeglądzie zostaje i uczy szablon).

## POJAZDY [PE]

**Terminy, tankowanie z Dashboardu, bez dubli (2026-11-29, user: „do kiedy przegląd (kiedy robiony i do kiedy),
OC z przypomnieniami, wymiany oleju; auto na środku, dookoła najważniejsze info; przycisk tankowania na kaflu;
żeby się nie dublowało z powiadomieniami, podpisywało pod tag auta, przy kilku autach zmiana pojazdu w formularzu”)**:
- Model: `VehicleMaintenance` ma `kind` (`przeglad` | `oc` | `olej`), `dueDate` (jawne „do kiedy”), `odometerKm` +
  `intervalKm` (olej), `cost` + `expenseId`/`linkedExisting`. Stare wpisy bez `kind` rozpoznaje `maintKindOf` po nazwie.
- Logika: `utils/vehicleDeadlines.ts` — `maintenanceDue` (dueDate > interwał; olej: wcześniejszy z km i miesięcy,
  data z km z tempa jazdy `kmPerMonthOf`), `toneOf` (≤30 dni / ≤1000 km = niedługo), `vehicleDeadlines` (3 karty),
  `urgentDeadline` (Dashboard), `renewMaintenance` (OC od dnia po końcu starej polisy, przegląd na ten sam okres,
  olej z licznikiem). Testy: `__tests__/vehicleDeadlines.test.ts`.
- **Układ ekranu (2026-12-29, uproszczenie):** licznik nad autem, auto na całą szerokość, pod nim kontrolki z podpisem (`lampRow`: po terminie i niedługo
  w pełnych wierszach, brak wpisu jako kafelki) i cztery podpisane liczby (`Stat`). Poza autami przegląd/OC/olej są tylko w karcie „Terminy”. Oś czasu
  pokazuje `BOOK_SHORT` ostatnich wpisów, reszta pod „Cała historia”. Serwis dodaje się z dolnego paska; sprzedany pojazd paska nie ma, więc ma przycisk na osi.
- UI (wcześniej): `app/vehicles.tsx` — samochód miał w karcie głównej `CarSpin` z 4 liczbami w rogach + linijka (zł/l, km/mies.,
  ostatnie tankowanie); karta **Terminy** (3 komórki z paskiem) → `components/vehicles/DeadlineSheet.tsx` (nowy wpis
  = odnowienie, „Popraw obecny”; stuknięcie wpisu w historii = poprawka). Presety „Przegląd”/„Olej” w Serwisie otwierają
  to samo okno.
- Przypomnienia: przez Wymiany — `utils/replacements.ts carMaintItems` (termin z `maintenanceDue`) → `carReminderItems`
  (OC/przegląd: 14 i 2 dni przed, tekst „Termin mija…”; olej: 7 dni) → `utils/replaceReminders.ts` (`dueDate`,
  `remindAgainDaysBefore`, `deadline`, `vehicleId`). Powiadomienie serwisu pojazdu otwiera Pojazdy (`route: 'vehicles'`),
  bez przycisku „Wymienione”. Wymiany → „Wymienione” przy aucie = `renewMaintenance`.
- Dashboard: kafel auta — prawa krawędź między spalaniami: okrągły przycisk tankowania → `FuelSheet` w
  `app/(tabs)/index.tsx`; lewa krawędź: **kontrolki** jak na desce (`components/vehicles/CarLamps.tsx`: olejarka,
  klucz = przegląd/warsztat, tarcza z „!” = OC), świecą tylko terminy ≤30 dni (pomarańczowe) / po terminie (czerwone),
  przy 3 siatka 2+1. Zamiast wcześniejszego napisu pod nazwą (user: „wygląda chaotycznie”).
- Połysk lakieru (user: „poziom matowienia / metaliku”): `Vehicle.gloss` 0..1, 4. warstwa auta
  `assets/car/octavia-spec.webp` (białe odblaski z alfą, tryb 4 w `scripts/car-render/index.html`), w `CarSpin`
  opacity = gloss. Wybór: Pojazdy → Edytuj → Połysk (`GlossPicker` w `PaintPicker.tsx`: Mat / Satyna / Metalik + suwak).
- Części z paragonu (2026-12-22, user: „kupiłem oleje i filtry wcześniej — żeby nie naliczyło drugi raz; podpiąć cenę oleju jako jednostkowy produkt z paragonu”): `DeadlineSheet` i `WorkSheet` mają `ReceiptItemsPicker` („Z paragonu — kupione wcześniej”): lista pozycji paragonów z Wydatków (niejedzeniowe, 2 lata, części do auta na górze, `utils/vehicleItems.ts receiptItemCandidates`), wybór sztuk (1 z 2 butelek; pozostałe sztuki liczone ze wszystkich wpisów — `usedUnits`). Wpis dostaje `VehicleMaintenance.items` (`MaintItem`: expenseId, nazwa, cena za sztukę, ile), `cost` = suma pozycji + dopłata; nowy wydatek powstaje tylko z dopłaty (np. robocizna). Pozycje bez kategorii dostają „Części i motoryzacja” (`markPartsItems`), żeby liczyły się do kosztów auta. Olej/filtr z paragonu wpisuje się w puste pola „olej”/„filtr”. Książka serwisowa: linia „z paragonu: …”. Testy `__tests__/vehicleItems.test.ts`.
- Bez dubli: `FuelSheet`/`DeadlineSheet` szukają płatności, która już jest (`vehicleMatch.ts findLinkableExpense`: ta
  sama kwota, ±1 dzień, niepodpięta; tankowanie tylko „wygląda jak paliwo”), pokazują „Ta płatność już jest…” i ją
  uzupełniają (przycisk „to inna” = osobny wydatek). Bank po wpisie łączy się sam (`commitBankTx` → ta sama kwota z
  tego dnia). Świeże tankowania z banku (7 dni) są w formularzu jako skrót „Z banku: … uzupełnij”.
- Wymiana oleju (2026-11-29, user: „customowo, nie tylko co 10/20 tys., jaki filtr, co jeszcze wymieniane — filtry
  kabinowe, powietrza…”): interwał km/miesięcy z gotowych albo własny (pole „inne”), `oil` + `filter` (podpowiadane
  z ostatniej wymiany), `parts[]` — „Wymienione przy okazji” (`OIL_EXTRA_PARTS`, Filtry LPG tylko z LPG, + własne
  z historii; przy nazwie data ostatniej wymiany tej części: `lastPartDate`). Historia pokazuje olej, filtr i części.
- Okno terminu = kapsułki jak data w formularzu wydatku (user: „zbite jak paragony”): `DatePill` (kalendarz),
  `InputPill` („co [15000] km” — wpisujesz), `Hints` (10/15/20/30 tys. tylko pod aktywną kapsułką). Tryb przy otwarciu:
  ZAWSZE „Popraw obecny” (to, co zapisane), gdy wpis istnieje — także po terminie; wtedy linijka „Termin minął… stuknij
  »Nowa …«” (user: przeterminowany olej otwierał się jako pusta „Nowa wymiana” z dzisiejszą datą i przypadkiem
  zapisywał drugi wpis). „Usuń ten wpis” w trybie poprawki (z „Cofnij”). Zmiana „od”/„zrobiony” przesuwa „do” o ten
  sam okres co dotąd (też w poprawce — wcześniej „do” zostawało stare i poprawiony przegląd dalej był po terminie),
  chyba że „do” zmieniono ręcznie w tym oknie.
- Bez dubli wpisów (user: „usuwanie wpisu oleju nie działa” — kilka identycznych wpisów z tego samego dnia, usunięcie
  jednego odsłaniało następny): `dedupeMaintenance` (ten sam rodzaj/nazwa + dzień = jeden, najpełniejszy) przy
  wczytaniu store'a (`persist.merge`), przy danych z chmury (`cloudSync` clean → `cleanVehicles`) i przy poprawce;
  `logMaintenance` z tym samym rodzajem i dniem poprawia istniejący wpis zamiast dodawać drugi.
- Kalendarz (`components/design/PickerHost.tsx`, cała appka): zawsze 6 rzędów (karta nie skacze), strzałki 44 px,
  stuknięcie „miesiąc rok” = widok roku (‹ 2025 ›) i 12 miesięcy; rok w nagłówku, gdy inny niż bieżący.
- **Oś czasu** (2026-12-02, user: „oś czasu pojazdów”): karta „Książka serwisowa” w Pojazdach to teraz oś czasu —
  data po lewej, linia z ikoną wpisu, między wpisami odstęp „N km · N dni” (`utils/serviceBook.ts bookGap`),
  filtr Wszystko / Serwis / Paliwo (`filterBook`; tankowania domyślnie widoczne), przy tankowaniu spalanie
  (`vehicleStats.fills`). Lata z sumami, stuknięcie wpisu = poprawka jak wcześniej.
- **Książka serwisowa** (2026-11-29, user: „wszystko, co robię przy aucie — księga elektroniczna z kafelkami po kolei
  datami”, potem „ogarnij raz a dobrze”): `utils/serviceBook.ts serviceBook` (wpisy serwisu, opcjonalnie tankowania,
  po latach od najnowszych, suma serwisu / paliwa w roku; `maintLines` = szczegóły wpisu). W Pojazdach karta pod
  przyciskami: rok + suma, kafelki (ikona rodzaju, nazwa, data · km, koszt, szczegóły), przełącznik tankowań, „Pokaż
  wszystko” po 10. Stuknięcie: olej / OC / przegląd → `DeadlineSheet`, reszta → `WorkSheet`.
- **Praca przy aucie** (`components/vehicles/WorkSheet.tsx`, przycisk „Serwis” i „Dodaj pracę”): co (gotowe z
  `maintenancePresets(kind, fuelTypes)` + ostatnio wpisane; olej / przegląd przełączają do okna terminu), kiedy, przy
  ilu km, koszt (wydatek z tagiem auta, `expenseCategory: 'części'`, albo podpięcie płatności z banku), warsztat
  (`shop`), opis (`note`), części, przypomnij co N km / mies. (→ Wymiany). Poprawka + „Usuń ten wpis”.
- Licznik przy przeglądzie (user: „licznik — kiedy był zczytywany i ile na nim było”): kapsułka „licznik … km”
  w oknie przeglądu (`odometerKm`), ostrzeżenie, gdy nie pasuje do innych odczytów. Przebieg z KAŻDEGO wpisu serwisu
  liczy się do historii licznika: `utils/vehicleDeadlines.ts odometerReadings` (ręczne + tankowania + serwis) —
  jedno źródło dla `vehicleStats` (przebieg, km/mies.), `currentOdometer` i terminów oleju.
- **Skąd te liczby, układ od 2026-12-30** (user: „nie wiem na co patrzeć”): karta Spalanie (ogólnie, `consumptionQuarter` = bieżący i dwa poprzednie miesiące, ten miesiąc, słupki z `VehicleStats.consumptionMonths`,
  czyli `consumptionByMonth`: odcinek należy do miesiąca zamykającego tankowania), wiersze liczb z opisem po stuknięciu, wydatki (4 i „Pokaż wszystkie”),
  zwinięte odczyty. Stuknięty kafelek otwiera okno z rozwiniętą swoją pozycją (`InfoKey`, prop `focus`). Nowa liczba = wpis w `rows`.
- **Praca, karta główna od 2026-12-30**: jedna duża kwota (`hero.main`) i godziny; liczby drugiego planu to tablica `facts` w karcie pod spodem.
- **Skąd te liczby** (2026-11-29, user: „+2857 km w miesiącu, a dopiero podjechałem pod blok — po kliknięciu info,
  skąd to”): `components/vehicles/VehicleInfoSheet.tsx` — stuknięcie liczby w karcie auta (rogi / kafelki / „skąd te
  liczby?”): przebieg (najwyższy odczyt + źródło), km w tym miesiącu (`vehicleMatch.ts kmThisMonthInfo`: odczyt bazowy
  ≤45 dni przed 1. dniem, inaczej tylko odczyty z miesiąca albo brak — wcześniej przerwa sprzed pół roku liczyła się
  jako „ten miesiąc”), średnio km/mies. (cała wpisana historia), spalanie, wydatki miesiąca (podarowane przekreślone),
  wszystkie odczyty licznika ze źródłem (`odometerReadings` → `source`/`label`; ręczny odczyt do usunięcia).
- **Moje od** (2026-11-29): `Vehicle.ownedSince` + `ownedKm` (Pojazdy → Edytuj → „Moje od”). Przebieg przy zakupie
  jest odczytem licznika (`odometerReadings` source 'buy'); `ownReadings` = odczyty od zakupu → `vehicleStats`
  (km/mies., km w miesiącu), `kmPerMonthOf` (termin oleju z km), `costPerKm`. Książka: wpisy sprzed zakupu
  `beforeOwned` („przed zakupem · poprzedni właściciel”, poza sumami roku). Okno „Skąd te liczby” o tym mówi.
- **Części** (2026-11-29, user: „filtr kabinowy co rok, klocki co 30 tys. km”): `Vehicle.partIntervals[nazwa]`
  = `{ months?, km? }` (co pierwsze). `partStatuses(v)` (`utils/vehicleDeadlines.ts`) zbiera części z `parts` wpisów
  (bez „Filtr oleju” — ten idzie z olejem), ostatnią wymianę i termin; `partText` = opis. Karta „Części” w Pojazdach
  (pod Terminami) → `components/vehicles/PartSheet.tsx` (interwał z „typowo” z `PART_INTERVAL_DEFAULTS`, „Wymienione
  dziś” = wpis „Wymiana: X” w książce, „Bez przypomnienia”, „+ Część” = nowa część z datą ostatniej wymiany).
  Przypomnienia: `carMaintItems` dodaje pozycje `part` (id `car_<vid>_part_<slug>`) → lista Wymiany + powiadomienia;
  „Wymienione” w Wymianach dodaje wpis z tą częścią.
- **Kto zapłacił** (2026-11-29, user: „akumulator płacił wcześniejszy właściciel — dodać osobę albo podarowane, i móc
  usuwać”): `Expense.payer` = 'me' | 'partner' | 'gift' | id osoby (`store/peopleStore.ts`, sync w dokumencie `prefs`).
  `utils/payer.ts` (`BUILTIN_PAYERS`, `payerLabel`, `isOthersMoney`). Wybór: `components/finances/PayerPicker.tsx`
  (formularz wydatku → „Kto płacił”, WorkSheet i DeadlineSheet przy koszcie; × usuwa osobę z „Cofnij”, „+ osoba”).
  Podarowane / inna osoba: zostaje w historii i książce serwisowej („zapłacił: …”), ale NIE liczy się do wydatków
  (`fvSplitOf`, `nonFoodByCategory`, `txFilter.summarize`), kosztów auta (`summarizeVehicle`, `vehicleYearSummary`,
  `costPerKm`), sum roku w książce ani salda (`affectsBalance` — tylko 'me').
  Pod sprzedaż (2026-12-11): nic na sztywno — wbudowane tylko „Ja” i „Podarowane”; `Person.shared` = wspólny budżet
  (wydatki tak, saldo nie). `payer.ts` trzyma kopię wspólnych id (`setSharedPayers`, subskrypcja w peopleStore), więc
  `isOthersMoney` zostaje czystą funkcją. Migracja peopleStore v1→v2 zamienia dawną wbudowaną „Olesię” w osobę
  {id 'partner', shared} (tylko istniejące instalacje); sync `prefs` nie gubi 'partner', póki wydatki go używają;
  import z sapp dopisuje ją z nazwą ze starej appki. Zarządzanie: Ustawienia → Finanse → „Osoby (kto płacił)”
  (`components/settings/PeopleSheet.tsx`: dodaj, zmień nazwę, przełącznik „wspólny”, usuń → wydatki wracają na „Ja” z Cofnij).
- Kapsułki wspólne dla obu okien: `components/vehicles/Pills.tsx` (`DatePill`, `InputPill`, `Hints`, `PartsPicker`,
  `LinkRow`).
- Każdy wydatek z tankowania/serwisu dostaje tag pojazdu i `vehicleId` (drugie auto nie wpada głównemu przez
  „wygląda jak paliwo”). Koszt serwisu: OC = tag `ubezpieczenie`, reszta `expenseCategory: 'części'`. Usunięcie wpisu
  kasuje tylko wydatek, który ten wpis sam utworzył. `FuelSheet`: stuknięcie nazwy = wybór pojazdu (≥2 z paliwem).

Port z sapp, ULEPSZONY (2026-11-09, user: "zależy mi na monitoringu jak w sapp
tylko lepszym"). Satelicki ekran `app/vehicles.tsx`, wejście z Finanse's
"Jedzenie · kategorie" tile (link "Pojazdy" obok już istniejącego "Produkty").

**Pliki**: `src/types/vehicles.ts` (`Vehicle`/`FuelLog`/`OdometerReading`/
`VehicleMaintenance`), `src/store/vehiclesStore.ts` (`vehicles[]`,
AsyncStorage-persist), `src/utils/vehicleMatch.ts` (dopasowanie wydatek↔pojazd
+ statystyki, port z sapp), `src/services/vehicleFuelLog.ts` (tworzy
powiązany, otagowany `Expense` przy każdym "Zatankuj").

**Dopasowanie wydatku do pojazdu** (`expenseMatchesVehicle`, bez
`Expense.vehicleId` jak sapp — sapp2 nie dotyka schematu `Expense`, WYŁĄCZNIE
przez `Expense.tags`/prefiks `#tag`/`[T]` w notatce, już w pełni obsługiwane
przez istniejące pole Tagi w `AddExpenseModal`): tag pojazdu na wydatku, LUB
(tylko dla wyznaczonego `isMainCar`) wydatek "wygląda jak paliwo"
(`looksLikeFuel` — tag/sklep/notatka).

**ULEPSZENIE względem sapp (nie tylko port)**: sapp trzyma `OdometerReading`
({date,km}) ZUPEŁNIE osobno od wydatków na paliwo — nie wie ile litrów wlano
przy którym przebiegu. Nowy `FuelLog` zapisuje przebieg+typ paliwa+litry+
kwotę RAZEM, jednym "Zatankuj" (`services/vehicleFuelLog.ts`'s
`logFuelFillUp`) — tworzy prawdziwy `Expense` otagowany tagiem pojazdu (+
"paliwo"), więc wpada w ISTNIEJĄCE agregaty Finansów (saldo, Stałe/Zmienne,
Ostatnie transakcje) za darmo. Odblokowuje FUNKCJE NIEMOŻLIWE W SAPP:
`avgFuelConsumption` (L/100km między kolejnymi tankowaniami TEGO SAMEGO typu
paliwa — istotne dla pojazdów dwupaliwowych, np. LPG+benzyna) i
`currentOdometer` (max km z `fuelLog`+samodzielnego `odometerLog` razem).

**"Kreator pojazdu"**: progresywne ujawnianie pól w JEDNYM formularzu wg
`kind` (ten sam wzorzec co `AddExpenseModal`), nie osobny wielostronicowy
wizard — sekcje "Co pije" (`FuelType[]`, wielokrotny wybór) i "Główny
samochód" renderują się TYLKO dla `vehicleHasFuel(kind)` (car/motorcycle/
scooter), znikają całkiem dla roweru/innego. Tag auto-sugerowany ze
slugified nazwy (`#rower`-styl), edytowalny.

**Port z sapp bez zmian** (`src/utils/vehicleMatch.ts`): `summarizeVehicle`
(total/paliwo/inne/ten-miesiąc), `vehicleYearSummary` (12 mies. vs poprzednie
12 mies., % zmiany), `costPerKm` (pierwszy/ostatni odczyt z `ownReadings` —
licznik, tankowania, wpisy serwisu; od 2026-12-03 okno startuje od pierwszego
śledzonego wydatku auta i musi mieć ≥ `COST_MIN_KM` = 1000 km, inaczej null —
krótkie okno + jedna naprawa dawało "26 tys. zł / 100 km"; róg auta na ekranie
Pojazdy pokazuje `fuelPer100km` = paliwo, "wszystko" jest w kafelku i w "Skąd te liczby"), `fuelSegments`/`avgFuelConsumption` (2026-12-12: dopiero od `CONS_MIN_KM`=150 km odcinków i w zakresie 2–30 l/100, inaczej null + `consumptionWhy` w „Skąd te liczby”; od 2026-12-03 spalanie "od pełnego do pełnego":
`FuelLog.partial` = dolewka, jej litry doliczane do najbliższego tankowania do pełna; brak
pola = do pełna; formularz FuelSheet ma pille Do pełna/Dolewka; poprawka zapisanego = ten sam arkusz z `entry`,
`updateFuelLogEntry` w services/vehicleFuelLog.ts), `maintenanceDueMonths`/
`maintenanceDueLabel`/`maintenancePresets` (kind-aware: rower → "Smarowanie
łańcucha", auto → "Klocki hamulcowe"/"Przegląd techniczny").

**Świadomie NIE portowane**: `Expense.vehicleId` (ręczne, wyłączne
przypisanie — tag wystarcza, zero nowego UI), `tireSeason` (przypomnienie o
sezonowej wymianie opon — mniejsza, osobna funkcja, do dobudowania później).

**Zweryfikowane**: tsc czysty, jest 266/266 (37 nowych testów
`vehicleMatch.test.ts` — porty 1:1 sapp's testów + nowe dla
`currentOdometer`/`avgFuelConsumption`). Wizualnie `expo web`+Playwright, w
tym pełny przepływ "Zatankuj" end-to-end (formularz→zapis→Statystyki się
realnie zaktualizowały→wpis w historii z usuwaniem). **DO POTWIERDZENIA NA
URZĄDZENIU**: realny wygląd/dotyk na telefonie.

**Kafel "Praca" w Finansach** (2026-11-11): `src/utils/workMonth.ts`'s
`workMonthProgress(emp, events, expenses, now)` → `{ rate, hoursDone,
hoursPlanned, nextPay: {month, amount} }`. Godziny = zmiany TEGO miesiąca z
kalendarza (minione w całości, trwająca częściowo) z ilu zaplanowanych.
`nextPay` = najbliższa NIEZAKSIĘGOWANA wypłata: za poprzedni miesiąc, gdy jego
wypłaty jeszcze nie ma w historii (i jakiekolwiek wypłaty są księgowane), inaczej
prognoza za bieżący (zaplanowane godziny × stawka). Stawka zawsze z
`computeWorkRate` — jedna definicja. Tryb ręczny: godziny null, wypłata = pensja.
Ekran Praca (2026-12-15, tryb kalendarza): `workMonthsAhead(emp, events, rate)` → karta „Kolejne miesiące”
(bieżący + 2 następne: godziny, liczba zmian, ≈ godziny × stawka; pusty = „jeszcze nic w kalendarzu”);
„Najbliższe zmiany” do 10 z „Pokaż więcej” (Google Calendar pobierany rok do przodu).

**Szablony sklepów** (2026-11-11, user: "klikam utwórz szablon i pisze szablon
utworzony. Nawet nic nie wypełniłem"): "szablon" = sklep na automacie w
`merchantMemory` (kolejna płatność z tym storeKey księguje się sama z jego
tagami). Tworzenie/edycja/usuwanie ZAWSZE przez
`src/components/finances/MerchantTemplateSheet.tsx` (wyjaśnienie + tagi z
podpowiedziami z własnych wydatków) — używany w `app/bank-history.tsx` (karta
"Szablony sklepów" z listą + przycisk przy pozycji) i `app/bank-review.tsx`.
Nie wracać do cichego jednego tapu.

**Paragon ↔ płatność z banku — bez dubli** (2026-11-12): dwa kierunki, jedna
zasada "ta sama kwota + ten sam dzień (+ sklep) = ten sam zakup".
- Paragon PO powiadomieniu: `AddExpenseModal.handleSave` → `findReceiptTarget`
  (utils/duplicateExpense.ts); `isConfidentReceiptMatch` (wpis z banku, bez
  paragonu, ten sam sklep) → `mergeReceiptInto` po cichu (pozycje/sklep/tagi z
  paragonu, DATA z godziną z banku zostaje); niepewne → baner "Połącz"/"Zapisz
  osobno".
- Paragon PRZED powiadomieniem: `bankNotification.ts`'s `findExpenseForBankTx`
  — JEDNA funkcja dla `commitBankTx` i podglądu w bank-review ("Już jest w
  wydatkach… — Połącz"). `amountMatches` liczy też pełną sumę pozycji paragonu
  (z wykluczonymi), bo to realnie zapłacona kwota.
- Zasady po przeglądzie 2026-12-26 (`__tests__/bankReview2026.test.ts`): data bez daty w treści = chwila przyjścia
  powiadomienia (`bankAt`), nie otwarcia appki; dwa powiadomienia o tym samym = ta sama kwota w ≤5 min, inaczej to
  drugi zakup; wpis gotówkowy nie pochłania płatności kartą; odrzucone płatności i czaty (`isNotDone`, `isChatApp`)
  pomijane; plik z nasłuchu kasowany dopiero po odczycie (`bank_notifications.taken.json`).

**Pojazdy — przebudowa "dane, nie konfiguracja"** (2026-11-12, CLAUDE.md zasada
10): `app/vehicles.tsx` = karta z liczbami (`vehicleMatch.ts`'s `vehicleStats`:
przebieg, km w mies., km/mies., spalanie l/100 głównego paliwa, zł/l z 3
ostatnich, zł/100 km, ten miesiąc + 12 mies.), "Tankowania do uzupełnienia"
(`unlinkedFuelExpenses` — wydatki na paliwo bez FuelLog, np. Orlen z banku),
akcje Zatankuj/Licznik/Serwis (sheety); tankowania z odcinkowym spalaniem są na osi
czasu (stuknięcie = poprawka albo usunięcie). Konfiguracja (nazwa/kolor/rodzaj/paliwo/tag/główny/usuń) → sheet
"Edytuj". Formularz tankowania = `src/components/vehicles/FuelSheet.tsx`, też w
`AddExpenseModal` (edycja wydatku paliwowego → "uzupełnij litry i przebieg").
Podpięcie do istniejącego wydatku: `logFuelForExistingExpense` (FuelLog
`linkedExisting:true` — usunięcie tankowania NIE kasuje wydatku z banku).

**Pogoda** (2026-11-13, Dashboard — ZAMIAST snu, sen jest w Daily): Open-Meteo
bez klucza. `utils/weather.ts` (czyste: parseWeather, weatherCodeInfo PL+ikona,
aqiInfo EAQI, rainSummary, weatherTip; testy na fixture `__tests__/fixtures/
openmeteo-*.json`), `services/weather.ts` (fetchWeather prognoza+powietrze,
searchCity geokodowanie), `store/weatherStore.ts` (lokalizacja gps|city + cache),
`hooks/useWeather.ts` (odświeżanie >30 min / powrót z tła; GPS przez expo-location,
uprawnienie ACCESS_COARSE_LOCATION w app.json), `components/weather/
WeatherSheet.tsx` (teraz, 24 h, 7 dni, powietrze z normami WHO, zmiana lokalizacji).

**Daily** (2026-11-13): Sen (kompaktowo, `utils/sleepStats.ts`, szczegóły w
`components/health/SleepSheet.tsx` + `Hypnogram.tsx`), Plan dnia (`utils/dayPlan.ts`:
wydarzenia z wybranych tagów `[UR]`/`[JD]` + zadania z `scheduledDate`/deadline na
dzień, skrót jutra; tagi w `store/dayPlanStore.ts`, wybór w `components/daily/
DayPlanTagsSheet.tsx`), Kroki (`components/health/BodySheet.tsx`: waga ręczna w
`healthStore.manualWeights`, tętno, woda), Humor (kropki 7 dni). Health Connect:
`healthStore.history` (30 dni), `useHealthSync` dociąga 29 dni wstecz (sen z fazami: 6); test
wszystkich typów: `app/health-debug.tsx` (Ustawienia → Połączenia).
**Sen — okno** (przebudowa 2026-12-02, user: „rozbudować jak najbardziej okno snu”): `components/health/
SleepSheet.tsx` — wybrana noc (czas, od–do, ± vs średnia, pierścień % celu, sen właściwy/wydajność/wybudzenia, cel
snu 7–9 h → `profileStore.sleepGoalMin`), noce 7/30 jako słupki z fazami (stuknij/przeciągnij), „Pory snu” (od
zaśnięcia do pobudki na osi 18:00→14:00, te same kolumny), hipnogram i fazy WYBRANEJ nocy, kapsułki zakresu
(średnio, zasypiasz ok. ± regularność, wstajesz ok., noce z celem, brakuje do celu, najdłuższa). Liczby:
`utils/sleepStats.ts sleepNights/sleepRangeStats` (`__tests__/sleepRange.test.ts`). Wspólne z krokami i wagą:
`components/health/chartKit.tsx` (`useScrub` — przeciąganie po słupkach, `GoalRing`).
**Waga — okno** (2026-12-02, user: „wagę jak klikam — 30 dni i BMI; w profilu dane pod BMI”): w „Kroki i ciało”
karta Waga (ostatni pomiar, zmiana 30 dni, BMI, cel, mini-linia) → `components/health/WeightSheet.tsx` (otwierane
z Daily po zamknięciu BodySheet). Pomiary = ręczne (`manualWeights`) + Health Connect z datą pomiaru
(`HealthDaySnapshot.weightDate`; ręczny wygrywa w tym samym dniu) — `utils/weightStats.ts` (weightSeries,
weightRange z trendem kg/tydz., healthyRange BMI 18,5–24,9, restingKcal Mifflin–St Jeor; testy
`__tests__/weightStats.test.ts`). Wykres 30/90/365 dni (przeciąganie = najbliższy pomiar), pas zdrowej wagi, linia
celu (`profileStore.targetWeightKg`, do zmiany w oknie), BMI ze skalą, wpis + ostatnie z usuwaniem.
Wpis wagi (2026-12-25) = przycisk „Wpisz wagę” w stopce, rozwija `PadField` + `NumPad`; zmiana ponad 10% = pytanie „na pewno?”. Profil
(`components/profile/ProfileSheet.tsx`): płeć, wzrost, „waga teraz” (= dzisiejszy pomiar), waga docelowa, podgląd
BMI / zdrowej wagi / kcal. `profileStore`: `cleanProfile` + `PROFILE_DEFAULTS`, sync całego profilu w `prefs`.
**Kroki — okno** (2026-11-29, user: „ładniej, lepsze wykresy, klikalne”): `components/health/StepsPanel.tsx` na
górze BodySheet. Wybrany dzień (liczba, pierścień % celu, ≈ km z wzrostu, ≈ min marszu, cel do zmiany — presety
6/8/10/12 tys. albo własny → `profileStore.stepsGoal`, sync w `prefs`), wykres 7 / 30 dni (stuknij albo przeciągnij —
responder na rzędzie, dzieci `pointerEvents="none"`, `haptic.tick` przy zmianie dnia; linia celu, zielone = cel),
godziny wybranego dnia (`HealthDaySnapshot.stepsHourly`, liczone w `utils/stepsStats.ts stepsHourlyOf` z rekordów
jednego źródła, TYLKO krótszych niż 2 h — rekord „cały dzień” dawał równe słupki o każdej godzinie, 2026-11-30;
brak drobnych rekordów = `[]` + komunikat; `stepsHourlyV` ≠ `STEPS_HOURLY_V` = czytaj dzień ponownie; też przeciąganie), kapsułki średnio / najlepszy (stuknij = pokaż) / dni z celem / seria. Kafel w
Daily: „N% celu”, zielone słupki = cel. `healthConnectService.read` czyta kolejne strony (>1000 rekordów/dzień).

**Synchronizacja między urządzeniami** (2026-11-13, user: telefon + komputer;
"synchronizacja danych, wydatków i w ogóle, żeby był podgląd"): local-first —
Bateria (2026-12-11): schowanie appki → `pauseCloudSync()` (wypchnij czekające zmiany, zatrzymaj nasłuch, `disableNetwork` Firestore — long polling odpytywał serwer non stop: 9 h w tle, 1 h 55 min CPU); powrót → `startCloudSync` (`enableNetwork`). UWAGA: zegary JS (`setTimeout`/`setInterval`) na Androidzie w tle STOJĄ — nic „po N sekundach” się tam nie wykona, decyzje w tle robić od razu w obsłudze AppState. Odczyty baterii w `useDeviceBatteries` tylko gdy appka aktywna. W tle chmury NIE ma (2026-12-12): krok „chmura” w `backgroundRefresh` usunięty — czekał `setTimeout`, który w tle stał, więc sieć Firestore zostawała włączona minutami (rejestr: zadanie 6–8 min, ~80 tys. pakietów/dobę). Zmiany z tła idą po otwarciu appki. Wypchnięcie przed wyłączeniem sieci (2026-12-15): `pauseCloudSync` jest async — czeka na zatwierdzenie zapisów (`flushNow` zwraca obietnicę, limit 8 s) i dopiero potem `disableNetwork`; wcześniej sieć gasła w tej samej chwili, zapis czekał w kolejce do ponownego otwarcia i web nie widział odhaczeń sprzed schowania. Schowanie w ciągu 2,5 s od startu (sync jeszcze nie ruszył) → `pushPendingNow` (`pushOnly` w `CollectionSync`/`DocSync`: tylko diff lokalny → serwer, bez nasłuchu). Edytory z debounce (np. `CarLookEditor`) zapisują szkic przy każdej zmianie AppState. Ustawienia → **Synchronizacja** (2026-12-16): `useSyncStatus` ma też `pushAt`/`pullAt` (AsyncStorage `sync-times-v1`), `pending` (rozmiar kolejki per kolekcja) i `busy`; opis liczy `utils/syncInfo.ts`; „Synchronizuj teraz” = `syncNow(uid)` (wypchnij albo uruchom od nowa po błędzie). Sekcja Ustawień „Notatki i rysik” pojawia się dopiero po wykryciu rysika (`penStore.stylusSeen`).
Moduły (2026-12-12, pod sprzedaż): `store/modulesStore.ts` (`useModule`, `moduleOn`; domyślnie wszystko włączone,
klucz `modules-v1`). Pojazdy: kafel auta na Dashboardzie (odliczanie zajmuje rząd) + przycisk auta w Finansach.
Praca: kafel Praca w Finansach (opłata na cały rząd). Zegarek i zdrowie: pasek zegarka w bateriach, Kroki w Daily,
Health Connect w Ustawieniach, krok „zegarek” w tle. Czas z telefonem: rząd na Dashboardzie, odczyty (`refreshScreenTime`),
dostęp w Ustawieniach. Humor: kafel w Daily, przypomnienia (`syncMoodReminders` kasuje), wpis w Powiadomieniach.
Ustawienia → Ekrany i moduły (przełączniki `mod-<klucz>`); puste sekcje Ustawień znikają. NOWY moduł = klucz w MODULES +
wszystkie miejsca wyżej (zasada „bez dead-endów”).
Pensja przed pierwszą wypłatą (2026-12-31): `Employer.startSalary` → `etatSalary` źródło `umowa`, tylko gdy praca nie ma żadnego wpływu (etat i `rateMode: 'salary'`).
Uszkodzone wpisy (2026-12-31): `utils/repairEntries.ts` — `SHAPES` (wymagane pola i wartości zastępcze), `repairOnLoad` w `merge` magazynów z listami,
`repairList` jako `clean` w `listBinding` (cloudSync). Nigdy nie wyrzuca wpisu z id (dla synchronizacji byłoby to usunięcie), nie rusza nieznanych wartości
z nowszej wersji, zdrowa lista = ta sama referencja. NOWE wymagane pole w typie wpisu = dopisz je do `SHAPES`.
Pierwsze uruchomienie (2026-12-12, pod sprzedaż): `app/onboarding.tsx` — imię (profileStore) → moduły → uprawnienia (powiadomienia, bank, Health Connect, czas z telefonem; tylko Android, tylko włączone moduły) → gotowe. `store/onboardingStore.ts` (`onboarding-v1`, `done`). Bramka `useAuthGate` w `app/_layout.tsx` po zalogowaniu czeka na odczyt onboarding/expenses/profile z dysku; istniejąca instalacja (są wydatki lub imię) dostaje `done` bez przewodnika, nowa idzie na `/onboarding`. Nowe uprawnienie/moduł z pytaniem na start → `PERMS` w onboarding.tsx. „✓” przy powiadomieniach i dokładnych alarmach = prawdziwy stan (`notifyStatus`, też po powrocie z ustawień, 2026-12-20); bank i czas z telefonu nie mają odczytu zgody w JS (optymistyczne „✓”).
Moduły i puste kafle (2026-12-31, user: „bez samochodu, bez zegarka, żeby nie było pusto”): doszły `body` (wydzielone z `mood`; `withBody` =
kto miał wyłączony Humor, nie dostaje ludzika), `facts` i `insights`. Wyłączony moduł nie wchodzi też do Wzorców (`useInsights`). Kafel bez danych
znika sam: Start — auto (`d.car`), odliczanie (`d.countdown`; bez auta `CountdownWide`), wzorce (`insight.empty`), czas z telefonem
(`screen.never`); Daily — Sen i Kroki bez danych z 30 dni (`hasLately`), Miesiąc bez wydatków; Finanse — Wydatki bez żadnego wpisu.
Dojście do schowanych: Przewodnik (`app/guide.tsx`, `guide/places.ts`), szczegóły wydarzenia → odliczanie, `/?countdown=1`.
Układ ekranów: `LAYOUTS` w `utils/dashboardLayout.ts` (Start, Daily, Finanse; `fixed` = tylko przesuwanie), `dashboardLayoutStore`
(`daily`/`fin` obok starych `order`/`hidden`, sync `ui`: `dailyLayout`/`finLayout`), arkusz `DashboardLayoutSheet`. Daily składa rzędy
`dailyBlocks` (Miesiąc i dzień obok wysokiego Ciała tylko, gdy stoją przy sobie). Nowy rząd = wpis w `LAYOUTS` + funkcja w `rows`/`block`.
Powiadomienie „Jak się spało?” otwiera formularz humoru (sen jest w nim), nie Ciało.
Tryb deweloperski (2026-12-12): `modulesStore.dev` (`setDev`). Włącza 7× stuknięcie w „Wersja” (handler `info-version`, wiersz `value` z `tappable`), wyłącza przełącznik `dev-mode` w Diagnostyce; istniejąca instalacja dostaje go w bramce przy pominięciu przewodnika. Za nim w `buildSections(…, dev)`: import-sapp, notify-test, health-diag, testy Diagnostyki. Nowy ekran testowy → też za `dev`.
Układ Ustawień (2026-12-12, user: „ustawienia dashboardu w dwóch miejscach się gryzą”) — każda rzecz w jednym miejscu, wg celu: Profil i konto · Ekrany i moduły (moduły, Układ Dashboardu, Wyróżnione tagi, Animacje kafli) · Połączenia (zegarek, czas z telefonem) · Finanse (kategorie, osoby, bank) · Powiadomienia · Widgety · Wibracje i bateria (wibracje, odświeżanie w tle, rejestr pracy w tle) · Notatki i rysik (po wykryciu rysika) · Dane · Aplikacja (aktualizacje, wersja) · Diagnostyka. Układ Dashboardu zna moduły: rząd wyłączonego modułu jest wygaszony z podpowiedzią, nazwy bez wyłączonych części. Nowe ustawienie → do sekcji wg tego, CO zmienia, nie skąd przyszło.
Typ nadwozia (2026-12-12): `Vehicle.body` (`CarBody`, lista + autorzy modeli `CAR_BODIES` w types/vehicles.ts; brak = 'octavia' „Klasyk”, nowe auto = 'hatchback' w `addVehicle`). `CarSpin` bierze `look.body` → arkusze `assets/car/<typ>-*`: rest/mask/shade/spec + `wheel-{silver,graphite,black}` + `light-{front,rear,left,right}` (ta sama logika mocy świateł/migaczy co Klasyk; wzór felgi kołpak/alu tylko Klasyk). Edytor wyglądu: `components/vehicles/CarLookEditor.tsx` (podgląd → nadwozie → lakier → połysk → felgi: kolor jako kółka + wzór tylko Klasyk → światła: segmenty + migacze ◀ ⚠ ▶, ponowne stuknięcie wyłącza); `BodyPicker` = karty z `CarThumb`, szerokość 2,6 karty na ekran (widać, że lista przewija się w bok). Jednoślady (2026-12-13): `CAR_BODIES[].kind` + `bodiesFor(kind)` / `bodyOf(v)` (zapisana bryła, jeśli pasuje do rodzaju; auto bez wyboru = Klasyk, reszta = pierwsza); warstwy felg/świateł opcjonalne (`bodyHas` w CarSpin → edytor pokazuje tylko dostępne opcje); kafel auta na Dashboardzie bierze jednoślad, gdy nie ma auta (bez przycisku tankowania dla roweru). Lakier z wpieczonej tekstury: `key` w bodies.json (maska po odcieniu). Domyślny kolor felg: `rimColorOf` (Klasyk srebrne, bryły grafit); warianty przyciemnione w wheels.py. Render: scripts/car-render/body.html (tryby 5 felgi, 6 światła) + bodies.json (`rims`, `lights`) + body-sheet.js + wheels.py (warianty kolorów) + compress.py. Klatka spoczynkowa (2026-12-13): `HERO=1` w body-sheet.js/sheet.js renderuje klatkę 45° w 960×480 (`<typ>-hero-*`), mapa `components/vehicles/carHero.ts` generowana przez `scripts/car-render/hero-map.py` (nie edytować) — CarSpin pokazuje ją, gdy auto stoi na `CAR_HERO_FRAME` (ostro, bez rozmycia arkusza), w ruchu arkusz; `CarThumb` tylko hero. Światło garażowe w body.html (`garage=0` = stare równe), lampy = prawdziwy materiał z emisją, poświata/żarówka/soczewka w `lights.py` (po renderze świateł). `SPEC_MAX` 0.55 (metalik nie lustro). CarLookEditor trzyma szkic lokalnie i zapisuje do store z opóźnieniem 400 ms (zapis + cloudSync przy każdym ruchu suwaka = lag). Klasyk (Octavia, index.html) ma to samo światło garażowe (`garage=0` = stare studio); jego światła to strefy tekstury, światło sceny ich nie zmienia. Mijania/drogowe (2026-12-13): warstwy `<typ>-beam-{low,high}` (+ hero) — body.html tryb 7 (SpotLighty na wysokości lamp → plama na ziemi + stożek „w powietrzu” wygaszany, gdy patrzymy wzdłuż osi; auto zasłania przez głębię), `beams.py` (rozmycie, ciepły kolor, alfa = jasność; drogowe + pozioma smuga i poświata z rdzeni `light-front`, więc PO lights.py). CarSpin: low/high = przód + snop zamiast podwójnej lampy (Klasyk bez snopa — stara podwójna). Snop jest w kadrze 2× szerszym (`wide: 2` w body-sheet.js → `cam.zoom /= 2`; beams.py `WIDE`, brzegi wygaszone) i CarSpin rysuje go w osobnym widoku `BEAM_WIDE`× większym poza ramką auta — przycina go kafel/karta (`overflow: hidden`; w Pojazdach `s.clip`, liczby `zIndex: 1` nad snopem). Opony: wheels.py przyciemnia zewnętrzny pierścień koła (z alfy) na gumę — w części modeli opona i felga to jeden materiał (`--redo` przelicza gotowe warianty). Jasny motyw — render dzienny: `DAY=1 HERO=1 node body-sheet.js <typy> rest,shade` (body.html `?studio=1`: jasne studio, softbox) → `<typ>-hero-day-{rest,shade}` (+ shadowfade/shadowsoft/seamfill, seamfill bierze wspólną MASK), hero-map → `dayRest/dayShade`; CarSpin `dayOf` używa ich w klatce spoczynkowej i CarThumb (pełne cieniowanie, spec min 0.12), przy obracaniu arkusz nocny (`SHADE_O`/`SPEC_MIN`). Klasyk bez dziennego. Migacze: `blinkboost.py` (po lights.py) — pełny bursztyn w kształcie lampy + wąska otoczka (szeroka poświata była przesadą), wycięte na kołach (alfa `wheel-graphite`). Kształt migacza z bodies.json: bez materiału migacza (lub z `lights.blinkStrip`) migaczem jest zewnętrzny pasek lamp przód/tył `|x| > blinkOuter·max` (Fiat 0.96, Skody/van 0.88 + lusterka, SUV 0.75). Lakier (2026-12-15): `tintColor` przez `utils/carPaint.ts` `renderPaint` — ciemne odcienie (L<0,4) podniesione o 40% drogi do 0,4, zapisany kolor bez zmian. Jasny motyw (2026-12-20, user: „lakiery rozjaśnić, cień się ucina”): `renderPaint(hex, light = isLight)` — L<0,55 o 50% drogi do 0,55; `SHADE_O` 0.7 (arkusz), `DAY_SHADE_O` 0.85 (render dzienny, też CarThumb); snop świateł (`beamSrc`) tylko w ciemnym motywie (na białym — żółta mgła ucięta kartą); cień `liftback`/`suv-hero-day-rest` wygaszony do dolnej krawędzi (nie przeszły przez shadowfade). Sprawdzenie krawędzi wszystkich warstw: skrypt w README (alfa w 2 skrajnych pikselach każdej klatki). Ten sam kolor w obrocie i w spoczynku (2026-12-20, user: „lakier się różni o wiele, to ten sam samochód; obrót rozmyty”): przy nadwoziu z dziennym renderem arkusz nocny ma `SHEET_DAY_SHADE_O` 0.42 / `SHEET_DAY_SPEC_MIN` 0.06 (dobrane składaniem warstw w PIL: średni kolor lakieru klatki 3 arkusza = klatka dzienna, 7 nadwozi × 3 lakiery, różnica ≤ 4/255); Klasyk bez dziennego zostaje na `SHADE_O`. Po puszczeniu auto po 1,2 s wraca najkrótszą drogą do `CAR_HERO_FRAME` (ostra klatka 960×480 zamiast rozmytej z arkusza 480×240), stuknięcie/nowe przeciąganie przerywa. Auto światła (2026-12-14): `CarLights` ma `'auto'` (= brak wyboru, domyślne) — `utils/carAuto.ts` `isDarkAt` (wschód/zachód z `useWeatherStore` daily, bez pogody tabela miesięcy) + `resolveCarLights` (auto → mijania po zmroku; migacz brak/'off' → awaryjne, gdy `CarLook.urgent`). CarSpin rozstrzyga sam (`useDark`, co minutę przy aktywnym ekranie); `urgent` (termin `late`) liczą wołający: Dashboard (`dl`), Pojazdy i CarLookEditor (`urgentDeadline`). Jasny motyw: `SHADE_O` 0.8 i `SPEC_MIN` 0.3 w CarSpin/CarThumb (render z ciemnego garażu — ciemny lakier na białym był plamą); cień w REST wygaszony przy dolnej krawędzi klatki (`shadowfade.py`) i przygaszony do 40% (`shadowsoft.py`); szczeliny lakier/reszta zalane ciemnym podkładem w REST (`seamfill.py` — na białym tle prześwitywały jasne linie) — wszystkie trzy po każdym renderze REST/MASK. Rodzaj pojazdu (2026-12-13): `types/vehicles.ts` `maintKindsFor` (przegląd/OC/olej wg rodzaju — rower, hulajnoga żadnych, elektryk bez oleju; `vehicleDeadlines`/`vehicleLamps`/`urgentDeadline` same filtrują, gdy dostaną `kind`), `vehicleUsesFuel` (tankowanie: bez hulajnogi — FuelSheet, AddExpense, Pojazdy, kafel), `vehicleHasOdometer` (bez roweru/innego: brak Licznika, „Moje od”, pól km w WorkSheet). Rower: kafelki „dni od łańcucha” + „zł na części” z `careStats` (vehicleDeadlines.ts), kafel Dashboardu bierze `car.alt` (4 rogi) zamiast przebiegu/spalania. Podpowiedzi prac per rodzaj w `maintenancePresets(kind, fuelTypes, kickScooter)` — rozrząd tylko auto spalinowe. Kontrolki i Części dla każdego rodzaju.
Najbliższe eventy (2026-12-12, user: „za dużo kresek i kolorów”): wiersze białe, bez ikonek rodzaju; kolor wydarzenia tylko w prefiksie (`Tag color`, rozjaśniony), wyróżnione tagi zostają niebieskie; czerwone tylko `urgent` (zadanie na dziś / po terminie, start <60 min — liczone w `app/(tabs)/index.tsx`): pasek, godzina, TERMIN/MIN.
Zegarek (2026-12-12): marka w `healthStore.brand` (pigułki `watch-brand` w Połączeniach), lista i instrukcje w `utils/watchBrands.ts` (`watchHowTo`: którą appkę połączyć z Health Connect; Huawei bez HC; bateria/kafelki tylko Wear OS). Nigdzie w UI nazwy konkretnego zegarka na sztywno. Komunikaty w Ustawieniach: log czyszczony przy zmianie sekcji; zwykły user widzi tylko ostatni komunikat, pełny log + kopiowanie w trybie dev.
Wyróżnione tagi (2026-12-12, pod sprzedaż): niebieski chip (`Tag kind='ur'`) nie dla sztywnych UR/PUR, tylko dla tagów z `store/tagPrefsStore.ts` (`useIsHighlightTag`; Ustawienia → Ekrany i moduły → „Wyróżnione tagi”, `components/settings/HighlightTagsSheet.tsx`). Istniejąca instalacja: `seedHighlightTags` z Dashboardu przenosi UR/PUR raz, gdy są w danych.
Rejestr pracy appki (2026-12-11, „Praca w tle (bateria)” w Ustawieniach → Wibracje i bateria): `services/bgActivity.ts` (dziennik w AsyncStorage `bg-activity-v1`, 4 dni, zapis zbiorczy), `hooks/useBgActivityTracker.ts` (sesje na ekranie z % baterii; tyknięcia w tle usunięte — zegary JS w tle stoją), wpisy z `backgroundRefresh` (zadanie + kroki z czasem), `useCloudSync` (nasłuch po schowaniu), `notifeeBackground` (powiadomienia w tle), `index.js` (start JS na ekranie / w tle). Podsumowanie dnia: `utils/bgActivitySummary.ts`, okno `components/settings/BgActivitySheet.tsx` z „Kopiuj raport”.
ekrany czytają tylko lokalne store'y. `services/cloudSync.ts`:
- **Pamięć produktów (2026-12-06)** — `store/productMemoryStore.ts` (`product-memory-v1`: aliasy nazw,
  kategorie jedzenia i nie-jedzenia, ceny, wagi; dawniej 5 luźnych kluczy `product_*`, wlewanych i
  kasowanych przy wczytaniu) + doc `productMemory` (oba piszą, `mergeFirst`, `merge` = suma map, konflikt →
  chmura). `utils/productMemory.ts` load*/save* bez zmian API, czekają na `productMemoryReady()`.
- **Kolekcje** (`users/{uid}/sync_<nazwa>`, dokument = element): tasks, events,
  mood, expenses, subscriptions, replacements, vehicles (cały pojazd z serwisem i
  tankowaniami), employers. Nowa kolekcja = `listBinding(...)` w `bindings` +
  stemplowanie `updatedAt` w update* store'a (ISO albo ms — `localTime` zna oba).
- **Przyrostowo** (limit darmowych odczytów Firestore przy tysiącach wydatków):
  per kolekcja w AsyncStorage `sync-col-v2:<nazwa>` = skróty (cyrb53 ze
  `stableStringify`) elementów potwierdzonych w chmurze + `hw` = czas serwera (`_s`,
  `serverTimestamp()`) ostatniej widzianej zmiany. Start: `diffByHash` lokalnie vs
  skróty → kolejka (edycje i usunięcia offline), nasłuch `where('_s' > hw)`.
  Pierwszy raz na urządzeniu (brak stanu) → pełne `planInitialMerge` (LWW:
  lokalnie `updatedAt`, w chmurze `_u`). Skrót zapisywany jako potwierdzony
  dopiero po commit — zamknięcie appki przed wysłaniem nie gubi zmian.
- **Zasady po przeglądzie 2026-12-26** (testy: `__tests__/syncReview2026.test.ts`): pierwsza odpowiedź z pamięci
  podręcznej (`fromCache`) nic nie rozstrzyga; przed wysyłką bez nasłuchu (`pullThenFlush`) najpierw pobranie zmian;
  konflikt = nowsza EDYCJA (`updatedAt`), nie ostatnia wysyłka. Element z listami w środku (pojazd, praca) →
  `listBinding(..., sub: [pola])` i `mergeItem` łączy wpis po wpisie; dokumenty → `mergeFields` pole po polu (`both` =
  pola do zsumowania). Skróty zapisywane tylko, gdy zapis danych się udał (`storeWritten`); zniknęło >połowa listy
  (min. 20) → pobranie z chmury zamiast usuwania. Przywrócenie kopii → `resetSyncState()` + pełne scalenie. Web: karty
  czytają nawzajem swoje zapisy (`reloadSyncedStores`). Element odrzucony przez chmurę (>1 MB) → `skipped`, reszta idzie.
- **Od 2026-12-31**: `'*'` w `sub` (zwykłe pola pole po polu) mają też zadania, opłaty, pojazdy i praca; w dokumentach `rows` = pola łączone wpis po wpisie
  z usunięciami (waga, osoby, profil, progi, moduły). `applyRemoteChanges` najpierw wrzuca do kolejki zmianę z ostatnich 300 ms. `blockCloudSync(true)` na czas usuwania konta.
  Wydatki mają `lazyBase`: baza (`subs`) tylko dla czekających na wysłanie, z poprzedniej wersji obiektu (`refs`), bo dla wszystkich byłoby ok. 2 MB skrótów.
- **Zapis w transakcji (2026-12-27)**: kolekcje z `sub` i wszystkie dokumenty idą przez `checked()` (`runTransaction`, limit
  20 s) — odczyt z SERWERA i zapis pod warunkiem, że nic się nie zmieniło; różnica → scalenie i jeszcze raz. `getDoc`/`getDocs`
  tu nie wystarczą: dzielą stan z nasłuchem i tuż po utracie zasięgu oddają stare dane jako świeże. Jedna wysyłka naraz
  (`busy`/`again`); `sent` = nasz ostatni zapis, jego echo to nie cudza zmiana. `tidy` w bindingu = poprawka po scaleniu
  (wymiany: druga data do historii). `unsaved` = dokumenty, których telefon nie zapisał — na dysku zostają ich stare skróty.
  Kopia: gdy nowa jest uboższa (`lostParts`) albo to nowa instalacja, pełna czeka jako `meta_kept`; uboższa jej nie wypiera.
- **Dokumenty pojedyncze** (`users/{uid}/sync_docs/<nazwa>`): `health` (today,
  history, wagi — telefon pisze, komputer czyta) i `prefs` (korekta salda
  `store/balanceStore.ts`, odrzucone rachunki, tagi planu dnia, aktywny pracodawca).
  `planDocMerge`: pusty dokument nigdy nie nadpisuje pełnego (komputer bez zegarka
  nie kasuje snu telefonu); pierwszy raz dwa pełne → nowszy `_t`.
- Ustawienia (`prefs`, `ui`) mają `emptyIsChoice`: po pierwszym zgraniu „same domyślne” to wybór usera, nie brak danych; gdy w chmurze
  nic jeszcze nie ma, domyślne są punktem wyjścia (`docFields`) do łączenia. Całość pilnuje `__tests__/syncTwoDevices.test.ts`
  (losowe zmiany na dwóch urządzeniach; przy zmianie synchronizacji puść `SYNC_SEEDS=1,2,…,20 npx jest syncTwoDevices`).
- `_u` usunięcia = chwila usunięcia: starsza, niewysłana poprawka z drugiego urządzenia nie przywraca wpisu (`deletionWins`).
- Usunięcia = `{_deleted:true}` (stara lista `sync-deletes-v1` tylko przy pierwszym
  pełnym scaleniu). Status: `useSyncStatus` (Ustawienia → Dane). Klucze `sync-*`
  NIE wchodzą do kopii zapasowej (stan per urządzenie). gcalEvents i pamięci
  uczące się (sprzedawcy, ceny produktów, aliasy) NIE są synchronizowane.
- Zegarek (Wear OS, później): tylko proste rzeczy, których zegarek sam nie ma —
  np. ostatnie wydatki, zadania na dziś (sen/kroki ma natywnie).

**Kwoty zawsze z groszami** (2026-11-15, user: "bez zaokrągleń wgle... dla całej apki"):
`src/utils/money.ts` — `zl(n)` ("45,32 zł"), `money(n)` ("1441,37", odstęp tysięcy od
10 000), `round2`. Sumy w utils liczone `round2` (nie `Math.round`). Nowy ekran z kwotą →
`zl()/money()`, nie `toFixed`/`Math.round`/`toLocaleString`.

**Wersja na komputer (PWA)** (2026-11-13): ten sam kod na web →
`.github/workflows/web.yml` (expo export web + `scripts/pwa-postbuild.js`: manifest,
service worker `public/sw.js`, 404.html dla podstron) → GitHub Pages
https://sokkieltanin.github.io/sapp2/ (`experiments.baseUrl: "/sapp2"`). Statyczne strony w `public/`: `about.html` (landing Sapp2 = strona główna dla Google; czcionki Inter + zrzuty `.webp` w `public/site/`, zrzuty z `scripts/screenshots/shots.js`), `privacy.html`, `google*.html` (weryfikacja Search Console). Logowanie na
web: `signInWithPopup` (googleAuth.ts); atrapa usera tylko `web && __DEV__`. Na web
appka w wyśrodkowanej kolumnie `WEB_MAX_W` (ui/layout.tsx's `useAppWidth`, root w
app/_layout.tsx, AppBottomSheet maxWidth). Natywne rzeczy (bank, Health Connect,
widget, powiadomienia) na web = ciche no-op; dane z nich przychodzą synchronizacją.
UWAGA dev: z baseUrl serwer deweloperski dalej działa pod `localhost:8099/<trasa>`.
**Układ kolumn na komputerze** (2026-11-14): okno ≥ 1000 px → `app/(tabs)/_layout.tsx`
renderuje `src/ui/DesktopTabs.tsx` zamiast dolnych Tabs: nawigator `expo-router/ui`
(TabList = pasek po lewej z TabTriggerami jako BEZPOŚREDNIMI dziećmi, TabSlot.renderFn
renderuje WSZYSTKIE zakładki naraz, każdą w kolumnie). Liczba/szerokość kolumn +
które widać: `utils/desktopColumns.ts` (testy; 1920 → 4, 1366 → 3, 1100 → 2; ostatnia
kolumna = wybrana z paska). Każda kolumna daje `AppWidthContext` (siatka kafli liczy się
z kolumny). Pozostałe ekrany (ustawienia, notatki…) = **panel z prawej**: Stack
`presentation: 'transparentModal'` + `DESK_PANEL_STYLE` (app/_layout.tsx; wyjątki
`FULL_SCREEN_ROUTES`), kolumny widać pod spodem; `ui/DesktopPanelBackdrop.tsx`
przyciemnia je i kliknięcie zamyka panel (`isDesktopPanelPath`). **Skróty**:
`utils/desktopShortcuts.ts` (1–4, / i Ctrl+K, N, W/Z, przecinek, Esc; nic podczas pisania;
W/Z = `services/quickAdd.ts` — prośba odbierana przez Finanse/Zadania, które trzymają formularz)
← `hooks/useDesktopShortcuts.ts`; ściąga pod przyciskiem „Skróty” na pasku.
Arkusze (`AppBottomSheet`) na oknie ≥ `DESKTOP_MIN_W` = wyśrodkowane okno dialogowe
(bez uchwytu), na telefonie/wąskim oknie bez zmian. Pułapki: style elementu w `TabTrigger asChild` muszą być
`StyleSheet.flatten` (webowy Slot); po zmianach w node_modules — `--clear`, inaczej
serwer dev potrafi serwować stary moduł i rzucać mylące błędy.
**Instalacja PWA jednym kliknięciem**: `services/pwaInstall.ts` (łapie
`beforeinstallprompt` od startu — import w app/_layout.tsx) → Ustawienia → Ogólne →
„Zainstaluj na komputerze” (tylko web).
**Wygląd elementów przeglądarki** (2026-11-15): `src/ui/webStyles.ts` (`installWebStyles()`
przy starcie app/_layout.tsx) — `color-scheme: dark`, cienkie ciemne paski przewijania,
bez obwódki aktywnego pola, ciemne ikonki pól daty/godziny. Pola daty/godziny na
komputerze = natywne `<input type="date|time">` (EventEditSheet, `createElement`).
**Formularz wydarzenia** (2026-11-15, "jak na Samsungu"): `components/calendar/
EventEditSheet.tsx`, jeden globalny (app/_layout.tsx), otwierany przez
`services/eventEditor.ts` (`openEventEditor(ev)` / `openNewEvent(date)`) — z szczegółów
dnia w Zadaniach (karta wydarzenia + „Dodaj wydarzenie”) i z „Najbliższe eventy” na
Dashboardzie. Google: `googleCalendarService.saveEvent` (treść `utils/googleCalendarMap.ts`
buildEventBody — wielodniowe, kolor, strefa Warszawa; testy), zmiana od razu lokalnie,
przy błędzie cofnięta; potem `refreshGoogleCalendarNow()`. Lokalne → calendarStore.
Seria (2026-12-28): `CalendarEvent.seriesId` = `recurringEventId`; w arkuszu „Tylko to / Cała seria”. Seria: `saveSeries` wysyła tylko ruszone pola
(`seriesPatch`), godzinę liczy od pierwszego wydarzenia serii, dnia nie przesuwa (`seriesDayMoved` blokuje zapis); usunięcie = `deleteEvent(seriesId)`.
**„To i następne”** (2026-12-28): `utils/seriesSplit.ts` (treść, testy) + `saveFollowing`/`deleteFollowing`. Najpierw nowa seria od tego dnia (reguła z serii,
`COUNT` pomniejszony o minione), potem `UNTIL` w starej; gdy drugie padnie, nowa jest kasowana. Pierwsze wydarzenie = PATCH całej serii. Dzień da się
przesunąć przy jednym dniu tygodnia/miesiąca. Cudze i nietypowe serie: `canSplit` odmawia. Wyjątki po tej dacie wracają do planu (jak w Google).
Komputer: wydarzeń Google nie zapisze (brak tokenu) — tylko podgląd; lokalne tak.
**Kalendarz Google na komputerze**: kopia z telefonu (`utils/gcalMirror.ts`, docBinding
`gcal` w cloudSync — `readOnly` na web, `keepWhenEmpty`).

## SUBSKRYPCJE / "Stałe opłaty" [PE]

Port z sapp (2026-11-09, user: "czy w sapp mozemy eksportować szablony te do
łapania powiadomien i stałych? Zeby przeniesc je do sapp2? I wtedy w kafelku w
stałych opłatach zaznaczyć kiedy co musimy opłacić"). Satelicki ekran
`app/subscriptions.tsx`, wejście z Finanse's "Najbliższa opłata" `StatTile`
(teraz REALNA, wcześniej na zawsze `value={null}` — appka nie miała store'a
"bills" w ogóle) i z Dashboard's "Najbliższe eventy" listy (nowe `kind:'bill'`
wpisy — ten wariant JUŻ istniał w `DashData.upcoming`/`DashboardScreen.tsx`,
zaprojektowany z wyprzedzeniem, nic go dotąd nie zasilało).

**Wykryte z historii** (2026-11-11, user: "pisze 28 dni do internet nie wiem
skąd" — kafel Finansów pokazywał przewidywany rachunek, a ekran był pusty):
`app/subscriptions.tsx` ma sekcję "WYKRYTE Z HISTORII" (`detectRecurringBills`)
z "Dodaj" (prefill formularza: nazwa/ostatnia kwota/przewidziany termin/tag
BILL_TYPES — po zapisie tag pokrywa rachunek, więc znika z wykrytych) i "×"
(odrzuć). Odrzucone tagi: `subscriptionsStore.dismissedBills` (persist, więc też
w backupie), przekazywane jako `dismissed` do `detectRecurringBills`/
`upcomingPayments`/`nextUpcomingPayment` — KAŻDY wołający (Finanse, Dashboard)
musi je podać, inaczej odrzucony rachunek wraca. Kafel Finansów ma podpis
"dni · z historii" dla `kind:'bill'`.

**Opłacone nie wiszą (2026-12-09)** — `paidInCycle` (recurringBills.ts): wydatek z okna [termin − 20 dni, dziś]
pasujący do opłaty (ten sam rachunek BILL_TYPES, słowo ≥4 litery z nazwy/tagu albo kwota ±1%) = termin opłacony →
`upcomingPayments` pokazuje następny cykl (subskrypcje i wykryte rachunki). To samo w `planBillReminders`
(przypomnienie o opłaconym terminie znika; `useBillReminderSync` przelicza przy zmianie zbioru opłaconych).
Poprawka tego samego dnia (prąd zniknął, choć nieopłacony): płatność z tagiem INNEGO rachunku albo o kwocie spoza
0,4–2,5× nie opłaca terminu; `detectRecurringBills` przy ≥3 wpisach pomija odstające kwoty (czynsz z „prąd” w opisie
nie przesuwa terminu prądu). Potem: słowa tylko z NAZWY opłaty (bez jej tagów i bez ogólnych „mieszkanie/opłata/media”), `paidBy` zwraca
wydatek; ekran Stałe opłaty pokazuje „✓ opłacone” + „opłacone DD.MM · czym · kwota” i „następna …”. Sama kwota (±1%) liczy się
tylko dla opłat bez rodzaju rachunku (np. Claude/„Anthropic”) — Urząd Skarbowy „opłacał” prąd. Stuknięcie linii
„opłacone …” → `/finances?expense=<id>` (edycja tego wydatku).
2026-12-10: nieopłacony termin NIE przeskakuje sam na kolejny cykl — `rollOverdueSubscription` przesuwa dopiero po `OVERDUE_GRACE_DAYS` (10), a rachunek z historii trzyma termin z tego/poprzedniego miesiąca (dzisiejszy i zaległy do 10 dni), dopóki `paidBy` nie znajdzie płatności. Kafelek Finanse pokazuje „zaległe”.

**Pliki**: `src/types/subscriptions.ts` (`Subscription`/`BillingCycle`),
`src/store/subscriptionsStore.ts` (`subscriptions[]`, AsyncStorage-persist, ten
sam wzorzec co workStore/vehiclesStore), `src/utils/recurringBills.ts`
(rozszerzony — poprzednio TYLKO słownik `BILL_TYPES`/`looksLikeBill`/
`billTagFor`, teraz + `advanceNextBillingDate`/`rollOverdueSubscription`/
`isDurationExpired`/`upcomingSubscriptions`/`nextDueSubscription`),
`src/utils/dateMath.ts` (NOWY — `addMonthsClipped`/`addYearsClipped` wydzielone
tu z `vehicleMatch.ts`, bo port Subskrypcji potrzebował tej samej
day-overflow-safe logiki drugi raz; `vehicleMatch.ts` teraz importuje stąd
zamiast mieć własną kopię).

**Co ZMIENIONE vs sapp** (pełne uzasadnienie w `src/types/subscriptions.ts`):
`category: ExpenseCategory` i `currency` USUNIĘTE z `Subscription` — sapp2 nie
ma systemu kategorii (tylko wolne tagi) i jest jednowalutowe na poziomie
subskrypcji. Ikona na liście wynika z `billTagFor` dopasowanego do nazwy/tagów/
notatki, nie z osobnego pola kategorii.

**Świadomie NIE portowane** (osobny, dużo większy temat na przyszłość — pełne
uzasadnienie w `src/types/subscriptions.ts`): cała inteligencja auto-
dopasowania płatności do powiadomień bankowych z sapp's `subscriptionAuto.ts`
(`matchSubscriptionForPayment`/`isConfidentSubMatch`/
`subscriptionPriceChanged`/kolejka `PendingSubConfirm` "czy to Twoja
subskrypcja?"/zmiana ceny/martwa subskrypcja z `DEAD_SUB_THRESHOLD`) — głęboko
sprzęgnięte z sapp's bank-notification pipeline, którego sapp2 jeszcze nie ma w
tej formie. `detectRecurringBills` (auto-wykrywanie kandydatów na rachunek z
historii wydatków) **DOŁĄCZONE 2026-11-09** (user: "ta ostatnia platnosc
najbliższą ma być automatyczna po stałych i subskrypcjach łapać... ma
przewidywać stałe kiedy są") — patrz `upcomingPayments` niżej po pełny opis;
dashboard-suggest banner + dismiss-list ("czy to Twój rachunek, dodać jako
Subskrypcję?") WCIĄŻ nie portowane — `detectRecurringBills` tu zasila TYLKO
przewidywanie terminu, nie proponuje nic userowi do zatwierdzenia. Realne
lokalne powiadomienia-przypomnienia (`reminderDaysBefore` faktycznie
planujące push) NIE wpięte —
pole jest zapisywane/eksportowalne, ale nic jeszcze go nie planuje jako
notyfikację. `missedCycles` zostaje jako czyste dane (liczone przy
`rollOverdueSubscription`), bez żadnego UI "martwa subskrypcja" w v1.

**Auto-roll** (jak sapp): przy wejściu na ekran appka CICHO (bez pytania usera
— ten sam wybór co sapp, dopytywanie "czy opłaciłeś?" było uciążliwe)
wyłącza subskrypcje z wygasłym `durationMonths` i przesuwa zaległe
`nextBillingDate` w przyszłość o tyle cykli, ile potrzeba.

**Dashboard "Stałe opłaty" w "Najbliższych eventach"**: tylko płatności z
terminem w ciągu 14 dni (`BILL_WINDOW_DAYS`, `app/(tabs)/index.tsx`) — w
przeciwieństwie do eventów/terminów (bez limitu czasowego, user: "zamieniamy na
najbliższe eventy po prostu i tyle bez ograniczenia"), subskrypcja/rachunek
płatny raz w roku zaśmiecałby listę miesiącami z wyprzedzeniem.

**`upcomingPayments`/`nextUpcomingPayment` (2026-11-09)** — łączą realne
Subskrypcje (`upcomingSubscriptions`) z PRZEWIDYWANYMI terminami rachunków
stałych wykrytych przez `detectRecurringBills`+`nextBillingDate` (rachunek
rozpoznany `billTagFor` w ≥2 odrębnych miesiącach, przewidywany dzień = z
ostatniego wystąpienia) w jedną, posortowaną listę — zasilają Finanse's
"Najbliższa opłata" i Dashboard's "Stałe opłaty". `upcomingSubscriptions`/
`nextDueSubscription` ZOSTAJĄ (używane WEWNĄTRZ tych nowych funkcji, też
nadal eksportowane dla ewentualnych innych konsumentów).

**Eksport szablonów z sapp** — user pytał też o eksport "szablonów do łapania
powiadomień i stałych" z sapp. Odpowiedź: sapp's `backupService.ts`'s
`exportSnapshotToFile()` JUŻ eksportuje `cloud.subscriptions` (i
`cloud.expenseTemplates`) w pełnym snapshocie — `app/import-sapp.tsx`/
`dataImportFromSapp.ts` (Runda wcześniejsza) parsuje TYLKO
`cloud.expenses`/`cloud.mood` z tego pliku. Rozszerzenie `dataImportFromSapp.ts`
o `cloud.subscriptions` (mapowanie na sapp2's uproszczony `Subscription`,
dedup po `sapp_`-prefiksowanym id, ten sam wzorzec) jest NATURALNYM
następnym krokiem, ale ŚWIADOMIE odłożone na kolejną rundę — nie było części
"głównie finanse/paragony/humor" z pierwotnego ASKu o import, i każda sapp's
subskrypcja miałaby `nextBillingDate` z przeszłości wymagające natychmiastowego
auto-rollu przy imporcie (więcej do przemyślenia niż zwykłe 1:1 mapowanie pól).
Szablony "do łapania powiadomień" sensu stricto (sapp's `expenseTemplates`,
bank-notification-matching reguły) pozostają NIE portowane z tego samego
powodu co `subscriptionAuto.ts` wyżej.

**Zweryfikowane**: — (patrz NEXT_STEPS.md po status tsc/jest/wizualny tej
rundy). **DO POTWIERDZENIA NA URZĄDZENIU**: realny dodaj/edytuj/usuń na
telefonie, auto-roll po realnym upływie czasu.

## AKTUALIZACJE I DZIENNIK BŁĘDÓW (2026-11-14)

- **OTA**: `expo-updates`, `runtimeVersion: fingerprint`, kanał `production`. CI
  (`build.yml` job `decide`) wybiera OTA albo APK — szczegóły MAINTENANCE.md §3.
  Runtime (2026-11-18): APK przypina `runtimeVersion` = FP z decide (gradle liczył własny,
  inny fingerprint → OTA nie trafiały); OTA publikuje pod runtime z `.github/ota-runtime-map`
  (`<FP> <runtime starego APK>`) albo FP. Runtime APK widać w Ustawieniach → Aplikacja.
  `services/appUpdate.ts` (OTA + GitHub Releases `build-N` vs `EXPO_PUBLIC_BUILD_NUMBER`,
  co 30 min / przy powrocie do appki), `components/UpdateBanner.tsx` (pasek na górze,
  w `app/_layout.tsx`), Ustawienia → Diagnostyka: "Paczka JS", "Sprawdź aktualizacje".
  Czysta logika: `utils/appVersion.ts`.
- **Dziennik błędów**: `services/errorLog.ts` (`installErrorLog()` na górze
  `app/_layout.tsx`; globalny handler, obietnice, console.error poza dev, błędy
  synchronizacji, `logError(gdzie, e)` z zadań w tle), `export function ErrorBoundary`
  w `app/_layout.tsx` (crash ekranu → komunikat + "Spróbuj ponownie"), arkusz
  `components/settings/ErrorLogSheet.tsx` (kopiuj/wyczyść). AsyncStorage
  `error-log-v1`, max 100 wpisów, powtórki łączone (×N). Nowe ciche `catch` w tle →
  `logError` zamiast `() => {}`.
- **Awaria nie zamyka appki (2027-01-01):** trzy poziomy. (1) Ekran: każdy plik w `app/` eksportuje `ErrorBoundary` z
  `components/ScreenError.tsx` (nowy ekran też musi, pilnuje `crashSafety.test.ts`). (2) Okno: `LazyMount` ma strażnika, zepsute
  okno pokazuje komunikat z „Zamknij”. (3) Wyjątek poza rysowaniem (licznik, sieć, stuknięcie): `keepAlive` w
  `utils/errorLog.ts` — zapis w dzienniku i pasek `showNotice`, bez zamykania appki; przez pierwsze 15 s po staremu, żeby
  expo-updates umiał wrócić do poprzedniej paczki. `useDeferredMemo` sam łapie błąd liczenia.
- **Data wydatku bywa z godziną** (`2027-01-01T06:37:30`, każdy zakup z banku): przed doklejeniem `T12:00:00`, `split('-')` albo
  porównaniem dni zawsze `.slice(0, 10)`. `bankDates.test.ts` sam znajduje każdą funkcję z `src/utils` biorącą wydatki i
  sprawdza, że godzina nic nie zmienia; nowy typ argumentu dopisz w `TYPES`/`ARGS` tego testu.

## REGUŁY KATEGORII (2026-11-14)

"Sklep/opis albo pozycja paragonu zawiera X → kategoria Y". `types/categoryRules.ts`,
`store/categoryRulesStore.ts` (`category-rules-v1`, sync `sync_rules`, w kopii),
logika `utils/categoryRules.ts` (bez polskich znaków/wielkości liter, dłuższy fragment
pierwszy; TYLKO puste pola — ręczny wybór wygrywa; przychody pomijane). Stosowane w
`expensesStore.addExpense/addExpenses` (każda ścieżka: bank, paragon, ręcznie, import)
+ przy dodaniu reguły na całej historii (`applyRulesToAll`, updatedAt → sync). UI:
Ustawienia → Finanse → Reguły kategorii (`components/settings/CategoryRulesSheet.tsx`),
skrót "Zawsze tak dla „sklep”" pod wyborem kategorii w `AddExpenseModal`.
Grupy reguł (2026-12-12): `kind` 'var' (expenseCategory) · 'fixed' (sklep → `fvOverride 'fixed'` + `Expense.fixedCategory`, które `fixedCategoryOf` czyta przed zgadywaniem) · 'food' (pozycja → foodSubcat; sklep → `fvOverride 'food'` + `foodSubcat`) · 'own'. Stałe/Jedzenie ze sklepu tylko bez pozycji paragonu i bez ręcznego kubła. Kreator: krok „Gdy” (podgląd pasujących nazw, podpowiedzi częstych sklepów bez kategorii), krok „Przypisz do” (grupa → kategoria), lista reguł wg grup.
Odmiana liczebników: `utils/plural.ts`.

## LINKI Z WIDGETÓW I COFANIE (2026-11-14)

User: "wchodzę z widgetu na pogodę i cofam — szary ekran". Przyczyny: (1) brak
`ThemeProvider` → react-navigation malował puste/przejściowe ekrany jasnoszarym
DefaultTheme; (2) `sapp2://weather` → pusty ekran-przekierowanie zostawał w historii.
Teraz: `app/+native-intent.tsx` przepisuje linki ZANIM router nawiguje
(`utils/deepLink.ts`: weather → `/?weather=1`, tasks/finances/notes/daily → zakładki,
reszta bez zmian), `ThemeProvider` z DarkTheme (tło #000) w `app/_layout.tsx`,
`unstable_settings.initialRouteName = '(tabs)'` (wejście prosto na /note ma zakładki pod
spodem). `app/weather.tsx` zostaje jako zapas (router.replace, czarne tło). Nowy link
z widgetu = wpis w `MAP` w utils/deepLink.ts.
Strzałki „wstecz” na ekranach: `services/nav.ts` `goBack()` (canGoBack → back, inaczej
Dashboard) — nie gołe `router.back()`. Arkusze (`AppBottomSheet`) zamykają się Wstecz
przez `Modal.onRequestClose`.

## KATEGORIE PRZYCHODÓW (2026-11-14)

`Expense.incomeCategory` (pensja/zwrot/sprzedaz/prezent/odsetki/inne), `utils/incomeCategory.ts`
(`incomeCategoryOf` — ręczny wybór, inaczej zgadywanie z tagów/opisu; `incomeByCategory`).
Formularz: chipy "Auto + kategorie" przy Przychodzie. Finanse: zakładka "Wpływy" w kaflu
Kategorie (stuknięcie → trend). Trend: koszyk `income` + `inc:<tag>`. CSV: kolumna Kategorie.

## WIDGET NOTATKA (2026-11-14)

`plugins/withNoteWidget.js` (NoteWidgetProvider/Module/Package, layout `note_widget`,
8 slotów listy), snapshot `utils/widgetNote.ts` (przypięta notatka: tekst albo lista —
nieodhaczone pierwsze, "x/y"), `services/widgetSync.ts` `syncNoteWidget` (subskrypcja
`notesStore` w `app/_layout.tsx`, 800 ms). Stuknięcie → `sapp2://note?id=…`. Wygląd:
`widgetSettingsStore.note` → `NoteWidget.setAppearance` (klucze `note_*`, fallback `bg_*`),
Ustawienia → Widgety → Widget Notatka. Formatowanie tekstu w widgecie pominięte.

## UKŁAD DASHBOARDU (2026-11-14)

Rzędy Dashboardu = sekcje (`utils/dashboardLayout.ts` `DashSection`: top, factWeather,
food, note, upcoming), w `ui/DashboardScreen.tsx` obiekt `sections` renderowany w
kolejności `visibleSections(order, hidden)`. Store `store/dashboardLayoutStore.ts`
(`dashboard-layout-v1`, per urządzenie, w kopii). UI: Ustawienia → Ogólne → Układ
Dashboardu (`components/settings/DashboardLayoutSheet.tsx`). **Nowy rząd** = id w
`DASH_SECTIONS` + wpis w `sections` (normalizeOrder dopisze go userom na końcu).

## EKSPORT CSV (2026-11-14)

Transakcje (po filtrach) → przycisk "CSV" w nagłówku `TransactionsModal`. Format
`utils/csvExport.ts` (średnik, przecinek dziesiętny, BOM, koszyk, kategorie, płatność,
pozycje ze zniżkami). Zapis `services/localBackup.ts` `saveTextFile` (folder kopii albo
wybór folderu; web = pobranie).

## SZUKAJ W CAŁEJ APPCE (2026-11-14)

Lupa w dolnym pasku (`ui/NavBar.tsx`; od 2026-12-17 po lewej, w jednym kaflu z Ustawieniami — zakładki po prawej, pod kciukiem) → `app/search.tsx`.
Logika `utils/globalSearch.ts` (transakcje: sklep/opis/tagi/pozycje paragonu i kwota
"12,50"; notatki; zadania; stałe opłaty; wymiany; pojazdy — bez polskich znaków, wszystkie
słowa). Wynik otwiera: wydatek → Finanse z parametrem `expense` (edycja), zadanie →
Zadania z `task`, notatka → edytor, reszta → ich ekrany. Nowy rodzaj danych = pole w
`SearchData` + grupa w `GROUPS` + `openHit`.
Pod wynikami (2026-12-20) zawsze wiersz „Szukaj „…” w Ustawieniach” → `/settings?q=<fraza>` (settings.tsx wpisuje
frazę w swoje szukanie; `qFromSearch` — dopóki jej nie zmienisz, „wstecz”/przycisk Androida wraca do lupy).
Wydarzenia (2026-12-20): `SearchData.events` = `events` + `gcalEvents` (bez `hol-`), od `today` w przód, potem minione;
wynik → `/tasks?day=YYYY-MM-DD` (tasks.tsx `dayParam` → `DayDetailModal`).

## NOTATKI — KATALOGI I FORMATOWANIE (2026-11-14)

- **Katalogi**: `NoteFolder` (types/notes.ts), `notesStore.folders` + addFolder/
  updateFolder/removeFolder (notatki → "Bez katalogu")/moveNote, sync
  `sync_note_folders`. `utils/notes.ts` `inFolder`/`folderCounts` (nieznany katalog =
  bez katalogu). UI: pasek katalogów w `app/notes.tsx`, `components/notes/FolderSheet.tsx`
  (nowy/edycja/wybór), ikona katalogu w nagłówku `app/note.tsx`.
- **Formatowanie**: `Note.runs` (odcinki stylu nad zwykłym `text`; brak = bez
  formatowania), logika `utils/richText.ts` (applyStyle, onTextEdit — diff
  prefiks/sufiks, styl pisania z kursora albo "na zapas" z paska, fitRuns gdy tekst
  zmienił się gdzie indziej). Edytor `components/notes/RichTextEditor.tsx`
  (TextInput z dziećmi <Text>; web: zwykłe pole), przybornik na dole (adjustResize =
  nad klawiaturą): B/I/U, wielkość (S/M/L/XL), kolor (paleta + #hex), zakreślacz,
  wyczyść. Podgląd: `NoteCard` (`richStyle.runTextStyle`, skala 0.8).
- **Pędzel S-Pen**: `NoteStroke.w` (mnożnik grubości na punkt). `DrawingCanvas`
  (`tool.kind === 'brush'`): nacisk z `stylusData.pressure` (gesture-handler, rysik na Androidzie),
  palcem z szybkości (`utils/notes.ts` brushFactor + smoothFactor), rysowanie jako
  wypełniony kontur (`brushOutline`). Pasek: Pióro/Pędzel + odczyt nacisku na żywo
  (`onPressure`, test rysika).
- **Jedna notatka: tekst + listy + rysunek** (2026-12-31, wcześniej trzy rodzaje): `kind` zostaje tylko dla starych
  notatek i starszych wersji; co jest w środku, mówi `noteHas` (`utils/noteBlocks.ts`, testy `noteBlocks.test.ts`).
  `Note.text` to dalej JEDEN ciąg, `Note.lists: {id, at}[]` = miejsca w tekście, w których stoją listy (brak + pozycje
  = jedna lista pod tekstem), `NoteItem.l` = do której listy należy pozycja. `splitNote`/`joinNote` robią z tego pola
  edytora i z powrotem, `insertList`/`removeList` wstawiają i sklejają. Sync: `lists` w `COUPLED` z `text` (syncMerge).
  Edytor `app/note.tsx`: tryby `text`/`list`/`draw` na dole (`MODES`, `modeColor` — kolor biorą narzędzia i kursor),
  `RichTextEditor` ma wiele pól (`parts`, `active`, `control`; układ strony w `children(field, bar)`), listy rysuje
  `ListBlock` (wysokość NIE zależy od trybu, wymiary `LIST_GEO` wspólne z `NotePage`), pióro `DrawTools`. Kreski leżą nad całą
  stroną; gdy treść po edycji zmieni wysokość, te pod nią jadą razem (`mark` przed zmianą → `onBodyLayout` → `shiftStrokes`,
  także historia cofania). Wyjście sprząta puste pozycje i listy (`tidyRef`).
- **Lista notatek** (2026-12-31): `NoteCard` w dwóch kolumnach (`twoColumns`), przypięta na całą szerokość; tytuł z
  `cardTitle` (lista/rysunek bez tytułu nie dostają podpisu), rysunek przycięty `drawingCrop` (pomija zabłąkane kropki),
  znaczki T/lista/pióro w kolorach trybów. Szukanie i „+” na dole. `NotePreview` = już tylko sama lista na kaflu Daily.
  Widget: notatka mieszana idzie jako tekst z „☐ / ✓”, sama lista jako lista (bez zmian w Kotlinie).
- **Linia „widoczne na Dashboardzie”** (2026-11-15): kafel Dashboardu pokazuje notatkę
  tekst/rysunek jako pomniejszoną stronę 1:1 (`components/notes/NotePage.tsx`, stałe =
  styl pola edytora i listy; sama lista — `NotePreview`). Kafel zapisuje swój rozmiar, edytor
  szerokość strony (`store/noteViewStore.ts`, lokalnie, bez sync) → linia przerywana na
  `tileCutY` = h_kafla × szer_strony / szer_kafla. Menu „…” → „Linia kafelka w Daily” włącza/
  wyłącza (`guide`, zapamiętane).
- **Moja paleta**: `notesStore.palette` (+ addColor/removeColor/replaceColor, sync w
  `prefs` jako `notePalette`), `components/notes/ColorPicker.tsx` (podstawowe + moja
  paleta + „Kreator”) — w kolorze tekstu i w kolorze pióra. **Kreator** (2026-11-15)
  `components/notes/ColorCreator.tsx`: spektrum (odcień × jasność, SVG gradienty,
  responder), suwak nasycenia, #hex; paleta w kreatorze = biblioteka (stuknij →
  edytuj / usuń). Przeliczenia `utils/colorSpace.ts` (testy).
- **Komputer (2026-11-16)**: edycja w `components/notes/WebRichField.tsx` (contentEditable
  zamiast TextInput — RN-web nie pokazuje stylów w polu): formatowanie widać od razu,
  Ctrl+B/I/U, Enter/wklejanie jako zwykły tekst; model ten sam (tekst + odcinki), DOM
  tylko wyświetla. Render czeka, aż model dogoni DOM (`typed`), żeby szybkie pisanie
  nie cofało kursora. Panel `/note` na komputerze szerszy (≤ 900 px).
- **Narzędzia** (2026-11-22): `DrawTool.kind` = `PenKind` pen / brush / pencil / marker
  (panel pióra 2×2 w `components/notes/DrawTools.tsx`, `PEN_KINDS`). Kreska niesie rodzaj w `NoteStroke.t`
  ('pencil' | 'marker'; pióro bez `t`, pędzel = `w`). Rysowanie w JEDNYM miejscu:
  `DrawingCanvas.tsx` `strokeEl` (gotowe kreski, bieżąca kreska, podglądy) — ołówek cieńszy
  i półprzezroczysty, zakreślacz ×2,6 szerszy, 38 % krycia, płaskie końce. Nowe narzędzie =
  `PenKind` + `toStroke` + `strokeEl` + wpis w `PEN_KINDS`.
- **Strona notatki** (2026-11-22): `Note.page?: { bg?, pattern? }` (`NotePageStyle`, sync
  razem z notatką). Logika `utils/notePage.ts` (`PAGE_PRESETS`, `PATTERNS`, `pageInk` —
  kolory tekstu/wzoru dla tła, `inkOn` — prawie-biały tusz na jasnej stronie rysuje się
  jako czarny, `patternPath` — linie/kratka/kropki jako jedna ścieżka; testy
  `__tests__/notePage.test.ts`). Wzór: `components/notes/PagePattern.tsx`, krok = wiersz
  tekstu (22 px od 5 — `ROW` w `app/note.tsx`), linie pod
  wierszami. Podpięte: edytor (tło + wzór pod polem, `RichTextEditor page.ink` → kolor
  tekstu/placeholdera, web `WebRichField ink`), `StrokesLayer`/`DrawingCanvas` `light`,
  kafel Dashboardu `NotePage` (×k), lista `NoteCard` (karta w kolorze strony,
  skalowana do wysokości podglądu). Panel: ikona wiadra w nagłówku notatki (nie w listach).
  Widget notatki na pulpicie — bez tła strony (natywny, osobny APK; patrz NEXT_STEPS).
- **Wejście do listy (2026-12-29, aktualne)**: kafel Daily ma w nagłówku małe kółko z ikoną notatki (bez paska na dole, żeby nie zabierać miejsca notatce), otwarta notatka ikonę listy obok „Wstecz” (`allNotes` w `app/note.tsx`). Bez przypiętej notatki kafel prowadzi do listy. Wcześniejsze:
- **Wejście do listy**: przycisk „Wszystkie notatki” w nagłówku notatki (z Dashboardu
  otwiera się sama notatka).

## TABELA WYDATKÓW „JAK W SHEETS” (2026-11-16)

`app/expense-table.tsx` (wejście: Finanse → okno Wydatki → „Tabela wszystkich wydatków”,
nawigacja po `onClosed` sheeta). Wiersze Jedzenie/Stałe/Zmienne + podkategorie
(zwijane), kolumny miesiące (6/12/24) + śr. (pełne miesiące od pierwszego z danymi, z zerami; ta sama średnia na wykresie 12 miesięcy) + suma; na
dole Suma, Wpływy, Bilans. Kolor komórki = `heat` względem maksimum wiersza. Stała
pierwsza kolumna, miesiące w poziomym scrollu (start: bieżący przy prawej krawędzi).
Komórka → DrillSheet (wydatki z kategorii w miesiącu, `metricAmount`). Logika
`utils/expenseTable.ts` (na `trendSeries` — te same kubły co Trend/Podział), nazwy
serii `utils/seriesMeta.ts` (wspólne z TrendCard). Na komputerze szeroki panel.

**FitText (2026-11-16)** `src/ui/FitText.tsx` — `adjustsFontSizeToFit` nie działa na
web; FitText na telefonie = natywne, na komputerze mierzy DOM i zmniejsza czcionkę.
Nowe liczby w kafelkach → FitText, nie goły `adjustsFontSizeToFit`.

## BATERIA ZEGARKA I URZĄDZEŃ (2026-11-16)

User: „monitorować baterię Galaxy Watch 6 Classic i wysłać powiadomienie, żeby go
podładować; paski naładowania zamiast Ciekawostki na Dashboardzie”.
- Zegarek (`wear/…/BatteryReporter.kt`): DataItem `/sapp2/battery` {level, charging,
  model, t} — co 15 min (WorkManager), przy otwarciu appki, przy snapshotcie z telefonu
  i na wiadomość `/sapp2/battery-req` (DataListenerService).
- Telefon (`plugins/withWearSync.js` → WearListenerService, DATA_CHANGED): zapis
  `filesDir/wear_battery.json` + powiadomienie „Zegarek: X% baterii” poniżej progu z
  `wear_battery_cfg.json` (raz na rozładowanie, reset po ładowaniu / +5%). Próg:
  Ustawienia → Progi → „Bateria zegarka” (`THRESHOLDS.watchBatteryPct`, plik pisze
  `useWatchBatteryCfg` w _layout). `WearSync.requestBattery()` = prośba o świeży stan.
- JS: `services/watchBattery.ts` (odczyt pliku), `hooks/useDeviceBatteries.ts` (telefon:
  expo-battery; web: navigator.getBattery — hooków expo-battery NIE na web), czyste
  `utils/deviceBattery.ts` (testy). Kafel w rzędzie `factWeather` Dashboardu (tap =
  prośba do zegarka). Komputer: `store/deviceBatteryStore.ts` + doc `devices` w cloudSync
  (telefon pisze przy zmianie / co 10 min, web czyta) → 3 paski: Komputer, Telefon, Zegarek. Ciekawostki → `utils/facts.ts`, kafel w Daily zamiast planu dnia
  (plan dnia, DayPlanTagsSheet, dayPlanStore, utils/dayPlan USUNIĘTE).
- Dziury w historii (2026-12-21, Xiaomi bez zegarka: „kilka dni pokazuje bzdury”): telefon bez raportów zegarka ma odczyty tylko przy otwartej appce i z zadania w tle (`backgroundRefresh` krok „bateria” woła `samplePhoneBattery`). `analyzeBattery`: skok poziomu ≥ 3 pkt bez ładowania = ładowanie w dziurze (`chargeGuessed`, w panelu „ok. …”), zużycie %/h tylko z par odczytów ≤ `GAP_MS` (3 h), `sparse` = były dziury. Wykres: `splitAtGaps` — przerwa w linii zamiast prostej przez noc.
- Panel `components/battery/BatterySheet.tsx` (2026-11-22, user: „ucina, nie da się przewinąć”): zakres
  wykresów ładowanie / 24 h / 7 dni / 30 dni (historia 30 dni), szerokość wykresu z `onLayout` (nie z
  ekranu), palec po wykresie = kreska + wartość i czas najbliższej próbki (responder).

## KOLEKCJA: KARTY MIESIĘCY + REKORDY (2026-11-17)

- `utils/monthCards.ts` `buildMonthCards` — każdy ZAKOŃCZONY miesiąc od pierwszego z danymi
  (trendSeries: stałe/zmienne/jedzenie/słodycze/prąd/wpływy, top kategorie, największy
  wydatek, vs średnia 3 poprz., odznaki przy ≥3 kartach), zdrowie z `healthLog`.
- `utils/records.ts` `computeRecords` + `bestRecord` (ręczny wpis wygrywa, dopóki dane go
  nie pobiją), `recordSig` do potwierdzeń („NOWY REKORD” gdy dane pobiją potwierdzony).
- `store/collectionStore.ts` (`collection-v1`, doc `collection` w cloudSync, oba piszą,
  merge sumuje dziennik): `healthLog` (własny dziennik kroków/snu — healthStore trzyma 30 dni;
  zasila `hooks/useCollectionUpkeep.ts` w _layout), `manual`, `confirmed`, `cardsSeen`.
- **Album miesięcy (2026-12-27)** — `components/daily/MonthCards.tsx`: `MonthAlbum` (kafle, rząd = kwartał, `albumYears`;
  bieżący miesiąc „trwa” = `buildMonthCards(…, withRunning)`, nie wchodzi do odznak, rekordów ani lat), stuknięcie →
  `MonthDetailView` w tym samym arkuszu (`MonthNav` strzałki, przesunięcie, stopka: album / Transakcje z `range` / Udostępnij).
  Liczby: `utils/monthDetail.ts` — `oneoffOf` (jeden wydatek zmienny ≥ 500 zł i ≥ 25% miesiąca, który nie wraca w ±3 mies.),
  `typical` = średnia 3 poprzednich pełnych miesięcy BEZ jednorazowych, `barHeights` (jeden wielki dzień jest ucięty, żeby
  reszta była widoczna), „Ty” (`useYouTiles`, tylko włączone moduły), `changes`. Suma „było” tylko między pełnymi miesiącami.
  Udostępnianie: `MonthShareCard.tsx` (SVG, bez zakupów i bez „Ciała”) → `services/shareImage.ts` (telefon `toDataURL` +
  expo-sharing, komputer canvas z dołączonymi czcionkami). `AppBottomSheet.scrollKey` = powrót na górę przy zmianie miesiąca.
  Lata w albumie = kafel „Twój rok” → `YearStory` (dawny `YearCardView` usunięty, `yearCard.ts` liczy dalej). Ikona strony = motyw z `factArt.json` (`add(…, motyw, px)`).
- UI `components/daily/CollectionSheet.tsx` (zakładki Karty / Rekordy). Wejście: Cap kafla
  „Miesiąc” w Daily („karty N · rekordy ›”), przycisk w MonthPaceSheet; nowa karta otwiera się
  sama raz (Daily: latestCard > cardsSeen → highlight, zamknięcie = markSeen).
- Dashboard: `hooks/useMinuteClock.ts` — „teraz” co minutę + AppState/visibilitychange.
- Kafel „Teraz” w trakcie eventu (2026-12-09, zmiana 2026-12-11): SZARY jak inne kafle, ramka = zielony pasek postępu (`ProgressBorder`, SVG Rect + strokeDasharray), procent w prawym dolnym rogu (C.ok), duża liczba = ile zostało, „● trwa · do HH:MM” (`DashData.next.end`); event bez końca dalej „teraz”.
- **Podsumowanie roku (2026-12-06)** — `utils/yearCard.ts` `buildYearCard(year, {expenses, log, tasks, moods,
  vehicles, cards})`: wydatki/wpływy/bilans + top 5 kategorii (trendSeries, jak karty miesięcy), auto (km z
  `ownReadings`: max w roku − ostatni odczyt przed rokiem; koszt = `expenseMatchesVehicle` bez `isOthersMoney`),
  średnie kroki/sen z `healthLog`, zrobione zadania (`completedAt`), najlepszy miesiąc humoru (średnia, ≥3 wpisy),
  rekordy roku = `computeRecords` na danych z roku. Nic nie zapisuje. Dostępna od 31.12 (`yearCardAvailable`,
  `yearCardYears`); `useCollectionData().years` → kafel „Twój rok” na górze zakładki Karty. Popup: Daily,
  `yearPopupFor` (31.12 → bieżący rok, styczeń → poprzedni) i `yearSeen < rok` → Kolekcja z highlight `"YYYY"`;
  zamknięcie = `markYearSeen` + `markSeen(najnowsza karta)`. `yearSeen` w collectionStore + doc `collection`
  (merge = max). Testy `__tests__/yearCard.test.ts`.

## PRZELEW WŁASNY + ROZPOZNAWANIE RACHUNKÓW (2026-11-16)

- Przelew własny = `fvOverride: 'transfer'` (+ `type` wg kierunku: wychodzący 'expense',
  przychodzący 'income'). Formularz: trzeci przycisk „Własny” obok Wydatek/Przychód
  (AddExpenseModal `own`), nie w „Rozlicz jako”. Rusza SALDO (balance.ts bez zmian), ale
  `isOwnTransfer` (utils/fixedVariable.ts) / `fvSplitOf` = 0 wyklucza go z: sum miesiąca
  w Finansach, Podziału, kategorii, budżetów, trendu, tabeli, wykrywania subskrypcji
  (recurringBills), wypłaty (paycheck), nonFood. Transakcje: filtr „Własne”, summarize
  pomija. Import ze starej appki: kategoria `transfer` → przelew własny.
- `billTagFor` (recurringBills.ts): krótkie słowa (≤4: pge, play, upc, gaz…) tylko jako całe
  słowo; „Czynsz / mieszkanie” sprawdzany OSTATNI (import dał rachunkom tag „mieszkanie”,
  przez co PGE lądowało w Czynszu); Play/UPC/Vectra/Netia/Inea → Internet; „Google Play”
  wykluczone. Test `__tests__/billMatch.test.ts`.

## CIEKAWOSTKI 2.0 (2026-11-16)

User: „temat max 3 słowa, treść zachęcająca jako skrót, po kliknięciu rozszerzone info
oparte na badaniach i liczbach; znam to — nie pokazuj; każda tylko raz; ta sama na komp
i tel”. Dziedziny usera: zdrowie, medycyna, materiały, kosmos, świat wokół, lifehacki, tech.
- Treść: `utils/factsData.ts` (`FACT_LIST`: id, cat, topic ≤3 słowa, teaser, nums, body[],
  src). Dopisując — NOWE id, nigdy nie zmieniaj starych (są w historii na obu urządzeniach).
  Test `__tests__/facts.test.ts` pilnuje limitu słów, liczb, akapitów i unikalnych id.
- Logika: `utils/facts.ts` — jedna na dzień, wybór DETERMINISTYCZNY (`FACT_ORDER`
  przeplata dziedziny; pierwsza nieprzeczytana i nie „znam”), `rollFact`, `mergeFacts`
  (suma seen/known; bieżąca, którą druga strona już widziała, ustępuje; `round` = „Od nowa”).
- Stan: `store/factsStore.ts` (`facts-v1`) + doc `facts` w cloudSync (piszą OBA urządzenia,
  `set` = merge). Backup: rehydrate w cloudBackup.
- UI: kafel w Daily (temat, zajawka, „Znam to”; losowanie po hydracji persist) →
  `components/daily/FactSheet.tsx` (liczby jako kafelki, wyjaśnienie, źródło, dziedziny
  do wyłączenia, lista przeczytanych do ponownego otwarcia, „Od nowa” po wszystkich).

## TAGI ZE STAREJ APPKI (2026-11-16)

Import ze sapp brał pierwszy tag pozycji jako `foodSubcat` → duplikaty kategorii
(„czekolada” obok Słodyczy) i niejedzenie w Jedzeniu („chemia”, „leki”). `utils/
importedTagFix.ts` (testy): `FOOD_ALIASES` → właściwa kategoria jedzenia, `NON_FOOD` →
`nonFoodCategory` (Zmienne; null = bez kategorii). Działa w imporcie
(`dataImportFromSapp.mapReceiptItem`) i przy starcie + po każdej zmianie wydatków
(`hooks/useImportedTagFix.ts`, idempotentne, nowe `updatedAt` → sync). Nowy alias =
dopisać w tych mapach.

## ZNIŻKI NA PARAGONIE (2026-11-14)

`ReceiptItem.price` = cena PO rabacie, `discount` = ile odjęto (przed = price + discount).
`utils/receiptDiscount.ts`: `parseDiscountInput` (kwota albo "20%"), `setItemDiscount`
(ZASTĘPUJE, 0 = usuń), `applyReceiptDiscount` (rabat na cały paragon proporcjonalnie,
bez kaucji/wykluczonych), `receiptSavings`. UI: `ReceiptItemRow` — zielony chip
"−x zł · ~~przed~~ · promocja" (stuknij = zmień), "Zniżka" gdy brak; zmiana ilości/
ceny jedn. zachowuje zniżkę. `AddExpenseModal` — "Zniżki: −x zł · n pozycji" i
"+ rabat na paragon".

## PROGI I STAN APPKI (2026-11-14)

- **Progi** (`utils/thresholds.ts` — obiekt `THRESHOLDS` modyfikowany w miejscu,
  `store/thresholdsStore.ts` `thresholds-v1`, sync w `prefs`, w kopii): paliwo od
  kwoty (`vehicleMatch.looksLikeFuel`), % ostrzeżenia budżetu (`budgets.budgetStatus`),
  godzina przypomnień (`billReminders`, `replaceReminders`; hooki *ReminderSync
  przeliczają plan po zmianie). UI: Ustawienia → Ogólne → Progi i przypomnienia
  (`components/settings/ThresholdsSheet.tsx`). Nowy próg = pole w `Thresholds` +
  clamp w `applyThresholds` + wiersz w `ROWS` arkusza.
- **Stan appki** (`utils/appHealth.ts` — synchronizacja, kopia w chmurze, kopia do
  pliku, błędy 24 h, aktualizacja, płatności z banku; każdy problem z "co zrobić"),
  `components/settings/AppHealthSheet.tsx`, Ustawienia → Diagnostyka → Stan appki
  (podsumowanie też w opisie sekcji).

## WIDGETY — OSOBNY WYGLĄD I CZYTELNOŚĆ (2026-11-14)

`store/widgetSettingsStore.ts` v1: `tasks` i `weather` (WidgetLook), migracja v0 →
oba dostają stary wspólny wygląd. `applyWidgetAppearance(id, look)` →
`TasksWidget.setAppearance` (klucze `bg_*`) / `WeatherWidget.setAppearance` (klucze
`wx_*`, fallback na `bg_*`). Ustawienia → Widgety na pulpit: dwa wiersze, arkusz
`WidgetAppearanceSheet` z prop `widget` i podglądem danego widgetu. Odstęp treści
16 dp od boków (było 12/14), szarości #A3A3A3 (było #6E6E6E), kółko #8A8A8A,
kolory kropek/ikon przez `readable()` (Kotlin) / `utils/readableColor.ts` (JS) —
min. luminancja 0.3 na ciemnym tle.

## SZUKANIE ZADAŃ (2026-11-14)

`utils/taskFilter.ts` (tekst bez polskich znaków, status do zrobienia/zrobione/wszystkie,
termin zaległe/dziś/7 dni/bez, tag), arkusz `components/tasks/TaskSearchSheet.tsx`
(lupa obok "+" w Zadaniach). Jedyne miejsce z ukończonymi zadaniami — przywracanie.

## TREND 12 MIESIĘCY (2026-11-14)

`utils/trend.ts` (`trendSeries` — jeden przebieg, klucze all/food/variable/fixed +
`cat:`/`food:`/`fixed:` podkategorie; `trendStats` — średnia pełnych miesięcy bez
bieżącego, % vs średnia, maks.), karta `components/finances/TrendCard.tsx` (podkategorie,
słupki z kreską średniej, stuknięcie = kwota) — od 2026-11-22 NIE osobny arkusz: siedzi pod
każdą zakładką okna Wydatki (`WydatkiModal`, koszyk = zakładka).

**WYDATKI W JEDNYM MIEJSCU (2026-11-22, user: „kilka miejsc z jedzeniem/zmiennymi/stałymi i
excelem — ujednolicić, merge w jeden kafel; przeskakuje wysokością”)**: Finanse mają JEDEN kafel
„Wydatki · miesiąc” (suma + 🎯 limity → BudgetSheet; pasek podziału; 3 kolumny Stałe/Jedzenie/
Zmienne = wybór grupy; pod spodem rozbicie wybranej grupy `topParts`; stała wysokość, puste =
szary pasek). Stuknięcie rozbicia → `WydatkiModal` na tej zakładce. Okno: zakładki Stałe /
Zmienne / Jedzenie / Wpływy (`incomeByCategory`, drill-down tym samym FoodCategoryItemsModal) →
karta miesiąca → TrendCard → „Tabela wszystkich wydatków” na dole; `AppBottomSheet fixedHeight`
(nowy prop) = stała wysokość arkusza. Dawne kafle „Podział” i „Kategorie” oraz TrendSheet usunięte. `foodByCategory` liczy teraz z `fvSplitOf(e).food` (reszta → "Inne
jedzenie") — wcześniej "Rozlicz jako: Jedzenie" bez pozycji znikało z Podziału.

## COFNIJ (2026-11-14)

`services/undo.ts` (`offerUndo(label, fn)`, `removeWithUndo(store, key, item, label)` —
przywraca to samo id z nowszym `updatedAt`, liczbowym albo ISO), pasek
`components/UndoToast.tsx` w `app/_layout.tsx` (6 s). Podpięte: wydatek
(AddExpenseModal), zadanie, notatka, wymiana, pojazd, stała opłata, reguła kategorii.
Nowe usuwanie → `removeWithUndo` zamiast gołego filtra.

**2026-12-20 (audyt UX):** `removeWithUndo` przywraca na to samo miejsce listy; opcje `touch: false` (lista lokalna
bez `updatedAt`, np. kolejka banku) i `after` (np. przywrócenie aktywnej pracy). Pasek w oknie arkusza:
`AppBottomSheet` (osobne okno `Modal`) rysuje własny `UndoToast sheet={id}`, `useSheetStack` w `services/undo.ts`
pilnuje, żeby widać było tylko pasek najwyższego otwartego arkusza (wcześniej „Cofnij” po usunięciu w arkuszu
leżało pod nim). Dopięte: odrzucenie płatności z banku (`rejectPendingBankTx`, Finanse i Przegląd), wzór
i „Wyczyść listę” w Niezłapanych, „Usuń pracę”.

## KOPIA DO PLIKU (2026-11-14)

`services/localBackup.ts` (SAF: `requestDirectoryPermissionsAsync`, folder w
`cloud_backup_local_dir`; web = pobranie), format i walidacja w `utils/backupSnapshot.ts`
(`buildBackupFile`/`parseBackupFile`/`filesToPrune`, ten sam `entries` co chmura).
Automat co 7 dni w `hooks/useAutoBackup.ts` (bez logowania). Zastosowanie kopii —
wspólne `applyEntries` w `services/cloudBackup.ts` (przeładowuje `store/allStores.ts`). UI: Ustawienia → Dane.

## KATEGORIE (Zmienne + edycja) [PE] (2026-11-14)

User: "dodać kategorie do ZMIENNYCH (elektronika, części); w paragonie najpierw
jedzenie czy nie, potem kategoria (teraz scroll i ucina); w ustawieniach edytować
nazwy/usuwać/dodawać — czy nie będzie kolizji danych".
- **Jedna lista kategorii Zmiennych** (`utils/nonFood.ts`'s `NON_FOOD_SUBCATS`;
  `utils/expenseCategory.ts`'s `EXPENSE_CATEGORIES` = alias): ta sama dla pozycji
  paragonu (`nonFoodCategory`) i całego wydatku (`expenseCategory`). Stare tagi
  zostają, nowe: elektronika, części, hobby, prezenty, zwierzęta.
- `variableSplitOf(e)` / `variableByCategory` (expenseCategory.ts): pozycje z
  kategorią + reszta wkładu do Zmiennych pod `expenseCategory` albo "Bez kategorii"
  (`UNCATEGORIZED`). Używane: kafel Finansów "Kategorie" (zakładka Zmienne), zakładka Zmienne
  w WydatkiModal (jedna sekcja "Kategorie"), budżety `cat:`, filtr transakcji.
- **Wybór w paragonie** (`ReceiptItemRow.tsx`): Jedzenie / Nie jedzenie / Brak, pod
  spodem zawijana siatka kategorii grupy (bez poziomego scrolla). Produkty i
  formularz wydatku też w siatce.
- **Edycja** (`utils/categoryRegistry.ts`, `store/categoriesStore.ts`
  `categories-v1`, UI `components/settings/CategoriesSheet.tsx`, Ustawienia →
  Finanse → "Kategorie wydatków"): dane trzymają TAG → zmiana nazwy/koloru bez
  kolizji; usunięcie użytej kategorii = wybór, dokąd przenieść (`reassignCategory`,
  updatedAt → synchronizacja), domyślna ukrywana (do przywrócenia), własna usuwana.
  `applyCategoryPrefs` modyfikuje listy/słowniki z food.ts/nonFood.ts W MIEJSCU;
  ekrany z listami subskrybują `useCategoriesVersion()`. Synchronizowane w `prefs`.
- **3 koszyki** (user: "3 główne JEDZENIE, STAŁE, ZMIENNE i one na mniejsze"): kafel
  Finansów "Kategorie" z przełącznikiem Jedzenie / Stałe / Zmienne. Stałe =
  `utils/fixedCategory.ts` (`FIXED_CATS` z `BILL_TYPES` + subskrypcje;
  `fixedCategoryOf` po `billType`/subskrypcji/dopasowaniu nazwy, reszta →
  `FIXED_OTHER`). Paliwo to kategoria Zmiennych: wydatek bez kategorii, który
  `looksLikeFuel`, trafia do `paliwo`. W Ustawieniach Stałe = tylko nazwa/kolor
  (typy rachunków są używane przez wykrywanie opłat).

## NOTATKI [PE] (2026-11-14)

User: "notatka... z opcjami LISTY albo rysunku (mam rysik S-PEN)" — i zamiast listy
wydatków na Dashboardzie. Model `src/types/notes.ts` (`kind` text/list/drawing,
`items`, `strokes` = punkty w jednostkach szerokości płótna, `pinned` najwyżej
jedna). Store `src/store/notesStore.ts` (`notes-v1`). Pomocniki
`src/utils/notes.ts` (tytuł, szukanie, upraszczanie punktów `addPoint`,
`strokePath` z wygładzaniem, gumka `strokesHit`; testy `__tests__/notes.test.ts`).
- `app/notes.tsx` — lista (nowa: Tekst/Lista/Rysunek, szukanie, odhaczanie z
  podglądu); `app/note.tsx` — edytor pełnoekranowy (zapis z opóźnieniem 400 ms,
  pusta notatka znika przy wyjściu, pinezka, usuń 2× tap).
- `components/notes/DrawingCanvas.tsx` — rysowanie (Gesture.Pan, gotowe kreski
  w memo `StrokesLayer`, bieżąca odświeżana max raz na klatkę); kolory, 3 grubości,
  gumka (całe kreski), cofnij. Bez nacisku pióra (natywny moduł — później).
- `components/notes/NotePreview.tsx` — podgląd (kafel Dashboardu, karta listy).
- Dashboard: duży kafel = przypięta notatka (`onOpen('note'|'noteNew'|'notes')`),
  pozycje listy odhaczane z kafla. Lista wydatków z Dashboardu USUNIĘTA.
- Synchronizacja `sync_notes`, kopia zapasowa — rehydrate.

## KOLORY POGODY (2026-11-14)

User: "lekkie info wizualne — biały śnieg, ciemny niebieski ulewa, jasny niebieski
deszcz, żółte słoneczko; nie rozumiem paska w 7 dni". `utils/weather.ts`:
`weatherToneKey`/`WEATHER_TONES`/`weatherColor` (kod WMO → kolor + słowo) i
`tempColor` (−10° niebieski → 30° pomarańczowy). Użyte w: `WeatherSheet` (karta
"teraz" z gradientem `expo-linear-gradient`, kolorowe ikony 24 h i 7 dni; "7 dni" od
2026-11-16 BEZ pasków — dwie linijki tekstu na dzień: dzień + pogoda + max/min,
pod spodem `dayRainText` („Deszcz po południu (14–18) · 70% · 2,1 mm”)), kafel pogody na Dashboardzie (gradient + ikona), widget
(snapshot `color` + Kotlinowy `colorFor`, `setColorFilter` na ikonach).
Finanse: kafelki Produkty/Pojazdy/Wymiany tylko z ikoną (`Tile.accessibilityLabel`).

## SZUKANIE I FILTRY TRANSAKCJI [PE] (2026-11-14)

User: "szukanie lepsze i filtrowanie po rodzaju — wydatek czy przychód, cena od
do, i data". `src/utils/txFilter.ts` (testy `__tests__/txFilter.test.ts`):
`filterTransactions` — słowa (wszystkie, bez polskich znaków) w sklepie/notatce/
tagach/kategorii i POZYCJACH PARAGONU (zwraca `match` = nazwa pozycji), liczba =
kwota; typ, kwota od–do, data od–do, rodzaj (`food`/`fixed`/`variable` z
`fvSplitOf` albo `cat:<tag>`). `summarize`, `datePreset` (ten/poprzedni miesiąc,
30 dni, ten rok). UI: `components/finances/TransactionsModal.tsx` (Finanse →
"wszystkie"): szukajka, Wszystkie/Wydatki/Przychody, zwinięte "Filtry",
podsumowanie wyników + "wyczyść".

**Paliwo vs zakupy na stacji** (ten sam dzień, user: "pójdę na stacji kupić tylko
batonika, a każe mi wpisać ile paliwa"): `vehicleMatch.ts`'s `looksLikeFuel` —
`Expense.notFuel` ("nie paliwo" w Pojazdy → Do uzupełnienia i w banerze
AddExpenseModal) wygrywa zawsze; paragon z pozycjami → paliwo tylko gdy pozycja
paliwowa (`isFuelItemName`: PB95, ON, LPG, Verva…); sama nazwa stacji < 30 zł
(`FUEL_MIN_AMOUNT`) → nie paliwo. Wpływa też na koszty paliwa w statystykach pojazdu.

## ILOŚCI PRODUKTÓW (waga) [PE] (2026-11-14)

User: "zapisywać wagę produktu... ile sera jemy, ile czego kupujemy — tylko boję
się, że będzie lagować". `src/utils/productStats.ts` (testy
`__tests__/productStats.test.ts`): `itemKg` = waga z nazwy (`parseWeightFromName`:
"150g", "6x40g", "1,5l") albo z pamięci wag sztuk (`productMemory.ts`'s
`saveWeightMemory`/`weightFor`, wpisywane w Produktach) albo ilość ułamkowa
(towar ważony). `productStats` (kg/mies., g/tydz., zł/kg, zł/mies., 6 miesięcy,
pokrycie wagą, płyn → l/ml), `topProductsByKg` ("Najwięcej kupujesz").
**Wydajność**: nic przy zapisie paragonu; w `ProductsModal` statystyki tylko
rozwiniętego produktu, "Najwięcej kupujesz" przez `useDeferredMemo` po animacji,
lista kart po 50 ("Pokaż więcej"), nazwa → grupa z pamięcią w obrębie wyliczenia
(też w `buildProductCatalog`).

## BUDŻETY [PE] (2026-11-13)

User: "tak, okej" na limit miesięczny na kategorię, ile zostało, ile dziennie,
ostrzeżenie.
- **Wygląd przekroczenia (2026-11-22, user: „130/50 nie wygląda ani na przekroczony, ani nijak”)**:
  `BudgetBar` (BudgetSheet.tsx, też kafel w Finansach) ponad limitem rysuje się w skali WYDANEGO —
  do limitu szary, nadwyżka czerwona, biała kreska = limit (podpis „↑ limit X zł” w sheecie);
  plakietka `budgetBadge` („PRZEKROCZONY · 2,6× limitu” / „81%”); słupki miesięcy dzielone
  (do limitu szare + nadwyżka czerwona), kwota nad słupkiem, kreska limitu NA słupkach.
  Finanse (2026-11-22, user: „kafelek budżetów wywalić”): osobnego kafla NIE MA — ikona 🎯 (Target) w nagłówku
  kafla „Wydatki” (czerwona kropka = coś przekroczone) otwiera BudgetSheet. Powiadomienia o progach bez zmian.
- **Model** `src/types/budgets.ts` (`scope`: 'all' | 'food' | 'variable' | 'fixed' |
  'cat:<tag>' | 'food:<podkategoria>' (2026-11-15: słodycze, napoje… — kwota z
  `foodStats.foodSplitOf`, tej samej co trend i "Jedzenie" w Wydatkach), `limit` zł/mies.).
  Wybór zakresu w BudgetSheet (2026-11-16, minimalistycznie): sam przycisk „+ Nowy budżet”;
  po stuknięciu zakładki Ogólne / Jedzenie / Zmienne i JEDEN rząd zakresów w poziomym scrollu. Store `src/store/budgetsStore.ts` (`budgets-v1`;
  `setBudget(scope, limit)` dodaje albo zmienia; `notified` = zgłoszone progi, per
  urządzenie).
- **Logika** `src/utils/budgets.ts` (testy `__tests__/budgets.test.ts`): zakresy =
  te same kubły co "Podział" (`fvSplitOf`; kategoria = jej wkład do Zmiennych,
  przelew własny i przychód się nie liczą). `budgetStatus`: wydane, zostało,
  zł/dzień do końca, prognoza (tempo), poziom over ≥100% / warn ≥80% / pace
  (prognoza > limit, od 5. dnia). `budgetHistory` (6 pełnych mies.),
  `suggestLimit` (średnia 3 mies. w górę do 50 zł), `newBudgetAlerts`.
- **UI**: kafel "Budżet" w Finansach pod Podziałem (3 najpilniejsze, pasek z
  kreską "dziś") → `components/budgets/BudgetSheet.tsx` (karta na budżet: pasek,
  historia, limit do zmiany, usuń; "Nowy budżet" z podpowiedzią limitu).
- **Ostrzeżenia** `services/budgetAlerts.ts` (start w `app/_layout.tsx`): po każdej
  zmianie wydatków próg 80% i 100% raz w miesiącu → notifee, tap → Finanse.
- Synchronizacja: kolekcja `sync_budgets`; backup: rehydrate.

## WYMIANY DOMOWE [PE] (2026-11-13)

User: "ogarnij... wszystko z wymianami, filtrów w dzbanku, do powietrza itp itd i
szczoteczek końcówek". Rzeczy zużywające się co N dni/tyg./mies.

- **Model** `src/types/replacements.ts` (`ReplaceItem`: every+unit, lastDate,
  history, remindDaysBefore, keywords, dismissedBuys). Store
  `src/store/replacementsStore.ts` (`replacements-v1`; `replaced(id, date)`,
  `undo`, `dismissBuy`).
- **Logika** `src/utils/replacements.ts` (testy `__tests__/replacements.test.ts`):
  `REPLACE_PRESETS` (12 szablonów z interwałem, ikoną lucide i słowami z
  paragonu), `replaceDue` (termin, dni, zużycie), `markReplaced`/`undoLastReplace`
  (historia), `findBuys`/`pendingBuy` (pozycje paragonu ze słowami rzeczy, po
  ostatniej wymianie → "wymienione?"), `yearlyCost`, `nextHomeReplacement`.
- **Ekran** `app/replacements.tsx` (wejście: Finanse → przycisk "Wymiany" pod
  Pojazdami): 3 liczby (po terminie / w 30 dni / zł na rok, a bez znanych kosztów „później”), karty zakupów do
  potwierdzenia, lista od najpilniejszej z paskiem zużycia i przyciskiem „Zrobione” (OC i przegląd: „Odnów”), „Dodaj wymianę” na dole,
  "Dodaj szybko" z brakujących szablonów. Formularz/edycja:
  `src/components/replacements/ReplaceSheet.tsx` (szablon, nazwa, co ile,
  ostatnio — szybkie daty/wpis/kalendarz, przypomnienie, słowa, historia + cofnij).
- **Przypomnienia** `utils/replaceReminders.ts` (plan, testy) →
  `services/replaceReminders.ts` (notifee, kanał `replace-reminders-v1`, id
  `repl_<id>`) ← `hooks/useReplaceReminderSync.ts` w `app/_layout.tsx`. 9:00 w
  dniu / N dni przed; po terminie jedno "minął wczoraj". Tap → `/replacements`
  (`useNotifeeAlertLaunch` route `replacements`). Przycisk „Wymienione”
  (`REPLACED_ACTION`, data `itemId`) → zaznacza dziś + „Cofnij”.
- **Przypomnienia o zadaniach** (2026-11-14): zadanie z dokładną godziną (albo
  `reminderDate`+`reminderTime`) → `utils/taskReminders.ts` (plan, testy, max 40, 60 dni)
  → `services/taskReminders.ts` (kanał `task-reminders-v1`, id `task_<id>`) ←
  `hooks/useTaskReminderSync.ts`. Przycisk „Zrobione” (`TASK_DONE_ACTION`) → status
  done + „Cofnij”; tap → `/tasks?task=`. Hint w `AddTaskCard` przy dokładnym terminie.
  „Za godzinę” (`TASK_SNOOZE_ACTION`, bez otwierania appki) → `reminderDate/Time` +60 min.
  Godzina także przy Dziś/Jutro/Za tydzień (2026-11-25, `AddTaskCard` „O godzinie…”), `Task.alarm`:
  'notify' (domyślnie) / 'alarm' (kanał `task-alarm-v1`, kategoria ALARM, pełny ekran →
  natywny `AlarmActivity`; opis przez `setAlarmPayload`: pola główne = najbliższy, `list` = wszystkie z porą `at`, AlarmActivity bierze ten, którego pora minęła najpóźniej) / 'off' (bez przypomnienia).
  Wygląd ekranu alarmu (2026-12-09): duża godzina + data, poświata/pulsująca kropka w kolorze akcentu, biały tytuł, `kicker` z payloadu (np. "Zadanie"), przyciski "Gotowe"/"Otwórz appkę" na dole; dźwięk narasta od 8% do 100% przez ~20 s, krótsza wibracja. Zmiana natywna → tylko nowy APK.
- **Akcje powiadomień w tle**: `index.js` (własny `main`, potem `expo-router/entry`)
  rejestruje `services/notifeeBackground.ts` przy ładowaniu paczki — notifee przy
  zamkniętej appce uruchamia sam JS bez ekranów. Nowa akcja „bez otwierania appki” =
  gałąź w `handleBackgroundAction` (store'y trzeba `persist.rehydrate()`).
- **Dom + pojazdy razem** (2026-11-13, user: "muszą się pokazywać zwykłe rzeczy,
  ale też te z samochodu — olej za tydzień"): `allReplaceRows(items, vehicles)` —
  serwis pojazdów z interwałem (najnowszy wpis per pozycja, `carMaintItems`) na tej
  samej liście; ✓ dopisuje `addMaintenance` do pojazdu, tap → `/vehicles?id=`.
  Formularz: "Dom / <pojazd>" — dla pojazdu szablony z `maintenancePresets`, zapis
  jako serwis pojazdu (jedno źródło danych). Przypomnienia serwisu: 7 dni przed
  (`carReminderItems`). Szablony domyślnie zwinięte (formularz i ekran).
- **Dashboard** "Najbliższa wymiana": pierwszy wiersz `allReplaceRows` (podpis =
  nazwa pojazdu albo "dom"). Backup: klucz w kopii automatycznie,
  rehydrate w `services/cloudBackup.ts`.
- Pola dat formularzy: `src/utils/dateInput.ts` (wspólne z Subskrypcjami).

## PUPIL — USUNIĘTY (Faza 3.1, 2026-11-01)

Zakładka CAŁKOWICIE usunięta (user: "usuwamy pupila zupełnie go nie będzie zakładka
odpada" — nav ze `design/app-design.html` ma tylko Dashboard/Daily/Finanse/Zadania +
Ustawienia, bez 5. ikony). `app/(tabs)/pupil.tsx` i `src/components/ui/
PlaceholderScreen.tsx` (jego jedyny konsument) usunięte z repo, `TabBar.tsx`/
`app/(tabs)/_layout.tsx`'s `ROUTES` zaktualizowane do 4 korzeni. Mechanika
"roślinka zamiast bossów" (była tu opisana, patrz NEXT_STEPS.md "Pomysł do
rozważenia" — teraz oznaczony jako nieaktualny) nigdy nie wyszła poza etap pomysłu,
więc nie ma nic do migracji/zachowania.

## NOCNY PRZEGLĄD — WSPÓLNE MECHANIZMY (2026-12-27)

- **Skoki między zakładkami:** `services/nav.ts` → `openTab(ścieżka, parametry)` wraca do istniejącej zakładki zamiast
  dokładać kolejną na stos; `clearParams(...)` kasuje parametr po otwarciu arkusza (F5 na webie nie otwiera go znowu).
  Nowy link z szukania, powiadomienia albo skrótu klawiszowego idzie tędy.
- **Pola tekstowe zapisywane w store:** `components/design/DraftInput.tsx` trzyma szkic i zapisuje po przerwie; ekran, który
  zamyka edycję, woła najpierw `flushDrafts()`. Nie zapisywać store po każdej literze.
- **Wiele wydatków naraz:** `expensesStore.updateExpenses(poprawki, usunięte)` — jeden zapis i jedna synchronizacja.
- **Praca:** `setKnownJobs` (ustawia `workStore`) podaje dopasowaniu zmian listę prac; `fullHours` = pełny etat miesiąca.
- **Przelew z pracy:** `isEmployerPaycheck(e, praca, wszystkieWydatki)` — z trzecim argumentem przelew ma JEDNEGO właściciela
  (dwie umowy w tej samej firmie). Podawać zawsze, gdy lista jest pod ręką.
- **Części z paragonu:** `setKnownVehicles` (ustawia `vehiclesStore`) — koszt dzieli się na pojazdy sztukami z wpisów serwisu;
  `ownAmount` na wpisie serwisu = kwota wpisana ręcznie, płatność z banku się nie zmienia.
- **Zadania:** `StepsEditor` zgłasza niezapisany krok przez `onPending`; szkic zadania trzyma `deadline`; bliskie wydarzenia
  dnia liczy `byDayStart(dzień)`.
- **Statystyki:** `welchP(a, b, dayInflation(x, y))` — dni podobne do siebie to słabszy dowód. Szybki humor ma `energyKnown:
  false` i nie wchodzi do energii. Sama drzemka (`napOnly`) nie jest nocą.
- **Health Connect:** `ensureHealthConnect(false)` = ciche odświeżenie bez okna zgody; `true` tylko z przycisku „Połącz”.
- **Pogoda:** ekran bierze `currentWeather(dane)`, nie surowe dane: ucina minione godziny, po 3 h `stale`, po dobie brak.
- **Komputer:** pod otwartym panelem kolumny mają `inert`. Nowy ekran pełnoekranowy → dopisać w `FULL_PATHS` i `_layout`.
- **Auto:** termin przebiegu ma `crossedAt` (dzień przekroczenia z prawdziwego licznika). Szacunek licznika nie robi
  terminu „po terminie”; `guess` w wymianach znaczy to samo.
- **Czerwień (2026-12-28):** napisy i ikony = `accent.redTxt` / `C.warnInk` (#F87171 w ciemnym, kontrast ≥ 4,5 na `ui.in2`); tła, obwódki,
  kropki i wykresy = `accent.red` / `C.warn`. Pilnuje tego `__tests__/uxReview2026.test.ts`.
- **Kolory jasnego motywu:** ciemniejsze akcenty (kontrast ≥ 4,5) są w `theme/colors.ts` i `ui/theme.ts`; muszą się zgadzać.
- **Zadanie na liście:** czerwona jest tylko plakietka terminu.
- **Notatki na webie:** pole z formatowaniem ma własną historię Ctrl+Z / Ctrl+Y; cofanie rysunku pamięta całe listy kresek.
- **Szybkość:** `syncMerge.itemHash` pamięta skrót obiektu w WeakMap — zmieniony element MUSI być nowym obiektem.
- **Angielski:** `translate.ts` dzieli napisy na „ · ”, „, ” i „ — ”, więc kawałek wystarczy mieć w słowniku. `en/fixes.ts`
  jest dołączony ostatni i wygrywa. `accessibilityLabel` owija wtyczka babel (`_trLabel`, tłumaczy też kawałki: `trPieces`); tekst już po angielsku = `RawText` z `i18n/rn`, w ekranach nie wołać `tr()`.

**Znane luki (świadomie zostawione):** usunięcie ponad połowy listy offline potrafi wrócić z chmury (bezpiecznik przed
utratą danych); duży rozjazd zegarów urządzeń; ta sama pozycja usunięta na jednym i zmieniona na drugim urządzeniu; ten sam
budżet albo wpis dodany ręcznie na dwóch urządzeniach offline = dwa wpisy; przypomnienia po zmianie strefy czasowej
przestawiają się dopiero po otwarciu appki.

## Ogólne do appki (cross-cutting)

- **Wydajność — zasady (2026-11-13, user: "wchodzę w finanse... wszystko się
  odświeża i lekko laguje... żeby nie lagowało jak pierwsza wersja")**:
  - **Zakładki zamrożone poza ekranem** — `freezeOnBlur: true` w
    `app/(tabs)/_layout.tsx`. Zmiana store'a nie przelicza niewidocznych zakładek;
    renderują się raz przy wejściu.
  - **Ciężkie sheety montowane dopiero przy otwarciu** — `<LazyMount visible>`
    (`src/components/design/LazyMount.tsx`; trzyma montaż ~450 ms po zamknięciu,
    żeby animacja zamknięcia zagrała). Dotyczy wszystkiego, co liczy w renderze
    (katalog produktów, statystyki wydatków, sen, pogoda, dzień w kalendarzu).
    Nowy sheet z `useMemo` po expenses/events → owiń w `LazyMount`.
  - **Liczenie po animacji otwarcia** — `useDeferredMemo(compute, deps, initial)`
    (`src/hooks/useDeferredMemo.ts`): duplikaty produktów (`ProductsModal`),
    podpowiedzi nazw (`AddExpenseModal`). Klatki animacji nie czekają na O(n²).
  - `findDuplicateCandidates` (`utils/productCatalog.ts`) liczy normalizację i
    trigramy raz na produkt, nie raz na parę.
  - Tickery: max co 60 s (Dashboard odliczanie), żadnych sekundowych.
- **Widget pulpitu "Pogoda" (2026-11-13, user: "pogodę na ekran główny")** —
  `plugins/withWeatherWidget.js` (natywny Kotlin, wzorzec jak widget Zadań).
  Temp + ikona + opis, max/min, zdanie o deszczu, 5 godzin co 3 h (chowane, gdy
  widget ma 1 rząd wysokości). Dane: `utils/widgetWeather.ts`
  (`buildWeatherWidgetSnapshot`) → `services/widgetSync.ts`'s `syncWeatherWidget`
  przy każdej zmianie `weatherStore.data` (`app/_layout.tsx`) → `widget_weather.json`.
  Gdy appka zamknięta, provider sam pobiera Open-Meteo co ~30 min (Kotlinowy port
  `weatherCodeInfo`/`rainSummary` — zmiana formatu = zmiana w OBU miejscach).
  Wygląd wspólny z Zadaniami (`TasksWidgetPrefs`). Tap → `sapp2://weather` →
  `app/weather.tsx` → Dashboard `?weather=1` → WeatherSheet. Ikony = wektory z
  lucide wpisane do pluginu (test pilnuje, że każda ikona z `weatherCodeInfo` ma drawable).
- **Sheety szczegółów = kafelki (2026-11-13, user: "podziel to na kafelki...
  zrób legendę, bo nie wiem o co chodzi z paskami")** — `SheetCard` + `Legend`
  (`src/components/design/SheetCard.tsx`): każdy temat w osobnej karcie `ui.in`,
  legenda w nagłówku karty, max 1 linia objaśnienia pod wykresem. Użyte w
  `WeatherSheet` (teraz / mini-kafle / 24 h deszcz+chmury / 7 dni / powietrze /
  radar) i `SleepSheet` (czas / mini-kafle / przebieg / fazy / 7 nocy). Nowy
  wykres w sheecie → karta + legenda. Radar = link do RainViewer (zewnętrznie;
  mapa w WebView byłaby ciężka). Pogoda pobiera też `cloud_cover` →
  `cloudSummary()` w `utils/weather.ts`.
  **Pogoda 2.0 (2026-11-22)**: mini-kafle → jedna karta „Szczegóły” (`Detail`: liczba + słownie —
  `uvLabel`, `humidityLabel`, `dayLength`, ciśnienie niskie/w normie/wysokie); 24 h →
  `components/weather/HourlyChart.tsx` (krzywa temp. `smoothPath`, ikony, słupki szansy opadu + mm,
  pasek zachmurzenia — krycie = %); 7 dni → `components/weather/WeeklyChart.tsx` (dwie krzywe:
  dzień = max pomarańczowa, noc = min fioletowa, pas między nimi; opad % + mm; stuknięcie dnia →
  opis pod wykresem z `dayRainText`, czyli godziny opadów); powietrze: OCENA na górze w karcie
  „teraz” (plakietka `aqiInfo` + `aqiAdvice` + `worstPollutant` „PM2,5 80% normy”), szczegóły na
  dole: skala indeksu ze znacznikiem + składniki (`AIR_NORMS`) z paskiem „ile z normy” WHO.
  Testy `__tests__/weatherPanel.test.ts`.

- **Ustawienia — przeprojektowany wygląd wierszy (2026-11-01)**, user zrzutem
  ekranu sekcji Finanse: "nie rozróżniam nazwy kategorii od podkategorii, oraz jak
  coś jest pozwoleniem żeby miało symbol... albo toggle jak w ustawieniach
  telefonów". `SettingsItem` (`app/settings.tsx`) ma teraz, obok `'action'`/`'value'`:
  - **`kind: 'switch'`** — `Toggle` (`src/components/design/Toggle.tsx`,
    2026-11-02; był tu natywny `Switch` z kolorowym `trackColor`, zamienione na
    monochromatyczny komponent 1:1 ze spec's `.tog`, patrz §"REDESIGN RDZENIA
    UI" wyżej) dla stanów które appka faktycznie zna i kontroluje:
    `haptics-enabled`, `bank-enabled`, `bank-auto-all`. Cały wiersz jest
    tappable (woła ten sam handler co `Toggle` bezpośrednio), nie tylko sam
    suwak.
  - **`permission: true`** (tylko na `'action'`) — odznaka "Zgoda" + ikona tarczy
    (`ShieldCheck`) przy akcjach prowadzących do EKRANU SYSTEMOWEGO (dostęp do
    powiadomień, optymalizacja baterii, dokładne alarmy) — appka nie ma jak
    programowo sprawdzić/zmienić stan takiego uprawnienia bez nowego natywnego
    modułu (do rozważenia później, nie teraz — to był świadomy wybór niższego
    ryzyka niż dorzucanie kolejnego natywnego modułu w tej samej rundzie), więc
    wizualne oznaczenie zamiast udawanego/mylącego stanu.
  - **`tier: 'sub'`** — wcięty, mniejszy wiersz pod rodzicem (np. 4 wiersze pod
    "Powiadomienia z banku", widoczne tylko gdy włączony) — odpowiada na "nie
    rozróżniam kategorii od podkategorii".
  - **`item.description` NARESZCIE się renderuje** jako podtytuł pod etykietą —
    wcześniej istniało WYŁĄCZNIE do wyszukiwania (dopasowanie tekstu w pasku
    szukania), nigdy nie było widoczne na ekranie, mimo że dla wielu wierszy
    niosło realny stan ("WŁĄCZONE"/"N czeka" itp.) — to był WIĘKSZY powód "nie
    widzę różnicy między wierszami" niż sam brak wcięcia. Zasada na przyszłość:
    `description` ZAWSZE jest widoczne, pisz je z myślą o tym, nie tylko pod kątem
    wyszukiwarki.
  Wzorzec do naśladowania przy nowych sekcjach: prawdziwy toggle → `kind:'switch'`,
  prowadzi do systemowego ekranu zgody → `permission: true`, zależy od innego
  wiersza wyżej → `tier: 'sub'` (i warunkowe dodanie do listy jak już robi Finanse).
- **Wibracje — ZROBIONE (2026-11-01)** — JEDEN globalny toggle w Ustawieniach →
  Ogólne (`utils/haptics.ts`) + od 2026-11-15 „Siła wibracji” lekka/średnia/mocna
  (`haptics_strength_v1`, domyślnie średnia: `haptic.tap` = Medium, bo Light na
  Androidzie ledwo czuć), nie per-ekran (jeśli jakiś ekran okaże się zbyt
  "wibrujący", wyciszamy to w kodzie tego ekranu, nie dodajemy osobnego
  przełącznika w UI). Na razie wpięte tylko w Finanse (Faza 2.6, §FINANSE) —
  kolejne ekrany (Zadania/Daily/Dashboard) dostają haptykę gdy ktoś realnie tam
  doda nowe, warte potwierdzenia interakcje, nie z wyprzedzeniem.
- **Powiadomienia** — do zaprojektowania: zwykłe vs. "ciekawsze" typy (full-screen
  przypomnienie blokujące do odhaczenia, jak budzik) + integracja z trybem focus
  Pupila/roślinki. Patrz rozmowa 2026-10-26 w historii sesji po szczegóły wykonalności
  (Android full-screen intent — wymaga więcej niż goły `expo-notifications`,
  prawdopodobnie `notifee` albo custom native code).
  Sandbox testowy w `app/settings.tsx` sekcja "Alerty" (`app/alert-test.tsx` + `src/
  hooks/useNotifeeAlertLaunch.ts` + `plugins/withFullScreenAlert.js`/`src/services/
  lockScreen.ts`) — 4 warianty testowe, oba diagnostyczne przyciski niżej oznaczone
  `permission: true` (patrz "Ustawienia — przeprojektowany wygląd wierszy" niżej) —
  **2 przyciski diagnostyczne (2026-11-01)**:
  "Optymalizacja baterii" (`notifee.isBatteryOptimizationEnabled`/
  `openBatteryOptimizationSettings`/`openPowerManagerSettings` dla OEM-specific
  autostart) i "Dokładne alarmy" (`notifee.openAlarmPermissionSettings`) — dodane po
  tym jak test "za 5 min (OLED)" nie odpalił się w ogóle, mimo że identyczny
  mechanizm za 5s działał: na Androidzie 12+ `allowWhileIdle` NIE gwarantuje
  dokładnego alarmu jeśli appka ma włączoną optymalizację baterii — system cicho
  degraduje/opóźnia zamiast rzucić błędem, więc log pokazuje "sukces" mimo że nic
  finalnie nie przyjdzie. Obie zgody appka może tylko POPROSIĆ o (systemowy
  dialog/ekran), nie włączyć sama — stąd przyciski, nie automatyczny fix w kodzie.
  Kanał `expo-notifications` 'alerts-max' zbumpowany do `alerts-max-v2` (brak
  dźwięku zgłoszony przez usera — ten kanał, w odróżnieniu od notifee'owego, nigdy
  wcześniej nie był wersjonowany, mimo że kanały są niemutowalne po utworzeniu).
  **Nadal nierozwiązane**: brak dźwięku w wariantach notifee mimo dwukrotnego już
  bumpowania kanału (`-v3`) — najbardziej prawdopodobna przyczyna to coś PO stronie
  urządzenia (głośność powiadomień/dzwonka wyciszona, albo brak ręcznie przyznanego
  dostępu "Nie przeszkadzać" mimo `bypassDnd` w kodzie), nie kod — do zweryfikowania
  na urządzeniu przed kolejną próbą w kodzie.
  **Fix (2026-11-01, user: "czasami ekran otwiera się 2 razy")** —
  `useNotifeeAlertLaunch.ts`'s `goToAlert` zmienione z `router.push` na
  `router.replace`. Root cause: `sendNotifeeAlert` z `includeInstant=true` wysyła
  DWA powiadomienia na jeden tap (natychmiastowe + opóźnione), oba z tym samym
  `data:{route:'alert-test'}` — każde osobno mogło odpalić
  `onForegroundEvent`/`onBackgroundEvent` i osobno zepchnąć nowy wpis na stos
  nawigacji (`push`), więc user widział dwa nałożone na siebie ekrany alarmu.
  `replace` podmienia szczyt stosu zamiast go nakładać — powtórne wywołania zlewają
  się w jeden ekran.
- **Logowanie (wymagane od razu)** — 2026-10-28, user: "wymagaj logowania Google od
  razu". W przeciwieństwie do sapp (sesja anonimowa cały czas, Google Sign-in tam
  tylko dla Google Calendar API, nigdy nie dotyka Firebase Auth), sapp2 NIE wpuszcza
  nigdzie bez zalogowanego Firebase-usera:
  - `app/_layout.tsx` (`useAuthGate`) — bramka: `useSegments()[0] === 'login'` +
    `useAuthUser()` (`src/hooks/useAuthUser.ts`) decydują czy przekierować na
    `/login` czy na `/`. Start (2026-12-15): bez osobnego ekranu ze spinnerem — natywny splash trzyma się
    (`SplashScreen.preventAutoHideAsync` w `_layout.tsx`), pod nim `components/design/BootIntro.tsx` z tym samym
- **Czcionki przed pierwszym ekranem (2027-01-02)**: `app/_layout.tsx` nie montuje ekranów, dopóki `useFonts` nie skończy (bezpiecznik 2,5 s, nie w przeglądarce). Inaczej Android mierzył tekst zastępczą czcionką i ucinał końcówki.
    logo 200 dp (= `imageWidth` splasha); gdy `initializing` = false, zdejmuje splash i rozkłada pasy „S”, odsłaniając
    appkę; długi start (>2,5 s) → pasy pulsują. Zmieniając splash/logo w app.json, zmień `SPLASH_LOGO_DP`.
    **Animacja startu do wyboru (2027-01-02):** `animStore.intro` (`utils/introArt.ts` `introKind`: „z motywem” = pasy / gwiazdy / zwierzak),
    sceny w `components/design/IntroScenes.tsx` na jednej wartości `t`, podgląd w Ustawieniach `IntroPreview.tsx`. Nowa scena: dopisz `IntroPref`,
    `INTRO_MS`, `sceneBase` i komponent; pierwsza klatka zawsze = logo na czarnym tle.
  - `app/login.tsx` — jedyny ekran dostępny bez usera, przycisk woła
    `signInWithGoogle()` (`src/services/googleAuth.ts` — JEDYNE miejsce które realnie
    robi `signInWithCredential` do Firebase; test Diagnostyki w `app/settings.tsx`
    woła samo `GoogleSignin.signIn()`, bez linkowania, bo sprawdza tylko konfigurację
    Google Cloud/Firebase Console).
  - `src/utils/userData.ts` (`userCol`/`userDoc`/`requireUid`) — jedyna droga do
    Firestore per-user (`users/{uid}/...`), bez anonimowego fallbacku jak w sapp.
    Każdy przyszły serwis (kalendarz, finanse) idzie przez to, nie przez gołe
    `collection(db, ...)`.
  - "Konto" w Ustawieniach (e-mail + Wyloguj) — żeby logowanie nie było dead-endem.

### Profil (2026-11-17)
- `store/profileStore.ts` (`profile-v1`: name, birthDate `YYYY-MM-DD`, heightCm, `t`) — sync w docu
  `prefs` (pole `profile`, newer-wins), rehydrate w `cloudBackup`. Helpery: `utils/profile.ts`
  (`ageOn`, `nextBirthday` — 29.02 → 28.02 w roku nieprzestępnym, `bmi`, `bmiLabel`).
- Edycja: `components/profile/ProfileSheet.tsx` (Ustawienia → Profil i konto). Konsumenci: Dashboard
  (urodziny w osi eventów, ≤14 dni), `BodySheet` (BMI + wiek). Nowe pole profilu → dodać tu i w
  `prefs.isEmpty` w cloudSync.

### Humor — statystyki (2026-11-18)
- `utils/moodStats.ts` (czyste, `__tests__/moodStats.test.ts`): `dailyMood` (dzień = średnia wpisów),
  `moodSummary` (30 dni vs poprzednie 30), `lastDays`, `weekdayMood`, `yearPixels`, `moodLinks`
  (sen ≥7 h, kroki ≥8000, wydatki > mediana, dzień bez wydatków, słodycze, weekend — min. 3 dni
  po obu stronach; wydatki bez stałych i przelewów własnych), `tagMood`.
- Widok: `components/mood/MoodStatsSheet.tsx` — mini przycisk (ikona wykresu) w kaflu Humor w Daily;
  reszta kafla dalej otwiera MoodModal. Dane: moodStore, expenses (prop z Daily), collectionStore.healthLog.

### Rekordy — źródło (2026-11-18)
- `Rec.ids` (transakcje, które dały wynik) i `Rec.detail` (opis źródła) w `utils/records.ts`; CollectionSheet
  pokazuje je w szczegółach kafla, transakcje otwierają AddExpenseModal (LazyMount w RecordsView).
- `bigExpense`, `daySpend` i `MonthCard.biggest` (top 3) liczone z food+variable — bez stałych opłat.

### S-Pen (2026-11-18)
- `store/penStore.ts` (`pen-v1`, lokalnie): fingerScroll, buttonEraser, stylusSeen. Ustawienia → „Notatki i S-Pen”.
- `plugins/withStylus.js` → StylusState/StylusModule/StylusPackage + override dispatchTouchEvent w MainActivity.
  JS: `NativeModules.Stylus?.isButtonDown?.()` w DrawingCanvas (onBegin kreski).
- Uwaga: komentarze w szablonach Kotlina w pluginach NIE mogą mieć backticków (to template stringi JS).

### Humor — zachęta (2026-11-18)
- `utils/moodReminder.ts` (moodStreak, planMoodReminders — czyste, testy), `services/moodReminders.ts`
  (triggery notifee `mood-rem-YYYY-MM-DD`, akcje `mood-q-N` w tle, addQuickMood), `store/moodReminderStore.ts`,
  `hooks/useMoodReminderSync.ts` (w _layout). Kafel Humor w Daily: szybkie kropki + seria.

- **Humor i zadania razem (2026-12-25)** — `utils/eveningPlan.ts` `eveningPlans` (czyste, testy): gdy dziś brakuje
  obu, jedno powiadomienie `mood-rem-*` o godzinie humoru z zadaniem w drugiej linijce; gdy jednego, przychodzi samo to
  jedno. Przełącznik: Ustawienia → Powiadomienia (`moodReminderStore.together`). `syncMoodReminders()` przelicza OBA —
  nie wołaj `syncTaskNudges` osobno.

### Praca — karta główna (2026-12-25)
- `app/work.tsx` `hero` + `Corner`: etat i praca godzinowa w jednym układzie (kwota w lewym górnym, stawka w prawym,
  godziny z paskiem, na dole zarobione do dziś / następna wypłata i rok). Stuknięcie godzin = zmiany bieżącego
  miesiąca, więc „Kolejne miesiące” zaczynają się od następnego. Wypłaty: `payRows`, kwota po lewej; „licz do stawki” i
  „zmiany z tego miesiąca” w `PayMonthSheet` (stuknięcie wiersza).

### Dashboard — szczegóły wydarzenia (2026-11-30)
- `components/calendar/EventDetailSheet.tsx` — kafel „Najbliższe” (prawy górny) i kafel „Odliczanie” (gdy wybrane)
  otwierają to samo okno: jedna pogrubiona liczba z sekundami (tyka co sekundę, gdy okno otwarte) do startu, w trakcie „trwa · do końca” + pasek postępu,
  po końcu „ile temu” (`utils/countdown.ts`), kiedy + ile trwa, notatka (`CalendarEvent.description`), „Tego dnia”
  (stuknięcie przełącza okno), akcje: Odliczaj do tego / Zmień odliczanie (→ wybór), Edytuj (`openEventEditor`),
  W kalendarzu (Zadania). Akcje otwierające inne okno idą przez `onClosed`. Wybór „Odliczanie do…” pogrupowany po
  dniach (`countdownDays` w `app/(tabs)/index.tsx`: nagłówek dnia + dziś/jutro/za N dni, godzina po lewej, tag jako pigułka).

### Zadania — wieczorna zachęta (2026-11-29)
- `utils/taskNudge.ts` (`planTaskNudges`, `nudgeText`, `pickNudgeTask` — czyste, `__tests__/taskNudge.test.ts`):
  o hh:mm (domyślnie 20:00) tylko w dni bez odhaczonego zadania i gdy są zadania w toku. Dziś: „Seria N dni — zrób
  jedno zadanie” (seria z `doneStats`) + podpowiedź (zaplanowane na dziś → po terminie → rozpoczęte kroki → z
  terminem → najstarsze); kolejne dni ogólnie (treść odświeża się przy każdej zmianie zadań). `services/taskNudge.ts`
  (triggery `task-nudge-YYYY-MM-DD`, kanał `task-nudge-v1`, `route: 'tasks'` + `taskId`), `store/taskNudgeStore.ts`
  (`task-nudge-v1`, lokalnie), `hooks/useTaskNudgeSync.ts` (w _layout), krok w `backgroundRefresh`, DELIVERED w tle →
  `dropTaskNudgeIfDone`. Ustawienia → Powiadomienia → „Zachęta do zadań” + godzina.

## ZEGAREK: PRACA, HUMOR, TĘTNO (2026-11-21)

- **Licznik zarobków:** snapshot `work` = `utils/wearSnapshot.ts` `wearShifts` (pracodawcy w trybie kalendarza,
  wydarzenia pracy od wczoraj do jutra, godziny z tytułu `shiftClockRange`, stawka `computeWorkRate` — ta sama co
  w Finansach → Praca). Czasy bezwzględne (ms), więc zegarek liczy sam, także bez telefonu. `MainActivity`
  `renderWork`/`updateTicker` (Handler co 100 ms tylko gdy appka na wierzchu; przekroczenie startu/końca zmiany
  = przebudowa widoku). Przed zmianą: „Praca dziś/jutro hh:mm–hh:mm, zarobisz ≈ X zł”.
- **Humor:** `wear/…/MoodPadActivity.kt` — pad przyjemność (X, kolor) × energia (Y, poświata), wartości ciągłe
  jak `MoodPad.tsx`. Zapis = DataItem `/sapp2/mood/<id>` {id, mood, energy, date, t} + lokalna kopia `mood_local`
  (lista na zegarku pokazuje wpis od razu). Telefon: WearListenerService → `wear_mood_queue.json` i usuwa DataItem;
  `services/widgetToggleDrain.ts` `drainMood` (przy starcie/powrocie appki) → `utils/wearMood.ts` → moodStore
  (id `w_<id>` = bez dubli). Snapshot `mood` = `wearMoodToday` (liczba wpisów dziś + ostatni).
  Ograniczenie: dopóki appka na telefonie nie zostanie otwarta, wpis z zegarka nie kasuje przypomnienia 21:00.
- **Tętno:** `SensorManager` TYPE_HEART_RATE, uprawnienie BODY_SENSORS (prośba po stuknięciu w wiersz), czujnik
  włączony tylko między onResume/onPause. Nie jest wysyłane do telefonu.

## NAZWA: Sapp (2026-11-25; 2026-11-21–25 była SOEN)

Widoczna nazwa appki = **Sapp** (S od Sokki + app; user 2026-11-25: "SOEN ciężko wymówić, Sapp jest szybkie i
nawiązuje do Sokki Eltanin"): `app.json` name / web.name, `public/manifest.json`, ekran logowania, Ustawienia,
zegarek (etykieta, nagłówek, kafelek), nazwa usługi powiadomień banku, powiadomienie strażnika, plik CSV `sapp-…`.
Etykieta pod ikoną (telefon, zegarek) zmienia się dopiero z nowym APK; teksty w appce i PWA od razu.
CELOWO bez zmian (zmiana zepsułaby aktualizacje/dane/parowanie): `com.sokki.sapp2`, slug i scheme `sapp2`
(deep linki widgetów), adres PWA `/sapp2/`, ścieżki Data Layer `/sapp2/…`, `app: 'sapp2'` w plikach kopii,
id zadania w tle `soen-background-refresh` (zarejestrowane w systemie), nazwy plików/klas w kodzie.

## CZAS Z TELEFONEM (2026-11-22)

User: „zamiast #JedzeniePerMiesiąc statystyki użycia innych aplikacji, ilość włączeń telefonu… po otwarciu
więcej szczegółów”. Rząd Dashboardu `screen` (utils/dashboardLayout.ts) — `food` zostaje, domyślnie ukryty
(`DEFAULT_HIDDEN`; stary zapisany układ: `migrateLayoutV1`, persist version 1 w dashboardLayoutStore).
- **Natywnie:** `plugins/withUsageStats.js` → moduł `UsageStats` (hasAccess, openAccessSettings, getDays,
  getIcons). Uprawnienia PACKAGE_USAGE_STATS (+ tools:ignore) i QUERY_ALL_PACKAGES (nazwy/ikony appek od Androida
  11) dodaje plugin w manifeście. Dzień liczony ze zdarzeń: ACTIVITY_RESUMED/PAUSED/STOPPED (per aktywność, sesja
  bez wcześniejszego wznowienia liczona od OSTATNIEGO WŁĄCZENIA EKRANU (15) albo do wyłączenia (16) — v1 liczyło
  od północy → „17 h 19 min” w środę), ekran wył. (16) zamyka sesje, odblokowania = KEYGUARD_HIDDEN (18),
  włączenia ekranu = 15. Bez ekranu głównego (HOME) i paska systemu. Czasy appek, suma i godziny = SCALONE
  przedziały (dwa okna/aktywności naraz nie liczą się podwójnie). **Wersja liczenia** `version()` (sync, =2) +
  `v` w dniu: `daysToFetch(..., version)` pobiera ponownie dni z niższym `v` (stary APK → 1 → nic). Zmiana
  sposobu liczenia = podbij wersję w pluginie, a ostatnie 7 dni przeliczy się samo.
- **JS:** `utils/screenTime.ts` (czyste: fromRaw, kategorie — znane pakiety przed ApplicationInfo.category,
  vsUsual = porównanie z poprzednimi dniami DO TEJ SAMEJ GODZINY, daysToFetch, merge), `store/screenTimeStore.ts`
  (`screen-time-v1`, 90 dni; ikony osobno w `cache-app-icons-v1` — prefiks `cache-` = poza kopią),
  `services/screenTime.ts` (refresh: dziś + niepełne dni tygodnia, limit 60 s), `hooks/useScreenTimeSync.ts`
  (start, powrót do appki, co 5 min). Komputer: doc `screen` w cloudSync (telefon pisze, web czyta, 35 dni).
- **UI:** kafel w `ui/DashboardScreen.tsx` (`ScreenTileBody`: dziś, odblokowania, % vs zwykle, tydzień, 3 appki;
  stany noModule / noAccess / empty), szczegóły `components/screen/ScreenTimeSheet.tsx` (dni strzałkami, liczby,
  godziny, kategorie, appki, 7 dni). Ustawienia → Połączenia → „Dostęp do danych o użyciu”. Humor: zależność
  „Ponad X h z telefonem” (`moodLinks(..., screen)`).

## NOTATKI: KURSYWA, WIDGET Z FORMATOWANIEM, ZNIKAJĄCE LINIE (2026-11-22)

- Kursywa = osobne pliki czcionki (`Inter_500Medium_Italic`, `Inter_800ExtraBold_Italic`, ładowane w _layout);
  `runTextStyle` wybiera fontFamily zamiast fontStyle (Android ignoruje fontStyle przy własnej czcionce).
- Widget „Notatka”: `widgetText(text, runs)` (utils/widgetNote.ts) daje tekst + `spans` [s,e) z b/i/u, kolorem,
  zakreślaczem (format #AARRGGBB) i mnożnikiem rozmiaru; provider (plugins/withNoteWidget.js `styled`) robi z nich
  SpannableStringBuilder.
- Edytor na Androidzie: po zmianie tekstu/stylu `relayout()` (szerokość pola −1 px na 32 ms) — obejście
  nieprzerysowanych linii w natywnym polu z wieloma spanami.

## JEDNA DOBRA RZECZ Z DNIA (2026-11-22)

User: „podać jedną pozytywną rzecz z dnia (obniża stres i szanse na depresję)”. Osobno od humoru (można bez humoru):
`store/goodThingsStore.ts` (`good-things-v1`, jeden wpis na dzień, id `g_<data>`, pusty tekst = usunięcie),
sync `sync_good` (cloudSync listBinding), kopia automatycznie. Czyste: `utils/goodThings.ts` (goodList, goodStreak,
goodMemory — stara rzecz sprzed ≥3 dni, stała w ciągu dnia; isRoughDay — średni humor < 2,6).
UI: kafel w Daily (ostatni rząd) → `components/mood/GoodThingSheet.tsx` (dzień + lista, stuknięcie = edycja dnia);
pole w `MoodModal` (zapis do tego samego store'a) + „✦” w pamiętniku; `MoodStatsSheet` karta „Dobre rzeczy” +
zależność `moodLinks(..., goodDates)`; wyszukiwarka (`HitKind 'good'` → `/daily?good=<data>`); treść przypomnienia
21:00 wspomina dobrą rzecz.

## DANE Z TELEFONU NA KOMPUTERZE — SCALANIE ZAMIAST ZASTĘPOWANIA (2026-11-22)

User: „na komputerze czasami w ogóle się nie pokazują — ostatnio zaczytane z datą, aktualizowane, żeby nie było pusto;
historie zapisywać”. Docs `devices` i `screen` w cloudSync mają `mergeFirst` + `set` scalające:
- bateria: `useDeviceBatteryStore.mergeRemote` (nowszy odczyt telefonu/zegarka wygrywa, historie sumowane
  `mergeBatLogs`: 30 dni, starsze niż 2 doby przerzedzone do 30 min, zmiany ładowania zostają, max 1500);
  `setLogs` z natywnego pliku (~4 dni) też DOPISUJE, nie zastępuje — pusty plik po reinstalacji nic nie kasuje;
- czas z telefonem: `useScreenTimeStore.mergeRemote` (mergeScreenDays) — telefon po reinstalacji odzyskuje dni z chmury;
- `DocSync` przy starcie: obie strony z danymi + plan „push” → najpierw `apply` (suma), potem push sumy.
Komputer: brak ostatniego odczytu → ostatnia próbka z historii (`useDeviceBatteries`); na kaflu Baterie zawsze wiek
odczytu; w panelu czasu z telefonem „stan na …”.

## SAMOPOCZUCIE + BÓLE Z LUDZIKIEM (2026-12-21)

User: „rano jak się spało i samopoczucie zamiast humoru (humor od 12:00); kafel Kroki mniejszy, humor rozszerzyć i podzielić na Humor i Samopoczucie; formularz z ludzikiem (kobieta/mężczyzna z profilu) — najpierw obszar, potem konkretna część albo cały obszar; przedłużanie bólu, rodzaj bólu; mały przycisk z historią jak w humorze”.
- Model `types/wellbeing.ts`: `WellDay` (id `w_<data>`: `sleepQ` 1..5, `feel` 1..5, `symptoms`, `note`) i `Pain` (epizod: `area` + `part` (null = cały obszar) + `side` dla części parzystych, `kinds`, `days` data → siła 1..5, `endedAt` = „przeszło”). `BODY_AREAS` (12 obszarów, część z `sex` tylko dla K/M, `g` = rodzaj do „lewy/lewa/lewe”), `PAIN_KINDS`, `SYMPTOMS`.
- Logika `utils/wellbeing.ts` (testy `__tests__/wellbeing.test.ts`): trwający ból = bez „przeszło” i ostatni wpis ≤ 3 dni (`PAIN_STALE_DAYS`), `extendPain` („nadal boli” = wpis dziś, siła jak ostatnio), `painByDate` (najmocniejszy ból dnia — do Wzorców), `painLabel`, `isMorning`/`MOOD_FROM_HOUR` = 12.
- Store `store/wellbeingStore.ts` ('wellbeing-v1'): `setDay`, `addPain` (to samo miejsce, które trwa → przedłuża zamiast dublować), `stillHurts`, `painGone`, `clearPainDay`. Sync `sync_wellbeing` + `sync_pains` (cloudSync, porządek `cleanWellDays`/`cleanPains`), kopia (`BACKUP_PARTS` 'wellbeing'), `allStores`.
- UI: `components/wellbeing/BodyMap.tsx` (SVG z prostych kształtów, każdy obszar = ścieżka do stuknięcia; przód: lewa strona ekranu = prawa ciała, podpisy L/P; ból = czerwień wg siły), `WellbeingSheet.tsx` (zapis od razu: sen, samopoczucie, „Nadal boli?” z siłą i Nadal/Przeszło, ludzik → części → strona → rodzaj → siła → Dodaj ból, objawy, notatka; `date` = edycja dnia z historii), `WellbeingHistorySheet.tsx` (średnie 30 dni, epizody bólu z paskami siły i usuwaniem z Cofnij, dni → edycja), `WellbeingTile.tsx`.
- Daily: rząd Kroki (1 kolumna, `Tile span` może być 1,5) | Samopoczucie (1,5) | Humor (1,5). Rano bez wpisu Samopoczucie ma zieloną ramkę i 5 kropek = jakość snu jednym stuknięciem (potem formularz). Humor przed 12:00 bez wpisu: „Od 12:00”, stuknięcie = statystyki humoru. Moduł 'mood' = „Humor i samopoczucie”. Link `/daily?wellbeing=1` otwiera formularz.

## WZORCE ZACHOWAŃ + KATEGORIE APPEK (2026-11-22)

User: „sensowne porównanie danych i schematy zachowań — mniej energii, więcej słodyczy jak więcej pracuję, rozrywka
w telefonie a słodycze/zakupy; oznaczyć appki, które to rozrywka”.
- `utils/insights.ts` (czyste, testy): `buildDays` (dzień → humor, energia, sen, kroki, wydatki bez stałych, słodycze
  i przekąski, fast food, zakupy zmienne, godziny pracy, telefon/rozrywka/odblokowania/noc, dobra rzecz),
  `PAIRS` (wybrane pary przyczyna → skutek, `lag` 1 = skutek dzień później), `SPLIT` (progi: praca ≥3 h vs 0, sen 7 h+
  vs <6,5 h, kroki 8000+ vs <5000; telefon = mediana), `computeInsights` (≥4 dni w grupie, d Cohena ≥0,3 + minimalna
  różnica bezwzględna, sortowanie siła × √n), zdania po polsku. `hooks/useInsights.ts` zbiera dane (90 dni bez dziś).
- UI: kafel „Twoje wzorce” w Daily (nad Ciekawostką), `components/insights/InsightsSheet.tsx` (filtry, karta = zdanie +
  2 paski, siła, liczba dni; stan pusty = ile dni jakich danych).
- Kategorie appek: `store/appCategoryStore.ts` (`cats`, `fun`, sync w doc `prefs`), `catOf(a, prefs)`, `isFun`,
  `FUN_CATS` = społeczności/wideo/gry; w `ScreenTimeSheet` stuknięcie appki → `AppCatPanel` (POPUP — Modal na
  środku, 2026-11-22). Układ panelu (2026-11-22, user: „za dużo kafelków”): pasek 3 liczb (`Stat`: odblokowania,
  rozrywka, otwarcia appek) → `components/screen/DayChart.tsx` (2026-11-22, user: „zaznaczyć na wykresie, nie pisać
  na dole”): od pierwszej używanej godziny (max 8:00; od 0:00 tylko gdy była noc) do 24, wysokość 130, szczyt
  pomarańczowy (opis w legendzie), noc 0–6 jako pole tylko gdy coś w niej było, linia „zwykle” (`avgHours` z 14 dni),
  kreski „pierwsze odblokowanie” i „teraz”, odblokowania pod osią; pod wykresem 2 linijki (najdłużej, min na
  odblokowanie + ekran ×) → kategorie → appki (paski BIAŁE, bez kolorów kategorii) → 7 dni; wykres godzin `HourChart` (minuty nad słupkiem, godziny co 2, odblokowania na godzinę z
  natywnego `uh` — od nowego APK, stuknięcie = dokładny przedział).

**Psychiczne osobno, fizyczne osobno + ludzik 3D (2026-12-21, user: „sen i humor i wszystko, co jest odczuciem psychicznym, w jednym miejscu, a fizyczne osobno”; „ludzik w 3D, zaznacza się na ludziku i idziesz głębiej: całe ciało → głowa → zęby → które bolą; pomyłka = wstecz albo gest; rodzaj, nasilenie, od kiedy; ból ustaje, chyba że przy następnym wpisie potwierdzisz”).** Zastępuje opis UI wyżej:
- Daily: Kroki (1) | **Samopoczucie** (1,5; dawny Humor) | **Ciało** (1,5). Samopoczucie rano bez humoru: „Jak się spało?” + 5 kropek = `WellDay.sleepQ` (zielona ramka), po ocenie „Sen: dobrze · stuknij, by zapisać humor”. Stuknięcie kafla ZAWSZE otwiera zapis (`MoodModal`: sen na górze, humor), także rano — statystyki tylko pod małym przyciskiem (2026-12-21, user: „cały kafel prowadzi do statystyk, a nie do zapisu humoru”). Sen jest też na górze `MoodModal` (skala, data wpisu) i w `MoodStatsSheet` (karta „Sen”, 30 dni). Ciało (`components/wellbeing/BodyTile.tsx`): „Nadal boli?” / „Boli” / jak się czuje ciało, kropki tygodnia (czerwone = ból).
- Formularz `components/wellbeing/PainSheet.tsx`: „Nadal boli?” (otwarte zgłoszenia), ludzik `Body3D.tsx` (klatki z `scripts/body-render`, README tam; obrót palcem, stuknięcie = część z `src/data/bodyHit.json`), okruszki + „Wstecz”; systemowe wstecz cofa poziom (`AppBottomSheet` `onBack`: najpierw zamyka zgłoszenie, potem poziom, dopiero potem arkusz). Poziomy i mapowanie w `utils/body3d.ts`: ciało → głowa/szyja (`head`), tułów (`torso`, obszar z ciała), ręka → dłoń, noga; usta → zęby (górna i dolna szczęka, wiele zębów, FDI). Na każdym poziomie „Cała głowa / Cała ręka…” i części bez miejsca na ludziku (`extraParts`: serce, płuca, ból miesiączkowy…). Bóle zaznaczone na każdym poziomie (`marksFor`/`painIn`). Zgłoszenie: strona (gdy część parzysta bez strony), rodzaj, siła, od kiedy (`SINCE_OPTS` → `Pain.since`), „Dodaj ból”. Potem jak się czuje ciało (`feel`), objawy, notatka.
- Model: `Pain.detail` (dłoń: `HAND_DETAIL`), `Pain.teeth` (FDI, `toothLabel`), `Pain.since`; część `mouth`. Zgłoszenie otwarte do potwierdzenia (`PAIN_STALE_DAYS` = 30 — tylko na zapomniane); zamknięcie formularza dziś = `closeUnconfirmed` (niepotwierdzone przeszły z datą ostatniego dnia z bólem). `samePlace` uwzględnia palec i zęby. Historia (`WellbeingHistorySheet`, tytuł „Ciało”) bez snu. Widok głowy (2026-12-21, user: „wzoruj się na porządnym modelu”) = skan Lee Perry-Smith (`scripts/body-render/head.html`, CC BY 3.0, podpis pod widokiem), części głowy + `cheekL/R` (policzek) i `chin` (broda). Objaw „napięcie / stres” usunięty (psychiczne = humor i jego tagi).
- Model ciała (2026-12-21, user: „lepszy model całego ciała … bez sutków i miejsc intymnych”): MakeHuman (CC0) zamiast manekina Mixamo — realne proporcje, dłonie, stopy, twarz; brodawki spłaszczone, krocze wygładzone. Kobieta i mężczyzna różnią się całą bryłą; ręce/nogi/dłonie z kobiecego. Szczegóły i odtworzenie: `scripts/body-render/README.md` (`mh.js`). Arkusze zamykają się zjazdem o wysokość okna (`AppBottomSheet`, wcześniej 80 px i nagłe zniknięcie).
- Narządy (2026-12-21, user: „przełącznik widoku ciała: skóra, narządy, mięśnie”): w widoku tułowia `PainSheet` ma przełącznik Skóra/Narządy (`switchView` podmienia szczyt stosu, klatka obrotu zostaje — ta sama kamera). Widok `organs` (`organs-f/m`, BodyParts3D CC BY-SA, podpis pod widokiem) → `ORGAN_PLACE` w `utils/body3d`: narząd zapisuje się jako zwykłe miejsce (obszar + część, np. `belly/liver`, nerka = `lowerBack/kidney` + strona), więc ból żołądka ze skóry świeci też na narządzie. Części z `organ: true` (`types/wellbeing`) nie są przyciskami pod ludzikiem. Mięśnie = trzecia warstwa tego przełącznika (niżej).
- Warstwy Skóra / Narządy / Mięśnie (2026-12-21, user: „przełącznik widoku ciała: skóra, narządy, mięśnie”) na poziomie całego ciała i tułowia: `LAYERS`/`layersOf` w `utils/body3d` (body ↔ organsBody ↔ muscles, torso ↔ organs ↔ musclesTorso; ta sama kamera, obrót zostaje). Na całym ciele w narządach/mięśniach stuknięcie od razu daje miejsce (bez zagłębiania). Mięśnie: 29 grup malowanych na skórze MakeHuman (`classifyId` view 6 w `render.html`) → `MUSCLE_PART` (np. biceps = `armL/biceps`, piersiowy = `chest/pec` + strona); części z `muscle: true` w `types/wellbeing`. Ból mięśnia świeci też na skórze (`MUSCLE_SKIN`: biceps → ramię, pośladkowy → pośladek…). Rodzaj „zakwasy” (`doms`) — epizod sam się zamyka, jeśli nie potwierdzisz przy kolejnym wpisie.
- Zaznaczenie na ludziku (2026-12-21, user: „spikselowane” → „bez białej otoczki, miękki gradient, trochę wylewa się za krawędzie — że ból się rozszerza”): `regionSpots` = elipsa na każdą spójną część (środek i osie z kowariancji kratek mapy, ×1,3), w `Body3D` wypełniona gradientem radialnym `painSpot` (wybrane mocniej, bóle wg siły słabiej). Od 2026-12-25 przycięta do sylwetki (`outlinePath` w `utils/body3d.ts`: obrys z mapy stukania, wygładzony; narządy i mięśnie biorą obrys skóry z tej samej kamery) — rozlewa się na sąsiednie części, nigdy na tło. Ten sam dzień: manekin GRAFITOWY (`shaded` 0x4f5159 w render.html/head.html), granice części jasne (`LINE` w sheet.js), żeby czerwień i błękit były wyraźne; zęby i narządy w swoich kolorach. Sam wygląd: `NOHIT=1 node sheet.js …`, można kilka procesów naraz (całość ~1 min).
- Formularz Ciało, układ (2026-12-21, user: „model ma być głównym; przełączniki pływające po prawej; samopoczucie na dole; po wskazaniu miejsca dodatkowy formularz; swędzi, nie tylko boli”): `PainSheet` = ludzik ~52 % wysokości okna z warstwami jako pływające przyciski (`LAYER_UI`) → „Trwa nadal?” zwarte wiersze (`OngoingRow`: Nadal / Przeszło, stuknięcie = edycja) → ciało, objawy, notatka. Stuknięte miejsce otwiera drugi arkusz `PlaceSheet` (strona, co czujesz, rodzaj bólu, siła, od kiedy; zamknięcie gestem zapisuje, „Anuluj” nie). Odczucie `Pain.sense` (`SENSES`: ból, swędzenie, drętwienie, sztywność, dyskomfort; brak = ból): tylko ból liczy się jako ból — `painByDate` (wzorce, dni z bólem), czerwień kafla i plam; reszta neutralnie (`softMarks`). Ten sam punkt z innym odczuciem = osobny epizod (`samePlace`).
- Daily z samopoczuciem (2026-12-21, user: „tamto skondensowane, bez pasków, tylko procentowe; Ciało rozszerzyć z podglądem co boli”): lewa kolumna = Miesiąc (`MonthPaceRows compact`: etykieta · kwota · % bez pasków, „Bez stałych” skrócone do „Bieżące”) nad Kroki + Samopoczucie; prawa = wysoki `BodyTile tall` z `BodyStill` (klatka przód/tył z większą liczbą plam; ból czerwony, reszta neutralna).
- Jakość klatek ludzika (2026-12-22, user: „zwiększ jakość modeli ciała”): `scripts/body-render/sheet.js` renderuje z gęstością 1,6 (głowa, dłonie, zęby 2) przez `window.PR` w render.html/head.html; `w`/`h`/`cell` w bodyHit.json zostają w jednostkach logicznych (mapa stukania liczona z mapy id w wyższej rozdzielczości). 16 klatek = 2 pliki po 8 (`key.webp`, `key.2.webp`, `Sheet.per`), każdy bok ≤ 4096 px; `Body3D` `Frame` montuje oba i pokazuje ten z bieżącą klatką (obrót bez mrugania). Kontury: maska + rozmycie 3×3 (gładkie, cieńsze). Szyja na ciele zaczyna się pod brodą (wcześniej kontur szedł przez usta). Razem ~5,3 MB.
- Oczy i dłonie ludzika (2026-12-22, user: „popraw oczy i dłonie”): siatka MakeHuman ma w oczodołach dziury — `mh.js` zwraca środek/promień brył `helper-l/r-eye`, render.html stawia tam kule z kolorami wierzchołków (twardówka jaśniejsza, tęczówka i źrenica w szarościach, patrzą w +z); w id-renderze to `eyeL`/`eyeR` (widok głowy) / `head` (ciało), jak uszy manekina. Palce (bez kciuka) lekko zgięte w pozie A — obrót kości wokół linii knykci (`CURL`), mapy stukania liczone z pozy spoczynkowej (`bindPos`), więc obszary bez zmian.
- Stopa i kończyny K/M (2026-12-23, user: „to co z ręką zrób ze stopami”; „przy facecie w widoku ręki kobieca pierś”): widok `footL`/`footR` (render.html view 7: kostka, pięta, grzbiet, podeszwa, łuk, przodostopie, paluch, palce 2–5; palce z łańcuchów stawów `l/r-toe-N` MakeHuman), wejście z nogi (stopa/pięta/palce → zbliżenie), miejsce = `legX` + `foot`/`toes`/`heel`/`ankle` + `detail` (HAND_DETAIL). Arkusze kończyn per płeć (`sheetKeys` → `${view}-${sex}`, głowa i zęby wspólne). „Narządy” na całym ciele = nowy poziom `organs` od brzucha (arkusz `organsBody` usunięty).
- Historia ciała = oś czasu (2026-12-21, user: „oś czasu na dole, na górze ten sam model; przesuwam oś, na niej moje zapisy”): `WellbeingHistorySheet` — na górze `Body3D` (widok ciała, obrót) z plamami wybranego dnia, pod nim karta dnia (bóle z siłą, ciało, objawy, notatka, „Edytuj” = PainSheet z `date`), statystyki i lista bólów; w stopce `BodyTimeline` (przewijana oś dni, środkowa kreska = wybrany dzień, kropki: ból kolorem siły, `SOFT` niebieski krążek = swędzenie itp., szara = tylko samopoczucie). Start na ostatnim dniu z zapisem.
- „Cofnij” bólów (2026-12-21, user: „jak niechcący coś zaznaczę, mogę to odznaczyć”): `wellbeingStore.withUndo(label, fn)` — migawka bólów, `fn`, potem `offerUndo` z `revertPains`/`changedPainIds` (utils/wellbeing). Użyte przy zapisie miejsca, Nadal, Przeszło, Usuń wpis. Wiersz „Trwa nadal?” z jedynym dniem = ten dzień ma „Usuń” zamiast „Przeszło”. Swędzenie, drętwienie… = `SOFT` (#60A5FA) na modelu, osi i kropkach. Ból „cały obszar” (bez części) świeci na całym obszarze w widoku obszaru (`painIn`).
- Auto w jasnym motywie (2026-12-21, user: „pod jednym kątem jest taki, a pod innymi ciemny”): obrót też z dziennego renderu (`CarSpin` `DAY_SHEET`, `<typ>-day-{rest,shade}.webp`), nie tylko klatka spoczynkowa; Klasyk bez zmian (nie ma dziennego).
- Zgłoszenie bólu (2026-12-21, user: „wskaźnik bólu z emotkami i paskiem zmieniającym kolor; rodzaj bólu poziomo przewijana lista z dodawaniem/usuwaniem własnego”): siła = `PainSlider` (buźka SVG — appka bez emoji — i pasek zielony→czerwony, `painColor`, nadal stopnie 1–5); rodzaje = `KindRow` w `PainSheet` (poziomy pasek, własne z krzyżykiem + „Cofnij”, „+ własny”). Własne: `wellbeingStore.customKinds` (etykiety), w `Pain.kinds` jako `c:<etykieta>` (`customKindId`/`kindLabel` — stary wpis czyta się po usunięciu rodzaju), sync w dokumencie `prefs` (`painKinds`). Zamknięcie `PainSheet` z wybranym miejscem zapisuje zgłoszenie (`addPain(true)`, bez wymogu strony) — wcześniej gubiło się.

**Wzorce z większej liczby danych (2026-12-21, user: „mamy sporo danych, a jak jakiegoś nie będzie, wzorce muszą być oparte na innych realnych danych: sen, appki, kiedy i jak często telefon, w jakich celach, praca a sen, wydatki, wypłata, humor”).** Nowe cechy w `utils/insights.ts`: `sleepQ` i `feel` (kafel Samopoczucie; `sleepQ` dnia D = noc przed D, przyczyny z dnia poprzedniego mają `lag` 1), `pain` (najmocniejszy ból dnia, 0 od pierwszego wpisu samopoczucia), `lateEve` (telefon 22–24), `social`/`video`/`games`/`chat` (minuty w kategoriach appek, `catOf` z ustawieniami usera), `payday` (wpływ „Wypłata” wg `incomeCategoryOf` + 2 kolejne dni, min. 2 wypłaty), `weekend`. ~50 nowych par, nowa grupa filtra `zdrowie` („Samopoczucie”). Pary bez humoru (weekend, wypłata, praca ↔ telefon/kroki, kroki → sen, wideo/gry → sen) dają wzorce, nawet gdy humoru nie ma. Dane zbiera `hooks/useInsights.ts`. Lokalizacji telefonu („gdzie używam”) appka nie zbiera — wymagałoby uprawnienia i nowego APK. Testy `__tests__/insightsMore.test.ts`.

**Sen rano (2026-12-24).** Opcja, domyślnie wyłączona: `moodReminderStore` `sleepOn/sleepHour/sleepMinute`, plan `planSleepReminders` (7 dni, tylko dni bez `sleepQ`), wysyłka razem z humorem w `syncMoodReminders` (osobny kanał `sleep-reminders-v1`), przyciski `sleep-q-N` → `quickSleepFromNotification` zapisuje sen dnia z id powiadomienia.

**Ciało we wzorcach (2026-12-22, user: „podłączyć pod schematy zależności na dashboardzie”).** `utils/wellbeing.ts` `bodyFeatOf`/`bodyFeatsByDate`: ból głowy (głowa: cała, czoło, skronie, czubek, potylica — bez zębów, oczu, uszu, zatok), plecy (górne, dolne, kark), nogi, osobno swędzenie (dowolne miejsce); drętwienie/sztywność nie wchodzą. Cechy `headache`/`backPain`/`legPain`/`itch` w `insights.ts` (0 od pierwszego wpisu, `well.body`), ~24 pary: sen/jakość snu/telefon/wieczór/noc/praca → ból głowy, praca/zmiana/telefon/kroki/sen → plecy, kroki (ten sam i następny dzień)/praca → nogi, słodycze dzień wcześniej/sen → swędzenie, oraz skutki (humor, energia, kroki, sen po swędzeniu). `wellFrom` liczy też wpisy samego swędzenia. **Brzuch i zęby (2026-12-23):** `bellyPain` (obszar brzuch z narządami, bez mięśni = zakwasy i bez miednicy), `toothache` (część `teeth`) + cechy zakupów `dairy`/`ready` (nabiał, dania gotowe z `foodSplitOf`); 17 par: jedzenie na mieście/nabiał (ten sam i następny dzień), słodycze dzień wcześniej, dania gotowe, sen, praca → brzuch; słodycze, sen → zęby; oraz skutki (humor, energia, sen). Wzorzec z dolegliwością jako skutkiem wymaga min. 5 dni z nią (`MIN_SYMPTOM_DAYS`) — pary bez wpisów nie wchodzą do korekty BH.

## ZEGAREK: OKRĄGŁY UKŁAD + PIERWSZY EKRAN (2026-11-22)

User: „dostosować wszystko pod koło; ekran główny podzielić — zamiast liczby zadań najbliższy event z odliczaniem jak
na Dashboardzie; tętno pisało »załóż zegarek« mimo założonego”.
- Snapshot `next` (utils/wearSnapshot.ts `wearNext`): 2 najbliższe wydarzenia z godziną (trwające też), tag z [XX]
  osobno, czasy w ms.
- `MainActivity.renderHero`: pierwsza „strona” = wysokość ekranu: zegar, w pracy licznik zarobków, inaczej tag +
  odliczanie (`countdown`) + kiedy + tytuł (+ „zarobisz ≈” gdy to zmiana) + „trwa · zostało”; na dole „▾ N do zrobienia”.
  `ArcView` nad listą = łuk postępu trwającego wydarzenia/zmiany wokół krawędzi. `updateHero` co 100 ms (koniec
  wydarzenia → następne).
- `curve()`: wiersze przy górnej/dolnej krawędzi mniejsze (−22%) i przygaszone; zadania, sekcje i kalendarz wyśrodkowane.
- Kafelek: najbliższe wydarzenie („za 2 h 15 min”, odświeżanie ~5 min) + liczba zadań.
- Tętno: „brak kontaktu” tylko gdy nie było żadnego odczytu (Samsung zgłasza NO_CONTACT na starcie pomiaru).

## SAMOWYSTARCZALNOŚĆ: PAMIĘĆ, STRAŻNIK, KOPIE, TESTY DAT (2026-11-25)

User: „co sugerujesz, żeby apka była samowystarczalna na długo” → „dawaj, ulepszaj”.
- **Pamięć**: `plugins/withAsyncStorageSize.js` (gradle `AsyncStorage_db_size_in_MB=512`, było ~6 MB → APK);
  `services/safeStorage.ts` — wszystkie store'y (`createJSONStorage(() => safeStorage)`); wartość > 400 tys. znaków
  (`utils/storageChunks.ts`) w kawałkach `klucz__cN` + znacznik `__chunks__:N` (najpierw kawałki, potem znacznik; brak
  kawałka = błąd, nie pusty stan). `readLogical`/`writeLogical` dla kopii (cloudBackup `collectEntries`/`applyEntries`),
  `storageUsage` dla Stanu appki. Reguła 11 w CLAUDE.md.
  Komputer: wartość > 60 tys. znaków → IndexedDB (`services/webBigStore.ts`), pod kluczem znacznik `__idb__:<zapis>` (nowy przy każdym
  zapisie, żeby druga karta dostała zdarzenie `storage`). Zapis przed końcem pierwszego odczytu czeka i przepada, gdy na dysku coś było.
  Nowy telefon: `cloudBackup.findOldPhoneBackup` + `restoreToNewPhone` (z `app/onboarding.tsx`): z kopii tylko store'y spoza
  `cloudSync.syncedStoreKeys()`, reszta z chmury; `DEVICE_KEYS` (utils/backupSnapshot.ts) nigdy. Nowy store lokalny wraca sam.
  Sieć: zawsze `utils/netFetch.ts` (limit czasu), nigdy goły `fetch`. Zmiana strefy: `services/dueReminders.ts` planuje wszystko od nowa.
- **Stan appki** (`utils/appHealth.ts`) + nowe wiersze: `bankCapture` (bank milczy dłużej niż max(4 dni, 4× mediana
  odstępów, `usualGapDays`)), `background` (tło stoi > max(1 dzień, 8× interwał)), `storage` (komputer warn 3,5 MB /
  bad 4,5 MB; telefon 300/450 MB). Ustawienia → Stan appki pokazuje je; `/settings?health=1` otwiera od razu.
- **Strażnik** (`utils/guardian.ts` czyste reguły, `services/guardian.ts`, `store/guardianStore.ts`): przy starcie (45 s)
  i powrocie do appki, max co 6 h; zgłasza sync/kopie/bank/tło/pamięć, gdy problem trwa ≥ 2 dni, przypomina ≥ co 3 dni;
  jedno powiadomienie (kanał „Stan appki — ostrzeżenia”, `route: 'health'`). Pomija świadome wyłączenia (sync wył.,
  brak folderu kopii). Wywołanie w `hooks/useAutoBackup.ts`.
- **Kopie**: chmura trzyma 2 wersje (`meta` + `meta_prev`, usuwana ta sprzed dwóch); automat NIE wysyła kopii, gdy dane
  skurczyły się o > 50% (błąd „Kopia wstrzymana” w dzienniku); raz w miesiącu próbne pobranie (`verifyBackupIfDue`);
  przywracanie: najnowsza uszkodzona → poprzednia. Pliki: tydzień, kilka wersji (`filesToPrune`) — bez zmian.
- **Przycinanie** (już było): czas z telefonem 90 dni, baterie 30 dni, log banku 150, dziennik błędów 100, kosz zadań 30 dni.
- **Testy dat**: `__tests__/timeTravel.test.ts` (przełom roku, 29.02, zmiana czasu); `jest.globalSetup.js` = strefa
  Europe/Warsaw dla wszystkich testów (CI w UTC nie zgubi błędów zmiany czasu).

## IKONY POGODY PIXEL ART — JEDNO ŹRÓDŁO (2026-11-24)

`src/data/pixelWeather.json` (sprite'y, palety, warstwy 12 scen, siatka 13×11) czyta appka (`utils/pixelWeatherIcon.ts`
→ `components/weather/PixelWeatherIcon.tsx`, wykresy 24 h / 7 dni) i plugin widgetu (`plugins/withWeatherWidget.js`
`pixelVectorXml`: vector drawable, jeden `<path>` na kolor, nazwy `wx_*` bez zmian, BEZ `setColorFilter`). Zmiana
rysunku w JSON = appka od razu (OTA), widget dopiero z nowym APK.

## WZORZEC DNIA NA DASHBOARDZIE (2026-11-24)

Kafel „Wzorce” nie pokazuje w kółko najsilniejszego: `utils/insightRotation.ts` `pickDailyInsight` — nowy wzorzec
(pierwszy raz widziany dziś, `store/insightSeenStore.ts`, lokalnie) ma pierwszeństwo i plakietkę „nowy”, inaczej rotacja
po dniach z wagami 3, 2, 1, 1… (silniejsze częściej). Pierwsze uruchomienie seeduje wszystkie jako stare (`markSeen`).

## WZORCE NA DASHBOARDZIE + STATYSTYKA (2026-11-22, druga runda)

- Lewy górny kafel Dashboardu = najsilniejszy wzorzec (`DashData.insight`), stuknięcie → InsightsSheet. Wymiany:
  przycisk w Finansach + wyszukiwarka (kafel i `nextMaintenance` usunięte).
- `computeInsights`: min. 14 dni (`minTotal`) i 5 w grupie, test t Welcha (`welchP`, niepełna beta) + korekta
  Benjaminiego–Hochberga q=0,1 po wszystkich przetestowanych parach (`bhPass`), |d| ≥ 0,4; „silny” d≥0,8 i p<0,01,
  „wyraźny” d≥0,5 i p<0,05.
- Daily: bez kafli wzorców i dobrej rzeczy. Dobra rzecz = pole w MoodModal W MIEJSCU notatki (stare notatki zostają
  w pamiętniku), w gorszy dzień „Pamiętasz?” pod polem; edycja starszych z kart w statystykach humoru i z wyszukiwarki
  (GoodThingSheet przez `/daily?good=`).

## NOTATKI: EKSPORT RYSUNKU + PANELE NARZĘDZI (2026-11-24)

- Przycisk „Udostępnij / Zapisz rysunek jako obraz” (Share2) w pasku rysowania. Kadr i SVG: `utils/drawingExport.ts`
  (`exportFrame`, `strokesSvg` — te same style kresek co ekran, tło strony, biały tusz na jasnej stronie → ciemny).
  Komputer: SVG → `<canvas>` → PNG (Web Share z plikiem albo pobranie). Telefon: niewidoczny `StrokesExport`
  (DrawingCanvas) → `toDataURL` → plik w cache (`expo-file-system/legacy`) → `expo-sharing` (NOWA zależność → APK;
  `require` w środku, stary APK = komunikat zamiast crasha).
- Panel pędzla zamyka się po wyborze rodzaju albo grubości; każda nowa kreska zamyka panel pędzla i kolorów.
- Płynność (te same zmiany): `AppBottomSheet` otwiera się sprężyną (`overshootClamping`), `Tile` wciska się sprężyną
  skali; `fixedHeight` w oknach z zakładkami (historia zadań, podsumowanie miesiąca, kolekcja, transakcje, baterie,
  wzorce, czas z telefonem).

## NOTATKI: CTRL+Z / CTRL+Y NA KOMPUTERZE (2026-11-24)

`app/note.tsx`: `undoStroke` / `redoStroke` (stos cofniętych kresek w refie, ważny dopóki nie narysujesz nowej) —
przycisk Cofnij i skróty Ctrl/Cmd+Z, Ctrl+Y, Ctrl+Shift+Z (listener `keydown` tylko na webie). W trybie tekstu, gdy
kursor jest w polu, Ctrl+Z zostaje przeglądarce (cofanie tekstu). Na liście skrótów (`desktopShortcuts.ts`).

## MNIEJ KOLORÓW + SCENA POGODY (2026-11-23)

User: „dużo kolorów i słupków, ciężko zrozumieć, dla ADHD-owców to masakra” — punkty po kolei:
- Kalendarz (tydzień/miesiąc): tło chipa wydarzenia `utils/readableColor.ts` `bgForWhiteText` — jasne kolory (żółty JD)
  przyciemniane mieszaniem z czernią do luminancji ≤ 0,2, ciemne bez zmian.
- Zadania: przytrzymanie tagu (formularz i szukajka) = `services/taskTags.ts` `removeTaskTag` — zdejmuje tag ze wszystkich
  zadań (tagi nie mają osobnej listy), z Cofnij.
- Zadania, tagi (2026-11-29, user: „tagi naliczają się w nieskończoność, móc usuwać”): podpowiedzi (`knownTags` w
  `app/(tabs)/tasks.tsx`) tylko z zadań w toku i zrobionych ≤30 dni; w formularzu widoczny przycisk „usuń tagi” →
  wszystkie tagi z ×, stuknięcie = `removeTaskTag` (z „Cofnij”).
- Daily → Miesiąc: paski i prąd w szarościach, kolor zostaje tylko na procentach (`deltaView`). Seria humoru bez emotki.
- (2026-12-15) `Item` `accent` i `TaskRow` = `borderLeftWidth: 4` w kolorze (zwęża się po łuku, nic nie wystaje w rogach) — opis niżej historyczny.
- `ui/layout.tsx` `Item` ma prop `accent` (2026-11-24): kolor pod lewym brzegiem + wiersz przesunięty o 4 px = sierp po
  łuku rogu, jak karty Zadań. Używają go: Ostatnie transakcje (Finanse), Najbliższe eventy (Dashboard, kolor
  wydarzenia); pełna lista Transakcji ma ten sam łuk (`rowOuter`/`rowEdge` w TransactionsModal, 2026-11-25).
- Finanse: `utils/txGroup.ts` — `txColor` = KIERUNEK (wydatek `FLOW_COLOR.out` czerwony, przychód zielony, przelew własny
  szary), `bucketLabel` = biała kropka + „Jedzenie/Stałe/Zmienne” w podpisie wiersza (kafel i lista Transakcji), `grayRamp`
  = szarości podziału i kategorii na kaflu Wydatki.
  Saldo: wydatki miesiąca na czerwono.
- Finanse → kafel Wydatki: TYLKO Stałe / Jedzenie / Zmienne (pasek w 3 szarościach `grayRamp(3)` + 3 kolumny z kwotą
  i udziałem); stuknięcie kolumny = `WydatkiModal` na tej grupie. W oknie zamiast zakładek tekstowych 3 duże pola
  (pinezka w tym samym odcieniu, kwota miesiąca) + wiersz „Wpływy”; szczegóły (kategorie, transakcje, trend) pod spodem.
- Kalendarz → miesiąc (`components/tasks/MonthViewModal.tsx`): okno `fixedHeight` 94% ekranu, tylko tygodnie z dniami
  miesiąca, wysokość wiersza z ekranu (`rowH`) → 2–4 chipy; chip = TAG pogrubiony + `shortChipTitle` („15:00 - 21:00”
  → „15–21”), „+N” obok numeru dnia.
- Ustawienia → Aplikacja → **Animacje kafli** (`store/animStore.ts`, lokalnie): Włączone (domyślnie) / Według systemu /
  Wyłączone. Powód: Windows z wyłączonymi efektami animacji zgłasza „ogranicz ruch” → sceny stały na komputerze.
- Wspólny silnik scen: `components/design/pixelAnim.tsx` (`Pix`, `useLoop`, `wrap`, `useActive`, `rng`; na webie
  pętle bez native drivera). Saldo w Finansach: `components/finances/MoneyScene.tsx` (2026-11-24, druga wersja — user:
  „spadające banknoty wyglądają okropnie”): 3 stosiki monet pixel-art w prawym dolnym rogu (wysokość z salda, skala
  log `coinsFor`; ujemne = 1 moneta), co ~5 s moneta spada na najwyższy (grawitacja, spłaszczenie, odbicie, znika),
  błysk światła po stosikach, 3 iskierki, złota poświata.
  Reakcja na saldo (2026-12-17): monety STAŁE z salda w nominałach — fioletowa 25 000 zł, kryształowa 5 000,
  złota 1 000, srebrna 300, brązowa 50 (`utils/coins.ts` `coinsFor`, testy; zostają 3 największe nominały, stosik ≤ 5
  monet; 0 zł = brak), stosik na metal (od lewej największy, `PAL`); najwyższy ma ≤ 32% wysokości kafla, więc nie
  wchodzi pod kwotę (2026-12-25), a w poziomie zaczynają się za „−wydatki” (`textRight`), inaczej sama poświata; fioletowe i kryształowe migoczą. Bez dekoracyjnie
  spadającej monety. Ostatnio WIDZIANE saldo w AsyncStorage `money-scene-seen-v1`; gdy kafel widoczny i saldo inne →
  raz: ubywające monety (wydatek → odlatują z obrotem; wpływ → błysk i znikają = zamiana na wyższy nominał), potem
  przybywające (wpływ → spadają na stosik; wydatek → rozmienione drobne wyskakują na miejscu). Wydatek bez zmiany
  nominałów = żadna moneta; zawsze „+X zł”/„−X zł” (FLOW_COLOR). Przed startem stosiki i liczba stoją na starym saldzie.
  Poświata `glowOf`: mieszanka kolorów metali ważona wartością (bez monet — brak).
  Stan reakcji w ekranie Finansów: `useMoneyReaction(balance)` (start 450 ms po wejściu, do tego czasu liczba stoi
  na starym saldzie) → `<MoneyScene react>` + `BalanceNumber` z `useCountUp` (wpływ nalicza się, gdy monety lądują,
  wydatek odlicza od razu; osobny komponent, żeby klatki nie przerysowywały całego ekranu).
  Skala (2026-12-20, zrzut z Xiaomi): piksel monety = cała liczba pikseli ekranu (`PixelRatio`, pozycje `snap`),
  stosiki obok siebie (przerwa 2 piksele) w prawych 36% kafla; gdy się nie mieszczą — mniejszy piksel (min 1,5 dp),
  dopiero potem zachodzą na siebie (krok min 8 pikseli monety).
- Okno pogody: karta „teraz” z tą samą sceną (`WeatherScene` `px`/`inset`), wykresy 24 h i 7 dni z nieruchomymi ikonami
  `components/weather/PixelWeatherIcon.tsx` (te same rysunki). Fokus sceny przez `NavigationContext` (działa też poza
  nawigacją).
- Kafel pogody na Dashboardzie: `components/weather/WeatherScene.tsx` — własne sprite'y pixel-art (`utils/pixelSprite.ts`
  scala piksele w prostokąty, 1 Svg na sprite), sceny wg `weatherToneKey`: słońce (pulsujące promienie), noc (księżyc +
  migające gwiazdy), chmury (dryf), mgła (pasy), mżawka/deszcz/ulewa (spadające krople), śnieg (płatki z kołysaniem),
  burza (błysk), wiatr ≥ 25 km/h (smugi; `wind` = max(wiatr, 0,6 × porywy)). Cząstki losowe (2026-11-24, user: „śnieg leci
  jedną prostą linią”): ziarnisty RNG → każda kropla/płatek/smuga ma własne x, fazę, tempo (2 pętle), długość lotu,
  płatki własne kołysanie; deszcz lekko ukośnie (mocniej przy wietrze); wiatr (2026-11-24) = cienkie podmuchy na całym kaflu z 7–13 odcinków, każdy przeskakuje między 2 poziomami
  z przesuniętą fazą (prawe pierwsze) → próg „_____ → ___--- → ------_” wędruje wzdłuż linii; podmuch pojawia się i gaśnie;
  tempo z wiatru `windK` = wiatr/25 (1×–2,6×): lot podmuchu, bieg fali, ukos deszczu i znoszenie śniegu; cząstki
  (płatki, krople, wiatr) rysowane pół-pikselem sceny `pp`. Animacje tylko transform/opacity wrapperów
  (Animated, native driver), 5 wspólnych pętli; stop bez fokusu ekranu, w tle i przy „ogranicz ruch”. „Szkło” = odcień
  nieba (`SKY`) + przyciemniony dół pod tekst + jasna krawędź — bez prawdziwego blur (laguje na Androidzie).

## FORMULARZ WYDATKU: PIGUŁKI + POZYCJE W JEDNEJ LINII (2026-11-23)

User: „za dużo napisów, chaos — lepiej jeden przycisk, który się rozsuwa”. `components/finances/AddExpenseModal.tsx`:
sklep + pigułka daty → kwota (gdy brak pozycji) → „Paragon · N poz.” z przyciskami **Wklej** (panel wklejki, sam rozpoznaje
i się zwija) i **+ Pozycja** → pozycje w JEDNEJ linii (`ReceiptItemRow` `open`/`onToggle`: checkbox, kropka kategorii, nazwa,
ilość ×, zniżka na zielono, cena; stuknięcie = pełna edycja, jedna rozwinięta naraz, nowa pozycja od razu rozwinięta) →
zniżki/rabat w jednej linijce → rząd pigułek (`Pill`): Rozlicz, Kategoria albo Jedzenie (gdy cały wydatek to jedzenie),
Kategoria przychodu, „Ja · Karta”, notatka, wybrane tagi (× usuwa), „+ tag”. Jeden panel naraz (`panel` state) pod
rzędem; pigułka ze zmienioną wartością jaśniejsza. Wybór w panelu jednokrotnym (Rozlicz, Jedzenie, Kategoria przychodu)
zamyka panel. Wszystkie pola i reguły („Zawsze tak dla…”) bez zmian — tylko układ.

## WZORCE: ROZBICIE DNI PRACY (2026-11-23)

User: „rozbić dni pracy — długie, krótkie itd.” (tylko we wzorcach). `utils/insights.ts`: cechy liczone TYLKO w dni pracy
(≥3 h): `shiftLen` (h), `shiftStart`/`shiftEnd` (minuty od północy; koniec po północy > 1440), `workSleep` (sen przed tym
dniem). Godziny zmiany: `utils/workEvents.ts` `shiftSpan` (tytuł „14:00 - 22:30” wygrywa z godzinami eventu; samo „(11h)”
= brak godzin), w `hooks/useInsights.ts` → `FeatInput.workShift` (najwcześniejszy start / najpóźniejszy koniec dnia).
Progi: zmiana 10 h+ vs ≤8,5 h; start od 12:00 vs przed 10:00; koniec 21:00+ vs ≤19:00; sen 7 h+ vs <6,5 h. Pary „dzień po
pracy” (`lag` 1, sen/energia/humor) mają własne zdania przez `PairDef.label`. Nowa grupa filtra `praca` (wszystkie pary
z pracą, w tym stare work-*), ikona Briefcase. Ok. 45 par → korekta BH ostrzejsza, wzorce pracy pojawią się później.

## ZEGAREK: KARTY ZAMIAST WYŚRODKOWANEGO TEKSTU, BEZ TĘTNA (2026-11-22)

User: „tętna nie chcę; lepsze kafelki zadań — przy wyśrodkowanym tekście nie widać, gdzie koniec zadania, a gdzie
kolejne; poczytaj o UI/UX na zegarki”. Wg zasad Wear OS: każda pozycja = osobna zaokrąglona karta (`card`, #1A1A1A,
promień 22 dp, min. 48 dp), tekst w karcie od lewej, nagłówki sekcji wyśrodkowane, odstęp 6 dp. Kolor (zaległe
zadanie / kolor wydarzenia) = sierp po łuku lewego rogu (`cardWrap`: karta przesunięta o 4 dp nad kolorem — jak
w telefonie). Zadanie: tytuł, „kroki x/y · termin” + ▾, cienki pasek postępu w karcie; rozwinięte kroki i
„Przytrzymaj: zrobione” w tej samej karcie. Tętno usunięte (kod, uprawnienie BODY_SENSORS).

## ODŚWIEŻANIE W TLE + HUMOR Z ZEGARKA KASUJE PRZYPOMNIENIE (2026-11-22)

- `expo-background-task` + `expo-task-manager` (nowe APK). Zadanie `soen-background-refresh` definiowane w index.js
  (`services/backgroundRefresh.ts` `defineBackgroundTask`), harmonogram `hooks/useBackgroundSchedule.ts` wg
  `store/backgroundStore.ts` (`interval` 15/60/180 min albo 0 = nigdy; domyślnie 60). Przebieg (tylko gdy appka NIE
  jest na wierzchu): kolejki widgetu/zegarka, przypomnienia o humorze, czas z telefonem, bateria (+ historia), snapshot
  zegarka, krótki sync z chmurą (czeka na stan logowania max 5 s, 12 s pracy, potem stop). Ustawienia → Aplikacja →
  „Odświeżanie w tle” (stuknięcie zmienia, widać ostatni przebieg).
- notifee DELIVERED dla `mood-rem-*` w tle → `dropMoodReminderIfLogged`: przenieś kolejkę z zegarka, jeśli humor
  z dziś jest — schowaj powiadomienie i przeplanuj. Tak samo `task-nudge-*` → `dropTaskNudgeIfDone` (zadanie odhaczone).

## PUSTE STANY (2026-12-13)
- `components/design/EmptyState.tsx`: ikona w kółku + tytuł + jedno zdanie + główny przycisk (`action`) i/lub link
  (`secondary`); `compact` w listach/arkuszach. Używane: Pojazdy, Praca, Stałe opłaty, Notatki, Historia banku,
  Transakcje (brak / nic nie pasuje → „Wyczyść filtry”), arkusz Snu (niepołączony zegarek → Połączenia).
- Kafle z `FitList`: `onEmptyPress` zamienia pierwszy pusty wiersz w przycisk „+ tekst” (Zadania → kompozytor,
  Finanse → dodaj transakcję).
- `/settings?section=<id>` otwiera od razu daną sekcję Ustawień (np. `finanse`, `polaczenia`) — do linków z pustych stanów.
- Nowy ekran/lista: pusty stan = EmptyState (co to daje + jak zacząć), nie samo „Brak”.

## ROZMIARY EKRANU (2026-12-13)
- `Screen` (ui/layout.tsx): gdy wysokość treści < `MIN_SCREEN_H` (640 + wcięcie u góry), ekran z kaflami przewija się
  w pionie z proporcjami „normalnego” telefonu zamiast zgniatać rzędy `flex`.
- Wąskie kafle: tekst w 1 linii + `FitText`/`numberOfLines`, liczba linijek zajawki Ciekawostki liczona z wysokości,
  stosiki monet w Saldzie znikają przy kaflu < 240 px, „+” w Finansach w stopce kafla (jak w Zadaniach), nie pływa nad listą.
- Zrzuty w kilku rozmiarach: scripts/screenshots (README) — web dev z przykładowymi danymi, bez logowania.

**Pułapka `onLayout` (2026-12-13, crash Daily „Cannot read property 'layout' of null”):** wymiary czytaj z `e.nativeEvent.layout` od razu w handlerze, do zmiennej — NIGDY wewnątrz funkcji `setX((prev) => …)`: updater wykonuje się później, gdy zdarzenie jest już wyczyszczone.

**Niezłapane z banku (2026-12-13):** `bankIngest.ts` — gdy `parseBankNotification` zwróci null, a tekst ma kwotę i nie jest kodem (`utils/bankMissed.ts isMissedCandidate`), zapis do `useBankQueue.missed` (zamaskowane cyfry, dedup, max 20). UI: `components/settings/BankMissedSheet.tsx` (Ustawienia → Finanse → „Niezłapane z banku”, `Share.share(missedReport)`).

**Wzory powiadomień uczone przez usera (2026-12-13):** `utils/bankTemplates.ts` — z przykładu + zaznaczonych słów (kwota, sklep) `buildPattern` robi RegExp (cyfry i waluta dowolne, do 4 słów prefiksu, sklep do następnego słowa/cyfry/końca). `bankIngest.ts`: `parseWithTemplates` PRZED `parseBankNotification`; `retryMissedBankNotifications` po zapisie wzoru. Store: `useBankQueue.templates` (sync `sync_bank_templates`, kopia w 'bank-queue-v1'). UI: `components/settings/BankTeachSheet.tsx` (stukanie słów, podgląd odczytu, „pasuje też do N”), wejście z „Niezłapane i nauka formatu” (BankMissedSheet: lista wzorów, edycja, usuwanie) i z `app/bank-review.tsx` („Źle odczytane? Popraw rozpoznawanie” — przelicza pozycję). RegExp bez lookbehind i `\p{}` (Hermes).

**Złapane formaty (2026-12-20, OTA):** user: „jak coś złapało, niech zapisuje szablon powiadomienia do podglądu oraz edycji”. Każde powiadomienie rozpoznane WBUDOWANYM parserem (nie wzorem usera) zostawia `CaughtFormat` (`utils/bankTemplates.ts`: `caughtFormatOf` — `amountRange`/`storeRange` szukają odczytanej kwoty i sklepu w słowach zamaskowanej treści; id = appka + kierunek + wzór z `buildPattern`, więc ten sam format w różnych sklepach = jeden wpis z licznikiem; `pushCaught`, max 30). Store `useBankQueue.caught` (lokalnie w 'bank-queue-v1'), zapis w `bankIngest.ts`. UI: Ustawienia → Finanse → „Wzory powiadomień” (BankMissedSheet, dawniej „Niezłapane i nauka formatu”): Twoje wzory → Złapane formaty (przykład, N×, odczyt) → Niezłapane. Stuknięcie = BankTeachSheet z `TeachInput.guess` (zaznaczenia z odczytu parsera); zapis = własny wzór, format znika z listy.

**Dostęp do powiadomień — sprawdzany natywnie (2026-12-20, nowy APK):** moduł `BankListener` w `plugins/withBankNotificationListener.js` (`hasAccess` = `NotificationManagerCompat.getEnabledListenerPackages`, `rebind` = `requestRebind`, `connectedAt`/`disconnectedAt` z SharedPreferences zapisywanych przez usługę). JS `services/bankListener.ts` (`useBankListenerAccess` — znów po powrocie appki; stary APK = 'unknown' = bez ostrzeżeń). Przy włączonym banku i braku zgody: wiersz „Bank nic nie łapie” w Finansach nad płatnościami do zatwierdzenia, opis „BRAK…” (z podpowiedzią o ustawieniach z ograniczeniami dla APK spoza sklepu) w Ustawieniach + podsumowanie sekcji. `_layout.tsx` przy każdym wejściu prosi o `rebind` (MIUI ubija usługę).

## WERSJA ANGIELSKA (2026-12-16)

Tłumaczenie **przy wyświetlaniu** — kod, dane i klucze zostają po polsku (kategorie „Stałe”, nazwy w danych, porównania).
- `src/i18n/lang.ts` — `LANG_PREF` (pl / en / system) czytany synchronicznie przy starcie jak motyw (plik `lang-pref.txt`, web: localStorage `lang-pref`); zmiana = restart. Domyślnie `pl`. `DATE_LOCALE` dla `toLocale*String`.
- `src/i18n/translate.ts` — `makeTranslator(dict, words)`: dokładny tekst → wzór z `{0}` (z template stringa; części w `{n}` tłumaczone rekurencyjnie; w angielskim wolno zmienić kolejność) → na końcu podmiana pojedynczych słów (`en/words.ts`: miesiące, dni, „dziś”…).
- `src/i18n/rn.tsx` — `Text` (dzieci-stringi), `TextInput` (placeholder), `Alert` przez `tr()`. **Wtyczka `babel-i18n-rn.js`** przekierowuje `import { Text, TextInput, Alert } from 'react-native'` w `app/` i `src/` (poza `src/i18n/`) — nowy kod nie musi nic robić. Po polsku eksportowane są oryginały (zero kosztu).
- `plural()` po angielsku: `tr(one)` dla 1, inaczej `tr(many)` — formy `many` muszą być w słowniku.
- Słowniki: `src/i18n/en/*.ts` (po obszarze), klucz = **dokładny** polski tekst z kodu (JSX: białe znaki zwinięte do jednej spacji). Brakujące: `node scripts/i18n/extract.js` (podsumowanie) / `--missing [ścieżka]`. Brak tłumaczenia = zostaje polski tekst (nic się nie psuje).
- Powiadomienia: `src/i18n/notifee.ts` (`patchNotifee`, wołane z `src/i18n/index.ts` tylko po angielsku na telefonie) podmienia `createTriggerNotification`/`displayNotification`/`createChannel` — tytuł, treść, przyciski i nazwa kanału przez `tr()`. Nazwy kanałów Androida zapamiętuje system przy pierwszym utworzeniu (zmiana języka ich nie zmieni bez reinstalacji).
- Wybór języka: Ustawienia → Ekrany → Język oraz przycisk Polski/English na ekranie logowania.
- Ciekawostki: `src/i18n/en/facts/p1–p6.ts` po id (`[temat, zajawka, akapity]`, `**…**` jak w oryginale); `FACT_BY_ID` w `utils/facts.ts` podmienia treść przy angielskim. Nowa ciekawostka = dopisz też jej wersję EN (inaczej zostaje po polsku). Ikony dobierane po polskim oryginale (`factArt.ts`). Podpisy wykresów (`factViz.ts`) — zwykły słownik `en/factViz.ts`.
- Daty: `toLocaleDateString/TimeString(DATE_LOCALE)` z `@/i18n` zamiast `'pl-PL'`; liczby zostają w formacie polskim.
- Widgety: teksty ze snapshotu tłumaczone w JS (`widgetTasks/Weather/Note.ts` przez `tr()`, OTA); napisy natywne (pusta lista, „+N więcej”, opis pogody i deszczu przy odświeżaniu w tle) w Kotlinie wg `filesDir/lang-pref.txt` (`isEn(context)` w pluginach, wymaga APK).
- Nie przechodzi przez `tr()`: tekst rysowany w SVG, zegarek (osobna appka Wear) — tłumaczyć jawnie `tr()` z `@/i18n` przy budowaniu treści.
- Zegarek (2026-12-19): język = `lang` w snapshocie (`utils/wearSnapshot.ts`, `LANG` telefonu); teksty z telefonu (`sub`, „cały dzień”) już przez `tr()`, klucze `day` ('dziś'/'jutro') zostają polskie. Na zegarku `Snapshot.applyLang` (MainActivity przy `render`, kafelek, MoodPad z zapisanego snapshotu) i `tr(pl, en)` z `Snapshot.kt`; snapshot bez `lang` = polski, brak snapshotu = język zegarka. Kwoty i godziny zostają w formacie polskim, daty `Snapshot.loc()`. Nowy napis na zegarku = `tr("…", "…")` + nowe wydanie z `wear.yml`.
- Nowy tekst w UI: po dodaniu dopisz tłumaczenie do odpowiedniego `en/*.ts` (extract pokaże brak).

## USTAWIENIA — GRUPY (2026-12-17)

**Podpisane grupy w oknie sekcji (2026-12-29):** `utils/settingsGroups.ts` (`SECTION_GROUPS`: sekcja → tytuł + wzór kluczy, `groupItems`). Nowy wiersz w podzielonej
sekcji musi pasować do którejś grupy (test `settingsGroups`). Odznaka „Zgoda” tylko, dopóki zgody brakuje (`granted`).

Główny ekran Ustawień = kategorie pod nagłówkami grup z `SETTINGS_GROUPS`
(`components/settings/settingsSections.tsx`): TY · WYGLĄD · FUNKCJE · TELEFON I
POŁĄCZENIA · DANE · O APLIKACJI. Każda `SettingsSection` ma `group: SettingsGroup`;
render w `app/settings.tsx` pomija puste grupy. Motyw/język/animacje mają własną
sekcję „Wygląd i język” (`id:'wyglad'`); „Ekrany i moduły” to tylko moduły, układ
Dashboardu i tagi. Nowa sekcja → wybierz pasującą grupę, a jak żadna nie pasuje,
dopisz nową do `SettingsGroup` + `SETTINGS_GROUPS` (+ nagłówek w `en/settings.ts`).

## PRACA — PORÓWNANIE MIESIĘCY (2026-12-17)

**Kolejne miesiące (2026-12-29, user: „tyle miesięcy w przód, ile łapie praca”):** `workMonthsAhead` liczy rok w przód (`WORK_MONTHS_AHEAD` = tyle, ile pobiera
kalendarz), widać `WORK_MONTHS_SHOWN` najbliższe z grafikiem, reszta i suma „Razem” pod „Pokaż więcej miesięcy (N)”. Miesiąc bez zmian się nie pokazuje.

`utils/workSummary.ts` `workHistory(expenses, events, emp, now, limit=12)` → wiersz na miesiąc (od
najstarszego z danymi do bieżącego): godziny (kalendarz z `shiftEdits`, dzisiejsza zmiana tylko do
teraz; etat = wymiar; ręczne = `hoursPerMonth`), liczba zmian, wypłata ZA miesiąc (`computePayMonths`),
zł/h. UI: `components/work/WorkHistoryCard.tsx` na ekranie Pracy nad „Wypłatami” — słupki godziny /
wypłata, stuknięcie = szczegóły + różnica do poprzedniego, kafle Średnio/Razem/Najlepszy.
Zmiany każdego miesiąca do wglądu i poprawki (2026-12-17): `shiftListFor(ym, where)` w `app/work.tsx` — ta sama
lista (−½ h / +½ h / Nie licz / Jak w kalendarzu → `Employer.shiftEdits`) w Kolejnych miesiącach, w Porównaniu
(przycisk „Zmiany — zobacz i popraw” pod wybranym miesiącem) i w Wypłatach (stuknięcie miesiąca). `openMonth` =
„miejsce:YYYY-MM”, żeby lista otwierała się tylko w stukniętej karcie.
Test: `__tests__/workHistory.test.ts`.

## SEN BEZ NAKŁADEK (2026-12-17)

Xiaomi (Mi Fitness → Health Connect) zapisuje tę samą noc kilka razy — suma sesji dawała 11–19 h przy 8 h snu.
`services/healthConnectService.ts` `readHealthDay`: per źródło zbiera przedziały sesji i odcinki faz, potem
`utils/sleepMerge.ts` — `unionMinutes` (czas bez nakładek), `mergeStageSpans` (scalone odcinki tej samej fazy),
`stageMinutes`. Bez nakładek wynik jak dawniej. `STEPS_HOURLY_V` = 4 → ostatnie 29 dni czytane ponownie raz.
Test: `__tests__/sleepMerge.test.ts`.

## BANK — TREŚĆ POWIADOMIENIA W HISTORII (2026-12-17)

Przy złapaniu (`services/bankIngest.ts`) do transakcji dochodzi `notifText` = `utils/bankMissed.ts` `maskNotif(title,
text)`: zostają kwoty, daty, godziny i słowa; maskowane e-maile, wszystko po „kod/hasło/PIN/OTP”, długie numery (do 4
ostatnich cyfr) i samotne liczby 4–8 cyfr (kody). Zapis w `BankIngestHistoryEntry.notifText`; Historia
(`app/bank-history.tsx`) — przycisk „Treść” rozwija tekst + „Kopiuj” (do wklejenia autorowi przy dopasowaniu parsera);
szukajka Historii przeszukuje też treść. Starsze wpisy nie mają treści. Test: `__tests__/maskNotif.test.ts`.

## FORMULARZ PRZYCHODU (2026-12-18)

User: „nie mogę dodać tytułu, czemu takie ubogie”. `components/finances/AddExpenseModal.tsx`: przychód i przelew
własny mają pole tytułu (`storeName`, obok pigułka daty) — zapis `storeName` dla każdego typu (wcześniej edycja
przychodu z banku gubiła nadawcę). Kategoria przychodu NA WIERZCHU („Za co”, `INCOME_CATS`; zgadnięta z tytułu/notatki/
tagów podświetlona słabiej, stuknięcie = wybór ręczny), przy wypłacie „Która praca” → tagi `payTagsOf(emp)`
('wypłata' + prefiks) = przychód liczy się w Pracy. Pigułka „Kategoria” przychodu w `ExpenseDetails` usunięta.

## ŚWIĘTA W KALENDARZU (2026-12-18)

- `src/utils/holidays.ts` — `easter(year)` (Meeus/Jones/Butcher), `polishHolidays(year)`: 14 dni wolnych
  (`kind 'off'`, w tym Wigilia od 2025) + okazje (`'obs'`: Tłusty czwartek, Walentynki, Dzień Matki…).
  `holidayEvents(mode, fromY, toY)` → `CalendarEvent[]` z id `hol-off-…` / `hol-obs-…`, całodniowe, kolor czerwony/fiolet.
- Tryb: `useTagPrefsStore.holidays` (`'off' | 'free' | 'all'`, domyślnie `'free'`; store już w kopii zapasowej).
  Ustawienia → FUNKCJE → **Kalendarz** (pigułki ukryte / dni wolne / wszystkie; tu też przeniesione „Wyróżnione tagi”).
- `hooks/useHolidayEvents()` (rok −1…+1) łączony z `allEvents` tylko w `app/(tabs)/tasks.tsx` (tydzień, miesiąc,
  szczegóły dnia). Dashboard/Praca/insighty świąt nie widzą — celowo, żeby nie zajmowały kafla „najbliższy event”.
- Tylko do odczytu: `openEventEditor` ignoruje `hol-…`, `DayDetailModal` nie daje `onPress`. Numer dnia wolnego
  na czerwono w `WeekMonthCalendar` i `MonthViewModal` (`isDayOffHoliday`). Nazwy EN w `src/i18n/en/factViz.ts`.
- Test: `__tests__/holidays.test.ts`.

## POJAZDY — CZĘŚCI Z PARAGONU (2026-12-20, OTA)

User: „w wydatkach zaznaczam, że to do auta (Części i motoryzacja) — czemu nie nalicza jako wydatek auta?”. Dopasowanie
było tylko całym wydatkiem (tag pojazdu, przypięcie, paliwo). Teraz `utils/vehicleMatch.ts`:
- `expenseMatchesVehicle`: cały wydatek z `expenseCategory: 'części'` → główne auto (`mainCarId`), o ile nie przypięty
  gdzie indziej / nie odpięty (`vehicleId`/`vehicleOff` wygrywają).
- `vehicleShare(e, v, mainId)` = ile liczy się do pojazdu: całość (`netSpent`) albo suma pozycji z
  `nonFoodCategory: 'części'` (`partsItemsAmount`, bez wykluczonych) dla głównego auta; `expenseTouchesVehicle`.
- Wszędzie kwota z `vehicleShare`: `summarizeVehicle` (+ `share` id → kwota do listy), `vehicleYearSummary`, `costPerKm`,
  `yearCard` (koszt auta w podsumowaniu roku), kafel Dashboardu (przez `summarizeVehicle.thisMonth`). Części zawsze w
  „inne”, nie w paliwie. `vehicleMatchReason` → `'parts'`; lista „Wydatki pojazdu” pokazuje „25,99 zł z 92,81 zł ·
  Części i motoryzacja”, arkusz wydatku „części X zł”; „Odepnij” = `vehicleOff` (część też przestaje się liczyć).
  Test `__tests__/vehicleParts.test.ts`.

## KALENDARZE Z TELEFONU (2026-12-19, nowy APK)

User: „u dziewczyny na Xiaomi z listopada w ogóle nie łapie, złapało 5 godzin — limit dni wstecz?”. Limitu nie ma
(Google: 730 dni wstecz, `googleCalendarService.fetchEvents`), ale appka czytała TYLKO główny Kalendarz Google
przez API — zmiany w kalendarzu Xiaomi/lokalnym, na innym koncie albo w drugim kalendarzu Google były niewidoczne.
- `expo-calendar` (moduł natywny → nowy APK; `READ_CALENDAR` **i `WRITE_CALENDAR`** w `app.json`: biblioteka sprawdza oba
  naraz, więc z zablokowanym zapisem zgoda nigdy nie była „granted” i kalendarze telefonu nie działały — do 2026-12-26.
  Appka niczego w nich nie zapisuje).
- `services/deviceCalendar.ts`: leniwy `require` (web / stary APK → `deviceCalendarsSupported()` false),
  `deviceCalendarPermission(ask)` (zablokowana zgoda — `canAskAgain` false → `Linking.openSettings()`; arkusz sprawdza
  ją znów przy powrocie appki, `deviceCalendarPermState` = granted/ask/blocked do tekstu przycisku), `listDeviceCalendars()` (widoczne, konto, kolor, czy Google),
  `fetchDeviceEvents(ids)` — 400 dni wstecz + 365 naprzód, kolor = kolor kalendarza.
- `utils/deviceCalendarMap.ts` (czyste, test `__tests__/deviceCalendar.test.ts`): `mapDeviceEvent` (z godziną → czas
  lokalny; całodniowe → data UTC, koniec wyłączny; id `dev-<event>-<start>` bo powtórzenia mają jedno id),
  `withoutDuplicates(device, google)` (dzień+godziny+tytuł — ten sam kalendarz Google bywa też na liście telefonu).
- Wybór: `store/deviceCalendarStore.ts` (`ids`, lokalny — `LOCAL_ONLY_STORES`), Ustawienia → Kalendarz → „Kalendarze
  z telefonu” (`components/settings/DeviceCalendarsSheet.tsx`, zgoda systemowa z przycisku; po zmianie
  `refreshGoogleCalendarNow`). Tylko Android.
- Wejście: `hooks/useGoogleCalendarSync.ts` dokłada je do `gcalEvents` → widzą je wszyscy konsumenci (kalendarz,
  Dashboard, Praca, zegarek, Wzorce, kopia na komputer `gcal`). Tylko odczyt: `isReadOnlyEvent` (services/eventEditor.ts,
  też święta) — formularz się nie otwiera, `DayDetailModal` bez `onPress`.
- Diagnoza po stronie Pracy: miesiąc → „Inne wydarzenia z godzinami” (patrz Praca, „Dołączanie zmian”).
- **Auto-wybór (2026-12-20, OTA).** User: „u dziewczyny zmiany w kalendarzu RODZINA niewidoczne, dopiero po
  przeniesieniu do «Mój kalendarz»”. API Google czyta tylko `primary`, a lista telefonu startowała pusta (i chowała
  kalendarze `isVisible: false`). Teraz `listDeviceCalendars` zwraca też ukryte (`hidden`, `owner`), a
  `autoPickCalendars` (`utils/deviceCalendarMap.ts`, test `deviceCalendarPick.test.ts`) zaznacza wszystkie poza
  świętami/urodzinami/kontaktami — raz (`chosen` w `deviceCalendarStore`; `toggle` też ustawia `chosen`), przy
  pierwszej zgodzie w arkuszu i w `syncNow` (`useGoogleCalendarSync`). Arkusz pokazuje liczbę wydarzeń ±2 mies.
  (`countDeviceEvents`) — widać, w którym kalendarzu są zmiany.

## BANK — NAZWY SPRZEDAWCÓW I KWOTA PRZY POZYCJACH (2026-12-18)

- Pamięć sprzedawcy (`utils/merchantMemory.ts`) ma klucz = pierwsze słowo („apteka”), więc nauczona nazwa
  przeskakiwała na inne sklepy („Apteka Słoneczna” → „Apteka pod Aniołem”) i tytuły przelewów („za tort”).
  Teraz `MerchantInfo.nameFrom` = surowa nazwa z banku, z której nauczono `name`; `learnedNameFor(info, raw, method)`
  podmienia nazwę tylko przy tej samej surowej nazwie i nigdy dla przelewów. Stare wpisy bez `nameFrom` dają już
  tylko tagi. `ParsedBankTx.rawStore` (bankIngest) → `recordMerchantAccept(..., nameFrom)` (bankCommit).
  AddExpenseModal uczy nazwy tylko przy poprawie nazwy wydatku z banku (stara → nowa); inaczej same tagi.
- AddExpenseModal: wpisana/złapana kwota (`refTotal`) zostaje pod listą pozycji („Z banku X · wpisano Y · zostało Z”).
  Dla wydatku z banku pozycje nie zmieniają kwoty; odejmuje się tylko to, co user odznaczył (`bankPaidWith`, „TRZECIA TURA AUDYTU”).
  Test: `__tests__/learnedName.test.ts`.

## PARAGON — HERBATY I NAPARY W PARSERZE (2026-12-19)

- Kategoria `herbaty i napary` (food.ts, od 2026-11-10) nie miała słów w `FOOD_TAG_MAP` (receiptParser.ts), więc
  herbata z paragonu szła do „Napoje”. Dodany wpis (herbata, napar, yerba, Lipton, Saga, Minutka…); „herbata”
  wyjęta z napojów, a ice tea/nestea/fuze tea zostają napojem. `categorizeFoodSubcat`: herbata wygrywa ze smakiem
  (malina → owoce), chyba że to napój. Nowa kategoria jedzenia = dopisz też słowa w `FOOD_TAG_MAP`.
  Test: `__tests__/teaCategory.test.ts`.
- Arkusz (`AppBottomSheet`) bierze wysokość z `useWindowDimensions()` przy renderze, nie ze stałej z importu modułu:
  appka uruchomiona przez „Udostępnij” (paragon z Lidla) mogła złapać inny rozmiar okna, arkusz wystawał poza ekran,
  a końcówka listy kategorii pozycji (herbaty, przekąski…) nie dawała się przewinąć.

## SYNCHRONIZACJA — START NIE CZEKA NA ANIMACJE (2026-12-19)

- `hooks/useCloudSync.ts`: start po powrocie do appki/karty szedł przez `InteractionManager.runAfterInteractions`.
  Zapętlone animacje (pogoda, monety w Saldzie; na komputerze widoczne naraz) trzymają go bez końca, więc web
  stał na „Stan: wyłączona” (wysyłał przy chowaniu karty, ale nie odbierał). Teraz start najpóźniej po `MAX_WAIT_MS` (3 s).
- Odliczanie (`countdownStore.selectedEventId`) dopisane do dokumentu `prefs` (`countdownId`).
- Przegląd synchronizacji (2026-12-19): dokument `sync_docs/ui` = moduły (`on`, bez `dev`), układ Dashboardu,
  wyróżnione tagi i tryb świąt. Celowo lokalne store'y z powodem w `src/utils/syncScope.ts` (`LOCAL_ONLY_STORES`);
  `__tests__/syncCoverage.test.ts` wywala się, gdy nowy store z persist nie jest ani w chmurze, ani na tej liście.

## AUDYT: DUBLE I SPÓJNOŚĆ (2026-12-19)

- `uniqueShifts(events, edits)` (utils/workEvents.ts): ta sama zmiana zapisana dwa razy (appka + Google, dwa
  kalendarze) liczy się raz — dzień + godziny + tytuł; zostaje wpis z poprawką. Używane w `computeWorkRate`,
  `computePayMonths`, `shiftsForEmployerInMonth`, `workHistory`, `wearSnapshot`. Test: `__tests__/uniqueShifts.test.ts`.
- Trzy „wydatki w miesiącu” są celowo różne: Saldo = z Twojego konta (`affectsBalance`, bez przelewów własnych),
  kafel Wydatki = wszystkie (też zapłacone przez inne osoby), Daily → Miesiąc „Bez stałych” (`PACE_LABEL.spend`).
- Wszystkie `Animated.loop` mają `isInteraction: false` — pętla bez tego blokuje `InteractionManager` na zawsze.
- Martwy `habitsStore` usunięty 2026-12-20. Dane usuniętych funkcji: `RETIRED_KEYS` (`utils/backupSnapshot.ts`) — poza
  kopią, kasowane przy starcie (`services/retiredKeys.ts`). Usuwając kolejny store, dopisz tam jego klucz.

## AUDYT KOMPATYBILNOŚCI (2026-12-19)

- **OTA ↔ APK:** `runtimeVersion: fingerprint`, a odcisk obejmuje `plugins/*.js` — OTA nigdy nie trafia na APK bez
  pasującego kodu natywnego. Stare APK zostają na ostatnim JS dla swojego odcisku; baner „Nowy APK” czyta
  `releases/latest`, a wydanie zegarka (`zegarek`) jest pre-release, więc nie zasłania telefonowego APK.
- **Reguły Firestore:** `users/{uid}/**` otwarte dla właściciela — nowe dokumenty (np. `sync_docs/ui`) przechodzą.
- **Różne wersje na dwóch urządzeniach:** edycje wpisów to łatki (`{...stary, ...zmiany}`), więc starsza wersja
  nie gubi nowych pól. Dokumenty `sync_docs` przy odbiorze: **brak pola = nadawca go nie zna → zostaw lokalne**
  (zdrowie: `today`/`history`/`manualWeights`; profil: tylko znane nadawcy klucze; kategorie: `added.fixed` zachowane).
- **Aktualizacja appki (stare dane lokalne → nowy kod):** zagnieżdżone ustawienia uzupełniają brakujące klucze
  (progi `applyThresholds`, moduły `merge`, widgety `version`).
- **Android 12+/14 — dokładne alarmy:** notifee z `alarmManager` bez zgody „Alarmy i przypomnienia” NIE planuje
  przypomnienia wcale. `services/alarmTrigger.ts` `makeTimestampTrigger(mod)` wybiera tryb: dokładny ze zgodą,
  zwykły (WorkManager) bez niej. Używane w przypomnieniach zadań, rachunków, humoru, zachęty i wymian.
  Zgoda: przewodnik (krok tylko, gdy jej brak) i Ustawienia → Powiadomienia → „Dokładne przypomnienia”.
  Test: `__tests__/alarmTrigger.test.ts`.

## OPIS I ZWROT POD WYDATEK (2026-12-20)

- **Opis** = `Expense.description` (wolny tekst „kto, co, jak”), osobno od `note` — ten bywa surową nazwą z banku
  i czytają go automaty (paliwo, rachunki, reguły), więc formularz go nie zmienia. Pigułka „+ opis” w
  `ExpenseDetails` (wydatek i przychód). Stara notatka obok nazwy (`legacyNote` w AddExpenseModal) wskakuje do pola
  Opis; zapis tylko po zmianie (`''` = wyczyszczona — chowa starą notatkę w liście). Pokazywany na początku drugiej
  linii wiersza (`txDetail`), szukany (txFilter, globalSearch), w CSV (kolumna „Opis”). Bez nazwy (przychód z banku)
  pole nazwy pokazuje `note`.
- **Zwrot pod wydatek** = przychód z `linkedTo: <id wydatku>` (np. Olesia oddaje za zakupy). `utils/refund.ts`:
  indeks liczony z całej listy przy każdej zmianie (`useExpensesStore.subscribe` → `setRefundIndex`, jak payer.ts) —
  nic pochodnego nie jest zapisywane ani synchronizowane. `fvSplitOf` skaluje kubły przez `costShare` (koszt po
  zwrocie), więc kategorie, jedzenie per rodzaj, budżety, trend, rekordy, karty miesięcy liczą netto bez osobnej
  obsługi; `bucketOf` z rozbicia BEZ zwrotu (całkiem oddany wydatek zostaje w swoim kuble). Surowe sumy:
  `netSpent` (Saldo „−”, lista transakcji, nastrój, koszty pojazdu), przychody: `countsAsIncome` (bez przelewów
  własnych i zwrotów — Saldo „+”, trend, rekordy, tabela, kategorie przychodów, lista). Saldo konta surowe.
  Link nieważny (wydatek usunięty / przelew własny) → przychód znów jest przychodem; „Cofnij” przywraca.
  **Od 2026-12-20 TYLKO INFORMACYJNIE** (user: „zwrot ma nie liczyć — kto za co oddał, informacyjnie; prąd liczy mi
  mniej”): `costShare` = 1, `netSpent` = pełna kwota, `countsAsIncome` liczy też zwroty — żadna suma się nie zmienia,
  zostają podpisy i wybór w formularzu. Funkcje zostają jako jedno miejsce decyzji (wołają je wszystkie statystyki).
- UI: pigułka w formularzu — przychód „+ za wydatek” (jeden), wydatek „+ zwrot” (wiele; zapis = dokładnie ta lista
  przy edycji, przy nowym/dołączonym tylko dopina). Panel `LinkPanel`: wybrane na górze, najbliższe datą (okno 60
  dni), szukanie po nazwie/opisie/kwocie (`linkCandidates`). Lista: „zwrot za X” / „zwrot 40,00 zł” w drugiej
  linii (kwota zwrotu już nie wyszarzona — to zwykły przychód). Test: `__tests__/refund.test.ts`.

## PRZEGLĄD CAŁEJ APPKI (2026-12-26) — ZASADY

Bank i synchronizacja: przy swoich sekcjach. Testy: `__tests__/*Review2026.test.ts`.
- **Finanse:** rabat paragonu liczony raz; najbliższa nieopłacona rata `nextUnpaidDue`; dzień miesiąca opłaty `billingDay`
  (31. → ostatni dzień), rzadsze opłaty `everyMonths`; ręcznie wyczyszczona kategoria zostaje pusta (`catCleared`).
- **Auto:** wpisy serwisu porównuje `sameMaint` (dwa serwisy jednego dnia zostają); kwotę wydatku zmienioną w Finansach
  przenosi do auta `syncCarCosts` (start w `app/_layout.tsx`); usunięcie tankowania kasuje tylko wydatek utworzony przez
  auto (`ownExpense`), nie płatność z banku; termin z km liczony od dnia odczytu licznika.
- **Praca:** przelewy z jednego miesiąca sumują się; spóźniona wypłata należy do poprzedniego; nocna zmiana z 31. na 1. też.
- **Zdrowie:** `utils/healthDay.ts` — `dayComplete` (dzień czytany do południa następnego dnia), `mergeHealthDay` (błąd
  odczytu części ≠ brak danych; `failed`). Sen: `sleepMerge.ts` `sleepOfDay` (przerwa <90 min = jeden sen, dzień pobudki,
  drzemka w sumie, „od–do” najdłuższego). Waga z zegarka na zawsze w `healthStore.hcWeights` (synchronizowane).
- **Ból:** edycja starego dnia nie wznawia zakończonego; dzień bez wpisu w trakcie = `painUnsure` (nie 0) we wzorcach.
  Telefon po północy dnia D = noc przed D → wzorce `night-*` bez `lag`. Zależności humoru: min. 5 dni po stronie, p ≤ 0,1.
- **Kalendarz Google:** `fetchEvents` przy błędzie RZUCA (pusta lista = tylko brak połączenia), hook zostawia poprzednie
  wydarzenia. Kopia `cache-gcal` (`services/gcalCache.ts`) — `gcalEvents` nie są w zapisie store'a, a tło i start bez sieci
  ich potrzebują. `setGcalEvents` z tą samą treścią nie zmienia stanu. Godziny w formularzu: `moveDate/moveStart/moveEnd/
  nextHourSpan` (`googleCalendarMap.ts`).
- **Powiadomienia:** „pokazało się, a już załatwione” = `handleDelivered` (`notifeeBackground.ts`) — wspólne dla trzech
  stanów appki; nowy rodzaj dopisz tam. Kanał alarmu zadań `task-alarm-v2` ma dźwięk (odblokowany telefon pokazuje tylko
  baner); ekran alarmu bierze wpis najbliższy teraz i przyjmuje kolejny (`onNewIntent`).
- **Zegarek:** odhaczenie poza zasięgiem = DataItem `/sapp2/act/*` (wymaga nowej wersji na telefonie i zegarku).
- **Wydajność:** Daily liczy tylko „czy jest nowa karta” (`useNewCards`), rekordy dopiero w arkuszu; Dashboard rysuje 30
  najbliższych wydarzeń; `AppBottomSheet` ma style raz na motyw i kurczy się nad klawiaturą; web nie remontuje ekranów przy
  zmianie wymiarów okna.

## PRZEGLĄD WYGLĄDU I UX (2026-12-26) — ZASADY

Testy: `__tests__/uxReview2026.test.ts` (też kontrast obu motywów).
- **Kolory:** `text.muted` ma min. 4,5:1 na każdym tle; w nowym kodzie `ui.in`/`ui.in2`, nie `bg.elevated` (w jasnym motywie
  = biel, element znika). Kwoty bez plusów i minusów, kolor z motywu.
- **Czcionka systemowa:** limit skalowania w `src/i18n/rn.tsx`, ciaśniejszy na ekranach kaflowych.
- **Jedno stuknięcie, które zapisuje albo kasuje → `offerUndo`** (✓ w Wymianach i banku, licznik, „nie paliwo”, kategoria).
- **Podejrzana liczba nie blokuje, tylko pyta:** `utils/padEntry.ts` `odometerJump`, `oddConsumption`; przycisk drugorzędny
  „Zapisz mimo to” (`NumPadSheet` `check → warn`, `FuelSheet`). Przebieg po zmianie daty wstecz czyści `odoForDate`.
- **DeadlineSheet:** `startNew` = od razu „Nowa …” (Serwis, ✓ w Wymianach); przełącznik Popraw/Nowa także z osi czasu, gdy
  wpis jest najnowszy.
- **Szkice:** pusty „Nowy pojazd” i „Pracodawca N” znikają przy zamknięciu arkusza; wpisana nazwa zostaje.
- **Ustawienia:** szukanie `utils/settingsSearch.ts` (sekcje, opcje, bez polskich znaków); arkusz otwarty z sekcji wraca do
  niej (`backTo`), nowy arkusz dopisz do `subOpen`; wiersz „Stanu appki” prowadzi do naprawy (`HealthRow.section/route`).
- **Pierwszy start:** z przewodnika wychodzi on sam (`finish(to)`), bramka w `app/_layout.tsx` już nie; `/finances?add=1` i
  `/tasks?add=1` otwierają formularz.
- **Dostępność:** przycisk z samą ikoną ma `accessibilityLabel`; zakładki `NavBar` i przełączniki mają role i stan.
- **Pismo:** tylko rozmiary ze skali 10–15, 18, 20, 24, 30, 34, 38, 40, 46 (pilnuje `__tests__/lookScale.test.ts`); tytuł
  arkusza i ekranu = 18 `Inter_900Black`.
- **Nagłówek ekranu podrzędnego:** `components/design/ScreenHeader.tsx` (`title`, `onBack`, dzieci = `HeaderButton`), nie
  własny wiersz. Zakładki: `Screen title` (`src/ui/layout.tsx`).
- **„+” w Zadaniach:** `Segmented` Zadanie | Wydarzenie (`tasks/newKinds.ts`). `openNewEvent(dzień, task)` przenosi tytuł,
  dzień i godzinę, `task.back` wraca; szkic zadania zostaje do zapisu albo Anuluj.
- **Tydzień w Zadaniach:** `WeekMonthCalendar` `offset` (palcem i strzałkami, „Dziś” wraca), podpis `utils/weekLabel.ts`.

### Ból zamknięty sam ma „Cofnij” (2026-12-28)
Wyjście z formularza Ciało zamyka niepotwierdzone bóle (`wellbeingStore.closeUnconfirmed`) i pokazuje pasek „Przeszło: …” z „Cofnij”.
Cofnięty ból dalej trwa, bez wpisu na dziś, więc następny wpis pyta o niego znowu.

## SAMOPOCZUCIE: MAPA, OŚ, STRONA HUMORU, SZUKANIE (2026-12-26)

- **Strona humoru** (`MoodStatsSheet`, user: „pixel year spoko, ale za dużo kolorów, nie wiadomo na co patrzymy”): kolor ma
  TYLKO rok w pikselach (`components/mood/YearPixels.tsx`, paleta `CALM_COLORS` / `calmColor` w `types/mood`: zwykły dzień
  szary, zielony lepszy, czerwony gorszy). Reszta biało-szara. Kolejność: rok (przełącznik Humor/Sen, stuknięcie
  dnia = co wtedy było; na górze, żeby podgląd dnia mieścił się bez przewijania) → 30 dni: słowo + słupki humoru i snu → „Lepszy, gdy / Gorszy, gdy” (`splitLinks`, bez wierszy
  „bez różnicy”) → dni tygodnia (wyróżniony tylko odstający, `oddWeekday` ≥ 0,3) → dobre rzeczy → tagi.
- **Historia ciała** (`WellbeingHistorySheet`, logika `utils/bodyHistory.ts`): tryby Dzień / 30 dni / Cały czas. W okresie
  mapa = częstość (`placeStats` + `heat`), pod nią „Najczęściej”, stuknięcie = tamten dzień. Model przybliża się jak w
  formularzu (`tapResult`), lista filtruje się do miejsca (`inLevel` / `painIn`). `Body3D autoTurn` staje przodem albo tyłem
  tam, gdzie plamy są większe (to samo w kaflu, `betterSide`). Warstwy wspólne z formularzem: `LayerTabs`.
- **Oś** (`BodyTimeline`): słupek = siła, linia na dole łączy dni pod rząd, niebieski = swędzenie itp., kropka = zapis
  samopoczucia; strzałki skaczą do sąsiedniego zapisu (`nearEntry`).
- **Szukanie** (`globalSearch`): grupy `body` (epizody bólu, objawy, notatki) i `mood` (notatka, tagi, ocena). `bodyWords`
  zdejmuje „kiedy ostatnio mnie…” i końcówki, więc działa „kiedy bolał mnie brzuch”. Wynik otwiera `/daily?body=DATA`
  albo `/daily?moodDay=DATA`. Moduł Humor wyłączony = bez tych grup. Testy: `bodyHistory`, `globalSearch`, `moodStats`.

## BATERIA: ANIMACJE, NOC, ZEGAREK, WIDGET (2026-12-26)

Pomiar w wersji webowej (CPU wątku głównego w bezczynności): Dashboard 35–39%, Daily 11%, Finanse 12–14%, a z otwartym oknem
nadal 13%. Po zmianie: pod otwartym oknem i po 30 s bez dotyku 0–0,7%. Na telefonie liczyć z „Praca w tle (bateria)”.
- `services/rest.ts`: `useRest.idle` (30 s bez dotyku) i `SheetIdCtx`. `useActive()` (pixelAnim) = fokus + na wierzchu + nic
  nie zasłania (`useSheetStack`) + ktoś używa. Scena w samym arkuszu (okno pogody) rusza się dalej. `useLoop` po przerwie rusza
  z miejsca, w którym stanęła. Nowa animacja w pętli = zawsze `useLoop(ms, useActive())`, nigdy goły `Animated.loop`.
  Wyłącznik: Ustawienia → Wygląd i język → „Animacje odpoczywają” (`animStore.rest`, tylko telefon; komputer nie odpoczywa).
- Tło: między 1:00 a 4:59 przebieg robi tylko próbkę baterii (`isQuietNight`), bez wczytywania danych i zegarka.
- Zegarek: appka prosi o baterię przy otwarciu tylko, gdy odczyt ma > 10 min (ręczne odświeżenie zawsze); zegarek co 15 min
  sprawdza, ale wysyła dopiero przy zmianie poziomu/ładowania albo po ~1 h (`BatteryReporter onlyIfChanged`, nowa appka na zegarku).
- Widget pogody: co 1 h zamiast co 30 min (nowy APK).

## PRZEŁOM ROKU (2026-12-29)
Próba z przestawionym zegarem (31.12, 1.01, 2.01, północ przy otwartej appce). Testy: `__tests__/newYearEdge.test.ts`.
- **Wypłata przed czasem:** `paycheckTargetMonth(e, emp, pays)` + `paidEarly`: przelew z ostatnich 3 dni miesiąca w pracy, która zwykle
  płaci do 10., jest za ten miesiąc (31.12 zamiast 1.01), a nie drugi raz za poprzedni. Zawsze podawaj `pays` (wypłaty tej pracy).
  Kto płaci zawsze 30., pierwsza wypłata w ogóle i ręcznie wybrany miesiąc: bez zmian. Następna wypłata jest wtedy za kolejny miesiąc.
- **Potrącenia (`payroll`) nie są rachunkami** w `detectRecurringSubscriptions` (LuxMed był „zaległy” mimo potrącenia).
- **Do końca miesiąca:** `leftToPay` w `utils/recurringBills.ts` liczy też zaległe z poprzedniego miesiąca. Termin wykrytej opłaty bierz
  z `upcomingPayments`, nie z `billNextDue` (ten w dniu płatności skacze o miesiąc).
- **Północ przy otwartej appce:** Stałe opłaty, Praca i liczba kart w Daily odświeżają się z `useToday` / `dayKey`.

## TWÓJ ROK (2026-12-26)

**2026-12-31 (user: „liczby animowane, więcej koloru, są błędy”):** `components/daily/yearAnim.tsx` = `Rise`, `Pop`, `Count`, `GrowBar`, `FillBar`,
`Burst`, `Glow`; startują, gdy strona jest widoczna (`PageCtx`), a wyłączone animacje (`useMoves`) dają od razu stan końcowy. Jeden kolor na stronę (`HUE`).
Liczby: `carPurchase` (vehicleMatch) oddziela kupno auta od kosztu jazdy (też w `costPerKm`), „za kilometr” od 1000 km; `groups` = całe jedzenie i całe
stałe opłaty jako pozycje; początek roku i „najtańszy miesiąc” pomijają pojedyncze wpisy; `NOT_GOOD` odsiewa smutne „dobre rzeczy”. Koniec = kafelki roku.
Pełnoekranowe podsumowanie roku, jedna rzecz na stronę (przesunięcie, stuknięcie prawo/lewo, „Dalej”).
- `utils/yearStory.ts` (`buildYearStory`, testy `yearStory.test.ts`): liczby bazowe z karty roku (`utils/yearCard.ts`) plus miesiące,
  ulubiony sklep i produkt, praca, piksele humoru, najczęstszy ból, dobre rzeczy. Sekcja bez danych = null → strona znika.
  Wyłączony moduł (Pojazdy, Praca, Samopoczucie…) też nie ma strony. Nic nie jest zapisywane.
- `components/daily/YearStory.tsx`: własny `Modal` (nie arkusz), ale zgłoszony w `sheetOpened` + `SheetIdCtx`. Nowa strona = `add(klucz, …)`
  w `storyPages`. Rysują się tylko strony sąsiednie.
- Otwarcie: Kolekcja (kafel Miesiąc → karty → „Obejrzyj”), od 20.12 „na razie” (`storyYear`); samo 31.12 / w styczniu (`yearPopupFor`).
  Podgląd „na razie” nie zapisuje `yearSeen`.
- `store/popupStore.ts`: Ustawienia → Ekrany i moduły → „Okno z podsumowaniem” (karta miesiąca i rok).

## DROBNY TEKST, SIATKA HUMORU, KOSZ (2026-12-27)

- Skala pisma zaczyna się od 11 (dawne 10 → 11, 11 → 12; podpis kafla `T.cap` 12). 10 zostaje tylko w kratkach kalendarza i widżetach;
  pilnuje `__tests__/lookScale.test.ts`.
- Humor (`MoodModal`): kolejność siatka → „Co czujesz?” → sen → dobra rzecz. Wymagane pole zawsze pierwsze.
- `TaskRow` bez kosza: usuwanie = przytrzymanie wiersza albo szczegóły zadania (oba z potwierdzeniem). Tytuł bez chipów ma 2 linie.

## NOCNY AUDYT — KWOTY, PRYWATNOŚĆ, CZĘŚĆ NATYWNA (2026-12-27)

- **Kwota prawdziwej płatności jest nietykalna.** Wydatek z banku (`bankMatched`, kwota > 0) albo z paragonem nie
  zmienia kwoty przez formularz tankowania (`realPayment` w `services/vehicleFuelLog.ts`) ani przez niepełny paragon
  (`mergeReceiptInto`); inna kwota paliwa zostaje tylko w tankowaniu (`FuelLog.ownAmount` wyłącza `syncCarCosts`).
  Płatność w obcej walucie czeka na kwotę w zł także po dołączeniu paragonu.
- **„Cofnij” oddaje stan sprzed**: historia banku trzyma `undo` (`BankUndo`: poprzednia grupa/kategoria/`bankAt`
  i dopisany nadawca wypłaty). Podpięcie płatności do auta zapisuje we wpisie `linkAdded` (przypięcie, tagi) —
  usunięcie wpisu zdejmuje dokładnie to. Wydatek skasowany w Finansach powstaje od nowa po zmianie kwoty wpisu auta.
- **Części z paragonu** mają `ReceiptItem.vehicleId` = pojazd, przy którym je zużyto; `vehicleShare` liczy je tylko
  jemu. „Paliwo” auta na paragonie ze stacji = same pozycje paliwa.
- **Cudze i odznaczone** (`isOthersMoney`, `excluded`) nie wchodzą też do: nagłówków Transakcji, Produktów, „Twojego
  roku”, zależności humoru. CSV: przelew własny w obie strony = „przelew/pominięte”, tekst jak formuła z apostrofem.
- **Bank**: `raw` w kolejce zamaskowany, `isLoosePkg` (SMS, poczta, sklepy) nigdy automatem, własne powiadomienia Sapp
  pomijane (JS i nasłuch). `wipeLocalFiles()` przy usunięciu konta i zmianie właściciela kasuje pliki `*.json`
  z katalogu appki i zaplanowane powiadomienia. `allowBackup: false`.
- **Alarm**: treść ze stukniętego powiadomienia (Bundle „notification”), potem lista po godzinie; zadanie odhaczone
  na widgecie/zegarku nie dzwoni (`alreadyDone` czyta `widget_toggle_queue.json`). Teksty natywne też po angielsku.
- **Dzień się zmienia przy otwartym ekranie**: `useToday()` (hooks/useMinuteClock.ts) w Daily, Zadaniach, Finansach;
  Dashboard i Praca mają `useMinuteClock()`. Nowy ekran liczący „dziś” bierze `useToday()`, nie `todayISO()` w renderze.
  Koniec wydarzenia zawsze przez `eventEnd` z utils/countdown.ts (północ, kilka dni) — też zegarek. Dzień odhaczenia =
  `completedDay` (lokalny), nie `completedAt.slice`. Rok zarobków = `PayMonthRow.parts` (po dacie wpłaty).
- **Etat**: święto w sobotę zmniejsza wymiar o dzień (`saturdayHolidays`). Wypłata „za bieżący miesiąc” z 1.–4. dnia
  liczy się za poprzedni.
- **Tło**: pierwszy przebieg po północy jest pełny (`lastRun` nie z dzisiaj), reszta nocy tylko bateria.

## TRZECIA TURA AUDYTU (2026-12-27)

**Powiadomienia.** `services/staleNotifs.ts` `hideSettled(notifee, done)` chowa z ekranu powiadomienia o sprawach już załatwionych
(opłacone, wymienione, odhaczone); wołają je `billReminders`, `replaceReminders`, `taskReminders`. `services/dueReminders.ts`
`syncDueReminders` planuje opłaty i wymiany raz dziennie: z pracy w tle (`backgroundRefresh`) i po powrocie do appki
(`useBillReminderSync`). `utils/ownerKey.ts` `OWNER_KEY` = czy na telefonie są czyjeś dane; bez nich przypomnienia nie wychodzą.
Budżet: zmiana limitu = `resetNotified`. Ustawienia: „Powiadomienia zablokowane” (`notif-allow`) i „Wycisz wybrane” (`notif-channels`).

**Zegarek i widgety.** `wearSnapshot`: `next` do 12 wydarzeń, `steps` do 40, `open` i `late` = pełne liczby (lista ma 10). `t` = kiedy
powstał; zegarek nie bierze starszego niż ma, a po północy bez nowego nie pokazuje wczorajszych jako „dziś”. Widget zadań: `n`, `late`,
`names` w snapshocie, `dropRow` (Kotlin) usuwa wiersz i poprawia nagłówek, 700 ms przerwy między stuknięciami w ten sam wiersz.

**Bank i paragon** (`utils/bankNotification.ts`):
- Kwota: `bankPaidOf(e)` = ile zeszło z konta, `bankPaidWith(paid, items)` = to minus pozycje odznaczone przez usera (podejrzane się nie
  liczą). Używają: `mergeReceiptInto`, `AddExpenseModal`, `commitBankTx`. Paragon nigdy nie zmienia kwoty z banku sam z siebie.
  Kwotę z banku pamięta `Expense.bankPaid` (ważna, póki zgadza się z `amount`). Zaznaczone = dokładnie ta kwota → nic się nie odejmuje.
- `amountMatches(e, kwota, waluta?)`: obca waluta pasuje tylko do `originalAmount`; `Expense.receiptTotal` = suma z paragonu (dopasowanie,
  gdy parser zgubił pozycję).
- Ta sama płatność drugi raz = `sameBankMoment` (≤ 5 min, też przez północ). Wyjątek: ta sama appka podaje w treści sekundy
  (`tx.exact` + `tx.pkg`, na wpisie `bankSrc`) i są różne = dwie płatności.
- Kierunek liczy się z treści przed „ w SKLEP”; `isNotDone` odrzuca nieudane, anulowane, oczekujące, reklamy i podsumowania.
- Sklep: `shopName` (`SHOP_NOISE` wycina kartę, datę, kwotę). Przelew: `storeKey` = cały odbiorca; bez odbiorcy pamięć nie działa.
- `merchantFor` dla przelewu sprawdza też stary klucz (pierwsze słowo), ale tylko gdy `nameFrom` to ten sam odbiorca.
- `merchantMemory` pamięta też `fvOverride` i `expenseCategory`; `suggestedFv` / `suggestedCat` na płatności = co podpowiedziano
  (zmiana = korekta, a przy łączeniu z istniejącym wpisem podpowiedź niczego nie nadpisuje).
- Przychody: `findIncomeForBankTx` (karta przeglądu i `commitBankTx` pytają o to samo); gotówka i inna osoba z sąsiedniego dnia nie łączą się.
- Powtórka = `undo: { noop: true }`, więc „Cofnij” nic nie zmienia.
- Paragon: tysiące z odstępem, wybierany odczyt bliższy sumie; kilka „Płatność” albo „Reszta” → liczy się „SUMA PLN”.

**Formularze.** `AppBottomSheet` ma `guard={[...pola]}`: gdy treść różni się od tej z otwarcia, pierwsze stuknięcie w tło albo „wstecz”
tylko ostrzega (pasek u góry „Nie zapisano…”), drugie albo stuknięcie w pasek zamyka; `guardKey` = formularz wczytał inną rzecz. Nowy formularz bez szkicu powinien go dostać. Formularze ze szkicem (nowy wydatek,
zadanie, wydarzenie) go nie potrzebują. Przycisk zapisu mówi, czego brakuje. `DatePill past` = bez daty z przyszłości.

## KWOTY I POWTARZANIE (2026-12-27)

**Kwoty.**
- `TxHit.part` (`utils/txFilter.ts`) = część wydatku należąca do filtra rodzaju; sumy, grupy i wiersz liczą `hitSpent(h)`, nie `netSpent(e)`.
- `accountOut(e)` (`utils/balance.ts`) = ile zeszło z konta (`bankPaidOf`), gdy pozycja jest odznaczona. Koszt (`amount`) zostaje mniejszy.
  Działa od `FULL_PAID_FROM`; starsze wpisy liczą się po staremu, bo saldo było już wyrównane ręcznie.
- „+/−” pod Saldem pomija `payroll` (LuxMed z wypłaty); w Stałych dalej jest.
- `changeDeduction` (`utils/payroll.ts`): nowa kwota potrącenia od najbliższej wypłaty, stare dostaje `until`. UI: Praca → Edytuj → kwota.
- Ten sam przychód pod inną nazwą (±3 dni): `incomeTwin` / `unansweredTwin` (karta banku pyta, automat czeka, `PendingBankTx.sameIncome`),
  w drugą stronę `findIncomeDuplicate` + `mergeIncomeInto` (formularz pyta; nadawca z banku zostaje, nazwa usera idzie do opisu).

**Zadania powtarzalne** (`utils/taskRepeat.ts`, `Task.repeat`). Zawsze jedno otwarte wystąpienie; następne tworzy `calendarStore.updateTask` przy
`status: 'done'`, więc działa z listy, powiadomienia, widgetu i zegarka. Nie odhaczaj zadań z pominięciem `updateTask`. Id `<seria>_r<numer>` jest
stałe, żeby dwa urządzenia nie zrobiły dubla. Tygodnie i miesiące trzymają się kalendarza, „co N dni” liczy się od zrobienia. Cofnięcie
odhaczenia usuwa następne, o ile nikt go nie ruszył. Usunięcie otwartego = koniec serii.
Kolejne powtórzenia (2026-12-28) nie są zadaniami, tylko podglądem: `futureDues(t, od, do, dziś)` → „Powtórzenia” w `DayDetailModal` i kropka przy dniu
z zadaniem w `WeekMonthCalendar`/`MonthViewModal` (`taskDaysIn`). Z tytułu: `parseTaskWhen` oddaje też `repeat` („co wtorek i czwartek”, „codziennie”,
„co 2 tygodnie”, „w soboty”, „10. każdego miesiąca”; samo „w niedziele” = jeden dzień). Wybór w formularzu wygrywa z tytułem (`plannedRepeat`).

## WYMIANA LICZNIKA I SPRZEDAŻ (2026-12-28)

**Licznik** (`utils/odoSwap.ts`, `Vehicle.odoSwaps`, okno `components/vehicles/OdoSwapSheet.tsx`). Każdy przebieg zapisany w danych
(tankowanie, serwis, odczyt, zakup) jest ŁĄCZNY, więc statystyki i terminy o wymianie nie wiedzą. Liczby z zegara są tylko na wejściu
i wyjściu: `toTotal` przy zapisie, `toDash` / `dashOf` / `lastDash` przy wyświetlaniu. Nowe pole przebiegu: tekst = zegar,
`odometerFromText` oddaje już łączny. Nowy napis z `odometerKm` = przez `toDash`, inaczej po wymianie pokaże inną liczbę niż auto.
`addSwap` przesuwa odczyty wpisane już z nowego zegara, `dropLastSwap` je cofa.

**Sprzedaż** (`Vehicle.soldOn`, okno `SoldSheet.tsx`, wejście: Edytuj pojazd). Sprzedany pojazd: bez terminów, kontrolek i przypomnień
(`vehicleDeadlines`, `vehicleLamps`, `carMaintItems`), bez kafla na Dashboardzie i poza wyborem w tankowaniu i Wymianach (`activeVehicles`).
Wydatki dzieli data: `mainFor` i `notHis` w `vehicleMatch.ts` zostawiają paliwo i tag do dnia sprzedaży staremu autu, potem idą do
następnego głównego; ręczne przypięcie wygrywa. Sprzedany trzyma `isMainCar` (był główny za swoich czasów), `mainCarId` go pomija.

## STARY START APPKI (2026-12-28)

Android trzyma intent okna także po przeładowaniu JS, więc `getInitialURL` i `notifee.getInitialNotification` oddają stary link
z widgetu albo stare powiadomienie drugi raz (po aktualizacji OTA otwierało się ostatnio odhaczone zadanie). `services/launchGuard.ts`:
`markReload()` przed KAŻDYM `Updates.reloadAsync`, `startLink` w `app/+native-intent.tsx`, `staleLaunch` w `useNotifeeAlertLaunch`.
Świeże stuknięcie w powiadomienie ma `pressAction`, to przepisane z intentu nie ma. Alarm pełnoekranowy zawsze przechodzi.
Okno odtworzone po ubiciu appki przez Androida: `plugins/withFreshIntent.js` czyści intent w `MainActivity.onCreate`, a w `onNewIntent` zapamiętuje najnowszy.

**Kalendarz:** całodniowe w „Najbliższych” (`utils/upcomingAllDay.ts`; trwające od wcześniej = „Trwa”). Odrzucone zaproszenia Google:
`CalendarEvent.declined`, ukrywane w `useGoogleCalendarSync` po szukaniu dubli, przełącznik `tagPrefsStore.declined` (Ustawienia → Kalendarz).
Na komputerze sekcje „Widgety” i „Wibracje i bateria” są ukryte (koniec `buildSections`).

## PARAGON ZE ZDJĘCIA (2026-12-28)
Formularz wydatku → „Zdjęcie” → aparat albo galeria; też „Udostępnij” zdjęcie do sapp2. Wszystko w telefonie, bez internetu, zdjęcie znika po odczycie.
- **Natywne:** `plugins/withReceiptOcr.js` kopiuje `plugins/ocr/*.java`. `ReceiptOcr` = rdzeń w czystej Javie (linie tekstu → obrót zdjęcia → znaki →
  rozdzielenie kilku paragonów → wiersze). `OcrService` działa w procesie `:ocr` i po odczycie kończy go, więc brak pamięci nie zabija appki;
  `MainApplication.onCreate` wychodzi tam wcześniej (`OcrService.inOcrProcess()`). `ReceiptOcrModule`: `available`, `pick`, `pending`, `read`.
- **Modele** PP-OCRv6 small (31 MB, Apache 2.0) nie są w repo: prebuild pobiera je (PyPI, zapasowo ModelScope) i sprawdza SHA-256. Znaki modelu
  są wpisane w `CHARS`/`CLASSES`, zmiana modelu = nowa tabela. Biblioteka ONNX Runtime 1.22 tylko dla arm64. Appka bez x86 (emulatory).
- **`fingerprint.config.js`** dolicza `plugins/ocr`: bez tego zmiana w Javie poszłaby jako OTA i telefon by jej nie dostał.
- **JS:** `services/receiptPhoto.ts` → `utils/receiptPhotoText.ts` (`cleanPhotoText` literówki odczytu; `photoReceipts` wybór paragonu, wydruk
  niefiskalny odpada, `sure` = pozycje równe sumie WYDRUKOWANEJ, `printedTotal`) → ta sama `runParse` co wklejka. UI: `components/finances/ReceiptPhoto.tsx`.
- **Próbowanie układów (2026-12-29):** `otherLayout` w `receiptParser.ts`: gdy pozycje nie dają wydrukowanej sumy, próbuje układów (ogólny, Biedronka,
  Kaufland) i bierze ten, który daje ją co do grosza (i ma co najmniej połowę pozycji). Nowy sklep = najpierw sprawdź, czy to nie wystarcza.
- **Zwykła kasa fiskalna (2026-12-29):** `parseFiscal` (najpierw w `otherLayout`): „nazwa 2szt. x5,00 10,00A” albo nazwa w jednej linii, a ilość pod nią;
  opust w jednej lub dwóch liniach schodzi z pozycji wyżej; „Pompa # 4” i kod EAN znikają z nazwy. Wchodzi, gdy suma się nie zgadza albo nazwą została
  linia z ilością, i tylko gdy ilość × cena = wartość, a całość = wydrukowana suma. Nieznany sklep: `headerName` = pierwsza linia nagłówka z flagą
  `storeGuess` (nie nadpisuje nazwy z banku, nie jest kluczem pamięci sklepu). Testy: `receiptFiscal.test.ts`.
- **Kategorie rzeczy innych niż jedzenie (2026-12-29):** `utils/itemCategory.ts` (`guessItemCategory`), wołane w `AddExpenseModal.withMemory`. Pierwszeństwo:
  wybór usera dla tej nazwy (także „Brak” = pusty wpis w `nonFood`) → reguła kategorii → kategoria całego wydatku → podpowiedź → jedzenie z parsera.
  `autoCat` żyje tylko w formularzu; podpowiedzi nie zapisują się do pamięci produktów. „Części” i „Paliwo” celowo bez podpowiedzi (koszty auta).
  „Dom” = drobiazgi i wyposażenie, osobno „Remont i narzędzia” i „Ogród i rośliny”.
  Wyłącznik: Ustawienia → Finanse → „Kategorie z nazw” (`popupStore.itemCats`).
- **„Popraw linie” (2026-12-29):** `utils/receiptLines.ts` + `components/finances/ReceiptLinesSheet.tsx`; przycisk w formularzu tylko, gdy suma się nie
  zgadza albo jej nie widać. Role linii: produkt, rabat, suma, pomiń; start = odczyt parsera, `itemsFromLines` nanosi tylko różnicę.
  Pamięć: `productMemoryStore.receipts` (płaska mapa, sync i kopia): „sklep|litery linii” → rola, „nip:…|@” → nazwa sklepu. Uczy się i działa tylko, gdy
  suma się zgadza (`learnLines`, `applyRules`), nazwa sklepu przy zapisie wydatku (`learnShop`). Wyłącznik: Ustawienia → Finanse (`popupStore.receipts`).
- **Kaufland:** kupon z „Pozycje:” idzie na te pozycje, bez „Pozycje:” na cały paragon (oprócz „*”), tylko gdy tłumaczy różnicę do sumy co do grosza.
- **E-paragon w PDF (2026-12-29):** „Udostępnij” (`application/pdf`) albo `pick('pdf')`. `OcrService.isPdf` patrzy na zawartość, `readPdf` rysuje strony
  (`PdfRenderer`, do 12) i czyta je modelem, bo PDF Biedronki to same obrazy bez tekstu. Strona wyższa niż 3200 px idzie kawałkami ciętymi w pustym
  miejscu (`ReceiptOcr.readPage`/`gap`). `read` oddaje wtedy `{pages}`, a `joinPages` skleja strony: nowy paragon dopiero, gdy poprzedni ma sumę i ta strona
  też. Przycisk zależy od `receiptPdfAvailable` (starszy APK go nie ma). Testy: `__tests__/receiptPdf.test.ts`.
- **Długi paragon z daleka:** gdy linie po zmniejszeniu mają < 22 px (`LINE_OK`), `closer()` szuka drugi raz na wycinku z tekstem, w powiększeniu
  i w kawałkach z zakładką (kawałek ≤ pierwszy obraz, więc pamięć podobna).
- **Lidl z kasy:** `lidlBlocks` składa „pozycja / OPUST / cena po” w jeden produkt z rabatem. Ilość × cena, opust i cena po sprawdzają się nawzajem:
  jedną zgubioną liczbę liczymy, przy niezgodzie blok zostaje jak był. Suma = „DO ZAPŁATY” (z kaucją), nie „SUMA PLN”.
- **Nazwy:** `utils/receiptNames.ts` poprawia tylko litery o tym samym kształcie (w/u, m/n, ł/t, &/8): najpierw produkt z zapisanych paragonów
  (`knownNames`), potem słowa ze słownika (`FOOD_WORDS` + lista). Inna cyfra albo litera na końcu = inny produkt. Tylko zdjęcia, nie wklejka.
- **Appka zamknięta pod aparatem:** zdjęcie czeka w `cache/ocr/camera.jpg`, oddaje je `pending()` w `useShareReceiptLaunch`.
- **Papier z Kauflandu, Biedronki i sklepów LPP (2026-12-29):** idą przez `parseFiscal`. Kaufland: znacznik po nazwie (`KFL_MARK`: t/H/i), nazwa
  w osobnej linii. LPP (Sinsay, Mohito, Cropp, House): kod artykułu wypada, a gdy zdjęcie zgubi samotną ilość, liczy ją dzielenie (`FISCAL_NO_QTY`).
  Skrawek sąsiedniego paragonu przy prawej krawędzi zdejmuje `cutNeighbour` (od 6 takich wierszy). Sklejone nazwy („SerekWiejski150g”) do kategorii
  rozdziela `splitGlued`, na liście zostają jak na wydruku. Testy: `receiptPaperShops.test.ts`.
- **Pomiar na komputerze:** `scripts/ocr-test/README.md`. Zdjęć paragonów nie wkładać do repo.

## IKONY APPEK NA KOMPUTERZE (2026-12-28)
Dokument `screenIcons` w `cloudSync` (`utils/appIcons.ts`): telefon wysyła ikony 8 najczęstszych appek z każdego z 7 dni (do 500 kB), tylko gdy dojdzie nowa ikona.
Komputer tylko czyta. Kafel „Telefon dziś”: ikona i czas, bez nazwy; zanim ikona dojdzie, pierwsza litera.

## TANKOWANIE Z PARAGONU (2026-12-28)
`utils/receiptFuel.ts`: `receiptFuel(wydatek)` = litry, kwota samego paliwa i rodzaj z pozycji paragonu; `receiptFuelVehicle` = pojazd (jak w kosztach, a gdy
- **Stacja i rabat przy tankowaniu (2027-01-02)**: `FuelLog.station` / `discount` (zł), `amount` = zawsze zapłacone, cena z pylonu = `pumpPrice`. Liczenie w `utils/fuelStations.ts` (`stationOf` czyta też z podpiętej płatności, `stationChoices` = przyciski, `stationStats` = „Ceny na stacjach” w `VehicleInfoSheet`). Tylko własne ceny.
główne auto nie jeździ na tym paliwie, jedyny pasujący). Zapis paragonu w `AddExpenseModal` → `services/fuelEditor.ts fuelFromReceipt` → globalny
`components/vehicles/FuelFromReceipt.tsx` (w `_layout`, bo formularz wydatku znika po zapisie). `FuelSheet` sam bierze litry z paragonu wszędzie, gdzie dostaje
`prefill.expenseId` (też „Do uzupełnienia” w Pojazdach). Wyłącznik: Ustawienia → Finanse → „Tankowanie z paragonu” (`popupStore.fuel`).

## CISZA PO WYLOGOWANIU (2026-12-28)
`services/signedOut.ts`: „Wyloguj” kasuje zaplanowane i wiszące powiadomienia, a każdy plan pyta `isSignedOut()` (pilnuje `__tests__/signedOut.test.ts`, także
dla nowych serwisów). **Widgety i zegarek:** `services/surfaces.ts` (`refreshSurfaces`, `pushWear`, jedyna droga danych na zegarek) wysyła po wylogowaniu puste dane
z „Zaloguj się” (`signedOutTasks`, `signedOutNote`, `signedOutWear` z `out: true`); pogoda zostaje. Nowy widget z danymi konta dopisz w `surfaces.ts`.
Wraca w `useCloudSync` po `ensureDataOwner`, więc inne konto nie dostanie cudzych przypomnień. Wygasła sesja nie wycisza.

## DZWONECZEK (2026-12-29)
User: „żeby można było wrócić do powiadomienia, cofnąć akcję do 24 h”. Ikona w `ui/NavBar.tsx` (i `DesktopTabs`), okno `components/HistorySheet.tsx` (jedno, w
`app/_layout.tsx`), wyłącznik Ustawienia → Ekrany i moduły → „Dzwoneczek” (`popupStore.history`; wyłączenie czyści historię).
- **Spis:** `store/historyStore.ts` (`cache-history-v1`, tylko ten telefon, poza kopią), max 100 wpisów, 24 h. Kropka = nowe powiadomienie, nie własna zmiana.
- **Cofanie:** każde `offerUndo` / `removeWithUndo` trafia tu samo. `services/history.ts` słucha store'ów z `TRACKED` i zmiany z tego samego obiegu zapisuje przez
  `utils/undoPatch.ts` `diff` jako dane pod `cache-undo-<id>` (działa po zamknięciu appki). `undo` rusza tylko pola, które od tamtej pory się nie zmieniły.
  **Zmiana musi być w tym samym obiegu co `offerUndo`** (bez `await` pomiędzy); kilka kroków = trzeci argument `offerUndo(label, fn, '/ekran')` i wpis prowadzi na ekran.
  Nowy store z „Cofnij” → dopisz do `TRACKED`.
- **Powiadomienia:** `notifeeBackground.handleDelivered` → `logNotification`; stuknięcie = `services/notifRoute.ts` (wspólne z powiadomieniem). Nowe `data.route` → dopisz tam i w `NOTIF_ROUTES`.
- **Bank:** nowy wiersz historii kolejki → wpis o godzinie płatności; stan („czeka”, „zapisane”, „cofnięte”) liczy na żywo `utils/bankEntry.ts` i tam prowadzi stuknięcie.
  Nierozpoznane też (→ „Wzory powiadomień”). Poza dzwoneczkiem: bateria zegarka (natywne powiadomienie, bez JS) i testy alarmów.
Testy: `undoPatch`, `history`.

## STAŁE OPŁATY — UKŁAD (2026-12-29)
`app/subscriptions.tsx`: na górze „ile jeszcze w tym miesiącu” (`leftToPay`), obok koszt na miesiąc i rok. Lista po terminie w grupach `splitSubs` (utils/recurringBills.ts):
„Do zapłaty” (ten miesiąc albo najbliższe 7 dni), „Opłacone”, „Później”; przy sortowaniu po koszcie i nazwie jedna lista. „Dodaj opłatę” na dole. Czerwone tylko dziś i zaległe,
pomarańczowe do 7 dni.

## TABELA, LOGOWANIE, PIERWSZY START — UKŁAD (2026-12-29)

- **Tabela wydatków** (`app/expense-table.tsx`): średnia stoi pod nazwą wiersza, „Razem” za ostatnim miesiącem. Szerokość kolumn
  liczona z najdłuższej kwoty (`width`), a start przewinięcia z liczby kolumn, nie z pomiaru treści. „Zwiń” zwija wszystkie grupy.
- **Logowanie**: przycisk na dole, pod nim co bierzemy z konta; tekst ma się zgadzać z zakresem zgód w `services/googleAuth.ts`.
- **Nazwa zakładki w tekstach to „Start”** (EN „Home”), nie „Dashboard”; „dashboard” zostaje słowem w szukaniu i w kodzie.

## START I SZUKANIE — UKŁAD (2026-12-29)

- **Miejsca** (`src/components/guide/places.ts`): jedna lista ekranów (`SCREENS`), czynności (`WANTS`) i skrótów (`SHORTCUTS`) dla
  Przewodnika i Szukaj. Nowy ekran albo ważna czynność → dopisz tu razem ze słowami `kw`, którymi ktoś o to zapyta
  („budżet”, „paliwo”). Dopasowanie: `utils/placeSearch.ts` (`findPlaces`, test `placeSearch`).
- **Szukaj** (`app/search.tsx`): najpierw „Ekrany i funkcje”, potem wpisy po 4 z grupy + „Pokaż wszystkie (n)”; pasek u góry
  z liczbami zawęża do jednej grupy. Wyłączony moduł i dzwoneczek znikają z miejsc.
- **Najbliższe eventy**: termin zadania to słowa „do pt.” w kolumnie czasu (`byWhen`), bez plakietki; tytuł w dwóch liniach;
  zera w nagłówku ukryte (`upcomingInfo`).

## FINANSE I DAILY — UKŁAD OKIEN (2026-12-29)
Kafle obu ekranów zostały jak ustalone z userem; zmieniły się okna, które się z nich otwierają.
- **Wydatki** (`components/dashboard/WydatkiModal.tsx`): tytuł, miesiąc i strzałki w jednym rzędzie. Wszystkie zakładki budują się z `dashboard/Breakdown.tsx`
  (`BreakdownCard` + `BreakdownRow`: nazwa w 2 liniach, pasek pod spodem) — nowy podział dodawaj tym samym wierszem. Zmienne pokazują 8 transakcji i „Pokaż wszystkie”.
  Tygodnie jedzenia podpisane dniami („8–14”). Miesiąc i rok bez danych = jedno zdanie zamiast pustego wykresu (`FoodBreakdownCard`, `TrendCard`).
- **Transakcje:** filtry obok szukania, nagłówek dnia jaśniejszy od wierszy, wpływy pod wydatkami.
- **Budżety** (`BudgetSheet`): karta krótka (wydane, pasek, zostało), po stuknięciu miesiące, „Zmień limit” i kosz. „Nowy budżet” w stopce, wybór zakresu na górze listy.
- **Urlop w Pracy (2027-01-01):** `utils/workLeave.ts`. `jobCalendar(events, emp)` = jedyne źródło „co z kalendarza jest pracą”: zmiany +
  płatny urlop (`work`, wpis z polem `leave`) i wszystkie dni urlopu (`leave`); wynik pamiętany po liście i pracy (WeakMap), godziny przez
  `jobHours`. Nowy kod liczący godziny pracy bierze to, nie `isWorkEvent`. Rozpoznawanie w `workEvents.isLeaveEvent`: „[UABC]”,
  „U[ABC]”, „UBISTRO” albo słowo „urlop” przy znaku/kolorze. Cały dzień urlopu zastępuje zmianę z grafiku, część dnia dokłada się do pełnego
  dnia. Bez godzin = typowa zmiana (mediana 90 dni), kilka dni = bez weekendów i świąt. `Employer.leavePaid/leaveDays/leaveOff`; karta
  `components/work/LeaveCard.tsx`; wyłącznik: Ustawienia → Kalendarz (`work-leave`, ustawia `leaveOff` we wszystkich pracach). Na etacie
  urlop nie zmienia pensji, liczą się tylko dni.
- **Do wypłaty (2027-01-01):** przycisk z kwotą w prawym górnym rogu kafla salda w Finansach (2027-01-02, wcześniej przełącznik w kaflu), stuknięcie otwiera `PaydaySheet`. `utils/payday.ts` (czyste:
  `nextPayday` = ręczny dzień → najbliższa wypłata z prac → koniec miesiąca; `paydayPlan` = saldo − opłaty przed wypłatą − kolejka banku −
  paliwo ± własne − „nietknięte”), `hooks/usePaydayPlan.ts` (żywe dane), `components/finances/PaydaySheet.tsx` (co się liczy).
  Ustawienia w `store/paydayStore.ts`: synchronizowane w `prefs.payday`, kopia `payday-v1`. Poprawka kwoty opłaty
  ma klucz `id@termin`, więc dotyczy jednego terminu; wyłączenie opłaty zostaje na kolejne miesiące. Terminy opłat liczy
  `recurringBills.paymentsUntil` (wspólne z „zostało w tym miesiącu”). Wyłącznik: Ustawienia → Finanse (`popupStore.payday`).
- **Gwarancje i zwroty (2027-01-01):** `utils/warranty.ts` (terminy, przypomnienia, podpowiedzi z wydatków), `store/warrantyStore.ts`
  (`warranties-v1`, `sync_warranties`, kopia), `components/finances/WarrantyTab.tsx` (trzecia zakładka Produktów) i `WarrantySheet.tsx`
  (też z pigułki „+ gwarancja” w edycji wydatku). Przypomnienia: `services/warrantyReminders.ts` (gwarancja 30 i 7 dni przed, zwrot 3 dni;
  dodane za późno: dzień przed), plan przy zmianie listy i raz dziennie w `dueReminders.ts`. Wejście z dzwoneczka, Startu i szukania:
  `/finances?warranty=<id|list>`. Zdjęcie paragonu tylko w pliku `warranty/<id>.<czas>.jpg` (`services/warrantyPhotos.ts`), poza chmurą i
  kopią; inne konto na telefonie kasuje katalog (`dataOwner.ts`). Wyłącznik `popupStore.warranties`.
- **Opłaty rok do roku (2027-01-02):** `utils/billHistory.ts` (czyste): `billHistories` dzieli wydatki na opłaty tymi samymi
  regułami co „opłacone” (rodzaj rachunku → usługa → słowo z nazwy i zbliżona kwota; dwie pasujące opłaty: imię, potem bliższa
  kwota), `tagHistory` = cały rodzaj (prąd w Daily, kafel i arkusz), `yearOverYear` = 12 par miesięcy + sumy lat. Porównanie całości
  pomija miesiące sprzed pierwszego rachunku i bieżący przed płatnością. Widok `components/finances/BillYear.tsx`, wejścia:
  `app/subscriptions.tsx` (nagłówek, edycja, `?year=1` z Przewodnika i Szukaj), `MonthPace.tsx`. Celowo bez alertów i kolorów.
- **Ceny produktów (2027-01-01):** `utils/productPrices.ts` (czyste liczenie) + `components/finances/ProductPrices.tsx` (zakładka „ceny” i
  warianty w rozwiniętym produkcie). Porównanie tylko za 100 g / 100 ml / sztukę. Wariant = nazwa bez rozmiaru (`productName`), więc 200 g i
  170 g tego samego masła to jedna historia, a grupa („Masło”) tylko zestawia. Rozmiar: wpisany > w nazwie > ważony; z podobnej nazwy NIE
  zgadujemy. Wpisany trzyma `productMemory.weight` z końcówkami klucza `|szt`, `|ml`, `|do:DATA` (waga przed zmianą opakowania) — czytać przez
  `weightFor`/`piecesFor`, nigdy `Object.keys` wprost. Zlepione nazwy Biedronki dzieli `splitCamel`. Zakładkę chowa `popupStore.prices`.
- **Produkty:** nazwy w 2 liniach; kupione raz = jedna kwota; pola bez danych (brak wagi) schowane.
- **Humor** (`MoodModal`): odczucia zawinięte, 8 najbardziej pasujących + zaznaczone, reszta pod „więcej (n)”.
- **Sen:** faza = pasek na całą szerokość z szarym polem normy. **Podsumowanie miesiąca:** wyjaśnienie porównania raz, na górze.

## ZADANIA I KALENDARZ — UKŁAD (2026-12-29)
- **Lista** (`app/(tabs)/tasks.tsx`): grupy `utils/taskGroups.ts` (Zaległe, Dziś, Najbliższe dni, Później, Bez terminu). `TaskRow group` = wysokość z treści, tytuł w dwóch
  liniach, termin bez powtarzania nagłówka; czerwony jest tylko nagłówek „Zaległe”. Seria dni pokazuje się od 2.
- **Formularz** (`AddTaskCard`): tytuł, termin, godzina, przypomnienie i znane tagi; reszta (powtarzanie, kroki, kolor, nowy tag) pod „Więcej”, które zamknięte
  wypisuje, co jest ustawione (`extras`). Nowe pole dopisz też tam.
- **Okno dnia i szczegóły wydarzenia:** przyciski przyklejone w stopce. W filtrach kalendarz zakresu jest zwinięty.

## BANK I NOTATKI — UKŁAD (2026-12-29)
- **Płatności z banku** (`app/bank-review.tsx`): karta = kwota, nazwa, kategorie (podpowiedziana pierwsza), Odrzuć i Zatwierdź. Tagi, „Zapisuj ten sklep sam” i „Popraw odczyt”
  w rozwijanym rzędzie (`more`). Lista sklepów zapisywanych samych jest tylko w `app/bank-templates.tsx`; karta i Historia mają do niej link.
- **Historia** (`app/bank-history.tsx`): dniami; stuknięcie pozycji pokazuje uwagę, treść powiadomienia, Cofnij i Szablon.
- **Notatki** (`app/notes.tsx`): dodawanie na dole; `NotePreview roomy` = wyższe wiersze listy (Daily zostaje gęste).

## PRZEWODNIK (2026-12-29)
User: „starting guide dla ludzi, żeby wiedzieli, co jest”, i czytelniej bez zabierania funkcji.
- **Podpowiedzi na ekranach:** treść `utils/tours.ts` (`TOURS`, max 4 na ekran, 1–2 zdania; zakładki oraz Praca, Wymiany, Pojazdy, Stałe opłaty, Notatki, bank — `tourFromPath`), rysuje `components/TourOverlay.tsx` (jedno, `app/_layout.tsx`).
  Podświetla prawdziwe kafelki: `<Tile spot="id">`, `<GlassAddButton spot>` albo `ref={spot('id')} collapsable={false}` (`services/spots.ts`). Miejsce niewidoczne = krok odpada.
  Kiedy: `onboardingStore.tours` = zakładki, na których pokażą się same. Ustawia je koniec `app/onboarding.tsx`; istniejące instalacje nie dostają. „Pomiń” wyłącza też resztę.
  Wyłącznik (i ponowne pokazanie): Ustawienia → Ekrany i moduły → „Podpowiedzi na ekranach”.
- **Ekran** `app/guide.tsx` (Ustawienia → Przewodnik, Szukaj → Przejdź do): pierwsze kroki odhaczane z prawdziwego stanu, „Pokaż mi ekran” (`useTour.ask`), „Chcę…” = od potrzeby do miejsca.
  Nowa funkcja, której ktoś mógłby szukać → dopisz do `WANTS`.
- **Podpisy:** dolny pasek („Start”, „Daily”, „Finanse”, „Zadania”; od 345 px, wyłącznik `popupStore.navLabels`), „Produkty / Pojazdy / Wymiany” i „Budżety” w Finansach.
Test: `tours` (każde miejsce istnieje w kodzie, dymek mieści się w oknie).

## Audyt 2026-12-31: gdzie są nowe zasady
- **Lista Transakcje** (`components/finances/TransactionsModal.tsx`): `TxList` = `Animated.FlatList` z `getItemLayout` (stałe wysokości z `useRowSizes`), przyklejony
  nagłówek to osobna warstwa `StickyHead` jadąca z `scrollY`. Nie łączyć `flex: 1` z `flexBasis: 'auto'`: na telefonie daje szerokość 0, w przeglądarce wygląda dobrze. Samo `flex: 1`
  w kolumnie bez własnej wysokości zeruje na telefonie wysokość rodzica (Kolekcja 2027-01-01) → `width: '100%', flexShrink: 1`. Angielski: każdy
  polski napis z kodu musi mieć tłumaczenie (`__tests__/i18nCoverage.test.ts`); `Text` tłumaczy każde dziecko JSX osobno.
- **Rabat z paragonu**: jedna funkcja `takeOff` (`receiptParser.ts`): mieści się w ostatniej pozycji → na nią, większy albo pod „PODSUMA” → na wszystkie.
  `foreignCurrency` = suma w obcej walucie (komunikat w `ReceiptPhoto`). `NOT_FOOD` = rzeczy z jedzeniem w nazwie. Rozmyty alias nazwy tylko przez `sameProduct`.
- **Bank**: `notMoney` w `bankNotification.ts` (prośby, limity, reklamy, zapowiedzi). Filtr w Kotlinie (`withBankNotificationListener.js`) ma być szerszy niż parser.
- **Przypomnienia**: nieodhaczone powtarzalne → `again` w `planTaskReminders`. `drainWidgetToggleQueue` ma wspólną obietnicę.
- **Opłaty**: `rollOverdueSubscription` przesuwa tylko do okna `OVERDUE_GRACE_DAYS`; dzień wykrytego rachunku 1–31 (`dayOfBill`, `dueIn`).
- **Auto**: `wasMain` (było główne) → `SoldSheet` oddaje dawne paliwo. **Dobre rzeczy**: `isGoodEntry` dla „Pamiętasz?” i „Twojego roku”.

## Przegląd całości z agentami i test na emulatorze (2027-01-02)

- **Nawigacja** (`services/nav.ts`): `openScreen(ekran, parametry)` dla ekranów spoza zakładek zamiast `router.push` (na wierzchu →
  same parametry, niżej na stosie → powrót do niego, inaczej nowy). `openTab` przy zakładkach na wierzchu używa `navigate`. Stos zna
  `rootNav` (ustawiany w `app/_layout.tsx`). Notatki mają swoje reguły: `services/notesNav.ts` (po przypięciu jedno „wstecz” = Daily).
  Wydatek z Szukaj i z tabeli otwiera się na miejscu (`AddExpenseModal` w `LazyMount`), szczegóły zadania wracają do dnia lub szukania.
- **Arkusze:** `AppBottomSheet` przy `visible=false` nie przyjmuje dotyku, więc drugie „Zapisz” nic nie robi. Dzień wpisu (humor, ciało,
  dobra rzecz) to dzień otwarcia okna.
- **Pieniądze:** `utils/storeWords.ts` porównuje nazwy sklepów dla banku i duplikatów; `utils/payday.ts` `withPendingBank` liczy
  płatności czekające w kolejce; `flatPayday/unflatPayday` = wiersze do synchronizacji (dokument `prefs`, pole `payday`).
- **Opłaty:** wstrzymana lub zakończona zasłania „Wykryte” do następnej płatności (`recurringBills.ts` `blocks`).
- **Praca:** `JobMatch` ma `startDate/endDate`, więc dwie umowy z tym samym znakiem liczą swoje okresy. Poprawka dnia urlopu leży w
  `shiftEdits` pod `id@RRRR-MM-DD`. Koniec serii Google to zawsze koniec dnia (`googleCalendarMap.ts` `untilDay/untilEnd`).
- **Powiadomienia:** `alarmTrigger.ts` `pruneTriggers` zastępuje pętlę kasowania w każdym planie: spóźnione do 6 h pokazuje od razu.
  O zgodę na powiadomienia pyta TYLKO `notifPermission.ts` `askNotifPermission` (notifee na Androidzie 13+ odpowiada jednemu pytającemu;
  równoległe pytania blokowały plany opłat, wymian i zadań). Pilnuje `__tests__/notifPermission.test.ts`.
  Odświeżanie w tle opróżnia plik nasłuchu banku do kolejki (bez zapisywania wydatków).
- **Dane:** `dataOwner.ts` pamięta, czyje dane ma ta karta przeglądarki; błąd czyszczenia = brak synchronizacji. `cloudSync.ts`
  `watchEarlyExpenses` trzyma wersję wydatku sprzed zmian zrobionych, zanim synchronizacja ruszyła. `updatedAt` wydatku zawsze rośnie.
- **Emulator:** `.github/workflows/emulator.yml` (ręcznie, `workflow_dispatch`) buduje osobną wersję z wymyślonymi danymi
  (`.github/e2e/prepare.mjs`, `seed.json`) i klika ją skryptem `.github/e2e/e2e.py`; wynik w artefakcie `e2e-wynik`. `apk_run` = numer
  przebiegu, z którego wziąć gotowy APK. Appka użytkownika i fingerprint się nie zmieniają.

## „Rok temu” w Daily i nocka w noc zmiany czasu (2027-01-02)

- **Rok temu:** `utils/yearAgo.ts` `yearsAgo(dane, dziś)` (czyste) → `hooks/useYearsAgo.ts` → `components/daily/YearAgo.tsx`
  (`YearAgoRows` na kaflu ciekawostki, `YearAgoSheet` po stuknięciu, z poprzednimi latami). Zakładka pojawia się tylko, gdy dokładnie
  rok temu coś było; same kroki nie wystarczą, a ból, zły humor i smutne wpisy nie wracają. Zmiany z pracy, święta, przelewy własne i
  stałe opłaty są pominięte. Wydatek edytuje się na miejscu. Wyłącznik `popupStore.yearAgo` (Ekrany i moduły). Testy: `yearAgo.test.ts`.
- **Zmiana czasu:** `workEvents.ts` `realMinutes(dzień, od, do)` daje godziny rzeczywiste (22–6 to 9 h w październiku, 7 h w marcu),
  używa go `shiftMinutes`, więc stawka, miesiące i licznik na żywo liczą tak samo. `EmployerShift.clock` = różnica do podpisu w Pracy.

