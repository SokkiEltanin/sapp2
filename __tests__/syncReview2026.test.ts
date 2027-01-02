// 2026-12-26 — przegląd synchronizacji: każda z tych sytuacji gubiła albo cofała dane (na udawanym Firestore).
/* eslint-disable import/first */
const mockDb = new Map<string, any>();
const mockListeners = new Map<string, ((snap: any) => void)[]>();
const mockWrites: string[] = [];
let mockNow = 1000;
const mockOffline = { on: false };
const mockSlow = { ms: 0 }; // opóźnienie zapisu dokumentu po odczycie
const isDocPath = (p: string) => p.includes('/sync_docs/');
const mockColSnap = (col: string, changes: any[]) => ({
  docs: [...mockDb.entries()].filter(([k]) => k.startsWith(`${col}/`)).map(([k, v]) => ({ id: k.slice(col.length + 1), data: () => v, metadata: {} })),
  docChanges: () => changes.map((c) => ({ type: c.type, doc: { id: c.id, data: () => c.data, metadata: { hasPendingWrites: false } } })),
});
const mockDocSnap = (path: string) => mockOffline.on
  ? ({ exists: () => false, data: () => undefined, metadata: { hasPendingWrites: false, fromCache: true } })
  : ({ exists: () => mockDb.has(path), data: () => mockDb.get(path), metadata: { hasPendingWrites: false, fromCache: false } });
