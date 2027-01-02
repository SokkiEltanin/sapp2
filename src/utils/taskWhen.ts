import type { TaskRepeat } from '@/types/calendar';
import { firstDue, repeatLabel } from './taskRepeat';

// Termin z tytułu zadania (2026-12-20, audyt UX): „Kupić mleko jutro 18:00” → tytuł „Kupić mleko”, termin jutro
// o 18:00. Szukane TYLKO na końcu tytułu (mniej pomyłek): dziś/dzisiaj, jutro, pojutrze, za tydzień, za N dni/tygodni,
// (w) dzień tygodnia, data 24.12[.2026] albo „24 grudnia”; godzina 18:00 / 18.30 / „o 18” / „na 18”, przed albo po dniu. Sama godzina = dziś,
// a gdy już minęła — jutro. „18.12” bez „o” to data, nie godzina. Bez dopasowania → null.

// Powtarzanie z tytułu (2026-12-28): „Śmieci co wtorek 19:00”, „co 2 tygodnie”, „w soboty i niedziele”, „10. każdego miesiąca”.

export interface TaskWhen {
  repeat?: TaskRepeat;
  date: Date;                     // dzień (lokalnie, 00:00)
  time: { h: number; m: number } | null;
  cleaned: string;                // tytuł bez frazy terminu
  label: string;                  // np. „jutro · 18:00”, „pt 26.12”
}

// Porównania bez ogonków („w piatek”) — zamiana znak w znak, więc pozycje pasują do oryginału.
const PLAIN: Record<string, string> = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' };
const plain = (s: string) => s.toLowerCase().replace(/[ąćęłńóśźż]/g, (ch) => PLAIN[ch]);

const DAYS: [RegExp, number][] = [
  [/^(?:w )?niedziel[ea]$/, 0], [/^(?:w )?poniedzialek$/, 1], [/^(?:we? )?wtorek$/, 2], [/^(?:w )?srod[ea]$/, 3],
  [/^(?:w )?czwartek$/, 4], [/^(?:w )?piatek$/, 5], [/^(?:w )?sobot[ea]$/, 6],
];
const DAY_SHORT = ['nd', 'pn', 'wt', 'śr', 'czw', 'pt', 'sob'];
const MONTHS = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'wrzesnia', 'pazdziernika', 'listopada', 'grudnia'];
const WEEKDAY = 'niedziel[ea]|poniedzialek|wtorek|srod[ea]|czwartek|piatek|sobot[ea]';

const TIME_RE = /(?:^|\s)(?:(o|na)\s+)?(\d{1,2})(?:([:.])(\d{2}))?$/i;
const DAY_WORD_RE = new RegExp(`(?:^|\\s)((?:we?\\s+)?(?:${WEEKDAY})|dzisiaj|dzis|jutro|pojutrze|za\\s+tydzien|za\\s+\\d{1,2}\\s+(?:dni|tygodnie|tygodni)|\\d{1,2}\\.\\d{1,2}(?:\\.\\d{4})?|\\d{1,2}\\s+(?:${MONTHS.join('|')})(?:\\s+\\d{4})?)$`);
// Koniec tytułu brzmi jak dzień, ale go nie rozumiemy („w przyszły piątek”, „31.02”, „za miesiąc”): sama godzina nie
// może wtedy znaczyć „dziś” — przypomnienie dzwoniłoby w złym dniu (2026-12-27).
// Po „za” musi stać czas: „Zapłacić za prąd o 18:00” to dziś o 18, nie dzień.
const UNIT = 'dzien|dni|tydzien|tygodni\\S*|miesiac\\S*|miesiec\\S*|rok\\S*|weekend\\S*|swiet\\S*|swiat\\S*|ferie|wakacje|tyg|mies|pn|wt|sr|czw|pt|sob|nd';
const DAY_LIKE_RE = new RegExp(`(?:^|\\s)(?:(?:przyszl\\S*|nastepn\\S*|kolejn\\S*|tym|co)\\s+(?:${WEEKDAY}|${UNIT})|co\\s+(?:rano|wieczor)|(?:${WEEKDAY})|za\\s+(?:\\S+\\s+)?(?:${UNIT}|lata|godzin\\S*|pol\\s+\\S+)|\\d{1,2}\\.\\d{1,2}(?:\\.\\d{2,4})?|\\d{1,2}\\s+(?:${MONTHS.join('|')})(?:\\s+\\d{4})?)$`);
const VAGUE_RE = /(?:^|\s)(?:w\s+)?(?:przyszl\S*|nastepn\S*|kolejn\S*|co)$/;

