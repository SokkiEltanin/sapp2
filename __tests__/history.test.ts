import fs from 'fs';
import path from 'path';

jest.mock('react-native', () => ({ Platform: { OS: 'android', select: (o: any) => o.android ?? o.default }, Vibration: { vibrate: () => {} }, AppState: { addEventListener: () => ({ remove() {} }) } }));
const mockDisk = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {
  getItem: async (k: string) => mockDisk.get(k) ?? null, setItem: async (k: string, v: string) => { mockDisk.set(k, v); }, removeItem: async (k: string) => { mockDisk.delete(k); },
  multiSet: async (p: [string, string][]) => { for (const [k, v] of p) mockDisk.set(k, v); }, multiRemove: async (ks: string[]) => { for (const k of ks) mockDisk.delete(k); },
  multiGet: async (ks: string[]) => ks.map((k) => [k, mockDisk.get(k) ?? null]), getAllKeys: async () => [...mockDisk.keys()],
} }));

import { TRACKED, startHistory, undoFromHistory, logNotification, pruneHistory, clearHistory } from '@/services/history';
import { offerUndo, removeWithUndo, runUndo } from '@/services/undo';
import { hasNews, useHistoryStore } from '@/store/historyStore';
import { useBankQueue } from '@/store/bankQueueStore';
import { bankEntry } from '@/utils/bankEntry';
import { usePopupStore } from '@/store/popupStore';
import { useExpensesStore } from '@/store/expensesStore';
import { useVehiclesStore } from '@/store/vehiclesStore';

const tick = () => new Promise((r) => setTimeout(r, 15));
const list = () => useHistoryStore.getState().entries;
const X = (id: string) => ({ id, type: 'expense', amount: 10, date: '2026-12-29', note: id, tags: [], createdAt: '', updatedAt: '2026-12-29' }) as any;
let stop: () => void;

beforeAll(async () => { await tick(); stop = startHistory(); await tick(); });
afterAll(() => stop());
beforeEach(async () => { clearHistory(); useExpensesStore.setState({ expenses: [X('a'), X('b')] }); useHistoryStore.setState({ seenAt: 0 }); await tick(); });

test('usunięcie trafia do historii i cofa się po czasie, także z danych z dysku', async () => {
  removeWithUndo(useExpensesStore, 'expenses', X('a'), 'Usunięto: a');
  await tick();
  expect(list()).toMatchObject([{ kind: 'undo', title: 'Usunięto: a' }]);
  useExpensesStore.setState({ expenses: [...useExpensesStore.getState().expenses, X('c')] });
  expect([...mockDisk.keys()].filter((k) => k.startsWith('cache-undo-'))).toHaveLength(1);
  expect(await undoFromHistory(list()[0].id)).toBe('all');
  expect(useExpensesStore.getState().expenses.map((e) => e.id)).toEqual(['a', 'b', 'c']);
  expect(list()[0].done).toBe('all');
  await tick();
  expect([...mockDisk.keys()].filter((k) => k.startsWith('cache-undo-'))).toHaveLength(0);
  expect(await undoFromHistory(list()[0].id)).toBe('all'); // drugi raz nic nie rusza
  expect(useExpensesStore.getState().expenses).toHaveLength(3);
});

test('zmiana w dwóch miejscach naraz wraca razem', async () => {
  useVehiclesStore.setState({ vehicles: [{ id: 'v', name: 'Auto', fuelLog: [{ id: 'f' }], updatedAt: 1 }] as any });
  await tick();
  useVehiclesStore.setState({ vehicles: [{ id: 'v', name: 'Auto', fuelLog: [], updatedAt: 2 }] as any });
  useExpensesStore.setState({ expenses: [X('b')] });
  offerUndo('Usunięto tankowanie', () => {});
  await tick();
  expect(await undoFromHistory(list()[0].id)).toBe('all');
  expect(useVehiclesStore.getState().vehicles[0].fuelLog).toHaveLength(1);
  expect(useExpensesStore.getState().expenses).toHaveLength(2);
});

