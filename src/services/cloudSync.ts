import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection, doc, onSnapshot, writeBatch, setDoc, query, where, serverTimestamp, Timestamp, enableNetwork, disableNetwork,
  type Unsubscribe,
} from 'firebase/firestore';
import { create } from 'zustand';
import { db } from '@/firebase';
import { useCalendarStore } from '@/store/calendarStore';
import { useMoodStore } from '@/store/moodStore';
import { cleanMoodEntries } from '@/utils/moodClean';
import { useExpensesStore } from '@/store/expensesStore';
import { useSubscriptionsStore } from '@/store/subscriptionsStore';
import { useReplacementsStore } from '@/store/replacementsStore';
import { useVehiclesStore, cleanVehicles } from '@/store/vehiclesStore';
import { usePeopleStore } from '@/store/peopleStore';
import { useCountdownStore } from '@/store/countdownStore';
import { useModulesStore } from '@/store/modulesStore';
import { useDashboardLayoutStore } from '@/store/dashboardLayoutStore';
import { useTagPrefsStore } from '@/store/tagPrefsStore';
import { DEFAULT_ORDER, DEFAULT_HIDDEN } from '@/utils/dashboardLayout';
import { useWorkStore } from '@/store/workStore';
import { useHealthStore } from '@/store/healthStore';
import { useDeviceBatteryStore } from '@/store/deviceBatteryStore';
import { useScreenTimeStore } from '@/store/screenTimeStore';
import { useBankQueue } from '@/store/bankQueueStore';
import { useGoodThingsStore } from '@/store/goodThingsStore';
import { useWellbeingStore, cleanKinds } from '@/store/wellbeingStore';
import { cleanWellDays, cleanPains } from '@/utils/wellbeing';
import { useAppCategoryStore } from '@/store/appCategoryStore';
import { useFactsStore } from '@/store/factsStore';
import { useCollectionStore } from '@/store/collectionStore';
import { useProfileStore, cleanProfile } from '@/store/profileStore';
import { useProductMemoryStore } from '@/store/productMemoryStore';
import { todayISO } from '@/utils/date';
import { useBalanceStore } from '@/store/balanceStore';
import { useBudgetsStore } from '@/store/budgetsStore';
import { useCategoryRulesStore } from '@/store/categoryRulesStore';
import { useThresholdsStore } from '@/store/thresholdsStore';
import { useNotesStore } from '@/store/notesStore';
import { useCategoriesStore } from '@/store/categoriesStore';
import { getBalanceOffset } from '@/utils/balance';
import { gcalMirror } from '@/utils/gcalMirror';
import { isWorkEvent } from '@/utils/workEvents';
import { Platform } from 'react-native';
import {
  planInitialMerge, applyRemote, diffByHash, itemHash, planDocMerge, stripMeta,
  type SyncItem, type RemoteDoc,
} from '@/utils/syncMerge';

// Synchronizacja między urządzeniami (2026-11-13, user: "flow pomiędzy telefonem,
// komputerem... synchronizacja danych, wydatków i w ogóle, żeby był podgląd").
//
// Local-first: ekrany czytają WYŁĄCZNIE lokalne store'y (zero czekania na sieć).
// Ten moduł w tle, per kolekcja (users/{uid}/sync_<nazwa>, dokument = element):
//   • PRZYROSTOWO — lokalnie (AsyncStorage `sync-col-v2:<nazwa>`) trzymamy skrót
//     każdego elementu zgodnego z chmurą + czas serwera ostatniej widzianej zmiany
//     (`_s`). Start: wyślij lokalne różnice (też zrobione offline) i pobierz TYLKO
//     dokumenty zmienione później — przy tysiącach wydatków pełne pobieranie przy
//     każdym starcie zjadłoby darmowy limit odczytów Firestore.
//   • Pierwszy raz na urządzeniu (brak stanu) — pełne scalenie
//     (utils/syncMerge.ts's planInitialMerge, wygrywa nowsza zmiana).
//   • Zmiany lokalne (zustand subscribe) → porównanie skrótów po 300 ms → paczka.
//   • Zmiany z chmury na żywo (onSnapshot), bez echa własnych zapisów.
// Usunięcia = znacznik `_deleted` (inne urządzenie go zobaczy).
// Pojedyncze dokumenty (users/{uid}/sync_docs/<nazwa>): podsumowanie zdrowia z
// zegarka (podgląd snu/kroków na komputerze) i drobne ustawienia (saldo itd.).

export type SyncState = 'off' | 'connecting' | 'ok' | 'error';
// Szczegóły dla Ustawień → Synchronizacja (2026-12-16): kiedy ostatnio wysłano / odebrano zmianę i ile czeka.
// `pushAt`/`pullAt` trzymane w AsyncStorage (SYNC_TIMES_KEY), żeby po restarcie nie było „nigdy”.
export const useSyncStatus = create<{
  state: SyncState; lastAt: number | null; error: string | null;
  pushAt: number | null; pullAt: number | null; pending: Record<string, number>; busy: boolean;
}>(() => ({
  state: 'off', lastAt: null, error: null, pushAt: null, pullAt: null, pending: {}, busy: false,
}));
const SYNC_TIMES_KEY = 'sync-times-v1';
AsyncStorage.getItem(SYNC_TIMES_KEY).then((raw) => {
  if (!raw) return;
  const t = JSON.parse(raw);
  const st = useSyncStatus.getState();
  useSyncStatus.setState({ pushAt: st.pushAt ?? t.pushAt ?? null, pullAt: st.pullAt ?? t.pullAt ?? null });
}).catch(() => {});
let timesTimer: ReturnType<typeof setTimeout> | null = null;
function markSync(kind: 'push' | 'pull') {
  const now = Date.now();
  useSyncStatus.setState(kind === 'push' ? { pushAt: now } : { pullAt: now });
  if (timesTimer) return;
  timesTimer = setTimeout(() => {
    timesTimer = null;
    const { pushAt, pullAt } = useSyncStatus.getState();
    AsyncStorage.setItem(SYNC_TIMES_KEY, JSON.stringify({ pushAt, pullAt })).catch(() => {});
  }, 1000);
}
function markPending(name: string, n: number) {
  const cur = useSyncStatus.getState().pending;
  if ((cur[name] ?? 0) === n) return;
  useSyncStatus.setState({ pending: { ...cur, [name]: n } });
}

