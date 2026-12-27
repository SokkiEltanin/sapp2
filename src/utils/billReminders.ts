import { THRESHOLDS } from './thresholds';
import type { Subscription } from '@/types/subscriptions';
import { advanceNextBillingDate, isDurationExpired, subscriptionEndDate, paidBy, nextUnpaidDue, billingDayOf, rivalsOf } from './recurringBills';
import type { Expense } from '@/types/finances';
import { ymdLocal } from './dateMath';
import { pendingFxOf, formatFx } from './fx';
import { round2, zl } from './money';
import { plural } from './plural';

// Plan przypomnień o Stałych opłatach (2026-11-11) — `reminderDaysBefore`
// ("Przypomnienie: 3 dni przed") było od początku ZAPISYWANE w formularzu, ale
// nic go nie planowało: martwy przełącznik (CLAUDE.md #7). Czysta funkcja —
// sama decyzja "co i kiedy", bez notifee (to w `services/billReminders.ts`),
// żeby dało się ją przetestować.
export const BILL_REMINDER_PREFIX = 'bill_';
export const BILL_REMINDER_HOUR = 9;

export interface PlannedBillReminder {
  id: string;        // `bill_<subId>` — ponowne zaplanowanie tego samego id ZASTĘPUJE poprzednie
  subscriptionId: string;
  fireAt: number;    // ms
  dueDate: string;   // YYYY-MM-DD
  title: string;
  body: string;
  daysBefore: number;
  name: string;
  /** Kwota w zł; null = waluta obca bez przeliczenia. */
  pln: number | null;
  /** Opłaty połączone w jedno powiadomienie (`bill_day_…`). */
  members?: { id: string; due: string }[];
}

const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];

function fireTimeFor(dueDate: string, daysBefore: number): Date {
  const d = new Date(`${dueDate}T00:00:00`);
  d.setDate(d.getDate() - daysBefore);
  d.setHours(THRESHOLDS.reminderHour, 0, 0, 0);
  return d;
}

function whenLabel(daysBefore: number): string {
  if (daysBefore === 1) return 'jutro';
  return `za ${daysBefore} dni`;
}

/** Opłata z powiadomienia: usunięta, wyłączona albo ten termin już zapłacony → powiadomienie do schowania. */
export function billSettled(subs: Subscription[], expenses: Expense[], subId: string, due: string, now: Date = new Date()): boolean {
  const sub = subs.find((x) => x.id === subId);
  if (!sub?.active) return true;
  // Termin jeszcze nieprzesunięty: spóźniona wpłata za poprzedni miesiąc nie zamyka tego (2026-12-27).
  if (sub.nextBillingDate <= due) return nextUnpaidDue(expenses, sub, now, subs).due > due;
  return !!paidBy(expenses, due, now, sub, new Set<string>(), rivalsOf(sub, subs));
}

