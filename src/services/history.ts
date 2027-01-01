import AsyncStorage from '@react-native-async-storage/async-storage';
import { safeStorage, storeWritten } from './safeStorage';
import { dismissUndo, onUndo, useUndoStore } from './undo';
import { usePopupStore } from '@/store/popupStore';
import { freshEntries, HISTORY_MAX, useHistoryStore, type HistoryEntry } from '@/store/historyStore';
import { diff, undo, type Patch } from '@/utils/undoPatch';
import { bankTitle } from '@/utils/bankEntry';
import { useBankQueue } from '@/store/bankQueueStore';
import { useBudgetsStore } from '@/store/budgetsStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useCategoriesStore } from '@/store/categoriesStore';
import { useCategoryRulesStore } from '@/store/categoryRulesStore';
import { useExpensesStore } from '@/store/expensesStore';
import { useGoodThingsStore } from '@/store/goodThingsStore';
import { useHealthStore } from '@/store/healthStore';
import { useMoodStore } from '@/store/moodStore';
import { useNotesStore } from '@/store/notesStore';
import { usePeopleStore } from '@/store/peopleStore';
import { useReplacementsStore } from '@/store/replacementsStore';
import { useSubscriptionsStore } from '@/store/subscriptionsStore';
import { useTagPrefsStore } from '@/store/tagPrefsStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useWarrantyStore } from '@/store/warrantyStore';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { useWorkStore } from '@/store/workStore';

/**
 * Dzwoneczek (2026-12-29, user: „żeby można było wrócić do powiadomienia, cofnąć akcję do 24 h”).
 * Nic nie trzeba dopisywać przy nowym „Cofnij”: każde `offerUndo` samo trafia do historii. Zmiany store'ów z tego samego obiegu
 * (`burst`) idą przez `diff` do danych, które przetrwają zamknięcie appki. Nowy store, który ma „Cofnij” → dopisz do TRACKED
 * (pilnuje __tests__/history.test.ts).
 */
type Store = { getState: () => any; setState: (p: any) => void; subscribe: (cb: (s: any, p: any) => void) => () => void; persist: any };
export const TRACKED: Record<string, Store> = {
  useBankQueue, useBudgetsStore, useCalendarStore, useCategoriesStore, useCategoryRulesStore, useExpensesStore, useGoodThingsStore, useHealthStore,
  useMoodStore, useNotesStore, usePeopleStore, useReplacementsStore, useSubscriptionsStore, useTagPrefsStore, useVehiclesStore, useWarrantyStore, useWellbeingStore, useWorkStore,
} as unknown as Record<string, Store>;

type BankState = ReturnType<typeof useBankQueue.getState>;
const KEY = 'cache-undo-';
const on = () => usePopupStore.getState().history;
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;

let burst = new Map<string, Record<string, { b: unknown; a: unknown }>>();
let offered: { undoId: number; label: string; open?: string } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const shown = new Map<number, string>(); // pasek „Cofnij” → wpis w historii

function flush() {
  timer = null;
  const changes = burst, off = offered;
  burst = new Map(); offered = null;
  if (!off || !on()) return;
  if (off.open === '') return; // już widać w innym wpisie
  if (off.open) { shown.set(off.undoId, add({ kind: 'link', title: off.label, data: { route: off.open } })); return; }
  const patches: Record<string, Patch> = {};
  for (const [name, keys] of changes) {
    const k: Record<string, Patch> = {};
    for (const [key, x] of Object.entries(keys)) { const p = diff(x.b, x.a); if (p) k[key] = p; }
    if (Object.keys(k).length) patches[name] = { k };
  }
  if (!Object.keys(patches).length) return; // zmiana tylko w otwartym formularzu — nie ma czego cofać później
  const id = add({ kind: 'undo', title: off.label });
  shown.set(off.undoId, id);
  void safeStorage.setItem(KEY + id, JSON.stringify(patches)).catch(() => {});
}
const later = () => { timer ??= setTimeout(flush, 0); };

function setEntries(next: HistoryEntry[]) {
  const cur = useHistoryStore.getState().entries, keep = new Set(next.map((e) => e.id));
  for (const e of cur) if (e.kind === 'undo' && !keep.has(e.id)) void safeStorage.removeItem(KEY + e.id);
  useHistoryStore.setState({ entries: next });
}
function add(e: Omit<HistoryEntry, 'id' | 'at'>, at = Date.now()): string {
  const id = newId();
  const list = freshEntries([{ ...e, id, at }, ...useHistoryStore.getState().entries], Date.now()).sort((x, y) => y.at - x.at);
  setEntries(list.slice(0, HISTORY_MAX));
  return id;
}

/** Złapane z banku (2026-12-29): wpis o godzinie płatności; co z nią dalej, mówi kolejka (utils/bankEntry.ts). */
function logBank(s: BankState, p: BankState): void {
  const now = Date.now(), old = new Set((p.history ?? []).map((h) => h.id));
  const time = (iso: string | undefined, or: number) => { const t = Date.parse(iso ?? ''); return t > 0 && t <= now ? t : or; };
  // Synchronizacja i „Cofnij” potrafią dołożyć stare wiersze historii: nowe = zapisane przed chwilą.
  for (const h of s.history ?? []) {
    if (old.has(h.id) || now - h.at > 60_000) continue;
    add({ kind: 'notif', title: bankTitle(h), data: { route: 'bank', bankId: h.id } }, time(s.pending.find((x) => x.id === h.id)?.dateISO, h.at));
  }
  const was = new Set((p.missed ?? []).map((m) => m.at + m.text));
  if ((s.missed?.length ?? 0) > (p.missed?.length ?? 0) || s.missed?.[0]?.at !== p.missed?.[0]?.at) {
    const m = s.missed?.[0];
    if (m && !was.has(m.at + m.text)) add({ kind: 'notif', title: 'Nie rozpoznano płatności z banku', body: m.text, data: { route: 'bank-missed' } }, time(m.at, now));
  }
}

