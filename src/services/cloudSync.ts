import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection, doc, getDocs, onSnapshot, writeBatch, runTransaction, query, where, serverTimestamp, Timestamp, enableNetwork, disableNetwork,
  type Unsubscribe, type Transaction,
} from 'firebase/firestore';
import { create } from 'zustand';
import { db } from '@/firebase';
import { useCalendarStore } from '@/store/calendarStore';
import { useMoodStore } from '@/store/moodStore';
import { cleanMoodEntries } from '@/utils/moodClean';
import { useExpensesStore } from '@/store/expensesStore';
import { useSubscriptionsStore } from '@/store/subscriptionsStore';
import { useReplacementsStore } from '@/store/replacementsStore';
import { useWarrantyStore } from '@/store/warrantyStore';
import { useVehiclesStore, cleanVehicles } from '@/store/vehiclesStore';
import { usePeopleStore } from '@/store/peopleStore';
import { useCountdownStore } from '@/store/countdownStore';
import { useModulesStore, withBody } from '@/store/modulesStore';
import { useDashboardLayoutStore } from '@/store/dashboardLayoutStore';
import { useTagPrefsStore } from '@/store/tagPrefsStore';
import { DEFAULT_ORDER, DEFAULT_HIDDEN, cleanPart, defaultPart } from '@/utils/dashboardLayout';
import { useWorkStore } from '@/store/workStore';
import { useHealthStore } from '@/store/healthStore';
import { useDeviceBatteryStore } from '@/store/deviceBatteryStore';
import { useScreenTimeStore, useAppIconsStore } from '@/store/screenTimeStore';
import { iconsToSend, iconsFrom } from '@/utils/appIcons';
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
import { paydayCfg, usePaydayStore } from '@/store/paydayStore';
import { cleanPayday, flatPayday, unflatPayday } from '@/utils/payday';
import { useBudgetsStore } from '@/store/budgetsStore';
import { useCategoryRulesStore } from '@/store/categoryRulesStore';
import { useThresholdsStore } from '@/store/thresholdsStore';
import { useNotesStore } from '@/store/notesStore';
import { useCategoriesStore } from '@/store/categoriesStore';
import { getBalanceOffset } from '@/utils/balance';
import { gcalMirror } from '@/utils/gcalMirror';
import { isLeaveEvent, isWorkEvent } from '@/utils/workEvents';
import { Platform } from 'react-native';
import { safeStorage, storeWritten, brokenKeys, clearBroken, BROKEN_KEY } from '@/services/safeStorage';
import { logError } from '@/services/errorLog';
import { repairList, type ShapeName } from '@/utils/repairEntries';
import {
  planInitialMerge, applyRemote, diffByHash, itemHash, planDocMerge, stripMeta, groupHash, localTime, mergeItem, subBaseOf, mergeFields, mergeDeep, deepHashes, fieldHashes,
  type SyncItem, type RemoteDoc, type SubBase, type FieldMerge,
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
  skipped: Record<string, string>; // element za duży dla chmury: id → nazwa (2026-12-26)
}>(() => ({
  state: 'off', lastAt: null, error: null, pushAt: null, pullAt: null, pending: {}, busy: false, skipped: {},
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
  persist: { hasHydrated: () => boolean; onFinishHydration: (cb: () => void) => () => void; rehydrate: () => Promise<void> | void; getOptions: () => { name?: string } };
};

interface Binding<T extends SyncItem> {
  name: string;
  store: AnyStore;
  get: () => T[];
  set: (items: T[]) => void;
  subscribe: (cb: () => void) => () => void;
  keepUnknown?: boolean; // element odrzucony przez `clean` (z nowszej wersji appki) zostaje w chmurze, nie jest usunięciem
  tidy?: (merged: T, mine: T, theirs: T, base: SubBase | undefined) => T; // poprawka po połączeniu dwóch wersji
  lazyBase?: boolean; // wspólna wersja (baza) trzymana tylko dla elementów czekających na wysłanie: tysiące wydatków to 2 MB skrótów
  sub?: string[]; // listy W ŚRODKU elementu, łączone wpis po wpisie, gdy zmieniły je dwa urządzenia (utils/syncMerge.ts mergeItem)
}

function listBinding<T extends SyncItem>(name: string, store: AnyStore, key: string, clean?: (items: T[]) => T[], sub?: string[], keepUnknown?: boolean): Binding<T> {
  return {
    name, store, sub, keepUnknown,
    get: () => store.getState()[key] ?? [],
    set: (items) => store.setState({ [key]: clean ? clean(items) : items }),
    subscribe: (cb) => store.subscribe((s, p) => { if (s[key] !== p[key]) cb(); }),
  };
}

const S = (s: unknown) => s as AnyStore;
/** Tę samą rzecz wymieniono na obu urządzeniach: nowsza data zostaje, druga idzie do historii (2026-12-27). */
const tidyReplacement = (merged: any, mine: any, theirs: any, base: SubBase | undefined) => {
  const was = base?.['*']?.lastDate;
  const moved = (x: any) => was != null && groupHash(x, 'lastDate') !== was;
  const both = mine.lastDate !== theirs.lastDate && moved(mine) && moved(theirs) && mine.history?.[0] === theirs.history?.[0];
  const [older, newer] = [mine.lastDate, theirs.lastDate].sort();
  const lastDate = both ? newer : merged.lastDate;
  return { ...merged, lastDate, history: [...new Set([...(both ? [older] : []), ...(merged.history ?? [])])].sort().reverse() };
};
// Wystąpienie powtarzalnego utworzone samym odhaczeniem i nietknięte ustępuje temu z chmury, które jest już zrobione (2026-12-31).
const tidyTask = (merged: any, mine: any, theirs: any) => (mine.repeat?.seq > 1 && mine.status === 'pending' && mine.createdAt === mine.updatedAt && theirs.status !== 'pending' ? theirs : merged);
/** Wpis z chmury bez wymaganego pola nie może wywrócić ekranu (utils/repairEntries.ts, 2026-12-31). */
const fix = (n: ShapeName) => (xs: any[]) => repairList(xs, n);
const bindings: Binding<any>[] = [
  { ...listBinding('sync_tasks', S(useCalendarStore), 'tasks', fix('task'), ['*', 'subtasks']), tidy: tidyTask as never },
  listBinding('sync_events', S(useCalendarStore), 'events', fix('event')),
  // Humor z komputera też przez porządek wpisów (utils/moodClean.ts, 2026-11-25).
  listBinding('sync_mood', S(useMoodStore), 'entries', (xs) => cleanMoodEntries(xs as never) as never),
  // Kwota z telefonu, kategoria z komputera: zostaje jedno i drugie (2026-12-31).
  { ...listBinding('sync_expenses', S(useExpensesStore), 'expenses', fix('expense'), ['*']), lazyBase: true },
  listBinding('sync_subscriptions', S(useSubscriptionsStore), 'subscriptions', fix('subscription'), ['*']),
  { ...listBinding('sync_replacements', S(useReplacementsStore), 'items', fix('replacement'), ['*', 'history']), tidy: tidyReplacement as never },
  listBinding('sync_warranties', S(useWarrantyStore), 'items', fix('warranty'), ['*']),
  // Bez zdublowanych wpisów serwisu (store/vehiclesStore.ts cleanVehicles, 2026-11-29).
  listBinding('sync_vehicles', S(useVehiclesStore), 'vehicles', (xs) => cleanVehicles(xs as never) as never, ['*', 'fuelLog', 'maintenance', 'odometerLog', 'partIntervals', 'odoSwaps']),
  listBinding('sync_employers', S(useWorkStore), 'employers', fix('employer'), ['*', 'shiftEdits', 'confirmedMonths', 'deductions']),
  listBinding('sync_budgets', S(useBudgetsStore), 'budgets', fix('budget')),
  listBinding('sync_notes', S(useNotesStore), 'notes', fix('note'), ['*', 'items']),
  listBinding('sync_note_folders', S(useNotesStore), 'folders', fix('folder')),
  listBinding('sync_rules', S(useCategoryRulesStore), 'rules'),
  listBinding('sync_good', S(useGoodThingsStore), 'items', fix('good')), // jedna dobra rzecz z dnia (2026-11-22)
  // Samopoczucie (2026-12-21): dni (sen, samopoczucie, objawy) i epizody bólu.
  listBinding('sync_wellbeing', S(useWellbeingStore), 'days', (xs) => cleanWellDays(xs as never) as never, ['*', 'symptoms']),
  listBinding('sync_pains', S(useWellbeingStore), 'pains', (xs) => cleanPains(xs as never) as never, ['*', 'days'], true),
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
  emptyIsChoice?: boolean;                        // po pierwszym zgraniu pusty = user wrócił do domyślnych
  keepWhenEmpty?: boolean;                        // pusty lokalnie (np. brak sieci/tokenu) nie czyści chmury
  // `set` SCALA (sumuje historię) — przy starcie najpierw dociągnij chmurę, potem wyślij sumę
  // (2026-11-22: telefon po reinstalacji nie nadpisze już dłuższej historii w chmurze).
  mergeFirst?: boolean;
  both?: FieldMerge; // pola do zsumowania, gdy zmieniły je oba urządzenia
  rows?: Record<string, ((x: any) => string) | true | { flat: (v: any) => Record<string, any>; back: (m: Record<string, any>) => any }>; // pola łączone wpis po wpisie: lista po id, mapa (true) albo własny rozkład
  deep?: boolean;    // mapy w środku łączone klucz po kluczu (utils/syncMerge.ts mergeDeep)
}
const unionBy = (a: any, b: any, id: (x: any) => unknown): any[] => {
  const win = Array.isArray(a) ? a : [];
  const have = new Set(win.map(id));
  return [...win, ...(Array.isArray(b) ? b : []).filter((x) => !have.has(id(x)))];
};
const docBindings: DocBinding[] = [
  {
    // Telefon (Health Connect) pisze, komputer czyta — podgląd snu i kroków.
    name: 'health',
    stores: [S(useHealthStore)],
    get: () => { const h = useHealthStore.getState(); return { today: h.today, history: h.history, manualWeights: h.manualWeights, hcWeights: h.hcWeights }; },
    // Brak pola = nadawca go nie zna (starsza wersja) → zostaw lokalne, nie zeruj (2026-12-19, audyt kompatybilności).
    set: (v) => useHealthStore.setState({
      ...('today' in v ? { today: v.today ?? null } : {}),
      ...(v.history && typeof v.history === 'object' ? { history: v.history } : {}),
      ...(Array.isArray(v.manualWeights) ? { manualWeights: v.manualWeights } : {}),
      ...(v.hcWeights && typeof v.hcWeights === 'object' ? { hcWeights: v.hcWeights } : {}),
      lastSyncedAt: typeof v._t === 'number' ? new Date(v._t).toISOString() : null,
    }),
    isEmpty: (v) => !v.today && Object.keys(v.history ?? {}).length === 0 && !(v.manualWeights ?? []).length,
    stamp: () => Date.parse(useHealthStore.getState().lastSyncedAt ?? '') || 0,
    // Waga wpisana na komputerze i na telefonie: obie zostają; dni tak samo (2026-12-26).
    rows: { manualWeights: (w) => w.at },
    both: {
      manualWeights: (a: { at: string }[], b: { at: string }[]) => [...new Map([...(b ?? []), ...(a ?? [])].map((w) => [w.at, w])).values()].sort((x, y) => (x.at < y.at ? -1 : 1)),
      history: (a, b) => ({ ...b, ...a }),
      hcWeights: (a, b) => ({ ...b, ...a }),
    },
  },
  {
    name: 'prefs', emptyIsChoice: true,
    stores: [S(useBalanceStore), S(usePaydayStore), S(useSubscriptionsStore), S(useWorkStore), S(useCategoriesStore), S(useThresholdsStore), S(useNotesStore), S(useProfileStore), S(useAppCategoryStore), S(usePeopleStore), S(useCountdownStore), S(useWellbeingStore)],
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
      payday: paydayCfg(usePaydayStore.getState()), // co się liczy w „do wypłaty” (2027-01-01)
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
      if (v.payday && typeof v.payday === 'object') usePaydayStore.setState({ date: undefined, ...cleanPayday(v.payday) });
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
      && !Object.keys(v.appCats?.cats ?? {}).length && !Object.keys(v.appCats?.fun ?? {}).length && !(v.people ?? []).length && !v.countdownId && !(v.painKinds ?? []).length
      && !(v.payday?.off ?? []).length && !(v.payday?.own ?? []).length && !Object.keys(v.payday?.amounts ?? {}).length && !v.payday?.keep && !v.payday?.date,
    stamp: () => 0,
    // Osoba i własna kategoria dodane na obu urządzeniach: zostają obie (2026-12-27).
    rows: { people: (p) => p.id, painKinds: String, dismissedBills: String, profile: true, thresholds: true, payday: { flat: flatPayday, back: unflatPayday } },
    both: {
      people: (a, b) => unionBy(a, b, (p) => p?.id),
      painKinds: (a, b) => unionBy(a, b, (k) => k?.id ?? k),
      payday: (a, b) => unflatPayday({ ...flatPayday(b), ...flatPayday(a) }),
      dismissedBills: (a, b) => unionBy(a, b, (k) => k?.id ?? JSON.stringify(k)),
      categories: (a, b) => ({
        ...b, ...a,
        added: Object.fromEntries([...new Set([...Object.keys(a?.added ?? {}), ...Object.keys(b?.added ?? {})])].map((k) => [k, unionBy(a?.added?.[k], b?.added?.[k], (c) => c?.tag)])),
        overrides: { ...(b?.overrides ?? {}), ...(a?.overrides ?? {}) },
      }),
    },
  },
  {
    // Wygląd wspólny dla telefonu i komputera (2026-12-19, przegląd synchronizacji — patrz utils/syncScope.ts):
    // włączone moduły (bez trybu deweloperskiego), układ Dashboardu, wyróżnione tagi i tryb świąt.
    name: 'ui', rows: { modules: true }, emptyIsChoice: true,
    stores: [S(useModulesStore), S(useDashboardLayoutStore), S(useTagPrefsStore)],
    get: () => ({
      modules: useModulesStore.getState().on,
      dashOrder: useDashboardLayoutStore.getState().order,
      dashHidden: useDashboardLayoutStore.getState().hidden,
      dailyLayout: useDashboardLayoutStore.getState().daily,
      finLayout: useDashboardLayoutStore.getState().fin,
      highlightTags: useTagPrefsStore.getState().highlight,
      holidays: useTagPrefsStore.getState().holidays,
      declined: useTagPrefsStore.getState().declined,
    }),
    set: (v) => {
      if (v.modules && typeof v.modules === 'object') useModulesStore.getState().setAll(withBody(v.modules));
      if (Array.isArray(v.dashOrder) && Array.isArray(v.dashHidden)) useDashboardLayoutStore.setState({ order: v.dashOrder, hidden: v.dashHidden });
      if (v.dailyLayout) useDashboardLayoutStore.setState({ daily: cleanPart('daily', v.dailyLayout) });
      if (v.finLayout) useDashboardLayoutStore.setState({ fin: cleanPart('fin', v.finLayout) });
      if (Array.isArray(v.highlightTags)) useTagPrefsStore.setState({ highlight: v.highlightTags.filter((t: unknown) => typeof t === 'string'), seeded: true });
      if (v.holidays === 'off' || v.holidays === 'free' || v.holidays === 'all') useTagPrefsStore.setState({ holidays: v.holidays });
      if (typeof v.declined === 'boolean') useTagPrefsStore.setState({ declined: v.declined });
    },
    isEmpty: (v) => Object.values(v.modules ?? {}).every((x) => x !== false)
      && JSON.stringify(v.dashOrder ?? DEFAULT_ORDER) === JSON.stringify(DEFAULT_ORDER)
      && JSON.stringify(v.dashHidden ?? DEFAULT_HIDDEN) === JSON.stringify(DEFAULT_HIDDEN)
      && (['daily', 'fin'] as const).every((k) => JSON.stringify(cleanPart(k, v[`${k}Layout`])) === JSON.stringify(defaultPart(k)))
      && !(v.highlightTags ?? []).length && (v.holidays ?? 'free') === 'free' && !v.declined,
    stamp: () => 0,
  },
  {
    // Pamięć produktów (2026-12-06, user: poprawki paragonów na komputerze nie docierały do telefonu):
    // aliasy nazw, kategorie jedzenia/nie-jedzenia, ceny, wagi. Piszą oba urządzenia; mapy łączone
    // klucz po kluczu względem ostatniej zgodnej wersji (poprawka i usunięcie bez sieci nie giną).
    name: 'productMemory',
    stores: [S(useProductMemoryStore)],
    get: () => { const m = useProductMemoryStore.getState(); return { aliases: m.aliases, foodSubcat: m.foodSubcat, nonFood: m.nonFood, price: m.price, weight: m.weight, receipts: m.receipts }; },
    set: (v) => useProductMemoryStore.getState().replace(v),
    isEmpty: (v) => !Object.keys(v.aliases ?? {}).length && !Object.keys(v.foodSubcat ?? {}).length && !Object.keys(v.nonFood ?? {}).length
      && !Object.keys(v.price ?? {}).length && !Object.keys(v.weight ?? {}).length && !Object.keys(v.receipts ?? {}).length,
    stamp: () => useProductMemoryStore.getState().t,
    deep: true,
  },
  {
    // Kalendarz Google (2026-11-14): telefon pobiera natywnym logowaniem i wysyła
    // okno wydarzeń (utils/gcalMirror.ts), komputer tylko czyta — tam nie ma tokenu.
    name: 'gcal',
    stores: [S(useCalendarStore), S(useWorkStore)],
    // + starsze zmiany pracy (stawka/średnie na komputerze jak na telefonie, utils/gcalMirror.ts)
    get: () => {
      const emps = useWorkStore.getState().employers;
      return { events: gcalMirror(useCalendarStore.getState().gcalEvents, new Date(), emps.length ? (e) => emps.some((emp) => isWorkEvent(e, emp) || isLeaveEvent(e, emp)) : undefined) };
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
    get: () => { const c = useCollectionStore.getState(); return { healthLog: c.healthLog, manual: c.manual, confirmed: c.confirmed, cardsSeen: c.cardsSeen, yearSeen: c.yearSeen, tm: c.tm, tk: c.tk ?? {} }; },
    set: (v) => useCollectionStore.getState().merge(v),
    isEmpty: (v) => !Object.keys(v.healthLog ?? {}).length && !Object.keys(v.manual ?? {}).length && !Object.keys(v.confirmed ?? {}).length && !v.cardsSeen,
    stamp: () => useCollectionStore.getState().t,
    mergeFirst: true,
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
    mergeFirst: true,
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
    // Ostatnie 35 dni; ikony osobno niżej, bo prawie się nie zmieniają.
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
  {
    // Ikony najczęstszych appek dla komputera (2026-12-28). Wysyłane tylko, gdy dojdzie nowa ikona, nie co odczyt czasu.
    name: 'screenIcons',
    stores: [S(useAppIconsStore)],
    get: () => ({ list: iconsToSend(useScreenTimeStore.getState().days, useAppIconsStore.getState().icons) }),
    set: (v) => { const m = iconsFrom(v.list); if (Object.keys(m).length) useAppIconsStore.getState().addIcons(m); },
    isEmpty: (v) => !v.list?.length,
    mergeFirst: true,
    stamp: () => 0,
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
// Skróty pól dokumentów z ostatniej zgodnej wersji — żeby zmiany z dwóch urządzeń łączyć pole po polu.
const DOC_FIELDS_KEY = 'sync-doc-fields-v1';
// Zaraz po przywróceniu kopii (resetSyncState): pierwsze pełne scalenie oddaje też to, co w chmurze usunięto.
const RESTORED_KEY = 'sync-restored';
let restored = false;
let restoredLeft = 0; // ile części czeka jeszcze na pierwsze scalenie po przywróceniu
function firstMergeDone() {
  if (restoredLeft > 0 && --restoredLeft === 0) AsyncStorage.removeItem(RESTORED_KEY).catch(() => {});
}
let epoch = 0; // rośnie w resetSyncState — spóźniony zapis starej synchronizacji nie przywróci starych skrótów
interface ColState { hw: number; hashes: Record<string, string>; subs?: Record<string, SubBase> }
// Ułamek listy zniknął od ostatniego razu „sam” (uszkodzona pamięć, pełny dysk) → to nie są usunięcia usera.
const LOST_MIN = 20;

const validId = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && !id.includes('/') && id.length < 700;
const ok = () => useSyncStatus.setState({ state: 'ok', lastAt: Date.now(), error: null });
const fail = (e: unknown) => useSyncStatus.setState({ state: 'error', error: String((e as any)?.message ?? e) });
const serverMs = (data: Record<string, any>): number => {
  const s = data?._s;
  return s && typeof s.toMillis === 'function' ? s.toMillis() : 0;
};

// Zapisy jeszcze w drodze (chmura i stan na dysku). Appka schowana i od razu otwarta: nowa synchronizacja czeka na nie, bo
// własny zapis sprzed chwili wyglądał jak cudza zmiana i cofał to, co user właśnie przełączył (2027-01-01).
const writing = new Set<Promise<unknown>>();
const track = <P extends Promise<unknown>>(p: P): P => { const done = () => { writing.delete(p); }; writing.add(p); p.then(done, done); return p; };
const settled = () => waitAll([...writing].map((p) => p.catch(() => {})));
const colSaves = new Map<string, Promise<void>>(); // trwające zapisy stanu kolekcji na dysk
/**
 * Wydatki zmienione, zanim synchronizacja ruszyła (2027-01-02): płatność z banku wchodzi chwilę po otwarciu appki, a wydatki nie mają
 * wspólnej wersji na dysku (`lazyBase`), więc wygrywał cały wydatek z telefonu i kasował kategorię wpisaną na komputerze.
 */
const early = new Map<string, SyncItem>();
export function watchEarlyExpenses(): () => void {
  return useExpensesStore.subscribe((st, prev) => {
    if (st.expenses === prev.expenses || !prev.expenses.length) return;
    const here = new Set(st.expenses), changed = prev.expenses.filter((e) => !here.has(e));
    if (changed.length <= 200) for (const e of changed) if (!early.has(e.id)) early.set(e.id, e);
  });
}
class CollectionSync<T extends SyncItem> {
  private known = new Map<string, string>();     // skrót: wysłane lub w kolejce
  private committed = new Map<string, string>(); // skrót: potwierdzone w chmurze (zapisywane)
  private refs = new Map<string, T>();
  private subs = new Map<string, SubBase>();   // skróty wpisów w środku elementu z ostatniej zgodnej wersji (b.sub)
  private inflight = new Map<string, string>(); // właśnie wysyłane — ich echo to nie zmiana z innego urządzenia
  private solo = false;                         // po odrzuconej paczce: po jednym, żeby znaleźć winny element
  private epoch = epoch;
  private hw = 0;
  private hasState = false;
  private queue = new Map<string, { item: T | null; hash: string | null; at?: number }>(); // `at` = chwila usunięcia (nie wysłania)
  private myDeletes = new Map<string, number>(); // `_u` znaczników usunięcia wysłanych stąd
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
      await colSaves.get(this.b.name); // szybkie zamknięcie i otwarcie: poprzednia instancja może jeszcze zapisywać stan (2027-01-01)
      const raw = await safeStorage.read(colKey(this.b.name)); // skróty tysięcy wydatków też bywają duże (kawałki / IndexedDB)
      const st: ColState | null = raw ? JSON.parse(raw) : null;
      // Stan istnieje (znacznik albo skróty) → przyrostowo. Bez znacznika (appka
      // zamknięta przed potwierdzeniem z serwera) pobieramy wszystko z `_s`, ale
      // różnice lokalne i usunięcia dalej liczymy ze skrótów.
      if (st && (st.hw > 0 || Object.keys(st.hashes ?? {}).length > 0)) {
        this.hw = st.hw ?? 0;
        this.hasState = true;
        for (const [id, h] of Object.entries(st.hashes ?? {})) { this.known.set(id, h); this.committed.set(id, h); }
        for (const [id, b] of Object.entries(st.subs ?? {})) this.subs.set(id, b);
        const here = new Set(this.b.get().map((x) => x.id));
        // Elementy zgodne z chmurą, ale bez zapisanej bazy (lista pól `sub` doszła później) → baza z bieżącej wersji.
        if (this.b.sub && !this.b.lazyBase) for (const x of this.b.get()) {
          const has = this.subs.get(x.id);
          if ((!has || this.b.sub.some((f) => !(f in has))) && this.committed.get(x.id) === itemHash(x)) this.setBase(x.id, x);
        }
        const gone = [...this.known.keys()].filter((id) => !here.has(id)).length;
        if (gone >= LOST_MIN && gone > this.known.size / 2) {
          logError(`synchronizacja ${this.b.name}`, `brakuje ${gone} z ${this.known.size} — pobieram z chmury zamiast usuwać`);
          this.known.clear(); this.committed.clear(); this.subs.clear(); this.hw = 0; this.hasState = false;
        }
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
    await this.pullThenFlush();
    this.save();
  }

  /** Wysyłka bez nasłuchu: najpierw to, co zmieniono gdzie indziej — inaczej stara zmiana nadpisałaby nowszą. */
  private async pullThenFlush() {
    const snap = await getDocs(this.changedQuery());
    if (snap.metadata?.fromCache) return; // brak sieci — zostaje na następny start
    const changes = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    for (const c of changes) this.hw = Math.max(this.hw, serverMs(c.data));
    if (changes.length) this.applyRemoteChanges(changes);
    for (let i = 0; i < 10 && this.queue.size; i++) { if (!(await this.flush())) break; }
  }
  private changedQuery() { return query(this.col(), where('_s', '>', Timestamp.fromMillis(this.hw))); }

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

    const q = incremental ? this.changedQuery() : this.col();
    // Metadane: start bez sieci daje najpierw PUSTĄ odpowiedź z pamięci podręcznej. Czekamy na prawdziwą — inaczej
    // lokalne (starsze) dane poszłyby do chmury bez porównania (2026-12-26).
    const unsub: Unsubscribe = onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      if (!this.ready && snap.metadata?.fromCache) return;
      const changes: RemoteDoc[] = [];
      for (const ch of this.ready ? snap.docChanges() : snap.docs.map((d) => ({ type: 'added', doc: d }))) {
        if (ch.doc.metadata.hasPendingWrites) continue; // echo własnego zapisu w locie
        const data = ch.type === 'removed' ? { _deleted: true } : ch.doc.data();
        this.hw = Math.max(this.hw, serverMs(data));
        changes.push({ id: ch.doc.id, data });
      }
      if (!this.ready) {
        // Zmiany z czasu między otwarciem a pierwszą odpowiedzią chmury (start bez zasięgu) — do kolejki, zanim coś je nadpisze.
        if (incremental) { this.queueLocalDiff(); this.applyRemoteChanges(changes); }
        else this.initialMerge(snap.docs.map((d) => { const data = d.data(); this.hw = Math.max(this.hw, serverMs(data)); return { id: d.id, data }; }));
        this.ready = true;
        firstMergeDone();
        if (this.queue.size) this.schedule(50);
      } else if (changes.length) {
        this.applyRemoteChanges(changes);
      }
      if (this.retry && this.queue.size && !snap.metadata?.fromCache) { this.retry = 0; this.schedule(50); } // zasięg wrócił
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
    if (this.diffTimer) { // zmiana z ostatnich 300 ms: zapisz, z czego powstała — inaczej po starcie przegrywa w całości (2027-01-01)
      clearTimeout(this.diffTimer); this.diffTimer = null;
      if (this.ready || this.hasState) this.queueLocalDiff();
    }
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.save(); }
  }

  private setBase(id: string, item: T | null) {
    if (!this.b.sub) return;
    if (item && (!this.b.lazyBase || this.queue.has(id))) this.subs.set(id, subBaseOf(item, this.b.sub)); else this.subs.delete(id);
  }

  private queueLocalDiff(): boolean {
    const before = this.b.lazyBase ? new Map(this.refs) : null;
    const { upserts, deletes } = diffByHash(this.b.get().filter((x) => validId(x.id)), this.known, this.refs);
    // Wersja sprzed tej zmiany = ostatnia zgodna z chmurą: baza do łączenia, na dysk od razu (appka może zniknąć bez sieci).
    if (before) for (const { item: { id } } of upserts) {
      const old = before.get(id) ?? (early.get(id) as T | undefined);
      if (old && !this.subs.has(id) && itemHash(old) === this.committed.get(id)) { this.subs.set(id, subBaseOf(old, this.b.sub!)); this.saveSoon(); }
    }
    if (before) early.clear();
    for (const u of upserts) { this.queue.set(u.item.id, { item: u.item, hash: u.hash }); this.known.set(u.item.id, u.hash); }
    for (const id of deletes) { this.queue.set(id, { item: null, hash: null, at: Date.now() }); this.known.delete(id); this.refs.delete(id); }
    markPending(this.b.name, this.queue.size);
    return upserts.length + deletes.length > 0;
  }

  private initialMerge(remote: RemoteDoc[]) {
    const local = this.b.get().filter((x) => validId(x.id));
    const plan = planInitialMerge(local, remote, legacyDeletes[this.b.name] ?? {}, restored, this.b.lazyBase ? undefined : this.b.sub);
    const pushIds = new Set(plan.push.map((x) => x.id));
    for (const it of plan.items) {
      const h = itemHash(it);
      this.known.set(it.id, h);
      if (!pushIds.has(it.id)) { this.committed.set(it.id, h); this.setBase(it.id, it); }
    }
    for (const it of plan.push) this.queue.set(it.id, { item: it, hash: this.known.get(it.id) ?? itemHash(it) });
    for (const id of plan.pushDeletes) this.queue.set(id, { item: null, hash: null });
    markPending(this.b.name, this.queue.size);
    if (legacyDeletes[this.b.name]) { delete legacyDeletes[this.b.name]; AsyncStorage.setItem(LEGACY_DELETES_KEY, JSON.stringify(legacyDeletes)).catch(() => {}); }
    if (plan.changedLocal) { this.b.set(plan.items); this.dropUnknown(plan.items.map((x) => x.id)); }
    this.remember(plan.items);
  }

  /** Zmiana zrobiona tuż po przyjęciu danych z chmury też ma znać wersję sprzed niej — inaczej wygrywała cała i kasowała to,
   *  co w tym samym wydatku zmienił ktoś inny (2027-01-01). */
  private remember(items: T[]) {
    if (!this.b.lazyBase) return;
    const here = new Set(this.b.get());
    for (const x of items) if (here.has(x)) this.refs.set(x.id, x);
  }

  /** Elementy, których ta wersja appki nie zna (store ich nie przyjął) — to nie usunięcia, w chmurze zostają. */
  private dropUnknown(ids: string[]) {
    if (!this.b.keepUnknown) return;
    const kept = new Set(this.b.get().map((x) => x.id));
    for (const id of ids) if (!kept.has(id)) { this.known.delete(id); this.committed.delete(id); this.refs.delete(id); this.subs.delete(id); this.queue.delete(id); }
  }

  private applyRemoteChanges(changes: RemoteDoc[]) {
    // Zmiana z ostatnich 300 ms wchodzi do kolejki PRZED scaleniem — inaczej ginęła, a usunięty wpis wracał (2026-12-31).
    if (this.diffTimer && this.ready) { clearTimeout(this.diffTimer); this.diffTimer = null; if (this.queueLocalDiff()) this.schedule(300); }
    changes = this.resolveConflicts(changes);
    const { items, applied, stale } = applyRemote(this.b.get(), changes, new Set(this.queue.keys()));
    for (const c of changes) {
      // Zgodne z naszym stanem (np. echo potwierdzonego zapisu) → potwierdzone.
      if (this.queue.has(c.id) || c.data._deleted) continue;
      const h = itemHash(stripMeta(c.data, c.id));
      if (this.known.get(c.id) === h) { this.committed.set(c.id, h); this.setBase(c.id, stripMeta<T>(c.data, c.id)); }
    }
    for (const a of applied) {
      if (a.item) { const h = itemHash(a.item); this.known.set(a.id, h); this.committed.set(a.id, h); }
      else { this.known.delete(a.id); this.committed.delete(a.id); this.refs.delete(a.id); }
      this.setBase(a.id, a.item);
    }
    if (applied.length) markSync('pull');
    if (applied.length) {
      this.b.set(items); // subscribe → diff pusty (skróty już zgodne)
      this.remember(applied.flatMap((a) => (a.item ? [a.item as T] : [])));
      this.dropUnknown(applied.filter((a) => a.item).map((a) => a.id));
    }
    // Chmura ma starszą wersję niż my (ktoś dosłał starą zmianę) → wyślij naszą jeszcze raz.
    for (const id of stale) { this.known.delete(id); this.refs.delete(id); }
    if (stale.length && this.queueLocalDiff() && this.ready) this.schedule(300);
  }

  /** Element zmieniony tu i gdzie indziej, zanim się zgrały: łączymy listy w środku albo wygrywa nowsza edycja. */
  private resolveConflicts(changes: RemoteDoc[]): RemoteDoc[] {
    let local: Map<string, T> | null = null;
    for (const c of changes) {
      const q = this.queue.get(c.id);
      if (c.data._deleted) { if (q?.item && this.deletionWins(c.id, q.item, c.data)) this.queue.delete(c.id); continue; }
      const remote = stripMeta<T>(c.data, c.id);
      let mine = q?.item ?? null;
      if (!mine && !q) {
        // Zegar drugiego urządzenia spóźniony: jego zmiana wygląda na starszą, a to nadal zmiana — połącz zamiast odsyłać swoją.
        const cur = this.b.sub && !this.b.lazyBase ? this.b.get().find((x) => x.id === c.id) : undefined;
        if (cur && localTime(cur) > localTime(remote)) mine = cur;
        else if (cur && tooBig(cur) && !tooBig(remote)) mine = cur; // notatka z rysunkiem ponad 1 MB nie weszła do chmury — tam jest uboższa
      }
      if (!mine) continue;
      const rh = itemHash(remote);
      // Zapis doszedł po limicie czasu (słaby zasięg): zdejmij z kolejki, inaczej ta sama paczka idzie w kółko (2026-12-27).
      if (q && rh === q.hash) { this.queue.delete(c.id); this.committed.set(c.id, rh); }
      if (rh === this.inflight.get(c.id) || rh === this.committed.get(c.id) || rh === itemHash(mine)) { this.setBase(c.id, remote); continue; }
      const base = this.subs.get(c.id);
      if (this.b.sub && (base || !this.b.lazyBase)) {
        const plain = mergeItem(mine, remote, base, this.b.sub);
        const merged = this.b.tidy ? this.b.tidy(plain, mine, remote, base) : plain;
        const h = itemHash(merged);
        this.setBase(c.id, remote);
        this.committed.set(c.id, rh);
        this.known.set(c.id, h);
        if (h === rh) this.queue.delete(c.id); else this.queue.set(c.id, { item: merged, hash: h });
        local = local ?? new Map(this.b.get().map((x) => [x.id, x]));
        local.set(c.id, merged);
      } else if (localTime(remote) > localTime(mine)) this.queue.delete(c.id); // nowsza edycja z drugiego urządzenia
    }
    if (local) { this.b.set([...local.values()]); this.remember([...local.values()].filter((x) => changes.some((c) => c.id === x.id))); if (this.queue.size && this.ready) this.schedule(300); }
    markPending(this.b.name, this.queue.size);
    return changes;
  }

  /** Usunięte na drugim urządzeniu PO naszej, jeszcze niewysłanej zmianie → zostaje usunięte (2027-01-01: poprawka zrobiona bez
   *  zasięgu przywracała wpis skasowany potem na komputerze). Nie dotyczy rzeczy z kopii, cofniętego usunięcia (te nie są już
   *  „zgodne z chmurą”) ani własnego znacznika. */
  private deletionWins(id: string, mine: T, data: Record<string, any>): boolean {
    const at = typeof data._u === 'number' ? data._u : 0;
    return this.committed.has(id) && this.myDeletes.get(id) !== at && at > localTime(mine);
  }

  private onLocalChange() {
    if (!this.ready && !this.hasState) return;
    if (this.queueLocalDiff() && this.ready) this.schedule(300);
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
    if (!this.ready) return this.queue.size ? this.pullThenFlush().catch(() => {}) : Promise.resolve();
    return this.flush().catch(() => {});
  }

  private schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.flush().catch(() => {}); }, ms);
  }

  private busy: Promise<boolean> | null = null;
  /** true = paczka poszła (albo nie było czego wysłać). Jedna wysyłka naraz: druga czytałaby pierwszą jako cudzą zmianę. */
  private flush(): Promise<boolean> {
    if (this.busy) return this.busy.then((sent) => (sent && this.queue.size ? this.flush() : sent));
    this.busy = track(this.flushOnce().finally(() => { this.busy = null; }));
    return this.busy;
  }

  /** Pojazd, praca, wymiany, notatki, dni: odczyt z SERWERA i zapis w jednym kroku (transakcja). Zwykły odczyt dzieli stan
   *  z nasłuchem i tuż po utracie zasięgu oddawał stare dane jako świeże, a czekający zapis kasował potem serwis z komputera
   *  (2026-12-27). Zwraca wpisy zmienione gdzie indziej — wtedy nic nie zapisuje. */
  private sendChecked(entries: [string, { item: T | null; hash: string | null; at?: number }][], u: number, check: boolean): Promise<RemoteDoc[]> {
    const agreed = entries.map(([id]) => this.committed.get(id));
    return checked(async (tx) => {
      const refs = entries.map(([id]) => doc(db, 'users', this.uid, this.b.name, id));
      if (check) {
        const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));
        const news = snaps.flatMap((s, i): RemoteDoc[] => {
          const [id, { item, hash }] = entries[i];
          const data = s.exists() ? s.data() : null;
          if (!data || !hash) return []; // usunięte tu: decyduje nasza zmiana
          if (data._deleted) return item && this.deletionWins(id, item, data) ? [{ id, data }] : [];
          const h = itemHash(stripMeta(data as any, id));
          return h === hash || h === agreed[i] ? [] : [{ id, data }];
        });
        if (news.length) return news;
      }
      entries.forEach(([, { item, at }], i) => tx.set(refs[i], this.cloudDoc(item, u, at)));
      return [];
    });
  }

  private cloudDoc(item: T | null, u: number, at?: number) {
    if (!item) return { _deleted: true, _u: at ?? u, _s: serverTimestamp() };
    const { id: _omit, ...rest } = item as any;
    return { ...rest, _u: u, _s: serverTimestamp() };
  }

  private async flushOnce(tries = 0): Promise<boolean> {
    if (!this.queue.size) return true;
    // Najpierw zmiany z chmury (2026-12-27): bez zasięgu SDK trzyma zapis u siebie i po powrocie sieci nadpisywał nim cały
    // pojazd albo pracę — tankowanie z telefonu kasowało serwis z komputera i odwrotnie. Brak sieci → czekamy z wysyłką.
    try {
      const snap = await getDocs(this.changedQuery());
      if (this.epoch !== epoch) return false;
      if (snap.metadata?.fromCache) throw OFFLINE;
      const news = snap.docs.filter((d) => !d.metadata?.hasPendingWrites).map((d) => ({ id: d.id, data: d.data() }));
      if (news.length) this.applyRemoteChanges(news);
      if (!this.queue.size) { markPending(this.b.name, 0); return true; }
    } catch (e) {
      if (!isOffline(e)) fail(e);
      this.retry = Math.min(this.retry + 1, 6);
      if (!this.stopped) this.schedule(1000 * 2 ** this.retry);
      return false;
    }
    const entries = [...this.queue.entries()].slice(0, this.solo ? 1 : 400); // limit paczki Firestore: 500
    const u = Date.now();
    const fresh = entries.some(([id, x]) => x.hash && !this.committed.has(id)); // przed wysłaniem: echo z nasłuchu zdąży je potwierdzić
    try {
      for (const [id, { hash, at }] of entries) if (hash) this.inflight.set(id, hash); else this.myDeletes.set(id, at ?? u);
      if (this.b.sub && (!this.b.lazyBase || entries.length <= 20)) { // import setek wydatków idzie zwykłą paczką
        const news = await this.sendChecked(entries, u, tries < 4);
        if (this.epoch !== epoch) return false;
        if (news.length) { this.applyRemoteChanges(news); return this.flushOnce(tries + 1); }
      } else {
        const batch = writeBatch(db);
        for (const [id, { item, at }] of entries) batch.set(doc(db, 'users', this.uid, this.b.name, id), this.cloudDoc(item, u, at));
        await batch.commit();
      }
      this.retry = 0;
      for (const [id, entry] of entries) {
        if (entry.hash) this.committed.set(id, entry.hash); else this.committed.delete(id);
        if (this.inflight.get(id) === entry.hash) this.inflight.delete(id);
        this.setBase(id, entry.item);
        if (useSyncStatus.getState().skipped[id]) { const { [id]: _done, ...rest } = useSyncStatus.getState().skipped; useSyncStatus.setState({ skipped: rest }); }
        if (this.queue.get(id) === entry) this.queue.delete(id); // nowsza wersja dodana w trakcie zostaje
      }
      markSync('push');
      markPending(this.b.name, this.queue.size);
      // Po zatrzymaniu (appka schowana) zapis od razu — zegary w tle stoją, saveSoon by nie ruszył.
      // Nowy wpis w chmurze też od razu: skasowany chwilę później, tuż przed ubiciem appki, wracał jako „nowy z chmury” (2026-12-31).
      if (this.stopped || fresh) this.save(); else this.saveSoon();
      ok();
      if (this.queue.size && !this.stopped) this.schedule(50);
      return true;
    } catch (e) {
      // Chmura odrzuca element na stałe (np. notatka z rysunkami ponad 1 MB): reszta kolejki ma pójść bez niego.
      if (isItemError(e)) {
        if (entries.length > 1) { this.solo = true; return this.flushOnce(); }
        const [id, entry] = entries[0];
        this.queue.delete(id);
        const label = String((entry.item as any)?.title ?? (entry.item as any)?.name ?? (entry.item as any)?.note ?? id).slice(0, 60);
        useSyncStatus.setState({ skipped: { ...useSyncStatus.getState().skipped, [id]: label } });
        logError(`synchronizacja ${this.b.name}`, e);
        markPending(this.b.name, this.queue.size);
        return this.queue.size ? this.flushOnce() : true;
      }
      if (!isOffline(e)) fail(e);
      this.retry = Math.min(this.retry + 1, 6);
      if (!this.stopped) this.schedule(1000 * 2 ** this.retry); // 2 s … ~1 min
      return false;
    }
  }

  private saveSoon() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.save(); }, 1500);
  }

  private save(): Promise<void> {
    const p: Promise<void> = (colSaves.get(this.b.name) ?? Promise.resolve()).then(() => this.saveNow()).catch(() => {})
      .finally(() => { if (colSaves.get(this.b.name) === p) colSaves.delete(this.b.name); });
    colSaves.set(this.b.name, p);
    return p;
  }

  private async saveNow() {
    // Skróty mówią „to mam i to jest w chmurze” — zapisane mimo nieudanego zapisu danych (pełna pamięć) przy następnym
    // starcie wyglądałyby jak usunięcia (2026-12-26).
    if (!(await storeWritten(this.b.store.persist.getOptions().name)) || this.epoch !== epoch) return;
    const st: ColState = { hw: this.hw, hashes: Object.fromEntries(this.committed), ...(this.b.sub ? { subs: Object.fromEntries(this.b.lazyBase ? [...this.subs].filter(([id]) => this.queue.has(id)) : this.subs) } : {}) };
    await safeStorage.write(colKey(this.b.name), JSON.stringify(st)).catch(() => {});
  }
}

