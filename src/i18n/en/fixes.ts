// Uzupełnienia z audytu wersji angielskiej (2026-12-27): słowa wstawiane w zdania, pojedyncze podpisy i gramatyka.
// Dołączone JAKO OSTATNIE w index.ts — wygrywa z wcześniejszymi słownikami.
export const FIXES: Record<string, string> = {
  // — bankomat, „Własny”, opłaty razem, stopki formularzy (2026-12-27)
  // — schowek nad klawiaturą (2026-12-27)
  'Wklej {0}': 'Paste {0}', 'Ukryj schowek': 'Hide clipboard', 'Kwota ze schowka': 'Amount from clipboard', 'skopiowana liczba nad klawiszami, stuknij, żeby wkleić': 'a copied number above the keys, tap to paste',
  // — zadania powtarzalne (2026-12-27)
  'Powtarzanie': 'Repeat', 'Co dzień': 'Daily', 'Co tydzień': 'Weekly', 'Co miesiąc': 'Monthly', 'Powtarza się': 'Repeats', 'codziennie': 'every day', 
  'co {0} dzień': 'every {0} days', 'co {0} tyg.': 'every {0} weeks', 'co {0} tyg.: {1}': 'every {0} weeks: {1}', 'co tydzień: {0}': 'every week: {0}',
  'co poniedziałek': 'every Monday', 'co wtorek': 'every Tuesday', 'co środę': 'every Wednesday', 'co czwartek': 'every Thursday', 'co piątek': 'every Friday', 'co sobotę': 'every Saturday', 'co niedzielę': 'every Sunday',
  'Pierwsze {0}. Kolejne liczę od dnia, w którym je zrobisz.': 'First on {0}. The next one counts from the day you finish it.',
  'Pierwsze {0}, potem {1}. Nowe pojawia się po odhaczeniu.': 'First on {0}, then {1}. The next one appears once you tick it off.',
  'Nie pojawi się też następnym razem.': 'It will not come back next time either.', 'następne: {0}': 'next: {0}', 'Wybierz wyżej': 'Choose above',
  'z {0}': 'of {0}', 'z konta {0}': 'charged {0}', 'Zapisz nową kwotę': 'Save new amount', 'Zmień kwotę {0}': 'Change amount of {0}', 'Nowa kwota potrącenia': 'New deduction amount',
  'Nowa kwota od wypłaty za {0}': 'New amount from the {0} paycheck', 'To samo?': 'The same?', 'To samo': 'The same', 'Osobny przychód': 'Separate income',
  'Masz już wpisany przychód „{0}” na tę samą kwotę, {1}. To samo?': 'You already entered income “{0}” for the same amount, {1}. The same one?', 'to samo co „{0}”?': 'same as “{0}”?',
  'Np. LuxMed, już odjęty z wypłaty. Nie zmienia salda, widać go w Stałych jako koszt. Stuknij kwotę, żeby ją zmienić od najbliższej wypłaty.': 'E.g. LuxMed, already taken out of your pay. It does not change the balance and shows as a fixed cost. Tap the amount to change it from the next paycheck.',
  'Uzupełnij dane': 'Fill in the details', 'Usunięto humor: {0}': 'Deleted mood: {0}',
  'Wpisz limit': 'Enter a limit', 'Wpisz liczbę': 'Enter a number', 'Wpisz dobrą rzecz': 'Write a good thing', 'Zaznacz nastrój': 'Mark your mood',
  'Bankomat to nie wydatek': 'Cash withdrawal is not spending', 'Bankomat': 'ATM', 'Bankomat {0}': 'ATM {0}',
  'wypłata gotówki zmienia tylko saldo; wydatkiem są zakupy wpisane za gotówkę': 'taking out cash only changes the balance; what you buy with cash is the spending',
  'Opłaty razem': 'Bills together', 'kilka opłat tego samego dnia w jednym powiadomieniu': 'several bills on the same day in one notification',
  'Przelew własny: zmienia tylko saldo, nie liczy się do {0}.': 'Own transfer: only changes the balance, does not count as {0}.',
  'przychodów': 'income', 'wydatków': 'spending',
  'przelew na Twoje inne konto — „Własny” nie liczy się do wydatków': 'transfer to your other account — “Own” does not count as spending',
  '{0} opłaty — {1}': '{0} bills — {1}', '{0} opłat — {1}': '{0} bills — {1}',
  '{0} opłaty — {1} · {2}': '{0} bills — {1} · {2}', '{0} opłat — {1} · {2}': '{0} bills — {1} · {2}',
  '{0} opłaty w najbliższych dniach': '{0} bills in the next few days', '{0} opłat w najbliższych dniach': '{0} bills in the next few days',
  '{0} opłaty w najbliższych dniach · {1}': '{0} bills in the next few days · {1}', '{0} opłat w najbliższych dniach · {1}': '{0} bills in the next few days · {1}',
  'Bez zgody. Możesz dać ją później w Ustawieniach → Połączenia.': 'Not allowed. You can allow it later in Settings → Connections.',
  'Brak Health Connect. Zainstaluj je ze Sklepu Play i spróbuj w Ustawieniach → Połączenia.': 'Health Connect is missing. Install it from the Play Store and try again in Settings → Connections.',
  'Licz pozycję {0}': 'Count item {0}', 'Limity (budżety), limit przekroczony': 'Limits (budgets), over the limit', 'Nowy wpis': 'New entry', 'Dziennik': 'Journal',
  'Nazwa, kwota, produkt z paragonu': 'Name, amount, product from a receipt', ' albo „kiedy bolała głowa”': ' or “when did my head hurt”', '— od 2 znaków.': '— from 2 characters.',
  'Paliwo: {0} — spalanie × średnia cena litra z 3 ostatnich tankowań{1}.': 'Fuel: {0} — consumption × average price per litre from the last 3 refuels{1}.', ', suma wszystkich paliw': ', all fuels added up',
  'Odhacz {0}': 'Tick {0}', 'pozycję': 'item', 'Siła': 'Strength', '{0}: wspólny': '{0}: shared', 'zapisane: {0}': 'saved: {0}', 'zapisane:': 'saved:',
  'niebieski': 'blue', 'pomarańczowy': 'orange', 'zielony': 'green', 'czerwony': 'red', 'fioletowy': 'purple', 'neutralny': 'neutral',
  // — humor (utils/moodTags.ts:7, YearStory.tsx:229, goodThings.ts:50, moodStats.ts:178)
  'skupiony': 'focused', 'niespokojny': 'restless', 'radosny': 'joyful', 'smutny': 'sad', 'produktywny': 'productive', 'rozproszony': 'distracted',
  'spokojny': 'calm', 'motywowany': 'motivated', 'zestresowany': 'stressed', 'sfrustrowany': 'frustrated', 'zrelaksowany': 'relaxed',
  'podekscytowany': 'excited', 'samotny': 'lonely', 'zadowolony': 'content', 'towarzyski': 'sociable', 'zaniepokojony': 'worried',
  'niewyspany': 'sleep-deprived', 'zirytowany': 'irritated', 'znudzony': 'bored', 'zainspirowany': 'inspired', 'dumny': 'proud', 'winny': 'guilty',
  'zazdrosny': 'jealous', 'zawstydzony': 'embarrassed', 'zrezygnowany': 'resigned', 'optymistyczny': 'optimistic', 'przestraszony': 'scared',
  'zaskoczony': 'surprised', 'ciekawy': 'curious', 'rozczarowany': 'disappointed', 'wyczerpany': 'exhausted', 'apatyczny': 'apathetic',
  'entuzjastyczny': 'enthusiastic', 'bezsilny': 'powerless', 'zdezorientowany': 'confused', 'wypalony': 'burnt out', 'ambitny': 'ambitious',
  'leniwy': 'lazy', 'rozbity': 'shattered',
  'fatalnie': 'awful', 'słabo': 'bad', 'tak sobie': 'so-so', 'dobrze': 'good', 'zwyczajnie': 'ordinary', 'trening': 'a workout', 'bez': 'without',
  'niska': 'low', 'wysoka': 'high', 
  // — ciało (types/wellbeing.ts:86-150, utils/wellbeing.ts:116-131, WellbeingHistorySheet.tsx:213, PainSheet.tsx:320)
  'lewa': 'left', 'prawa': 'right', 'obie': 'both', 'boli': 'hurts', 'sztywnieje': 'stiffens', 'dokucza': 'bothers',
  'lekko': 'mildly', 'mocno': 'strongly', 'bardzo mocno': 'very strongly', 'lekki': 'mild', 'mocny': 'strong', 
  'trwa': 'ongoing', 'kciuk': 'thumb', 'lewa ręka': 'left arm', 'prawa ręka': 'right arm', 'lewa noga': 'left leg', 'prawa noga': 'right leg',
  'lewa ręka — {0}': 'left arm — {0}', 'prawa ręka — {0}': 'right arm — {0}', 'lewa noga — {0}': 'left leg — {0}', 'prawa noga — {0}': 'right leg — {0}', 
  'lewa {0}': 'left {0}', 'lewy {0}': 'left {0}', 'lewe {0}': 'left {0}', 'prawa {0}': 'right {0}', 'prawy {0}': 'right {0}', 'prawe {0}': 'right {0}',
  // — wzorce (utils/insights.ts:362,479-480)
  'o {0} pkt więcej': '{0} pts higher', 'o {0} pkt mniej': '{0} pts lower',
  // — pogoda (WeatherSheet.tsx:149-164,202; utils/weather.ts:223-285)
  'Wilgotność': 'Humidity', 'Wiatr': 'Wind', 'Ciśnienie': 'Pressure', 'Wschód': 'Sunrise', 'Zachód': 'Sunset',
  'niski': 'low', 'umiarkowany': 'moderate', 'wysoki': 'high', 'ekstremalny': 'extreme', 'umiark.': 'moderate',
  'sucho': 'dry', 'komfortowo': 'comfortable', 'wilgotno': 'humid', 'rano': 'in the morning', 'wieczorem': 'in the evening', 'bezchmurnie': 'clear',
  '{0} {1}% normy': '{0} {1}% of the limit',
  // — pogoda: zdanie dnia (utils/weather.ts:223-246)
  'w nocy ({0})': 'at night ({0})', 'w nocy ({0}) i w nocy ({1})': 'at night ({0}) and at night ({1})', 'w nocy ({0}) i rano ({1})': 'at night ({0}) and in the morning ({1})', 'w nocy ({0}) i po południu ({1})': 'at night ({0}) and in the afternoon ({1})', 'w nocy ({0}) i wieczorem ({1})': 'at night ({0}) and in the evening ({1})', 'rano ({0})': 'in the morning ({0})', 'rano ({0}) i rano ({1})': 'in the morning ({0}) and in the morning ({1})', 'rano ({0}) i po południu ({1})': 'in the morning ({0}) and in the afternoon ({1})', 'rano ({0}) i wieczorem ({1})': 'in the morning ({0}) and in the evening ({1})', 'po południu ({0})': 'in the afternoon ({0})', 'po południu ({0}) i po południu ({1})': 'in the afternoon ({0}) and in the afternoon ({1})', 'po południu ({0}) i wieczorem ({1})': 'in the afternoon ({0}) and in the evening ({1})', 'wieczorem ({0})': 'in the evening ({0})', 'wieczorem ({0}) i wieczorem ({1})': 'in the evening ({0}) and in the evening ({1})', 'Deszcz {0}': 'Rain {0}', 'Śnieg {0}': 'Snow {0}', 'Burza {0}': 'Storm {0}', 'Mżawka {0}': 'Drizzle {0}', 'Marznące opady {0}': 'Freezing rain {0}', 'Możliwy przelotny deszcz': 'Possible showers',
  // — zęby (types/wellbeing.ts:122-127)
  'prawa górna {0}': 'upper right {0}', 'lewa górna {0}': 'upper left {0}', 'prawa dolna {0}': 'lower right {0}', 'lewa dolna {0}': 'lower left {0}',
  
  // — drobne złożone
  'budżet {0}%': 'budget {0}%', 'przypomnienia {0}': 'reminders {0}', 'najwięcej: {0}': 'most: {0}', '{0} vs średnia': '{0} vs average', 'masz już {0} dziś': 'you already have {0} today',
  'kartą': 'by card', 'Nowy przychód': 'New income', 'paliwo od {0} zł': 'fuel from {0} zł',
  // — bateria i czas telefonu (BatterySheet.tsx:80-85, ScreenTimeSheet.tsx:129-146)
  'Ostatni odczyt': 'Last reading', 'Zużycie od ładowania': 'Drain since charging', 'Temperatura': 'Temperature', 'Poziom od ostatniego ładowania': 'Level since last charge',
  'ok. {0}': 'approx. {0}', 'Odblokowania': 'Unlocks', 'Otwarcia appek': 'App opens', 'otwarta {0}×': 'opened {0}×',
  // — finanse i praca
  'zapisano': 'saved', 'wykryta': 'detected', 'wykryte': 'detected', 'wykrytych': 'detected', 
  '{0} płatn.': '{0} due', 'co rok': 'every year', 'co tydzień': 'every week', 'co {0} tygodnie': 'every {0} weeks', 'co {0} tygodni': 'every {0} weeks', 'co {0} dni': 'every {0} days', 'co miesiąc': 'every month', '1 transakcja': '1 transaction', '{0} transakcja': '{0} transaction', '{0} transakcje': '{0} transactions', '{0} transakcji': '{0} transactions',
  'jeszcze': 'another', 'różnica do:': 'compared with:',
  'do dziś': 'to date', 'potrącone: {0}': 'deducted: {0}', 'ręcznie': 'manual',
  'z kalendarza {0}': 'from calendar {0}',
  // — pojazdy (vehicles.tsx:325-335,531-532,660; DeadlineSheet.tsx:208-235; WorkSheet.tsx:157,168; PartSheet.tsx:97; PaintPicker.tsx:134; FuelSheet.tsx:269; LampSheets.tsx:75; serviceBook.ts:30-40)
  'tankowanie': 'refuel', 'serwis': 'service', 'przy': 'at', 'przy {0} km': 'at {0} km', 'jedzenie': 'food', 'dnia': 'on', 'licznik': 'odometer', 'kiedy': 'when', 'co': 'every', 'olej': 'oil', 'filtr': 'filter', 'gdzie': 'where', 'opis': 'details', 'część': 'part',
  'mat': 'matte', 'satyna': 'satin', 'metalik': 'metallic', 'litra': 'litres', 'w': 'in',
  'ważny do {0}': 'valid until {0}', 
  '{0} km od ostatniego pełnego → {1} l/100 km': '{0} km since last full tank → {1} l/100 km', 'Termin: {0}': 'Due: {0}', 'Płyn hamulcowy': 'Brake fluid', 'Płyn chłodniczy': 'Coolant',
  'Płyn do spryskiwaczy': 'Washer fluid', 'Tarcze hamulcowe': 'Brake discs', 'Wymiana opon': 'Tyre change', 'Rozrząd': 'Timing belt',
  'Najwyższy odczyt w tym miesiącu minus ostatni odczyt przed miesiącem.': 'Highest reading this month minus the last one before it.', 
  '+ {0}': '+ {0}', '{0} (auto)': '{0} (auto)', 'do {0}%': 'to {0}%', 'filtr oleju': 'oil filter', 'filtr powietrza': 'air filter', 'filtr kabinowy': 'cabin filter', 'co {0} mies.': 'every {0} mo', 'co {0} km': 'every {0} km', 'co {0} km lub {1} mies.': 'every {0} km or {1} mo', 'ost. {0}': 'last {0}',
  // — notatki, profil, ustawienia
  'przezroczysty': 'see-through', 'wzrost': 'height', 'waga docelowa': 'goal weight', 'nigdy': 'never', 'tak': 'on', 'nie': 'off', 'lekka': 'light',
  'pobrana': 'downloaded', 'pobierz': 'download', 'aktualna': 'up to date', 'Nie jesteś zalogowany': 'You are not signed in',
  'To inne konto Google niż zalogowane — nic nie usunięto': 'That is a different Google account — nothing was deleted', 'Pobrane': 'Downloads',
  'Rekord: {0}, {1}.': 'Record: {0}, {1}.',
  // — liczba mnoga i gramatyka
  'Seria {0} dni — wpisz, żeby jej nie przerwać.': '{0}-day streak — log it to keep it going.', 'Seria 1 dzień — wpisz, żeby jej nie przerwać.': '1-day streak — log it to keep it going.',
  'Seria {0} dni — zrób jedno zadanie': '{0}-day streak — do one task', 'Seria 1 dzień — zrób jedno zadanie': '1-day streak — do one task',
  'Zostało {0} zł na 1 dni ({1} zł dziennie).': '{0} zł left for the last day.', 'płatn. ·': 'due ·', 'z': 'of',
  // — złe tłumaczenia istniejących kluczy
  'Twoje urodziny — {0} lat': 'Your birthday — you turn {0}', 'fatalne': 'very bad', 'Strona notatki': 'Page',
  // — druga tura nocnego audytu (2026-12-27)
  'Brak danych o krokach': 'No step data', 'Zegarek jeszcze nie zsynchronizował kroków — otwórz jego aplikację, a pojawią się tu po chwili.': 'Your watch has not synced any steps yet — open its app and they will show up here shortly.',
  'Połącz zegarek przez Health Connect — zobaczysz kroki dzień po dniu, cel i serię.': 'Connect your watch through Health Connect to see daily steps, your goal and streak.',
  'Brak nadchodzących wydarzeń': 'No upcoming events', 'Dodaj wydarzenie, a kafel pokaże, ile do niego zostało.': 'Add an event and the tile will count down to it.',
  'Brak wydatków w tym miesiącu. Porównanie pojawi się po pierwszych wpisach.': 'No spending this month. The comparison appears after your first entries.',
  'Dodaj pierwsze zadanie': 'Add your first task', 'Nie ma takiej strony': 'Page not found', 'Wróć na Dashboard': 'Back to Dashboard',
  'Wzorzec pokazuje się dopiero, gdy to raczej nie przypadek: min. 14 dni danych i wyraźna różnica. Zwykle po 2–4 tygodniach.': 'A pattern appears only when it is unlikely to be chance: at least 14 days of data and a clear difference. Usually after 2–4 weeks.',
  'dane z {0}:{1}': 'data from {0}:{1}', '{0} dzień z wpisem': '{0} day with an entry', '{0} dni z wpisem': '{0} days with an entry', '{0} {1} z wpisem': '{0} {1} with an entry', '● trwa · do {0}{1}': '● now · until {0}{1}',
  // — trzecia tura (2026-12-27)
  'paliwo od {0} zł · budżet {1}% · przypomnienia {2}:00{3}': 'fuel from {0} zł · budget {1}% · reminders {2}:00{3}', ' · zegarek {0}%': ' · watch {0}%', ' · masz już {0} {1}': ' · {0} already {1}', 'Humor: {0}': 'Mood: {0}',
  'Powiadomienia zablokowane': 'Notifications blocked', 'żadne przypomnienie nie przyjdzie; stuknij, żeby zezwolić': 'no reminders will arrive; tap to allow',
  'Wycisz wybrane': 'Mute selected', 'w ustawieniach Androida: budżety, opłaty, wymiany, zegarek, stan appki osobno': 'in Android settings: budgets, bills, replacements, watch and app status separately',
  'Nie zapisano. Stuknij jeszcze raz, żeby zamknąć.': 'Not saved. Tap again to close.', 'wpisz więcej niż 0': 'enter more than 0', 'nie pasuje do {0}, wpisz całą liczbę': 'does not match {0}, enter the full number',
  'najdroższe (bez stałych)': 'most expensive (excluding fixed)', 'Zaznacz pozycję': 'Select an item', 'tyg.': 'wks', 'mies.': 'mos',
  'Wpisz, co ile': 'Enter how often', 'Popraw datę': 'Fix the date', 'Data z przyszłości': 'Date is in the future', 'Wybierz dzień końca': 'Pick the end date', 'Wpisz, ile miesięcy': 'Enter how many months', 'Wpisz tytuł': 'Enter a title', 'Wpisz nazwę': 'Enter a name', 'miesiąc': 'month', 'teraz': 'now', 'Data z przyszłości. Saldo zmieni się od razu po zapisaniu.': 'Date is in the future. The balance changes as soon as you save.',
  'Już jest w przychodach:': 'Already in income:', 'Powiadomienie o': 'Notification at', ':00. Godzina: Ustawienia → Powiadomienia → Progi i przypomnienia.': ':00. Change the time in Settings → Notifications → Thresholds and reminders.',
};
export const FIX_WORDS: Record<string, string> = { 'pn': 'Mon', 'cz': 'Thu', 'sb': 'Sat', 'niedz': 'Sun', 'Pn': 'Mon', 'Cz': 'Thu', 'So': 'Sat', 'tygodnie': 'weeks', 'tygodni': 'weeks' };