// Dni tygodnia do powtarzania: 1 = pn … 7 = nd. „w niedziele” samo zostaje dniem (tak pisze się też „w niedzielę” bez ogonka).
const DOW: [RegExp, number][] = [[/^poniedzial/, 1], [/^wtor/, 2], [/^srod/, 3], [/^czwart/, 4], [/^piat/, 5], [/^sobot/, 6], [/^niedziel/, 7]];
const dowOf = (w: string) => DOW.find(([re]) => re.test(w))![1];
const MANY = 'poniedzialki|wtorki|srody|czwartki|piatki|soboty|niedziele';
const LIST = (d: string) => `(?:${d})(?:(?:\\s*,\\s*|\\s+i\\s+)(?:we?\\s+|co\\s+)?(?:${d}))*`;
const REPEAT_RES: [RegExp, (m: RegExpExecArray) => TaskRepeat | null][] = [
  [/(?:^|\s)(?:codziennie|co\s+dzien|co\s+dnia|kazdego\s+dnia)$/, () => ({ unit: 'day', every: 1 })],
  [/(?:^|\s)co\s+(drugi|\d{1,2})\s+(?:dzien|dni)$/, (m) => ({ unit: 'day', every: m[1] === 'drugi' ? 2 : Number(m[1]) })],
  [/(?:^|\s)(?:co\s+tydzien|w\s+kazdym\s+tygodniu)$/, () => ({ unit: 'week', every: 1 })],
  [/(?:^|\s)co\s+(drugi|\d{1,2})\s+(?:tydzien|tygodnie|tygodni|tyg\.?)$/, (m) => ({ unit: 'week', every: m[1] === 'drugi' ? 2 : Number(m[1]) })],
  [/(?:^|\s)co\s+miesiac$/, () => ({ unit: 'month', every: 1 })],
  [/(?:^|\s)co\s+(drugi|\d{1,2})\s+(?:miesiac|miesiace|miesiecy|mies\.?)$/, (m) => ({ unit: 'month', every: m[1] === 'drugi' ? 2 : Number(m[1]) })],
  [/(?:^|\s)(\d{1,2})\.?\s*(?:dnia\s+)?kazdego\s+miesiaca$/, (m) => (Number(m[1]) >= 1 && Number(m[1]) <= 31 ? { unit: 'month', every: 1, dom: Number(m[1]) } : null)],
  [new RegExp(`(?:^|\\s)(co\\s+drug[iaey]|co|(?:we?\\s+)?kazd[yae])\\s+(${LIST(WEEKDAY)})$`), (m) => ({ unit: 'week', every: /drug/.test(m[1]) ? 2 : 1, days: daysIn(m[2]) })],
  [new RegExp(`(?:^|\\s)we?\\s+(${LIST(MANY)})$`), (m) => (/^niedziele$/.test(m[1]) ? null : { unit: 'week', every: 1, days: daysIn(m[1]) })],
];
const daysIn = (s: string) => [...new Set(s.split(/\s*,\s*|\s+/).map((w) => w.trim()).filter((w) => DOW.some(([re]) => re.test(w))).map(dowOf))].sort((a, b) => a - b);

/** Fraza powtarzania na końcu tytułu. */
function takeRepeat(s: string): { repeat: TaskRepeat; rest: string } | null {
  const w = plain(s);
  for (const [re, make] of REPEAT_RES) {
    const m = re.exec(w), repeat = m && make(m);
    if (m && repeat && repeat.every >= 1) return { repeat, rest: s.slice(0, m.index).replace(/\s+$/, '') };
  }
  return null;
}

const startOf = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const pad = (n: number) => String(n).padStart(2, '0');
const validDayMonth = (d: number, m: number) => d >= 1 && d <= 31 && m >= 1 && m <= 12;

function dayFrom(word: string, now: Date): { date: Date; label: string } | null {
  const w = plain(word).replace(/\s+/g, ' ').trim();
  const today = startOf(now);
  if (w === 'dzis' || w === 'dzisiaj') return { date: today, label: 'dziś' };
  if (w === 'jutro') return { date: addDays(today, 1), label: 'jutro' };
  if (w === 'pojutrze') return { date: addDays(today, 2), label: 'pojutrze' };
  if (w === 'za tydzien') return { date: addDays(today, 7), label: 'za tydzień' };
  const named = (date: Date) => ({ date, label: `${DAY_SHORT[date.getDay()]} ${date.getDate()}.${pad(date.getMonth() + 1)}` });
  const n = /^za (\d{1,2}) (dni|tyg)/.exec(w);
  if (n) return named(addDays(today, Number(n[1]) * (n[2] === 'dni' ? 1 : 7)));
  for (const [re, dow] of DAYS) {
    if (!re.test(w)) continue;
    const ahead = ((dow - today.getDay()) + 7) % 7 || 7;   // „w piątek” powiedziane w piątek = za tydzień
    return named(addDays(today, ahead));
  }
  const g = /^(\d{1,2}) ([a-z]+)(?: (\d{4}))?$/.exec(w);
  const m = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(g ? `${g[1]}.${MONTHS.indexOf(g[2]) + 1}${g[3] ? `.${g[3]}` : ''}` : w);
  if (m) {
    const d = Number(m[1]), mo = Number(m[2]);
    if (!validDayMonth(d, mo)) return null;
    let date = new Date(m[3] ? Number(m[3]) : today.getFullYear(), mo - 1, d);
    if (date.getDate() !== d) return null;                   // 31.02 itp.
    if (!m[3] && date < today) date = new Date(today.getFullYear() + 1, mo - 1, d);
    if (date.getDate() !== d) return null;                   // 29.02 w roku nieprzestępnym
    return { date, label: `${d}.${pad(mo)}${date.getFullYear() !== today.getFullYear() ? `.${date.getFullYear()}` : ''}` };
  }
  return null;
}

