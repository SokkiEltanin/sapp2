import { plural } from './plural';

// Opis stanu synchronizacji dla Ustawień → Synchronizacja (2026-12-16). Czysta funkcja (test: __tests__/syncInfo.test.ts).
export const SYNC_NAMES: Record<string, string> = {
  sync_tasks: 'zadania', sync_events: 'kalendarz', sync_mood: 'humor', sync_expenses: 'wydatki',
  sync_subscriptions: 'stałe opłaty', sync_replacements: 'wymiany', sync_warranties: 'gwarancje', sync_vehicles: 'pojazdy', sync_employers: 'praca',
  sync_budgets: 'budżety', sync_notes: 'notatki', sync_note_folders: 'foldery notatek', sync_rules: 'reguły kategorii',
  sync_good: 'dobre rzeczy', sync_bank_templates: 'wzory banku',
  sync_wellbeing: 'samopoczucie', sync_pains: 'bóle',
};

export interface SyncInput {
  state: 'off' | 'connecting' | 'ok' | 'error';
  error: string | null;
  pushAt: number | null;
  pullAt: number | null;
  pending: Record<string, number>;
  busy: boolean;
  skipped?: Record<string, string>; // za duże dla chmury: id → nazwa
}
export interface SyncInfo {
  summary: string; state: string; stateDesc: string; pending: string; pendingDesc: string; push: string; pull: string; now: string;
}

/** „przed chwilą”, „5 min temu”, „dziś 14:02”, „wczoraj 9:15”, „12.12 18:40”. */
export function agoLabel(t: number | null, now: number): string {
  if (!t) return 'jeszcze nigdy';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'przed chwilą';
  if (s < 3600) return `${Math.floor(s / 60)} min temu`;
  const d = new Date(t), n = new Date(now);
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(n) - day(d)) / 86400000);
  if (diff === 0) return `dziś ${hm}`;
  if (diff === 1) return `wczoraj ${hm}`;
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${hm}`;
}

export function syncInfo(i: SyncInput, now: number, web: boolean): SyncInfo {
  const waiting = Object.entries(i.pending).filter(([, n]) => n > 0);
  const total = waiting.reduce((a, [, n]) => a + n, 0);
  const nZmian = `${total} ${plural(total, 'zmiana', 'zmiany', 'zmian')}`;
  const state = i.busy ? 'trwa…' : i.state === 'ok' ? 'działa' : i.state === 'connecting' ? 'łączę…'
    : i.state === 'error' ? 'błąd' : web ? 'wyłączona' : 'wstrzymana';
  const stateDesc = i.state === 'error' ? (i.error ?? '').slice(0, 120)
    : i.state === 'off' && !web ? 'appka w tle albo wylogowana — wznowi się sama'
    : 'telefon i komputer (web) — te same dane na koncie Google';
  const last = Math.max(i.pushAt ?? 0, i.pullAt ?? 0) || null;
  const big = Object.values(i.skipped ?? {});
  const summary = i.state === 'error' ? 'błąd — stuknij, by zobaczyć'
    : total > 0 ? `czeka ${nZmian}`
    : last ? `zgrane · ${agoLabel(last, now)}` : i.state === 'ok' ? 'działa' : 'jeszcze nie zgrano';
  return {
    summary, state, stateDesc,
    pending: big.length ? `${big.length} za duże` : total === 0 ? 'nic' : nZmian,
    pendingDesc: big.length ? `za duże dla chmury, tylko na tym urządzeniu: ${big.join(', ')}` : total === 0 ? 'wszystko z tego urządzenia jest w chmurze' : waiting.map(([k]) => SYNC_NAMES[k] ?? k).join(', '),
    push: agoLabel(i.pushAt, now),
    pull: agoLabel(i.pullAt, now),
    now: i.busy ? 'trwa…' : 'wyślij od razu, co czeka, i pobierz zmiany z innych urządzeń',
  };
}
