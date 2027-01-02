// Port z sapp (src/utils/googleCalendarMap.ts), logika 1:1 — `mapEvent` jest czystą
// funkcją (dane → dane), wydzieloną tam specjalnie pod testy (node-environment nie
// potrafi sparsować natywnego `@react-native-google-signin` bez mocka). Ten sam
// powód dotyczy tutaj: `googleCalendarService.ts` importuje GoogleSignin
// DYNAMICZNIE, ten plik — wcale, więc jest bezpieczny do importu gdziekolwiek
// (Expo Go, testy, store).
import type { CalendarEvent } from '@/types/calendar';
import { ymd } from '@/utils/date';

export interface GCalEvent {
  id: string;
  summary?: string;
  description?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  colorId?: string;
  status?: string;
  recurringEventId?: string;
  attendees?: { self?: boolean; responseStatus?: string }[];
}

export const GCAL_COLORS: Record<string, string> = {
  '1': '#7986CB', '2': '#33B679', '3': '#8E24AA', '4': '#E67C73',
  '5': '#F6BF26', '6': '#F4511E', '7': '#039BE5', '8': '#616161',
  '9': '#3F51B5', '10': '#0B8043', '11': '#D50000',
};

/** Strefa telefonu — godziny w appce są lokalne, więc tak samo je zapisujemy (2026-12-27; wcześniej zawsze Warszawa). */
export const localTz = (): string => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Warsaw'; } catch { return 'Europe/Warsaw'; } };

/** Godzina z Google w czasie telefonu: kalendarz w innej strefie dawał godzinę tamtej strefy (za granicą to samo
 *  wydarzenie z kalendarza telefonu i z Google miało dwie różne godziny). */
function localIso(dateTime: string): string {
  const d = new Date(dateTime);
  if (isNaN(d.getTime())) return dateTime;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${ymd(d)}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
}

