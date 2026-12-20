// Termin z tytułu zadania (2026-12-20, audyt UX): „Kupić mleko jutro 18:00” → tytuł „Kupić mleko”, termin jutro
// o 18:00. Szukane TYLKO na końcu tytułu (mniej pomyłek): dziś/dzisiaj, jutro, pojutrze, za tydzień, (w) dzień
// tygodnia, data 24.12[.2026]; godzina 18:00 / 18.30 / „o 18” / „na 18”, przed albo po dniu. Sama godzina = dziś,
// a gdy już minęła — jutro. „18.12” bez „o” to data, nie godzina. Bez dopasowania → null.

export interface TaskWhen {
  date: Date;                     // dzień (lokalnie, 00:00)
  time: { h: number; m: number } | null;
  cleaned: string;                // tytuł bez frazy terminu
  label: string;                  // np. „jutro · 18:00”, „pt 26.12”
}

const DAYS: [RegExp, number][] = [
  [/^(?:w\s+)?niedziel[ęa]$/, 0], [/^(?:w\s+)?poniedziałek$/, 1], [/^(?:we?\s+)?wtorek$/, 2], [/^(?:w\s+)?środ[ęa]$/, 3],
  [/^(?:w\s+)?czwartek$/, 4], [/^(?:w\s+)?piątek$/, 5], [/^(?:w\s+)?sobot[ęa]$/, 6],
];
const DAY_SHORT = ['nd', 'pn', 'wt', 'śr', 'czw', 'pt', 'sob'];

const TIME_RE = /(?:^|\s)(?:(o|na)\s+)?(\d{1,2})(?:([:.])(\d{2}))?$/i;
const DAY_WORD_RE = /(?:^|\s)((?:w|we)\s+\S+|dzisiaj|dziś|jutro|pojutrze|za\s+tydzień|\d{1,2}\.\d{1,2}(?:\.\d{4})?)$/i;

const startOf = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const pad = (n: number) => String(n).padStart(2, '0');
const validDayMonth = (d: number, m: number) => d >= 1 && d <= 31 && m >= 1 && m <= 12;

function dayFrom(word: string, now: Date): { date: Date; label: string } | null {
  const w = word.toLowerCase().replace(/\s+/g, ' ').trim();
  const today = startOf(now);
  if (w === 'dziś' || w === 'dzisiaj') return { date: today, label: 'dziś' };
  if (w === 'jutro') return { date: addDays(today, 1), label: 'jutro' };
  if (w === 'pojutrze') return { date: addDays(today, 2), label: 'pojutrze' };
  if (w === 'za tydzień') return { date: addDays(today, 7), label: 'za tydzień' };
  for (const [re, dow] of DAYS) {
    if (!re.test(w)) continue;
    const ahead = ((dow - today.getDay()) + 7) % 7 || 7;   // „w piątek” powiedziane w piątek = za tydzień
    const date = addDays(today, ahead);
    return { date, label: `${DAY_SHORT[dow]} ${date.getDate()}.${pad(date.getMonth() + 1)}` };
  }
  const m = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(w);
  if (m) {
    const d = Number(m[1]), mo = Number(m[2]);
    if (!validDayMonth(d, mo)) return null;
    let date = new Date(m[3] ? Number(m[3]) : today.getFullYear(), mo - 1, d);
    if (date.getDate() !== d) return null;                   // 31.02 itp.
    if (!m[3] && date < today) date = new Date(today.getFullYear() + 1, mo - 1, d);
    return { date, label: `${d}.${pad(mo)}${date.getFullYear() !== today.getFullYear() ? `.${date.getFullYear()}` : ''}` };
  }
  return null;
}

function takeTime(s: string): { time: { h: number; m: number }; rest: string; weak: boolean } | null {
  const tm = TIME_RE.exec(s);
  if (!tm) return null;
  const prefix = tm[1], h = Number(tm[2]), sep = tm[3], m = tm[4] != null ? Number(tm[4]) : 0;
  if (!prefix && !sep) return null;                                         // gołe „18” to raczej liczba
  if (sep === '.' && prefix?.toLowerCase() !== 'o' && validDayMonth(h, m)) return null;   // „18.12” = data
  if (h > 23 || m > 59) return null;
  // „3.50” bez „o” i bez dnia może być kwotą — taka godzina liczy się tylko obok dnia („jutro 18.30”).
  return { time: { h, m }, rest: s.slice(0, tm.index).replace(/\s+$/, ''), weak: !prefix && sep === '.' };
}

export function parseTaskWhen(title: string, now: Date = new Date()): TaskWhen | null {
  let rest = title.replace(/\s+$/, '');
  let time: TaskWhen['time'] = null;
  let weak = false;
  const t1 = takeTime(rest);
  if (t1) { time = t1.time; rest = t1.rest; weak = t1.weak; }
  let day: { date: Date; label: string } | null = null;
  const dm = DAY_WORD_RE.exec(rest);
  if (dm) {
    day = dayFrom(dm[1], now);
    if (day) rest = rest.slice(0, dm.index).replace(/\s+$/, '');
  }
  if (day && !time) {                                  // „o 18 jutro”
    const t2 = takeTime(rest);
    if (t2) { time = t2.time; rest = t2.rest; }
  }
  if (!day && (!time || weak)) return null;
  if (!day) {
    const today = startOf(now);
    const passed = time!.h * 60 + time!.m <= now.getHours() * 60 + now.getMinutes();
    day = passed ? { date: addDays(today, 1), label: 'jutro' } : { date: today, label: 'dziś' };
  }
  // Zostały przyimek/łącznik po wycięciu („bilety na 18.12” → „bilety”).
  const cleaned = rest.replace(/(?:\s+(?:na|o|w|we|do))+$/i, '').replace(/[\s,;:–-]+$/, '').trim();
  if (!cleaned) return null;                            // sam termin bez treści — zostaw jak jest
  return { date: day.date, time, cleaned, label: time ? `${day.label} · ${pad(time.h)}:${pad(time.m)}` : day.label };
}

/** Termin w formacie zadania: „YYYY-MM-DD” albo „YYYY-MM-DDTHH:MM:00”. */
export function taskWhenDeadline(w: TaskWhen): string {
  const d = w.date;
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return w.time ? `${day}T${pad(w.time.h)}:${pad(w.time.m)}:00` : day;
}