const mockStore = (ref: string, d: any) => {
  const v = JSON.parse(JSON.stringify(d));
  if (d._s) { const at = ++mockNow; v._s = { toMillis: () => at }; }
  mockWrites.push(ref); mockDb.set(ref, v);
};
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/firebase', () => ({ db: {}, auth: { currentUser: { uid: 'u1' } }, withTimeout: (p: any) => p }));
jest.mock('expo-file-system/legacy', () => ({}));
jest.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...p: string[]) => p.join('/'),
  doc: (_db: unknown, ...p: string[]) => p.join('/'),
  query: (c: string, w: any) => ({ c, w }),
  where: (_f: any, _o: any, v: any) => v,
  Timestamp: { fromMillis: (ms: number) => ({ ms }) },
  serverTimestamp: () => ({ sentinel: true }),
  enableNetwork: async () => {}, disableNetwork: async () => {},
  getDoc: async (path: string) => mockDocSnap(path),
  getDocs: async (q: any) => ({ metadata: { fromCache: mockOffline.on }, docs: [...mockDb.entries()].filter(([k, v]) => k.startsWith(`${q.c}/`) && (v._s?.toMillis?.() ?? 0) > q.w.ms).map(([k, v]) => ({ id: k.slice(q.c.length + 1), data: () => v, metadata: {} })) }),
  onSnapshot: (q: any, _o: any, cb: (s: any) => void) => {
    const path = typeof q === 'string' ? q : q.c; const hw = typeof q === 'string' ? 0 : q.w.ms;
    mockListeners.set(path, [...(mockListeners.get(path) ?? []), cb]);
    setTimeout(() => {
      if (isDocPath(path)) cb(mockDocSnap(path));
      else {
        const all = [...mockDb.entries()].filter(([k, v]) => k.startsWith(`${path}/`) && (!hw || (v._s?.toMillis?.() ?? 0) > hw)).map(([k, v]) => ({ id: k.slice(path.length + 1), type: 'added', data: v }));
        cb({ ...mockColSnap(path, all), docs: all.map((d) => ({ id: d.id, data: () => d.data, metadata: {} })), metadata: { fromCache: mockOffline.on } });
      }
    }, 0);
    return () => mockListeners.set(path, (mockListeners.get(path) ?? []).filter((x) => x !== cb));
  },
  setDoc: async (ref: string, data: any) => mockStore(ref, data),
  runTransaction: async (_db: unknown, fn: any) => {
    const ops: [string, any][] = [];
    const out = await fn({ get: async (p: string) => { if (mockOffline.on) throw Object.assign(new Error('offline'), { code: 'unavailable' }); return mockDocSnap(p); }, set: (r: string, d: any) => { ops.push([r, d]); } });
    if (ops.some(([, d]) => d.tooBig)) throw Object.assign(new Error('exceeds the maximum allowed size'), { code: 'invalid-argument' });
    for (const [r, d] of ops) mockStore(r, d);
    if (mockSlow.ms) await new Promise((r) => setTimeout(r, mockSlow.ms)); // odpowiedź serwera wraca później
    setTimeout(() => { for (const [r] of ops) { const i = r.lastIndexOf('/'); const path = r.slice(0, i); const id = r.slice(i + 1);
      for (const cb of mockListeners.get(path) ?? []) cb(mockColSnap(path, [{ id, type: 'modified', data: mockDb.get(r) }])); } }, 0);
    return out;
  },
  writeBatch: () => {
    const ops: [string, any][] = [];
    return { set: (ref: string, data: any) => { ops.push([ref, data]); },
      commit: async () => { if (ops.some(([, d]) => d.tooBig)) throw Object.assign(new Error('exceeds the maximum allowed size'), { code: 'invalid-argument' }); for (const [r, d] of ops) mockStore(r, d);
        setTimeout(() => { for (const [r] of ops) { const i = r.lastIndexOf('/'); const path = r.slice(0, i); const id = r.slice(i + 1);
          for (const cb of mockListeners.get(path) ?? []) cb(mockColSnap(path, [{ id, type: 'modified', data: mockDb.get(r) }])); } }, 0); } };
  },
}));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { blockCloudSync, startCloudSync, stopCloudSync, pushPendingNow, reloadSyncedStores, useSyncStatus, watchEarlyExpenses } from '@/services/cloudSync';
import { useCalendarStore } from '@/store/calendarStore';
import { useExpensesStore } from '@/store/expensesStore';
import { useHealthStore } from '@/store/healthStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useBalanceStore } from '@/store/balanceStore';
import { useCollectionStore } from '@/store/collectionStore';
import { usePeopleStore } from '@/store/peopleStore';
import { useModulesStore } from '@/store/modulesStore';
import { useBudgetsStore } from '@/store/budgetsStore';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Czeka na warunek (do 5 s) — sztywne czasy zawodziły na obciążonej maszynie.
const until = async (ok: () => boolean) => { for (let i = 0; i < 250 && !ok(); i++) await wait(20); };
const srv = (d: any) => { const at = ++mockNow; return { ...d, _u: Date.now(), _s: { toMillis: () => at } }; };
const remote = (path: string, id: string, d: any) => { const v = srv(d); mockDb.set(`${path}/${id}`, v); for (const cb of mockListeners.get(path) ?? []) cb(mockColSnap(path, [{ id, type: 'modified', data: v }])); };
const E = 'users/u1/sync_expenses';
const e = (id: string, amount: number, at = '2026-11-13T10:00:00Z') => ({ id, type: 'expense', amount, date: '2026-11-13', note: id, tags: [], source: 'manual', createdAt: at, updatedAt: at });
jest.setTimeout(30000);
beforeEach(async () => {
  stopCloudSync(); mockOffline.on = false;
  mockDb.clear(); mockListeners.clear(); mockWrites.length = 0; await AsyncStorage.clear();
  useCalendarStore.setState({ tasks: [], events: [] }); useExpensesStore.setState({ expenses: [] });
  useVehiclesStore.setState({ vehicles: [] }); useBalanceStore.setState({ offset: 0 }); useBudgetsStore.setState({ budgets: [] });
  useHealthStore.setState({ today: null, history: {}, manualWeights: [], lastSyncedAt: null });
  useCollectionStore.setState({ healthLog: {}, manual: {}, confirmed: {}, cardsSeen: null, yearSeen: null, t: 0 });
});
afterEach(() => stopCloudSync());

