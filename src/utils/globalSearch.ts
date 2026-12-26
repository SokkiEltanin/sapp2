import type { Expense } from '@/types/finances';
import type { Note } from '@/types/notes';
import type { CalendarEvent, Task } from '@/types/calendar';
import type { Subscription } from '@/types/subscriptions';
import type { ReplaceItem } from '@/types/replacements';
import type { Vehicle } from '@/types/vehicles';
import { normText } from './categoryRules';
import { noteTitle } from './notes';
import type { GoodThing } from './goodThings';
import { deadlineLabel } from './taskDeadline';
import { DATE_LOCALE } from '@/i18n';

// Wyszukiwanie w całej appce (2026-11-14, z listy "czego brakuje"): jedno pole —
// wydatki (sklep, opis, pozycje paragonu, kwota), notatki, zadania, stałe opłaty,
// wymiany, pojazdy. Czysta funkcja (__tests__/globalSearch.test.ts), ekran app/search.tsx.
/** „26 gru” (z rokiem, gdy inny niż bieżący) — surowe „2026-12-26” czytało się jak kod (2026-12-26). */
const shortDate = (iso: string): string => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return d.toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' as const } : null) });
};

export type HitKind = 'expense' | 'note' | 'task' | 'event' | 'subscription' | 'replacement' | 'vehicle' | 'good';
export interface SearchHit { kind: HitKind; id: string; title: string; sub: string; date?: string; amount?: number }
export interface SearchData {
  expenses: Expense[]; notes: Note[]; tasks: Task[]; subscriptions: Subscription[]; replacements: ReplaceItem[]; vehicles: Vehicle[];
  good?: GoodThing[]; // jedna dobra rzecz z dnia (2026-11-22)
  events?: CalendarEvent[]; // własne + Google + kalendarze telefonu (2026-12-20); bez świąt
  today?: string; // YYYY-MM-DD — wydarzenia: najbliższe pierwsze, potem minione (testy)
}

const words = (q: string) => normText(q).split(' ').filter(Boolean);
const matches = (hay: string, ws: string[]) => { const h = normText(hay); return ws.every((w) => h.includes(w)); };
const amountQuery = (q: string) => { const m = /^(\d+(?:[.,]\d{1,2})?)\s*(zł|zl)?$/i.exec(q.trim()); return m ? Number(m[1].replace(',', '.')) : null; };

export function globalSearch(d: SearchData, q: string, perKind = 30): Record<HitKind, SearchHit[]> & { total: number } {
  const ws = words(q);
  const out = { expense: [], note: [], task: [], event: [], subscription: [], replacement: [], vehicle: [], good: [], total: 0 } as Record<HitKind, SearchHit[]> & { total: number };
  if (!ws.length || normText(q).length < 2) return out;
  const amt = amountQuery(q);

  const exp = d.expenses
    .filter((e) => {
      if (amt != null && Math.abs(e.amount - amt) < 0.005) return true;
      const items = (e.receiptItems ?? []).map((i) => i.name).join(' ');
      return matches(`${e.storeName ?? ''} ${e.note} ${e.description ?? ''} ${e.tags.join(' ')} ${items}`, ws);
    })
    .sort((a, b) => b.date.localeCompare(a.date));
  out.expense = exp.slice(0, perKind).map((e) => {
    const item = (e.receiptItems ?? []).find((i) => matches(i.name, ws));
    return {
      kind: 'expense', id: e.id, date: e.date, amount: e.type === 'income' ? e.amount : -e.amount,
      title: e.storeName || e.note || (e.type === 'income' ? 'Przychód' : 'Wydatek'),
      sub: item ? `pozycja: ${item.name}` : e.description?.trim() ? e.description.trim() : e.storeName && e.note ? e.note : '',
    };
  });

  out.note = d.notes.filter((n) => matches(`${n.title} ${n.text} ${n.items.map((i) => i.text).join(' ')}`, ws))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, perKind)
    .map((n) => ({ kind: 'note', id: n.id, title: noteTitle(n), sub: n.kind === 'list' ? 'lista' : n.kind === 'drawing' ? 'rysunek' : n.text.replace(/\s+/g, ' ').slice(0, 80) }));

  out.task = d.tasks.filter((t) => t.status !== 'deleted' && matches(`${t.title} ${t.description ?? ''} ${t.tags.join(' ')} ${(t.subtasks ?? []).map((x) => x.title).join(' ')}`, ws))
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || b.updatedAt.localeCompare(a.updatedAt)).slice(0, perKind)
    .map((t) => ({ kind: 'task', id: t.id, title: t.title, sub: [t.status === 'done' ? 'zrobione' : t.deadline ? `termin ${deadlineLabel(t.deadline).text}` : 'bez terminu', ...(t.subtasks?.length ? [`kroki ${t.subtasks.filter((x) => x.done).length}/${t.subtasks.length}`] : []), ...t.tags.map((x) => `#${x}`)].join(' · ') }));

  // Wydarzenia (2026-12-20, audyt UX: „kiedy dentysta?” nic nie dawało) — od dziś w przód, potem minione od najnowszych.
  const today = d.today ?? new Date().toISOString().slice(0, 10);
  const evs = (d.events ?? []).filter((e) => !e.id.startsWith('hol-') && matches(`${e.title} ${e.description ?? ''}`, ws));
  const upcoming = evs.filter((e) => (e.endDate || e.date).slice(0, 10) >= today).sort((a, b) => (a.date + (a.startTime ?? '')).localeCompare(b.date + (b.startTime ?? '')));
  const past = evs.filter((e) => (e.endDate || e.date).slice(0, 10) < today).sort((a, b) => (b.date + (b.startTime ?? '')).localeCompare(a.date + (a.startTime ?? '')));
  out.event = [...upcoming, ...past].slice(0, perKind).map((e) => ({
    kind: 'event', id: e.id, date: e.date.slice(0, 10), title: e.title,
    sub: e.allDay || !e.startTime ? 'cały dzień' : `${e.startTime}${e.endTime ? `–${e.endTime}` : ''}`,
  }));

  out.subscription = d.subscriptions.filter((s) => matches(`${s.name} ${(s.tags ?? []).join(' ')}`, ws) || (amt != null && Math.abs(s.amount - amt) < 0.005)).slice(0, perKind)
    .map((s) => ({ kind: 'subscription', id: s.id, title: s.name, sub: `${s.active ? 'następna' : 'wstrzymana'} · ${shortDate(s.nextBillingDate)}`, amount: -s.amount }));

  out.replacement = d.replacements.filter((r) => matches(r.name, ws)).slice(0, perKind)
    .map((r) => ({ kind: 'replacement', id: r.id, title: r.name, sub: `ostatnio ${shortDate(r.lastDate)}` }));

  out.vehicle = d.vehicles.filter((v) => matches(`${v.name} ${v.tag}`, ws)).slice(0, perKind)
    .map((v) => ({ kind: 'vehicle', id: v.id, title: v.name, sub: 'pojazd' }));

  out.good = (d.good ?? []).filter((g) => g.text.trim() && matches(g.text, ws)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, perKind)
    .map((g) => ({ kind: 'good', id: g.date, date: g.date, title: g.text, sub: 'dobra rzecz dnia' }));

  out.total = out.expense.length + out.note.length + out.task.length + out.event.length + out.subscription.length + out.replacement.length + out.vehicle.length + out.good.length;
  return out;
}
