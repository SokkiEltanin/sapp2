import { receiptSavings, applyReceiptDiscount, parseDiscountInput } from '@/utils/receiptDiscount';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, Platform, useWindowDimensions } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Camera, ListChecks, X, Receipt, Banknote, ArrowLeftRight, ClipboardPaste, Plus, Trash2, CalendarDays, Fuel } from 'lucide-react-native';
import { openPicker } from '@/services/picker';
import { colors } from '@/theme/colors';
import { todayISO, ymd } from '@/utils/date';
import { parseReceiptText, type ParsedReceipt } from '@/utils/receiptParser';
import { applyRules, itemsFromLines, learnLines, learnShop, seenTotal, sumOf, totalOf, type ReceiptLine } from '@/utils/receiptLines';
import { loadReceiptRules, saveReceiptRules } from '@/utils/productMemory';
import { usePopupStore } from '@/store/popupStore';
import { useWarrantyStore } from '@/store/warrantyStore';
import { toDisplayDate } from '@/utils/dateInput';
import { isFoodItem } from '@/utils/food';
import { picksOf } from '@/utils/warranty';
import WarrantySheet from './WarrantySheet';
import ReceiptLinesSheet from './ReceiptLinesSheet';
import { useExpensesStore } from '@/store/expensesStore';
import { useDeferredMemo } from '@/hooks/useDeferredMemo';
import {
  loadNameAliases,
  canonicalProductName,
  loadFoodSubcatMemory,
  applyFoodSubcatMemory,
  loadPriceMemory,
  savePriceMemory,
  loadNonFoodMemory,
  recallItemCategory,
  saveItemCategoryMemory,
  saveNameAliases,
  normalizeProductName,
  type PriceMemory,
} from '@/utils/productMemory';
import { saveMerchant } from '@/utils/merchantMemory';
import { guessMealSubcat } from '@/utils/food';
import { bucketOf as bucketOfExpense } from '@/utils/fixedVariable';
import { storeMatchOf, applyRulesToAll } from '@/utils/categoryRules';
import { useCategoryRulesStore } from '@/store/categoryRulesStore';
import { autoItemCategory } from '@/utils/itemCategory';
import { offerUndo } from '@/services/undo';
import { useCategoriesVersion } from '@/store/categoriesStore';
import { bankPaidOf, bankPaidWith } from '@/utils/bankNotification';
import { findReceiptTarget, isConfidentReceiptMatch, mergeReceiptInto, findIncomeDuplicate, mergeIncomeInto } from '@/utils/duplicateExpense';
import { buildProductCatalog } from '@/utils/productCatalog';
import NumPad from '@/components/design/NumPad';
import PadField from '@/components/design/PadField';
import { pendingFxOf } from '@/utils/fx';
import { useSheetPad } from '@/components/design/useSheetPad';
import { parseNumberInput } from '@/utils/numberInput';
import { haptic } from '@/utils/haptics';
import type { Expense, ReceiptItem, PaymentMethod, FvOverride } from '@/types/finances';
import { useFormDraftStore, draftTime, type FormDraft } from '@/store/formDraftStore';

type ExpenseDraft = {
  type: 'expense' | 'income'; storeName: string; note: string; amountInput: string; date: string; paymentMethod: PaymentMethod;
  payer: string; items: ReceiptItem[]; tags: string[]; expenseCategory?: string; incomeCategory?: string; foodSubcat?: string;
  description?: string;
  own?: boolean; fvChoice?: FvOverride | 'auto'; linkTo?: string; refundIds?: string[];
};

// Stara notatka wpisana obok nazwy (przed polem `description`, 2026-12-20) — trafia do pola Opis do edycji.
// `note` zostaje nietknięte: czytają je automaty (paliwo, rachunki, reguły), a z banku to surowa nazwa.
const legacyNote = (e: Expense): string =>
  e.description == null && !e.bankMatched && !e.payroll && e.storeName?.trim() && e.note?.trim() && e.note.trim() !== e.storeName.trim() ? e.note.trim() : '';
import FitText from '@/ui/FitText';
import { CancelButton } from '@/components/design/FormFooter';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import ReceiptItemRow from './ReceiptItemRow';
import { useReceiptPhoto, PhotoPanel, PhotoStatus } from './ReceiptPhoto';
import { receiptPhotoAvailable, type ReceiptSource } from '@/services/receiptPhoto';
import FuelSheet from '@/components/vehicles/FuelSheet';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { looksLikeFuel } from '@/utils/vehicleMatch';
import { receiptFuelVehicle } from '@/utils/receiptFuel';
import { fuelFromReceipt } from '@/services/fuelEditor';
import type { Vehicle } from '@/types/vehicles';
import { zl, money } from '@/utils/money';

import { makeS } from './addExpenseStyles';
import { INCOME_CATS, incomeCategoryOf } from '@/utils/incomeCategory';
import { useWorkStore } from '@/store/workStore';
import { payTagsOf } from '@/utils/etat';
import { genId, round2, looksLikeReceiptText, fmtDatePill, fmtDateBadge, type Panel } from './addExpenseParts';
import ExpenseDetails from './ExpenseDetails';

// "Jeden ujednolicony dodaj" (ARCHITECTURE.md §FINANSE, decyzja 2026-10-26) — PASTE
// paragonu i RĘCZNE dodawanie pozycji nie są dwoma osobnymi ekranami (jak w sapp:
// scan.tsx vs manual.tsx), tylko JEDNĄ listą pozycji: paste ją wypełnia automatycznie,
// "+ Dodaj pozycję" dopisuje ręcznie — oba na tym samym, wspólnym `ReceiptItemRow`.
// Brak pozycji wcale → pole "Kwota" odkrywa się jako zwykły szybki wydatek (czynsz,
// paliwo) bez rozbijania na produkty — user nie jest zmuszony do paragonu, żeby
// zapisać jedną liczbę.
//
// Przebudowany na `AppBottomSheet` (2026-11-02): tytuł+usuń/zamknij jako `header`, kwota+"Zapisz"
// jako `footer`. Układ od 2026-11-23 (user: "za dużo napisów, chaos — lepiej jeden przycisk, który
// się rozsuwa"): sklep + pigułka daty → kwota (gdy brak pozycji) → paragon (Wklej / + Pozycja,
// pozycje w jednej linii, stuknięcie = edycja) → rząd pigułek szczegółów (Rozlicz, Kategoria/
// Jedzenie, Ja · Karta, notatka, tagi) z JEDNYM otwartym panelem pod spodem.
// `parsedName` zostaje w zapisanej pozycji tylko, gdy user zmienił nazwę (do nauki przy kolejnej edycji).
const stripParsedName = ({ parsedName, catCleared: _c, autoCat: _a, ...it }: ReceiptItem): ReceiptItem =>
  parsedName && normalizeProductName(parsedName) !== normalizeProductName(it.name) ? { ...it, parsedName } : it;

const NO_ITEMS: ReceiptItem[] = [];