test('dwie karty w przeglądarce: karta wczytuje dane drugiej, nic nie znika z chmury', async () => {
  useExpensesStore.setState({ expenses: [e('e1', 10)] as any });
  await startCloudSync('u1'); await wait(500); stopCloudSync(); await wait(30);
  const stale = useExpensesStore.getState().expenses;
  mockDb.set(`${E}/e2`, srv({ ...e('e2', 99), id: undefined }));
  await startCloudSync('u1'); await wait(500); stopCloudSync(); await wait(30);
  const disk = await AsyncStorage.getItem('expenses-store-v1');
  useExpensesStore.setState({ expenses: stale });              // pamięć starej karty
  await wait(20); await AsyncStorage.setItem('expenses-store-v1', disk!);
  await reloadSyncedStores();
  await startCloudSync('u1'); await wait(600);
  expect(mockDb.get(`${E}/e2`)._deleted).toBeUndefined();
  expect(useExpensesStore.getState().expenses.map((x) => x.id).sort()).toEqual(['e1', 'e2']);
});

test('pełna pamięć: nieudany zapis danych nie wygląda potem jak usunięcie', async () => {
  useExpensesStore.setState({ expenses: [e('e1', 10)] as any });
  await startCloudSync('u1'); await wait(600);
  const orig = AsyncStorage.setItem;
  (AsyncStorage as any).setItem = jest.fn(async (k: string, v: string) => { if (k === 'expenses-store-v1') throw new Error('QuotaExceeded'); return (orig as any)(k, v); });
  process.once('unhandledRejection', () => {});
  remote(E, 'e2', { ...e('e2', 99), id: undefined });
  await wait(500); stopCloudSync(); await wait(30);
  (AsyncStorage as any).setItem = orig;
  await useExpensesStore.persist.rehydrate(); // odświeżona strona
  expect(useExpensesStore.getState().expenses.map((x) => x.id)).toEqual(['e1']);
  await startCloudSync('u1'); await wait(600);
  expect(mockDb.get(`${E}/e2`)._deleted).toBeUndefined();
  expect(useExpensesStore.getState().expenses).toHaveLength(2);
});

test('zniknęła ponad połowa listy → pobierz z chmury, nie usuwaj', async () => {
  useExpensesStore.setState({ expenses: Array.from({ length: 30 }, (_, i) => e(`x${i}`, i)) as any });
  await startCloudSync('u1'); await wait(500); stopCloudSync(); await wait(30);
  useExpensesStore.setState({ expenses: [] });
  await startCloudSync('u1'); await wait(400);
  expect(useExpensesStore.getState().expenses).toHaveLength(30);
});

test('przywrócenie starej kopii: nowsze wpisy z chmury zostają, usunięte wracają', async () => {
  const { applyEntries, collectEntries } = require('@/services/cloudBackup');
  useExpensesStore.setState({ expenses: [e('e1', 10), e('old', 5)] as any }); await wait(20);
  const backup = await collectEntries();
  expect(Object.keys(backup)).not.toContain('data-owner-uid');
  await startCloudSync('u1'); await wait(600);
  useExpensesStore.setState({ expenses: [e('e1', 10), e('new', 50, '2026-12-01T10:00:00Z')] as any });
  await until(() => mockDb.get(`${E}/old`)?._deleted === true);
  expect(mockDb.get(`${E}/old`)._deleted).toBe(true);
  await applyEntries(backup); await wait(900);
  expect(mockDb.get(`${E}/new`)).toMatchObject({ amount: 50 });
  expect(useExpensesStore.getState().expenses.map((x) => x.id).sort()).toEqual(['e1', 'new', 'old']);
  expect(mockDb.get(`${E}/old`)._deleted).toBeUndefined();
  expect(await AsyncStorage.getItem('sync-restored')).toBeNull();
});

const V = 'users/u1/sync_vehicles';
const car = { id: 'v1', name: 'Auto', kind: 'car', maintenance: [], fuelLog: [], odometerLog: [], createdAt: 1, updatedAt: 1000 };
const serviceOnPc = () => mockDb.set(`${V}/v1`, srv({ ...car, id: undefined, maintenance: [{ id: 'mPC', label: 'Olej', date: '2026-12-01' }], updatedAt: Date.now() }));
test.each(['start', 'schowanie appki'])('auto: serwis z komputera i tankowanie z telefonu — oba zostają (%s)', async (how) => {
  useVehiclesStore.setState({ vehicles: [car] as any });
  await startCloudSync('u1'); await wait(500); stopCloudSync(); await wait(30);
  serviceOnPc();
  useVehiclesStore.getState().addFuelLog('v1', { date: '2026-12-02', liters: 40, km: 1 } as any);
  if (how === 'start') { await startCloudSync('u1'); await wait(900); } else await pushPendingNow('u1');
  const c = mockDb.get(`${V}/v1`);
  expect(c.maintenance).toHaveLength(1);
  expect(c.fuelLog).toHaveLength(1);
  expect(useVehiclesStore.getState().vehicles[0].maintenance).toHaveLength(1);
});

