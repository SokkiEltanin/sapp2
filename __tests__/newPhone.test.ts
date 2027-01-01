// 2027-01-01 — cała droga na nowy telefon: stary robi kopię i synchronizuje → nowy, pusty loguje się → „Przywróć” w przewodniku
// → porównanie każdego klucza. Firestore udawany (w pamięci), ten sam co w cloudSync.test.ts.
const mockDb = new Map<string, any>();
const mockListeners = new Map<string, ((snap: any) => void)[]>();
const mockWrites: string[] = [];
let mockNow = 1000;
const isDocPath = (p: string) => p.includes('/sync_docs/');
const mockColSnap = (col: string, changes: { id: string; type: string; data: any }[]) => ({
  docs: [...mockDb.entries()].filter(([k]) => k.startsWith(`${col}/`)).map(([k, v]) => ({ id: k.slice(col.length + 1), data: () => v, metadata: {} })),
  docChanges: () => changes.map((c) => ({ type: c.type, doc: { id: c.id, data: () => c.data, metadata: { hasPendingWrites: false } } })),
});
const mockDocSnap = (path: string) => ({ exists: () => mockDb.has(path), data: () => mockDb.get(path), metadata: { hasPendingWrites: false } });
const mockStore = (ref: string, d: any) => {
  const v = JSON.parse(JSON.stringify(d));
  if (d._s) { const at = ++mockNow; v._s = { toMillis: () => at }; }
  mockWrites.push(ref);
  mockDb.set(ref, v);
};
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/firebase', () => ({ db: {}, auth: { currentUser: { uid: 'u1' } }, withTimeout: (p: Promise<unknown>) => p }));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
jest.mock('expo-haptics', () => ({}));
jest.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...p: string[]) => p.join('/'),
  doc: (_db: unknown, ...p: string[]) => p.join('/'),
  query: (c: string, w: any) => (w ? Object.assign(new String(c), { w }) : c),
  where: (_f: any, _o: any, v: any) => v,
  getDoc: async (path: string) => mockDocSnap(path),
  getDocs: async (q: any) => ({ metadata: {}, docs: [...mockDb.entries()].filter(([k, v]) => k.startsWith(`${q}/`) && (v._s?.toMillis?.() ?? 0) > (q.w?.ms ?? 0)).map(([k, v]) => ({ id: k.slice(String(q).length + 1), data: () => v, metadata: {} })) }),
  Timestamp: { fromMillis: (ms: number) => ({ ms }) },
  serverTimestamp: () => ({ sentinel: true }),
  onSnapshot: (q: any, _o: unknown, cb: (s: any) => void) => {
    const path = String(q);
    mockListeners.set(path, [...(mockListeners.get(path) ?? []), cb]);
    setTimeout(() => {
      if (isDocPath(path)) cb(mockDocSnap(path));
      else {
        // Realny Firestore: pierwszy snapshot zapytania = wszystkie pasujące jako 'added'.
        const all = [...mockDb.entries()].filter(([k]) => k.startsWith(`${path}/`)).map(([k, v]) => ({ id: k.slice(path.length + 1), type: 'added', data: v }));
        cb(mockColSnap(path, all));
      }
    }, 0);
    return () => mockListeners.set(path, (mockListeners.get(path) ?? []).filter((x) => x !== cb));
  },
  deleteDoc: async (ref: string) => { mockDb.delete(ref); },
  setDoc: async (ref: string, data: any) => mockStore(ref, data),
  // Własne zapisy: w realnym Firestore wracają najpierw z hasPendingWrites: true
  // (pomijane), potem jako potwierdzone — to drugie odtwarzamy niżej.
  runTransaction: async (_db: unknown, fn: any) => {
    const ops: [string, any][] = [];
    const out = await fn({ get: async (p: string) => { return mockDocSnap(p); }, set: (r: string, d: any) => { ops.push([r, d]); } });
    for (const [r, d] of ops) mockStore(r, d);
    setTimeout(() => { for (const [r] of ops) { const i = r.lastIndexOf('/'); const path = r.slice(0, i); const id = r.slice(i + 1);
      for (const cb of mockListeners.get(path) ?? []) cb(mockColSnap(path, [{ id, type: 'modified', data: mockDb.get(r) }])); } }, 0);
    return out;
  },
  writeBatch: () => {
    const ops: [string, any][] = [];
    return {
      set: (ref: string, data: any) => ops.push([ref, data]),
      commit: async () => {
        for (const [r, d] of ops) mockStore(r, d);
        // Potwierdzony zapis wraca do słuchaczy kolekcji (hasPendingWrites: false).
        setTimeout(() => {
          for (const [r] of ops) {
            const i = r.lastIndexOf('/'); const path = r.slice(0, i); const id = r.slice(i + 1);
            for (const cb of mockListeners.get(path) ?? []) cb(mockColSnap(path, [{ id, type: 'modified', data: mockDb.get(r) }]));
          }
        }, 0);
      },
    };
  },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { startCloudSync, stopCloudSync } from '@/services/cloudSync';