/** Transakcja, która nie wisi: bez zasięgu żądanie potrafi czekać minutami i blokować następne wysyłki. Spóźniona nic nie
 *  zepsuje — przed zapisem sprawdza, czy w chmurze jest nadal to, co czytała. */
const TX_WAIT_MS = 20_000;
function checked<R>(fn: (tx: Transaction) => Promise<R>): Promise<R> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([
    runTransaction(db, fn),
    new Promise<never>((_, no) => { t = setTimeout(() => no(OFFLINE), TX_WAIT_MS); }),
  ]).finally(() => clearTimeout(t));
}

const OFFLINE = Object.assign(new Error('brak sieci'), { code: 'unavailable' });
const isOffline = (e: unknown) => ['unavailable', 'deadline-exceeded', 'aborted'].includes((e as any)?.code) || /offline/i.test(String((e as any)?.message ?? ''));
// Limit dokumentu Firestore to 1 MiB; tekst bez polskich liter ≈ tyle bajtów, ile znaków.
/** Element nie mieści się w dokumencie chmury: zostaje tylko w telefonie i w kopii. */
export const tooBig = (item: unknown) => JSON.stringify(item).length > 1_000_000;
// Błąd samego elementu (za duży, niedozwolona treść), nie sieci ani uprawnień — ponawianie nic nie da.
const isItemError = (e: unknown) => (e as any)?.code === 'invalid-argument' || (e as any)?.code === 'out-of-range';