/** Opis z Google bywa w HTML (zaproszenia, wklejone linki) — appka pokazuje zwykły tekst. Tekst bez znaczników zostaje, jaki był. */
export function plainDescription(s?: string): string | undefined {
  if (!s || !/<\/?(?:a|b|i|u|s|p|br|hr|div|span|ul|ol|li|h\d|strong|em|font|html-blob|table|tbody|tr|td|img)\b[^>]*>|&(?:nbsp|amp|lt|gt|quot|#\d+);/i.test(s)) return s;
  const ENT: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"' };
  return s
    .replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, url: string, t: string) => {
      const label = t.replace(/<[^>]+>/g, '').trim();
      return !label || label === url ? url : `${label} (${url})`;
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/(?:p|div|ul|ol|h\d)>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(nbsp|amp|lt|gt|quot|#\d+);/gi, (_m, e: string) => (e[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, Number(e.slice(1)))) : ENT[e.toLowerCase()]))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Google's `end.date` dla eventów całodniowych jest EXCLUSIVE (1-dniowy event ma
// end=start+1, 3-dniowy 20→23 ma end=24) — nasze `endDate` (CalendarEvent) jest
// INCLUSIVE (ostatni realny dzień), więc trzeba odjąć 1 dzień — dokładnie
// odwrotność tego co `createEvent`/`updateEvent` w googleCalendarService.ts robią w
// drugą stronę (+1 dzień) przy zapisie. Dla eventów z godziną `end.dateTime` jest
// już precyzyjnym momentem, nie exclusive-markerem — bez odejmowania.
export function mapEvent(e: GCalEvent): CalendarEvent {
  const allDay = !e.start.dateTime;
  const startIso = e.start.dateTime ? localIso(e.start.dateTime) : (e.start.date! + 'T00:00:00');
  const endIso = e.end.dateTime ? localIso(e.end.dateTime) : (e.end.date! + 'T00:00:00');
  const startDay = startIso.slice(0, 10);

  let endDate: string | undefined;
  if (allDay) {
    const d = new Date(`${e.end.date!}T00:00:00`);
    d.setDate(d.getDate() - 1);
    const inclusiveEnd = ymd(d);
    if (inclusiveEnd > startDay) endDate = inclusiveEnd;
  } else {
    const endDay = endIso.slice(0, 10);
    if (endDay > startDay) endDate = endDay;
  }

  return {
    id: `gcal-${e.id}`,
    title: e.summary ?? '(bez tytułu)',
    description: plainDescription(e.description),
    date: startDay,
    endDate,
    startTime: allDay ? undefined : startIso.slice(11, 16),
    endTime: allDay ? undefined : endIso.slice(11, 16),
    allDay,
    ...(e.recurringEventId ? { seriesId: e.recurringEventId } : {}),
    ...(e.attendees?.some((a) => a.self && a.responseStatus === 'declined') ? { declined: true } : {}),
    priority: 'normal',
    color: e.colorId ? GCAL_COLORS[e.colorId] : '#039BE5',
    createdAt: e.start.dateTime ?? startIso, // stałe — „teraz” robiło z każdego pobrania inną listę (przerysowania i zapisy do chmury)
  };
}

// ── Zapis (2026-11-15, formularz wydarzenia: components/calendar/EventEditSheet.tsx) ──
export interface EventInput {
  title: string;
  description?: string;
  date: string;        // YYYY-MM-DD — początek
  endDate?: string;    // YYYY-MM-DD — koniec (włącznie); brak = ten sam dzień
  startTime?: string;  // HH:mm (bez = cały dzień)
  endTime?: string;    // HH:mm
  allDay: boolean;
  color?: string;      // hex z GCAL_COLORS
}

const addDay = (d: string, n: number) => { const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + n); return ymd(x); };

/** Treść wydarzenia dla Google Calendar API (start/end, kolor). Odwrotność mapEvent. `patch` = zmiana istniejącego: Google
 *  dokleja pola, więc przy przejściu godzina ↔ cały dzień stara postać musi iść jako null (inaczej błąd 400). */
export function buildEventBody(e: EventInput, tz = localTz(), patch = false): Record<string, unknown> {
  const last = e.endDate && e.endDate > e.date ? e.endDate : e.date;
  const body: Record<string, unknown> = { summary: e.title.trim() || '(bez tytułu)', description: e.description ?? '' };
  if (patch && e.description === undefined) delete body.description; // nietknięty opis zostaje w Google ze swoim formatowaniem
  if (e.allDay || !e.startTime) {
    body.start = { date: e.date };
    body.end = { date: addDay(last, 1) }; // Google: koniec całodniowego = dzień PO (exclusive)
  } else {
    const endT = e.endTime || e.startTime;
    body.start = { dateTime: `${e.date}T${e.startTime}:00`, timeZone: tz };
    body.end = { dateTime: `${last}T${endT}:00`, timeZone: tz };
  }
  if (patch) for (const k of ['start', 'end']) body[k] = { date: null, dateTime: null, timeZone: null, ...(body[k] as object) };
  const colorId = e.color ? Object.keys(GCAL_COLORS).find((k) => GCAL_COLORS[k].toLowerCase() === e.color!.toLowerCase()) : undefined;
  if (colorId) body.colorId = colorId;
  return body;
}

/** Dzień albo „cały dzień” zmienione — w całej serii się nie da (reguła powtarzania zostałaby przy starym dniu). */
export const seriesDayMoved = (before: CalendarEvent, e: EventInput): boolean =>
  e.date !== before.date.slice(0, 10) || !!e.allDay !== (before.allDay || !before.startTime)
  || (e.allDay && (e.endDate ?? e.date) !== (before.endDate ?? before.date.slice(0, 10)));
export const seriesTimeMoved = (before: CalendarEvent, e: EventInput): boolean =>
  !e.allDay && (e.startTime !== before.startTime || e.endTime !== (before.endTime ?? before.startTime) || (e.endDate ?? e.date) !== (before.endDate ?? before.date.slice(0, 10)));

const localHm = (iso: string) => localIso(iso).slice(11, 16);
/**
 * Dzień ostatniego wydarzenia serii z „UNTIL=…Z” (2027-01-02). Koniec wcześniej w ciągu dnia niż godzina serii = ten dzień już
 * do niej nie należy (tak ucina „to i następne”), więc przy zmianie godziny nie może wrócić.
 */
export function untilDay(until: string, seriesStart: string): string {
  const iso = until.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z'), day = localIso(iso).slice(0, 10);
  return localHm(iso) < localHm(seriesStart) ? addDay(day, -1) : day;
}
/** Koniec dnia w zapisie UNTIL. */
export const untilEnd = (day: string) => new Date(`${day}T23:59:59`).toISOString().replace(/[-:]|\.\d+/g, '');

/**
 * Zmiana całej serii (2026-12-28): tylko pola ruszone w formularzu, bo reszta serii może mieć inne. `masterStart` = początek
 * pierwszego wydarzenia serii (dateTime), potrzebny przy zmianie godziny: dzień zostaje jego, godzina z formularza.
 */
export function seriesPatch(before: CalendarEvent, e: EventInput, masterStart?: string, tz = localTz(), rules?: string[]): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (e.title.trim() !== before.title) body.summary = e.title.trim();
  if ((e.description ?? '') !== (before.description ?? '')) body.description = e.description ?? '';
  if (e.color && e.color.toLowerCase() !== before.color?.toLowerCase()) {
    const id = Object.keys(GCAL_COLORS).find((k) => GCAL_COLORS[k].toLowerCase() === e.color!.toLowerCase());
    if (id) body.colorId = id;
  }
  if (masterStart && seriesTimeMoved(before, e)) {
    const day = localIso(masterStart).slice(0, 10), days = e.endDate && e.endDate > e.date ? dayDiff(e.date, e.endDate) : 0;
    body.start = { dateTime: `${day}T${e.startTime}:00`, timeZone: tz };
    body.end = { dateTime: `${addDay(day, days)}T${e.endTime || e.startTime}:00`, timeZone: tz };
    // Koniec serii jest co do sekundy: po zmianie godziny dochodził albo znikał ostatni termin (2027-01-02).
    if (rules?.some((l) => /UNTIL=\d{8}T\d{6}Z/.test(l))) body.recurrence = rules.map((l) => (l.startsWith('RRULE:') ? l.replace(/UNTIL=(\d{8}T\d{6}Z)/, (_, u: string) => `UNTIL=${untilEnd(untilDay(u, masterStart))}`) : l));
  }
  return body;
}

// Godziny i dni w formularzu (2026-12-26): zmiana 22:00–06:00 i 23:00–00:00 kończą się następnego dnia, a przesunięcie
// początku przez zmianę czasu (marzec/październik) nie gubi dnia (zaokrąglenie dni, nie dzielenie ms).
type Span = Pick<EventInput, 'date' | 'endDate' | 'startTime' | 'endTime'>;
export const dayDiff = (a: string, b: string) => Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 86400000);
const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const hm = (x: number) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
const endOf = (date: string, days: number) => (days > 0 ? addDay(date, days) : undefined);

/** Nowa data początku — koniec przesuwa się o tyle samo dni. */
export const moveDate = (f: Span, date: string): Partial<EventInput> => ({ date, endDate: endOf(date, f.endDate ? dayDiff(f.date, f.endDate) : 0) });
/** Nowa godzina początku — długość zostaje. */
export function moveStart(f: Span, startTime: string): Partial<EventInput> {
  if (!f.startTime || !f.endTime) return { startTime };
  const len = (f.endDate ? dayDiff(f.date, f.endDate) : 0) * 1440 + mins(f.endTime) - mins(f.startTime);
  if (len < 0) return { startTime };
  const end = mins(startTime) + len;
  return { startTime, endTime: hm(end % 1440), endDate: endOf(f.date, Math.floor(end / 1440)) };
}
/** Nowa godzina końca — nie później niż początek tego samego dnia = następny dzień; a gdy znów późniejsza, ten sam. */
export function moveEnd(f: Span, endTime: string): Partial<EventInput> {
  if (!f.startTime) return { endTime };
  const days = f.endDate ? dayDiff(f.date, f.endDate) : 0;
  // Dzień później niż początek, a to nie nocka = data wybrana ręcznie, zostaje (2027-01-02: cofała się na pierwszy dzień).
  if (days > 1 || (days === 1 && f.endTime && mins(f.endTime) > mins(f.startTime))) return { endTime };
  return { endTime, endDate: endOf(f.date, mins(endTime) <= mins(f.startTime) ? 1 : 0) };
}
/** Domyślne godziny nowego wydarzenia: najbliższa pełna godzina, 1 h; wieczorem przechodzi na kolejny dzień. */
export function nextHourSpan(day: string, now: Date = new Date()): Required<Pick<EventInput, 'date' | 'startTime' | 'endTime'>> & { endDate?: string } {
  const h = now.getHours() + 1;
  const date = h >= 24 && day === ymd(now) ? addDay(day, 1) : day;
  return { date, startTime: hm((h % 24) * 60), endTime: hm(((h + 1) % 24) * 60), endDate: h % 24 === 23 ? addDay(date, 1) : undefined };
}

/** Czy koniec jest po początku (formularz nie zapisze odwrotnego). */
export function eventRangeOk(e: Pick<EventInput, 'date' | 'endDate' | 'startTime' | 'endTime' | 'allDay'>): boolean {
  const last = e.endDate || e.date;
  if (last < e.date) return false;
  if (e.allDay || !e.startTime || !e.endTime) return true;
  return `${last}T${e.endTime}` >= `${e.date}T${e.startTime}`; // równe = wydarzenie bez długości, Google takie ma
}