// `bare` = gołe „18” też jest godziną (zaraz po dniu: „jutro 18”).
function takeTime(s: string, bare = false): { time: { h: number; m: number }; rest: string; weak: boolean } | null {
  const tm = TIME_RE.exec(s);
  if (!tm) return null;
  const prefix = tm[1], h = Number(tm[2]), sep = tm[3], m = tm[4] != null ? Number(tm[4]) : 0;
  if (!prefix && !sep && !(bare && h >= 6)) return null;                    // gołe „18” to raczej liczba
  if (sep === '.' && prefix?.toLowerCase() !== 'o' && validDayMonth(h, m)) return null;   // „18.12” = data
  if (h > 23 || m > 59) return null;
  // „stolik na 4” to osoby, nie czwarta w nocy (2027-01-02). „jutro na 4” dalej działa.
  // „3.50” bez „o” i bez dnia może być kwotą — taka godzina liczy się tylko obok dnia („jutro 18.30”).
  return { time: { h, m }, rest: s.slice(0, tm.index).replace(/\s+$/, ''), weak: (!prefix && sep === '.') || (prefix?.toLowerCase() === 'na' && !sep && h < 6) };
}

/** Pierwszy dzień powtarzania: dziś, jeśli pasuje i godzina jeszcze nie minęła. */
function repeatDay(r: TaskRepeat, time: TaskWhen['time'], now: Date): { date: Date; label: string } {
  const passed = !!time && time.h * 60 + time.m <= now.getHours() * 60 + now.getMinutes();
  let date = addDays(startOf(now), passed && (r.unit === 'day' || r.days?.length || r.dom) ? 1 : 0);
  const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (r.dom) {
    const on = (m: number) => new Date(date.getFullYear(), m, Math.min(r.dom!, new Date(date.getFullYear(), m + 1, 0).getDate()));
    date = on(date.getMonth()) >= date ? on(date.getMonth()) : on(date.getMonth() + 1);
  } else date = startOf(new Date(`${firstDue(iso(date), r)}T12:00:00`));
  return { date, label: r.dom ? `co miesiąc, ${r.dom}.` : repeatLabel(r) };
}

export function parseTaskWhen(title: string, now: Date = new Date()): TaskWhen | null {
  let rest = title.replace(/\s+$/, '');
  let time: TaskWhen['time'] = null;
  let weak = false;
  const t1 = takeTime(rest);
  if (t1) { time = t1.time; rest = t1.rest; weak = t1.weak; }
  let day: { date: Date; label: string } | null = null;
  let repeat: TaskRepeat | null = null;
  const takeDay = (s: string) => {
    const rep = takeRepeat(s);
    if (rep) { repeat = rep.repeat; rest = rep.rest; day = { date: startOf(now), label: '' }; return true; }
    const dm = DAY_WORD_RE.exec(plain(s));
    const d = dm && !VAGUE_RE.test(plain(s).slice(0, dm.index)) ? dayFrom(dm[1], now) : null;
    if (!d) return false;
    day = d; rest = s.slice(0, dm!.index).replace(/\s+$/, '');
    return true;
  };
  if (!takeDay(rest) && !time) {
    const t = takeTime(rest, true);                    // „fryzjer jutro 18”
    if (t && takeDay(t.rest)) time = t.time;
  }
  if (day && !time) {                                  // „o 18 jutro”
    const t2 = takeTime(rest);
    if (t2) { time = t2.time; rest = t2.rest; }
  }
  if (repeat) day = repeatDay(repeat, time, now);
  if (!day && (!time || weak || DAY_LIKE_RE.test(plain(rest)))) return null;
  if (!day) {
    const today = startOf(now);
    const passed = time!.h * 60 + time!.m <= now.getHours() * 60 + now.getMinutes();
    day = passed ? { date: addDays(today, 1), label: 'jutro' } : { date: today, label: 'dziś' };
  }
  // Zostały przyimek/łącznik po wycięciu („bilety na 18.12” → „bilety”).
  const cleaned = rest.replace(/(?:\s+(?:na|o|w|we|do))+$/i, '').replace(/[\s,;:–-]+$/, '').trim();
  if (!cleaned) return null;                            // sam termin bez treści — zostaw jak jest
  const found = day as { date: Date; label: string };
  return { ...(repeat ? { repeat } : {}), date: found.date, time, cleaned, label: time ? `${found.label} · ${pad(time.h)}:${pad(time.m)}` : found.label };
}

/** Termin w formacie zadania: „YYYY-MM-DD” albo „YYYY-MM-DDTHH:MM:00”. */
export function taskWhenDeadline(w: TaskWhen): string {
  const d = w.date;
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return w.time ? `${day}T${pad(w.time.h)}:${pad(w.time.m)}:00` : day;
}