export function planBillReminders(subs: Subscription[], now: Date = new Date(), expenses: Expense[] = []): PlannedBillReminder[] {
  const today = ymdLocal(now);
  const out: PlannedBillReminder[] = [];
  for (const sub of subs) {
    if (!sub.active || !sub.reminderDaysBefore || sub.reminderDaysBefore <= 0) continue;
    if (isDurationExpired(sub)) continue;
    // Zaległa data (ekran Subskrypcji ją przesuwa, ale dopiero przy wejściu na
    // niego) — liczymy na następnym realnym terminie, bez zapisywania.
    let due = sub.nextBillingDate;
    let guard = 0;
    const day = billingDayOf(sub);
    const used = new Set<string>();
    const rivals = rivalsOf(sub, subs);
    const next = () => { due = advanceNextBillingDate(due, sub.billingCycle, day); };
    // Termin przed nami → ta sama funkcja co lista opłat, żeby spóźniona płatność nie przeskakiwała przypomnienia (2026-12-27).
    const ahead = due > today;
    if (ahead) due = nextUnpaidDue(expenses, sub, now, subs).due;
    while (due <= today && guard++ < 120) { const p = paidBy(expenses, due, now, sub, used, rivals); if (p) used.add(p.id); next(); }
    // Już opłacona w tym cyklu (2026-12-09) → bez przypomnienia o tym terminie, od razu następny.
    if (!ahead && paidBy(expenses, due, now, sub, used, rivals)) next();
    // Okno przypomnienia na ten termin już minęło (np. ustawione dzień przed
    // płatnością wieczorem) → planujemy od razu na NASTĘPNY cykl, zamiast
    // odpalać spóźnione powiadomienie przy każdym starcie appki.
    let fire = fireTimeFor(due, sub.reminderDaysBefore);
    if (fire.getTime() <= now.getTime()) {
      next();
      fire = fireTimeFor(due, sub.reminderDaysBefore);
    }
    // Termin po końcu trwania (endDate / start+N mies.) — tej płatności już nie ma.
    const end = subscriptionEndDate(sub);
    if (end && due > end) continue;
    const [, m, d] = due.split('-').map(Number);
    const fx = pendingFxOf(sub);
    out.push({
      id: `${BILL_REMINDER_PREFIX}${sub.id}`,
      subscriptionId: sub.id,
      fireAt: fire.getTime(),
      dueDate: due,
      title: `${sub.name} — ${whenLabel(sub.reminderDaysBefore)}`,
      // Obca waluta bez kwoty PLN → oryginał zamiast "0,00 zł".
      daysBefore: sub.reminderDaysBefore, name: sub.name, pln: fx ? null : sub.amount,
      body: `${fx ? formatFx(fx) : zl(sub.amount)} · płatność ${d} ${MONTHS[m - 1]}`,
    });
  }
  return out.sort((a, b) => a.fireAt - b.fireAt);
}

/**
 * Kilka opłat z przypomnieniem o tej samej porze → jedno powiadomienie z listą i sumą (2026-12-27). Każda dalej liczy się
 * osobno (`members`), więc zapłacenie wszystkich chowa powiadomienie.
 */
export function mergeBillReminders(plan: PlannedBillReminder[]): PlannedBillReminder[] {
  const at = new Map<number, PlannedBillReminder[]>();
  for (const p of plan) at.set(p.fireAt, [...(at.get(p.fireAt) ?? []), p]);
  return [...at.values()].map((g) => {
    if (g.length === 1) return g[0];
    const same = g.every((p) => p.daysBefore === g[0].daysBefore);
    const count = `${g.length} ${plural(g.length, 'opłata', 'opłaty', 'opłat')}`;
    const sum = g.every((p) => p.pln != null) ? ` · ${zl(round2(g.reduce((a, p) => a + (p.pln ?? 0), 0)))}` : '';
    return {
      ...g[0],
      id: `${BILL_REMINDER_PREFIX}day_${ymdLocal(new Date(g[0].fireAt))}`,
      title: same ? `${count} — ${whenLabel(g[0].daysBefore)}${sum}` : `${count} w najbliższych dniach${sum}`,
      body: g.map((p) => (same ? `${p.name} · ${p.body.split(' · ')[0]}` : `${p.name} · ${p.body.split(' · ')[0]} · ${whenLabel(p.daysBefore)}`)).join('\n'),
      members: g.map((p) => ({ id: p.subscriptionId, due: p.dueDate })),
    };
  });
}

/** Wyświetlone powiadomienie do schowania: opłata (albo wszystkie z połączonego) już załatwiona. */
export function billNotifSettled(subs: Subscription[], expenses: Expense[], id: string, data: Record<string, unknown>, now: Date = new Date()): boolean {
  if (!id.startsWith(BILL_REMINDER_PREFIX)) return false;
  if (typeof data.members === 'string') {
    try {
      const m = JSON.parse(data.members) as { id: string; due: string }[];
      return m.length > 0 && m.every((x) => billSettled(subs, expenses, x.id, x.due, now));
    } catch { return false; }
  }
  return typeof data.due === 'string' && billSettled(subs, expenses, id.slice(BILL_REMINDER_PREFIX.length), data.due, now);
}