let docHashes: Record<string, string> = {};
let docFields: Record<string, Record<string, string>> = {};
// Dokumenty, których danych nie dało się zapisać w telefonie (pełna pamięć): na dysku zostają ich POPRZEDNIE skróty, inaczej
// po restarcie stare saldo wyglądałoby jak świeża zmiana (2026-12-27).
const unsaved = new Set<string>();
let diskHashes: Record<string, string> = {};
let diskFields: Record<string, Record<string, string>> = {};
const saveDocHashes = () => {
  const keep = <V,>(now: Record<string, V>, disk: Record<string, V>) => {
    const out = { ...now };
    for (const n of unsaved) { if (n in disk) out[n] = disk[n]; else delete out[n]; }
    return out;
  };
  diskHashes = keep(docHashes, diskHashes); diskFields = keep(docFields, diskFields);
  return Promise.all([
    AsyncStorage.setItem(DOCS_KEY, JSON.stringify(diskHashes)).catch(() => {}),
    AsyncStorage.setItem(DOC_FIELDS_KEY, JSON.stringify(diskFields)).catch(() => {}),
  ]);
};
async function loadDocState() {
  try { docHashes = JSON.parse((await AsyncStorage.getItem(DOCS_KEY)) ?? '{}') ?? {}; } catch { docHashes = {}; }
  try { docFields = JSON.parse((await AsyncStorage.getItem(DOC_FIELDS_KEY)) ?? '{}') ?? {}; } catch { docFields = {}; }
  diskHashes = { ...docHashes }; diskFields = { ...docFields }; unsaved.clear();
}