test('spóźniona starsza edycja nie wygrywa — chmura wraca do nowszej', async () => {
  useExpensesStore.setState({ expenses: [e('e1', 10)] as any });
  await startCloudSync('u1'); await wait(600);
  useExpensesStore.setState({ expenses: [e('e1', 11, '2026-11-13T11:00:00Z')] as any }); await wait(900);
  remote(E, 'e1', { ...e('e1', 999, '2026-11-13T10:30:00Z'), id: undefined }); await wait(900);
  expect(mockDb.get(`${E}/e1`).amount).toBe(11);
  expect(useExpensesStore.getState().expenses[0].amount).toBe(11);
});

test('zmiana offline starsza niż ta z drugiego urządzenia: zostaje nowsza', async () => {
  useExpensesStore.setState({ expenses: [e('e1', 10)] as any });
  await startCloudSync('u1'); await wait(500); stopCloudSync(); await wait(30);
  mockDb.set(`${E}/e1`, srv({ ...e('e1', 20, '2026-11-13T12:00:00Z'), id: undefined }));
  useExpensesStore.setState({ expenses: [e('e1', 15, '2026-11-13T11:00:00Z')] as any });
  await startCloudSync('u1'); await wait(600);
  expect(useExpensesStore.getState().expenses[0].amount).toBe(20);
  expect(mockDb.get(`${E}/e1`).amount).toBe(20);
});

const P = 'users/u1/sync_docs/prefs';
test('start bez sieci nie nadpisuje ustawień w chmurze', async () => {
  useBalanceStore.setState({ offset: 100 });
  await startCloudSync('u1'); await wait(300); stopCloudSync();
  mockDb.set(P, { ...mockDb.get(P), balanceOffset: 777 });
  mockOffline.on = true;
  await startCloudSync('u1'); await wait(300);
  expect(mockDb.get(P).balanceOffset).toBe(777);
});

test('ustawienia zmienione po obu stronach: każde pole z tej strony, która je zmieniła', async () => {
  useBalanceStore.setState({ offset: 100 });
  await startCloudSync('u1'); await wait(300); stopCloudSync();
  mockDb.set(P, { ...mockDb.get(P), balanceOffset: 777 });
  usePeopleStore.setState({ people: [{ id: 'p1', name: 'Test' }] as any });
  await startCloudSync('u1'); await wait(300);
  expect(mockDb.get(P)).toMatchObject({ balanceOffset: 777, people: [{ id: 'p1' }] });
  expect(useBalanceStore.getState().offset).toBe(777);
});

// 2026-12-31: auto, praca, opłaty i zadania brały zwykłe pola w całości z nowszej strony.
test('auto: data sprzedaży z telefonu bez sieci zostaje, choć komputer potem tankuje', async () => {
  useVehiclesStore.setState({ vehicles: [car] as any });
  await startCloudSync('u1'); await wait(500); stopCloudSync(); await wait(30);
  useVehiclesStore.setState({ vehicles: [{ ...car, soldOn: '2026-12-30', updatedAt: Date.now() }] as any });
  await wait(20);
  mockDb.set(`${V}/v1`, srv({ ...car, id: undefined, fuelLog: [{ id: 'fPC', date: '2026-12-31', liters: 40 }], updatedAt: Date.now() }));
  await startCloudSync('u1'); await wait(900);
  expect(useVehiclesStore.getState().vehicles[0]).toMatchObject({ soldOn: '2026-12-30', fuelLog: [{ id: 'fPC' }] });
  expect(mockDb.get(`${V}/v1`)).toMatchObject({ soldOn: '2026-12-30', fuelLog: [{ id: 'fPC' }] });
});

