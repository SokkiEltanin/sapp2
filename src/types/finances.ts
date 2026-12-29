// Finanse — Faza 2 (2026-10-31), port z `sapp` (src/types/index.ts), ALE z jedną
// świadomą zmianą modelu: usera raziła sztywna, pojedyncza kategoria na wydatek
// (groceries/transport/entertainment/health/clothing/housing/subscriptions/other) —
// "ciężko mi było dostosować którąś kategorię... jak kupuję bilety na wyjazd to
// transport, ale wydamy się tam rozerwać to rozrywka". Zamiast tego: MAŁY zestaw
// strukturalnych sygnałów (ile potrzeba żeby napędzić Stałe/Zmienne/Jedzenie, patrz
// `utils/fixedVariable.ts`) + DOWOLNE, wielokrotne `tags` (jak już działający
// `Task.tags` w Zadaniach) do swobodnego, krzyżowego grupowania — jeden wydatek może
// nosić i "Transport", i "Wakacje" naraz, bez wymuszania jednej szufladki.
export type FvBucket = 'fixed' | 'variable' | 'food';
// 'transfer' — "przelew własny" (2026-11-08, user: "opcje przelewu własnego ktory
// nie wlicza się do liczenia stałych zmiennych i jedzenia") — przesunięcie
// pieniędzy między WŁASNYMI kontami (np. na oszczędności), nie realny wydatek.
// Osobny wariant od `FvBucket`, nie czwarty kubeł w nim — `FvSplit`/`bucketOf`/itp.
// zakładają DOKŁADNIE 3 liczbowe kubły (fixed/variable/food sumują się do 100%
// zwykłego wydatku), `fvSplitOf` traktuje `'transfer'` jako "zero wkładu do
// wszystkich trzech", nie jako nowy kubeł do sumowania.
export type FvOverride = FvBucket | 'transfer';
export type ExpenseSource = 'manual' | 'receipt' | 'bank' | 'bank-auto';
export type PaymentMethod = 'cash' | 'card' | 'blik' | 'transfer';

// `foodSubcat` — klucz z `FOOD_SUBCATS` (utils/food.ts) albo `'inne'`; `undefined` =
// pozycja NIE jest jedzeniem. Zastępuje sapp's `category: ExpenseCategory` +
// `tags: string[]` na poziomie pozycji paragonu (osobne pole zamiast przeciążania
// wolnych tagów semantyką "czy to jedzenie" — czytelniej).
export interface ReceiptItem {
  name: string;
  price: number;
  quantity: number;
  unitPrice: number;
  discount?: number;
  foodSubcat?: string;
  // Kategoria pozycji NIE-jedzeniowej (2026-11-10, user: "daj możliwość dodania
  // tych... może higiena, bo chemia to bardziej kapsułki i tak dalej") —
  // RÓWNOLEGŁY do `foodSubcat`, WZAJEMNIE WYKLUCZAJĄCY (pozycja ma jedno albo
  // drugie, nigdy oba naraz — patrz utils/nonFood.ts). NIE wpływa na
  // `isFoodItem`/`fvSplitOf` (dalej patrzą WYŁĄCZNIE na `foodSubcat`) — pozycja
  // z `nonFoodCategory` dalej liczy się do Zmiennych jak każda inna
  // nie-jedzeniowa, to pole istnieje TYLKO do rozbicia/etykietowania w UI.
  nonFoodCategory?: string;
  weightKg?: number;
  excluded?: boolean; // np. kaucja (kind:'deposit') albo ręcznie wykluczona z sumy
  kind?: 'deposit';
  promotion?: string; // etykieta promocji wykryta przez parser ("1+1", "-20%"…)
  suspect?: boolean;  // parser podejrzewa że to nie produkt (nagłówek/suma) — UI auto-odznacza
  // Nazwa, z którą pozycja przyszła (z paragonu / przy otwarciu edycji) — gdy user ją zmieni,
  // zapis uczy alias surowa → poprawiona (2026-12-03). Zapisywana tylko, gdy różni się od `name`.
  parsedName?: string;
  autoCat?: boolean; // tylko w formularzu: `nonFoodCategory` podpowiedziana przez utils/itemCategory.ts, nie wybrana (nie zapisywane)
  catCleared?: boolean; // tylko w formularzu: user wybrał „Brak” kategorii → zapomnij zapamiętaną (nie zapisywane)
}

