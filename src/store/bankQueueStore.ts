import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { ParsedBankTx } from '@/utils/bankNotification';
import { safeStorage } from '@/services/safeStorage';
import { offerUndo } from '@/services/undo';
import { pushMissed, type MissedBankNotif } from '@/utils/bankMissed';
import { pushCaught, type BankTemplate, type CaughtFormat } from '@/utils/bankTemplates';

// Port z sapp (src/store/bankQueueStore.ts), JEDNA adaptacja: sapp pamiętał
// `category: ExpenseCategory` per transakcja — sapp2 ma `tags: string[]` (jak Expense,
// patrz types/finances.ts) zamiast sztywnej kategorii, dokładnie ta sama zmiana co już
// zrobiona w `merchantMemory.ts`. Reszta (kolejka do przeglądu, autopilot, dedup po
// czasie powiadomienia, log historii) bez zmian.
export interface PendingBankTx extends ParsedBankTx {
  id: string;
  tags: string[];                 // aktualne (ew. edytowane przez usera) tagi — tylko wydatki
  suggestedTags: string[];        // co podpowiedziała pamięć sprzedawcy — do wykrycia korekty
  auto?: boolean;                 // zaufany sprzedawca → auto-zatwierdzenie przy następnym otwarciu appki
  isPaycheck?: boolean;           // przychód: oznacz jako wypłatę (tag 'wypłata')
  // KTÓREGO pracodawcy (workStore.ts's Employer.id) dotyczy ta wypłata — bez tego
  // tag 'wypłata' sam nie wystarczał, żeby Praca (utils/paycheck.ts's `isPaycheck`)
  // rozpoznała przychód jako należący do KONKRETNEGO prefiksu (2026-11-09, user:
  // "zaznaczyłem w potwierdzeniach że to wypłata ale nie miałem jak prefiksu... i
  // mi nie łapie"). Domyślnie aktywny pracodawca, zmienialne gdy >1 (bank-review.tsx).
  paycheckEmployerId?: string;
  fvOverride?: 'food' | 'fixed' | 'transfer';  // grupa wybrana na karcie przeglądu; 'transfer' = „Własny”
  expenseCategory?: string;       // wydatek: kategoria (utils/expenseCategory.ts) wybrana na karcie
  sameIncome?: string | null;     // „to samo?” z ręcznym przychodem: id = połącz, null = osobny, brak = nie odpowiedziano
  suggestedFv?: string;           // grupa i kategoria podpowiedziane z pamięci — zmiana = korekta (2026-12-27)
  suggestedCat?: string;
  flagReason?: string;            // ustawione → wstrzymane do potwierdzenia (coś wyglądało nietypowo)
  matchedSource?: 'learned' | 'guess'; // skąd wzięły się tagi — patrz bankIngest.ts
  addedAt: number;
}

// Limit pamięci dedupu powiadomień niżej — ograniczony, żeby nigdy nie rosła w
// nieskończoność (z grubsza rok+ typowego ruchu bankowego; stare wpisy po prostu wypadają).
const SEEN_NOTIFICATIONS_MAX = 500;

// Log przechwytywania (tylko do wglądu w Ustawieniach — nic go nie czyta z powrotem przy
// księgowaniu) — trzyma zdenormalizowaną kopię pól do pokazania, nie referencję do
// `pending`. Capped jak `seenNotifications` niżej — rolling window, nie pełny audyt.
const HISTORY_MAX = 150;

/** Co zatwierdzenie zmieniło poza samym wpisem — „Cofnij” oddaje dokładnie to (2026-12-27). */
export interface BankUndo {
  prev?: { fvOverride: string | null; expenseCategory: string | null; bankAt: string | null; amount?: number; amountTo?: number };
  /** Tagi dopisane do istniejącego wpisu przy łączeniu: cofnięcie zdejmuje tylko je. */
  addTags?: string[];
  /** Powtórka już zapisanej płatności: zatwierdzenie nic nie zmieniło, więc cofnięcie też nie. */
  noop?: boolean;
  sender?: { employerId: string; key: string };
}

