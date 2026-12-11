import AsyncStorage from '@react-native-async-storage/async-storage';

// Rejestr pracy appki (2026-12-11, user: „Sapp zjada baterię — dodaj rejestr, co robi, porównamy z Samsungiem”).
// Lekki dziennik w AsyncStorage (wspólny dla appki i JS uruchamianego w tle): kiedy appka była na ekranie,
// kiedy JS żył w tle (tyknięcie co 5 min z poziomem baterii), zadanie w tle i jego kroki, nasłuch chmury
// po zejściu w tło, powiadomienia obsłużone w tle, starty JS. Zapis zbiorczy co kilka sekund.
export type BgKind = 'ekran' | 'tlo' | 'zadanie' | 'krok' | 'chmura' | 'powiadomienie' | 'start';
export interface BgEntry { t: number; k: BgKind; l: string; ms?: number; b?: number }

const KEY = 'bg-activity-v1';
const KEEP_MS = 4 * 86400000;
const MAX = 3000;
let pending: BgEntry[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

export function bgLog(k: BgKind, l: string, ms?: number, b?: number, t: number = Date.now()): void {
  pending.push({ t, k, l, ...(ms != null ? { ms: Math.round(ms) } : {}), ...(b != null && b >= 0 ? { b } : {}) });
  if (!timer) timer = setTimeout(() => { flushBgLog().catch(() => {}); }, 4000);
}

export async function flushBgLog(): Promise<void> {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!pending.length) return;
  const add = pending; pending = [];
  try {
    const cur: BgEntry[] = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') ?? [];
    const since = Date.now() - KEEP_MS;
    const all = [...cur, ...add].filter((e) => e.t >= since).sort((a, b) => a.t - b.t).slice(-MAX);
    await AsyncStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* brak pamięci — trudno */ }
}

export async function readBgLog(): Promise<BgEntry[]> {
  await flushBgLog();
  try { return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') ?? []; } catch { return []; }
}

export async function clearBgLog(): Promise<void> {
  pending = [];
  await AsyncStorage.removeItem(KEY);
}

/** Poziom baterii telefonu 0–100 albo -1 (bez modułu / web). */
export async function batteryPct(): Promise<number> {
  try {
    const Battery = await import('expo-battery');
    const l = await Battery.getBatteryLevelAsync();
    return l >= 0 ? Math.round(l * 100) : -1;
  } catch { return -1; }
}
