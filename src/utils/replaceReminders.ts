import { THRESHOLDS } from './thresholds';
import type { ReplaceItem } from '@/types/replacements';
import { replaceDue } from './replacements';
import { ymd } from './date';

// Plan przypomnień o wymianach (2026-11-13) — czysta decyzja "co i kiedy",
// natywne planowanie w services/replaceReminders.ts (ten sam wzorzec co
// utils/billReminders.ts). Jedno przypomnienie na rzecz: o 9:00 w dniu
// (nextDate − remindDaysBefore). Gdy ta pora minęła (termin już był) — jeszcze
// jedno "po terminie" następnego dnia o 9:00, potem cisza do kolejnej wymiany.
export const REPLACE_REMINDER_PREFIX = 'repl_';
/** id przycisku "Wymienione" w powiadomieniu. */
export const REPLACED_ACTION = 'replaced';

export interface PlannedReplaceReminder {
  id: string; itemId: string; fireAt: number; title: string; body: string;
  /** serwis pojazdu: otwórz Pojazdy (bez przycisku "Wymienione" — to nie lista Wymian) */
  vehicleId?: string;
  /** termin, o którym mówi — po wymianie nowy jest późniejszy i powiadomienie znika */
  due: string;
}

/** Sprawa z powiadomienia załatwiona: rzeczy już nie ma albo termin przesunął się dalej. Termin serwisu auta liczony
 *  z przebiegu sam pływa o kilka dni, stąd zapas. */
export function replaceSettled(items: ReplaceItem[], itemId: string, due: string, now: Date = new Date()): boolean {
  const it = items.find((x) => x.id === itemId);
  if (!it) return true;
  const slack = it.vehicleId ? 14 : 0;
  const [y, m, d] = due.split('-').map(Number);
  return replaceDue(it, now).nextDate > ymd(new Date(y, m - 1, d + slack));
}

const at9 = (ymd: string, minusDays: number) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d - minusDays, THRESHOLDS.reminderHour, 0, 0, 0);
};
const ddmm = (ymd: string) => `${ymd.slice(8, 10)}.${ymd.slice(5, 7)}`;

function beforeText(it: ReplaceItem, n: number, due: string): string {
  if (it.deadline) return n === 0 ? `Termin mija dziś (${ddmm(due)}).` : n === 1 ? `Termin mija jutro (${ddmm(due)}).` : `Termin mija za ${n} dni (${ddmm(due)}).`;
  return n === 0 ? 'Dziś czas na wymianę.' : n === 1 ? 'Wymiana jutro.' : `Wymiana za ${n} dni.`;
}

export function planReplaceReminders(items: ReplaceItem[], now: Date = new Date()): PlannedReplaceReminder[] {
  const out: PlannedReplaceReminder[] = [];
  for (const it of items) {
    if (it.remindDaysBefore < 0) continue;
    const due = replaceDue(it, now);
    const extra = it.vehicleId ? { vehicleId: it.vehicleId } : {};
    // Pierwsze (N dni przed) i opcjonalnie drugie (np. 2 dni przed końcem OC) — tylko te jeszcze przed nami.
    const leads = [it.remindDaysBefore, ...(it.remindAgainDaysBefore != null && it.remindAgainDaysBefore >= 0 && it.remindAgainDaysBefore < it.remindDaysBefore ? [it.remindAgainDaysBefore] : [])];
    let planned = false;
    leads.forEach((n, i) => {
      const fire = at9(due.nextDate, n);
      if (fire.getTime() <= now.getTime()) return;
      planned = true;
      out.push({ id: `${REPLACE_REMINDER_PREFIX}${it.id}${i ? `__${i + 1}` : ''}`, itemId: it.id, fireAt: fire.getTime(), title: it.name, body: beforeText(it, n, due.nextDate), due: due.nextDate, ...extra });
    });
    if (planned || it.guess) continue; // szacunek z km nie „minął”, dopóki licznik tego nie potwierdzi (2027-01-02)
    // Po terminie: jedno przypomnienie dzień po terminie, jeśli jeszcze przed nami.
    const fire = at9(due.nextDate, -1);
    if (fire.getTime() <= now.getTime()) continue;
    const body = it.deadline ? 'Termin minął wczoraj — odnowione? Wpisz w Pojazdach.'
      : it.vehicleId ? 'Termin minął wczoraj — zrobione? Wpisz w Pojazdach.'
      : 'Termin wymiany minął wczoraj — wymienione? Zaznacz w appce.';
    out.push({ id: `${REPLACE_REMINDER_PREFIX}${it.id}`, itemId: it.id, fireAt: fire.getTime(), title: it.name, body, due: due.nextDate, ...extra });
  }
  return out;
}