class DocSync {
  private unsubs: (() => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ready = false;
  private applying = false;
  private stopped = false;
  private retry = 0;

  constructor(private b: DocBinding, private uid: string) {}

  private ref() { return doc(db, 'users', this.uid, 'sync_docs', this.b.name); }
  private localHash() { return itemHash(this.b.get()); }
  /** „Nic tu nie ma”. Ustawienia, które już były zgrane, a teraz są domyślne, to wybór usera, nie brak danych (2027-01-01: moduł
   *  włączony z powrotem bez zasięgu znów się wyłączał). */
  private blank(v: Record<string, any>) { return this.b.isEmpty(v) && !(this.b.emptyIsChoice && docHashes[this.b.name] != null); }

  start() {
    for (const st of this.b.stores) {
      this.unsubs.push(st.subscribe(() => {
        if (!this.ready || this.applying) return;
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => { this.timer = null; this.push(false).catch(() => {}); }, 1000);
      }));
    }
    this.unsubs.push(onSnapshot(this.ref(), { includeMetadataChanges: true }, (snap: any) => {
      if (snap.metadata?.hasPendingWrites) return;
      if (snap.metadata?.fromCache && !snap.exists()) return; // start bez sieci: „nie ma” z pamięci podręcznej to nie „nie ma w chmurze”
      const raw = snap.exists() ? snap.data() : null;
      const data = raw ? remoteDocData(raw) : null;
      const remoteHash = data ? itemHash(data) : null;
      if (!this.ready) {
        this.ready = true;
        firstMergeDone();
        const local = this.b.get();
        const last = docHashes[this.b.name] ?? null;
        let plan = planDocMerge(
          { hash: itemHash(local), empty: this.blank(local), stamp: this.b.stamp() },
          last,
          data ? { hash: remoteHash!, empty: this.blank(data), stamp: typeof raw?._t === 'number' ? raw._t : 0 } : null,
        );
        // Po przywróceniu kopii ustawienia bez daty (saldo, kategorie, układ) mają wrócić z kopii, nie z chmury.
        if (restored && plan === 'pull' && !this.blank(local) && !this.b.stamp()) plan = 'push';
        const both = !!data && !this.blank(data) && !this.blank(local) && remoteHash !== last;
        if (!this.b.mergeFirst && !this.b.readOnly?.() && both && ((plan === 'push') || (plan === 'pull' && last == null && (this.b.both || this.b.deep || docFields[this.b.name])))) {
          if (this.mergeBoth(local, data!, plan === 'push' ? 'local' : 'remote', raw ?? undefined)) this.push(true).catch(() => {});
        } else if (this.b.mergeFirst && data && plan === 'push' && !this.blank(data)) {
          // obie strony mają dane: najpierw suma (set scala), potem wyślij sumę
          this.apply(data, remoteHash!, raw ?? undefined);
          this.push(true).catch(() => {});
        } else if (plan === 'pull' && data) this.apply(data, remoteHash!, raw ?? undefined);
        else if (plan === 'push') this.push(true).catch(() => {});
        else if (plan === 'none' && remoteHash) { docHashes[this.b.name] = remoteHash; docFields[this.b.name] = this.fields(data!); this.saveHashes(); }
        // Ustawień nie ma jeszcze w chmurze, a tu są domyślne: to punkt wyjścia do łączenia. Bez niego domyślne „włączone” uchodziło
        // za zmianę i odkręcało pierwsze wyłączenie modułu zrobione na drugim urządzeniu (2027-01-01).
        else if (plan === 'none') { docFields[this.b.name] = this.fields(local); this.saveHashes(); }
        return;
      }
      if (!data || remoteHash === docHashes[this.b.name]) return;
      if (this.sent && remoteHash === this.sent.hash) {
        this.agree(this.sent); // echo naszego zapisu; nowsza zmiana tutaj pójdzie sama…
        // …chyba że odpowiedź zginęła, a user wrócił do starej wartości: nic już nie czeka, a w chmurze zostałaby nowa
        if (!this.timer && this.localHash() !== remoteHash) this.push(false).catch(() => {});
        return;
      }
      const mine = this.localHash();
      if (remoteHash === mine) return;
      // Zmienione tu, a jeszcze niewysłane → połącz, zamiast nadpisać świeżą zmianę usera.
      if (mine !== docHashes[this.b.name] && !this.b.mergeFirst && !this.b.readOnly?.()) { if (this.mergeBoth(this.b.get(), data, 'local', raw ?? undefined)) this.push(true).catch(() => {}); }
      else this.apply(data, remoteHash!, raw ?? undefined);
    }, fail));
  }

