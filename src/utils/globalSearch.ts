import { onlyList } from '@/utils/noteBlocks';
import { todayISO } from './date';
import type { Expense } from '@/types/finances';
import type { Note } from '@/types/notes';
import type { CalendarEvent, Task } from '@/types/calendar';
import type { Subscription } from '@/types/subscriptions';
import type { ReplaceItem } from '@/types/replacements';
import type { Warranty } from '@/types/warranty';
import type { Vehicle } from '@/types/vehicles';
import { normText } from './categoryRules';
import { noteTitle } from './notes';
import type { GoodThing } from './goodThings';
import { deadlineLabel } from './taskDeadline';
import { DATE_LOCALE } from '@/i18n';
import { AREA_BY_ID, FEEL_LABELS, SENSE_BY_ID, SYMPTOMS, isRealPain, kindLabel, levelLabels, senseOf, type Pain, type WellDay } from '@/types/wellbeing';
import { MOOD_LABELS, roundLevel, type MoodEntry } from '@/types/mood';
import { painLabel, painLast, painSpanDays } from './wellbeing';

// Wyszukiwanie w całej appce (2026-11-14, z listy "czego brakuje"): jedno pole —
// wydatki (sklep, opis, pozycje paragonu, kwota), notatki, zadania, stałe opłaty,
// wymiany, pojazdy. Czysta funkcja (__tests__/globalSearch.test.ts), ekran app/search.tsx.
/** „26 gru” (z rokiem, gdy inny niż bieżący) — surowe „2026-12-26” czytało się jak kod (2026-12-26). */
const shortDate = (iso: string): string => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return d.toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' as const } : null) });
};

export type HitKind = 'expense' | 'note' | 'task' | 'event' | 'subscription' | 'replacement' | 'warranty' | 'vehicle' | 'good' | 'body' | 'mood';
export interface SearchHit { kind: HitKind; id: string; title: string; sub: string; date?: string; amount?: number }
export interface SearchData {
  expenses: Expense[]; notes: Note[]; tasks: Task[]; subscriptions: Subscription[]; replacements: ReplaceItem[]; vehicles: Vehicle[];
  warranties?: Warranty[];
  good?: GoodThing[]; // jedna dobra rzecz z dnia (2026-11-22)
  pains?: Pain[]; wellDays?: WellDay[]; moods?: MoodEntry[]; // ciało i samopoczucie (2026-12-26)
  events?: CalendarEvent[]; // własne + Google + kalendarze telefonu (2026-12-20); bez świąt
  today?: string; // YYYY-MM-DD — wydarzenia: najbliższe pierwsze, potem minione (testy)
}

// „termin Zaległe” czytało się jak błąd; dni małą literą w środku zdania.
const dueText = (t: string) => (/^(Zaległe|Overdue)/.test(t) ? t : `termin ${t.charAt(0).toLowerCase()}${t.slice(1)}`);
const words = (q: string) => normText(q).split(' ').filter(Boolean);
const matches = (hay: string, ws: string[]) => { const h = normText(hay); return ws.every((w) => h.includes(w)); };
const amountQuery = (q: string) => { const m = /^[-−–+]?(\d+(?:[.,]\d{1,2})?)(?:zł|zl|pln)?$/i.exec(q.replace(/\s/g, '')); return m ? Number(m[1].replace(',', '.')) : null; };

// Pytania o ciało po ludzku: „kiedy ostatnio bolał mnie brzuch” → [brzuch], „ból głowy” → [glow]. Odmiana = początek
// słowa bez końcówki; „boli/ból” zostaje, gdy nie ma nic więcej (wtedy wszystkie bóle).
const ASK = new Set(['co', 'kiedy', 'ostatnio', 'ostatni', 'mnie', 'mi', 'mam', 'mialem', 'mialam', 'czy', 'w', 'we', 'na', 'z', 'i', 'sie', 'jak', 'czesto', 'ile', 'razy', 'bylo', 'byl', 'byla',
  'when', 'did', 'last', 'my', 'the', 'have', 'had', 'how', 'often', 'time']);