export interface BankIngestHistoryEntry {
  id: string;
  at: number;
  store: string;
  storeKey: string; // do "Stwórz szablon z tego" (merchantMemory) i do odrzucenia z poziomu historii
  amount: number;
  currency: string;
  direction: 'in' | 'out';
  tags: string[];
  matchedSource?: 'learned' | 'guess';
  isPaycheck?: boolean;
  paycheckEmployerId?: string;
  auto: boolean;
  flagReason?: string;
  // Dopisywane PO commicie (bank-review.tsx/bankAutoProcess.ts), nie przy enqueue —
  // `tags` tu to tagi w momencie zatwierdzenia (user mógł je poprawić), nie podpowiedź
  // z chwili złapania powiadomienia. `expenseId` + `matched` napędzają "Cofnij"
  // (2026-11-01, user: "mam nadzieję że zrobiłeś w zatwierdzeniu historię żebym mógł
  // cofnąć"): `matched:true` = scalono z już istniejącym wydatkiem (cofnięcie tylko
  // odpina `bankMatched`), `matched:false` = dodano nowy (cofnięcie usuwa go całkiem).
  expenseId?: string;
  matched?: boolean;
  undone?: boolean;
  undo?: BankUndo;
  notifText?: string; // treść powiadomienia, zamaskowana (utils/bankMissed.ts maskNotif) — do wglądu
}

interface BankQueueState {
  pending: PendingBankTx[];
  enabled: boolean;              // główny przełącznik auto-logowania z powiadomień
  atmOwn: boolean;                // wypłata z bankomatu = przelew własny, nie wydatek (2026-12-27)
  setAtmOwn: (v: boolean) => void;
  autoAll: boolean;               // pełny autopilot: loguj każdą płatność kartą BEZ przeglądu
  // `seenNotifications` — trwała (persist), międzysesyjna pamięć kluczy `pkg:postTime`
  // (Android `n.postTime`, ORYGINALNY czas wysłania powiadomienia, stabilny między
  // wielokrotnymi dostawami tego samego eventu) — sprawdzana w `ingestBankNotification`
  // PRZED parsowaniem, więc dokładnie ten sam event nigdy nie trafi do kolejki drugi raz,
  // niezależnie ile dni minęło. Potrzebne, bo natywny `NotificationListenerService` ma
  // DRUGĄ ścieżkę dostawy — `onListenerConnected` (system re-bind, np. po zabiciu usługi
  // przez OEM battery-saver) zamiata WSZYSTKIE wciąż widoczne powiadomienia w zasobniku.
  seenNotifications: string[];
  history: BankIngestHistoryEntry[];
  setEnabled: (v: boolean) => void;
  setAutoAll: (v: boolean) => void;
  wasNotificationSeen: (key: string) => boolean;
  markNotificationSeen: (key: string) => void;
  enqueue: (tx: Omit<PendingBankTx, 'id' | 'addedAt'>) => boolean; // false = duplikat
  update: (id: string, patch: Partial<PendingBankTx>) => void;
  remove: (id: string) => void;
  clear: () => void;
  clearHistory: () => void;
  // Niezłapane powiadomienia z kwotą (utils/bankMissed.ts) — do wysłania autorowi, max 20, tylko lokalnie.
  missed: MissedBankNotif[];
  addMissed: (title: string, text: string, pkg: string | null, at?: number) => void;
  clearMissed: () => void;
  removeMissed: (at: string) => void;
  // Wzory uczone przez usera (utils/bankTemplates.ts) — synchronizowane (cloudSync 'sync_bank_templates').
  templates: BankTemplate[];
  // Formaty rozpoznane wbudowanym parserem (utils/bankTemplates.ts CaughtFormat) — podgląd i punkt wyjścia do
  // własnego wzoru, max 30, tylko lokalnie.
  caught: CaughtFormat[];
  noteCaught: (f: Omit<CaughtFormat, 'count' | 'firstAt' | 'lastAt'>) => void;
  saveTemplate: (t: BankTemplate) => void;
  removeTemplate: (id: string) => void;
  updateHistoryEntry: (id: string, patch: Partial<BankIngestHistoryEntry>) => void;
}