type AnyStore = {
  getState: () => any;
  setState: (p: any) => void;
  subscribe: (cb: (s: any, p: any) => void) => () => void;
  persist: { hasHydrated: () => boolean; onFinishHydration: (cb: () => void) => () => void };
};

interface Binding<T extends SyncItem> {
  name: string;
  store: AnyStore;
  get: () => T[];
  set: (items: T[]) => void;
  subscribe: (cb: () => void) => () => void;
}

function listBinding<T extends SyncItem>(name: string, store: AnyStore, key: string, clean?: (items: T[]) => T[]): Binding<T> {
  return {
    name, store,
    get: () => store.getState()[key] ?? [],
    set: (items) => store.setState({ [key]: clean ? clean(items) : items }),
    subscribe: (cb) => store.subscribe((s, p) => { if (s[key] !== p[key]) cb(); }),
  };
}

const S = (s: unknown) => s as AnyStore;
const bindings: Binding<any>[] = [
  listBinding('sync_tasks', S(useCalendarStore), 'tasks'),
  listBinding('sync_events', S(useCalendarStore), 'events'),
  // Humor z komputera też przez porządek wpisów (utils/moodClean.ts, 2026-11-25).
  listBinding('sync_mood', S(useMoodStore), 'entries', (xs) => cleanMoodEntries(xs as never) as never),
  listBinding('sync_expenses', S(useExpensesStore), 'expenses'),
  listBinding('sync_subscriptions', S(useSubscriptionsStore), 'subscriptions'),
  listBinding('sync_replacements', S(useReplacementsStore), 'items'),
  // Bez zdublowanych wpisów serwisu (store/vehiclesStore.ts cleanVehicles, 2026-11-29).
  listBinding('sync_vehicles', S(useVehiclesStore), 'vehicles', (xs) => cleanVehicles(xs as never) as never),
  listBinding('sync_employers', S(useWorkStore), 'employers'),
  listBinding('sync_budgets', S(useBudgetsStore), 'budgets'),
  listBinding('sync_notes', S(useNotesStore), 'notes'),
  listBinding('sync_note_folders', S(useNotesStore), 'folders'),
  listBinding('sync_rules', S(useCategoryRulesStore), 'rules'),
  listBinding('sync_good', S(useGoodThingsStore), 'items'), // jedna dobra rzecz z dnia (2026-11-22)
  // Samopoczucie (2026-12-21): dni (sen, samopoczucie, objawy) i epizody bólu.
  listBinding('sync_wellbeing', S(useWellbeingStore), 'days', (xs) => cleanWellDays(xs as never) as never),
  listBinding('sync_pains', S(useWellbeingStore), 'pains', (xs) => cleanPains(xs as never) as never),
  listBinding('sync_bank_templates', S(useBankQueue), 'templates'), // wzory powiadomień banku uczone przez usera (2026-12-13)
];

