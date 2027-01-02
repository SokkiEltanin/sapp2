import type { Expense } from '@/types/finances';
import type { CalendarEvent, Task } from '@/types/calendar';
import type { Note } from '@/types/notes';
import type { Employer } from '@/types/work';
import { MOOD_LABELS, roundLevel, type MoodEntry } from '@/types/mood';
import { ymd } from './date';
import { isFixedExpense, isOwnTransfer } from './fixedVariable';
import { isGoodEntry, type GoodThing } from './goodThings';
import { dailyMood } from './moodStats';
import type { HealthLog } from './monthCards';
import { noteTitle } from './notes';
import { netSpent } from './refund';
import { completedDay } from './taskProgress';
import { isWorkEvent } from './workEvents';

// „Rok temu” (2027-01-02, user: „rok temu tego dnia spoko”): trzecia zakładka kafla ciekawostki w Daily, tylko w dni, dla
// których jest co pokazać. Dzień z samymi krokami to nie wspomnienie. Gorsze wspomnienia (ból, zły humor, smutny wpis)
// nie wracają, tak jak w „Pamiętasz?” (utils/goodThings.ts). Nic się nie zapisuje.
export type AgoKind = 'good' | 'event' | 'spend' | 'note' | 'task' | 'mood' | 'health';
export interface AgoItem { kind: AgoKind; id: string; text: string; sub?: string; amount?: number; steps?: number; sleep?: number }
export interface AgoDay { date: string; years: number; items: AgoItem[] }
export interface AgoData {
  expenses: Expense[]; events: CalendarEvent[]; notes: Note[]; tasks: Task[]; good: GoodThing[];
  moods: MoodEntry[]; health: HealthLog; employers: Employer[];
}

const MAX = 3; // wydatki, wydarzenia, zadania i notatki: po tyle z dnia
const ORDER: AgoKind[] = ['good', 'event', 'spend', 'note', 'task', 'mood', 'health'];

/** Ten sam dzień w poprzednich latach, od najbliższego. 29 lutego wraca tylko w latach przestępnych. */
export function yearsAgo(d: AgoData, today: string, maxYears = 10): AgoDay[] {
  const y = Number(today.slice(0, 4)), md = today.slice(4, 10);
  const days = new Map<string, AgoDay>();
  for (let n = 1; n <= maxYears; n++) days.set(`${y - n}${md}`, { date: `${y - n}${md}`, years: n, items: [] });
  const of = (date?: string | null) => days.get((date ?? '').slice(0, 10));
  const localDay = (iso: string) => { const t = new Date(iso); return Number.isNaN(t.getTime()) ? null : ymd(t); };

  for (const g of d.good) if (isGoodEntry(g.text)) of(g.date)?.items.push({ kind: 'good', id: g.date, text: g.text.trim() });
  for (const e of [...d.events].sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''))) {
    if (e.id.startsWith('hol-') || !e.title?.trim() || d.employers.some((w) => isWorkEvent(e, w))) continue;
    of(e.date)?.items.push({ kind: 'event', id: e.id, text: e.title.trim(), ...(!e.allDay && e.startTime ? { sub: e.startTime } : {}) });
  }
  for (const e of d.expenses) {
    const day = e.type === 'expense' ? of(e.date) : undefined;
    if (!day || isOwnTransfer(e) || isFixedExpense(e)) continue;
    const amount = netSpent(e);
    const text = (e.storeName || e.note || '').trim();
    if (amount > 0 && text) day.items.push({ kind: 'spend', id: e.id, text, amount });
  }
  for (const n of d.notes) of(localDay(n.createdAt))?.items.push({ kind: 'note', id: n.id, text: noteTitle(n) });
  for (const t of d.tasks) if (t.status !== 'deleted') of(completedDay(t))?.items.push({ kind: 'task', id: t.id, text: t.title });
  for (const [date, m] of dailyMood(d.moods)) if (m.mood >= 3.5) of(date)?.items.push({ kind: 'mood', id: date, text: MOOD_LABELS[roundLevel(m.mood)] });

  const out: AgoDay[] = [];
  for (const day of days.values()) {
    if (!day.items.length) continue;
    const h = d.health[day.date];
    if (h && (h[0] || h[1])) day.items.push({ kind: 'health', id: day.date, text: '', ...(h[0] ? { steps: h[0] } : {}), ...(h[1] ? { sleep: h[1] } : {}) });
    day.items = ORDER.flatMap((k) => {
      const a = day.items.filter((i) => i.kind === k);
      if (k === 'spend') a.sort((x, z) => (z.amount ?? 0) - (x.amount ?? 0));
      return a.slice(0, MAX);
    });
    out.push(day);
  }
  return out;
}