const HURT = /^b(ol|oli|ole|olu|olal|olala|olalo|olaly|olem|olow)$|^(pain|hurts?|aches?)$/;
// Odmiana zmienia środek słowa (audyt 2026-12-31): „ręce” → ręka, „oczy” → oko; „ząb” to zęby, ale nie żebra.
const ODD: [RegExp, string][] = [[/^z(?:ab|eb(?:a|y|ow|em|ie|ami|ach)?)$/, 'zeb'], [/^(?:rec|rek|rak)/, 'rek'], [/^no(?:g|dz)/, 'nog'], [/^ocz/, 'oko'], [/^usz/, 'uch'], [/^lokc/, 'loki'], [/^palc/, 'pale']];
const stemAny = (w: string) => ODD.find(([re]) => re.test(w))?.[1] ?? stem(w);
const stem = (w: string) => (w.length <= 3 ? w : w.length === 4 ? w.slice(0, 3) : w.length <= 6 ? w.slice(0, 4) : w.slice(0, w.length - 2));
export function bodyWords(q: string): string[] {
  const ws = normText(q).replace(/[^\p{L}\p{N} ]/gu, ' ').split(' ').filter((w) => w && !ASK.has(w));
  const rest = ws.filter((w) => !HURT.test(w));
  return rest.length ? rest.map(stemAny) : ws.length ? ['bol'] : [];
}
const starts = (hay: string, ws: string[]) => { const h = normText(hay).split(/[^\p{L}\p{N}]+/u); return ws.length > 0 && ws.every((w) => h.some((x) => x.startsWith(w))); };