// Pojedyncze dokumenty: get → obiekt, set ← obiekt z chmury.
interface DocBinding {
  name: string;
  stores: AnyStore[];
  get: () => Record<string, unknown>;
  set: (v: Record<string, any>) => void;
  isEmpty: (v: Record<string, any>) => boolean; // pusty nigdy nie nadpisuje pełnego
  stamp: () => number;                            // kiedy dane powstały (ms), 0 = nie wiadomo
  readOnly?: () => boolean;                       // to urządzenie tylko czyta (nigdy nie wysyła)
  keepWhenEmpty?: boolean;                        // pusty lokalnie (np. brak sieci/tokenu) nie czyści chmury
  // `set` SCALA (sumuje historię) — przy starcie najpierw dociągnij chmurę, potem wyślij sumę
  // (2026-11-22: telefon po reinstalacji nie nadpisze już dłuższej historii w chmurze).
  mergeFirst?: boolean;
}
const docBindings: DocBinding[] = [
  {
    // Telefon (Health Connect) pisze, komputer czyta — podgląd snu i kroków.
    name: 'health',
    stores: [S(useHealthStore)],
    get: () => { const h = useHealthStore.getState(); return { today: h.today, history: h.history, manualWeights: h.manualWeights }; },
    // Brak pola = nadawca go nie zna (starsza wersja) → zostaw lokalne, nie zeruj (2026-12-19, audyt kompatybilności).
    set: (v) => useHealthStore.setState({
      ...('today' in v ? { today: v.today ?? null } : {}),
      ...(v.history && typeof v.history === 'object' ? { history: v.history } : {}),
      ...(Array.isArray(v.manualWeights) ? { manualWeights: v.manualWeights } : {}),
      lastSyncedAt: typeof v._t === 'number' ? new Date(v._t).toISOString() : null,
    }),
    isEmpty: (v) => !v.today && Object.keys(v.history ?? {}).length === 0 && !(v.manualWeights ?? []).length,
    stamp: () => Date.parse(useHealthStore.getState().lastSyncedAt ?? '') || 0,
  },
  {
    name: 'prefs',
    stores: [S(useBalanceStore), S(useSubscriptionsStore), S(useWorkStore), S(useCategoriesStore), S(useThresholdsStore), S(useNotesStore), S(useProfileStore), S(useAppCategoryStore), S(usePeopleStore), S(useCountdownStore), S(useWellbeingStore)],
    get: () => ({
      balanceOffset: useBalanceStore.getState().offset ?? 0,
      dismissedBills: useSubscriptionsStore.getState().dismissedBills,
      activeEmployerId: useWorkStore.getState().activeEmployerId,
      categories: useCategoriesStore.getState().prefs,
      thresholds: useThresholdsStore.getState().t,
      notePalette: useNotesStore.getState().palette,
      profile: cleanProfile(useProfileStore.getState()),
      appCats: { cats: useAppCategoryStore.getState().cats, fun: useAppCategoryStore.getState().fun }, // 2026-11-22
      countdownId: useCountdownStore.getState().selectedEventId, // kafel Odliczanie (2026-12-19)
      people: usePeopleStore.getState().people, // kto płacił — osoby dodane przez usera (2026-11-29)
      painKinds: useWellbeingStore.getState().customKinds, // własne rodzaje bólu (2026-12-21)
    }),
    set: (v) => {
      if (typeof v.balanceOffset === 'number') useBalanceStore.setState({ offset: v.balanceOffset });
      if (Array.isArray(v.dismissedBills)) useSubscriptionsStore.setState({ dismissedBills: v.dismissedBills });
      if ('activeEmployerId' in v) useWorkStore.setState({ activeEmployerId: v.activeEmployerId ?? null });
      if ('countdownId' in v) useCountdownStore.setState({ selectedEventId: typeof v.countdownId === 'string' ? v.countdownId : null });
      if (v.thresholds && typeof v.thresholds === 'object') useThresholdsStore.getState().set(v.thresholds);
      // Tylko pola, które nadawca zna — starsza wersja bez np. celu kroków nie kasuje go tutaj.
      if (v.profile && typeof v.profile === 'object') {
        const clean = cleanProfile(v.profile) as unknown as Record<string, unknown>;
        useProfileStore.setState(Object.fromEntries(Object.keys(clean).filter((k) => k in v.profile).map((k) => [k, clean[k]])));
      }
      if (v.appCats && typeof v.appCats === 'object') useAppCategoryStore.setState({ cats: v.appCats.cats ?? {}, fun: v.appCats.fun ?? {} });
      if (Array.isArray(v.people)) {
        const remote = v.people.filter((p: any) => p && typeof p.id === 'string' && typeof p.name === 'string');
        // Chmura sprzed przeniesienia „Olesi” do osób (2026-12-11) nie zna 'partner' — nie gub jej, póki wydatki jej używają.
        const local = usePeopleStore.getState().people.find((p) => p.id === 'partner');
        const used = local && !remote.some((p: any) => p.id === 'partner') && useExpensesStore.getState().expenses.some((e) => e.payer === 'partner');
        usePeopleStore.setState({ people: used ? [local!, ...remote] : remote });
      }
      if (Array.isArray(v.painKinds)) useWellbeingStore.setState({ customKinds: cleanKinds(v.painKinds) });
      if (Array.isArray(v.notePalette)) useNotesStore.setState({ palette: v.notePalette.filter((c: unknown) => typeof c === 'string') });
      if (v.categories && typeof v.categories === 'object') {
        // `added.fixed` (własne kategorie Stałych) — dotąd gubione przy odbiorze.
        const fixed = Array.isArray(v.categories.added?.fixed) ? v.categories.added.fixed : useCategoriesStore.getState().prefs.added.fixed;
        useCategoriesStore.getState().setPrefs({ added: { food: v.categories.added?.food ?? [], var: v.categories.added?.var ?? [], ...(fixed ? { fixed } : {}) }, overrides: v.categories.overrides ?? {} });
      }
    },
    isEmpty: (v) => !v.balanceOffset && !(v.dismissedBills ?? []).length && v.activeEmployerId == null
      && !Object.keys(v.categories?.overrides ?? {}).length && !(v.categories?.added?.food ?? []).length && !(v.categories?.added?.var ?? []).length
      && !(v.notePalette ?? []).length && !v.profile?.name && !v.profile?.birthDate
      && !Object.keys(v.appCats?.cats ?? {}).length && !Object.keys(v.appCats?.fun ?? {}).length && !(v.people ?? []).length && !v.countdownId && !(v.painKinds ?? []).length,
    stamp: () => 0,
  },
  {
    // Wygląd wspólny dla telefonu i komputera (2026-12-19, przegląd synchronizacji — patrz utils/syncScope.ts):
    // włączone moduły (bez trybu deweloperskiego), układ Dashboardu, wyróżnione tagi i tryb świąt.
    name: 'ui',
    stores: [S(useModulesStore), S(useDashboardLayoutStore), S(useTagPrefsStore)],
    get: () => ({
      modules: useModulesStore.getState().on,
      dashOrder: useDashboardLayoutStore.getState().order,
      dashHidden: useDashboardLayoutStore.getState().hidden,
      highlightTags: useTagPrefsStore.getState().highlight,
      holidays: useTagPrefsStore.getState().holidays,
    }),
    set: (v) => {
      if (v.modules && typeof v.modules === 'object') useModulesStore.getState().setAll(v.modules);
      if (Array.isArray(v.dashOrder) && Array.isArray(v.dashHidden)) useDashboardLayoutStore.setState({ order: v.dashOrder, hidden: v.dashHidden });
      if (Array.isArray(v.highlightTags)) useTagPrefsStore.setState({ highlight: v.highlightTags.filter((t: unknown) => typeof t === 'string'), seeded: true });
      if (v.holidays === 'off' || v.holidays === 'free' || v.holidays === 'all') useTagPrefsStore.setState({ holidays: v.holidays });
    },
    isEmpty: (v) => Object.values(v.modules ?? {}).every((x) => x !== false)
      && JSON.stringify(v.dashOrder ?? DEFAULT_ORDER) === JSON.stringify(DEFAULT_ORDER)
      && JSON.stringify(v.dashHidden ?? DEFAULT_HIDDEN) === JSON.stringify(DEFAULT_HIDDEN)
      && !(v.highlightTags ?? []).length && (v.holidays ?? 'free') === 'free',
    stamp: () => 0,
  },
  {
    // Pamięć produktów (2026-12-06, user: poprawki paragonów na komputerze nie docierały do telefonu):
    // aliasy nazw, kategorie jedzenia/nie-jedzenia, ceny, wagi. Piszą oba urządzenia; `merge` sumuje
    // mapy (konflikt klucza → wygrywa chmura, czyli nowszy zapis z drugiego urządzenia).
    name: 'productMemory',
    stores: [S(useProductMemoryStore)],
    get: () => { const m = useProductMemoryStore.getState(); return { aliases: m.aliases, foodSubcat: m.foodSubcat, nonFood: m.nonFood, price: m.price, weight: m.weight }; },
    set: (v) => useProductMemoryStore.getState().merge(v),
    isEmpty: (v) => !Object.keys(v.aliases ?? {}).length && !Object.keys(v.foodSubcat ?? {}).length && !Object.keys(v.nonFood ?? {}).length
      && !Object.keys(v.price ?? {}).length && !Object.keys(v.weight ?? {}).length,
    stamp: () => useProductMemoryStore.getState().t,
    mergeFirst: true,
  },
  {
    // Kalendarz Google (2026-11-14): telefon pobiera natywnym logowaniem i wysyła
    // okno wydarzeń (utils/gcalMirror.ts), komputer tylko czyta — tam nie ma tokenu.
    name: 'gcal',
    stores: [S(useCalendarStore), S(useWorkStore)],
    // + starsze zmiany pracy (stawka/średnie na komputerze jak na telefonie, utils/gcalMirror.ts)
    get: () => {
      const emps = useWorkStore.getState().employers;
      return { events: gcalMirror(useCalendarStore.getState().gcalEvents, new Date(), emps.length ? (e) => emps.some((emp) => isWorkEvent(e, emp)) : undefined) };
    },
    set: (v) => { if (Platform.OS === 'web' && Array.isArray(v.events)) useCalendarStore.getState().setGcalEvents(v.events); },
    isEmpty: (v) => !(v.events ?? []).length,
    stamp: () => 0,
    readOnly: () => Platform.OS === 'web',
    keepWhenEmpty: true,
  },
  {
    // Kolekcja (2026-11-17): dziennik kroków/snu, ręczne i potwierdzone rekordy, widziane
    // karty miesięcy. Piszą oba urządzenia; `merge` sumuje dziennik (store/collectionStore.ts).
    name: 'collection',
    stores: [S(useCollectionStore)],
    get: () => { const c = useCollectionStore.getState(); return { healthLog: c.healthLog, manual: c.manual, confirmed: c.confirmed, cardsSeen: c.cardsSeen, yearSeen: c.yearSeen }; },
    set: (v) => useCollectionStore.getState().merge(v),
    isEmpty: (v) => !Object.keys(v.healthLog ?? {}).length && !Object.keys(v.manual ?? {}).length && !Object.keys(v.confirmed ?? {}).length && !v.cardsSeen,
    stamp: () => useCollectionStore.getState().t,
  },
  {
    // Ciekawostki (2026-11-16): ta sama na telefonie i komputerze; piszą oba, `merge`
    // sumuje przeczytane/"znam" (utils/facts.ts mergeFacts), więc nic się nie powtórzy.
    name: 'facts',
    stores: [S(useFactsStore)],
    get: () => { const f = useFactsStore.getState(); return { cur: f.cur, seen: f.seen, known: f.known, off: f.off, round: f.round, t: f.t }; },
    set: (v) => useFactsStore.getState().merge(v, todayISO()),
    isEmpty: (v) => !v.cur && !(v.seen ?? []).length && !(v.known ?? []).length,
    stamp: () => useFactsStore.getState().t,
  },
  {
    // Baterie telefonu i zegarka (2026-11-16): telefon pisze, komputer czyta (kafel Baterie).
    name: 'devices',
    stores: [S(useDeviceBatteryStore)],
    get: () => { const d = useDeviceBatteryStore.getState(); return { phone: d.phone, watch: d.watch, phoneLog: d.phoneLog, watchLog: d.watchLog }; },
    // Scalanie zamiast zastępowania (2026-11-22, user: "na komputerze czasami w ogóle się nie
    // pokazują — ostatnio zaczytane z datą i aktualizowane, żeby nie było pusto").
    set: (v) => useDeviceBatteryStore.getState().mergeRemote(v),
    isEmpty: (v) => !v.phone && !v.watch && !(v.phoneLog ?? []).length && !(v.watchLog ?? []).length,
    mergeFirst: true,
    stamp: () => { const d = useDeviceBatteryStore.getState(); return Math.max(d.phone?.t ?? 0, d.watch?.t ?? 0, d.phoneLog.at(-1)?.t ?? 0, d.watchLog.at(-1)?.t ?? 0); },
    readOnly: () => Platform.OS === 'web',
    keepWhenEmpty: true,
  },
  {
    // Czas z telefonem (2026-11-22): telefon pisze, komputer czyta (kafel na Dashboardzie).
    // Ostatnie 35 dni, bez ikon (te zostają na telefonie).
    name: 'screen',
    stores: [S(useScreenTimeStore)],
    get: () => { const d = useScreenTimeStore.getState().days; const keys = Object.keys(d).sort().slice(-35); return { days: Object.fromEntries(keys.map((k) => [k, d[k]])) }; },
    // Scalanie dni (nowszy odczyt dnia wygrywa) — komputer trzyma też starsze niż 35 dni,
    // telefon po reinstalacji odzyskuje historię z chmury (Android trzyma tylko ~tydzień).
    set: (v) => { if (v.days && typeof v.days === 'object') useScreenTimeStore.getState().mergeRemote(Object.values(v.days) as any, typeof v._t === 'number' ? v._t : 0); },
    isEmpty: (v) => !Object.keys(v.days ?? {}).length,
    mergeFirst: true,
    stamp: () => useScreenTimeStore.getState().t,
    readOnly: () => Platform.OS === 'web',
    keepWhenEmpty: true,
  },
];