  private apply(data: Record<string, any>, hash: string, raw?: Record<string, any>) {
    this.applying = true;
    try { this.b.set({ ...data, _t: raw?._t }); } finally { this.applying = false; }
    markSync('pull');
    this.sent = null;
    docHashes[this.b.name] = hash;
    docFields[this.b.name] = this.fields(remoteDocData(data));
    this.saveHashes();
  }

  private asRows(doc: Record<string, any>) {
    return Object.fromEntries(Object.entries(this.b.rows ?? {}).map(([f, id]) => [f, typeof id === 'object' ? id.flat(doc[f]) : id === true ? doc[f] ?? {} : Object.fromEntries((doc[f] ?? []).map((x: any) => [id(x), x]))]));
  }
  private fields(doc: Record<string, any>) { return this.b.deep ? deepHashes(doc) : this.b.rows ? { ...fieldHashes(doc), ...deepHashes(this.asRows(doc)) } : fieldHashes(doc); }

  /** Skróty na dysk dopiero, gdy same dane się zapisały — inaczej (pełna pamięć) stara wartość wyglądałaby jak zmiana usera. */
  private saveHashes() { return track(this.saveHashesNow()); }
  private async saveHashesNow() {
    const at = epoch;
    const done = await Promise.all(this.b.stores.map((st) => storeWritten(st.persist.getOptions().name)));
    if (at !== epoch) return;
    if (done.every(Boolean)) unsaved.delete(this.b.name); else unsaved.add(this.b.name);
    await saveDocHashes();
  }