/** Usuwa wpisy starsze niż doba (i ich dane). */
export function pruneHistory(): void {
  const cur = useHistoryStore.getState().entries, next = freshEntries(cur, Date.now());
  if (next.length !== cur.length) setEntries(next);
}
export const clearHistory = () => setEntries([]);

export function startHistory(): () => void {
  const subs = Object.entries(TRACKED).map(([name, st]) => st.subscribe((s, p) => {
    if (!on() || !st.persist.hasHydrated()) return;
    if (name === 'useBankQueue' && (s.history !== p.history || s.missed !== p.missed)) logBank(s, p);
    for (const key of Object.keys(s)) {
      if (s[key] === p[key] || typeof s[key] === 'function') continue;
      const keys = burst.get(name) ?? {};
      keys[key] = { b: keys[key] ? keys[key].b : p[key], a: s[key] };
      burst.set(name, keys);
      later();
    }
  }));
  subs.push(onUndo({
    offered: (undoId, label, open) => { offered = { undoId, label, open }; later(); },
    ran: (undoId) => {
      const id = shown.get(undoId);
      if (id) setEntries(useHistoryStore.getState().entries.filter((e) => e.id !== id));
    },
  }));
  void (async () => {
    if (!useHistoryStore.persist.hasHydrated()) await useHistoryStore.persist.rehydrate();
    pruneHistory();
    const ids = new Set(useHistoryStore.getState().entries.map((e) => KEY + e.id)), now = Date.now();
    for (const k of await AsyncStorage.getAllKeys()) {
      if (k.startsWith(KEY) && !k.includes('__c') && !ids.has(k) && now - parseInt(k.slice(KEY.length, -4), 36) > 60_000) await safeStorage.removeItem(k);
    }
  })().catch(() => {});
  return () => { for (const u of subs) u(); if (timer) clearTimeout(timer); timer = null; burst = new Map(); offered = null; };
}

/** „Cofnij” z historii. Rusza tylko to, co od tamtej pory się nie zmieniło. */
export async function undoFromHistory(id: string): Promise<HistoryEntry['done']> {
  const e = useHistoryStore.getState().entries.find((x) => x.id === id);
  if (!e || e.kind !== 'undo' || e.done) return e?.done;
  let patches: Record<string, Patch> = {};
  try { patches = JSON.parse((await safeStorage.getItem(KEY + id)) ?? '{}'); } catch { /* uszkodzone = nic do cofnięcia */ }
  if (useHistoryStore.getState().entries.find((x) => x.id === id)?.done) return undefined; // drugie stuknięcie w trakcie odczytu
  let hit = false, miss = false;
  for (const [name, p] of Object.entries(patches)) {
    const st = TRACKED[name];
    if (!st) continue;
    if (!st.persist.hasHydrated()) await st.persist.rehydrate();
    const r = undo(st.getState(), p);
    if (r.hit) st.setState(Object.fromEntries(Object.keys((p as { k: object }).k).map((key) => [key, (r.value as any)[key]])));
    hit ||= r.hit; miss ||= r.miss;
  }
  if ([...shown].some(([u, x]) => x === id && u === useUndoStore.getState().id)) dismissUndo(); // pasek z tym samym cofnięciem
  const done = !hit ? 'none' as const : miss ? 'part' as const : 'all' as const;
  useHistoryStore.setState((s) => ({ entries: s.entries.map((x) => (x.id === id ? { ...x, done } : x)) }));
  void safeStorage.removeItem(KEY + id);
  return done;
}

const NOTIF_KEYS = ['route', 'vehicleId', 'taskId', 'moodDate', 'ask', 'budget', 'warranty'];
const NOTIF_ROUTES = new Set(['subscriptions', 'replacements', 'vehicles', 'finances', 'health', 'daily', 'tasks']);
type Notif = { id?: string; title?: string; body?: string; data?: Record<string, unknown> };
/** Powiadomienie właśnie się pokazało (też przy zamkniętej appce). Testowe i alarm bez wpisu. */
export async function logNotification(n: Notif | undefined): Promise<void> {
  if (!n?.title || typeof n.data?.route !== 'string' || !NOTIF_ROUTES.has(n.data.route)) return;
  for (const st of [usePopupStore, useHistoryStore] as unknown as Store[]) if (!st.persist.hasHydrated()) await st.persist.rehydrate();
  if (!on()) return;
  const now = Date.now(), plain = (s: string) => s.replace(/<[^>]+>/g, '');
  // To samo zdarzenie potrafi przyjść dwa razy (w tle i po wznowieniu).
  if (useHistoryStore.getState().entries.some((e) => e.kind === 'notif' && e.title === plain(n.title!) && e.body === (n.body ? plain(n.body) : undefined) && now - e.at < 5 * 60_000)) return;
  const data = Object.fromEntries(NOTIF_KEYS.filter((k) => typeof n.data![k] === 'string').map((k) => [k, n.data![k] as string]));
  add({ kind: 'notif', title: plain(n.title), body: n.body ? plain(n.body) : undefined, data });
  await storeWritten('cache-history-v1');
}