// Starsza wersja trzymała lokalne usunięcia offline osobno — używane tylko przy
// pierwszym (pełnym) scaleniu kolekcji, potem zbędne.
const LEGACY_DELETES_KEY = 'sync-deletes-v1';
let legacyDeletes: Record<string, Record<string, number>> = {};

const colKey = (name: string) => `sync-col-v2:${name}`;
const DOCS_KEY = 'sync-docs-v2';
interface ColState { hw: number; hashes: Record<string, string> }

const validId = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && !id.includes('/') && id.length < 700;
const ok = () => useSyncStatus.setState({ state: 'ok', lastAt: Date.now(), error: null });
const fail = (e: unknown) => useSyncStatus.setState({ state: 'error', error: String((e as any)?.message ?? e) });
const serverMs = (data: Record<string, any>): number => {
  const s = data?._s;
  return s && typeof s.toMillis === 'function' ? s.toMillis() : 0;
};

class CollectionSync<T extends SyncItem> {
  private known = new Map<string, string>();     // skrót: wysłane lub w kolejce
  private committed = new Map<string, string>(); // skrót: potwierdzone w chmurze (zapisywane)
  private refs = new Map<string, T>();
  private hw = 0;
  private hasState = false;
  private queue = new Map<string, { item: T | null; hash: string | null }>();
  private ready = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private diffTimer: ReturnType<typeof setTimeout> | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private retry = 0;
  private unsubs: (() => void)[] = [];
  private stopped = false;