export default function AddExpenseModal({
  visible, onClose, editingExpense: editingExpenseProp, initialPasteText, initialPhoto, onInitialPasteTextConsumed,
}: {
  visible: boolean;
  onClose: () => void;
  // Edycja istniejącej transakcji (2026-11-01, user: "jak klikam w finanse w
  // wydatek to nie ma edycji" — ten sam modal co dodawanie, tylko wstępnie
  // wypełniony i zapisujący przez `updateExpense`, zero duplikacji formularza.
  editingExpense?: Expense | null;
  // Udostępnienie paragonu przez Android Share Sheet (2026-11-09) — w
  // przeciwieństwie do `clipboardSuggestion` (zgadywanie, zawsze z banerem do
  // potwierdzenia) to jest JUŻ wyraźna, celowa akcja usera ("Udostępnij" → appka),
  // więc parsuje się od razu, bez pytania. Rodzic (`finances.tsx`) przekazuje tekst
  // wydrenowany przez `useShareReceiptLaunch.ts` i czyści go w swoim store po
  // skonsumowaniu, żeby nie sparsować tego samego tekstu drugi raz przy
  // następnym otwarciu modala.
  initialPasteText?: string | null;
  /** Zdjęcie paragonu z „Udostępnij” albo zrobione, zanim Android zamknął appkę: czyta się od razu. */
  initialPhoto?: string | null;
  onInitialPasteTextConsumed?: () => void;
}) {
  const s = makeS();
  const wide = useWindowDimensions().width >= 345; // na 320 px ikona wypychała „Przychód” poza przycisk
  // Zamykanie bez „mrugania” (2026-12-09, user: „jak cofam, pod spodem pokazuje się jakiś formularz — wygląda na tanią
  // appkę”): rodzic czyści `editingExpense` od razu, a arkusz jeszcze zjeżdża — tytuł skakał na „Nowy wydatek”, a pola
  // się czyściły. Teraz w czasie animacji zamykania zostaje ostatnia edytowana transakcja i jej pola; czyszczenie
  // formularza dopiero po schowaniu (`onClosed`), albo przy ponownym otwarciu, jeśli animacja nie zdążyła się skończyć.
  const lastEditing = useRef<Expense | null>(editingExpenseProp ?? null);
  if (visible) lastEditing.current = editingExpenseProp ?? null;
  const editingExpense = visible ? editingExpenseProp : lastEditing.current;
  const needsReset = useRef(false);
  // Od razu z klawiaturą (2026-12-20, audyt UX; user 2026-11-11: „jak klikam plusik… od razu z klawiaturą”):
  // nowy wpis → fokus na nazwie, „Dalej” na klawiaturze → kwota. Edycja i udostępniony paragon bez fokusu.
  const nameRef = useRef<TextInput>(null);
  // Kwota z klawiatury w arkuszu (2026-12-25, user o tankowaniu: „klawiatura zarąbista, bo nie musi się wysuwać”).
  // Nowy wydatek otwiera się na kwocie; wejście w dowolne pole tekstowe chowa ją na rzecz systemowej.
  // Płatność w obcej walucie też otwiera się na kwocie: brakuje w niej właśnie złotówek.
  const pad = useSheetPad({ visible, start: !initialPasteText && !initialPhoto && (!editingExpense || !!pendingFxOf(editingExpense)), setText: (fn) => setAmountInput(fn) });
  const toAmount = () => { if (items.length === 0 && !amountInput) pad.open(); else nameRef.current?.blur(); };
  const expenses = useExpensesStore((st) => st.expenses);
  const addExpense = useExpensesStore((st) => st.addExpense);
  const updateExpense = useExpensesStore((st) => st.updateExpense);
  useCategoriesVersion(); // nazwy/kolory kategorii z Ustawień
  const deleteExpense = useExpensesStore((st) => st.deleteExpense);

  // Pamięć produktowa (Faza 2.1, dotąd nieużywana — zamykany gap z Faza 2.2, user:
  // "wpisuję nazwę... sugeruje... klikam, cena się uzupełnia"). Wczytywana raz na
  // otwarcie modala: aliasy nazw (2026-10-31 scalenia z `ProductsModal`), pamięć
  // podkategorii jedzenia, pamięć cen (anomalie w `ReceiptItemRow`), znane nazwy
  // (katalog, do `suggestSimilarName` w `ReceiptItemRow`).
  const [aliases, setAliases] = useState<Record<string, string>>({});
  const [priceMemory, setPriceMemory] = useState<PriceMemory>({});
  // Ponowne otwarcie zanim arkusz się schował → wyczyść resztki poprzedniego formularza (przed innymi efektami).
  useEffect(() => {
    if (visible && needsReset.current) { needsReset.current = false; reset(); }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!visible) return;
    loadNameAliases().then(setAliases);
    loadPriceMemory().then(setPriceMemory);
  }, [visible]);
  // Katalog nazw (podpowiedzi przy wpisywaniu pozycji) — po animacji otwarcia.
  const knownNames = useDeferredMemo(() => buildProductCatalog(expenses, aliases).map((p) => p.label), [expenses, aliases], [] as string[]);

  const [type, setType] = useState<'expense' | 'income'>('expense');
  // Przelew własny (2026-11-16, user: "ma się nie liczyć do wydatków, kategorii, ale liczyć
  // się do sumy całkowitej"): między MOIMI kontami. Zapis = type wg kierunku (wychodzący =
  // 'expense', przychodzący = 'income') + fvOverride 'transfer' → saldo się zmienia
  // (utils/balance.ts), statystyki/kategorie/budżety go pomijają (isOwnTransfer).
  const [own, setOwn] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [usedPaste, setUsedPaste] = useState(false);
  const [rows, setItems] = useState<ReceiptItem[]>([]);
  // Pozycje ma tylko wydatek (2026-12-29): po przełączeniu na przychód nie było gdzie wpisać kwoty. Po powrocie wracają.
  const items = type === 'expense' && !own ? rows : NO_ITEMS;
  const [parsedTotal, setParsedTotal] = useState(0);
  const [parsed, setParsed] = useState<ParsedReceipt | null>(null); // odczyt, z którego powstały pozycje („Popraw linie”)
  const [linesOpen, setLinesOpen] = useState(false);
  const [storeName, setStoreName] = useState('');
  const [note, setNote] = useState('');
  const [description, setDescription] = useState('');
  // Zwrot pod wydatek (2026-12-20, utils/refund.ts): przychód → id wydatku; wydatek → id przychodów, które go oddają.
  const [linkTo, setLinkTo] = useState<string | undefined>(undefined);
  const [refundIds, setRefundIds] = useState<string[]>([]);
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');
  const [payer, setPayer] = useState<string>('me');
  // Jeden otwarty panel naraz (2026-11-23): wklejka albo jedna z pigułek szczegółów.
  const [panel, setPanel] = useState<Panel | null>(null);
  // Panel pod wbudowaną klawiaturą był niewidoczny (2026-12-26) — otwarcie panelu ją chowa.
  const togglePanel = (p: Panel) => { haptic.select(); pad.hide(); setPanel((cur) => (cur === p ? null : p)); };
  // Rozwinięta pozycja paragonu (reszta w jednej linii).
  const [openItem, setOpenItem] = useState<number | null>(null);
  // 2026-11-09, user: "ten parser paragonu miejsce wklejania tekstu moze być
  // mniejsze albo wgle pominięte" — pole ręcznego wklejania jest TYLKO ścieżką
  // zapasową (FAB "wklej ze schowka" w stopce to droga główna, jedno
  // tapnięcie), a mimo to zajmowało stałe miejsce na samej górze formularza
  // za każdym razem. Zwinięte domyślnie, ten sam wzorzec co "Zapłacono" niżej.
  const [fvChoice, setFvChoice] = useState<FvOverride | 'auto'>('auto');
  // Kategoria CAŁEGO wydatku (2026-11-10, user: "żeby były na przykład
  // rozrywka i tak dalej") — niezależna od `fvChoice` (Rozlicz jako), ten
  // sam zwinięty-domyślnie wzorzec co "Rozlicz jako"/"Zapłacono", rzadko
  // zmieniane pole nie zasługuje na stałe miejsce.
  const [expenseCategory, setExpenseCategory] = useState<string | undefined>(undefined);
  // Rodzaj jedzenia całego wydatku (2026-11-18) — gdy wydatek liczy się jako Jedzenie
  // i nie ma pozycji paragonu: zamiast kategorii Zmiennych wybór z FOOD_SUBCATS.
  const [foodSubcat, setFoodSubcat] = useState<string | undefined>(undefined);
  const [ruleSaved, setRuleSaved] = useState<string | null>(null);
  const [ownRuleInfo, setOwnRuleInfo] = useState<string | null>(null);
  const [incomeCategory, setIncomeCategory] = useState<string | undefined>(undefined);
  const ruleMatch = storeMatchOf({ storeName, note });
  // Ostrzeżenie o możliwym duplikacie (2026-11-11, user: "jak dodałem z
  // opóźnieniem paragon to mi nie złapało że to ta sama suma i dzień") —
  // pierwszy tap "Zapisz" na NOWYM wydatku tylko WYKRYWA i blokuje zapis,
  // pokazując ostrzeżenie; drugi tap (przycisk w banerze) faktycznie
  // zapisuje — `handleSave` sam sprawdza `duplicateOf`, patrz niżej.
  const [duplicateOf, setDuplicateOf] = useState<Expense | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const employers = useWorkStore((st) => st.employers);
  const [tagInput, setTagInput] = useState('');
  // 2026-11-09, user wybrał "auto-wykrywanie przy otwarciu" zamiast polegania
  // WYŁĄCZNIE na FAB-ie "wklej ze schowka" — przy KAŻDYM świeżym otwarciu (nie
  // edycji — tam schowek nie ma znaczenia) appka sama zerka w schowek; jeśli
  // wygląda jak paragon, pokazuje baner z opcją "Rozpoznaj" zamiast czekać aż
  // user sam to zauważy i tapnie FAB-a.
  const [clipboardSuggestion, setClipboardSuggestion] = useState<string | null>(null);
  useEffect(() => {
    if (!visible || editingExpense) { setClipboardSuggestion(null); return; }
    // Brak dostępu do schowka (odmowa/OS) = po prostu brak podpowiedzi, nie błąd.
    Clipboard.getStringAsync().then((text) => {
      if (text && looksLikeReceiptText(text)) setClipboardSuggestion(text);
    }).catch(() => {});
  }, [visible, editingExpense]);

  const reset = () => {
    setType('expense'); setOwn(false); setPasteText('');  setUsedPaste(false); setItems([]); setParsedTotal(0); setParsed(null); setLinesOpen(false);
    setStoreName(''); setNote(''); setDescription(''); setAmountInput(''); setDate(todayISO()); setPaymentMethod('card');
    setPayer('me'); setPanel(null); setOpenItem(null); setLinkTo(undefined); setRefundIds([]);
    setFvChoice('auto'); setExpenseCategory(undefined); setIncomeCategory(undefined);
    setFoodSubcat(undefined);
    setTags([]); setTagInput(''); setClipboardSuggestion(null); setDuplicateOf(null); photo.reset();
  };

  // Wypełnienie formularza przy otwarciu w trybie edycji — `editingExpense` jest
  // propem rodzica, więc to NIE konflikt z `reset()` (woła tylko `handleClose`,
  // który i tak zamyka modal — rodzic czyści swój `editingExpense` osobno).
  useEffect(() => {
    if (!visible || !editingExpense) return;
    setType(editingExpense.type);
    setOwn(editingExpense.fvOverride === 'transfer');
    setItems((editingExpense.receiptItems ?? []).map((it) => ({ ...it, parsedName: it.parsedName ?? it.name })));
    // Bez nazwy (przychód z banku, stary wpis) tytułem jest `note` — pokazujemy go w polu nazwy, zamiast pustego.
    setStoreName(editingExpense.storeName || editingExpense.note || '');
    setNote(editingExpense.note ?? '');
    setDescription(editingExpense.description ?? legacyNote(editingExpense));
    setLinkTo(editingExpense.linkedTo);
    setRefundIds(editingExpense.type === 'expense'
      ? useExpensesStore.getState().expenses.filter((x) => x.type === 'income' && x.linkedTo === editingExpense.id).map((x) => x.id)
      : []);
    // Puste (nie "0,00") gdy czeka na przeliczenie (2026-11-09) — placeholder
    // "0,00" wtedy czytelnie zaprasza do wpisania, zamiast wyglądać jak już
    // wypełnione zerowe pole.
    // Płatność z banku: pełna kwota z konta, nie pomniejszona o odznaczone pozycje — po usunięciu ostatniej wraca całość (2026-12-27).
    setAmountInput(editingExpense.originalCurrency ? '' : (editingExpense.bankMatched && editingExpense.type === 'expense' ? bankPaidOf(editingExpense) : editingExpense.amount).toFixed(2).replace('.', ','));
    setDate(editingExpense.date);
    setPaymentMethod(editingExpense.paymentMethod ?? 'card');
    setPayer(editingExpense.payer ?? 'me');
    setFvChoice(editingExpense.fvOverride && editingExpense.fvOverride !== 'transfer' ? editingExpense.fvOverride : 'auto');
    setExpenseCategory(editingExpense.expenseCategory);
    setFoodSubcat(editingExpense.foodSubcat);
    setIncomeCategory(editingExpense.incomeCategory);
    setTags(editingExpense.tags ?? []);
    setUsedPaste(editingExpense.source === 'receipt');
    setPanel(null); setOpenItem(null);
  }, [visible, editingExpense]);

  // Kopia robocza NOWEGO wydatku (2026-12-15): zamknięcie bez „Zapisz” jej nie kasuje. Od 2026-12-25 formularz otwiera się
  // PUSTY, a szkic czeka w pasku „Wczytaj” (user: „plusa nie mogę kliknąć, bo się pokazuje ostatnia transakcja jakaś”).
  // Bez kopii: edycja, wklejony paragon z udostępniania (`initialPasteText`), przelew własny.
  const draftOn = visible && !editingExpense && !initialPasteText?.trim();
  const [draft, setDraft] = useState<FormDraft<ExpenseDraft> | null>(null);   // niewczytany szkic
  const draftReady = useRef(false);
  useEffect(() => {
    draftReady.current = false;
    setDraft(draftOn ? (useFormDraftStore.getState().drafts.expense as FormDraft<ExpenseDraft> | undefined) ?? null : null);
    if (!draftOn) return;
    const t = setTimeout(() => { draftReady.current = true; }, 0);
    return () => clearTimeout(t);
  }, [draftOn]);
  useEffect(() => {
    if (!draftOn || !draftReady.current) return;
    const st = useFormDraftStore.getState();
    if (!storeName.trim() && !description.trim() && !amountInput.trim() && items.length === 0) { if (!draft) st.clear('expense'); return; }
    const data: ExpenseDraft = { type, storeName, note: '', amountInput, date, paymentMethod, payer, items: rows, tags, expenseCategory, incomeCategory, foodSubcat, description, own, fvChoice, linkTo, refundIds };
    st.save('expense', data);
  }, [draftOn, draft, type, storeName, description, amountInput, date, paymentMethod, payer, items, tags, expenseCategory, incomeCategory, foodSubcat, own, fvChoice, linkTo, refundIds]);
  const loadDraft = () => {
    if (!draft) return;
    haptic.tap();
    const x = draft.data;
    setType(x.type); setStoreName(x.storeName); setNote(''); setDescription(x.description ?? x.note ?? ''); setAmountInput(x.amountInput); setDate(x.date);
    setPaymentMethod(x.paymentMethod); setPayer(x.payer); setItems(x.items); setTags(x.tags);
    setExpenseCategory(x.expenseCategory); setIncomeCategory(x.incomeCategory); setFoodSubcat(x.foodSubcat);
    setOwn(!!x.own); setFvChoice(x.fvChoice ?? 'auto'); setLinkTo(x.linkTo); setRefundIds(x.refundIds ?? []);
    setDraft(null);
  };
  const discardDraft = () => { haptic.tap(); setDraft(null); };   // pusty formularz bez szkicu sam czyści kopię (efekt wyżej)

  const handleClose = () => { needsReset.current = true; onClose(); };
  const handleClosed = () => { if (needsReset.current) { needsReset.current = false; reset(); } };

  const handleDelete = () => {
    if (editingExpense) {
      const gone = editingExpense;
      deleteExpense(gone.id);
      // "Cofnij" (2026-11-14) — przywraca ten sam wydatek (to samo id, nowszy
      // updatedAt → synchronizacja odtworzy go też na komputerze).
      offerUndo(`Usunięto: ${gone.storeName || gone.note || zl(gone.amount)}`, () => {
        const st = useExpensesStore.getState();
        if (st.expenses.some((e) => e.id === gone.id)) return;
        useExpensesStore.setState({ expenses: [...st.expenses, { ...gone, updatedAt: new Date().toISOString() }] });
      });
    }
    handleClose();
  };

  // Rdzeń rozpoznawania, wspólny dla ręcznego "Rozpoznaj" i szybkiej wklejki ze
  // schowka (baner "Wykryto możliwy paragon") i wklejki do pola — żeby nie duplikować logiki.
  // Pamięć nauczona z poprzednich paragonów podpięta TUTAJ (nie było jej wcale w
  // Fazie 2.2): `canonicalProductName` naprawia nazwę przez znane aliasy/marki
  // (np. "jezykicherry" → "Jeżyki") OD RAZU, bez pytania — to są TWARDE zasady,
  // nie niepewne sugestie. `applyFoodSubcatMemory` to tylko FALLBACK dla pozycji,
  // których słownik słów-kluczowych (`receiptParser.ts`) nie rozpoznał wcale —
  // nigdy nie nadpisuje trafienia, które parser już znalazł.
  // 2026-12-03 (user: "jak poprawiam paragony, później i tak nie łapie"): pamięć czytana ŚWIEŻO
  // z dysku przy każdym rozpoznaniu — paragon z Share Sheet parsował się w tym samym cyklu, w
  // którym pamięć dopiero się ładowała (pusta). Kategoria poprawiona przez usera (dokładna nazwa)
  // wygrywa z parserem; fuzzy pamięć dalej tylko jako fallback.
  const runParse = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const rules = usePopupStore.getState().receipts ? await loadReceiptRules() : {};
    const r = applyRules(parseReceiptText(trimmed), rules);
    setItems(await withMemory(r.items, r.storeName ?? storeName));
    setParsed(r);
    if (r.storeName) setStoreName(r.storeName);
    if (r.date && !editingExpense?.bankMatched) setDate(r.date); // dzień i godzina z banku są pewniejsze niż paragon
    setParsedTotal(r.total);
    setPaymentMethod(r.paymentMethod);
    setUsedPaste(true);
    setOpenItem(null);
  };
  // „Popraw linie” (2026-12-29): pozycje, których poprawka nie ruszyła, zostają razem z ręcznymi zmianami z formularza.
  const applyLines = async (lines: ReceiptLine[]) => {
    if (!parsed) return;
    const next = itemsFromLines(parsed.items, lines), mine = items.slice();
    const fresh = await withMemory(next, storeName);
    setItems(fresh.map((it) => {
      const k = mine.findIndex((m) => m.parsedName === it.parsedName && Math.abs(m.price - it.price) < 0.005 && !m.excluded);
      return k < 0 ? it : mine.splice(k, 1)[0];
    }));
    const total = totalOf(lines);
    setParsedTotal(total || sumOf(next));
    setOpenItem(null);
    if (usePopupStore.getState().receipts) { const rules = learnLines(await loadReceiptRules(), parsed, lines); if (rules) saveReceiptRules(rules); }
    setParsed({ ...parsed, items: next, total: total || sumOf(next), totalSeen: total > 0 });
  };
  const withMemory = async (list: ReceiptItem[], store?: string): Promise<ReceiptItem[]> => {
    const { itemCats } = usePopupStore.getState(), { rules } = useCategoryRulesStore.getState();
    const [al, food, nonFood] = await Promise.all([loadNameAliases(), loadFoodSubcatMemory(), loadNonFoodMemory()]);
    setAliases(al);
    const names = list.map((it) => canonicalProductName(it.name, al));
    const fallbackSubcats = applyFoodSubcatMemory(names, food);
    return list.map((it, i) => {
      const mine = recallItemCategory(names[i], it.name, food, nonFood);
      // Rzeczy, które nie są jedzeniem (2026-12-29): kategoria całego wydatku wybrana wcześniej zostaje jedna.
      const auto = !mine && itemCats && !expenseCategory ? autoItemCategory({ ...it, name: names[i] }, store, rules) : undefined;
      return {
        ...it,
        name: names[i],
        parsedName: it.name,
        foodSubcat: mine ? mine.foodSubcat : auto ? undefined : it.foodSubcat ?? fallbackSubcats[i],
        ...(auto ? { nonFoodCategory: auto, autoCat: true } : {}),
        ...(mine?.nonFoodCategory ? { nonFoodCategory: mine.nonFoodCategory } : {}),
        excluded: it.suspect ?? false,
      };
    });
  };
  const photo = useReceiptPhoto((text) => { setPasteText(text); runParse(text); });
  const takePhoto = (from: ReceiptSource) => { setPanel(null); photo.take(from); };
  const handleParse = () => { photo.reset(); runParse(pasteText); setPanel(null); };

  // Wklejenie do pola = od razu rozpoznanie i zwinięcie pola (2026-11-22, user: "po wklejeniu
  // zakładka niech się zwija, teraz muszę scrollować w dół, żeby zaakceptować"). Wklejka =
  // tekst urósł naraz o ≥ 30 znaków i ma co najmniej 2 linie; pisanie ręczne dalej przez
  // "Rozpoznaj paragon". Pływający przycisk "wklej ze schowka" usunięty (user: "nigdy nie
  // używałem").
  const onPasteTextChange = (t: string) => {
    const pasted = t.length - pasteText.length >= 30 && t.includes('\n');
    setPasteText(t);
    if (pasted) { photo.reset(); runParse(t); setPanel(null); haptic.success(); }
  };
  const parsedCount = usedPaste ? items.length : 0;

  const acceptClipboardSuggestion = () => {
    if (!clipboardSuggestion) return;
    haptic.success();
    setPasteText(clipboardSuggestion);
    runParse(clipboardSuggestion);
    setClipboardSuggestion(null);
  };
  const dismissClipboardSuggestion = () => { haptic.tap(); setClipboardSuggestion(null); };

  // Udostępnienie przez Share Sheet — już wyraźna akcja usera, parsuje się od razu
  // (bez banera jak `clipboardSuggestion`). `onInitialPasteTextConsumed` wywołany
  // zaraz po parsowaniu, żeby rodzic wyczyścił swój store — inaczej ten sam tekst
  // sparsowałby się znowu przy następnym otwarciu modala (np. edycja innej
  // transakcji zanim user zdąży zapisać ten wydatek).
  useEffect(() => {
    if (!visible || editingExpense || !initialPasteText?.trim()) return;
    setPasteText(initialPasteText);
    runParse(initialPasteText);
    onInitialPasteTextConsumed?.();
  }, [visible, editingExpense, initialPasteText]);

  useEffect(() => {
    if (!visible || editingExpense || !initialPhoto) return;
    photo.read(initialPhoto);
    onInitialPasteTextConsumed?.();
  }, [visible, editingExpense, initialPhoto]); // eslint-disable-line react-hooks/exhaustive-deps

  // Podpowiedzi tagów (2026-11-11) — tagi napędzają dopasowanie do pojazdu
  // ("rower"), rachunku ("prąd"), pracy (prefiks) — literówka po cichu
  // psuje to dopasowanie. Najczęściej używane, filtrowane wpisywanym tekstem.
  const tagCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of expenses) for (const t of e.tags ?? []) m.set(t, (m.get(t) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  }, [expenses]);
  const tagSuggestions = useMemo(() => {
    const q = tagInput.trim().toLowerCase();
    return tagCounts
      .filter((t) => !tags.includes(t) && (!q || t.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [tagCounts, tags, tagInput]);
  const addSuggestedTag = (t: string) => { haptic.key(); setTags((prev) => [...prev, t]); setTagInput(''); };

  const addBlankItem = () => { haptic.key(); setOpenItem(items.length); setItems((prev) => [...prev, { name: '', price: 0, quantity: 1, unitPrice: 0 }]); };
  const updateItem = (idx: number, patch: Partial<ReceiptItem>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...('nonFoodCategory' in patch ? { autoCat: undefined } : {}), ...patch } : it)));
  // Kategoria wybrana dla całego wydatku zdejmuje podpowiedziane z pozycji (ręczne zostają).
  const pickExpenseCategory = (c: string | undefined) => {
    setExpenseCategory(c);
    if (c) setItems((prev) => (prev.some((it) => it.autoCat) ? prev.map((it) => (it.autoCat ? { ...it, nonFoodCategory: undefined, autoCat: undefined } : it)) : prev));
  };
  const removeItem = (idx: number) => { setOpenItem(null); setItems((prev) => prev.filter((_, i) => i !== idx)); };
  const savings = useMemo(() => receiptSavings(items), [items]);
  const [receiptDisc, setReceiptDisc] = useState<string | null>(null);
  // Zatwierdzenie z klawiatury daje też onBlur — rabat wchodził dwa razy.
  const discDone = useRef(false);
  useEffect(() => { discDone.current = false; }, [receiptDisc === null]); // eslint-disable-line react-hooks/exhaustive-deps
  const submitReceiptDisc = () => {
    if (discDone.current) return;
    discDone.current = true;
    haptic.key();
    const base = items.reduce((a, it) => a + (!it.excluded && it.kind !== 'deposit' ? it.price : 0), 0);
    const n = parseDiscountInput(receiptDisc ?? '', base);
    if (n && n > 0) setItems((prev) => applyReceiptDiscount(prev, n));
    setReceiptDisc(null);
  };

  const addTag = () => {
    const t = tagInput.trim();
    if (t && !tags.includes(t)) { haptic.key(); setTags((prev) => [...prev, t]); }
    setTagInput('');
  };
  const removeTag = (t: string) => { haptic.toggle(false); setTags((prev) => prev.filter((x) => x !== t)); };

  // Kalendarz (2026-11-01, user: "nie dodałeś kalendarza jak klikam w transakcjach") —
  // data MIAŁA dotąd tylko "Dziś"/"Wczoraj" + statyczną odznakę, bez sposobu wybrania
  // DOWOLNEGO dnia — realny problem przy edycji starszej transakcji (zaimportowanej z
  // banku albo dodanej z opóźnieniem). Natywny Androidowy picker (imperatywne API,
  // nie komponent inline — tak działa `DateTimePickerAndroid` w przeciwieństwie do iOS),
  // zero własnego UI kalendarza do budowania/utrzymywania.
  const openDatePicker = () => {
    haptic.tap();
    openPicker({
      // Data z banku ma godzinę ("2026-11-20T22:15:00", 2026-11-22) — kalendarz bierze sam dzień,
      // a zmiana dnia zostawia godzinę płatności.
      value: new Date(`${date.slice(0, 10)}T12:00:00`),
      mode: 'date',
      onChange: (event, selected) => {
        if (event.type === 'set' && selected) setDate(ymd(selected) + date.slice(10));
      },
    });
  };

  const includedSum = round2(items.filter((it) => !it.excluded).reduce((sum, it) => sum + it.price, 0));
  // Kwota sprzed pozycji (2026-12-18, user: „klikam dodaj produkt i znika cena z banku”): wpisana/złapana kwota
  // zostaje punktem odniesienia pod listą pozycji („z banku X · wpisano Y · zostało Z”). Dla płatności z banku
  // niepełna lista pozycji NIE zaniża wydatku — pieniądze i tak zeszły z konta (reszta = „bez pozycji”).
  // Paragon nie rusza kwoty z banku w żadną stronę, też po „Wklej” (2026-12-27); odejmuje się tylko to, co user odznaczył.
  const typed = parseNumberInput(amountInput) ?? 0;
  const bankPaid = !editingExpense?.bankMatched || editingExpense.type !== 'expense' ? 0
    : editingExpense.originalCurrency ? typed : typed || bankPaidOf(editingExpense);
  const bankRef = bankPaid > 0;
  const refTotal = bankRef ? bankPaidWith(bankPaid, items) : usedPaste ? 0 : typed;
  const amount = items.length > 0
    ? (bankRef ? refTotal : includedSum)
    : (parseNumberInput(amountInput) ?? 0);
  // Czy wydatek (bez pozycji paragonu) liczy się jako Jedzenie → pokaż rodzaj jedzenia.
  const mealGuess = guessMealSubcat(`${storeName} ${note} ${tags.join(' ')}`);
  const autoBucket = bucketOfExpense({ id: '', type: 'expense', amount: amount || 1, date: '', note, storeName, tags, expenseCategory, createdAt: '', updatedAt: '' } as any);
  const autoGroup = items.length > 0 ? 'z paragonu' : autoBucket === 'food' ? 'Jedzenie' : autoBucket === 'fixed' ? 'Stałe' : 'Zmienne';
  const foodWhole = type === 'expense' && !own && items.length === 0 && (fvChoice === 'food' || (fvChoice === 'auto' && autoBucket === 'food'));
  const mismatch = usedPaste && parsedTotal > 0 && Math.abs(includedSum - parsedTotal) > 0.01;
  const canSave = amount > 0;

  // `mode`: 'merge' = paragon wchodzi do istniejącej płatności (baner "Połącz"),
  // 'separate' = świadomie osobny wydatek ("Zapisz osobno").
  // Wydatek "na paliwo" bez wpisu tankowania (np. Orlen z powiadomienia banku)
  // → skrót do formularza tankowania (2026-11-12, user: "przy wyborze wydatku
  // automatycznego z tankowania muszę mieć formularz tankowania"). FuelSheet
  // stackuje się na wierzchu i PODPINA ten wydatek, nie tworzy drugiego.
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const [fuelSheetFor, setFuelSheetFor] = useState<Vehicle | null>(null);
  // Aktualna wersja z store'a — "nie paliwo" chowa baner od razu.
  const liveEditing = useExpensesStore((st) => (editingExpense ? st.expenses.find((x) => x.id === editingExpense.id) : undefined));
  const fuelVehicle = useMemo(() => {
    if (!editingExpense || editingExpense.type !== 'expense' || !looksLikeFuel(liveEditing ?? editingExpense)) return null;
    return receiptFuelVehicle(editingExpense, vehicles);
  }, [editingExpense, liveEditing, vehicles]);

  // Stały obiekt: nowy przy każdym renderze zerował w tankowaniu wpisany już przebieg.
  const fuelPrefill = useMemo(() => (editingExpense ? { expenseId: editingExpense.id, amount: editingExpense.amount, date: editingExpense.date, label: `${editingExpense.storeName || editingExpense.note || 'Wydatek'} · ${zl(editingExpense.amount)}` } : null), [editingExpense]);

  // Baner dotyczy konkretnej kwoty i dnia: po zmianie pytanie zaczyna się od nowa (inaczej „Połącz” trafiałoby w stary wpis).
  useEffect(() => { setDuplicateOf(null); }, [type, amount, date]);

  const handleSave = (mode?: 'merge' | 'separate') => {
    if (!canSave || needsReset.current) return; // drugi szybki tap: formularz już się zamyka
    // Wykrycie możliwego duplikatu TYLKO dla nowego wydatku (nie edycji —
    // edytowany wydatek NIE jest swoim własnym duplikatem). `dup.id !==
    // duplicateOf?.id` — drugi tap (po zmianie kwoty/daty albo z banera
    // "Zapisz mimo to" poniżej, który nie zmienia pól) przechodzi dalej:
    // jeśli to ta sama propozycja co już pokazana, user ją świadomie
    // potwierdził, nie pytamy drugi raz.
    // 2026-11-12 (user: "jak dodaję paragon z lidla... jak klikam tak to mi
    // dubluje a powinno rozumieć że to to samo co złapało z powiadomień"):
    // pewne dopasowanie (płatność z banku, bez paragonu, ten sam sklep) →
    // łączymy od razu, bez pytania; niepewne → baner z "Połącz"/"Zapisz osobno".
    // `getState()` — świeży stan (CLAUDE.md zasada 3), nie snapshot z renderu.
    let mergeInto: Expense | null = null;
    if (type === 'expense' && !editingExpense && mode !== 'separate') {
      const dup = mode === 'merge' ? duplicateOf : findReceiptTarget({ amount, date, storeName, paid: items.length ? [round2(items.reduce((sum, it) => sum + it.price, 0)), parsedTotal] : undefined }, useExpensesStore.getState().expenses);
      if (dup) {
        if (mode === 'merge' || (items.length > 0 && isConfidentReceiptMatch(dup, storeName.trim() || note.trim()))) {
          mergeInto = dup;
        } else {
          haptic.warn();
          setDuplicateOf(dup);
          return;
        }
      }
    }
    if (type === 'income' && !own && !editingExpense && mode !== 'separate') {
      const dup = mode === 'merge' ? duplicateOf : findIncomeDuplicate({ amount, date }, useExpensesStore.getState().expenses);
      if (dup && mode !== 'merge') { haptic.warn(); setDuplicateOf(dup); return; }
      mergeInto = dup;
    }
    haptic.success();
    const now = new Date().toISOString();
    // Opis: niezmieniona stara notatka zostaje tylko w `note` (bez kopii); zmieniona/wyczyszczona → `description`
    // ('' = wyczyszczona, chowa starą notatkę w liście). Nowe wpisy: tylko `description`.
    const legacy = editingExpense ? legacyNote(editingExpense) : '';
    const desc = description.trim();
    const shared = {
      type,
      amount,
      date,
      note: note.trim(),
      description: legacy ? (desc === legacy ? undefined : desc) : desc || undefined,
      linkedTo: type === 'income' && !own ? linkTo : undefined,
      storeName: storeName.trim() || undefined, // też przychód/przelew własny (2026-12-18 — wcześniej edycja gubiła nadawcę z banku)
      tags,
      receiptItems: type === 'expense' && !own && items.length > 0 ? items.map(stripParsedName) : undefined,
      fvOverride: own ? 'transfer' as const : type === 'expense' && fvChoice !== 'auto' ? fvChoice : null,
      expenseCategory: type === 'expense' && !own ? expenseCategory : undefined,
      foodSubcat: foodWhole ? (foodSubcat ?? mealGuess) : undefined,
      incomeCategory: type === 'income' && !own ? incomeCategory : undefined,
      ...(type === 'expense' && !own && usedPaste && parsedTotal > 0 ? { receiptTotal: parsedTotal } : {}),
      ...(bankRef ? { bankPaid: items.length ? bankPaid : undefined } : {}),
      paymentMethod: own ? (type === 'expense' ? 'transfer' as const : undefined) : type === 'expense' ? paymentMethod : editingExpense?.type === 'income' ? editingExpense.paymentMethod : undefined, // przychód gotówkowy z importu zostaje gotówką
      payer: type === 'expense' && !own && payer !== 'me' ? payer : undefined,
      // Zapis = rozwiązanie oczekującego przeliczenia waluty (2026-11-09) —
      // `amount` powyżej to już prawdziwa wpisana kwota PLN, więc oba te pola
      // czyszczą się, niezależnie czy ten wydatek w ogóle był `originalCurrency`.
      originalAmount: undefined,
      originalCurrency: undefined,
    };
    let savedId: string;
    if (editingExpense) {
      updateExpense(editingExpense.id, { ...shared, updatedAt: now });
      savedId = editingExpense.id;
    } else if (mergeInto) {
      updateExpense(mergeInto.id, { ...(type === 'income' ? mergeIncomeInto(mergeInto, shared) : mergeReceiptInto(mergeInto, parsed?.storeGuess && mergeInto.storeName && storeName === parsed.storeName ? { ...shared, storeName: undefined } : shared)), updatedAt: now });
      savedId = mergeInto.id;
    } else {
      const expense: Expense = { id: genId(), ...shared, source: usedPaste ? 'receipt' : 'manual', createdAt: now, updatedAt: now };
      addExpense(expense);
      savedId = expense.id;
    }
    // Zwroty wybrane przy wydatku → `linkedTo` na tych przychodach. Edycja = dokładnie ta lista (odznaczone
    // odpinamy); nowy / dołączony do płatności z banku = tylko dopinamy, istniejących nie ruszamy.
    if (type === 'expense' && !own) {
      const st = useExpensesStore.getState();
      for (const x of st.expenses) {
        if (x.type !== 'income') continue;
        const want = refundIds.includes(x.id);
        if (want && x.linkedTo !== savedId) st.updateExpense(x.id, { linkedTo: savedId });
        else if (!want && editingExpense && x.linkedTo === savedId) st.updateExpense(x.id, { linkedTo: undefined });
      }
    }
    // Świeży paragon ze stacji → od razu tankowanie z litrami (2026-12-28), wyłącznik w Ustawieniach → Finanse.
    if (type === 'expense' && !own && items.length > 0 && !editingExpense?.receiptItems?.length) fuelFromReceipt(savedId);
    // Zapis = moment nauki (było całkowicie brakujące w Fazie 2.2 — pamięć
    // istniała, ale nic jej nigdy nie zasilało). Tylko pozycje z realną nazwą/
    // ceną, kaucje pominięte (nie są "produktem" o typowej cenie).
    if (parsed && type === 'expense' && !own && usePopupStore.getState().receipts) {
      const { raw } = parsed, name = storeName;
      loadReceiptRules().then((rules) => { const more = learnShop(rules, raw, name); if (more) saveReceiptRules(more); }).catch(() => {});
    }
    const realItems = items.filter((it) => it.name.trim() && it.kind !== 'deposit');
    if (realItems.length > 0) {
      // Poprawiona nazwa → alias surowa → poprawiona (dotąd uczył się tylko ekran Produkty).
      const renamed = realItems.filter((it) => it.parsedName && normalizeProductName(it.parsedName) !== normalizeProductName(it.name));
      if (renamed.length) saveNameAliases(renamed.map((it) => ({ name: it.parsedName! })), Object.fromEntries(renamed.map((it, i) => [i, it.name])));
      saveItemCategoryMemory(realItems, usePopupStore.getState().itemCats);
      savePriceMemory(realItems.filter((it) => it.unitPrice > 0).map((it) => ({ name: it.name, unitPrice: it.unitPrice })));
    }
    // Pamięć sprzedawcy (2026-11-09, user: "paragony jak zmieniam uczą się?
    // żeby później jak łapię to dobrze już jak poprawiłem wcześniej" — ten sam
    // "zapis = moment nauki" brakował dla `merchantMemory.ts`. Dotąd uczyła się
    // WYŁĄCZNIE z akceptacji w Płatnościach z banku (`bankCommit.ts`'s
    // `recordMerchantAccept`) — ręczna korekta tagów PÓŹNIEJ (tu, przy edycji
    // zapisanego już wydatku) nigdy do niej nie docierała, więc kolejne
    // powiadomienie z banku od TEGO SAMEGO sprzedawcy dalej proponowało stare/
    // puste tagi. `saveMerchant` (nie `recordMerchantAccept`) — tylko odświeża
    // tagi/nazwę, NIE dotyka licznika zaufania/autopilota (ten dotyczy innego
    // sygnału: "zaakceptowałem podpowiedź bez zmian", nie "poprawiłem ręcznie
    // po fakcie"). `storeKey` = pierwsze słowo nazwy, małe litery — DOKŁADNIE
    // ta sama derywacja co `bankNotification.ts`'s `parseBankNotification`,
    // żeby trafić w ten sam klucz pamięci.
    // Nazwa (2026-12-18): uczy się tylko przy poprawie nazwy wydatku z banku — surowa (stara) nazwa → nowa, pod
    // kluczem starej. Wpisanie nazwy przy nowym wpisie/przychodzie nie nadpisuje innych sklepów z tym samym 1. słowem.
    // Przelew: klucz to cały odbiorca, jak w bankNotification.ts (inaczej „jan” uczyłby wszystkich Janów).
    const storeKeyForMemory = (paymentMethod === 'transfer' ? shared.storeName?.trim() : shared.storeName?.trim().split(/\s+/)[0])?.toLowerCase();
    // Bez tagów = nic do nauki; pusta lista kasowała tagi poznane wcześniej. Usunięte świadomie przy edycji → kasuje.
    const learnTags = tags.length || editingExpense?.tags?.length ? tags : undefined;
    const oldName = editingExpense?.bankMatched && editingExpense.type === 'expense' && editingExpense.paymentMethod !== 'transfer' ? editingExpense.storeName?.trim() : undefined;
    // Zmieniona grupa płatności z banku (2026-12-27): sklep na automacie wracał do starej za każdym razem.
    const group = editingExpense?.bankMatched && type === 'expense' && !own && ((shared.fvOverride ?? null) !== (editingExpense.fvOverride ?? null) || shared.expenseCategory !== editingExpense.expenseCategory)
      ? { group: { fvOverride: shared.fvOverride === 'food' || shared.fvOverride === 'fixed' ? shared.fvOverride : undefined, expenseCategory: shared.expenseCategory } } : {};
    if (oldName && shared.storeName?.trim() && oldName !== shared.storeName.trim()) {
      saveMerchant(oldName.split(/\s+/)[0].toLowerCase(), { tags: learnTags, name: shared.storeName.trim(), nameFrom: oldName, ...group });
    } else if (storeKeyForMemory && (learnTags || group.group)) {
      saveMerchant(storeKeyForMemory, { tags: learnTags, ...group });
    }
    if (!editingExpense) {
      // Zapisany inny wydatek, a szkic dalej niewczytany → zostaje na później.
      if (draft) useFormDraftStore.setState((st) => ({ drafts: { ...st.drafts, expense: draft } }));
      else useFormDraftStore.getState().clear('expense');
    }
    handleClose();
  };

  const header = (
    <View style={s.header}>
      <Text style={s.title}>
        {own ? `${editingExpense ? 'Edytuj p' : 'P'}rzelew własny` : `${editingExpense ? 'Edytuj' : 'Nowy'} ${type === 'expense' ? 'wydatek' : 'przychód'}`}
      </Text>
      <View style={s.headerActions}>
        {editingExpense && (
          <TouchableOpacity onPress={() => { haptic.medium(); handleDelete(); }} hitSlop={8} style={s.closeBtn} accessibilityLabel="Usuń wydatek">
            <Trash2 size={16} color={colors.accent.redTxt} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const footer = (
    <View style={s.footerRoot}>
      {/* Pływający, zawsze pod prawym kciukiem (user, 2026-11-01) — `bottom:'100%'`
          wynosi go NAD przypiętą stopkę `AppBottomSheet`'s `footer` (ta sama warstwa,
          już trzymana ponad klawiaturą przez gorhom, nie trzeba drugiej). */}
      {duplicateOf && (
        <View style={s.dupWarning}>
          <Text style={s.dupWarningText}>
            Ta płatność już jest{duplicateOf.bankMatched ? ' (z powiadomienia banku)' : ''}: {duplicateOf.storeName || duplicateOf.note || 'Wydatek'} · {zl(duplicateOf.amount)} · {duplicateOf.date.slice(8, 10)}.{duplicateOf.date.slice(5, 7)}{duplicateOf.date.length > 10 ? ` ${duplicateOf.date.slice(11, 16)}` : ''}. Połączyć z nią ten {items.length > 0 ? 'paragon' : 'wpis'}?
          </Text>
          <View style={s.dupWarningActions}>
            <TouchableOpacity style={s.dupWarningBtnSecondary} onPress={() => handleSave('separate')} activeOpacity={0.7}>
              <Text style={s.dupWarningBtnSecondaryLabel}>Zapisz osobno</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.dupWarningBtnPrimary} onPress={() => handleSave('merge')} activeOpacity={0.7}>
              <Text style={s.dupWarningBtnPrimaryLabel}>Połącz</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      {pad.on && items.length === 0 && (
        <View style={{ marginBottom: 8 }}>
          <NumPad onHide={pad.hide} onKey={pad.press} onClear={pad.clear} paste={pad.paste} onEnter={() => (Platform.OS === 'web' && canSave && storeName.trim() ? handleSave() : nameRef.current?.focus())} />
        </View>
      )}
      <View style={s.footer}>
        <CancelButton onPress={handleClose} />
        {/* Suma tylko przy pozycjach: bez nich kwota stoi na górze i tu się powtarzała. */}
        {items.length > 0 && (
          <View style={s.footerSum}>
            <Text style={s.footerLabel} numberOfLines={1}>Razem</Text>
            <FitText style={s.footerAmount} numberOfLines={1}>{zl(amount)}</FitText>
          </View>
        )}
        <TouchableOpacity style={[s.saveBtn, items.length === 0 && s.saveWide, !canSave && s.saveOff]} onPress={() => handleSave()} disabled={!canSave} activeOpacity={0.7}>
          <Text style={[s.saveLabel, !canSave && s.saveOffTxt]}>{canSave ? 'Zapisz' : items.some((i) => i.price > 0) ? 'Zaznacz pozycję' : items.length ? 'Wpisz ceny' : 'Wpisz kwotę'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const incomeGuess = incomeCategoryOf({ type: 'income', tags, note, storeName });
  // Pigułka zwrotu (2026-12-20): przychód — pod który wydatek, wydatek — ile oddano (utils/refund.ts).
  const linkPill = useMemo(() => {
    if (own) return null;
    if (type === 'income') {
      const t = linkTo ? expenses.find((x) => x.id === linkTo) : undefined;
      return t ? `za: ${t.storeName || t.note || 'wydatek'} · ${t.date.slice(8, 10)}.${t.date.slice(5, 7)}` : '+ za wydatek';
    }
    const sum = refundIds.reduce((a, id) => a + (expenses.find((x) => x.id === id)?.amount ?? 0), 0);
    return sum > 0 ? `zwrot ${zl(sum)}` : '+ zwrot';
  }, [own, type, linkTo, refundIds, expenses]);
  const toggleLink = (id: string) => {
    if (type === 'income') setLinkTo((cur) => (cur === id ? undefined : id));
    else setRefundIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };
  // Gwarancja z wydatku (2027-01-01): tylko zapisany zakup, który nie jest jedzeniem, paliwem ani stałą opłatą.
  const warrantiesOn = usePopupStore((st) => st.warranties);
  const watched = useWarrantyStore((st) => (editingExpense ? st.items.find((w) => w.expenseId === editingExpense.id) : undefined));
  const [warrantyOpen, setWarrantyOpen] = useState(false);
  const warrantyPicks = useMemo(() => (editingExpense ? picksOf(editingExpense) : []), [editingExpense]);
  const canWatch = warrantiesOn && !!editingExpense && type === 'expense' && !own && (!!watched
    || (!fuelVehicle && !foodWhole && !editingExpense.subscriptionId && !(items.length > 0 && items.every(isFoodItem))));
  const warrantyPill = canWatch ? {
    text: !watched ? '+ gwarancja' : watched.until ? `gwarancja do ${toDisplayDate(watched.until)}` : `zwrot do ${toDisplayDate(watched.returnUntil ?? watched.bought)}`,
    set: !!watched, open: () => { haptic.tap(); setWarrantyOpen(true); },
  } : undefined;
  return (
    <>
    <AppBottomSheet visible={visible} onClose={handleClose} onClosed={handleClosed} header={header} footer={footer} maxHeightRatio={0.95}
      guard={editingExpense ? [type, storeName, description, amountInput, date, paymentMethod, payer, items, tags, expenseCategory, incomeCategory, foodSubcat, own, fvChoice, linkTo, refundIds, tagInput, pasteText] : undefined}>
      {draft && draftOn && (
        <View style={s.draftRow}>
          <Text style={s.draftTxt} numberOfLines={1}>Niezapisany: {[draft.data.storeName, draft.data.amountInput && `${draft.data.amountInput} zł`].filter(Boolean).join(' · ') || draftTime(draft.savedAt)}</Text>
          <TouchableOpacity onPress={loadDraft} hitSlop={8}><Text style={[s.draftBtn, { color: colors.text.primary }]}>Wczytaj</Text></TouchableOpacity>
          <TouchableOpacity onPress={discardDraft} hitSlop={8}><Text style={[s.draftBtn, { color: colors.text.muted }]}>Usuń</Text></TouchableOpacity>
        </View>
      )}
      {fuelVehicle && editingExpense && (
        <TouchableOpacity style={s.fuelLink} onPress={() => { haptic.tap(); setFuelSheetFor(fuelVehicle); }} activeOpacity={0.8}>
          <Fuel size={14} color={colors.accent.orange} />
          <Text style={s.fuelLinkText} numberOfLines={1}>Tankowanie {fuelVehicle.name} — uzupełnij litry i przebieg</Text>
          <TouchableOpacity onPress={() => { haptic.tap(); const id = editingExpense.id; updateExpense(id, { notFuel: true }); offerUndo('Oznaczone: nie paliwo', () => updateExpense(id, { notFuel: false })); }} hitSlop={8} style={s.notFuelBtn} accessibilityLabel="To nie paliwo">
            <Text style={s.notFuelLabel}>nie paliwo</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      )}
      <View style={s.typeRow}>
        <TouchableOpacity
          style={[s.typeChip, !own && type === 'expense' && s.typeChipActive]}
          onPress={() => { haptic.select(); setType('expense'); setOwn(false); }}
          activeOpacity={0.7}
        >
          {wide && <Receipt size={14} color={!own && type === 'expense' ? colors.bg.primary : colors.text.muted} />}
          <Text style={[s.typeChipLabel, !own && type === 'expense' && s.typeChipLabelActive]}>Wydatek</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.typeChip, !own && type === 'income' && s.typeChipActive]}
          onPress={() => { haptic.select(); setType('income'); setOwn(false); }}
          activeOpacity={0.7}
        >
          {wide && <Banknote size={14} color={!own && type === 'income' ? colors.bg.primary : colors.text.muted} />}
          <Text style={[s.typeChipLabel, !own && type === 'income' && s.typeChipLabelActive]}>Przychód</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.typeChip, own && s.typeChipActive]}
          onPress={() => { haptic.select(); setOwn(true); }}
          activeOpacity={0.7}
          accessibilityLabel="Przelew własny"
        >
          {wide && <ArrowLeftRight size={14} color={own ? colors.bg.primary : colors.text.muted} />}
          <Text style={[s.typeChipLabel, own && s.typeChipLabelActive]} numberOfLines={1}>Własny</Text>
        </TouchableOpacity>
      </View>
      {own && (
        <View style={s.section}>
          <View style={s.chips}>
            {([['expense', 'Wychodzący', 'z tego konta'], ['income', 'Przychodzący', 'na to konto']] as const).map(([k, l, sub]) => (
              <TouchableOpacity key={k} style={[s.chip, type === k && s.chipActive]} onPress={() => { haptic.select(); setType(k); }} activeOpacity={0.7}>
                <Text style={[s.chipLabel, type === k && s.chipLabelActive]}>{l} · {sub}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.ownHint}>Przelew między Twoimi kontami: zmienia saldo, ale nie liczy się do wydatków, przychodów, kategorii ani budżetów.</Text>
          {/* Reguła jednym tapem (2026-11-18, user: "jak zaznaczę przelew własny dla TRADE REPUBLIC,
              ma łapać sam"): kolejne (i dotychczasowe) wpisy z tą nazwą/tytułem = przelew własny. */}
          {ruleMatch.length >= 2 && (
            <TouchableOpacity
              style={[s.chip, s.ruleChip, ruleSaved === `${ruleMatch}|own` && s.chipActive]}
              onPress={() => {
                if (ruleSaved === `${ruleMatch}|own`) return;
                haptic.success();
                const rule = useCategoryRulesStore.getState().add({ field: 'store', match: ruleMatch, kind: 'own', tag: 'transfer' });
                const { expenses: next, changed } = applyRulesToAll(useExpensesStore.getState().expenses, [rule], new Date().toISOString());
                if (changed) useExpensesStore.setState({ expenses: next });
                setRuleSaved(`${ruleMatch}|own`);
                setOwnRuleInfo(changed ? `Oznaczono też ${changed} wcześniejsze` : null);
              }}
              activeOpacity={0.7}
            >
              <Text style={[s.chipLabel, ruleSaved === `${ruleMatch}|own` && s.chipLabelActive]}>
                {ruleSaved === `${ruleMatch}|own` ? `Zapamiętane: „${ruleMatch}” = przelew własny${ownRuleInfo ? ` · ${ownRuleInfo}` : ''}` : `Zawsze przelew własny dla „${ruleMatch}”`}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {type === 'expense' && !own && clipboardSuggestion && (
        <View style={[s.section, s.clipboardBanner]}>
          <Text style={s.clipboardBannerText}>Wykryto możliwy paragon w schowku</Text>
          <View style={s.clipboardBannerActions}>
            <TouchableOpacity onPress={dismissClipboardSuggestion} hitSlop={8} style={s.clipboardDismissBtn} accessibilityLabel="Zamknij">
              <X size={14} color={colors.text.muted} />
            </TouchableOpacity>
            <TouchableOpacity onPress={acceptClipboardSuggestion} style={s.clipboardAcceptBtn} activeOpacity={0.7}>
              <ClipboardPaste size={13} color={colors.bg.primary} />
              <Text style={s.clipboardAcceptLabel}>Rozpoznaj</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Kwota pierwsza (2026-12-29): od niej zaczyna się wpis i na niej otwiera się klawiatura. */}
      {editingExpense?.originalCurrency && (
        <View style={[s.section, s.clipboardBanner]}>
          <Text style={s.clipboardBannerText}>
            Płatność w obcej walucie: {money(editingExpense.originalAmount ?? 0)} {editingExpense.originalCurrency} —
            wpisz kwotę w PLN poniżej, żeby zapisać.
          </Text>
        </View>
      )}

      {items.length === 0 && (
        <View style={s.section}>
          <PadField label="Kwota" unit="zł" text={amountInput} placeholder="0,00" on={pad.on} selected={pad.fresh} onPress={pad.open} />
        </View>
      )}

      {/* Sklep + data jako pigułka (2026-11-22). */}
      {type === 'expense' && !own ? (
        <View style={s.section}>
          <View style={s.storeRow}>
            <TextInput
              ref={nameRef}
              value={storeName}
              onChangeText={setStoreName}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => (Platform.OS === 'web' && canSave ? handleSave() : toAmount())}
              placeholder="Sklep — np. Lidl, Orlen…"
              placeholderTextColor={colors.text.muted}
              style={[s.textInput, s.storeInput]}
            />
            <TouchableOpacity style={s.datePill} onPress={openDatePicker} activeOpacity={0.7} accessibilityLabel={`Data: ${fmtDateBadge(date)} — zmień`}>
              <CalendarDays size={14} color={colors.text.secondary} />
              <Text style={s.datePillLabel}>{fmtDatePill(date)}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        // Przychód / przelew własny (2026-12-18, user: „nie mogę dodać tytułu, czemu takie ubogie”): tytuł jak sklep.
        <View style={s.section}>
          <View style={s.storeRow}>
            <TextInput
              ref={nameRef}
              value={storeName}
              onChangeText={setStoreName}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => (Platform.OS === 'web' && canSave ? handleSave() : toAmount())}
              placeholder={own ? 'Konto — np. Revolut, oszczędności…' : 'Od kogo / za co'}
              placeholderTextColor={colors.text.muted}
              style={[s.textInput, s.storeInput]}
            />
            <TouchableOpacity style={s.datePill} onPress={openDatePicker} activeOpacity={0.7} accessibilityLabel={`Data: ${fmtDateBadge(date)} — zmień`}>
              <CalendarDays size={14} color={colors.text.secondary} />
              <Text style={s.datePillLabel}>{fmtDatePill(date)}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {date.slice(0, 10) > todayISO() && <Text style={s.futureNote}>Data z przyszłości. Saldo zmieni się od razu po zapisaniu.</Text>}

      {/* Przychód: kategoria od razu na wierzchu (2026-12-18), przy wypłacie — która praca (tagi jak z banku:
          'wypłata' + prefiks pracodawcy, utils/etat.ts payTagsOf → liczy się w Pracy). */}
      {type === 'income' && !own && (
        <View style={s.section}>
          <Text style={s.label}>Za co</Text>
          <View style={s.chips}>
            {INCOME_CATS.map((c) => {
              const on = (incomeCategory ?? incomeGuess) === c.tag;
              return (
                <TouchableOpacity key={c.tag} style={[s.chip, on && { backgroundColor: c.color, borderColor: c.color }, on && !incomeCategory && { opacity: 0.75 }]}
                  onPress={() => { haptic.tap(); setIncomeCategory(incomeCategory === c.tag ? undefined : c.tag); }} activeOpacity={0.7}>
                  <Text style={[s.chipLabel, on && { color: '#111' }]}>{c.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {(incomeCategory ?? incomeGuess) === 'pensja' && employers.length > 0 && (
            <>
              <Text style={[s.label, { marginTop: 12 }]}>Która praca</Text>
              <View style={s.chips}>
                {employers.map((emp) => {
                  const pref = emp.workPrefix?.trim().toLowerCase();
                  const on = !!pref && tags.some((t) => t.toLowerCase() === pref);
                  return (
                    <TouchableOpacity key={emp.id} style={[s.chip, on && s.chipActive]} activeOpacity={0.7} onPress={() => {
                      haptic.tap();
                      const prefs = new Set(employers.map((e) => e.workPrefix?.trim().toLowerCase()).filter(Boolean) as string[]);
                      const rest = tags.filter((t) => !prefs.has(t.toLowerCase()) && t.toLowerCase() !== 'wypłata');
                      setTags(on ? rest : [...rest, ...payTagsOf(emp)]);
                    }}>
                      <Text style={[s.chipLabel, on && s.chipLabelActive]}>{emp.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {employers.some((e) => !e.workPrefix?.trim()) && <Text style={s.payerHint}>Praca bez prefiksu w Edytuj nie połączy się z wypłatą.</Text>}
            </>
          )}
        </View>
      )}

      {/* Pozycje paragonu (2026-11-23, user: "za dużo napisów, chaos"): wklejka i "+ pozycja"
          w nagłówku listy (wklejka wypełnia tę listę), każda pozycja w JEDNEJ linii —
          stuknięcie rozwija pełną edycję (jedna naraz). */}
      {type === 'expense' && !own && (
        <View style={[s.section, items.length === 0 && { marginBottom: 8 }]}>
          {items.length > 0 && <Text style={s.label} numberOfLines={1}>{`${parsedCount > 0 ? 'Paragon' : 'Pozycje'} · ${items.length}`}</Text>}
          <View style={[s.itemsHeader, (items.length > 0 || panel === 'paste' || panel === 'photo' || photo.state.kind !== 'idle') && s.itemsHeaderGap]}>
            {receiptPhotoAvailable && (
              <TouchableOpacity style={[s.addItemBtn, panel === 'photo' && s.addItemBtnOn, photo.state.kind === 'reading' && s.btnDisabled]} onPress={() => togglePanel('photo')} disabled={photo.state.kind === 'reading'} activeOpacity={0.7} accessibilityLabel="Paragon ze zdjęcia">
                <Camera size={14} color={panel === 'photo' ? colors.bg.primary : colors.text.bright} />
                <Text style={[s.addItemLabel, panel === 'photo' && { color: colors.bg.primary }]} numberOfLines={1}>Zdjęcie</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[s.addItemBtn, panel === 'paste' && s.addItemBtnOn]} onPress={() => togglePanel('paste')} activeOpacity={0.7} accessibilityLabel="Wklej paragon">
              <ClipboardPaste size={14} color={panel === 'paste' ? colors.bg.primary : colors.text.bright} />
              <Text style={[s.addItemLabel, panel === 'paste' && { color: colors.bg.primary }]} numberOfLines={1}>{receiptPhotoAvailable ? 'Wklej' : 'Wklej paragon'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.addItemBtn} onPress={addBlankItem} activeOpacity={0.7} accessibilityLabel="Dodaj pozycję">
              <Plus size={14} color={colors.text.bright} />
              <Text style={s.addItemLabel} numberOfLines={1}>Pozycja</Text>
            </TouchableOpacity>
          </View>
          {panel === 'photo' && <PhotoPanel take={takePhoto} />}
          <PhotoStatus state={photo.state} choose={photo.choose} mismatch={mismatch} seen={!!parsed && seenTotal(parsed) > 0} />
          {panel === 'paste' && (
            <View style={s.panel}>
              <TextInput
                value={pasteText}
                onChangeText={onPasteTextChange}
                placeholder="Wklej tekst paragonu ze sklepu / SMS-a / aplikacji banku — rozpozna się sam…"
                placeholderTextColor={colors.text.muted}
                style={s.pasteInput}
                multiline
                autoFocus
                textAlignVertical="top"
              />
              <TouchableOpacity style={[s.parseBtn, !pasteText.trim() && s.btnDisabled]} onPress={() => { haptic.success(); handleParse(); }} disabled={!pasteText.trim()} activeOpacity={0.7}>
                <ClipboardPaste size={14} color={colors.bg.primary} />
                <Text style={s.parseBtnLabel}>Rozpoznaj paragon</Text>
              </TouchableOpacity>
            </View>
          )}
          {items.length > 0 && (
            <View style={s.itemList}>
              {items.map((it, idx) => (
                <ReceiptItemRow
                  key={idx}
                  item={it}
                  open={openItem === idx}
                  onToggle={() => setOpenItem((o) => (o === idx ? null : idx))}
                  onChange={(patch) => updateItem(idx, patch)}
                  onDelete={() => removeItem(idx)}
                  priceMemory={priceMemory}
                  knownNames={knownNames}
                />
              ))}
            </View>
          )}
          {items.length > 0 && (
            <View style={s.savingsRow}>
              {savings.amount > 0
                ? <Text style={s.savingsText}>zniżki −{zl(savings.amount)}</Text>
                : <Text style={s.savingsNone}>bez zniżek</Text>}
              {receiptDisc === null ? (
                <TouchableOpacity onPress={() => { haptic.tap(); setReceiptDisc(''); }} hitSlop={6} accessibilityLabel="Rabat na cały paragon">
                  <Text style={s.savingsBtn}>+ rabat na paragon</Text>
                </TouchableOpacity>
              ) : (
                <TextInput
                  value={receiptDisc}
                  onChangeText={setReceiptDisc}
                  placeholder="zł albo %"
                  placeholderTextColor={colors.text.muted}
                  keyboardType="numbers-and-punctuation"
                  autoFocus
                  style={s.savingsInput}
                  onSubmitEditing={submitReceiptDisc}
                  onBlur={submitReceiptDisc}
                />
              )}
            </View>
          )}
          {items.length > 0 && refTotal > 0 && (
            <View style={s.refRow}>
              <Text style={s.refMain}>{bankRef ? 'Z banku' : 'Kwota'} {zl(refTotal)}</Text>
              <Text style={s.refSub}>
                {Math.abs(includedSum - refTotal) <= 0.01
                  ? '· pozycje się zgadzają'
                  : includedSum < refTotal
                    ? `· wpisano ${zl(includedSum)} · zostało ${zl(round2(refTotal - includedSum))}`
                    : `· pozycje o ${zl(round2(includedSum - refTotal))} więcej`}
              </Text>
            </View>
          )}
          {mismatch && (
            <Text style={s.mismatchText}>
              Na paragonie: {zl(parsedTotal)} — różnica {zl(Math.abs(includedSum - parsedTotal))}, sprawdź pozycje
            </Text>
          )}
          {parsed && (mismatch || !seenTotal(parsed)) && (
            <TouchableOpacity style={s.linesBtn} onPress={() => { haptic.tap(); setLinesOpen(true); }} activeOpacity={0.7}>
              <ListChecks size={14} color={colors.text.bright} />
              <Text style={s.addItemLabel}>Popraw linie</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <ExpenseDetails
        visible={visible}
        autoGroup={autoGroup}
        type={type}
        own={own}
        panel={panel}
        setPanel={setPanel}
        togglePanel={togglePanel}
        fvChoice={fvChoice}
        setFvChoice={setFvChoice}
        foodWhole={foodWhole}
        foodSubcat={foodSubcat}
        setFoodSubcat={setFoodSubcat}
        mealGuess={mealGuess}
        expenseCategory={expenseCategory}
        setExpenseCategory={pickExpenseCategory}
        tags={tags}
        removeTag={removeTag}
        description={description}
        setDescription={setDescription}
        linkPill={linkPill}
        linkSet={type === 'income' ? !!linkTo : refundIds.length > 0}
        linkSelf={{ id: editingExpense?.id, type, date }}
        linkIds={type === 'income' ? (linkTo ? [linkTo] : []) : refundIds}
        toggleLink={toggleLink}
        storeName={storeName}
        payer={payer}
        setPayer={setPayer}
        paymentMethod={paymentMethod}
        setPaymentMethod={setPaymentMethod}
        ruleMatch={ruleMatch}
        ruleSaved={ruleSaved}
        setRuleSaved={setRuleSaved}
        tagInput={tagInput}
        setTagInput={setTagInput}
        addTag={addTag}
        tagSuggestions={tagSuggestions}
        addSuggestedTag={addSuggestedTag}
        warranty={warrantyPill}
      />
    </AppBottomSheet>
    <ReceiptLinesSheet visible={linesOpen} receipt={parsed} onClose={() => setLinesOpen(false)} onApply={applyLines} />
    <WarrantySheet visible={warrantyOpen} editing={watched} picks={warrantyPicks} onClose={() => setWarrantyOpen(false)} />
    <FuelSheet
      vehicle={fuelSheetFor}
      prefill={fuelPrefill}
      onClose={() => setFuelSheetFor(null)}
      onSaved={handleClose}
    />
    </>
  );
}