test('„Cofnij” z paska usuwa wpis; zmiana tylko w formularzu wpisu nie robi; zmiana w kilku krokach = odnośnik', async () => {
  removeWithUndo(useExpensesStore, 'expenses', X('a'), 'x');
  await tick();
  runUndo();
  expect(list()).toHaveLength(0);
  await tick();
  offerUndo('krok w formularzu', () => {});
  await tick();
  expect(list()).toHaveLength(0);
  offerUndo('Zatwierdzono: Sklep', () => {}, '/bank-history');
  await tick();
  expect(list()).toMatchObject([{ kind: 'link', data: { route: '/bank-history' } }]);
});

test('powiadomienia: raz, bez testowych, kropka do otwarcia, po dobie znikają, wyłącznik', async () => {
  const n = { id: 'bill', title: 'Prąd jutro', body: '120,00 zł', data: { route: 'subscriptions', due: 'x' } };
  await logNotification(n); await logNotification(n);
  await logNotification({ id: 't', title: 'Test', data: { route: 'alert-test' } });
  expect(list()).toMatchObject([{ kind: 'notif', title: 'Prąd jutro', data: { route: 'subscriptions' } }]);
  expect(hasNews(useHistoryStore.getState(), Date.now())).toBe(true);
  useHistoryStore.setState({ seenAt: Date.now() });
  expect(hasNews(useHistoryStore.getState(), Date.now())).toBe(false);
  useHistoryStore.setState({ entries: list().map((e) => ({ ...e, at: e.at - 25 * 3600_000 })) });
  pruneHistory();
  expect(list()).toHaveLength(0);
  usePopupStore.getState().setHistory(false);
  await logNotification(n);
  removeWithUndo(useExpensesStore, 'expenses', X('b'), 'x');
  await tick();
  expect(list()).toHaveLength(0);
  usePopupStore.getState().setHistory(true);
});

test('bank: wpis o godzinie płatności, stan na żywo, stare wiersze z synchronizacji bez wpisu', async () => {
  await tick();
  const at = Date.now() - 2 * 3600_000, b = useBankQueue.getState();
  b.enqueue({ amount: 45, store: 'Lidl', storeKey: 'lidl', currency: 'PLN', direction: 'expense', dateISO: new Date(at).toISOString(), tags: [], suggestedTags: [] } as any);
  expect(list()).toMatchObject([{ kind: 'notif', title: 'Lidl · 45,00 zł', at }]);
  const id = list()[0].data!.bankId, st = (has = true) => bankEntry(id, useBankQueue.getState(), () => has);
  expect(st()).toEqual({ status: 'czeka na zatwierdzenie', route: '/bank-review' });
  useBankQueue.getState().updateHistoryEntry(id, { expenseId: 'a' });
  useBankQueue.getState().remove(id);
  expect(st()).toEqual({ status: 'zapisane w Finansach', route: '/finances', expense: 'a' });
  expect(st(false).route).toBe('/bank-history');
  useBankQueue.getState().updateHistoryEntry(id, { undone: true });
  expect(st().status).toBe('cofnięte');
  useBankQueue.setState((s) => ({ history: [...s.history, { ...s.history[0], id: 'stary', at }] }));
  expect(list()).toHaveLength(1);
  useBankQueue.getState().addMissed('Bank', 'Płatność 12,00 zł', null, Date.now());
  expect(list()[0]).toMatchObject({ title: 'Nie rozpoznano płatności z banku', data: { route: 'bank-missed' } });
});

test('każdy store z „Cofnij” jest śledzony', () => {
  const root = path.join(__dirname, '..'), used = new Set<string>();
  const walk = (dir: string) => { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); if (f.isDirectory()) walk(p); else if (/\.tsx?$/.test(f.name)) for (const m of fs.readFileSync(p, 'utf8').matchAll(/removeWithUndo\((use\w+)/g)) used.add(m[1]); } };
  walk(path.join(root, 'src')); walk(path.join(root, 'app'));
  expect(used.size).toBeGreaterThan(8);
  expect([...used].filter((u) => !(u in TRACKED))).toEqual([]);
});