export function globalSearch(d: SearchData, q: string, perKind = 30): Record<HitKind, SearchHit[]> & { total: number } {
  const ws = words(q);
  const out = { expense: [], note: [], task: [], event: [], subscription: [], replacement: [], warranty: [], vehicle: [], good: [], body: [], mood: [], total: 0 } as Record<HitKind, SearchHit[]> & { total: number };
  if (!ws.length || normText(q).length < 2) return out;
  const amt = amountQuery(q);

  const exact = (e: Expense) => amt != null && Math.abs(e.amount - amt) < 0.005;
  const exp = d.expenses
    .filter((e) => {
      if (exact(e)) return true;
      const items = (e.receiptItems ?? []).map((i) => i.name).join(' ');
      return matches(`${e.storeName ?? ''} ${e.note} ${e.description ?? ''} ${e.tags.join(' ')} ${items}`, ws);
    })
    // Dokładna kwota przed „250g” z paragonów (2026-12-31)
    .sort((a, b) => Number(exact(b)) - Number(exact(a)) || b.date.localeCompare(a.date));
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
    .map((n) => ({ kind: 'note', id: n.id, title: noteTitle(n), sub: onlyList(n) ? 'lista' : !n.text.trim() ? (n.strokes?.length ? 'rysunek' : '') : n.text.trim().replace(/\s+/g, ' ').slice(0, 80) }));

  out.task = d.tasks.filter((t) => t.status !== 'deleted' && matches(`${t.title} ${t.description ?? ''} ${t.tags.join(' ')} ${(t.subtasks ?? []).map((x) => x.title).join(' ')}`, ws))
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || b.updatedAt.localeCompare(a.updatedAt)).slice(0, perKind)
    .map((t) => ({ kind: 'task', id: t.id, title: t.title, sub: [t.status === 'done' ? 'zrobione' : t.deadline ? dueText(deadlineLabel(t.deadline).text) : 'bez terminu', ...(t.subtasks?.length ? [`kroki ${t.subtasks.filter((x) => x.done).length}/${t.subtasks.length}`] : []), ...t.tags.map((x) => `#${x}`)].join(' · ') }));

  // Wydarzenia (2026-12-20, audyt UX: „kiedy dentysta?” nic nie dawało) — od dziś w przód, potem minione od najnowszych.
  const today = d.today ?? todayISO();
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

  out.warranty = (d.warranties ?? []).filter((w) => matches(`${w.name} ${w.store ?? ''}`, ws)).slice(0, perKind)
    .map((w) => ({ kind: 'warranty', id: w.id, title: w.name, sub: w.until ? `gwarancja do ${shortDate(w.until)}` : `zwrot do ${shortDate(w.returnUntil ?? w.bought)}` }));

  out.vehicle = d.vehicles.filter((v) => matches(`${v.name} ${v.tag}`, ws)).slice(0, perKind)
    .map((v) => ({ kind: 'vehicle', id: v.id, title: v.name, sub: v.soldOn ? 'pojazd · sprzedany' : 'pojazd' }));

  out.good = (d.good ?? []).filter((g) => g.text.trim() && matches(g.text, ws)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, perKind)
    .map((g) => ({ kind: 'good', id: g.date, date: g.date, title: g.text, sub: 'dobra rzecz dnia' }));

  // Ciało: jeden wynik na epizod bólu (data = ostatni dzień), dni z objawami i notatką osobno.
  const bw = bodyWords(q);
  const bodyHits: SearchHit[] = [];
  for (const p of d.pains ?? []) {
    const sense = SENSE_BY_ID[senseOf(p)];
    const kinds = p.kinds.map(kindLabel).filter(Boolean).join(', ');
    if (!starts(`${AREA_BY_ID[p.area]?.label ?? ''} ${painLabel(p)} ${sense.label} ${sense.verb} ${isRealPain(p) ? 'bol' : ''} ${kinds} ${p.note ?? ''}`, bw)) continue;
    const n = painSpanDays(p), max = Math.max(1, ...Object.values(p.days));
    bodyHits.push({ kind: 'body', id: p.id, date: painLast(p), title: painLabel(p), sub: [sense.verb, levelLabels(senseOf(p))[max], n > 1 ? `${n} dni` : '1 dzień', kinds].filter(Boolean).join(' · ') });
  }
  for (const w of d.wellDays ?? []) {
    const syms = (w.symptoms ?? []).map((id) => SYMPTOMS.find((x) => x.id === id)?.label).filter(Boolean).join(', ');
    if (!syms && !w.note?.trim()) continue;
    if (!starts(`${syms} ${w.note ?? ''}`, bw)) continue;
    bodyHits.push({ kind: 'body', id: w.id, date: w.date, title: w.note?.trim() || syms, sub: [w.note?.trim() ? syms : '', w.feel != null ? `ciało: ${FEEL_LABELS[roundLevel(w.feel)].toLowerCase()}` : ''].filter(Boolean).join(' · ') });
  }
  out.body = bodyHits.sort((a, b) => b.date!.localeCompare(a.date!)).slice(0, perKind);

  // Humor: notatka, tagi i sama ocena („fatalnie”).
  out.mood = (d.moods ?? []).filter((m) => (m.note?.trim() || m.tags.length || ws.length === 1) && (matches(`${m.note ?? ''} ${m.tags.join(' ')}`, ws) || normText(MOOD_LABELS[roundLevel(m.mood)]) === normText(q)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, perKind)
    .map((m) => {
      const lab = MOOD_LABELS[roundLevel(m.mood)], tags = m.tags.map((t) => `#${t}`).join(' ');
      return { kind: 'mood', id: m.id, date: m.date, title: m.note?.trim() || lab, sub: [m.note?.trim() ? `humor: ${lab.toLowerCase()}` : '', tags].filter(Boolean).join(' · ') };
    });

  out.total = out.body.length + out.mood.length + out.expense.length + out.note.length + out.task.length + out.event.length + out.subscription.length + out.replacement.length + out.vehicle.length + out.good.length + out.warranty.length;
  return out;
}