export interface Expense {
  id: string;
  type: 'expense' | 'income';
  amount: number;
  date: string; // YYYY-MM-DD
  note: string;
  storeName?: string;
  tags: string[];
  receiptItems?: ReceiptItem[];
  // "To nie paliwo" (2026-11-14, user: "pójdę na stację kupić batonika, a każe mi
  // wpisać ile paliwa zatankowałem") — zakup na stacji, który NIE jest tankowaniem.
  notFuel?: boolean;
  // Ręczne przypięcie do pojazdu (2026-11-15, user: "w pojazdach daj mi możliwość
  // podpięcia jakiejś płatności lub zobaczenia co podlicza... edycji tego"):
  // `vehicleId` = liczony dla TEGO pojazdu (i tylko jego), `vehicleOff` = pojazdy, z
  // których wydatek ręcznie odpięto (wygrywa nad tagiem i automatyką paliwa).
  vehicleId?: string | null;
  vehicleOff?: string[];
  source: ExpenseSource;
  // Obecność `subscriptionId` = ZAWSZE Stałe, niezależnie od słownika rachunków
  // (utils/recurringBills.ts) — podpinane gdy ekran Subskrypcje (później) powstanie.
  subscriptionId?: string;
  // Ręczne przeklasyfikowanie CAŁEGO wydatku — zawsze wygrywa nad automatyką
  // (patrz `fvSplitOf` w utils/fixedVariable.ts). `null` = brak nadpisania.
  fvOverride?: FvOverride | null;
  paymentMethod?: PaymentMethod;
  // Kto faktycznie zapłacił — `undefined`/`'me'` (domyślnie) = ja. `'partner'` = dawna wbudowana partnerka (teraz osoba w peopleStore, `shared`).
  // Napędza `utils/balance.ts`'s `affectsBalance` — saldo ma odzwierciedlać WYŁĄCZNIE
  // stan konta bankowego usera, więc płatność Olesi nigdy go nie rusza, niezależnie
  // od metody (user, 2026-11-01: "chcę saldo żeby odzwierciedlało ile mam na koncie").
  // + 'gift' (podarowane) i id osoby z store/peopleStore.ts (2026-11-29) — utils/payer.ts.
  payer?: 'me' | 'partner' | 'gift' | string;
  // Ten wydatek już dopasowany do złapanej płatności z banku (Faza 2.5) — żeby
  // powiadomienie o tej samej płatności nie dodało duplikatu.
  bankMatched?: boolean;
  /** Chwila płatności z powiadomienia (user może zmienić `date`): po niej poznajemy to samo powiadomienie drugi raz. */
  bankAt?: string;
  /** Appka banku, gdy podała sekundy płatności — druga taka sama płatność o innej sekundzie to osobny wydatek. */
  bankSrc?: string;
  /** Ile zeszło z konta, gdy wpis ma pozycje z paragonu (`amount` = to minus odznaczone; utils/bankNotification.ts `bankPaidWith`). */
  bankPaid?: number;
  /** Suma wydrukowana na paragonie: gdy parser zgubił pozycję, bank i tak pozna tę płatność. */
  receiptTotal?: number;
  // Płatność w obcej walucie z banku, jeszcze nieprzeliczona (2026-11-09, user:
  // "jak obca waluta niech się nie liczy bezpośrednio tylko po kliknięciu trzeba
  // wprowadzić ile to w PLN żeby zapisać i wtedy się liczy") — surowe cyfry
  // walutowe NIE są automatycznie PLN, więc `amount` jest wtedy 0 (nic nie wnosi
  // do żadnej sumy/salda — `fvSplitOf`/`accountBalance` nie potrzebują osobnej
  // obsługi, 0 po prostu nic nie zmienia) dopóki `AddExpenseModal` nie zapisze
  // tego wydatku z realną kwotą PLN, co czyści oba te pola. `originalAmount` —
  // NIE nowa nazwa, już istniejące pole w `MatchExpense` (utils/bankNotification.ts,
  // `amountMatches` już sprawdza je jako fallback) — powtórnie dostarczone
  // powiadomienie o TEJ SAMEJ obcej płatności (surowa kwota, nie 0) dalej trafi
  // w dedup zamiast dodać duplikat. Obecność `originalCurrency` = "ten wydatek
  // czeka na przeliczenie".
  originalAmount?: number;
  originalCurrency?: string;
  // Kategoria CAŁEGO wydatku (2026-11-10, user: "żeby były na przykład rozrywka
  // i tak dalej") — RÓWNOLEGŁA do `ReceiptItem.foodSubcat`/`nonFoodCategory`
  // (te żyją na pozycji paragonu), ale dla wydatków BEZ rozbicia na pozycje
  // (bilet do kina, Uber, fryzjer — nic do wypisania jako lista produktów).
  // Patrz `utils/expenseCategory.ts`. Nie wpływa na `fvSplitOf`/kubły Stałe/
  // Zmienne/Jedzenie — czysto etykieta do rozbicia w zakładce Zmienne.
  expenseCategory?: string;
  // Rodzaj jedzenia CAŁEGO wydatku (2026-11-18, user: "Dobre Precle → Jedzenie, a tam fast food
  // albo gotowe dania"): dla kwoty jedzenia NIE rozpisanej na pozycje paragonu (zamiast
  // "Inne jedzenie"). Klucz z FOOD_SUBCATS (utils/food.ts). foodSplitOf/foodByCategory.
  foodSubcat?: string;
  // Podkategoria STAŁYCH ustawiona wprost (2026-12-12, reguła „sklep → Stałe · Prąd”); bez niej
  // utils/fixedCategory.ts zgaduje z nazwy rachunku / subskrypcji.
  fixedCategory?: string;
  // Kategoria PRZYCHODU (2026-11-14, utils/incomeCategory.ts): pensja / zwrot /
  // sprzedaz / prezent / odsetki / inne; brak = zgadywana z tagów i opisu.
  incomeCategory?: string;
  // Wpis wygenerowany z potrącenia z wypłaty (utils/payroll.ts): para wydatek + część wypłaty, poza saldem konta.
  payroll?: { emp: string; ded: string; month: string; side: 'expense' | 'income' };
  payMonth?: string; // YYYY-MM — za który miesiąc jest ta wypłata (ręcznie, utils/paycheck.ts paycheckTargetMonth)
  // Opis (2026-12-20, user: „opcjonalnie opis… kto, co i jak”): wolny tekst usera, OSOBNO od `note`
  // (ten bywa surową nazwą z banku albo tytułem). W liście transakcji, wyszukiwarce i CSV.
  description?: string;
  // Zwrot pod wydatek (2026-12-20, user: „Olesia chce mi wysłać za zakupy — podpinam tę płatność pod nie”):
  // przychód z id wydatku = oddana część tego wydatku, nie zarobek. Wydatek liczy się netto, przychód
  // wypada z przychodów, saldo bez zmian — utils/refund.ts.
  linkedTo?: string;
  createdAt: string;
  updatedAt: string;
}