  /** Dokument zmieniony po obu stronach: pole po polu (co zmieniono tylko tam — stamtąd). true = suma różni się od chmury, wyślij. */
  private mergeBoth(local: Record<string, any>, remote: Record<string, any>, prefer: 'local' | 'remote', raw?: Record<string, any>): boolean {
    const base = docFields[this.b.name] ?? {};
    const merged = this.b.deep ? mergeDeep(local, remote, base, prefer) : mergeFields(local, remote, base, prefer, this.b.both);
    if (this.b.rows) {
      const m = mergeDeep(this.asRows(local), this.asRows(remote), base, prefer);
      for (const [f, id] of Object.entries(this.b.rows)) {
        const lh = itemHash(local[f]), rh = itemHash(remote[f]);
        if (!(f in local) || !(f in remote) || lh === rh || lh === base[f] || rh === base[f] || base[f] == null) continue; // zmienione po obu stronach
        merged[f] = typeof id === 'object' ? id.back(m[f]) : id === true ? m[f] : Object.values(m[f]);
      }
    }
    const remoteHash = itemHash(remote);
    if (itemHash(merged) !== itemHash(local)) {
      this.applying = true;
      try { this.b.set({ ...merged, _t: this.b.stamp() > (raw?._t ?? 0) ? this.b.stamp() : raw?._t }); } finally { this.applying = false; }
      markSync('pull');
    }
    this.sent = null;
    docHashes[this.b.name] = remoteHash;
    docFields[this.b.name] = this.fields(remote);
    this.saveHashes();
    return itemHash(merged) !== remoteHash;
  }