  constructor(private b: Binding<T>, private uid: string) {}

  private col() { return collection(db, 'users', this.uid, this.b.name); }

  private async loadState() {
    try {
      const raw = await AsyncStorage.getItem(colKey(this.b.name));
      const st: ColState | null = raw ? JSON.parse(raw) : null;
      // Stan istnieje (znacznik albo skróty) → przyrostowo. Bez znacznika (appka
      // zamknięta przed potwierdzeniem z serwera) pobieramy wszystko z `_s`, ale
      // różnice lokalne i usunięcia dalej liczymy ze skrótów.
      if (st && (st.hw > 0 || Object.keys(st.hashes ?? {}).length > 0)) {
        this.hw = st.hw ?? 0;
        this.hasState = true;
        for (const [id, h] of Object.entries(st.hashes ?? {})) { this.known.set(id, h); this.committed.set(id, h); }
      }
    } catch { /* uszkodzony stan → pełne scalenie */ }
  }

  /** Samo wysłanie lokalnych zmian (bez nasłuchu) — gdy appka chowa się, zanim synchronizacja zdążyła ruszyć. */
  async pushOnly(): Promise<void> {
    await this.loadState();
    if (!this.hasState) return; // pierwsze scalenie wymaga danych z chmury — zrobi je normalny start
    this.ready = true;
    this.stopped = true; // bez ponowień zegarem i z zapisem stanu od razu (instancja jednorazowa)
    if (!this.queueLocalDiff()) return;
    for (let i = 0; i < 10 && this.queue.size; i++) { if (!(await this.flush())) break; }
    this.save();
  }

