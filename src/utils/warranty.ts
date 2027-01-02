import type { Expense } from '@/types/finances';
import type { Warranty } from '@/types/warranty';
import { addMonthsClipped, ymdLocal } from './dateMath';
import { fvSplitOf } from './fixedVariable';
import { isFoodItem } from './food';
import { isOthersMoney } from './payer';
import { plural } from './plural';
import { THRESHOLDS } from './thresholds';
import { tr } from '@/i18n';

// Gwarancje i zwroty (2027-01-01, user: „specjalna zakładka w produktach, gwarancja produktów”). Okres gwarancji liczy się od
// zakupu (domyślnie 2 lata), termin zwrotu wpisuje user, bo w sklepie stacjonarnym każdy ma swoje zasady.

export const WARRANTY_MONTHS = 24;
export const RETURN_SOON = 3, WARRANTY_SOON = 30;
/** Ile dni przed: zwrot w oknie opłat, gwarancja dopiero w ostatnim miesiącu. */
export const RETURN_WINDOW = 14;

const noon = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`);
export const plusMonths = (d: string, n: number): string => ymdLocal(addMonthsClipped(noon(d), n));
export const plusDays = (d: string, n: number): string => { const x = noon(d); x.setDate(x.getDate() + n); return ymdLocal(x); };
export const daysLeft = (until: string, today: string): number => Math.round((noon(until).getTime() - noon(today).getTime()) / 86400000);
/** Ile miesięcy gwarancji, gdy data wypada równo; null = data wpisana ręcznie. */
export function monthsOf(bought: string, until?: string): number | null {
  if (!until) return null;
  const n = (+until.slice(0, 4) - +bought.slice(0, 4)) * 12 + +until.slice(5, 7) - +bought.slice(5, 7);
  return n > 0 && plusMonths(bought, n) === until ? n : null;
}

export type DeadlineKind = 'return' | 'warranty';
export interface Deadline { kind: DeadlineKind; date: string; days: number; part: number } // part: ile czasu zostało, 0–1

function deadline(w: Warranty, kind: DeadlineKind, today: string): Deadline | null {
  const date = kind === 'return' ? w.returnUntil : w.until;
  if (!date) return null;
  const days = daysLeft(date, today), all = Math.max(1, daysLeft(date, w.bought));
  return { kind, date, days, part: Math.max(0, Math.min(1, days / all)) };
}
/** Terminy, które jeszcze trwają; najbliższy pierwszy. */
export const activeDeadlines = (w: Warranty, today: string): Deadline[] =>
  (['return', 'warranty'] as const).map((k) => deadline(w, k, today)).filter((d): d is Deadline => !!d && d.days >= 0).sort((a, b) => a.days - b.days);

export const isSoon = (d: Deadline) => d.days <= (d.kind === 'return' ? RETURN_SOON : WARRANTY_SOON);

/** Pilnowane od najbliższego terminu, po terminie osobno (ostatnio skończone na górze). */
export function sortWarranties(items: Warranty[], today: string): { active: Warranty[]; ended: Warranty[] } {
  const next = (w: Warranty) => activeDeadlines(w, today)[0]?.days ?? Infinity;
  const end = (w: Warranty) => [w.until, w.returnUntil].filter(Boolean).sort().pop() ?? '';
  const on = items.filter((w) => next(w) !== Infinity), off = items.filter((w) => next(w) === Infinity);
  return { active: on.sort((a, b) => next(a) - next(b) || a.name.localeCompare(b.name)), ended: off.sort((a, b) => end(b).localeCompare(end(a))) };
}

const nDni = (n: number) => `${n} ${plural(n, 'dzień', 'dni', 'dni')}`;
/** „3 dni”, „8 mies.”, „1 rok 10 mies.” */
export function leftText(d: Deadline, today: string): string {
  if (d.days === 0) return 'dziś';
  if (d.days <= 60) return nDni(d.days);
  let m = 1;
  while (plusMonths(today, m + 1) <= d.date) m++;
  if (m < 12) return `${m} mies.`;
  const y = Math.floor(m / 12), r = m % 12;
  return [`${y} ${plural(y, 'rok', 'lata', 'lat')}`, r ? `${r} mies.` : ''].filter(Boolean).join(' ');
}

// ── Start: „najbliższe eventy” ─────────────────────────────────────────────
export interface WarrantyEvent { id: string; date: string; title: string }
export function warrantyEvents(items: Warranty[], today: string): WarrantyEvent[] {
  return items.flatMap((w) => activeDeadlines(w, today)
    .filter((d) => d.days <= (d.kind === 'return' ? RETURN_WINDOW : WARRANTY_SOON))
    .map((d) => ({ id: w.id, date: d.date, title: `${tr(d.kind === 'return' ? 'Termin zwrotu' : 'Koniec gwarancji')}: ${w.name}` })));
}

// ── Przypomnienia ──────────────────────────────────────────────────────────
export const WARRANTY_REMINDER_PREFIX = 'warr_';
export interface PlannedWarrantyReminder { id: string; itemId: string; kind: DeadlineKind; fireAt: number; title: string; body: string; due: string }
const LEADS: Record<DeadlineKind, number[]> = { return: [3], warranty: [30, 7] };
const ddmm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;

function bodyText(kind: DeadlineKind, n: number, due: string): string {
  if (kind === 'return') return n === 0 ? `Dziś ostatni dzień na zwrot (${ddmm(due)}).` : n === 1 ? `Jutro ostatni dzień na zwrot (${ddmm(due)}).` : `Zwrot możliwy jeszcze ${n} dni (do ${ddmm(due)}).`;
  return n === 0 ? `Gwarancja kończy się dziś (${ddmm(due)}).` : n === 1 ? `Gwarancja kończy się jutro (${ddmm(due)}).` : `Gwarancja kończy się za ${n} dni (${ddmm(due)}).`;
}

/** Gwarancja: miesiąc i tydzień przed, zwrot: 3 dni przed. Dodane za późno → dzień przed albo w ostatni dzień. */
export function planWarrantyReminders(items: Warranty[], now: Date = new Date()): PlannedWarrantyReminder[] {
  const out: PlannedWarrantyReminder[] = [];
  for (const w of items) {
    for (const kind of ['return', 'warranty'] as const) {
      const due = kind === 'return' ? w.returnUntil : w.until;
      if (!due) continue;
      const at = (n: number) => { const [y, m, d] = due.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d - n, THRESHOLDS.reminderHour, 0, 0, 0).getTime(); };
      // Termin krótszy niż wyprzedzenie (zwrot za 2 dni od zakupu) nie może przypominać przed zakupem.
      const ahead = (n: number) => at(n) > now.getTime();
      // „Za późno” liczone od wpisania, nie od teraz (2027-01-02): plan robi się co dzień i po każdym zwykłym dochodziły jeszcze „jutro” i „dziś”.
      const since = Date.parse(w.updatedAt || w.createdAt) || now.getTime(), tooLate = LEADS[kind].every((n) => at(n) <= since);
      let leads = LEADS[kind].filter(ahead);
      if (tooLate) leads = [1, 0].filter(ahead).slice(0, 1);
      for (const n of leads) out.push({ id: `${WARRANTY_REMINDER_PREFIX}${w.id}_${kind}_${n}`, itemId: w.id, kind, fireAt: at(n), title: w.name, body: bodyText(kind, n, due), due });
    }
  }
  return out.sort((a, b) => a.fireAt - b.fireAt).slice(0, 60); // Android ma limit budzików; dalsze dojdą przy następnym planie
}

/** Powiadomienie nieaktualne: wpis usunięty, termin zmieniony albo minął. */
export function warrantySettled(items: Warranty[], itemId: string, kind: string, due: string, today: string): boolean {
  const w = items.find((x) => x.id === itemId);
  return !w || (kind === 'return' ? w.returnUntil : w.until) !== due || due < today;
}

// ── Z wydatku ──────────────────────────────────────────────────────────────
export interface WarrantyPick { name: string; price: number; store?: string; bought: string; expenseId: string }
/** Co z tego wydatku można pilnować: pozycje bez jedzenia od najdroższej, a bez paragonu cały zakup. */
export function picksOf(e: Expense): WarrantyPick[] {
  const base = { store: e.storeName?.trim() || undefined, bought: e.date.slice(0, 10), expenseId: e.id };
  const items = (e.receiptItems ?? []).filter((i) => i.name?.trim() && i.price > 0 && i.kind !== 'deposit' && !isFoodItem(i));
  if (items.length) return [...items].sort((a, b) => b.price - a.price).slice(0, 8).map((i) => ({ ...base, name: i.name.trim(), price: i.price }));
  return [{ ...base, name: e.description?.trim() || base.store || e.note?.trim() || '', price: e.amount }];
}

/** Podpowiedzi przy „Dodaj”: rzeczy od 100 zł z ostatnich 2 miesięcy, których jeszcze nie pilnujesz. */
export function recentPicks(expenses: Expense[], items: Warranty[], today: string, n = 4): WarrantyPick[] {
  const from = plusDays(today, -60), have = new Set(items.map((w) => `${w.expenseId}|${w.name}`)), whole = new Set(items.map((w) => w.expenseId));
  const ok = (e: Expense) => e.type === 'expense' && e.date.slice(0, 10) >= from && e.date.slice(0, 10) <= today && e.amount >= 100 && !isOthersMoney(e)
    && !e.subscriptionId && !e.vehicleId && !e.foodSubcat && fvSplitOf(e).variable >= 100; // bez jedzenia, stałych i przelewów własnych
  return expenses.filter(ok).flatMap((e) => (e.receiptItems?.length ? picksOf(e).filter((p) => !have.has(`${e.id}|${p.name}`)) : whole.has(e.id) ? [] : picksOf(e)))
    .filter((p) => p.name && p.price >= 100).sort((a, b) => b.bought.localeCompare(a.bought) || b.price - a.price).slice(0, n);
}