test('zmiana z ostatnich 300 ms nie ginie, gdy w tym czasie przyjdzie coś z chmury', async () => {
  useVehiclesStore.setState({ vehicles: [car] as any });
  await startCloudSync('u1'); await wait(500);
  useVehiclesStore.getState().addFuelLog('v1', { date: '2026-12-02', liters: 40, km: 1 } as any);
  await wait(20);
  remote(V, 'v1', { ...car, id: undefined, maintenance: [{ id: 'mPC', label: 'Olej', date: '2026-12-01' }], updatedAt: Date.now() });
  await wait(1200);
  expect(useVehiclesStore.getState().vehicles[0]).toMatchObject({ fuelLog: [{ liters: 40 }], maintenance: [{ id: 'mPC' }] });
});

test('w trakcie usuwania konta synchronizacja nie wystartuje i nic nie wyśle', async () => {
  useExpensesStore.setState({ expenses: [e('a', 1)] as any });
  blockCloudSync(true);
  try { await startCloudSync('u1'); await pushPendingNow('u1'); await wait(500); expect(mockDb.size).toBe(0); } finally { blockCloudSync(false); }
});

test('wydatek: kwota z telefonu bez sieci i kategoria z komputera — zostaje jedno i drugie', async () => {
  useExpensesStore.setState({ expenses: [e('a', 10), e('b', 5)] as any });
  await startCloudSync('u1'); await wait(500);
  mockOffline.on = true;
  useExpensesStore.getState().updateExpense('a', { amount: 99 } as any);
  await wait(1900); // baza na dysku, choć zmiana jeszcze nie wysłana
  expect(Object.keys(JSON.parse((await AsyncStorage.getItem('sync-col-v2:sync_expenses'))!).subs)).toEqual(['a']);
  stopCloudSync(); mockOffline.on = false;
  await wait(20);
  mockDb.set(`${E}/a`, srv({ ...e('a', 10), id: undefined, expenseCategory: 'dom', updatedAt: new Date().toISOString() }));
  await startCloudSync('u1'); await until(() => mockDb.get(`${E}/a`).amount === 99); await wait(100);
  expect(useExpensesStore.getState().expenses.find((x) => x.id === 'a')).toMatchObject({ amount: 99, expenseCategory: 'dom' });
  expect(mockDb.get(`${E}/a`)).toMatchObject({ amount: 99, expenseCategory: 'dom' });
});

test('nowy wpis: skróty na dysku zaraz po wysłaniu (usunięty chwilę później nie wróci po ubiciu appki)', async () => {
  await startCloudSync('u1'); await wait(300);
  useExpensesStore.setState({ expenses: [e('n', 1)] as any });
  await until(() => mockDb.has(`${E}/n`)); await wait(150);
  expect(JSON.parse((await AsyncStorage.getItem('sync-col-v2:sync_expenses'))!).hashes).toHaveProperty('n');
});

test('waga usunięta na telefonie nie wraca, gdy komputer dodał inną', async () => {
  const H = 'users/u1/sync_docs/health';
  const w = (kg: number, at: string) => ({ date: '2026-11-13', kg, at });
  useHealthStore.setState({ today: null, history: {}, manualWeights: [w(80, 'a'), w(800, 'b')] as any, lastSyncedAt: '2026-11-13T08:00:00Z' });
  await startCloudSync('u1'); await wait(300); stopCloudSync();
  mockDb.set(H, { ...mockDb.get(H), manualWeights: [w(80, 'a'), w(800, 'b'), w(79, 'c')] });
  useHealthStore.setState({ manualWeights: [w(80, 'a')] as any });
  await startCloudSync('u1'); await wait(400);
  expect(useHealthStore.getState().manualWeights.map((x: any) => x.kg)).toEqual([80, 79]);
});

test('waga wpisana na komputerze zostaje, gdy telefon doda kroki', async () => {
  const H = 'users/u1/sync_docs/health';
  useHealthStore.setState({ today: { date: '2026-11-13', steps: 100 } as any, history: {}, manualWeights: [], lastSyncedAt: '2026-11-13T08:00:00Z' });
  await startCloudSync('u1'); await wait(300); stopCloudSync();
  mockDb.set(H, { ...mockDb.get(H), manualWeights: [{ date: '2026-11-13', kg: 80, at: 'x' }] });
  useHealthStore.getState().setToday({ date: '2026-11-13', steps: 200 } as any);
  await startCloudSync('u1'); await wait(300);
  expect(mockDb.get(H)).toMatchObject({ manualWeights: [{ kg: 80 }], today: { steps: 200 } });
  expect(useHealthStore.getState().manualWeights).toHaveLength(1);
});