  async start() {
    await this.loadState();
    if (this.stopped) return;
    const incremental = this.hasState;

    // Zmiany zrobione offline (od ostatniej synchronizacji) — do kolejki od razu,
    // żeby zdalne zmiany ich nie nadpisały.
    if (incremental) this.queueLocalDiff();

    this.unsubs.push(this.b.subscribe(() => {
      if (this.diffTimer) clearTimeout(this.diffTimer);
      this.diffTimer = setTimeout(() => this.onLocalChange(), 300);
    }));

    const q = incremental ? query(this.col(), where('_s', '>', Timestamp.fromMillis(this.hw))) : this.col();
    const unsub: Unsubscribe = onSnapshot(q, (snap) => {
      const changes: RemoteDoc[] = [];
      for (const ch of snap.docChanges()) {
        if (ch.doc.metadata.hasPendingWrites) continue; // echo własnego zapisu w locie
        const data = ch.type === 'removed' ? { _deleted: true } : ch.doc.data();
        this.hw = Math.max(this.hw, serverMs(data));
        changes.push({ id: ch.doc.id, data });
      }
      if (!this.ready) {
        if (incremental) this.applyRemoteChanges(changes);
        else this.initialMerge(snap.docs.map((d) => { const data = d.data(); this.hw = Math.max(this.hw, serverMs(data)); return { id: d.id, data }; }));
        this.ready = true;
        if (this.queue.size) this.schedule(50);
      } else if (changes.length) {
        this.applyRemoteChanges(changes);
      }
      this.saveSoon();
      ok();
    }, fail);
    this.unsubs.push(unsub);
  }

  stop() {
    this.stopped = true;
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    if (this.timer) clearTimeout(this.timer);
    if (this.diffTimer) clearTimeout(this.diffTimer);
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.save(); }
  }

  private queueLocalDiff(): boolean {
    const { upserts, deletes } = diffByHash(this.b.get().filter((x) => validId(x.id)), this.known, this.refs);
    for (const u of upserts) { this.queue.set(u.item.id, { item: u.item, hash: u.hash }); this.known.set(u.item.id, u.hash); }
    for (const id of deletes) { this.queue.set(id, { item: null, hash: null }); this.known.delete(id); this.refs.delete(id); }
    markPending(this.b.name, this.queue.size);
    return upserts.length + deletes.length > 0;
  }

  private initialMerge(remote: RemoteDoc[]) {
    const local = this.b.get().filter((x) => validId(x.id));
    const plan = planInitialMerge(local, remote, legacyDeletes[this.b.name] ?? {});
    const pushIds = new Set(plan.push.map((x) => x.id));
    for (const it of plan.items) {
      const h = itemHash(it);
      this.known.set(it.id, h);
      if (!pushIds.has(it.id)) this.committed.set(it.id, h);
    }
    for (const it of plan.push) this.queue.set(it.id, { item: it, hash: this.known.get(it.id) ?? itemHash(it) });
    for (const id of plan.pushDeletes) this.queue.set(id, { item: null, hash: null });
    markPending(this.b.name, this.queue.size);
    if (legacyDeletes[this.b.name]) { delete legacyDeletes[this.b.name]; AsyncStorage.setItem(LEGACY_DELETES_KEY, JSON.stringify(legacyDeletes)).catch(() => {}); }
    if (plan.changedLocal) this.b.set(plan.items);
  }

  private applyRemoteChanges(changes: RemoteDoc[]) {
    const { items, applied } = applyRemote(this.b.get(), changes, new Set(this.queue.keys()));
    for (const c of changes) {
      // Zgodne z naszym stanem (np. echo potwierdzonego zapisu) → potwierdzone.
      if (this.queue.has(c.id) || c.data._deleted) continue;
      const h = itemHash(stripMeta(c.data, c.id));
      if (this.known.get(c.id) === h) this.committed.set(c.id, h);
    }
    for (const a of applied) {
      if (a.item) { const h = itemHash(a.item); this.known.set(a.id, h); this.committed.set(a.id, h); }
      else { this.known.delete(a.id); this.committed.delete(a.id); this.refs.delete(a.id); }
    }
    if (applied.length) markSync('pull');
    if (applied.length) this.b.set(items); // subscribe → diff pusty (skróty już zgodne)
  }

  private onLocalChange() {
    if (!this.ready) return;
    if (this.queueLocalDiff()) this.schedule(300);
  }

  /** Wyślij od razu to, co czeka (przed zejściem appki w tło — zegary w tle stoją). */
  flushNow(): Promise<unknown> {
    if (this.stopped) return Promise.resolve();
    // Przed pierwszą odpowiedzią chmury (krótko po starcie): w trybie przyrostowym różnice lokalne są już
    // w kolejce — wysyłamy je; pełne scalenie (pierwszy raz na urządzeniu) musi poczekać na dane z chmury.
    if (!this.ready && !this.hasState) return Promise.resolve();
    if (this.diffTimer) { clearTimeout(this.diffTimer); this.diffTimer = null; }
    this.queueLocalDiff();
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    return this.flush().catch(() => {});
  }

  private schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.flush().catch(() => {}); }, ms);
  }

  /** true = paczka poszła (albo nie było czego wysłać). */
  private async flush(): Promise<boolean> {
    if (!this.queue.size) return true;
    const entries = [...this.queue.entries()].slice(0, 400); // limit paczki Firestore: 500
    const batch = writeBatch(db);
    const u = Date.now();
    for (const [id, { item }] of entries) {
      const ref = doc(db, 'users', this.uid, this.b.name, id);
      if (item) { const { id: _omit, ...rest } = item as any; batch.set(ref, { ...rest, _u: u, _s: serverTimestamp() }); }
      else batch.set(ref, { _deleted: true, _u: u, _s: serverTimestamp() });
    }
    try {
      await batch.commit();
      this.retry = 0;
      for (const [id, entry] of entries) {
        if (entry.hash) this.committed.set(id, entry.hash); else this.committed.delete(id);
        if (this.queue.get(id) === entry) this.queue.delete(id); // nowsza wersja dodana w trakcie zostaje
      }
      markSync('push');
      markPending(this.b.name, this.queue.size);
      // Po zatrzymaniu (appka schowana) zapis od razu — zegary w tle stoją, saveSoon by nie ruszył.
      if (this.stopped) this.save(); else this.saveSoon();
      ok();
      if (this.queue.size && !this.stopped) this.schedule(50);
      return true;
    } catch (e) {
      fail(e);
      this.retry = Math.min(this.retry + 1, 6);
      if (!this.stopped) this.schedule(1000 * 2 ** this.retry); // 2 s … ~1 min
      return false;
    }
  }

  private saveSoon() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.save(); }, 1500);
  }

  private save() {
    const st: ColState = { hw: this.hw, hashes: Object.fromEntries(this.committed) };
    AsyncStorage.setItem(colKey(this.b.name), JSON.stringify(st)).catch(() => {});
  }
}