export const useBankQueue = create<BankQueueState>()(
  persist(
    (set, get) => ({
      pending: [],
      enabled: false,
      autoAll: false,
      atmOwn: true,
      setAtmOwn: (atmOwn) => set({ atmOwn }),
      seenNotifications: [],
      history: [],
      missed: [],
      addMissed: (title, text, pkg, at) => set((s) => ({ missed: pushMissed(s.missed ?? [], title, text, pkg, at ? new Date(at).toISOString() : undefined) })),
      clearMissed: () => set({ missed: [] }),
      removeMissed: (at) => set((s) => ({ missed: (s.missed ?? []).filter((m) => m.at !== at) })),
      templates: [],
      caught: [],
      noteCaught: (f) => set((s) => ({ caught: pushCaught(s.caught ?? [], f) })),
      saveTemplate: (t) => set((s) => ({ templates: [t, ...(s.templates ?? []).filter((x) => x.id !== t.id)] })),
      removeTemplate: (id) => set((s) => ({ templates: (s.templates ?? []).filter((x) => x.id !== id) })),
      setEnabled: (v) => set({ enabled: v }),
      wasNotificationSeen: (key) => get().seenNotifications.includes(key),
      markNotificationSeen: (key) => set((s) => ({
        seenNotifications: s.seenNotifications.includes(key)
          ? s.seenNotifications
          : [...s.seenNotifications, key].slice(-SEEN_NOTIFICATIONS_MAX),
      })),
      // Włączenie pełnego autopilota przełącza cały backlog na `auto` — też przychody.
      // Coś wyraźnie oflagowane (flagReason) zostaje ręczne — to "zapytaj, gdy wygląda nietypowo".
      setAutoAll: (v) => set((s) => ({
        autoAll: v,
        pending: v ? s.pending.map((p) => (p.flagReason ? p : { ...p, auto: true })) : s.pending,
      })),
      enqueue: (tx) => {
        // dedup: ta sama kwota + w ciągu 3 min + ten sam sklep już w kolejce
        const dup = get().pending.some((p) =>
          Math.abs(p.amount - tx.amount) < 0.011
          && p.storeKey === tx.storeKey
          && p.currency === tx.currency && p.direction === tx.direction
          // ta sama appka, dwie różne sekundy w treści = dwa bilety, nie powtórka (2026-12-27)
          && !(p.exact && tx.exact && p.pkg === tx.pkg && p.dateISO !== tx.dateISO)
          && Math.abs(new Date(p.dateISO).getTime() - new Date(tx.dateISO).getTime()) < 3 * 60000);
        if (dup) return false;
        const id = `bnk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const at = Date.now();
        set((s) => ({
          pending: [{ ...tx, id, addedAt: at }, ...s.pending],
          history: [
            {
              id, at, store: tx.store, storeKey: tx.storeKey, amount: tx.amount, currency: tx.currency,
              direction: tx.direction, tags: tx.tags, matchedSource: tx.matchedSource,
              isPaycheck: tx.isPaycheck, auto: !!tx.auto, flagReason: tx.flagReason,
              ...(tx.notifText ? { notifText: tx.notifText } : {}),
            },
            ...s.history,
          ].filter((h, i) => i < HISTORY_MAX || s.pending.some((p) => p.id === h.id)),
        }));
        return true;
      },
      update: (id, patch) => set((s) => ({ pending: s.pending.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
      remove: (id) => set((s) => ({ pending: s.pending.filter((p) => p.id !== id) })),
      clear: () => set({ pending: [] }),
      clearHistory: () => {
        // Wiersz płatności, która jeszcze czeka, zostaje: bez niego „Cofnij” po zatwierdzeniu nie znajdzie wydatku (2027-01-02).
        const waits = (h: { id: string }) => get().pending.some((p) => p.id === h.id);
        const old = get().history.filter((h) => !waits(h));
        if (!old.length) return;
        set((s) => ({ history: s.history.filter(waits) }));
        offerUndo('Wyczyszczono historię', () => set((s) => ({ history: [...s.history, ...old.filter((h) => !s.history.some((x) => x.id === h.id))] })));
      },
      updateHistoryEntry: (id, patch) => set((s) => ({
        history: s.history.map((h) => (h.id === id ? { ...h, ...patch } : h)),
      })),
    }),
    { name: 'bank-queue-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);