test('rekord wpisany na komputerze zostaje, choć telefon dopisuje kroki później', async () => {
  const C = 'users/u1/sync_docs/collection';
  useCollectionStore.getState().absorbHealth({ '2026-11-12': { steps: 5 } } as any);
  await startCloudSync('u1'); await wait(300); stopCloudSync();
  mockDb.set(C, { ...mockDb.get(C), manual: { steps: { value: 43000 } }, tm: Date.now(), _t: Date.now() });
  await wait(20);
  useCollectionStore.getState().absorbHealth({ '2026-11-13': { steps: 6 } } as any);
  await startCloudSync('u1'); await wait(300);
  expect(mockDb.get(C).manual).toEqual({ steps: { value: 43000 } });
  expect(Object.keys(mockDb.get(C).healthLog)).toHaveLength(2);
});

test('jeden za duży element nie blokuje reszty', async () => {
  useExpensesStore.setState({ expenses: [e('e1', 1), { ...e('big', 2), tooBig: true }, e('e3', 3)] as any });
  await startCloudSync('u1'); await wait(600);
  expect(mockDb.get(`${E}/e1`)).toBeTruthy();
  expect(mockDb.get(`${E}/e3`)).toBeTruthy();
  expect(useSyncStatus.getState().skipped).toEqual({ big: 'big' });
  expect(useSyncStatus.getState().pending.sync_expenses).toBe(0);
});

// 2026-12-27 — zapis bez zasięgu nie może nadpisać tego, co w tym czasie zrobiło drugie urządzenie.
test('tankowanie wpisane bez zasięgu nie kasuje serwisu z komputera', async () => {
  const V = 'users/u1/sync_vehicles';
  const car = { id: 'v1', name: 'Auto', fuelLog: [], maintenance: [], odometerLog: [], partIntervals: {}, createdAt: 1, updatedAt: 1 };
  useVehiclesStore.setState({ vehicles: [car] as any });
  await startCloudSync('u1'); await until(() => !!mockDb.get(`${V}/v1`)); await wait(400);
  mockOffline.on = true;
  useVehiclesStore.setState({ vehicles: [{ ...useVehiclesStore.getState().vehicles[0], fuelLog: [{ id: 'f1', liters: 40 }], updatedAt: 200 }] as any });
  await wait(700);
  expect(mockDb.get(`${V}/v1`).fuelLog ?? []).toHaveLength(0); // bez sieci nic nie wisi w kolejce SDK
  mockDb.set(`${V}/v1`, srv({ ...car, id: undefined, maintenance: [{ id: 's1', label: 'Olej', date: '2026-12-01' }], updatedAt: 100 }));
  mockOffline.on = false;
  await until(() => (mockDb.get(`${V}/v1`).fuelLog ?? []).length === 1);
  expect(mockDb.get(`${V}/v1`).maintenance.map((x: any) => x.id)).toEqual(['s1']);
  expect(useVehiclesStore.getState().vehicles[0].maintenance).toHaveLength(1);
});

test('saldo zmienione na komputerze zostaje, gdy telefon bez zasięgu dodał osobę', async () => {
  const P = 'users/u1/sync_docs/prefs';
  useBalanceStore.setState({ offset: 100 }); usePeopleStore.setState({ people: [] });
  await startCloudSync('u1'); await until(() => mockDb.get(P)?.balanceOffset === 100); await wait(300);
  mockOffline.on = true;
  usePeopleStore.setState({ people: [{ id: 'p1', name: 'Test' }] as any });
  await wait(1300);
  mockDb.set(P, srv({ ...mockDb.get(P), balanceOffset: 777 }));
  mockOffline.on = false;
  await until(() => (mockDb.get(P)?.people ?? []).length === 1);
  expect(mockDb.get(P).balanceOffset).toBe(777);
  expect(useBalanceStore.getState().offset).toBe(777);
});