let docHashes: Record<string, string> = {};
const saveDocHashes = () => AsyncStorage.setItem(DOCS_KEY, JSON.stringify(docHashes)).catch(() => {});

class DocSync {
  private unsubs: (() => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ready = false;
  private applying = false;

  constructor(private b: DocBinding, private uid: string) {}

  private ref() { return doc(db, 'users', this.uid, 'sync_docs', this.b.name); }
  private localHash() { return itemHash(this.b.get()); }

  start() {
    for (const st of this.b.stores) {
      this.unsubs.push(st.subscribe(() => {
        if (!this.ready || this.applying) return;
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => { this.push(false).catch(() => {}); }, 1000);
      }));
    }
    this.unsubs.push(onSnapshot(this.ref(), (snap: any) => {
      if (snap.metadata?.hasPendingWrites) return;
      const raw = snap.exists() ? snap.data() : null;
      const data = raw ? remoteDocData(raw) : null;
      const remoteHash = data ? itemHash(data) : null;
      if (!this.ready) {
        this.ready = true;
        const local = this.b.get();
        const plan = planDocMerge(
          { hash: itemHash(local), empty: this.b.isEmpty(local), stamp: this.b.stamp() },
          docHashes[this.b.name] ?? null,
          data ? { hash: remoteHash!, empty: this.b.isEmpty(data), stamp: typeof raw?._t === 'number' ? raw._t : 0 } : null,
        );
        if (this.b.mergeFirst && data && plan === 'push' && !this.b.isEmpty(data)) {
          // obie strony mają dane: najpierw suma (set scala), potem wyślij sumę
          this.apply(data, remoteHash!, raw ?? undefined);
          this.push(true).catch(() => {});
        } else if (plan === 'pull' && data) this.apply(data, remoteHash!, raw ?? undefined);
        else if (plan === 'push') this.push(true).catch(() => {});
        else if (plan === 'none' && remoteHash) { docHashes[this.b.name] = remoteHash; saveDocHashes(); }
        return;
      }
      if (data && remoteHash !== docHashes[this.b.name] && remoteHash !== this.localHash()) this.apply(data, remoteHash!, raw ?? undefined);
    }, fail));
  }

  private apply(data: Record<string, any>, hash: string, raw?: Record<string, any>) {
    this.applying = true;
    try { this.b.set({ ...data, _t: raw?._t }); } finally { this.applying = false; }
    markSync('pull');
    docHashes[this.b.name] = hash;
    saveDocHashes();
  }

  flushNow(): Promise<unknown> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; return this.push(false).catch(() => {}); }
    return Promise.resolve();
  }

  /** Wysłanie lokalnej zmiany bez nasłuchu (appka schowana przed startem synchronizacji). */
  pushOnly(): Promise<unknown> {
    if (docHashes[this.b.name] == null) return Promise.resolve(); // nigdy nie zgrane — najpierw normalny start
    return this.push(false).catch(() => {});
  }

  private async push(force: boolean) {
    if (this.b.readOnly?.()) return;
    const h = this.localHash();
    if (!force && h === docHashes[this.b.name]) return;
    const local = this.b.get();
    // Urządzenie, które nigdy nie było zgodne z chmurą, nie wysyła pustego dokumentu.
    if (this.b.isEmpty(local) && (docHashes[this.b.name] == null || this.b.keepWhenEmpty)) return;
    try {
      await setDoc(this.ref(), { ...local, _t: this.b.stamp() || Date.now(), _u: Date.now(), _s: serverTimestamp() });
      docHashes[this.b.name] = h;
      saveDocHashes();
      markSync('push');
      ok();
    } catch (e) { fail(e); }
  }

  stop() {
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    if (this.timer) clearTimeout(this.timer);
  }
}

// Treść dokumentu bez pól technicznych (porównywalna z lokalnym `get()`).
function remoteDocData(raw: Record<string, any>): Record<string, any> {
  const { _u, _s, _t, _deleted, ...rest } = raw;
  return rest;
}

let running: { stop: () => void; flushNow: () => Promise<unknown> }[] = [];
let generation = 0;

// Czekamy na wczytanie lokalnych store'ów z AsyncStorage — scalenie na pustym
// (jeszcze niewczytanym) stanie zakończyłoby się nadpisaniem chmury starymi danymi.
function hydrated(store: AnyStore): Promise<void> {
  if (store.persist.hasHydrated()) return Promise.resolve();
  return new Promise((res) => { const u = store.persist.onFinishHydration(() => { u(); res(); }); });
}