  flushNow(): Promise<unknown> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; return this.push(false).catch(() => {}); }
    return this.busy ? this.busy.catch(() => {}) : Promise.resolve();
  }

  /** Wysłanie lokalnej zmiany bez nasłuchu (appka schowana przed startem synchronizacji). */
  pushOnly(): Promise<unknown> {
    if (docHashes[this.b.name] == null) return Promise.resolve(); // nigdy nie zgrane — najpierw normalny start
    this.stopped = true; // jednorazowo, bez ponowień zegarem
    return this.push(false).catch(() => {});
  }

  private busy: Promise<void> | null = null;
  private again = false;
  /** Ostatnio wysłana treść — jej echo (albo zapis bez odpowiedzi) to nie zmiana z drugiego urządzenia. */
  private sent: { hash: string; fields: Record<string, string> } | null = null;
  private agree(x: { hash: string; fields: Record<string, string> }) {
    this.sent = null;
    docHashes[this.b.name] = x.hash;
    docFields[this.b.name] = x.fields;
    this.saveHashes();
  }
  /** Jedna wysyłka naraz (2026-12-27): druga czytała pierwszą jako cudzą zmianę i cofnięte ustawienie wracało samo. */
  private push(force: boolean): Promise<void> {
    if (this.busy) { this.again = true; return this.busy; }
    this.busy = track((async () => { do { this.again = false; await this.pushOnce(force); } while (this.again && !this.timer); })().finally(() => { this.busy = null; }));
    return this.busy;
  }
  private async pushOnce(force: boolean): Promise<void> {
    if (this.b.readOnly?.()) return;
    if (!force && this.localHash() === docHashes[this.b.name]) return;
    const at = epoch;
    // Urządzenie, które nigdy nie było zgodne z chmurą, nie wysyła pustego dokumentu.
    if (this.blank(this.b.get()) && (docHashes[this.b.name] == null || this.b.keepWhenEmpty)) return;
    try {
      // Odczyt z serwera i zapis w jednym kroku (2026-12-27): zapis czekający bez sieci cofał saldo i wagę zmienione na
      // drugim urządzeniu, a zwykły odczyt tuż po utracie zasięgu oddaje stary stan nasłuchu jako świeży.
      const local = this.b.get();
      const h = itemHash(local);
      const mine = { hash: h, fields: this.fields(local) };
      const before = this.sent;                    // poprzednia wysyłka bez odpowiedzi (mogła dojść)
      const agreed = docHashes[this.b.name];       // stan sprzed wysyłki: nasłuch może go zmienić w trakcie
      const theirs = await checked(async (tx) => {
        const snap = await tx.get(this.ref());
        const raw = snap.exists() ? (snap.data() as Record<string, any>) : null;
        const cloud = raw ? remoteDocData(raw) : null;
        const hash = cloud ? itemHash(cloud) : null;
        if (raw && cloud && hash !== agreed && hash !== h && hash !== before?.hash && !this.blank(cloud)) return { raw, cloud, hash: hash! };
        this.sent = mine;
        tx.set(this.ref(), { ...local, _t: this.b.stamp() || Date.now(), _u: Date.now(), _s: serverTimestamp() });
        return null;
      });
      if (at !== epoch) return;
      if (theirs) {
        this.retry = 0;
        if (this.b.mergeFirst) { this.apply(theirs.cloud, theirs.hash, theirs.raw); if (this.localHash() !== theirs.hash) await this.pushOnce(true); }
        else if (this.mergeBoth(this.b.get(), theirs.cloud, 'local', theirs.raw)) await this.pushOnce(true);
        return;
      }
      if (this.sent === mine) this.agree(mine);
      markSync('push');
      this.retry = 0;
      ok();
    } catch (e) {
      if (!isOffline(e)) fail(e);
      this.retry = Math.min(this.retry + 1, 6);
      if (!this.stopped && !this.timer) this.timer = setTimeout(() => { this.timer = null; this.push(force).catch(() => {}); }, 1000 * 2 ** this.retry);
    }
  }

  stop() {
    this.stopped = true;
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

// Store'y, których synchronizacja przenosi tylko kawałek (wzory banku bez historii, 35 ostatnich dni ekranu).
const PARTLY_SYNCED = ['bank-queue-v1', 'screen-time-v1'];
/** Klucze, które nowy telefon dostaje w całości z synchronizacji, więc z kopii brać ich nie trzeba (cloudBackup restoreToNewPhone). */
export function syncedStoreKeys(): string[] {
  const all = [...bindings.map((b) => b.store), ...docBindings.flatMap((d) => d.stores)].map((s) => s.persist.getOptions().name ?? '');
  return [...new Set(all)].filter((k) => k && !PARTLY_SYNCED.includes(k));
}

/** Nazwy kolekcji synchronizacji pod users/{uid} — do usuwania konta (services/accountDelete.ts). */
export function syncCollectionNames(): string[] {
  return [...bindings.map((b) => b.name), 'sync_docs'];
}

/** Store, którego dane były uszkodzone, startuje pusty: bez starych skrótów synchronizacja pobierze całość z chmury. */
async function forgetBroken(): Promise<void> {
  const broken = new Set(await brokenKeys());
  if (!broken.size) return;
  const nameOf = (st: AnyStore) => st.persist.getOptions().name ?? '';
  await Promise.all(bindings.filter((b) => broken.has(nameOf(b.store))).map((b) => safeStorage.removeItem(colKey(b.name))));
  for (const d of docBindings) if (d.stores.some((st) => broken.has(nameOf(st)))) { delete docHashes[d.name]; delete docFields[d.name]; }
  saveDocHashes();
  await clearBroken();
}

/** Trwa usuwanie konta: nic nie może wystartować i wysłać danych od nowa (2026-12-31). */
let blocked = false;
export const blockCloudSync = (on: boolean): void => { blocked = on; if (on) stopCloudSync(); };
export const isCloudBlocked = (): boolean => blocked;

export async function startCloudSync(uid: string): Promise<void> {
  if (blocked) return;
  stopCloudSync();
  await setCloudNetwork(true);
  const gen = ++generation;
  const stores = new Set<AnyStore>([...bindings.map((b) => b.store), ...docBindings.flatMap((d) => d.stores)]);
  await Promise.all([...stores].map(hydrated));
  // Saldo: przeniesienie ze starego klucza musi się skończyć PRZED porównaniem.
  if (useBalanceStore.getState().offset == null) { const v = await getBalanceOffset(); if (v != null) useBalanceStore.setState({ offset: v }); }
  try { legacyDeletes = JSON.parse((await AsyncStorage.getItem(LEGACY_DELETES_KEY)) ?? '{}') ?? {}; } catch { legacyDeletes = {}; }
  await settled();
  await loadDocState();
  await forgetBroken();
  restored = (await AsyncStorage.getItem(RESTORED_KEY).catch(() => null)) != null;
  if (gen !== generation) return; // w międzyczasie wylogowanie / ponowny start
  useSyncStatus.setState({ state: 'connecting', error: null });
  const cols = bindings.map((b) => new CollectionSync(b, uid));
  const docs = docBindings.map((d) => new DocSync(d, uid));
  running = [...cols, ...docs];
  restoredLeft = restored ? running.length : 0;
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
  if (blocked) return;
  if (running.length) return pauseCloudSync();
  const gen = generation;
  await setCloudNetwork(true);
  const stores = new Set<AnyStore>([...bindings.map((b) => b.store), ...docBindings.flatMap((d) => d.stores)]);
  await Promise.all([...stores].map(hydrated));
  await settled();
  await loadDocState();
  await forgetBroken();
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

/**
 * Dane w telefonie właśnie podmieniono (przywrócenie kopii): stare skróty porównywałyby kopię z chwilą sprzed
 * przywrócenia i wszystko nowsze poszłoby do chmury jako usunięte. Bez nich start robi pełne scalenie: z kopii wraca
 * to, czego brakuje, a nowsze wpisy z chmury zostają (2026-12-26).
 */
export async function resetSyncState(fromBackup = true): Promise<void> {
  epoch++;
  docHashes = {}; docFields = {};
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('sync-col-v2:') || k === DOCS_KEY || k === DOC_FIELDS_KEY || k === LEGACY_DELETES_KEY || k === BROKEN_KEY);
  await AsyncStorage.multiRemove(keys);
  if (fromBackup) await AsyncStorage.setItem(RESTORED_KEY, '1'); // bez tego wygrywa chmura (nowy telefon)
}

/** Web, kilka kart: karta schowana ma w pamięci stare dane — przed użyciem wczytaj to, co zapisała druga. */
export async function reloadSyncedStores(only?: string): Promise<void> {
  const stores = new Set<AnyStore>([...bindings.map((b) => b.store), ...docBindings.flatMap((d) => d.stores)]);
  await Promise.all([...stores].map(async (s) => {
    const { name } = s.persist.getOptions();
    if (only && name !== only) return;
    if (!(await storeWritten(name))) return; // ta karta ma dane, których nie dało się zapisać — nie cofaj ich
    await s.persist.rehydrate();
  }));
}
