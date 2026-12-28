import { eventEnd } from './countdown';
import { byDayStart, eventDayTimes } from './calChip';
import type { Task, CalendarEvent } from '@/types/calendar';
import { eventCoversDay } from '@/types/calendar';
import { buildWidgetSnapshot } from './widgetTasks';
import type { Employer } from '@/types/work';
import type { Expense } from '@/types/finances';
import type { MoodEntry } from '@/types/mood';
import { isWorkEvent, uniqueShifts, shiftClockRange, editedShiftHours } from './workEvents';
import { computeWorkRate } from './workRate';
import { tr, LANG } from '@/i18n';

// Dane dla zegarka Wear OS. Telefon wysyła ten JSON przez Wear Data Layer
// (plugins/withWearSync.js → /sapp2/snapshot), appka na zegarku (wear/) go wyświetla.
// 2026-11-16 (user: "na zegarku nie chciałem sumy wydatków, głównie zadania,
// ewentualnie kalendarz / praca"): BEZ wydatków; zadania z krokami (zegarek odhacza
// kroki → /sapp2/step), wydarzenia dziś i jutro (praca = wydarzenia z tagiem, np. [JD]).
export interface WearStep { id: string; title: string; done: boolean }
export interface WearEvent { day: 'dziś' | 'jutro'; time: string; title: string; color: string }
export interface WearSnapshot {
  t: number;
  day: string;     // RRRR-MM-DD snapshotu — zegarek nie pokaże wczorajszego "dziś" po północy
  open?: number; late?: number; // pełne liczby (lista ma najwyżej 10 zadań)
  tasks: { id: string; title: string; sub: string; overdue: boolean; steps: WearStep[] }[];
  events: WearEvent[];
  // 2026-11-21 (user: "jak jestem w pracy ile zarabiam na sekundę… ładnie dodające się
  // liczby, jak wykrywa z kalendarza że jestem w pracy"): zmiany z kalendarza od wczoraj
  // do jutra, czasy bezwzględne (ms) — zegarek sam liczy na żywo, także bez telefonu.
  work?: WearShift[];
  // Humor dziś (zegarek pokazuje "zapisane" albo zachętę) — dzień = `day` snapshotu.
  mood?: { n: number; mood: number | null; energy: number | null };
  // Najbliższe wydarzenie z godziną (2026-11-22, user: "zamiast liczby zadań najbliższy event z
  // odliczaniem jak na Dashboardzie") — czasy bezwzględne, zegarek odlicza sam.
  next?: WearNext[];
  // Język appki na telefonie (2026-12-19, wersja angielska zegarka): zegarek mówi tym samym językiem
  // co telefon; stare snapshoty bez pola → język systemu zegarka. Teksty z telefonu (sub, „cały dzień”)
  // przychodzą już przetłumaczone; klucze `day` zostają polskie (zegarek po nich grupuje).
  lang?: 'pl' | 'en';
  out?: true; // wylogowano na telefonie: zegarek pokazuje tylko „Zaloguj się na telefonie”
}

/** Pusty snapshot po wylogowaniu; starsza appka na zegarku pokaże po prostu brak zadań i wydarzeń. */
export const signedOutWear = (now: Date = new Date()): WearSnapshot => ({ t: now.getTime(), day: ymd(now), open: 0, late: 0, tasks: [], events: [], work: [], next: [], lang: LANG, out: true });
export interface WearNext { title: string; tag: string | null; s: number; e: number; color: string }
export interface WearShift { name: string; color: string; s: number; e: number; rate: number }

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Skończone? Liczy też koniec po północy (20:00–03:00) i ostatni dzień wyjazdu. */
const eventOver = (e: CalendarEvent, now: Date): boolean => {
  if (!e.startTime) return (e.endTime ?? '') <= hm(now);
  const start = new Date(`${(e.date || '').slice(0, 10)}T${e.startTime.padStart(5, '0')}:00`);
  return (e.endTime || (e.endDate && e.endDate.slice(0, 10) > e.date.slice(0, 10)) ? eventEnd(e, start) : start).getTime() <= now.getTime();
};

export function wearEvents(events: CalendarEvent[], now: Date = new Date(), limit = 10): WearEvent[] {
  const today = ymd(now);
  const tomorrow = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const out: WearEvent[] = [];
  for (const [day, key] of [['dziś', today], ['jutro', tomorrow]] as const) {
    const list = events
      .filter((e) => eventCoversDay(e, key))
      // Dziś: bez tych, które już się skończyły.
      .filter((e) => day !== 'dziś' || e.allDay || !(e.endTime ?? e.startTime) || !eventOver(e, now))
      .sort((a, b) => Number(!a.allDay) - Number(!b.allDay) || byDayStart(key)(a, b));
    for (const e of list) {
      const t = eventDayTimes(e, key);   // przez północ: „od 22:00” / „do 06:00”, nie dwa razy te same godziny
      out.push({
        day,
        time: e.allDay || t.allDay || !e.startTime ? tr('cały dzień') : t.from && t.to ? `${t.from}–${t.to}` : t.to ? tr(`do ${t.to}`) : e.endDate && e.endDate > e.date ? tr(`od ${t.from}`) : `${t.from}`,
        title: e.title,
        color: e.color || '#A3A3A3',
      });
    }
  }
  return out.slice(0, limit);
}