/** Nazwy kolekcji synchronizacji pod users/{uid} — do usuwania konta (services/accountDelete.ts). */
export function syncCollectionNames(): string[] {
  return [...bindings.map((b) => b.name), 'sync_docs'];
}

export async function startCloudSync(uid: string): Promise<void> {
  stopCloudSync();
  await setCloudNetwork(true);
  const gen = ++generation;
  const stores = new Set<AnyStore>([...bindings.map((b) => b.store), ...docBindings.flatMap((d) => d.stores)]);
  await Promise.all([...stores].map(hydrated));
  // Saldo: przeniesienie ze starego klucza musi się skończyć PRZED porównaniem.
  if (useBalanceStore.getState().offset == null) useBalanceStore.setState({ offset: await getBalanceOffset() });
  try { legacyDeletes = JSON.parse((await AsyncStorage.getItem(LEGACY_DELETES_KEY)) ?? '{}') ?? {}; } catch { legacyDeletes = {}; }
  try { docHashes = JSON.parse((await AsyncStorage.getItem(DOCS_KEY)) ?? '{}') ?? {}; } catch { docHashes = {}; }
  if (gen !== generation) return; // w międzyczasie wylogowanie / ponowny start
  useSyncStatus.setState({ state: 'connecting', error: null });
  const cols = bindings.map((b) => new CollectionSync(b, uid));
  const docs = docBindings.map((d) => new DocSync(d, uid));
  running = [...cols, ...docs];
  cols.forEach((c) => { c.start().catch(fail); });
  docs.forEach((d) => d.start());
}

// Sieć Firestore (2026-12-11, bateria: „Sapp 9 h w tle, 1 h 55 min CPU, 126 tys. pakietów”). Long polling
// (`experimentalForceLongPolling`) odpytuje serwer w kółko, a samo odpięcie nasłuchu nie zamyka strumieni —
// a zegary JS w tle stoją, więc nic „po minucie” się nie wykona. Dlatego przy schowaniu appki: wyślij czekające
// zmiany i od razu wyłącz sieć Firestore; przy powrocie włącz (czekające zapisy pójdą same).
let netOn = true;
export async function setCloudNetwork(on: boolean): Promise<void> {
  if (on === netOn) return;
  netOn = on;
  try { await (on ? enableNetwork(db) : disableNetwork(db)); } catch { /* */ }
}

// Ile najwyżej czekać na wysłanie zmian przed wyłączeniem sieci. W tle na Androidzie zegar może nie ruszyć —
// wtedy sieć wyłączy się dopiero po potwierdzeniu zapisu (zwykle ułamek sekundy), co jest w porządku.
const PAUSE_WAIT_MS = 8000;
const waitAll = (ps: Promise<unknown>[]) => Promise.race([
  Promise.all(ps),
  new Promise((res) => setTimeout(res, PAUSE_WAIT_MS)),
]);

/**
 * Schowanie appki: wypchnij czekające zmiany, zatrzymaj nasłuch, a sieć Firestore wyłącz dopiero PO wysłaniu.
 * (2026-12-15, user: „odznaczam zadania, zmieniam karoserię — w webie tego nie ma”: sieć wyłączała się w tej
 * samej chwili co wysyłka, więc zmiana z ostatnich sekund przed schowaniem czekała do następnego otwarcia.)
 */
export async function pauseCloudSync(): Promise<void> {
  const pending = running.map((r) => r.flushNow());
  stopCloudSync();
  const gen = generation;
  await waitAll(pending);
  if (gen === generation) await setCloudNetwork(false); // w międzyczasie powrót do appki → sieć zostaje
}

/**
 * Appka schowana, zanim synchronizacja zdążyła ruszyć (start odłożony o kilka sekund): wyślij same lokalne
 * zmiany (przyrostowo, wg zapisanych skrótów) i wyłącz sieć.
 */
export async function pushPendingNow(uid: string): Promise<void> {
  if (running.length) return pauseCloudSync();
  const gen = generation;
  await setCloudNetwork(true);
  const stores = new Set<AnyStore>([...bindings.map((b) => b.store), ...docBindings.flatMap((d) => d.stores)]);
  await Promise.all([...stores].map(hydrated));
  try { docHashes = JSON.parse((await AsyncStorage.getItem(DOCS_KEY)) ?? '{}') ?? {}; } catch { docHashes = {}; }
  const jobs = [
    ...bindings.map((b) => new CollectionSync(b, uid).pushOnly().catch(() => {})),
    ...docBindings.map((d) => new DocSync(d, uid).pushOnly()),
  ];
  await waitAll(jobs);
  if (gen === generation && !running.length) await setCloudNetwork(false);
}

export function stopCloudSync(): void {
  generation++;
  running.forEach((r) => r.stop());
  running = [];
  useSyncStatus.setState({ state: 'off' });
}

/**
 * „Synchronizuj teraz” (Ustawienia → Synchronizacja, 2026-12-16): wyślij od razu, co czeka; gdy synchronizacja
 * nie działa (np. błąd, start jeszcze nie ruszył) — uruchom ją od nowa (świeży nasłuch pobierze zmiany z chmury).
 */
export async function syncNow(uid: string): Promise<void> {
  if (useSyncStatus.getState().busy) return;
  useSyncStatus.setState({ busy: true });
  try {
    if (running.length && useSyncStatus.getState().state !== 'error') {
      await waitAll(running.map((r) => r.flushNow()));
    } else {
      await startCloudSync(uid);
    }
  } finally {
    useSyncStatus.setState({ busy: false });
  }
}