import { autoBackupIfDue, findOldPhoneBackup, restoreToNewPhone, uploadBackup } from '@/services/cloudBackup';
import { pickOldPhoneBackup, shouldRestoreKey, DEVICE_KEYS } from '@/utils/backupSnapshot';
import { ALL_PERSISTED_STORES } from '@/store/allStores';
import { useExpensesStore } from '@/store/expensesStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useBankQueue } from '@/store/bankQueueStore';
import { useMoodReminderStore } from '@/store/moodReminderStore';
import { useDeviceCalendarStore } from '@/store/deviceCalendarStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useHealthStore } from '@/store/healthStore';
import { useScreenTimeStore } from '@/store/screenTimeStore';
import { useNumPadStore } from '@/store/numPadStore';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const at = '2026-12-01T10:00:00.000Z', later = '2026-12-20T10:00:00.000Z';
const exp = (id: string, updatedAt = at) => ({ id, type: 'expense' as const, amount: 10, date: '2026-12-01', note: '', tags: [], source: 'manual' as const, createdAt: at, updatedAt });
const fuel = (id: string) => ({ id, date: '2026-12-01', odometer: 1000, liters: 30, cost: 180, full: true });
const initial = ALL_PERSISTED_STORES.map((s) => [s, (s as any).getInitialState()] as const);

test('nowy telefon dostaje wszystko, a usunięte po kopii nie wraca', async () => {
  useOnboardingStore.setState({ done: true });
  useExpensesStore.setState({ expenses: Array.from({ length: 8 }, (_, i) => exp(`e${i}`)) as never });
  useCalendarStore.setState({ tasks: [{ id: 't1', title: 'Zadanie', status: 'pending', priority: 'normal', tags: [], createdAt: at, updatedAt: at }] as never });
  useVehiclesStore.setState({ vehicles: [{ id: 'v1', name: 'Auto', fuelLog: [fuel('f1'), fuel('f2')], maintenance: [], odometerLog: [], createdAt: Date.parse(at), updatedAt: Date.parse(at) }] as never });
  useBankQueue.setState({ enabled: true, history: [{ id: 'h1' }, { id: 'h2' }, { id: 'h3' }, { id: 'h4' }, { id: 'h5' }] as never });
  useMoodReminderStore.setState({ enabled: true, hour: 21, minute: 15 });
  useNumPadStore.setState({ mode: 'system' as never });
  useDeviceCalendarStore.setState({ ids: ['7'], chosen: true });
  useHealthStore.setState({ brand: 'samsung', connected: true });
  useScreenTimeStore.setState({ days: { '2026-09-01': { date: '2026-09-01', total: 60, apps: [] } } as never });
  await AsyncStorage.setItem('merchant_memory_v1', '{"lidl":{"tags":["Jedzenie"],"cleanAccepts":4}}');
  await wait(50);
  await startCloudSync('u1');
  await wait(900);
  await uploadBackup();
  // po zrobieniu kopii: skasowany wydatek i tankowanie, jeden nowy wydatek
  useExpensesStore.setState({ expenses: [...useExpensesStore.getState().expenses.filter((e) => e.id !== 'e0'), exp('nowy', later)] as never });
  useVehiclesStore.setState({ vehicles: useVehiclesStore.getState().vehicles.map((v) => ({ ...v, fuelLog: v.fuelLog.filter((f) => f.id !== 'f1'), updatedAt: Date.parse(later) })) as never });
  await wait(1200);
  stopCloudSync();
  await wait(50);

  // ── nowy telefon ──
  for (const [s, st] of initial) (s as any).setState(st, true);
  await wait(50);
  await AsyncStorage.clear();
  const meta = await findOldPhoneBackup();
  expect(meta?.summary.expenses).toBe(8);
  await autoBackupIfDue();
  expect((await findOldPhoneBackup())?.backupId).toBe(meta!.backupId); // przed końcem przewodnika automat nie wypiera starej kopii
  await startCloudSync('u1');
  await wait(20);
  await restoreToNewPhone(meta!);
  await wait(900);

  expect(useExpensesStore.getState().expenses.map((e) => e.id).sort()).toEqual(['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'nowy']);
  expect(useCalendarStore.getState().tasks).toHaveLength(1);
  expect(useVehiclesStore.getState().vehicles[0].fuelLog.map((f) => f.id)).toEqual(['f2']);
  expect(useBankQueue.getState().history).toHaveLength(5);
  expect(useMoodReminderStore.getState()).toMatchObject({ enabled: true, hour: 21, minute: 15 });
  expect(useNumPadStore.getState().mode).toBe('system');
  expect(useHealthStore.getState()).toMatchObject({ brand: 'samsung', connected: false }); // zgodę na zegarek daje się na nowym telefonie
  expect(Object.keys(useScreenTimeStore.getState().days)).toContain('2026-09-01');
  expect(await AsyncStorage.getItem('merchant_memory_v1')).toContain('cleanAccepts');
  expect(useDeviceCalendarStore.getState()).toMatchObject({ ids: [] }); // numery kalendarzy starego aparatu
  expect(useOnboardingStore.getState().done).toBe(false); // zostały zgody
  const cloud = [...mockDb.entries()].filter(([k]) => k.startsWith('users/u1/sync_expenses/') && !mockDb.get(k)._deleted);
  expect(cloud).toHaveLength(8);
  stopCloudSync();
}, 15000);

test('wybór kopii: pełniejsza odłożona wygrywa z pustą najnowszą, pusta nie jest proponowana', () => {
  const k = (backupId: string, expenses: number) => ({ backupId, summary: { expenses, mood: 0, tasks: 0, subscriptions: 0, vehicles: 0, parts: { expenses } } });
  expect(pickOldPhoneBackup(k('a', 0), k('b', 50))?.backupId).toBe('b');
  expect(pickOldPhoneBackup(k('a', 60), k('b', 50))?.backupId).toBe('a');
  expect(pickOldPhoneBackup(k('a', 0), null)).toBeNull();
  expect(pickOldPhoneBackup(null, null)).toBeNull();
  for (const d of DEVICE_KEYS) expect(shouldRestoreKey(d)).toBe(false);
});