/**
 * Zmiany pracy dla zegarka: wydarzenia pracy (kolor/prefiks pracodawcy, jak w Finansach →
 * Praca) z godzinami z tytułu (shiftClockRange), stawka = computeWorkRate (ta sama co w
 * Finansach). Od wczoraj (zmiana przez północ) do jutra, bez zakończonych.
 */
export function wearShifts(employers: Employer[], events: CalendarEvent[], expenses: Expense[], now: Date = new Date()): WearShift[] {
  const days = [-1, 0, 1].map((k) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + k)));
  const out: WearShift[] = [];
  for (const emp of employers) {
    if (emp.hidden || emp.workMode === 'manual' || !(emp.workColor || emp.workPrefix)) continue;
    const opts = { workColor: emp.workColor, workPrefix: emp.workPrefix, shiftEdits: emp.shiftEdits };
    const mine = uniqueShifts(events.filter((e) => !e.allDay && days.includes((e.date ?? '').slice(0, 10)) && isWorkEvent(e, opts)), emp.shiftEdits).filter((e) => !emp.shiftEdits?.[e.id]?.off);
    if (!mine.length) continue;
    const rate = computeWorkRate(emp, events, expenses, now).rate;
    if (!rate || !isFinite(rate) || rate <= 0) continue;
    for (const e of mine) {
      const r = shiftClockRange(e);
      if (!r) continue;
      const [y, m, d] = e.date.slice(0, 10).split('-').map(Number);
      const [sh, sm] = r.start.split(':').map(Number);
      const [eh, em] = r.end.split(':').map(Number);
      const s = new Date(y, m - 1, d, sh, sm).getTime();
      let end = new Date(y, m - 1, d, eh, em).getTime();
      if (end <= s) end += 24 * 3600 * 1000;
      const h = emp.shiftEdits?.[e.id] ? editedShiftHours(e, emp.shiftEdits) : null; // godziny poprawione w Pracy
      if (h != null && h > 0) end = s + h * 3600 * 1000;
      if (end <= now.getTime()) continue;
      out.push({ name: emp.name, color: emp.workColor || e.color || '#4ADE80', s, e: end, rate: Math.round(rate * 100) / 100 });
    }
  }
  return out.sort((a, b) => a.s - b.s).slice(0, 4);
}

export function wearMoodToday(entries: MoodEntry[], now: Date = new Date()): WearSnapshot['mood'] {
  const today = entries.filter((e) => e.date === ymd(now)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const last = today[today.length - 1];
  return { n: today.length, mood: last ? Math.round(last.mood * 100) / 100 : null, energy: last ? Math.round(last.energy * 100) / 100 : null };
}

/** Dwa najbliższe wydarzenia z godziną (trwające też), do 7 dni naprzód. */
export function wearNext(events: CalendarEvent[], now: Date = new Date()): WearNext[] {
  const horizon = now.getTime() + 7 * 86400000;
  const out: WearNext[] = [];
  for (const e of events) {
    if (e.allDay || !e.startTime || !e.date) continue;
    const [y, m, d] = e.date.slice(0, 10).split('-').map(Number);
    const [sh, sm] = e.startTime.split(':').map(Number);
    const s = new Date(y, m - 1, d, sh, sm).getTime();
    let end = s;
    if (e.endTime || (e.endDate && e.endDate.slice(0, 10) > e.date.slice(0, 10))) end = eventEnd(e, new Date(s)).getTime();
    if (end <= now.getTime() && s <= now.getTime()) continue;
    if (s > horizon) continue;
    const tm = /^\s*\[([^\]]+)\]\s*/.exec(e.title ?? '');
    out.push({ title: (tm ? e.title.slice(tm[0].length) : e.title ?? '').trim() || 'Wydarzenie', tag: tm ? tm[1] : null, s, e: Math.max(end, s), color: e.color || '#A3A3A3' });
  }
  return out.sort((a, b) => a.s - b.s).slice(0, 12); // zegarek idzie po liście sam; 2 wystarczały tylko do południa (2026-12-27)
}

export interface WearExtras { employers?: Employer[]; expenses?: Expense[]; mood?: MoodEntry[] }

export function buildWearSnapshot(tasks: Task[], events: CalendarEvent[], now: Date = new Date(), extras: WearExtras = {}): WearSnapshot {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const wid = buildWidgetSnapshot(tasks, now, 10);
  return {
    t: now.getTime(),
    day: ymd(now),
    open: wid.n, late: wid.late,
    tasks: wid.rows.map((r) => ({
      id: r.id, title: r.title, sub: r.sub, overdue: r.overdue,
      steps: (byId.get(r.id)?.subtasks ?? []).slice(0, 40).map((s) => ({ id: s.id, title: s.title, done: s.done })),
    })),
    events: wearEvents(events, now),
    work: extras.employers?.length ? wearShifts(extras.employers, events, extras.expenses ?? [], now) : [],
    mood: wearMoodToday(extras.mood ?? [], now),
    next: wearNext(events, now),
    lang: LANG,
  };
}