test('cofnięta zmiana zostaje cofnięta, choć poprzedni zapis jeszcze trwa (2026-12-27)', async () => {
  const P = 'users/u1/sync_docs/prefs';
  useBalanceStore.setState({ offset: 100 });
  await startCloudSync('u1'); await until(() => mockDb.get(P)?.balanceOffset === 100); await wait(300);
  mockSlow.ms = 1500;
  useBalanceStore.setState({ offset: 200 }); await until(() => mockDb.get(P)?.balanceOffset === 200);
  useBalanceStore.setState({ offset: 100 }); usePeopleStore.getState().add('Ania');
  await until(() => mockDb.get(P)?.balanceOffset === 100); mockSlow.ms = 0;
  expect([useBalanceStore.getState().offset, mockDb.get(P).balanceOffset]).toEqual([100, 100]);
});

test('ta sama wymiana na dwóch urządzeniach: nowsza data zostaje, druga w historii (2026-12-27)', async () => {
  const { useReplacementsStore } = require('@/store/replacementsStore');
  const R = 'users/u1/sync_replacements';
  const it = { id: 'r1', name: 'Filtr', every: 1, unit: 'month', lastDate: '2026-11-01', history: [], createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-01T10:00:00Z' };
  useReplacementsStore.setState({ items: [it] });
  await startCloudSync('u1'); await until(() => mockDb.has(`${R}/r1`)); await wait(300);
  mockDb.set(`${R}/r1`, srv({ ...it, id: undefined, lastDate: '2026-12-21', history: ['2026-11-01'], updatedAt: '2026-12-21T10:00:00Z' })); // komputer; nasłuch jeszcze milczy
  useReplacementsStore.setState({ items: [{ ...it, lastDate: '2026-12-20', history: ['2026-11-01'], updatedAt: '2026-12-20T10:00:00Z' }] });
  await until(() => mockDb.get(`${R}/r1`).history.length === 2);
  expect(mockDb.get(`${R}/r1`)).toMatchObject({ lastDate: '2026-12-21', history: ['2026-12-20', '2026-11-01'] });
});

test('poprawka bez zasięgu nie przywraca wydatku usuniętego potem na drugim urządzeniu (2027-01-01)', async () => {
  useExpensesStore.setState({ expenses: [e('a', 10), e('b', 5)] as any });
  await startCloudSync('u1'); await until(() => mockDb.has(`${E}/b`)); await wait(100);
  mockOffline.on = true;
  useExpensesStore.getState().updateExpense('a', { amount: 99 } as any);
  useExpensesStore.getState().updateExpense('b', { amount: 77 } as any);
  await wait(700);
  stopCloudSync(); mockOffline.on = false;
  mockDb.set(`${E}/a`, { ...srv({ _deleted: true }), _u: Date.now() + 5 });          // usunięty PO poprawce
  mockDb.set(`${E}/b`, { ...srv({ _deleted: true }), _u: Date.now() - 60_000 });     // usunięty PRZED poprawką
  await startCloudSync('u1'); await until(() => mockDb.get(`${E}/b`).amount === 77); await wait(200);
  expect(useExpensesStore.getState().expenses.map((x) => [x.id, x.amount])).toEqual([['b', 77]]);
  expect(mockDb.get(`${E}/a`)._deleted).toBe(true);
});

test('appka zamknięta zaraz po zmianie kwoty: zmiana kategorii z komputera jej nie kasuje (2027-01-01)', async () => {
  useExpensesStore.setState({ expenses: [e('a', 10)] as any });
  await startCloudSync('u1'); await until(() => mockDb.has(`${E}/a`)); await wait(300);
  useExpensesStore.getState().updateExpense('a', { amount: 99 } as any);
  await wait(20); stopCloudSync(); // w ciągu 300 ms od zmiany
  mockDb.set(`${E}/a`, srv({ ...e('a', 10), id: undefined, expenseCategory: 'dom', updatedAt: new Date(Date.now() + 50).toISOString() }));
  await startCloudSync('u1'); await until(() => mockDb.get(`${E}/a`).amount === 99); await wait(100);
  expect(useExpensesStore.getState().expenses[0]).toMatchObject({ amount: 99, expenseCategory: 'dom' });
});

test('pierwsze wyłączenie modułu na komputerze nie jest odkręcane przez telefon z domyślnymi ustawieniami (2027-01-01)', async () => {
  const U = 'users/u1/sync_docs/ui', on = { ...useModulesStore.getState().on };
  await startCloudSync('u1'); await wait(100);
  mockDb.set(U, { modules: { ...on, vehicles: false } });
  for (const cb of mockListeners.get(U) ?? []) cb(mockDocSnap(U));
  await wait(1300);
  expect(useModulesStore.getState().on.vehicles).toBe(false);
  expect(mockDb.get(U).modules.vehicles).toBe(false);
  useModulesStore.setState({ on: on as any });
});

test('poprawka zrobiona tuż po przyjściu wydatku nie kasuje kategorii zmienionej w tym czasie gdzie indziej (2027-01-01)', async () => {
  await startCloudSync('u1'); await wait(100);
  const at = (ms: number) => new Date(Date.now() + ms).toISOString();
  remote(E, 'n1', { ...e('n1', 10, at(-5000)), id: undefined });
  await until(() => useExpensesStore.getState().expenses.some((x) => x.id === 'n1'));
  useExpensesStore.getState().updateExpense('n1', { amount: 99 } as any); // od razu, przed upływem 300 ms
  remote(E, 'n1', { ...e('n1', 10, at(-1000)), id: undefined, expenseCategory: 'dom' });
  await until(() => mockDb.get(`${E}/n1`).amount === 99); await wait(100);
  expect(useExpensesStore.getState().expenses.find((x) => x.id === 'n1')).toMatchObject({ amount: 99, expenseCategory: 'dom' });
  expect(mockDb.get(`${E}/n1`)).toMatchObject({ amount: 99, expenseCategory: 'dom' });
});

test('moduł włączony z powrotem bez zasięgu zostaje włączony, a cudzy powrót do domyślnych nie jest odkręcany (2027-01-01)', async () => {
  const U = 'users/u1/sync_docs/ui', on = { ...useModulesStore.getState().on };
  useModulesStore.setState({ on: { ...on, vehicles: false } as any });
  await startCloudSync('u1'); await until(() => mockDb.get(U)?.modules?.vehicles === false); await wait(100);
  stopCloudSync();
  useModulesStore.setState({ on: on as any }); // tutaj włączony, zanim wrócił zasięg
  await startCloudSync('u1'); await until(() => mockDb.get(U).modules.vehicles === true); await wait(100);
  expect(useModulesStore.getState().on.vehicles).toBe(true);
  useModulesStore.setState({ on: { ...on, vehicles: false } as any });
  await until(() => mockDb.get(U).modules.vehicles === false); await wait(100);
  stopCloudSync();
  mockDb.set(U, { ...mockDb.get(U), modules: on }); // włączony na drugim urządzeniu
  await startCloudSync('u1'); await wait(300);
  expect(useModulesStore.getState().on.vehicles).toBe(true);
  expect(mockDb.get(U).modules.vehicles).toBe(true);
});

// 2027-01-02 — przegląd danych.
test('płatność z banku dopisana, zanim ruszy synchronizacja, nie kasuje kategorii wpisanej na komputerze', async () => {
  useExpensesStore.setState({ expenses: [e('e1', 92.4)] as any });
  await startCloudSync('u1'); await until(() => mockDb.has(`${E}/e1`)); await wait(300); stopCloudSync(); await wait(50);
  const off = watchEarlyExpenses();
  mockDb.set(`${E}/e1`, srv({ ...e('e1', 92.4, '2026-11-14T10:00:00Z'), expenseCategory: 'zdrowie' }));
  useExpensesStore.getState().updateExpense('e1', { bankMatched: true } as any);
  await startCloudSync('u1'); await until(() => mockDb.get(`${E}/e1`).bankMatched === true); await wait(300); off();
  expect(mockDb.get(`${E}/e1`)).toMatchObject({ bankMatched: true, expenseCategory: 'zdrowie' });
  expect(useExpensesStore.getState().expenses[0]).toMatchObject({ bankMatched: true, expenseCategory: 'zdrowie' });
});
